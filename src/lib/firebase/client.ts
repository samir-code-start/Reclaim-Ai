"use client";

import { getApp, getApps, initializeApp, type FirebaseApp } from "firebase/app";
import { getAuth, type Auth } from "firebase/auth";
import { hasFirebaseClientConfig } from "@/lib/auth/session-config";

function readClientEnv() {
  // Static property reads are required so Next.js inlines NEXT_PUBLIC_* into the client bundle.
  return {
    apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
    authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
    appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
    messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  };
}

let cachedApp: FirebaseApp | null = null;
let cachedAuth: Auth | null = null;

export function isFirebaseClientConfigured(): boolean {
  return hasFirebaseClientConfig(readClientEnv());
}

export function getFirebaseClientApp(): FirebaseApp | null {
  if (typeof window === "undefined") return null;
  if (cachedApp) return cachedApp;

  const env = readClientEnv();
  if (!hasFirebaseClientConfig(env)) return null;

  cachedApp = getApps().length > 0 ? getApp() : initializeApp(env);
  return cachedApp;
}

export function getFirebaseClientAuth(): Auth | null {
  if (typeof window === "undefined") return null;
  if (cachedAuth) return cachedAuth;

  const app = getFirebaseClientApp();
  if (!app) return null;

  cachedAuth = getAuth(app);
  return cachedAuth;
}
