import { NextResponse } from "next/server";
import { readdir } from "node:fs/promises";
import path from "node:path";

export const runtime = "nodejs";

const MIME_BY_EXT: Record<string, string> = {
  ".pdf": "application/pdf",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
};

function labelFromFileName(fileName: string): string {
  const base = fileName.replace(/\.[^.]+$/, "");
  return base
    .replace(/^(?:sample|demo)-\d+-/i, "")
    .replace(/[-_]+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export async function GET() {
  try {
    const dir = path.join(process.cwd(), "public", "sample-invoices");
    const entries = await readdir(dir);
    const items = entries
      .filter((name) => {
        const ext = path.extname(name).toLowerCase();
        return ext in MIME_BY_EXT;
      })
      .sort()
      .map((name) => {
        const ext = path.extname(name).toLowerCase();
        return {
          name,
          label: labelFromFileName(name),
          url: `/sample-invoices/${encodeURIComponent(name)}`,
          mimeType: MIME_BY_EXT[ext] ?? "application/octet-stream",
        };
      });

    return NextResponse.json({ items });
  } catch {
    return NextResponse.json({ items: [] });
  }
}
