import { NextResponse, type NextRequest } from "next/server"
import { SESSION_COOKIE } from "@/lib/session-cookie"
import { hasTrustedMutationOrigin } from "@/lib/request-security"
import { buildCsp, createNonce, cspKindFor, jitsiOriginFromEnv } from "@/lib/csp"

/**
 * Rejects cross-site browser mutations before they reach a Server Action, and sets a Content-Security-Policy with a fresh nonce on
 * every page. Scripts that do not carry the nonce are refused by the browser.
 * API routes are excluded because they use API keys or signed webhook payloads.
 * Admin authorization is still checked against the database in every protected
 * layout/action; the cookie check here is only an early rejection.
 */
export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl

  if (!hasTrustedMutationOrigin(request, process.env.APP_URL)) {
    return new NextResponse("Forbidden", { status: 403 })
  }

  const nonce = createNonce()
  const csp = buildCsp({
    nonce,
    kind: cspKindFor(pathname),
    https: (process.env.APP_URL ?? "").startsWith("https://"),
    development: process.env.NODE_ENV !== "production",
    jitsiOrigin: jitsiOriginFromEnv(process.env.JITSI_PUBLIC_URL),
  })
  // Next.js reads the nonce from the request's policy and applies it to its own scripts.
  const requestHeaders = new Headers(request.headers)
  requestHeaders.set("Content-Security-Policy", csp)
  requestHeaders.set("x-nonce", nonce)

  if (pathname.startsWith("/admin") && pathname !== "/admin/login" && !request.cookies.has(SESSION_COOKIE)) {
    const redirect = NextResponse.redirect(new URL("/admin/login", request.url))
    redirect.headers.set("Content-Security-Policy", csp)
    return redirect
  }

  const response = NextResponse.next({ request: { headers: requestHeaders } })
  response.headers.set("Content-Security-Policy", csp)
  return response
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico).*)"],
}
