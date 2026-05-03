import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { admins, officers } from "@/lib/db/schema";
import { computeAdminIsGlobalFromRow } from "@/lib/admin-access";

/**
 * עוגיות מאובטחות (Secure / __Secure-*) כשהאתר מוגש ב-HTTPS.
 * חייב להתאים ל־AUTH_URL / NEXTAUTH_URL; ב־http://localhost לא מפעילים Secure.
 */
function resolveUseSecureCookies() {
  if (process.env.AUTH_COOKIE_SECURE === "true") {
    return true;
  }
  if (process.env.AUTH_COOKIE_SECURE === "false") {
    return false;
  }
  const raw = process.env.AUTH_URL || process.env.NEXTAUTH_URL || "";
  if (raw.startsWith("https://")) {
    return true;
  }
  if (raw.startsWith("http://")) {
    return false;
  }
  return false;
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  trustHost: true,
  useSecureCookies: resolveUseSecureCookies(),
  session: {
    strategy: "jwt",
    maxAge: 30 * 24 * 60 * 60,
  },
  pages: {
    signIn: "/login/officer",
  },
  providers: [
    Credentials({
      id: "credentials",
      name: "Credentials",
      credentials: {
        userType: { label: "userType", type: "text" },
        email: { label: "email", type: "text" },
        personalNumber: { label: "personalNumber", type: "text" },
        password: { label: "password", type: "password" },
      },
      async authorize(credentials) {
        const password = credentials?.password;
        if (!password || typeof password !== "string") return null;

        const userType = credentials?.userType;
        if (userType === "admin") {
          const pn = credentials?.personalNumber;
          if (!pn || typeof pn !== "string") return null;
          const personalNumber = pn.trim();
          if (!personalNumber) return null;
          const [admin] = await db
            .select()
            .from(admins)
            .where(eq(admins.personalNumber, personalNumber))
            .limit(1);
          if (!admin) return null;
          if (admin.status !== "APPROVED") return null;
          const ok = await bcrypt.compare(password, admin.passwordHash);
          if (!ok) return null;
          const adminIsGlobal = computeAdminIsGlobalFromRow(admin);
          return {
            id: admin.id,
            email: admin.email,
            name: admin.fullName,
            role: "admin",
            officerStatus: null,
            onboardingCompleted: null,
            personalNumber: admin.personalNumber ?? personalNumber,
            adminRegionKey: admin.regionKey ?? null,
            adminIsGlobal,
          };
        }

        if (userType === "officer") {
          const pn = credentials?.personalNumber;
          if (!pn || typeof pn !== "string") return null;
          const [officer] = await db
            .select()
            .from(officers)
            .where(eq(officers.personalNumber, pn.trim()))
            .limit(1);
          if (!officer) return null;
          if (officer.status === "PENDING" || officer.status === "REJECTED") {
            return null;
          }
          if (officer.status === "INACTIVE") return null;
          const ok = await bcrypt.compare(password, officer.passwordHash);
          if (!ok) return null;
          return {
            id: officer.id,
            email: null,
            name: officer.fullName || officer.personalNumber,
            role: "officer",
            officerStatus: officer.status,
            onboardingCompleted: officer.onboardingCompleted,
            personalNumber: officer.personalNumber,
          };
        }

        return null;
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user, trigger, session }) {
      if (user) {
        token.role = user.role;
        token.officerStatus = user.officerStatus;
        token.onboardingCompleted = user.onboardingCompleted;
        token.personalNumber = user.personalNumber;
        token.adminRegionKey = user.adminRegionKey;
        token.adminIsGlobal = user.adminIsGlobal;
      }
      if (trigger === "update" && session) {
        if (session.officerStatus != null) {
          token.officerStatus = session.officerStatus;
        }
        if (session.onboardingCompleted != null) {
          token.onboardingCompleted = session.onboardingCompleted;
        }
      }
      /** סנכרון סטטוס שוטר מול DB — חסימת התחברות אחרי שינוי אדמין (לא פעיל וכו') */
      if (token.sub && token.role === "officer") {
        const [row] = await db
          .select({ status: officers.status })
          .from(officers)
          .where(eq(officers.id, token.sub))
          .limit(1);
        if (
          !row ||
          row.status === "INACTIVE" ||
          row.status === "PENDING" ||
          row.status === "REJECTED"
        ) {
          token.role = undefined;
          token.officerStatus = row?.status;
        } else {
          token.officerStatus = row.status;
        }
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.sub;
        session.user.role = token.role;
        session.user.officerStatus = token.officerStatus;
        session.user.onboardingCompleted = token.onboardingCompleted;
        session.user.personalNumber = token.personalNumber;
        session.user.adminRegionKey = token.adminRegionKey ?? null;
        session.user.adminIsGlobal = Boolean(token.adminIsGlobal);
      }
      return session;
    },
  },
});
