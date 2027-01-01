export const DEFAULT_SESSION_COOKIE_NAME = "__session";
export const SESSION_EXPIRES_IN_MS = 5 * 24 * 60 * 60 * 1000; // 5 days
export const SESSION_EXPIRES_IN_SECONDS = Math.floor(SESSION_EXPIRES_IN_MS / 1000);
export const AUTH_ROLE_CLAIM = "authenticated";
export const PROTECTED_PATH_PREFIXES = [
  "/dashboard",
  "/invoices",
  "/buyer",
  "/settings",
] as const;

const COOKIE_NAME_RE = /^[A-Za-z0-9_-]{1,64}$/;

export function isProtectedPath(pathname: string): boolean {
  return PROTECTED_PATH_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

export function sanitizeNextPath(
  raw: string | null | undefined,
  fallback: string = "/dashboard",
): string {
  if (!raw) return fallback;
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.includes("\\")) {
    return fallback;
  }
  return trimmed;
}

export interface FirebaseClientEnvInput {
  apiKey?: string;
  authDomain?: string;
  projectId?: string;
  appId?: string;
  messagingSenderId?: string;
}

export interface FirebaseAdminEnvInput {
  projectId?: string;
  clientEmail?: string;
  privateKey?: string;
}

export interface SafeSessionUser {
  workspaceAccess?: boolean;
  uid: string;
  email: string | null;
  isAnonymous: boolean;
  emailVerified: boolean;
  role: string | null;
}

export function isConfiguredValue(value: string | undefined | null): value is string {
  if (!value) return false;
  const trimmed = value.trim();
  if (!trimmed) return false;
  const lower = trimmed.toLowerCase();
  return lower !== "replace_me" && lower !== "your_value_here";
}

export function checkFirebaseProjectMatch(
  clientProjectId?: string | null,
  adminProjectId?: string | null,
): boolean {
  if (!isConfiguredValue(clientProjectId) || !isConfiguredValue(adminProjectId)) {
    return true;
  }
  return clientProjectId.trim() === adminProjectId.trim();
}

export function getSessionCookieName(envValue?: string): string {
  if (!envValue) return DEFAULT_SESSION_COOKIE_NAME;
  const trimmed = envValue.trim();
  return COOKIE_NAME_RE.test(trimmed) ? trimmed : DEFAULT_SESSION_COOKIE_NAME;
}

export function buildSessionCookieOptions(
  isProduction: boolean,
  maxAgeSeconds: number = SESSION_EXPIRES_IN_SECONDS,
) {
  return {
    httpOnly: true,
    secure: isProduction,
    sameSite: "lax" as const,
    path: "/",
    maxAge: maxAgeSeconds,
  };
}

export function normalizePrivateKey(raw?: string): string | null {
  if (!isConfiguredValue(raw)) return null;
  let value = raw.trim();
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    value = value.slice(1, -1);
  }
  const normalized = value.replace(/\\n/g, "\n").trim();
  return normalized.length > 0 ? normalized : null;
}

export function hasFirebaseClientConfig(env: FirebaseClientEnvInput): boolean {
  return (
    isConfiguredValue(env.apiKey) &&
    isConfiguredValue(env.authDomain) &&
    isConfiguredValue(env.projectId) &&
    isConfiguredValue(env.appId) &&
    isConfiguredValue(env.messagingSenderId)
  );
}

export function hasFirebaseAdminConfig(env: FirebaseAdminEnvInput): boolean {
  return (
    isConfiguredValue(env.projectId) &&
    isConfiguredValue(env.clientEmail) &&
    normalizePrivateKey(env.privateKey) !== null
  );
}


export function mapFirebaseAuthError(code?: string): string {
  switch (code) {
    case "auth/invalid-credential":
    case "auth/user-not-found":
    case "auth/wrong-password":
      return "Invalid email or password.";
    case "auth/email-already-in-use":
      return "An account with this email already exists. Try signing in instead.";
    case "auth/invalid-email":
      return "Please enter a valid email address.";
    case "auth/weak-password":
    case "auth/missing-password":
      return "Password must be at least 6 characters.";
    case "auth/operation-not-allowed":
    case "auth/admin-restricted-operation":
      return "This sign-in method is not enabled in Firebase Console yet.";
    case "auth/configuration-not-found":
      return "Firebase Auth is not initialized in the Firebase Console yet (auth/configuration-not-found).";
    case "auth/invalid-api-key":
      return "Firebase API key is invalid (auth/invalid-api-key). Check NEXT_PUBLIC_FIREBASE_API_KEY.";
    case "auth/user-disabled":
      return "This account has been disabled in Firebase Auth.";
    case "auth/too-many-requests":
      return "Too many attempts. Please wait a moment and try again.";
    case "auth/network-request-failed":
      return "Network error contacting Firebase Auth. Check your connection.";
    case "auth/unauthorized-domain":
      return "This domain is not authorized in Firebase Auth settings.";
    default:
      return code
        ? `Authentication failed (${code}). Please try again.`
        : "Authentication failed. Please try again.";
  }
}

export function extractSafeSessionUser(decoded: {
  uid: string;
  email?: string;
  email_verified?: boolean;
  role?: unknown;
  firebase?: { sign_in_provider?: string };
}): SafeSessionUser {
  return {
    uid: decoded.uid,
    email: decoded.email ?? null,
    isAnonymous: decoded.firebase?.sign_in_provider === "anonymous",
    emailVerified: Boolean(decoded.email_verified),
    role: typeof decoded.role === "string" ? decoded.role : null,
  };
}
