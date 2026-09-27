import { NextResponse, type NextRequest } from "next/server"
import { SESSION_COOKIE } from "@/lib/session-cookie"
import { hasTrustedMutationOrigin } from "@/lib/request-security"

/**
 * Rejects cross-site browser mutations before they reach a Server Action.
 * API routes are excluded because they use API keys or signed webhook payloads.
 * Admin authorization is still checked against the database in every protected
 * layout/action; the cookie check here is only an early rejection.
 */
export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl

  if (!hasTrustedMutationOrigin(request, process.env.APP_URL)) {
    return new NextResponse("Forbidden", { status: 403 })
  }

  if (!pathname.startsWith("/admin") || pathname === "/admin/login") {
    return NextResponse.next()
  }

  if (!request.cookies.has(SESSION_COOKIE)) {
    return NextResponse.redirect(new URL("/admin/login", request.url))
  }
  return NextResponse.next()
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico).*)"],
}

