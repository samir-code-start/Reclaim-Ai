import { connection } from "next/server";
import { privateModeRequired } from "@/lib/auth/private-mode";
import { redirect } from "next/navigation";
import { AuthCard } from "@/components/AuthCard";
import { sanitizeNextPath } from "@/lib/auth/session-config";

export default async function Login({searchParams}:{searchParams:Promise<{next?:string}>}) {
  await connection();
  if (!process.env.VERCEL && process.env.RECLAIM_WEB !== "1" && !privateModeRequired()) redirect("/dashboard");
  const {next} = await searchParams;
  return <div className="mx-auto max-w-md py-6">
    <AuthCard redirectTo={sanitizeNextPath(typeof next === "string" ? next : undefined)} showSignOutRedirectHome />
  </div>;
}
