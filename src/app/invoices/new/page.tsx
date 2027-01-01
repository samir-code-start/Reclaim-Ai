"use client";

import React, { useEffect, useRef, useState } from "react";
import { InvoiceSource } from "@/components/InvoiceSource";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  Check,
  CloudUpload,
  Download,
  FileSpreadsheet,
  Loader2,
  Lock,
} from "lucide-react";
import { todayIstIso } from "@/engine/dates";
import { reconcile } from "@/engine/posting";
import type { Buyer, Invoice } from "@/engine/types";
import { CSV_TEMPLATE, CSV_MAX_BYTES, parseInvoicesCsv, type CsvImportResult } from "@/engine/csv";
import { formatInrPaise, parseRupeesToPaise } from "@/engine/format";
import { useReclaim } from "@/components/ReclaimProvider";
import { ManualInvoiceSchema, MAX_UPLOAD_BYTES, verifyUploadMagicBytes, type InvoiceExtraction } from "@/lib/schemas";
import { buildSampleSeed } from "@/lib/sample-seed";
import { uid } from "@/lib/store";
import { isInvoiceReader } from "@/lib/invoice-reader";
import { readImage } from "@/lib/browser-reader";

export default function NewInvoicePage() {
  const { state } = useReclaim();
  const id = useSearchParams().get("review");
  if (state.isJudgeMode) return <SampleInvoices />;
  const held = state.invoices.find(i => i.id === id && i.status === "unconfirmed");
  if (id && !held) return <p>This invoice is no longer on hold. Return to the dashboard.</p>;
  return <InvoiceEditor key={id} held={held} />;
}

function SampleInvoices() {
  const router = useRouter();
  const { asOf, saved, state, addInvoice, updateProfile } = useReclaim();
  const [error, setError] = useState("");
  const seed = buildSampleSeed(asOf);
  return <section className="space-y-4">
    <h1 className="text-2xl font-bold">Sample invoices</h1>
    <p>Choose a synthetic invoice to review. New samples stay out of totals until confirmed. Exit the demo to use your own invoices.</p>
    {error && <p role="alert">{error}</p>}
    {seed.invoices.map(invoice => {
      const buyer = seed.buyers.find(b => b.id === invoice.buyerId)!;
      const present = state.invoices.some(i => i.id === invoice.id);
      return <button key={invoice.id} disabled={!saved}
        className="grid w-full items-center gap-2 rounded-xl border border-slate-200 bg-white p-4 text-left text-sm hover:border-[var(--accent)] lg:grid-cols-[1fr_10rem_8rem]"
        onClick={() => {
          if (!present) {
            const issue = addInvoice({...invoice, status:"unconfirmed"},
              state.buyers.some(b => b.id === buyer.id) ? undefined : buyer);
            if (issue) return setError(issue);
            if (!state.profile.name) updateProfile(seed.profile);
          }
          router.push("/buyer/" + buyer.id);
        }}>
        <span className="font-semibold">{buyer.name}
          <span className="mt-1 block text-xs font-normal text-slate-600">{invoice.invoiceNumber}</span>
        </span>
        <span className="flex justify-between gap-2 tabular-nums lg:flex-col-reverse lg:gap-1 lg:text-right">
          <span className="text-xs text-slate-600">{invoice.invoiceDate}</span>
          <span className="font-semibold">{formatInrPaise(invoice.principalPaise)}</span>
        </span>
        <strong className="entry-accent font-semibold lg:text-right">{present ? "View case" : "Add for review"}</strong>
      </button>;
    })}
  </section>;
}

function InvoiceEditor({held}: {held?: Invoice}) {
  const router = useRouter();
  const { hydrated, asOf, state, saved, readOnly, cloud, ensureCurrent, addInvoice, reviewHeld, bulkImportCsv, markChecklist } = useReclaim();

  const [csvResult, setCsvResult] = useState<CsvImportResult | null>(null);
  const [csvMessage, setCsvMessage] = useState<string | null>(null);
  const [csvHoldForReview, setCsvHoldForReview] = useState(false);

  const [file, setFile] = useState<File>();
  const [text, setText] = useState("");
  const [fields, setFields] = useState(Boolean(held));
  const csvRead = useRef(0);
  const [importCount, setImportCount] = useState(0);
  const [sourceFingerprint, setFingerprint] = useState(held?.sourceFingerprint);
  const review = React.useMemo(() => csvResult && reconcile(csvResult.accepted, state.buyers, state.invoices),
    [csvResult,state.buyers,state.invoices]);

  const [extracting, setExtracting] = useState(false);
  const extractionId = useRef(0);
  const extractionRequest=useRef<AbortController|null>(null);
  useEffect(()=>()=>{++extractionId.current; ++csvRead.current; extractionRequest.current?.abort();},[]);

  const [extractNotice, setExtractNotice] = useState<{
    kind: "ai" | "fallback" | "error";
    text: string;
    detail?: string;
  } | null>(null);
  const [sourceFileName, setSourceFileName] = useState(held?.sourceFileName);
  const [isAiSuggested, setIsAiSuggested] = useState(false);
  const [suggestionOrigin, setSuggestionOrigin] = useState<"ai" | "ocr" | null>(null);
  const [unreadableFields, setUnreadableFields] = useState<string[]>(held?.unreadableFields ?? []);
  const [fieldQuotes, setFieldQuotes] = useState<Record<string, string>>(held?.fieldQuotes ?? {});

  // Editable review form (unconfirmed until explicit confirm click!)
  const [selectedBuyerId, setSelectedBuyerId] = useState<string>(held?.buyerId ?? "__new__");
  const [newBuyerName, setNewBuyerName] = useState("");
  const [newBuyerEmail, setNewBuyerEmail] = useState("");
  const [invoiceNumber, setInvoiceNumber] = useState(held?.invoiceNumber ?? "");
  const [invoiceDate, setInvoiceDate] = useState(held?.invoiceDate ?? asOf);
  const [deliveryDate, setDeliveryDate] = useState(held?.deliveryDate ?? "");
  const [acceptanceDate, setAcceptanceDate] = useState(held?.acceptanceDate ?? "");
  const [principalRupees, setPrincipalRupees] = useState(held ? (held.principalPaise / 100).toFixed(2) : "");
  const [hasWrittenAgreement, setHasWrittenAgreement] = useState(held?.hasWrittenAgreement ?? false);
  const [agreedCreditDays, setAgreedCreditDays] = useState(held ? String(held.agreedCreditDays ?? "") : "30");
  const [formError, setFormError] = useState<string | null>(null);

  const applyExtraction = (ext: InvoiceExtraction, fileName: string, origin: "ai" | "ocr") => {
    setSourceFileName(fileName);
    setIsAiSuggested(true);
    setSuggestionOrigin(origin);
    setUnreadableFields(ext.unreadableFields ?? []);
    setFieldQuotes(ext.fieldQuotes ?? {});

    // Clear previous values so null fields never inherit stale data from an earlier upload
    setNewBuyerName("");
    setNewBuyerEmail("");
    setInvoiceNumber("");
    setInvoiceDate("");
    setDeliveryDate("");
    setAcceptanceDate("");
    setPrincipalRupees("");
    setHasWrittenAgreement(false);
    setAgreedCreditDays("");

    // A scanned name is a suggestion. Never select a saved account on name alone.
    setSelectedBuyerId("__new__");
    setNewBuyerName(ext.buyerName ?? "");
    if (ext.invoiceNumber) setInvoiceNumber(ext.invoiceNumber);
    if (ext.invoiceDate) setInvoiceDate(ext.invoiceDate);
    setDeliveryDate(ext.deliveryDate ?? "");
    setAcceptanceDate(ext.acceptanceDate ?? "");
    if (ext.principalPaise !== null) {
      setPrincipalRupees((ext.principalPaise / 100).toFixed(2));
    }
    if (ext.hasWrittenAgreement !== null) {
      setHasWrittenAgreement(ext.hasWrittenAgreement);
    }
    if (ext.agreedCreditDays !== null) {
      setAgreedCreditDays(String(ext.agreedCreditDays));
    }
  };

  const clearDocument = () => {
    setFile(undefined);
    setText("");
    ++extractionId.current;
    extractionRequest.current?.abort();
    setExtracting(false);
    setSourceFileName(undefined);
    setFingerprint(undefined);
    setExtractNotice(null);
    setFormError(null);
    setSelectedBuyerId("__new__");
    setIsAiSuggested(false);
    setSuggestionOrigin(null);
    setFieldQuotes({});
    setUnreadableFields([]);
    setNewBuyerName("");
    setNewBuyerEmail("");
    setInvoiceNumber("");
    setInvoiceDate("");
    setDeliveryDate("");
    setAcceptanceDate("");
    setPrincipalRupees("");
    setHasWrittenAgreement(false);
    setAgreedCreditDays("");
  };

  const runLocalOcr = async (targetFile: File, id: number) => {
    if (targetFile.type === "application/pdf") {
      setExtractNotice({kind:"fallback", text:"PDF selected. Use Fields to enter details manually or choose Read with Gemini when signed in."});
      return;
    }
    const controller = new AbortController();
    extractionRequest.current = controller;
    const { fields: ext, text: raw } = await readImage(targetFile, controller.signal);
    if (id !== extractionId.current) return;
    setText(raw);
    if (!ext || !Object.keys(ext.fieldQuotes).length) {
      setExtractNotice({kind:"fallback",text:"No readable fields found. Enter the invoice details in Fields."});
      return;
    }
    applyExtraction(ext, targetFile.name, "ocr");
    markChecklist("uploadedInvoice");
    const filledCount = [
      ext.buyerName, ext.invoiceNumber, ext.invoiceDate, ext.deliveryDate,
      ext.acceptanceDate, ext.principalPaise, ext.hasWrittenAgreement, ext.agreedCreditDays,
    ].filter((v) => v !== null).length;
    setExtractNotice({
      kind: "ai",
      text: "Local OCR · Read on this device. Check the suggestions before confirming.",
      detail: `${filledCount} fields pre-filled`,
    });
  };

  const runCloudExtraction = async (targetFile: File) => {
    if (!cloud || extracting) return;
    const id = ++extractionId.current;
    setExtracting(true);
    setExtractNotice(null);
    try {
      if (!await ensureCurrent() || id !== extractionId.current) {
        if (id === extractionId.current) {
          setExtractNotice({kind:"error", text:"Refresh your workspace before reading this invoice with Gemini."});
        }
        return;
      }
      const controller = new AbortController();
      extractionRequest.current = controller;
      const headers = await cloud.headers();
      if (id !== extractionId.current) return;
      const formData = new FormData();
      formData.set("file", targetFile);
      formData.set("reader", isInvoiceReader(state.settings.invoiceReader) ? state.settings.invoiceReader : "auto");
      const response = await fetch("/api/invoices/extract", {
        method: "POST",
        headers,
        body: formData,
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(60000)]),
      });
      if (id !== extractionId.current) return;
      const payload = await response.json().catch(() => null);
      if (response.status === 401 || response.status === 403) {
        setExtractNotice({kind:"error", text:"Refresh your workspace or sign in again before reading with Gemini."});
        return;
      }
      if (!response.ok || !payload?.extraction) {
        if (targetFile.type !== "application/pdf") {
          setExtractNotice({kind:"fallback", text:(payload?.message ?? "Gemini unavailable.") + " Running local OCR instead."});
          await runLocalOcr(targetFile, id);
        } else {
          setExtractNotice({kind:"fallback", text:payload?.message ?? "Gemini unavailable. Enter PDF details manually in Fields."});
        }
        return;
      }
      const origin = payload.source === "ai" ? "ai" : "ocr";
      applyExtraction(payload.extraction as InvoiceExtraction, targetFile.name, origin);
      markChecklist("uploadedInvoice");
      setExtractNotice({
        kind: "ai",
        text: origin === "ai"
          ? `AI-suggested (${payload.model ?? "Gemini"}). Check every field before confirming.`
          : "Local OCR fallback. Check every field before confirming.",
      });
    } catch {
      if (id !== extractionId.current) return;
      if (targetFile.type !== "application/pdf") {
        try { await runLocalOcr(targetFile, id); return; } catch { /* fall through */ }
      }
      setExtractNotice({kind:"error", text:"Could not read with Gemini — enter details manually or retry local OCR."});
    } finally {
      if (id === extractionId.current) setExtracting(false);
    }
  };

  const runExtraction = async (file: File) => {
    const id = extractionId.current;
    setFile(file);
    setSourceFileName(file.name);
    setExtracting(true);
    try {
      const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
      if (id !== extractionId.current) return;
      setFingerprint(Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2,"0")).join(""));
      // Never auto-send documents to external AI on file selection: require explicit user click.
      if (cloud) {
        setExtractNotice({
          kind: "fallback",
          text: file.type === "application/pdf"
            ? "PDF ready. Choose 'Read with Gemini' (sends document to AI) or enter details manually."
            : "Image ready. Choose 'Read with Gemini' (sends document to AI) or 'Read locally'.",
        });
        return;
      }
      await runLocalOcr(file, id);
    } catch {
      if (id !== extractionId.current) return;
      setExtractNotice({
        kind: "error",
        text: "Could not read this file locally — please fill invoice details manually in Fields.",
      });
    } finally {
      if (id === extractionId.current) setExtracting(false);
    }
  };

  const selectInvoice = async (files: FileList | null) => {
    if (extracting || held || !files?.length) return;
    const file = files[0];
    if (files.length !== 1 || !file) {
      setExtractNotice({ kind: "error", text: "Choose one invoice at a time." });
      return;
    }
    const id = ++extractionId.current;
    setExtracting(true);
    let valid = false;
    try {
      if (file.size > 0 && file.size <= MAX_UPLOAD_BYTES) {
        const header = await file.slice(0, 12).arrayBuffer();
        valid = verifyUploadMagicBytes(new Uint8Array(header), file.type);
      }
    } catch {
      // An unreadable file must not replace an invoice under review.
    }
    if (id !== extractionId.current) return;
    if (!valid) {
      setExtracting(false);
      setExtractNotice({ kind: "error", text: "Choose a valid PDF, PNG, JPEG or WebP up to 4 MB. Your current fields were kept." });
      return;
    }
    clearDocument();
    void runExtraction(file);
  };

  const handleSave = (status: "unconfirmed" | "confirmed") => {
    if (extracting || !saved) return;
    setFormError(null);
    const principalPaise = parseRupeesToPaise(principalRupees);
    if (principalPaise === null || principalPaise <= 0) {
      setFormError("Enter a valid invoice amount in rupees with up to 2 decimal places (> 0).");
      return;
    }

    const parsedDays = hasWrittenAgreement
      ? agreedCreditDays.trim() === ""
        ? null
        : Number(agreedCreditDays)
      : null;

    const validated = ManualInvoiceSchema.safeParse({
      buyerId: selectedBuyerId === "__new__" ? "new" : selectedBuyerId,
      invoiceNumber,
      invoiceDate,
      deliveryDate: deliveryDate.trim() || null,
      acceptanceDate: acceptanceDate.trim() || null,
      principalPaise,
      hasWrittenAgreement,
      agreedCreditDays: parsedDays,
    });
    if (!validated.success) {
      setFormError(validated.error.issues[0]?.message ?? "Please check all invoice fields.");
      return;
    }

    if ((deliveryDate && deliveryDate < invoiceDate) || (acceptanceDate && acceptanceDate < (deliveryDate || invoiceDate))) {
      setFormError("Check the invoice, delivery and acceptance date order.");
      return;
    }
    const createdAt = todayIstIso();
    let newBuyer: Buyer | undefined;
    let buyerId = selectedBuyerId;
    if (buyerId === "__new__") {
      if (!newBuyerName.trim()) {
        setFormError("Enter a buyer name or pick an existing buyer.");
        return;
      }
      buyerId = uid("buyer");
      newBuyer = {
        id: buyerId,
        name: newBuyerName.trim(),
        email: newBuyerEmail.trim(),
        phone: "",
        provenance: status === "confirmed" ? "confirmed" : isAiSuggested ? "ai-suggested" : "manual",
        createdAt,
      };
    }

    const candidate: Invoice = {
      id: held?.id ?? uid("inv"),
      buyerId,
      invoiceNumber: validated.data.invoiceNumber,
      invoiceDate: validated.data.invoiceDate,
      deliveryDate: validated.data.deliveryDate,
      acceptanceDate: validated.data.acceptanceDate,
      principalPaise,
      hasWrittenAgreement: validated.data.hasWrittenAgreement,
      agreedCreditDays: validated.data.agreedCreditDays,
      status,
      provenance: status === "confirmed" ? "confirmed" : isAiSuggested ? "ai-suggested" : "manual",
      unreadableFields,
      fieldQuotes,
      sourceFileName,
      sourceFingerprint,
      createdAt: held?.createdAt ?? createdAt,
    };
    const error = held ? reviewHeld(held, candidate) : addInvoice(candidate, newBuyer);
    if (error) {
      setFormError(error);
      return;
    }

    router.push(`/buyer/${buyerId}`);
  };

  const handleCsvUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const token = ++csvRead.current;
    setImportCount(0);
    setCsvResult(null);
    setCsvMessage("Checking rows…");
    if (file.size > CSV_MAX_BYTES) return setCsvMessage("CSV exceeds 2 MB.");
    try {
      const text = new TextDecoder("utf-8", {fatal: true}).decode(await file.arrayBuffer());
      if (token !== csvRead.current) return;
      const parsed = parseInvoicesCsv(text);
      setCsvResult(parsed);
      setCsvMessage(parsed.rejected[0]?.rowNumber === 1 ? parsed.rejected[0].reason :
        "Review buyers and amounts. Nothing has been posted.");
    } catch {
      if (token === csvRead.current) setCsvMessage("Could not read file. Use a UTF-8 CSV.");
    }
  };

  const confirmCsv = () => {
    if (!csvResult || !saved) return;
    const count = bulkImportCsv(csvResult.accepted, csvHoldForReview);
    setImportCount(count);
    setCsvResult(null);
    setCsvMessage(null);
  };

  const handleDownloadRejectedCsv = async () => {
    if (!csvResult?.rejectedCsv || !await ensureCurrent()) return;
    const blob = new Blob([csvResult.rejectedCsv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "rejected-invoice-rows.csv";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  if (readOnly) return <p>This client is read only. Only staff and owners can post invoices.</p>;
  if (!hydrated) return <p role="status">Loading invoice reader settings…</p>;

  const missing = [
    selectedBuyerId === "__new__" && !newBuyerName.trim() && "buyer",
    !invoiceNumber.trim() && "invoice number", !invoiceDate && "invoice date",
    !principalRupees && "amount", hasWrittenAgreement && !agreedCreditDays && "credit days",
  ].filter(Boolean);
  const aiFieldClass = isAiSuggested
    ? "border-indigo-300 bg-white"
    : "border-[#cbd5e1] bg-white";

  return (
    <div className="invoice-review mx-auto max-w-[1120px] space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{held ? "Review held invoice" : "Add & verify invoice"}</h1>
        <p className="mt-1 text-sm text-slate-600">Compare the original with each field. Only confirmed invoices enter balances.</p>
      </div>
      <div className="sticky top-[90px] z-10 flex gap-1 rounded-xl bg-slate-100 p-1 md:hidden">
        {["Document", "Fields"].map((label,index) => <button key={label} aria-pressed={fields === Boolean(index)}
          className="flex-1 rounded-lg text-sm font-medium aria-pressed:bg-white aria-pressed:shadow-sm"
          onClick={() => setFields(Boolean(index))}>{label}</button>)}
      </div>
      <div className="grid items-start gap-4 md:grid-cols-2">
      <section className={(fields ? "hidden md:block " : "") + "min-w-0 rounded-xl border border-slate-200 bg-white p-4 md:sticky md:top-20 md:max-h-[calc(100dvh-6rem)] md:overflow-y-auto"}>
        <h2 className="font-semibold">Source document</h2>
        {held ? <p className="mt-2 text-sm">Original held entry · {held.invoiceNumber} · {formatInrPaise(held.principalPaise)}. Compare with your own copy. Files are not retained.</p> :
        <><p className="mt-1 text-sm text-slate-600">{cloud ? "Read an image locally or choose Gemini for images and PDFs." : "Read an image locally or enter PDF details manually."} You can also skip upload and use Fields or CSV.</p>
        <label
          onDragOver={(event) => {
            event.preventDefault();
            event.dataTransfer.dropEffect = extracting ? "none" : "copy";
          }}
          onDrop={(event) => {
            event.preventDefault();
            void selectInvoice(event.dataTransfer.files);
          }}
          className={file ? "mt-3 flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 p-2 focus-within:ring-2" : "mt-4 flex cursor-pointer flex-col items-center justify-center gap-2.5 rounded-lg border-2 border-dashed border-[#cbd5e1] bg-[#f8fafc] px-6 py-4 text-center focus-within:ring-2 transition hover:border-[#7c3aed] hover:bg-[#faf5ff]"}>
          <span className="flex h-8 w-8 items-center justify-center rounded-md border border-[#e2e8f0] bg-white">
            {extracting ? (
              <Loader2 className="h-5 w-5 animate-spin entry-accent" />
            ) : (
              <CloudUpload className="h-5 w-5 text-[#475569]" />
            )}
          </span>
          <span className="text-[14px] font-medium text-[#0f172a]">
            {extracting
              ? "Reading invoice fields…"
              : file ? "Replace document" : "Drop an invoice here or click to browse"}
          </span>
          {!file && <span className="text-xs text-slate-600">PDF, PNG, JPEG or WebP, up to 4 MB</span>}
          <input
            type="file"
            accept="application/pdf,image/png,image/jpeg,image/webp"
            onChange={(event) => {
              void selectInvoice(event.currentTarget.files);
              event.currentTarget.value = "";
            }}
            disabled={extracting}
            className="sr-only" aria-label="Choose invoice file"
          />
        </label></>}

        {sourceFileName && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[13px]">
            <span className="break-all text-[#475569]">{sourceFileName}</span>
            {!held && <button
              type="button"
              onClick={clearDocument}
              className="font-semibold text-red-700 hover:underline"
            >
              Remove document &amp; clear fields
            </button>}
          </div>
        )}

        {extractNotice && (
          <div
            className={`mt-4 flex items-start gap-3 rounded-md border px-4 py-3 ${
              extractNotice.kind === "ai"
                ? "border-[#ddd6fe] bg-[#f5f3ff] text-[#4c1d95]"
                : "border-[#fde68a] bg-[#fffbeb] text-[#92400e]"
            }`}
          >
            <AlertCircle
              className={`mt-0.5 h-4 w-4 shrink-0 ${
                extractNotice.kind === "ai" ? "entry-accent" : "text-[#b45309]"
              }`}
            />
            <div className="text-[13px]">
              <p className="font-medium">{extractNotice.text}</p>
              {extractNotice.detail && (
                <p className="mt-0.5 text-[12px] opacity-80">{extractNotice.detail}</p>
              )}
            </div>
          </div>
        )}
        {file && cloud && !held && (
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={extracting || !saved}
              onClick={() => void runCloudExtraction(file)}
              className="entry-primary px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
            >
              Read with Gemini (sends document to AI)
            </button>
            {file.type !== "application/pdf" && (
              <button
                type="button"
                disabled={extracting}
                onClick={() => {
                  const id = ++extractionId.current;
                  setExtracting(true);
                  void runLocalOcr(file, id)
                    .catch(() => setExtractNotice({kind:"error", text:"Local OCR failed. Enter details manually."}))
                    .finally(() => { if (id === extractionId.current) setExtracting(false); });
                }}
                className="rounded-full border border-slate-300 px-4 py-2 text-xs font-medium disabled:opacity-50"
              >
                Read locally (images only)
              </button>
            )}
          </div>
        )}
        {file && <InvoiceSource file={file} text={text}/>}
        {Object.keys(fieldQuotes).length > 0 && <details className="mt-4 text-sm" open>
          <summary className="cursor-pointer font-medium">Original source quotes</summary>
          {Object.entries(fieldQuotes).map(([key,value]) => <div key={key} className="mt-2 rounded-lg bg-slate-50 p-2">
            <p className="text-xs text-slate-500">{key}</p>{value}
          </div>)}
        </details>}
        <button className="entry-primary mt-4 w-full text-sm text-white md:hidden" onClick={() => setFields(true)}>Review fields</button>
      </section>
      <div className={(fields ? "" : "hidden md:block ") + "min-w-0 space-y-3"}>
      <section className="rounded-xl border border-slate-200 bg-white p-4">
        <h2 className="font-semibold">Review invoice fields</h2>
        <p className="mt-1 text-xs text-slate-600">Correct suggestions before confirming. Save as a hold if the evidence needs review.</p>
        {missing.length > 0 && <p className="mt-3 text-sm">Missing · {missing.join(", ")}</p>}
        {isAiSuggested && <button onClick={() => {
          setExtractNotice({kind:"fallback",text:"Suggestions rejected. Enter your own values. Original readings remain available for comparison."});
          setIsAiSuggested(false);
          setInvoiceNumber(""); setInvoiceDate(""); setNewBuyerName(""); setNewBuyerEmail("");
          setPrincipalRupees(""); setDeliveryDate(""); setAcceptanceDate("");
          setHasWrittenAgreement(false); setAgreedCreditDays(""); setSelectedBuyerId("__new__");
        }} className="entry-accent mt-2 text-sm underline">Reject suggestions and enter manually</button>}

        {unreadableFields.length > 0 && (
          <div className="mt-4 rounded-md border border-[#fde68a] bg-[#fffbeb] px-3.5 py-2.5 text-[12px] text-[#92400e]">
            <strong>Unreadable from scan:</strong> {unreadableFields.join(", ")} — please verify manually.
          </div>
        )}

        <fieldset disabled={extracting} className="mt-5 min-w-0">
          {/* Form grid */}
          <div className="grid flex-1 grid-cols-1 gap-5 xl:grid-cols-2">
            <div className="space-y-1.5 xl:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-1">
                <label className="text-[13px] font-medium text-[#0f172a]">Buyer</label>
                {isAiSuggested && (
                  <span className="text-[12px] font-medium entry-accent">
                    {suggestionOrigin === "ai" ? "AI-suggested (Gemini)" : "Local OCR suggestion"}
                  </span>
                )}
              </div>
              <select
                disabled={Boolean(held)} aria-label="Buyer"
                value={selectedBuyerId}
                onChange={(e) => setSelectedBuyerId(e.target.value)}
                className={`h-10 w-full rounded-md border px-3 text-[14px] text-[#0f172a] focus:border-indigo-500 focus:outline-none ${aiFieldClass}`}
              >
                {state.buyers.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} {b.gstin ? "· " + b.gstin : "· GSTIN not recorded"}
                  </option>
                ))}
                <option value="__new__">+ Create new buyer</option>
              </select>
            </div>

            {selectedBuyerId === "__new__" && (
              <>
                <div className="space-y-1.5">
                  <label className="text-[13px] font-medium text-[#0f172a]">
                    New Buyer Name *
                  </label>
                  <input
                    value={newBuyerName}
                    onChange={(e) => setNewBuyerName(e.target.value)}
                    placeholder="Enter buyer company name"
                    className={`h-10 w-full rounded-md border px-3 text-[14px] focus:border-indigo-500 focus:outline-none ${aiFieldClass}`}
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-[13px] font-medium text-[#0f172a]">Buyer Email</label>
                  <input
                    type="email"
                    value={newBuyerEmail}
                    onChange={(e) => setNewBuyerEmail(e.target.value)}
                    placeholder="accounts@example.com"
                    className="h-10 w-full rounded-md border border-[#cbd5e1] bg-white px-3 text-[14px] focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              </>
            )}

            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-1">
                <label className="text-[13px] font-medium text-[#0f172a]">Invoice Number *</label>
                {isAiSuggested && invoiceNumber && (
                  <span className="text-[12px] font-medium entry-accent">OCR suggestion</span>
                )}
              </div>
              <input
                aria-label="Invoice number" value={invoiceNumber}
                onChange={(e) => setInvoiceNumber(e.target.value)}
                placeholder="INV-2026-101"
                className={`h-10 w-full rounded-md border px-3 font-mono text-[14px] focus:border-indigo-500 focus:outline-none ${aiFieldClass}`}
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-1">
                <label className="text-[13px] font-medium text-[#0f172a]">
                  Principal Amount (INR ₹) *
                </label>
                {isAiSuggested && principalRupees && (
                  <span className="text-[12px] font-medium entry-accent">OCR suggestion</span>
                )}
              </div>
              <input
                type="number"
                step="0.01"
                min="0"
                aria-label="Principal amount" value={principalRupees}
                onChange={(e) => setPrincipalRupees(e.target.value)}
                placeholder="150000.00"
                className={`h-10 w-full rounded-md border px-3 font-mono text-[14px] tabular-nums focus:border-indigo-500 focus:outline-none ${aiFieldClass}`}
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-1">
                <label className="text-[13px] font-medium text-[#0f172a]">Invoice Date *</label>
                {isAiSuggested && invoiceDate && (
                  <span className="text-[12px] font-medium entry-accent">OCR suggestion</span>
                )}
              </div>
              <input
                type="date"
                aria-label="Invoice date" value={invoiceDate}
                onChange={(e) => setInvoiceDate(e.target.value)}
                className={`h-10 w-full rounded-md border px-3 font-mono text-[14px] focus:border-indigo-500 focus:outline-none ${aiFieldClass}`}
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[13px] font-medium text-[#0f172a]">Delivery Date</label>
              <input
                type="date"
                aria-label="Delivery date" value={deliveryDate}
                onChange={(e) => setDeliveryDate(e.target.value)}
                className="h-10 w-full rounded-md border border-[#cbd5e1] bg-white px-3 font-mono text-[14px] focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div className="space-y-1.5 xl:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-1">
                <label className="text-[13px] font-medium text-[#0f172a]">Acceptance Date</label>
                <span className="text-[12px] font-medium text-[#047857]">Preferred clock base</span>
              </div>
              <input
                type="date"
                aria-label="Acceptance date" value={acceptanceDate}
                onChange={(e) => setAcceptanceDate(e.target.value)}
                className="h-10 w-full rounded-md border border-[#cbd5e1] bg-white px-3 font-mono text-[14px] focus:border-indigo-500 focus:outline-none"
              />
              <p className="text-[12px] text-[#64748b]">
                When the buyer accepted the goods. The payment clock starts here if provided; otherwise from delivery or invoice date.
              </p>
            </div>

            <div className="flex flex-col justify-between gap-4 rounded-md border border-[#e2e8f0] bg-[#f8fafc] p-4 xl:col-span-2 xl:flex-row xl:items-center">
              <label className="flex cursor-pointer items-start gap-3">
                <input
                  type="checkbox"
                  checked={hasWrittenAgreement}
                  onChange={(e) => setHasWrittenAgreement(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-[#cbd5e1] text-[#059669]"
                />
                <span>
                  <span className="block text-[14px] font-medium text-[#0f172a]">
                    There is a written payment agreement with this buyer
                  </span>
                  <span className="block text-[12px] text-[#64748b]">
                    Agreed credit days are capped at 45 under MSMED Act Sec 15 (default 15 days without agreement).
                  </span>
                </span>
              </label>

              {hasWrittenAgreement && (
                <div className="shrink-0 space-y-1">
                  <span className="block text-[12px] font-medium text-[#475569]">
                    Agreed credit days
                  </span>
                  <div className="flex h-10 w-36 items-center justify-between rounded-md border border-[#cbd5e1] bg-white px-3">
                    <input
                      type="number"
                      min="0"
                      max="365"
                      aria-label="Agreed credit days" value={agreedCreditDays}
                      onChange={(e) => setAgreedCreditDays(e.target.value)}
                      className="w-12 font-mono text-[14px] font-medium text-[#0f172a] focus:outline-none"
                    />
                    <span className="text-[12px] text-[#64748b]">of 45 max</span>
                  </div>
                </div>
              )}
            </div>
          </div>


        </fieldset>
        {formError && <p className="mt-4 text-[13px] font-medium text-[#be123c]">{formError}</p>}
      </section>

      {/* Bottom Confirm Action Bar */}
      <div className="flex flex-col items-stretch justify-between gap-4 rounded-lg border border-[#e2e8f0] bg-white p-4">
        <span className="inline-flex items-center gap-2 text-[13px] text-[#475569]">
          <Lock className="h-4 w-4 shrink-0 text-[#64748b]" />
          The engine only runs on invoices you have confirmed.
        </span>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => handleSave("unconfirmed")}
            disabled={extracting || !saved}
            className="h-10 rounded-md border border-[#cbd5e1] bg-white px-4 text-[13px] font-medium text-[#0f172a] transition hover:bg-[#f8fafc]"
          >
            Save as Unconfirmed (Hold)
          </button>
          <button
            type="button"
            onClick={() => handleSave("confirmed")}
            disabled={extracting || !saved}
            className="entry-primary inline-flex h-10 items-center justify-center gap-2 rounded-md bg-[#059669] px-5 text-[13px] font-semibold text-white transition hover:bg-[#047857]"
          >
            <Check className="h-4 w-4" />
            Confirm &amp; Run Engine
          </button>
        </div>
      </div>

      </div>
      </div>

      {/* Offline Bulk CSV Loader (max 2 MB, 2,000 rows) */}
      <section className="rounded-lg border border-[#e2e8f0] bg-white p-6">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div className="flex items-start gap-2.5">
            <FileSpreadsheet className="mt-0.5 h-5 w-5 shrink-0 text-[#059669]" />
            <div>
              <h2 className="text-[15px] font-semibold text-[#0f172a]">
                Review a CSV import
              </h2>
              <p className="text-[12px] text-[#64748b]">
                Max 2 MB, 2,000 rows. Columns: <code>buyer_name</code>, <code>invoice_number</code>,{" "}
                <code>invoice_date</code> (YYYY-MM-DD or DD/MM/YYYY), <code>amount_rupees</code>, optional{" "}
                <code>delivery_date</code>, <code>acceptance_date</code>, <code>has_written_agreement</code>,{" "}
                <code>agreed_credit_days</code>, buyer GSTIN, email and phone. Upload UTF-8 invoices only.
                Reports and receipt columns are blocked. Existing records and receipts stay unchanged.
              </p>
              <p className="mt-2 text-sm">
                <a className="text-blue-700 underline" download="reclaim-template.csv"
                  href={"data:text/csv;charset=utf-8," + encodeURIComponent(CSV_TEMPLATE + "\n")}>Download CSV template</a>
              </p>
            </div>
          </div>

          <label className="inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-md border border-[#cbd5e1] bg-white px-4 py-2 text-[13px] font-medium text-[#0f172a] hover:bg-[#f8fafc]">
            <CloudUpload className="h-4 w-4" />
            <span>Upload CSV</span>
            <input type="file" accept=".csv,text/csv" onChange={(e) => void handleCsvUpload(e)} className="sr-only" aria-label="Choose CSV file" />
          </label>
        </div>

        {importCount > 0 && <p role="status" className="mt-3 text-sm">
          {saved ? `Imported ${importCount} invoice(s).` : "Import pending. Keep this tab open."}
        </p>}
        {review && csvResult && <div className="mt-4 space-y-3 text-sm">
          <p className="font-medium">{review.additions.length} to add · {review.duplicates.length} already recorded · {review.holds.length} held · {csvResult.rejected.length} rejected</p>
          <p>Increase in open principal if confirmed: {formatInrPaise(review.amountPaise)}</p>
          <ul className="max-h-64 divide-y overflow-auto" aria-label="CSV review">
            {csvResult.warnings?.map((warning,i) => <li key={"w"+i}>{warning}</li>)}
            {review.holds.map(({row,reason}) => <li key={row.rowNumber} className="py-2 text-amber-900">
              Row {row.rowNumber} · {row.buyerName} · {row.invoiceNumber} · {row.buyerGstin} · Held — {reason}</li>)}
            {csvResult.rejected.map(r => <li className="py-2 text-red-700" key={r.rowNumber}>Row {r.rowNumber} · {r.reason}</li>)}
            {review.duplicates.map(r => <li key={r.rowNumber}>Row {r.rowNumber} · {r.invoiceNumber} · Skip duplicate</li>)}
            {review.additions.map(({row:r,buyerId}) => <li key={r.rowNumber} className="py-2">
              Row {r.rowNumber} · {buyerId ? "Existing" : "New"} buyer · {r.buyerName} · {r.buyerGstin || "GSTIN missing"} · {r.buyerEmail} {r.buyerPhone} · {r.invoiceNumber} · {r.invoiceDate} · {formatInrPaise(r.principalPaise)}
              <div className="text-xs">Delivery {r.deliveryDate || "unknown"} · Acceptance {r.acceptanceDate || "unknown"} · {r.hasWrittenAgreement ? r.agreedCreditDays + " days written terms" : "No written agreement"}</div>
            </li>)}
          </ul>
          <p>Check each identity, invoice and credit term. Rows for a new buyer with the same name and details will share an account. Held and rejected rows stay out of the ledger. Keep the file for corrections.</p>
          <label className="flex items-center gap-2 text-xs text-slate-700">
            <input type="checkbox" checked={csvHoldForReview} onChange={(e) => setCsvHoldForReview(e.target.checked)} />
            Import as held for individual review (stays out of totals until confirmed)
          </label>
          <button disabled={!saved || !review.additions.length} onClick={confirmCsv}
            className="rounded-md bg-blue-700 px-4 py-2 text-white disabled:opacity-40">
            {csvHoldForReview ? `Hold ${review.additions.length} invoice(s) for review` : `Confirm ${review.additions.length} new invoice(s)`}
          </button>
          <button className="ml-3 underline" onClick={()=>{setCsvResult(null);setCsvMessage(null);}}>Cancel import</button>
        </div>}
        {csvMessage && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#e2e8f0] bg-[#f8fafc] px-4 py-2.5 text-[12px]">
            <span className="font-medium text-[#0f172a]">{csvMessage}</span>
            {csvResult && csvResult.rejected.length > 0 && (
              <button
                type="button"
                onClick={handleDownloadRejectedCsv}
                className="inline-flex items-center gap-1 rounded border border-[#fecdd3] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#be123c] hover:bg-[#fff1f2]"
              >
                <Download className="h-3.5 w-3.5" />
                Download Rejected Rows ({csvResult.rejected.length})
              </button>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
