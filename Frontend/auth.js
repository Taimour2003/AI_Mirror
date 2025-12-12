// auth.js  (project root - main Auth.js / NextAuth config)

import CredentialsProvider from "next-auth/providers/credentials";
import GoogleProvider from "next-auth/providers/google";
import bcrypt from "bcryptjs";
import { pool } from "./lib/db.js";

/** @type {import("next-auth").AuthOptions} */
export const authOptions = {
  providers: [
    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    }),
    CredentialsProvider({
      name: "Credentials",
      credentials: {},

      async authorize(credentials) {
        if (!credentials?.email || !credentials?.password) {
          return null;
        }

        const { email, password } = credentials;

        try {
          // Create direct database connection for credentials auth
          const { Pool } = require('pg');
          const tempPool = new Pool({
            user: 'postgres',
            host: 'localhost',
            database: 'ai_mirror',
            password: 'kizilelma',
            port: 5432,
          });

          // 🔎 user ko Postgres se find karo (NEW TABLE: auth_users)
          const result = await tempPool.query(
            "SELECT * FROM auth_users WHERE email = $1",
            [email]
          );

          if (result.rows.length === 0) {
            await tempPool.end();
            return null; // user nahi mila
          }

          const user = result.rows[0];

          // ✅ password verify
          const isValid = await bcrypt.compare(password, user.password);
          await tempPool.end();
          
          if (!isValid) return null;

          return {
            id: user.id?.toString(),
            name: user.name,
            email: user.email,
          };
        } catch (error) {
          console.error("Credentials auth error:", error);
          return null;
        }
      },
    }),
  ],

  session: {
    strategy: "jwt",
  },

  pages: {
    signIn: "/sign-in",
  },

  callbacks: {
    async signIn({ user, account, profile }) {
      if (account?.provider === "google") {
        // Check if Google user exists in database
        try {
          console.log("Checking Google user in database:", user.email);
          
          // Create a direct connection for this callback to avoid env issues
          const { Pool } = require('pg');
          const tempPool = new Pool({
            user: 'postgres',
            host: 'localhost',
            database: 'ai_mirror', 
            password: 'kizilelma',
            port: 5432,
          });
          
          const result = await tempPool.query(
            "SELECT * FROM auth_users WHERE email = $1",
            [user.email]
          );

          if (result.rows.length === 0) {
            console.log("Creating new Google user:", user.email);
            // New Google user - create account
            await tempPool.query(
              "INSERT INTO auth_users (name, email, password, onboarding_completed) VALUES ($1, $2, $3, $4)",
              [user.name || user.email.split('@')[0], user.email, "google_oauth", false]
            );
            console.log("Google user created successfully");
          } else {
            console.log("Google user already exists:", user.email);
          }
          
          await tempPool.end();
        } catch (error) {
          console.error("Database error during Google sign-in:", error);
          console.error("Error details:", {
            code: error.code,
            message: error.message,
            severity: error.severity
          });
        }
      }
      return true;
    },
    async jwt({ token, user, account, profile }) {
      // Add user email to token for redirect callback
      if (user) {
        token.email = user.email;
        token.name = user.name;
      }
      
      // For Google OAuth, ensure email is available
      if (account?.provider === "google" && profile?.email) {
        token.email = profile.email;
      }
      
      // Fetch onboarding status from database
      if (token.email && !token.onboardingComplete) {
        try {
          const { Pool } = require('pg');
          const tempPool = new Pool({
            user: 'postgres',
            host: 'localhost',
            database: 'ai_mirror',
            password: 'kizilelma',
            port: 5432,
          });
          
          const result = await tempPool.query(
            "SELECT onboarding_completed FROM auth_users WHERE email = $1",
            [token.email]
          );
          
          if (result.rows.length > 0) {
            token.onboardingComplete = result.rows[0].onboarding_completed;
          }
          
          await tempPool.end();
        } catch (error) {
          console.error("Error fetching onboarding status:", error);
        }
      }
      
      console.log("JWT callback - token:", { email: token.email, onboardingComplete: token.onboardingComplete });
      return token;
    },
    async redirect({ url, baseUrl }) {
      console.log("Redirect callback - URL:", url, "baseUrl:", baseUrl);
      
      // After sign-in, always go to onboarding first
      // The onboarding page will handle redirecting to dashboard if already complete
      if (url === baseUrl || url === baseUrl + "/") {
        console.log("🎯 Post-login: Redirecting to onboarding");
        return baseUrl + "/onboarding";
      }
      
      // Default redirect behavior
      if (url.startsWith("/")) return baseUrl + url;
      if (url.startsWith(baseUrl)) return url;
      return baseUrl;
    },
  },

  secret: process.env.NEXTAUTH_SECRET,
};

export default authOptions;
