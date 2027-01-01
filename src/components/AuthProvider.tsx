"use client";

import { switchDemo } from "@/lib/local-workspace";
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  type User,
} from "firebase/auth";
import {
  mapFirebaseAuthError,
  type SafeSessionUser,
} from "@/lib/auth/session-config";
import { getFirebaseClientAuth, isFirebaseClientConfigured } from "@/lib/firebase/client";

interface AuthContextValue {
  judgeMode: boolean;
  configured: boolean;
  adminConfigured: boolean | null;
  loading: boolean;
  judgeEntryEnabled: boolean;
  user: SafeSessionUser | null;
  sessionSynced: boolean;
  error: string | null;
  signInWithEmail: (email: string, password: string) => Promise<boolean>;
  signUpWithEmail: (email: string, password: string) => Promise<boolean>;
  enterJudgeDemo: () => Promise<boolean>;
  signOut: (everywhere?: boolean) => Promise<void>;
  getIdToken: (forceRefresh?: boolean) => Promise<string | null>;
  clearError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function extractErrorCode(err: unknown): string | undefined {
  if (err && typeof err === "object" && "code" in err && typeof err.code === "string") {
    return err.code;
  }
  return undefined;
}

const DEMO_TAB = "reclaim-demo-active";


type ProviderProps = { children: React.ReactNode; privateRequired: boolean; judgeEnabled: boolean };

export function AuthProvider(props: ProviderProps) {
  const [judgeMode, setJudgeMode] = useState<boolean | null>(null);
  useEffect(() => {
    try {
      setJudgeMode(props.judgeEnabled && sessionStorage.getItem(DEMO_TAB) === "1");
    } catch {
      setJudgeMode(false);
    }
  }, [props.judgeEnabled]);
  // Resolve tab mode before subscribing to Firebase or loading any workspace.
  if (judgeMode === null) return <p role="status">Opening Reclaim…</p>;
  return <RuntimeProvider {...props} judgeMode={judgeMode} />;
}

function RuntimeProvider({ children, privateRequired, judgeEnabled: judgeEntryEnabled, judgeMode }: ProviderProps & {judgeMode:boolean}) {
  const configured = !judgeMode && (privateRequired || isFirebaseClientConfigured());
  const [adminConfigured, setAdminConfigured] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<SafeSessionUser | null>(null);
  const [sessionSynced, setSessionSynced] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fbUserRef = useRef<User | null>(null);
  const pending = useRef<AbortController | null>(null);
  const signingIn = useRef(false);

  const clearIdentity = useCallback(() => {
    pending.current?.abort();
    fbUserRef.current = null;
    setUser(null);
    setSessionSynced(false);
  }, []);

  // Only an explicit password action may create a cookie. Restoring a Firebase
  // identity must never silently renew an expired or mismatched server session.
  useEffect(() => {
    if (!configured) {
      setLoading(false);
      return;
    }
    const auth = getFirebaseClientAuth();
    if (!auth) {
      setAdminConfigured(false);
      setError("Private sign-in configuration is incomplete.");
      setLoading(false);
      return;
    }

    async function verify(identity: User | null) {
      if (signingIn.current) return;
      pending.current?.abort();
      const controller = new AbortController();
      pending.current = controller;
      const { signal } = controller;
      try {
        const response = await fetch("/api/auth/session", { cache: "no-store", signal });
        const data = response.ok ? await response.json() : null;
        if (signal.aborted || auth?.currentUser !== identity) return;
        setAdminConfigured(data?.configured === true);
        if (!identity) return;
        if (!identity.isAnonymous && data?.configured === true && data.user?.uid === identity.uid) {
          fbUserRef.current = identity;
          setUser(data.user);
          setSessionSynced(true);
        } else {
          setError("Session expired. Sign in again to continue.");
          clearIdentity();
          setLoading(false);
        }
      } catch {
        if (signal.aborted) return;
        setAdminConfigured(false);
        clearIdentity();
        setLoading(false);
        setError("Cannot verify your session. Reconnect and reload.");
      } finally {
        if (!signal.aborted) setLoading(false);
      }
    }

    const unsubscribe = onAuthStateChanged(auth, identity => {
      if (signingIn.current) return;
      clearIdentity();
      setLoading(Boolean(identity));
      void verify(identity);
    });
    const recheck = () => {
      if (fbUserRef.current && !document.hidden) void verify(auth.currentUser);
    };
    const timer = window.setInterval(recheck, 60000);
    window.addEventListener("focus", recheck);
    window.addEventListener("pageshow", recheck);
    document.addEventListener("visibilitychange", recheck);
    return () => {
      unsubscribe();
      pending.current?.abort();
      window.clearInterval(timer);
      window.removeEventListener("focus", recheck);
      window.removeEventListener("pageshow", recheck);
      document.removeEventListener("visibilitychange", recheck);
    };
  }, [configured, clearIdentity]);

  const authenticate = useCallback(async (email: string, password: string, register: boolean) => {
    if (!configured || !adminConfigured || signingIn.current) return false;
    const auth = getFirebaseClientAuth();
    if (!auth) return false;
    signingIn.current = true;
    setError(null);
    clearIdentity();
    const controller = new AbortController();
    pending.current = controller;
    const { signal } = controller;
    try {
      const action = register ? createUserWithEmailAndPassword : signInWithEmailAndPassword;
      const { user: identity } = await action(auth, email.trim(), password);
      for (const refresh of [false, true]) {
        const idToken = await identity.getIdToken(refresh);
        if (signal.aborted || auth.currentUser !== identity) return false;
        const response = await fetch("/api/auth/session", {
          method: "POST", signal, headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ idToken }),
        });
        const data = await response.json().catch(()=>null);
        if (signal.aborted || auth.currentUser !== identity) return false;
        if (!response.ok || data?.user?.uid !== identity.uid) {
          setError(response.status===503 ? "Sign-in is temporarily unavailable. Try again shortly." :
            register ? "Your account was created. Please sign in to finish." :
            "Your session could not be verified. Sign in again.");
          await firebaseSignOut(auth);
          return false;
        }
        if (data.claimUpdated && !refresh) continue;
        const check=await fetch("/api/auth/session",{cache:"no-store",signal});
        const restored=check.ok ? await check.json() : null;
        if (signal.aborted || auth.currentUser!==identity) return false;
        if (restored?.user?.uid!==identity.uid) {
          setError("Your session could not be saved. Allow cookies for this site and try again.");
          await firebaseSignOut(auth);
          return false;
        }
        fbUserRef.current = identity;
        setUser(restored.user);
        setSessionSynced(true);
        return true;
      }
      return false;
    } catch (err) {
      if (!signal.aborted) setError(mapFirebaseAuthError(extractErrorCode(err)));
      return false;
    } finally {
      signingIn.current = false;
    }
  }, [configured, adminConfigured, clearIdentity]);

  const signInWithEmail = useCallback((email: string, password: string) =>
    authenticate(email, password, false), [authenticate]);
  const signUpWithEmail = useCallback((email: string, password: string) =>
    authenticate(email, password, true), [authenticate]);

  const enterJudgeDemo = useCallback(async (): Promise<boolean> => {
    if (!judgeEntryEnabled) return false;
    try {
      switchDemo(true);
      return true;
    } catch {
      setError("Enable tab storage to use the synthetic demo.");
      return false;
    }
  }, [judgeEntryEnabled]);

  const signOut = useCallback(async (everywhere: boolean = false) => {
    if (judgeMode) {
      switchDemo(false);
      return;
    }
    setError(null);
    const auth = getFirebaseClientAuth();
    clearIdentity();
    try {
      const response = await fetch("/api/auth/signout", {
        method: "POST",
        headers: everywhere ? { "Content-Type": "application/json" } : undefined,
        body: everywhere ? JSON.stringify({ everywhere: true }) : undefined,
      });
      if (everywhere) {
        const data = await response.json().catch(() => null);
        if (data?.revoked === false && typeof data?.warning === "string") {
          setError(data.warning);
        }
      }
    } catch {
      setError("Could not clear the server session. Reconnect before leaving this device.");
    }
    if (auth) {
      await firebaseSignOut(auth).catch(() => undefined);
    }
    setUser(null);
    setSessionSynced(false);
  }, [judgeMode, clearIdentity]);

  const getIdToken = useCallback(async (forceRefresh: boolean = false): Promise<string | null> => {
    const fbUser = fbUserRef.current;
    if (!fbUser) return null;
    try {
      return await fbUser.getIdToken(forceRefresh);
    } catch {
      return null;
    }
  }, []);

  const clearError = useCallback(() => setError(null), []);

  const value = useMemo<AuthContextValue>(
    () => ({
      judgeMode,
      configured,
      adminConfigured,
      loading,
      judgeEntryEnabled,
      user,
      sessionSynced,
      error,
      signInWithEmail,
      signUpWithEmail,
      enterJudgeDemo,
      signOut,
      getIdToken,
      clearError,
    }),
    [
      judgeMode,
      configured,
      adminConfigured,
      loading,
      judgeEntryEnabled,
      user,
      sessionSynced,
      error,
      signInWithEmail,
      signUpWithEmail,
      enterJudgeDemo,
      signOut,
      getIdToken,
      clearError,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
