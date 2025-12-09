"use client";

import {
  signIn as nextAuthSignIn,
  signOut as nextAuthSignOut,
} from "next-auth/react";

/**
 * Direct re-exports so components can do:
 *   import { signIn, signOut } from "@/app/utils/auth"
 */
export const signIn = nextAuthSignIn;
export const signOut = nextAuthSignOut;

/**
 * Helper: login with email/password using Credentials provider
 * Returns result without redirect so tum UI me error show kar sako.
 */
export async function loginWithCredentials(email: string, password: string) {
  return nextAuthSignIn("credentials", {
    redirect: false,
    email,
    password,
  });
}
