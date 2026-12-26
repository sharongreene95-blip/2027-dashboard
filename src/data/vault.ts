/**
 * The login code protects what this device stores. A random key encrypts the data;
 * the code encrypts that key. The code itself is never saved, so it can't be
 * recovered, and changing it doesn't mean re-encrypting everything.
 */
export interface Vault {
  salt: Uint8Array<ArrayBuffer>;
  iv: Uint8Array<ArrayBuffer>;
  iterations: number;
  wrappedKey: ArrayBuffer;
}

export interface Sealed {
  iv: Uint8Array<ArrayBuffer>;
  data: ArrayBuffer;
}

export const MIN_CODE_LENGTH = 6;
const ITERATIONS = 600_000;
const AES = { name: "AES-GCM", length: 256 } as const;

const random = (bytes: number) => crypto.getRandomValues(new Uint8Array(bytes));

async function codeKey(code: string, salt: BufferSource, iterations: number) {
  const material = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(code.normalize("NFKC")),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations },
    material,
    AES,
    false,
    ["wrapKey", "unwrapKey"],
  );
}

async function wrap(key: CryptoKey, code: string): Promise<Vault> {
  const salt = random(16);
  const iv = random(12);
  const wrapper = await codeKey(code, salt, ITERATIONS);
  const wrappedKey = await crypto.subtle.wrapKey("raw", key, wrapper, { name: "AES-GCM", iv });
  return { salt, iv, iterations: ITERATIONS, wrappedKey };
}

/** Null when the code is wrong. */
async function unwrap(vault: Vault, code: string, extractable: boolean) {
  const wrapper = await codeKey(code, vault.salt, vault.iterations);
  try {
    return await crypto.subtle.unwrapKey(
      "raw",
      vault.wrappedKey,
      wrapper,
      { name: "AES-GCM", iv: vault.iv },
      AES,
      extractable,
      ["encrypt", "decrypt"],
    );
  } catch {
    return null;
  }
}

export async function createVault(code: string): Promise<{ vault: Vault; key: CryptoKey }> {
  const fresh = await crypto.subtle.generateKey(AES, true, ["encrypt", "decrypt"]);
  const vault = await wrap(fresh, code);
  return { vault, key: (await unwrap(vault, code, false))! };
}

export const openVault = (vault: Vault, code: string) => unwrap(vault, code, false);

/** Null when the current code is wrong. */
export async function changeCode(vault: Vault, current: string, next: string) {
  const key = await unwrap(vault, current, true);
  return key && wrap(key, next);
}

export async function seal(key: CryptoKey, value: unknown): Promise<Sealed> {
  const iv = random(12);
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  return { iv, data: await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, bytes) };
}

export async function unseal<T>(key: CryptoKey, { iv, data }: Sealed): Promise<T> {
  const bytes = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, data);
  return JSON.parse(new TextDecoder().decode(bytes));
}
