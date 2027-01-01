"use client";

import Link from "next/link";
import { ArrowLeft, Calculator, FileCheck2, FlaskConical, HardDrive, MailCheck, Scale, ShieldCheck, TriangleAlert } from "lucide-react";
import { useReclaim } from "@/components/ReclaimProvider";
import { useAuth } from "@/components/AuthProvider";
import { LEGAL_DISCLAIMER, UNVERIFIED_NOTES } from "@/engine/constants";
import "./about.css";

const noteTitles: Record<keyof typeof UNVERIFIED_NOTES, string> = {
  midPeriodRate: "Bank rate · default example",
  partialPayment: "Partial payments",
  rounding: "Rounding",
  dayCount: "Day count",
  agreedCap: "Agreed credit period",
  amendment2026: "Review flags",
};

export default function AboutPage() {
  const { cloud, state } = useReclaim();
  const { configured, user } = useAuth();
  const demo = state.isJudgeMode;
  const personal = !demo && !!cloud;
  const publicView = configured && !user && !demo;
  const ModeIcon = demo ? FlaskConical : personal || publicView ? ShieldCheck : HardDrive;
  const mode = demo ? "Synthetic demo" : personal ? "Personal workspace" : publicView ? "Account privacy" : "Local workspace";
  const steps = [
    {
      Icon: FileCheck2, title: "Verify invoice details",
      text: personal
        ? "You can send a document to Gemini to extract fields. Check each suggestion against the invoice before confirming it."
        : publicView
          ? "Check extracted fields against the original invoice before confirming them."
          : "Image reading runs on this device. Check the extracted fields against the invoice before confirming them.",
    },
    {
      Icon: Calculator, title: "Calculate balances",
      text: "The offline engine calculates due dates and Section 16 compound interest in whole paise. It also ranks buyers and flags Section 43B(h) cases for review.",
    },
    {
      Icon: MailCheck, title: "Review before sending",
      text: "Check the figures and approve the draft before opening email or WhatsApp. You decide when to send it.",
    },
  ];

  return <div className="about-page">
    <Link href={publicView ? "/" : "/dashboard"} className="about-back">
      <ArrowLeft size={16}/>{publicView ? "Back to home" : "Back to Dashboard"}
    </Link>
    <div className="about-title">
      <span><Scale size={26}/></span>
      <div>
        <h1>About Reclaim AI</h1>
        <p>How Reclaim checks overdue invoices, prepares follow-ups and handles your data.</p>
      </div>
    </div>

    <div className="about-layout">
      <section className="about-panel">
        <h2>How it works</h2>
        {steps.map(({Icon, title, text}) => <div className="about-step" key={title}>
          <span><Icon size={19}/></span>
          <div><h3>{title}</h3><p>{text}</p></div>
        </div>)}
        <details>
          <summary>Calculation details</summary>
          <p>The engine runs without AI, database access or network calls. It uses integer paise (BigInt), tracks the 31 March financial year end and recommends actions for stages 0–4. It also validates CSV files and prepares MSEFC summaries in Markdown.</p>
        </details>
      </section>

      <section className="about-panel about-privacy">
        <h2>Privacy &amp; data</h2>
        <span className="about-mode"><ModeIcon size={16}/>{mode}</span>
        {demo ? <>
          <h3>Sample records only</h3>
          <p>This tab uses synthetic buyers, invoices and payments. You can explore the demo without signing in.</p>
          <h3>On this device</h3>
          <p>Drafts are prepared locally. Demo changes stay separate from personal records.</p>
          <h3>When you exit</h3>
          <p>Exit demo clears only the sample workspace in this tab.</p>
        </> : <>
          <h3>{personal || publicView ? "Personal records" : "Browser storage"}</h3>
          <p>{personal || publicView
            ? "Firebase verifies your sign-in. Supabase stores records under your account. Earlier browser records stay separate."
            : "Local records stay in this browser profile. Clearing site data removes them."}</p>
          <h3>{personal || publicView ? "Online assistance" : "Local assistance"}</h3>
          <p>{personal || publicView
            ? "Online drafts use limited case details to choose wording. Amounts come from verified records. Online reply analysis is optional."
            : "Image reading and draft preparation run on this device."}</p>
          <h3>Separate demo data</h3>
          <p>Try Demo uses synthetic records in this tab. Exit demo clears only those records.</p>
        </>}
      </section>
    </div>

    <section className="about-panel about-review">
      <div className="about-warning">
        <TriangleAlert size={20}/>
        <div><h2>Unverified assumptions</h2>
          <p>{LEGAL_DISCLAIMER} Ask your accountant to confirm these assumptions before using the figures.</p>
        </div>
      </div>
      <ul className="about-notes">
        {(Object.keys(noteTitles) as Array<keyof typeof noteTitles>).map(key =>
          <li key={key}>
            <h3>{noteTitles[key]}</h3>
            <p>{UNVERIFIED_NOTES[key].replace("UNVERIFIED (needs CA confirmation): ", "")}</p>
          </li>)}
      </ul>
    </section>
  </div>;
}
