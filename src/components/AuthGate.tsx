"use client";

import React, { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Loader2, Lock } from "lucide-react";
import { isProtectedPath } from "@/lib/auth/session-config";
import { useAuth } from "@/components/AuthProvider";

export function AuthGate({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { configured, adminConfigured, loading, user, sessionSynced } = useAuth();

  const needsAuth = configured && isProtectedPath(pathname);
  const authorized = Boolean(user) && adminConfigured === true && sessionSynced;

  useEffect(() => {
    if (!needsAuth || loading || authorized) return;
    const next = encodeURIComponent(pathname);
    router.replace(`/login?auth=required&next=${next}`);
  }, [needsAuth, loading, authorized, pathname, router]);

  if (!needsAuth) {
    return <>{children}</>;
  }

  if (loading) {
    return (
      <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3 text-slate-600">
        <Loader2 className="h-6 w-6 animate-spin text-emerald-600" />
        <p className="text-sm font-medium">Verifying your session…</p>
      </div>
    );
  }

  if (!authorized) {
    return (
      <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3 text-slate-600">
        <Lock className="h-6 w-6 text-slate-500" />
        <p className="text-sm font-medium">Sign in required — redirecting to home…</p>
      </div>
    );
  }

  return <>{children}</>;
}
