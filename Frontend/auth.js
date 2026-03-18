// auth.js  (project root - main Auth.js / NextAuth config)

import CredentialsProvider from "next-auth/providers/credentials";
import GoogleProvider from "next-auth/providers/google";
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
          const djangoBackendUrl =
            process.env.NEXT_PUBLIC_DJANGO_BACKEND_URL || "http://localhost:8000";

          // Create direct database connection for credentials auth (Supabase)
          const { Pool } = require('pg');
          const tempPool = new Pool({
            connectionString: process.env.DATABASE_URL,
          });

          // Find user by email and get username for Django token auth
          const result = await tempPool.query(
            "SELECT id, email, username FROM auth_user WHERE email = $1",
            [email]
          );

          if (result.rows.length === 0) {
            await tempPool.end();
            return null; // user nahi mila
          }

          const user = result.rows[0];

          // Verify credentials with Django's auth backend
          const tokenResponse = await fetch(`${djangoBackendUrl}/api/token/`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              username: user.username,
              password,
            }),
          });

          const tokenData = tokenResponse.ok ? await tokenResponse.json() : null;

          await tempPool.end();

          if (!tokenResponse.ok) return null;

          return {
            id: user.id?.toString(),
            name: user.username,
            email: user.email,
            accessToken: tokenData?.access,
            refreshToken: tokenData?.refresh,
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

          // Create a direct connection for this callback to avoid env issues (Supabase)
          const { Pool } = require('pg');
          const tempPool = new Pool({
            connectionString: process.env.DATABASE_URL,
          });

          const result = await tempPool.query(
            "SELECT id FROM auth_user WHERE email = $1",
            [user.email]
          );

          if (result.rows.length === 0) {
            console.log("Creating new Google user:", user.email);
            // New Google user - create account using Django's auth_user table
            await tempPool.query(
              "INSERT INTO auth_user (username, email, password, is_active, is_staff, is_superuser, first_name, last_name, date_joined, last_login) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW(), NULL)",
              [user.email, user.email, "google_oauth", true, false, false, user.name || '', '']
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
        if (user.accessToken) token.accessToken = user.accessToken;
        if (user.refreshToken) token.refreshToken = user.refreshToken;
      }

      // For Google OAuth, ensure email is available
      if (account?.provider === "google" && profile?.email) {
        token.email = profile.email;
      }

      // Fetch onboarding status and update streak from Supabase profiles table
      if (token.email) {
        try {
          const { Pool } = require('pg');
          const tempPool = new Pool({
            connectionString: process.env.DATABASE_URL,
          });

          // Get user ID and profile info
          const userResult = await tempPool.query(
            "SELECT id FROM auth_user WHERE email = $1",
            [token.email]
          );

          if (userResult.rows.length > 0) {
            const userId = userResult.rows[0].id;

            // Check if user has completed onboarding and get streak info
            const profileResult = await tempPool.query(
              "SELECT display_name, streak_count FROM public.profiles WHERE user_id = $1",
              [userId]
            );

            token.onboardingComplete = profileResult.rows.length > 0 && !!profileResult.rows[0].display_name;
            const currentStreak =
              profileResult.rows.length > 0 && Number(profileResult.rows[0].streak_count) > 0
                ? Number(profileResult.rows[0].streak_count)
                : 1;
            token.streakCount = currentStreak;

            // ⏳ UPDATE STREAK LOGIC
            const lastLoginResult = await tempPool.query(
              "SELECT last_login FROM auth_user WHERE id = $1",
              [userId]
            );

            if (lastLoginResult.rows.length > 0) {
              const lastLogin = lastLoginResult.rows[0].last_login;
              const now = new Date();
              const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
              
              let newStreakCount = currentStreak;

              if (lastLogin) {
                const lastLoginDate = new Date(lastLogin);
                const lastLoginDay = new Date(lastLoginDate.getFullYear(), lastLoginDate.getMonth(), lastLoginDate.getDate());
                const yesterday = new Date(today);
                yesterday.setDate(yesterday.getDate() - 1);

                // Check if last login was exactly yesterday
                if (lastLoginDay.getTime() === yesterday.getTime()) {
                  newStreakCount = currentStreak + 1;
                } else if (lastLoginDay.getTime() < yesterday.getTime()) {
                  // Last login was more than 1 day ago, reset streak
                  newStreakCount = 1;
                }
                // If last login was today, don't change streak
              } else {
                newStreakCount = 1;
              }

              // Update streak in profiles table if user is onboarded
              if (profileResult.rows.length > 0) {
                await tempPool.query(
                  "UPDATE public.profiles SET streak_count = $1 WHERE user_id = $2",
                  [newStreakCount, userId]
                );
              }

              // Update last_login in auth_user
              await tempPool.query(
                "UPDATE public.auth_user SET last_login = NOW() WHERE id = $1",
                [userId]
              );

              token.streakCount = newStreakCount;
              console.log(`✅ Streak updated: ${newStreakCount} (user: ${token.email})`);
            }
          }

          await tempPool.end();
        } catch (error) {
          console.error("Error fetching onboarding/streak status:", error);
          token.onboardingComplete = false;
          token.streakCount = Number(token.streakCount) > 0 ? Number(token.streakCount) : 1;
        }
      }

      console.log("JWT callback - token:", { email: token.email, onboardingComplete: token.onboardingComplete, streakCount: token.streakCount });
      return token;
    },
    async session({ session, token }) {
      session.user = session.user || {};
      if (token.email) session.user.email = token.email;
      if (token.name) session.user.name = token.name;
      if (token.accessToken) session.accessToken = token.accessToken;
      if (token.refreshToken) session.refreshToken = token.refreshToken;
      session.streakCount = Number(token.streakCount) > 0 ? Number(token.streakCount) : 1;
      session.onboardingComplete = !!token.onboardingComplete;
      return session;
    },
    async redirect({ url, baseUrl }) {
      console.log("Redirect callback - URL:", url, "baseUrl:", baseUrl);

      // Always redirect to onboarding on first login (user can manually go to dashboard after)
      if (url === baseUrl || url === baseUrl + "/" || url === baseUrl + "/sign-in") {
        console.log("🎯 Post-login: Redirecting to onboarding");
        return baseUrl + "/onboarding";
      }

      if (url === "/dashboard" || url === baseUrl + "/dashboard") {
        console.log("🎯 Dashboard callback intercepted, redirecting to onboarding");
        return baseUrl + "/onboarding";
      }

      // If user is trying to go somewhere specific, allow it
      if (url.startsWith("/")) return baseUrl + url;
      if (url.startsWith(baseUrl)) return url;
      return baseUrl + "/onboarding";
    },
  },

  secret: process.env.NEXTAUTH_SECRET,
};

export default authOptions;
