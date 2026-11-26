/**
 * Password stretching happens in the browser.
 *
 * Workers Free allows 10 ms of CPU per request, which is far too little for
 * PBKDF2 — so we derive a 310k-iteration key here and the server only ever
 * stores/compares sha256 of it.
 */

const ITERATIONS = 310_000;

function toHex(buf: ArrayBuffer): string {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Deterministic 64-hex-char credential for a password + purpose ("dl" | "acct"). */
export async function deriveKey(password: string, purpose: string): Promise<string> {
  const enc = new TextEncoder();
  const salt = enc.encode(`fling:v1:${purpose}`);
  const base = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, [
    "deriveBits",
  ]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations: ITERATIONS },
    base,
    256,
  );
  return toHex(bits);
}
