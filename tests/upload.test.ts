import { describe, expect, it } from "vitest";
import { verifyUploadMagicBytes } from "@/lib/schemas";

describe("Invoice upload magic-byte verification (F-23)", () => {
  it("accepts genuine PDF, PNG, JPEG, and WebP signatures", () => {
    expect(verifyUploadMagicBytes(Buffer.from("%PDF-1.7\n..."), "application/pdf")).toBe(true);
    expect(
      verifyUploadMagicBytes(
        Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]),
        "image/png",
      ),
    ).toBe(true);
    expect(verifyUploadMagicBytes(Buffer.from([0xff, 0xd8, 0xff, 0xe0]), "image/jpeg")).toBe(true);
    const webp = Buffer.from("RIFF\x00\x00\x00\x00WEBP");
    expect(verifyUploadMagicBytes(webp, "image/webp")).toBe(true);
  });

  it("rejects spoofed MIME types and polyglot payloads", () => {
    expect(verifyUploadMagicBytes(Buffer.from("<script>alert(1)</script>"), "application/pdf")).toBe(false);
    expect(verifyUploadMagicBytes(Buffer.from("MZ\x90\x00\x03\x00\x00\x00"), "image/png")).toBe(false);
    expect(verifyUploadMagicBytes(Buffer.from("not-a-jpeg"), "image/jpeg")).toBe(false);
    expect(verifyUploadMagicBytes(Buffer.from("RIFF\x00\x00\x00\x00WAVE"), "image/webp")).toBe(false);
    expect(verifyUploadMagicBytes(Buffer.from(""), "application/pdf")).toBe(false);
    expect(verifyUploadMagicBytes(Buffer.from("%PDF-1.4"), "image/png")).toBe(false);
  });
});
