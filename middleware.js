import { getToken } from "next-auth/jwt";
import { NextResponse } from "next/server";
import { isSecureRequest } from "@/lib/auth-secure-request";

function authSecret() {
  return process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET;
}

export async function middleware(request) {
  const secret = authSecret();
  if (!secret) {
    return NextResponse.next();
  }

  const secureCookie = isSecureRequest(request);

  const token = await getToken({
    req: request,
    secret,
    secureCookie,
  });

  const pathname = request.nextUrl.pathname;
  const role = token?.role;
  const onboardingCompleted = token?.onboardingCompleted;

  if (pathname.startsWith("/login/admin")) {
    if (role === "admin") {
      return NextResponse.redirect(
        new URL("/admin/dashboard", request.nextUrl.origin)
      );
    }
    return NextResponse.next();
  }

  if (pathname.startsWith("/login/officer")) {
    if (role === "officer") {
      return NextResponse.redirect(
        new URL("/officer/dashboard", request.nextUrl.origin)
      );
    }
    return NextResponse.next();
  }

  // /register/* — תמיד נגיש, גם כשמחוברים (למשל רישום שוטר/מפקד נוסף ע״י משתמש קיים)

  if (pathname.startsWith("/admin")) {
    if (!token || role !== "admin") {
      return NextResponse.redirect(
        new URL("/login/admin", request.nextUrl.origin)
      );
    }
    return NextResponse.next();
  }

  if (pathname.startsWith("/officer")) {
    if (!token || role !== "officer") {
      return NextResponse.redirect(
        new URL("/login/officer", request.nextUrl.origin)
      );
    }
    if (!onboardingCompleted && pathname !== "/officer/onboarding") {
      return NextResponse.redirect(
        new URL("/officer/onboarding", request.nextUrl.origin)
      );
    }
    if (onboardingCompleted && pathname === "/officer/onboarding") {
      return NextResponse.redirect(
        new URL("/officer/dashboard", request.nextUrl.origin)
      );
    }
    return NextResponse.next();
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/admin/:path*",
    "/officer/:path*",
    "/login/:path*",
    "/register/:path*",
  ],
};
