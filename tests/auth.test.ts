import { describe, expect, it } from "vitest";
import {
  DEFAULT_SESSION_COOKIE_NAME,
  SESSION_EXPIRES_IN_SECONDS,
  buildSessionCookieOptions,
  checkFirebaseProjectMatch,
  extractSafeSessionUser,
  getSessionCookieName,
  hasFirebaseAdminConfig,
  hasFirebaseClientConfig,
  isConfiguredValue,
  isProtectedPath,
  mapFirebaseAuthError,
  normalizePrivateKey,
  sanitizeNextPath,
} from "@/lib/auth/session-config";

describe("auth session config helpers", () => {
  it("validates configured values and rejects placeholders", () => {
    expect(isConfiguredValue(undefined)).toBe(false);
    expect(isConfiguredValue("")).toBe(false);
    expect(isConfiguredValue("   ")).toBe(false);
    expect(isConfiguredValue("replace_me")).toBe(false);
    expect(isConfiguredValue("REPLACE_ME")).toBe(false);
    expect(isConfiguredValue("my-project-id")).toBe(true);
  });

  it("sanitizes session cookie name and falls back to __session", () => {
    expect(getSessionCookieName(undefined)).toBe(DEFAULT_SESSION_COOKIE_NAME);
    expect(getSessionCookieName("")).toBe(DEFAULT_SESSION_COOKIE_NAME);
    expect(getSessionCookieName("bad name;drop")).toBe(DEFAULT_SESSION_COOKIE_NAME);
    expect(getSessionCookieName("__session")).toBe("__session");
    expect(getSessionCookieName("reclaim_session")).toBe("reclaim_session");
  });

  it("builds strict HttpOnly session cookie options", () => {
    const prod = buildSessionCookieOptions(true);
    expect(prod).toEqual({
      httpOnly: true,
      secure: true,
      sameSite: "lax",
      path: "/",
      maxAge: SESSION_EXPIRES_IN_SECONDS,
    });

    const dev = buildSessionCookieOptions(false, 0);
    expect(dev.httpOnly).toBe(true);
    expect(dev.secure).toBe(false);
    expect(dev.sameSite).toBe("lax");
    expect(dev.maxAge).toBe(0);
  });

  it("normalizes quoted and escaped Firebase private keys", () => {
    expect(normalizePrivateKey("replace_me")).toBeNull();
    expect(normalizePrivateKey("")).toBeNull();
    expect(normalizePrivateKey('"line1\\nline2\\nline3"')).toBe("line1\nline2\nline3");
    expect(normalizePrivateKey("line1\\nline2")).toBe("line1\nline2");
  });

  it("checks required Firebase client and admin config shapes", () => {
    expect(
      hasFirebaseClientConfig({
        apiKey: "key",
        authDomain: "app.firebaseapp.com",
        projectId: "proj",
        appId: "1:123:web:abc",
        messagingSenderId: "123",
      }),
    ).toBe(true);

    expect(
      hasFirebaseClientConfig({
        apiKey: "replace_me",
        authDomain: "app.firebaseapp.com",
        projectId: "proj",
        appId: "1:123:web:abc",
        messagingSenderId: "123",
      }),
    ).toBe(false);

    expect(
      hasFirebaseAdminConfig({
        projectId: "proj",
        clientEmail: "svc@proj.iam.gserviceaccount.com",
        privateKey: '"a\\nb"',
      }),
    ).toBe(true);

    expect(
      hasFirebaseAdminConfig({
        projectId: "proj",
        clientEmail: "svc@proj.iam.gserviceaccount.com",
        privateKey: "replace_me",
      }),
    ).toBe(false);
  });



  it("maps Firebase auth error codes to safe messages", () => {
    expect(mapFirebaseAuthError("auth/invalid-credential")).toBe("Invalid email or password.");
    expect(mapFirebaseAuthError("auth/email-already-in-use")).toContain("already exists");
    expect(mapFirebaseAuthError("auth/operation-not-allowed")).toContain("not enabled");
    expect(mapFirebaseAuthError("auth/configuration-not-found")).toContain(
      "auth/configuration-not-found",
    );
    expect(mapFirebaseAuthError("auth/unknown-code")).toBe(
      "Authentication failed (auth/unknown-code). Please try again.",
    );
    expect(mapFirebaseAuthError(undefined)).toBe("Authentication failed. Please try again.");
  });

  it("extracts only safe user metadata from decoded tokens", () => {
    const anon = extractSafeSessionUser({
      uid: "anon-123",
      firebase: { sign_in_provider: "anonymous" },
      role: "authenticated",
    });
    expect(anon).toEqual({
      uid: "anon-123",
      email: null,
      isAnonymous: true,
      emailVerified: false,
      role: "authenticated",
    });

    const emailUser = extractSafeSessionUser({
      uid: "user-456",
      email: "demo@example.com",
      email_verified: true,
      firebase: { sign_in_provider: "password" },
    });
    expect(emailUser).toEqual({
      uid: "user-456",
      email: "demo@example.com",
      isAnonymous: false,
      emailVerified: true,
      role: null,
    });
  });

  it("identifies protected app paths correctly", () => {
    expect(isProtectedPath("/dashboard")).toBe(true);
    expect(isProtectedPath("/dashboard/overview")).toBe(true);
    expect(isProtectedPath("/invoices/new")).toBe(true);
    expect(isProtectedPath("/buyer/123")).toBe(true);
    expect(isProtectedPath("/settings")).toBe(true);

    expect(isProtectedPath("/")).toBe(false);
    expect(isProtectedPath("/login")).toBe(false);
    expect(isProtectedPath("/about")).toBe(false);
    expect(isProtectedPath("/api/auth/session")).toBe(false);
  });

  it("sanitizes post-login next redirects and blocks open redirects", () => {
    expect(sanitizeNextPath("/dashboard")).toBe("/dashboard");
    expect(sanitizeNextPath("/buyer/abc?tab=drafts")).toBe("/buyer/abc?tab=drafts");
    expect(sanitizeNextPath(undefined)).toBe("/dashboard");
    expect(sanitizeNextPath("")).toBe("/dashboard");
    expect(sanitizeNextPath("https://evil.com")).toBe("/dashboard");
    expect(sanitizeNextPath("//evil.com/phish")).toBe("/dashboard");
    expect(sanitizeNextPath("/\\evil.com")).toBe("/dashboard");
  });

  it("checks client and admin Firebase project ID consistency", () => {
    expect(checkFirebaseProjectMatch(undefined, undefined)).toBe(true);
    expect(checkFirebaseProjectMatch("replace_me", "proj-a")).toBe(true);
    expect(checkFirebaseProjectMatch("proj-a", "replace_me")).toBe(true);
    expect(checkFirebaseProjectMatch("proj-a", "proj-a")).toBe(true);
    expect(checkFirebaseProjectMatch(" proj-a ", "proj-a")).toBe(true);
    expect(checkFirebaseProjectMatch("proj-a", "proj-b")).toBe(false);
  });
});
