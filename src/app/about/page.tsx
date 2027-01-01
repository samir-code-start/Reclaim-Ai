"use client";

import {useReclaim} from "@/components/ReclaimProvider";
import React from "react";
import Link from "next/link";
import { AlertTriangle, ArrowLeft, Lock, Scale, ShieldCheck } from "lucide-react";
import { LEGAL_DISCLAIMER, UNVERIFIED_NOTES } from "@/engine/constants";

export default function AboutPage() {
  const {cloud,state}=useReclaim();
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link
        href="/dashboard"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-[#475569] hover:text-[#0f172a]"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Dashboard
      </Link>

      <div className="space-y-2">
        <div className="flex items-center gap-2">
          <Scale className="h-5 w-5 text-[#059669]" />
          <h1 className="text-2xl font-bold text-[#0f172a]">About, Legal Basis &amp; Privacy</h1>
        </div>
        <p className="text-sm text-[#64748b]">
          How Reclaim AI separates deterministic statutory rules from local invoice reading.
        </p>
      </div>

      <section className="space-y-3 rounded-lg border border-[#e2e8f0] bg-white p-6">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-[#0f172a]">
          <ShieldCheck className="h-4 w-4 text-[#059669]" />
          Core Architecture Boundary
        </h2>
        <ul className="list-disc space-y-1.5 pl-5 text-sm text-[#475569]">
          <li>
            <strong>Offline Deterministic Engine (<code>src/engine/</code>):</strong> Zero AI, DB, or network calls. Computes due dates, next FY end (31 March), Sec 16 compound interest (<code>BigInt</code> whole paise), Sec 43B(h) flags, stages (0–4), priority scores, rule-based action recommendations, CSV validation, and MSEFC Markdown summaries.
          </li>
          <li>
            <strong>Local tools.</strong> {cloud ? "You can send a document to Gemini for extraction. Online drafts use limited case signals to choose wording. Amounts come from verified records." : "Image reading and draft preparation run on this device."} Review extracted fields before confirming an invoice.
          </li>
          <li>
            <strong>No Auto-Send:</strong> Follow-up messages only open prefilled <code>mailto:</code> or <code>wa.me</code> links after you tick a review checkbox.
          </li>
        </ul>
      </section>

      <section className="space-y-3 rounded-lg border border-[#e2e8f0] bg-white p-6">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-[#0f172a]">
          <Lock className="h-4 w-4 text-[#0284c7]" />
          Privacy &amp; Data Handling
        </h2>
        <p className="text-sm text-[#475569]">
          {cloud ? "Firebase verifies your account. Supabase stores your personal records under your account. Earlier browser records stay separate. Online reply analysis is optional." : !state.isJudgeMode && "Local records stay in this browser profile. Clearing site data removes them."}{" "}
          Try Demo uses separate synthetic records in this tab. Exit demo clears only those records.
        </p>
      </section>

      <section className="space-y-3 rounded-lg border border-[#fcd34d] bg-[#fffbeb] p-6">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-[#92400e]">
          <AlertTriangle className="h-4 w-4 text-[#d97706]" />
          Statutory Conventions Marked UNVERIFIED
        </h2>
        <p className="text-xs text-[#92400e]">{LEGAL_DISCLAIMER}</p>
        <ul className="list-disc space-y-1.5 pl-5 text-xs text-[#78350f]">
          {Object.values(UNVERIFIED_NOTES).map((note, idx) => (
            <li key={idx}>{note}</li>
          ))}
        </ul>
      </section>
    </div>
  );
}
