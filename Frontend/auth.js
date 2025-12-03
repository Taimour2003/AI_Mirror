// auth.js  (project root - main Auth.js / NextAuth config)

import CredentialsProvider from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { pool } from "@/lib/db";

/** @type {import("next-auth").AuthOptions} */
export const authOptions = {
  providers: [
    CredentialsProvider({
      name: "Credentials",
      credentials: {},

      async authorize(credentials) {
        if (!credentials?.email || !credentials?.password) {
          return null;
        }

        const { email, password } = credentials;

        // 🔎 user ko Postgres se find karo (NEW TABLE: auth_users)
        const result = await pool.query(
          "SELECT * FROM auth_users WHERE email = $1",
          [email]
        );

        if (result.rows.length === 0) {
          return null; // user nahi mila
        }

        const user = result.rows[0];

        // ✅ password verify
        const isValid = await bcrypt.compare(password, user.password);
        if (!isValid) return null;

        return {
          id: user.id?.toString(),
          name: user.name,
          email: user.email,
        };
      },
    }),
  ],

  session: {
    strategy: "jwt",
  },

  pages: {
    signIn: "/sign-in",
  },

  secret: process.env.NEXTAUTH_SECRET,
};

export default authOptions;
