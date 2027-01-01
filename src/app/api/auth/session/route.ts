import { allowsCookieMutation } from "@/lib/auth/request-origin";
import { NextResponse } from "next/server";
import { z } from "zod";
import {
  AUTH_ROLE_CLAIM,
  SESSION_EXPIRES_IN_MS,
  buildSessionCookieOptions,
  extractSafeSessionUser,
} from "@/lib/auth/session-config";
import {
  ensureAuthenticatedRoleClaim,
  getFirebaseAdminAuth,
  isFirebaseAdminConfigured,
  isFirebaseProjectConsistent,
  resolveSessionCookieName,
  verifyAccountSession,
} from "@/lib/firebase/admin";

export const runtime = "nodejs";

const SessionRequestSchema = z.object({
  idToken: z.string().min(10).max(8192),
});

function getSafeErrorCode(err: unknown): string | undefined {
  if (err && typeof err === "object" && "code" in err && typeof err.code === "string") {
    const code = err.code.trim();
    if (/^[A-Za-z0-9/_-]{1,64}$/.test(code)) return code;
  }
  return undefined;
}

export async function GET() {
  const configured = isFirebaseAdminConfigured() && isFirebaseProjectConsistent();
  // Legacy JUDGE_ENTRY_ENABLED is deprecated as a disable switch: public Try Demo
  // always remains accessible, synthetic-only, and login-free.
  const judgeEntryEnabled = true;

  if (!configured) {
    return NextResponse.json({
      configured: false,
      configError: isFirebaseProjectConsistent() ? undefined : "PROJECT_MISMATCH",
      judgeEntryEnabled,
      user: null,
    });
  }

  const user = await verifyAccountSession();
  return NextResponse.json({
    configured: true,
    judgeEntryEnabled,
    user,
  });
}

export async function POST(req: Request) {
  if (!allowsCookieMutation(req)) return Response.json({error:"Request denied"},{status:403});
  if (!isFirebaseProjectConsistent()) {
    return NextResponse.json(
      {
        error: "CONFIG_MISMATCH",
        message: "Firebase client and server project configuration do not match.",
      },
      { status: 500 },
    );
  }
  let adminAuth;
  try {
    adminAuth = getFirebaseAdminAuth();
  } catch (err) {
    const code = getSafeErrorCode(err);
    return NextResponse.json(
      {
        error: "ADMIN_INIT_FAILED",
        code,
        message: code
          ? `Firebase Admin SDK failed to initialize (${code}). Check FIREBASE_ADMIN_* settings.`
          : "Firebase Admin SDK failed to initialize. Check FIREBASE_ADMIN_* settings.",
      },
      { status: 500 },
    );
  }

  if (!adminAuth) {
    return NextResponse.json(
      {
        error: "AUTH_NOT_CONFIGURED",
        message: "Firebase Admin SDK is not configured on the server.",
      },
      { status: 503 },
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return NextResponse.json(
      { error: "INVALID_JSON", message: "Request body must be valid JSON." },
      { status: 400 },
    );
  }

  const parsed = SessionRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "INVALID_TOKEN", message: "Missing or invalid ID token." },
      { status: 400 },
    );
  }

  try {
    const { idToken } = parsed.data;
    const decoded = await adminAuth.verifyIdToken(idToken, true);
    if (decoded.firebase?.sign_in_provider !== "password") {
      return NextResponse.json(
        { error: "PASSWORD_REQUIRED", message: "Use email and password for a private account." },
        { status: 403 },
      );
    }

    // Fail closed if custom claim sync fails so users never receive a session
    // cookie whose Firebase JWT lacks role="authenticated" (which would 403 on Supabase).
    let claimUpdated = false;
    let role: string | null = typeof decoded.role === "string" ? decoded.role : null;
    try {
      const claimResult = await ensureAuthenticatedRoleClaim(adminAuth, decoded);
      claimUpdated = claimResult.claimUpdated;
      role = claimResult.role;
    } catch {
      return NextResponse.json(
        {
          error: "CLAIM_SYNC_FAILED",
          message: "Could not prepare your workspace access claim. Please try signing in again.",
        },
        { status: 503 },
      );
    }

    if (role !== AUTH_ROLE_CLAIM) {
      return NextResponse.json(
        {
          error: "CLAIM_SYNC_FAILED",
          message: "Account role claim is not compatible with private workspace access.",
        },
        { status: 503 },
      );
    }

    const sessionCookie = await adminAuth.createSessionCookie(idToken, {
      expiresIn: SESSION_EXPIRES_IN_MS,
    });

    const cookieName = resolveSessionCookieName();
    const isProduction = process.env.NODE_ENV === "production";
    const safeUser = extractSafeSessionUser({ ...decoded, role });

    const res = NextResponse.json({
      user: {...safeUser, workspaceAccess:true},
      claimUpdated,
    });
    res.cookies.set(cookieName, sessionCookie, buildSessionCookieOptions(isProduction));
    return res;
  } catch (err) {
    const code = getSafeErrorCode(err);
    return NextResponse.json(
      {
        error: "UNAUTHORIZED",
        code,
        message: code
          ? `Could not verify sign-in token (${code}). Please try signing in again.`
          : "Could not verify sign-in token. Please sign in again.",
      },
      { status: 401 },
    );
  }
}
