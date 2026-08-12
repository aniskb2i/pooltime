import credentials from "next-auth/providers/credentials"
import { CredentialsSignin, type NextAuthConfig } from "next-auth"

export default {
    trustHost: true,
    providers: [credentials({
        credentials: {
            username: { label: "Username", type: "text" },
            password: { label: "Password", type: "password" },
        },
        async authorize(credentials: Partial<Record<string | string, unknown>>): Promise<any> {
            const { username, password } = credentials;
            console.log("credentials", credentials);
            const res = await fetch(`${process.env.NEXT_PUBLIC_ROOT_URL}/api/auth`, {
                method: "POST",
                body: JSON.stringify({ username: username, password: password }),
                headers: {
                    'x-api-key': process.env.APP_API_KEY || "mkz9lO6Jme4tNOhVt2IeNmuUBgkiT5VG",
                    "Content-Type": "application/json",
                },
            })
            const data = await res.json();
            if (!data) return null;
            if (data?.status === 401) {
                throw new CredentialsSignin("CredentialsSignin");
            }
            console.log("auth data", data);
            return data;
        }
    })],
    callbacks: {
        async session({ session, token }): Promise<any> {
            return {
                ...session,
                user: {
                    ...session.user,
                    firstName: token?.firstName,
                    lastName: token?.lastName,
                    fullName: token?.fullName,
                    username: token?.username,
                    role: token?.role,
                    systemId: token?.systemId,
                    accessToken: token?.accessToken
                }
            };
        },
        async jwt({ token, user }) {
            if (user) {
                token.firstName = user?.firstName;
                token.lastName = user?.lastName;
                token.fullName = user?.fullName;
                token.username = user.username;
                token.accessToken = user.accessToken;
                token.role = user.role;
                token.systemId = user.systemId;
            }
            return token;
        },
        authorized: ({ request: { nextUrl }, auth }) => {
            //console.log("authorized nextUrl", nextUrl);
            //console.log("authorized auth", auth);
            const isLoggedIn = !!auth?.user;
            if (isLoggedIn) {
                if (nextUrl.pathname === '/signin') return Response.redirect(new URL('/', nextUrl));
                else return true;
            } else {
                if (nextUrl.pathname !== '/signin')
                    return Response.redirect(new URL('/signin', nextUrl));
                else
                    return false;
            }
        }
    },
    pages: {
        signIn: "/signin"
    }
} satisfies NextAuthConfig