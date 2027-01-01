import { NextResponse } from "next/server";
import {
  RBI_SOURCE_URL,
  buildFallbackRbiRate,
  canForceRefreshRbi,
  parseRbiRatesHtml,
  type RbiRatePayload,
} from "@/lib/rbi-rates";

export const runtime = "nodejs";
export const maxDuration = 15;

const CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour
let cached: { payload: RbiRatePayload; expiresAt: number } | null = null;
let lastFetchAtMs = 0;

export async function GET(req: Request) {
  const url = new URL(req.url);
  const forceRequested = url.searchParams.get("force") === "1";
  const nowMs = Date.now();
  const allowForce = forceRequested && canForceRefreshRbi(lastFetchAtMs, nowMs);

  if (!allowForce && cached && nowMs < cached.expiresAt) {
    return NextResponse.json(cached.payload, {
      headers: { "Cache-Control": "public, max-age=300" },
    });
  }
  if (!allowForce && forceRequested && !cached && lastFetchAtMs > 0) {
    return NextResponse.json(buildFallbackRbiRate());
  }
  lastFetchAtMs = nowMs;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);

  try {
    const res = await fetch(RBI_SOURCE_URL, {
      signal: controller.signal,
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; ReclaimAI-MVP/1.0)",
        Accept: "text/html",
      },
      cache: "no-store",
    });

    if (!res.ok) {
      return NextResponse.json(buildFallbackRbiRate());
    }

    const html = await res.text();
    const parsed = parseRbiRatesHtml(html, new Date().toISOString());
    if (!parsed) {
      return NextResponse.json(
        buildFallbackRbiRate(
          new Date().toISOString(),
          "Could not parse Bank Rate row from rbi.org.in — using provisional default (6.25%).",
        ),
      );
    }

    cached = {
      payload: parsed,
      expiresAt: Date.now() + CACHE_TTL_MS,
    };

    return NextResponse.json(parsed, {
      headers: { "Cache-Control": "public, max-age=300" },
    });
  } catch {
    return NextResponse.json(buildFallbackRbiRate());
  } finally {
    clearTimeout(timer);
  }
}

