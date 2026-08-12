export { auth as middleware } from "@/auth";

export const config = {
    matcher: [
        // Match all pages except for Next.js API routes, static files, _next, and NextAuth
        "/((?!api/auth|api/trpc|_next|.*\\..*).*)",
        // Match the root route as well
        "/"
    ]
}