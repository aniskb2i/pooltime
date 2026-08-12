import NextAuth from "next-auth"
import authConfig from "./auth.config"

export const { handlers, auth, signIn, signOut } = NextAuth({
    session: { strategy: "jwt", /*maxAge: 0, updateAge: 0*/ },
    ...authConfig
});