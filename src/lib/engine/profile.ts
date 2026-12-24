import { clamp } from "../geo";
import { buildLiveProfile, getGeoapifyKey } from "../geoapify";
import type { LocalityProfile } from "../types";
import { buildDemoProfile } from "./demo";
import { normalizeRadiusM } from "./engine";

export interface ProfileInput {
  lat: number;
  lng: number;
  radiusM?: number;
  name?: string;
  city?: string;
}

interface CacheEntry {
  profile: LocalityProfile;
  expiresAt: number;
}

const LIVE_CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const LIVE_CACHE_MAX = 120;

const globalForCache = globalThis as unknown as {
  __marketplaceLiveProfileCache?: Map<string, CacheEntry>;
};
const liveCache =
  globalForCache.__marketplaceLiveProfileCache ??
  (globalForCache.__marketplaceLiveProfileCache = new Map<string, CacheEntry>());

function cacheKey(lat: number, lng: number, radiusM: number): string {
  return `${lat.toFixed(3)},${lng.toFixed(3)},${radiusM}`;
}

function readCache(key: string): LocalityProfile | null {
  const entry = liveCache.get(key);
  if (!entry) return null;
  if (entry.expiresAt < Date.now()) {
    liveCache.delete(key);
    return null;
  }
  return entry.profile;
}

function writeCache(key: string, profile: LocalityProfile): void {
  if (liveCache.size >= LIVE_CACHE_MAX) {
    const oldest = liveCache.keys().next().value;
    if (oldest) liveCache.delete(oldest);
  }
  liveCache.set(key, {
    profile,
    expiresAt: Date.now() + LIVE_CACHE_TTL_MS,
  });
}

export function sanitizeCoords(lat: number, lng: number): { lat: number; lng: number } {
  return {
    lat: clamp(lat, -90, 90),
    lng: clamp(lng, -180, 180),
  };
}

/**
 * Returns a locality profile for any point.
 * - Uses live Geoapify data when GEOAPIFY_API_KEY is configured.
 * - Falls back to the deterministic demo dataset on failure or when no key exists.
 */
export async function getProfile(input: ProfileInput): Promise<LocalityProfile> {
  const { lat, lng } = sanitizeCoords(input.lat, input.lng);
  const radiusM = normalizeRadiusM(input.radiusM ?? 1000);
  const name = input.name?.trim() || undefined;
  const city = input.city?.trim() || undefined;

  if (getGeoapifyKey()) {
    const key = cacheKey(lat, lng, radiusM);
    const cached = readCache(key);
    if (cached) {
      return applyLabels(cached, name, city);
    }
    try {
      const profile = await buildLiveProfile({ lat, lng, radiusM, name, city });
      writeCache(key, profile);
      return profile;
    } catch (error) {
      console.error("Live profile failed; falling back to demo data.", error);
    }
  }

  return buildDemoProfile({ lat, lng, radiusM, name, city });
}

function applyLabels(
  profile: LocalityProfile,
  name?: string,
  city?: string,
): LocalityProfile {
  if (!name && !city) return profile;
  return {
    ...profile,
    name: name ?? profile.name,
    shortName: name ?? profile.shortName,
    city: city ?? profile.city,
  };
}
