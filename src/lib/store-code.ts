export const DEFAULT_WA_BOT_NUMBER =
  process.env.NEXT_PUBLIC_WA_BOT_NUMBER || "6285182694673";

export interface StoreIdentity {
  id: string;
  username?: string | null;
  businessName?: string | null;
  name?: string | null;
}

export function slugifyStoreName(raw: string): string {
  return raw
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "")
    .slice(0, 20);
}

export function getStoreDisplayName(user: StoreIdentity): string {
  return (
    user.businessName?.trim() ||
    user.name?.trim() ||
    user.username?.trim() ||
    "Toko UMKM"
  );
}

function shortDeterministicHash(input: string): string {
  // FNV-1a 32-bit hash over full ID so even similar IDs produce distinct suffixes
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36).padStart(5, "0").slice(0, 5);
}

export function buildStoreCode(user: StoreIdentity): string {
  const cleanUsername = user.username ? slugifyStoreName(user.username) : "";
  if (cleanUsername.length >= 2) {
    return cleanUsername;
  }

  const baseSlug =
    slugifyStoreName(user.businessName || user.name || "") || "toko";
  const suffix = shortDeterministicHash(user.id);
  return `${baseSlug}-${suffix}`;
}

export function buildWhatsAppStoreLink(
  storeCode: string,
  botNumber = DEFAULT_WA_BOT_NUMBER
): string {
  const digits = botNumber.replace(/\D/g, "");
  return `https://wa.me/${digits}?text=${encodeURIComponent(`TOKO ${storeCode}`)}`;
}

export function matchStoreQuery<T extends StoreIdentity>(
  merchants: T[],
  rawQuery: string
): T | null {
  const query = rawQuery.trim().toLowerCase();
  if (!query) return null;

  const querySlug = slugifyStoreName(query);

  // 1. Exact storeCode match (deep link guaranteed hit)
  const byCode = merchants.find(
    (m) => buildStoreCode(m).toLowerCase() === query
  );
  if (byCode) return byCode;

  // 2. Exact username match
  const byUsername = merchants.find(
    (m) => m.username && m.username.trim().toLowerCase() === query
  );
  if (byUsername) return byUsername;

  // 3. Exact ID or >=6 char ID prefix match
  if (query.length >= 6) {
    const byId = merchants.find(
      (m) => m.id.toLowerCase() === query || m.id.toLowerCase().startsWith(query)
    );
    if (byId) return byId;
  }

  // 4. Exact slug match on businessName or name
  if (querySlug.length >= 2) {
    const exactSlugMatches = merchants.filter((m) => {
      const bizSlug = slugifyStoreName(m.businessName || "");
      const nameSlug = slugifyStoreName(m.name || "");
      return bizSlug === querySlug || nameSlug === querySlug;
    });
    if (exactSlugMatches.length === 1) return exactSlugMatches[0];

    // 5. Unique substring match on businessName
    const partialMatches = merchants.filter((m) => {
      const bizSlug = slugifyStoreName(m.businessName || m.name || "");
      return bizSlug.includes(querySlug);
    });
    if (partialMatches.length === 1) return partialMatches[0];
  }

  return null;
}
