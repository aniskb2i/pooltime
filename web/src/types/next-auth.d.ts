import NextAuth, { DefaultSession } from "next-auth"

declare module "next-auth" {
    /**
     * Returned by `useSession`, `getSession` and received as a prop on the `SessionProvider` React Context
     */
    interface Session {
        user: {
            /** The user's postal address. */
            id?: string | null,
            firstName?: string | null,
            lastName?: string | null,
            fullName?: string | null,
            username?: string | null,
            password?: string | null,
            role?: string | null,
            systemId: string | null,
            accessToken?: string | null,
        } & DefaultSession["user"]
    }

    interface User {
        id?: string | null,
        firstName?: string | null,
        lastName?: string | null,
        fullName?: string | null,
        username?: string | null,
        password?: string | null,
        role?: string | null,
        systemId: string | null,
        accessToken?: string | null,
    }

    interface JWT {
        /** OpenID ID Token */
        id?: string,
        firstName?: string | null,
        lastName?: string | null,
        fullName?: string | null,
        username?: string,
        password?: string,
        role?: string,
        systemId: string | null,
        accessToken?: string
    }
}