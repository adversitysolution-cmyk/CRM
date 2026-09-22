import { NextResponse, type NextRequest } from "next/server"
import { SESSION_COOKIE } from "@/lib/session-cookie"

/**
 * Edge-level defense in depth for /admin/*: bounces requests with no session
 * cookie at all before they reach a server component. The real authorization
 * check (isSuperAdmin, via a DB lookup) happens in requireSuperAdmin() inside
 * the /admin layout and every admin Server Action, since Prisma needs the
 * Node runtime rather than the Edge runtime this middleware runs in.
 */
export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl
  if (pathname === "/admin/login") return NextResponse.next()

  const hasSession = request.cookies.has(SESSION_COOKIE)
  if (!hasSession) {
    return NextResponse.redirect(new URL("/admin/login", request.url))
  }
  return NextResponse.next()
}

export const config = {
  matcher: ["/admin/:path*"],
}
