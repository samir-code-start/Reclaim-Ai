"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Loader2,
  Lock,
  LogIn,
  LogOut,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import { sanitizeNextPath } from "@/lib/auth/session-config";
import { useAuth } from "@/components/AuthProvider";


interface AuthCardProps {
  redirectTo?: string;
  authRequiredNotice?: boolean;
  title?: string;
  subtitle?: string;
  showSignOutRedirectHome?: boolean;
}

export function AuthCard({
  redirectTo = "/dashboard",
  authRequiredNotice = false,
  title = "Your Reclaim account",
  subtitle = "Sign in or create an account to open your personal dashboard.",
  showSignOutRedirectHome = false,
}: AuthCardProps) {
  const router = useRouter();
  const safeRedirect = sanitizeNextPath(redirectTo, "/dashboard");
  const {
    configured,
    judgeMode,
    adminConfigured,
    loading,
    judgeEntryEnabled,
    user,
    sessionSynced,
    error,
    signInWithEmail, signUpWithEmail, clearError,
    enterJudgeDemo,
    signOut,
  } = useAuth();

  const [register,setRegister]=useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (judgeMode) return <Link className="underline" href="/dashboard">Return to synthetic demo</Link>;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) return;
    setSubmitting(true);
    const ok = await (register ? signUpWithEmail : signInWithEmail)(email, password);
    setSubmitting(false);
    if (ok) {
      router.push(safeRedirect);
    }
  };

  const handleJudgeEntry = async () => {
    setSubmitting(true);
    if (!await enterJudgeDemo()) setSubmitting(false);
  };

  const handleSignOut = async (everywhere: boolean = false) => {
    setSubmitting(true);
    await signOut(everywhere);
    setSubmitting(false);
    if (showSignOutRedirectHome) {
      router.push("/");
    }
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="mb-5 space-y-1.5">
        <div className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
          <Lock className="h-3 w-3 text-emerald-600" />
          Private accounts require sign-in
        </div>
        <h2 className="text-xl font-bold text-slate-900">{title}</h2>
        <p className="text-xs leading-relaxed text-slate-600">{judgeEntryEnabled ? subtitle : "Sign in to your personal dashboard."}</p>
      </div>

      {authRequiredNotice && !user && (
        <div className="mb-4 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
          <span>Please sign in to access your private workspace.</span>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center gap-2 py-8 text-sm text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" />
          Checking session…
        </div>
      ) : user ? (
        <div className="space-y-4">
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4">
            <div className="flex items-start gap-3">
              <UserCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" />
              <div className="min-w-0 space-y-1">
                <p className="truncate text-sm font-semibold text-emerald-900">
                  {user.email ?? "Signed-in User"}
                </p>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  <span className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-white px-2 py-0.5 text-[11px] font-medium text-emerald-800">
                    <CheckCircle2 className="h-3 w-3" />
                    {sessionSynced ? "Session verified" : "Client auth active"}
                  </span>

                </div>
              </div>
            </div>
          </div>

          {adminConfigured === false && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              Server <code className="rounded bg-amber-100 px-1">FIREBASE_ADMIN_*</code> env vars
              are not set yet, so the HttpOnly session cookie was skipped.
            </div>
          )}

          <div className="flex flex-col gap-2">
            <Link
              href={safeRedirect}
              className="entry-primary inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white transition"
            >
              <span>Open Dashboard</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleSignOut(false)}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <LogOut className="h-4 w-4" />
              )}
              Sign Out
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleSignOut(true)}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
            >
              Sign out of all devices
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {!configured && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-900">
              <strong>Local demo mode:</strong> Firebase client env vars are not configured yet. Use
              Try Demo below to explore locally.
            </div>
          )}

          {error && (
            <div role="alert" className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {configured && (
            <>


              <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
                {[false,true].map(create=><button key={String(create)} type="button" disabled={submitting}
                  aria-pressed={register===create} onClick={()=>{setRegister(create);clearError();setPassword("");}}
                  className="min-h-11 rounded-lg text-sm font-medium aria-pressed:bg-white aria-pressed:shadow-sm">
                  {create ? "Create Account" : "Sign In"}
                </button>)}
              </div>
              <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
                <div>
                  <label
                    htmlFor="auth-email"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Email
                  </label>
                  <input
                    id="auth-email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-emerald-600 focus:outline-none focus:ring-1 focus:ring-emerald-600"
                  />
                </div>

                <div>
                  <label
                    htmlFor="auth-password"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Password
                  </label>
                  <input
                    id="auth-password"
                    type="password"
                    required
                    minLength={6}
                    autoComplete={register ? "new-password" : "current-password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={"••••••••"}
                    className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-emerald-600 focus:outline-none focus:ring-1 focus:ring-emerald-600"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting || adminConfigured !== true}
                  className="inline-flex w-full items-center justify-center gap-2 entry-primary px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50"
                >
                  {submitting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <LogIn className="h-4 w-4" />
                  )}
                  {register ? "Create Account" : "Sign In"}
                </button>
              </form>

              {adminConfigured === false && (
                <p className="text-[11px] text-amber-800">
                  Private sign-in is unavailable until the server is configured.
                </p>
              )}

              {judgeEntryEnabled && (
                <div className="relative">
                  <div className="absolute inset-0 flex items-center">
                    <span className="w-full border-t border-slate-200" />
                  </div>
                  <div className="relative flex justify-center text-[11px] uppercase tracking-wide text-slate-400">
                    <span className="bg-white px-2">or explore sample data</span>
                  </div>
                </div>
              )}
            </>
          )}

          {judgeEntryEnabled && (
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleJudgeEntry()}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-900 transition hover:bg-slate-50 disabled:opacity-50"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ShieldCheck className="h-4 w-4" />
              )}
              Try Demo
            </button>
          )}
        </div>
      )}
    </div>
  );
}
