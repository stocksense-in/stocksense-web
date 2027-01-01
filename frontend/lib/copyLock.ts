// An optional password on a copy (lib/savedCopy.ts), with the browser's own cryptography and none of ours: PBKDF2 makes a key from the
// password, and AES-GCM locks the text with it and notices any change. Nobody can open the file without the password, us included.
// Pure, no imports, tested in lib/copyLock.test.ts.

export interface Locked { by: 'PBKDF2-SHA256/AES-256-GCM'; rounds: number; salt: string; iv: string; data: string }
const BY = 'PBKDF2-SHA256/AES-256-GCM';
/** OWASP's figure for PBKDF2 with SHA-256 (Password Storage Cheat Sheet, read 1 January 2027). A file says its own, up to a limit: more would only keep someone waiting. */
export const ROUNDS = 600_000;
const MOST_ROUNDS = 3_000_000;
export const SHORTEST = 8;

const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;
export const isLocked = (v: unknown): v is Locked => {
  const x = v as Partial<Record<keyof Locked, unknown>> | null;
  return typeof x === 'object' && x !== null && Object.keys(x).length === 5 && x.by === BY && Number.isInteger(x.rounds) && (x.rounds as number) >= 100_000 && (x.rounds as number) <= MOST_ROUNDS
    && [x.salt, x.iv, x.data].every(s => typeof s === 'string' && BASE64.test(s) && s.length % 4 === 0) && (x.salt as string).length === 24 && (x.iv as string).length === 16;
};

/** Browsers offer it only on a secure address (https). */
export const canLock = (): boolean => typeof crypto !== 'undefined' && !!crypto.subtle;

function toText(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(s);
}
const toBytes = (s: string): Uint8Array<ArrayBuffer> => Uint8Array.from(atob(s), c => c.charCodeAt(0));

async function keyOf(password: string, salt: Uint8Array<ArrayBuffer>, rounds: number): Promise<CryptoKey> {
  // The same letters typed on another keyboard can come as other characters; NFKC makes them one.
  const from = await crypto.subtle.importKey('raw', new TextEncoder().encode(password.normalize('NFKC')), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: rounds }, from, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

export async function lock(text: string, password: string): Promise<Locked> {
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await keyOf(password, salt, ROUNDS), new TextEncoder().encode(text));
  return { by: BY, rounds: ROUNDS, salt: toText(salt), iv: toText(iv), data: toText(new Uint8Array(data)) };
}

/** Null when the password is wrong or the file was changed: there is no telling which. */
export async function unlock(l: Locked, password: string): Promise<string | null> {
  try {
    const text = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: toBytes(l.iv) }, await keyOf(password, toBytes(l.salt), l.rounds), toBytes(l.data));
    return new TextDecoder('utf-8', { fatal: true }).decode(text);
  } catch { return null; }
}
