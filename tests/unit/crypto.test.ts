import { describe, expect, it } from "vitest";
import { decryptSecret, encryptSecret, generateToken, sha256 } from "@/lib/crypto";

describe("token encryption", () => {
  it("round-trips secrets", () => {
    const secret = "oauth-access-token-abc123!@#€漢字";
    const encrypted = encryptSecret(secret);
    expect(encrypted).not.toContain(secret);
    expect(decryptSecret(encrypted)).toBe(secret);
  });

  it("produces unique ciphertexts for the same plaintext (random IV)", () => {
    expect(encryptSecret("same")).not.toBe(encryptSecret("same"));
  });

  it("rejects tampered ciphertext", () => {
    const encrypted = encryptSecret("secret");
    const [iv, tag, data] = encrypted.split(".");
    const tampered = `${iv}.${tag}.${data!.slice(0, -4)}AAAA`;
    expect(() => decryptSecret(tampered)).toThrow();
  });

  it("rejects malformed input", () => {
    expect(() => decryptSecret("not-encrypted")).toThrow();
  });
});

describe("tokens", () => {
  it("generates url-safe unique tokens", () => {
    const a = generateToken();
    const b = generateToken();
    expect(a).not.toBe(b);
    expect(a).toMatch(/^[A-Za-z0-9_-]+$/);
  });

  it("hashes deterministically", () => {
    expect(sha256("x")).toBe(sha256("x"));
    expect(sha256("x")).not.toBe(sha256("y"));
  });
});
