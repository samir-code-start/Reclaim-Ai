import { allowsCookieMutation } from "@/lib/auth/request-origin";
import { NextResponse } from "next/server";
import { buildSessionCookieOptions } from "@/lib/auth/session-config";
import {
  getFirebaseAdminAuth,
  resolveSessionCookieName,
  verifySessionCookieForSignOut,
} from "@/lib/firebase/admin";

export const runtime = "nodejs";

export async function POST(req: Request) {
  if (!allowsCookieMutation(req)) return Response.json({error:"Request denied"},{status:403});
  const cookieName = resolveSessionCookieName();
  const isProduction = process.env.NODE_ENV === "production";

  let everywhere = false;
  try {
    const body = await req.json();
    everywhere = Boolean(body && typeof body === "object" && (body as { everywhere?: unknown }).everywhere === true);
  } catch {
    everywhere = false;
  }

  let revoked: boolean | undefined;
  let warning: string | undefined;

  if (everywhere) {
    // Only revoke refresh tokens on explicit global sign-out; normal logout clears this browser only.
    try {
      const identity = await verifySessionCookieForSignOut();
      const adminAuth = getFirebaseAdminAuth();
      if (identity && adminAuth) {
        await adminAuth.revokeRefreshTokens(identity.uid);
        revoked = true;
      } else {
        revoked = false;
        warning = "Could not verify active session for global revocation; current browser session cleared.";
      }
    } catch {
      revoked = false;
      warning = "Global token revocation failed; current browser session was cleared.";
    }
  }

  const res = NextResponse.json({
    ok: true,
    ...(revoked !== undefined ? { revoked } : {}),
    ...(warning ? { warning } : {}),
  });
  res.cookies.set(cookieName, "", buildSessionCookieOptions(isProduction, 0));
  return res;
}
