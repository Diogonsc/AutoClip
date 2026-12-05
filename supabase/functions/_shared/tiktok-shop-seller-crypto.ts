import { decryptToken, encryptToken, importKey } from './crypto.ts';

export const SELLER_CREDENTIAL_KEY_VERSION = 1;
export const SELLER_LEGACY_KEY_ID = 'legacy-v1';

export type SellerCredentialKind = 'access' | 'refresh';

export type SellerCredentialContext = {
  workspaceId: string;
  connectionId: string;
  kind: SellerCredentialKind;
  keyVersion?: number;
  keyId?: string;
};

export type SellerCredentialKeyring = {
  activeKeyId: string;
  keys: ReadonlyMap<string, CryptoKey>;
  legacyKeyId?: string;
};

export class SellerCredentialError extends Error {
  constructor() {
    super('Seller credentials are unavailable');
    this.name = 'SellerCredentialError';
  }
}

function requiredIdentifier(value: string): string {
  if (!/^[0-9a-f-]{36}$/i.test(value)) throw new SellerCredentialError();
  return value.toLowerCase();
}

function requiredKeyId(value: string): string {
  if (!/^[a-z][a-z0-9_-]{1,63}$/.test(value)) throw new SellerCredentialError();
  return value;
}

export function sellerCredentialAad(context: SellerCredentialContext): string {
  const version = context.keyVersion ?? SELLER_CREDENTIAL_KEY_VERSION;
  if (!Number.isInteger(version) || version < 1 || version > 32767) throw new SellerCredentialError();
  if (context.kind !== 'access' && context.kind !== 'refresh') throw new SellerCredentialError();
  const base = [
    'tiktok-shop-seller',
    `v${version}`,
    requiredIdentifier(context.workspaceId),
    requiredIdentifier(context.connectionId),
    context.kind,
  ];
  // v1 is retained exclusively for rows with no persisted key id. In v2 the
  // key id is authenticated, so changing either the column or envelope fails.
  if (context.keyId !== undefined) base.push('key', requiredKeyId(context.keyId));
  return base.join(':');
}

/** Backend-only key import. The generic error intentionally never includes secret material. */
export async function importSellerCredentialKey(secret?: string): Promise<CryptoKey> {
  if (!secret) throw new SellerCredentialError();
  try {
    return await importKey(secret);
  } catch {
    throw new SellerCredentialError();
  }
}

export async function encryptSellerCredential(
  key: CryptoKey,
  plaintext: string,
  context: SellerCredentialContext,
): Promise<string> {
  if (!plaintext) throw new SellerCredentialError();
  return encryptToken(key, plaintext, sellerCredentialAad(context));
}

export async function decryptSellerCredential(
  key: CryptoKey,
  ciphertext: string,
  context: SellerCredentialContext,
): Promise<string> {
  try {
    return await decryptToken(key, ciphertext, sellerCredentialAad(context));
  } catch {
    throw new SellerCredentialError();
  }
}

/**
 * Imports a backend-only keyring. The JSON/object boundary is intentionally
 * strict: each id is resolved exactly once and there is no trial-decrypt.
 */
export async function importSellerCredentialKeyring(input: {
  activeKeyId: string;
  keys: Record<string, string | undefined>;
  legacyKeyId?: string;
}): Promise<SellerCredentialKeyring> {
  const activeKeyId = requiredKeyId(input.activeKeyId);
  const legacyKeyId = input.legacyKeyId === undefined ? undefined : requiredKeyId(input.legacyKeyId);
  const keys = new Map<string, CryptoKey>();
  try {
    for (const [id, material] of Object.entries(input.keys)) {
      const keyId = requiredKeyId(id);
      if (!material || keys.has(keyId)) throw new SellerCredentialError();
      keys.set(keyId, await importKey(material));
    }
    if (!keys.has(activeKeyId) || (legacyKeyId && !keys.has(legacyKeyId))) throw new SellerCredentialError();
  } catch {
    throw new SellerCredentialError();
  }
  return { activeKeyId, keys, legacyKeyId };
}

/** Reads only backend secret values. A legacy-only deployment is explicit. */
export async function importSellerCredentialKeyringFromEnvironment(input: {
  activeKeyId?: string;
  keyringJson?: string;
  legacyKey?: string;
}): Promise<SellerCredentialKeyring> {
  if (input.keyringJson === undefined) {
    if (!input.legacyKey) throw new SellerCredentialError();
    return importSellerCredentialKeyring({
      activeKeyId: SELLER_LEGACY_KEY_ID,
      legacyKeyId: SELLER_LEGACY_KEY_ID,
      keys: { [SELLER_LEGACY_KEY_ID]: input.legacyKey },
    });
  }
  let parsed: unknown;
  try { parsed = JSON.parse(input.keyringJson); } catch { throw new SellerCredentialError(); }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed) || !input.activeKeyId) throw new SellerCredentialError();
  const keys: Record<string, string | undefined> = {};
  for (const [id, material] of Object.entries(parsed as Record<string, unknown>)) {
    if (typeof material !== 'string') throw new SellerCredentialError();
    keys[id] = material;
  }
  if (input.legacyKey) keys[SELLER_LEGACY_KEY_ID] = input.legacyKey;
  return importSellerCredentialKeyring({ activeKeyId: input.activeKeyId, keys, legacyKeyId: input.legacyKey ? SELLER_LEGACY_KEY_ID : undefined });
}

function keyFor(keyring: SellerCredentialKeyring, keyId: string): CryptoKey {
  const key = keyring.keys.get(requiredKeyId(keyId));
  if (!key) throw new SellerCredentialError();
  return key;
}

export async function encryptSellerCredentialWithKeyring(
  keyring: SellerCredentialKeyring,
  plaintext: string,
  context: SellerCredentialContext,
): Promise<{ keyId: string; ciphertext: string }> {
  if (!plaintext || context.keyId !== undefined) throw new SellerCredentialError();
  const keyId = keyring.activeKeyId;
  const payload = await encryptToken(keyFor(keyring, keyId), plaintext, sellerCredentialAad({ ...context, keyId }));
  return { keyId, ciphertext: `v2:${keyId}:${payload}` };
}

/** Decrypts only the exact persisted key id; legacy v1 is explicit, never a fallback. */
export async function decryptSellerCredentialWithKeyring(
  keyring: SellerCredentialKeyring,
  ciphertext: string,
  persistedKeyId: string | null,
  context: SellerCredentialContext,
): Promise<string> {
  try {
    if (persistedKeyId === null) {
      const legacy = keyring.legacyKeyId;
      if (!legacy || !ciphertext.startsWith('v1:')) throw new SellerCredentialError();
      return await decryptToken(keyFor(keyring, legacy), ciphertext, sellerCredentialAad(context));
    }
    const keyId = requiredKeyId(persistedKeyId);
    const parts = ciphertext.split(':');
    if (parts.length !== 5 || parts[0] !== 'v2' || parts[1] !== keyId || parts[2] !== 'v1') throw new SellerCredentialError();
    return await decryptToken(keyFor(keyring, keyId), parts.slice(2).join(':'), sellerCredentialAad({ ...context, keyId }));
  } catch {
    throw new SellerCredentialError();
  }
}
