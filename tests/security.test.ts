import { beforeAll, describe, expect, it } from "vitest";
import { randomBytes } from "node:crypto";
import { blindIndex, decrypt, decryptJson, encrypt, encryptJson, hashPassword, verifyPassword } from "@/lib/crypto";
import { findSsnLikeValues, looksLikeSsn } from "@/lib/ssn-guard";

beforeAll(() => {
  process.env.DATA_ENCRYPTION_KEY = randomBytes(32).toString("base64");
});

describe("encryption", () => {
  it("round-trips strings and JSON", () => {
    expect(decrypt(encrypt("Jane Doe"))).toBe("Jane Doe");
    expect(decryptJson(encryptJson({ a: [1, "x"] }))).toEqual({ a: [1, "x"] });
  });

  it("uses a fresh IV each time", () => {
    expect(encrypt("same")).not.toBe(encrypt("same"));
  });

  it("does not leak plaintext", () => {
    expect(encrypt("jane@example.com")).not.toContain("jane");
  });

  it("rejects tampered ciphertext", () => {
    const parts = encrypt("secret").split(":");
    const ct = Buffer.from(parts[3], "base64");
    ct[0] ^= 1;
    parts[3] = ct.toString("base64");
    expect(() => decrypt(parts.join(":"))).toThrow();
  });

  it("blind index is stable and case-insensitive", () => {
    expect(blindIndex(" Jane@Example.com ")).toBe(blindIndex("jane@example.com"));
    expect(blindIndex("a@example.com")).not.toBe(blindIndex("b@example.com"));
  });
});

describe("passwords", () => {
  it("verifies the right password only", () => {
    const h = hashPassword("correct horse battery");
    expect(verifyPassword("correct horse battery", h)).toBe(true);
    expect(verifyPassword("wrong", h)).toBe(false);
    expect(verifyPassword("x", "garbage")).toBe(false);
  });
});

describe("SSN guard", () => {
  it.each(["123-45-6789", "my ssn 123 45 6789", "123456789"])("flags %s", (s) => {
    expect(looksLikeSsn(s)).toBe(true);
  });

  it.each(["(330) 555-0142", "3305550142", "330-555-0142", "zip 44281", "$250,000", "1234567890"])("allows %s", (s) => {
    expect(looksLikeSsn(s)).toBe(false);
  });

  it("finds nested SSN-like values with their path", () => {
    expect(findSsnLikeValues({ notes: "ok", kids: [{ name: "123-45-6789" }] })).toEqual(["kids[0].name"]);
  });
});
