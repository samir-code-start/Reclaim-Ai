import { isConfiguredValue } from "./session-config";

// Determines whether to show the private account UI. Data APIs always require authentication.
// Legacy JUDGE_ENTRY_ENABLED is intentionally NOT treated as a private-mode trigger so
// public Try Demo remains unconditionally accessible and login-free.
export function privateModeRequired() {
  return (
    process.env.NEXT_PUBLIC_DEMO_MODE === "false" ||
    [
      process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
      process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
      process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
      process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
      process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
      process.env.FIREBASE_ADMIN_PROJECT_ID,
      process.env.FIREBASE_ADMIN_CLIENT_EMAIL,
      process.env.FIREBASE_ADMIN_PRIVATE_KEY,
      process.env.NEXT_PUBLIC_SUPABASE_URL,
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    ].some((value) => isConfiguredValue(value))
  );
}
