"use client";

import { signOut } from "next-auth/react";

let leaving = false;
export function isSigningOut() { return leaving; }

export async function signOutToLogin() {
  // Prevent the session boundary from racing the explicit logout navigation.
  leaving = true;
  try {
    await signOut({ redirect: false });
    window.location.replace("/login");
  } catch (error) {
    leaving = false;
    throw error;
  }
}
