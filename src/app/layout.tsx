import { AuthProvider } from "@/components/AuthProvider";
import { AuthGate } from "@/components/AuthGate";
import { privateModeRequired } from "@/lib/auth/private-mode";
import { connection } from "next/server";
import type { Metadata } from "next";
import "@fontsource/ibm-plex-sans/latin-400.css";
import "@fontsource/ibm-plex-sans/latin-500.css";
import "@fontsource/ibm-plex-sans/latin-600.css";
import "@fontsource/ibm-plex-sans/latin-700.css";
import "@fontsource/ibm-plex-mono/latin-400.css";
import "@fontsource/ibm-plex-mono/latin-500.css";
import "@fontsource/ibm-plex-mono/latin-600.css";
import "./globals.css";
import { ReclaimProvider } from "@/components/ReclaimProvider";
import { AppShell } from "@/components/AppShell";

export const metadata: Metadata = {
  title: "Reclaim AI — Get paid what you are owed, with proof",
  description:
    "MSMED Act delayed-payment recovery copilot for Indian micro and small suppliers. Pure deterministic engine, confirm gate, and grounded AI follow-ups.",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  await connection();
  return (
    <html lang="en">
      <body className="min-h-screen bg-[#f8fafc] font-sans text-[#0f172a] antialiased">
        {/* Legacy JUDGE_ENTRY_ENABLED is deprecated: public Try Demo stays unconditionally accessible and Firebase-free. */}
        <AuthProvider privateRequired={Boolean(process.env.VERCEL) || process.env.RECLAIM_WEB === "1" || privateModeRequired()} judgeEnabled={true}>
          <AuthGate><ReclaimProvider>
            <AppShell>{children}</AppShell>
          </ReclaimProvider></AuthGate>
        </AuthProvider>
      </body>
    </html>
  );
}
