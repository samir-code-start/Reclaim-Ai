import { currentFacts } from "@/engine/promises";
import { policyVersion } from "@/engine/policy";
import type { HistoryEvent } from "@/engine/history";
import type { RateSource,EngineSettings } from "@/engine/types";
import { BANK_RATE_BPS } from "@/engine/constants";
import { todayIstIso } from "@/engine/dates";
import type { Buyer, Invoice, IsoDate, Payment, SupplierProfile } from "@/engine/types";
import { buildSampleSeed } from "./sample-seed";

export interface JudgeChecklistState {
  loadedSample: boolean;
  uploadedInvoice: boolean;
  confirmedInvoice: boolean;
  recordedPayment: boolean;
  draftedEmail: boolean;
}

export const defaultRate: RateSource = {source:"default",retrievedAt:null,effectiveDate:null,sourceUrl:null};

export interface AppSettingsState {
  rate?: RateSource;
  policyVersion?:string;
  invoiceReader?: import("./invoice-reader").InvoiceReader;
  asOfOverride: IsoDate | null;
  bankRateBps: number;
}

export interface WorkspaceFact {
  reply?: import("./replies").ReplyReview;
  id:string;
  buyerId:string;
  invoiceId?:string;
  kind:"alias"|"registration"|"customerCode"|"site"|"contact"|"dispute"|"promise"|
    "preference"|"evidence"|"acceptance"|"terms"|"draft"|"opened"|"markedSent";
  value:string;
  source:string;
  review:"pending"|"confirmed"|"rejected";
  businessDate:IsoDate;
}

export interface ReclaimState {
  version: 1;
  isJudgeMode: boolean;
  sampleLoaded: boolean;
  settings: AppSettingsState;
  profile: SupplierProfile;
  buyers: Buyer[];
  invoices: Invoice[];
  archivedBuyers?: Buyer[];
  archivedInvoices?: Invoice[];
  invoiceReviews?: { original: Invoice; decision: "corrected" | "rejected"; recordedAt: string }[];
  payments: Payment[];
  facts?: WorkspaceFact[];
  historyEvents?: HistoryEvent[];
  checklist: JudgeChecklistState;
}

// Shared by the UI and private draft verifier. The active projection contains
// only the latest revision of each fact. A rejected objection has no effect.
export function engineSettings(state:ReclaimState, asOf = state.settings.asOfOverride ?? todayIstIso()):EngineSettings {
  return {
    bankRateBps:state.settings.bankRateBps,
    rate:state.settings.rate,
    disputes:currentFacts(state.facts, asOf).filter(f=>f.kind==="dispute" && f.review==="confirmed")
      .map(({buyerId,invoiceId,businessDate})=>({buyerId,invoiceId,businessDate})),
  };
}

const STORAGE_VERSION = 1;

export function migrateState(raw: unknown): ReclaimState {
  if (!raw || typeof raw !== "object") return createEmptyState(false);
  const parsed = raw as Partial<ReclaimState>;
  if (parsed.version !== STORAGE_VERSION || !Array.isArray(parsed.buyers)) {
    return createEmptyState(false);
  }
  const base = createEmptyState(Boolean(parsed.isJudgeMode));
  return {
    ...base,
    ...parsed,
    settings: {
      ...base.settings,
      ...(parsed.settings ?? {}),
      rate:parsed.settings?.rate,
    },
    profile: {
      ...base.profile,
      ...(parsed.profile ?? {}),
    },
    checklist: {
      ...base.checklist,
      ...(parsed.checklist ?? {}),
    },
  };
}

export const EMPTY_PROFILE: SupplierProfile = {
  name: "", email: "", phone: "", supplierClass: "micro", isTrader: false, udyamRegistered: false,
};

export function createEmptyState(isJudgeMode: boolean = false): ReclaimState {
  return {
    version: 1,
    isJudgeMode,
    sampleLoaded: false,
    settings: {
      asOfOverride: null,
      bankRateBps: BANK_RATE_BPS,
      rate:defaultRate, policyVersion,
    },
    profile: { ...EMPTY_PROFILE },
    buyers: [],
    invoices: [],
    payments: [],
    checklist: {
      loadedSample: false,
      uploadedInvoice: false,
      confirmedInvoice: false,
      recordedPayment: false,
      draftedEmail: false,
    },
  };
}

export function mergeSampleData(current: ReclaimState): ReclaimState {
  const seed = buildSampleSeed(current.settings.asOfOverride ?? todayIstIso());
  const seedBuyerIds = new Set(seed.buyers.map((b) => b.id));
  const seedInvoiceIds = new Set(seed.invoices.map((i) => i.id));
  const seedPaymentIds = new Set(seed.payments.map((p) => p.id));

  // Dedupe sample records strictly by provenance or exact current seed IDs (never arbitrary prefixes)
  const nonSampleBuyers = current.buyers.filter(
    (b) => b.provenance !== "sample" && !seedBuyerIds.has(b.id),
  );
  const nonSampleInvoices = current.invoices.filter(
    (i) => i.provenance !== "sample" && !seedInvoiceIds.has(i.id),
  );
  const nonSamplePayments = current.payments.filter(
    (p) => p.provenance !== "sample" && !seedPaymentIds.has(p.id),
  );

  const next: ReclaimState = {
    ...current,
    isJudgeMode: true,
    sampleLoaded: true,
    profile: current.profile.name ? current.profile : seed.profile,
    buyers: [...seed.buyers, ...nonSampleBuyers],
    invoices: [...seed.invoices, ...nonSampleInvoices],
    payments: [...seed.payments, ...nonSamplePayments],
    checklist: {
      ...current.checklist,
      loadedSample: true,
    },
  };
  return next;
}

export function uid(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}
