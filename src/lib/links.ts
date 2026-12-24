import { normalizeRadiusM } from "./engine/engine";
import type { CategoryId } from "./types";

export interface LocationLink {
  lat: number;
  lng: number;
  radiusM?: number;
  name?: string;
  city?: string;
}

/** Round coordinates so URLs stay short and shareable. */
export function roundCoord(value: number): number {
  return Math.round(value * 100_000) / 100_000;
}

function appendLocation(params: URLSearchParams, loc: LocationLink): void {
  params.set("lat", String(roundCoord(loc.lat)));
  params.set("lng", String(roundCoord(loc.lng)));
  if (loc.radiusM) params.set("r", String(normalizeRadiusM(loc.radiusM)));
  if (loc.name?.trim()) params.set("name", loc.name.trim());
  if (loc.city?.trim()) params.set("city", loc.city.trim());
}

export function exploreHref(loc: LocationLink): string {
  const params = new URLSearchParams();
  appendLocation(params, { ...loc, radiusM: loc.radiusM ?? 1000 });
  return `/explore?${params.toString()}`;
}

export function businessHref(
  categoryId: CategoryId | string,
  loc: LocationLink,
): string {
  const params = new URLSearchParams();
  appendLocation(params, { ...loc, radiusM: loc.radiusM ?? 1000 });
  return `/business/${categoryId}?${params.toString()}`;
}

export type SearchParamsRecord = Record<string, string | string[] | undefined>;

export function firstParam(
  value: string | string[] | undefined,
): string | undefined {
  if (Array.isArray(value)) return value[0];
  return value;
}

export interface ParsedLocation {
  lat: number;
  lng: number;
  radiusM: number;
  name?: string;
  city?: string;
}

export function parseLocationParams(
  params: SearchParamsRecord,
): ParsedLocation | null {
  const latRaw = firstParam(params.lat);
  const lngRaw = firstParam(params.lng);
  if (!latRaw || !lngRaw) return null;
  const lat = Number(latRaw);
  const lng = Number(lngRaw);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;

  const rRaw = Number(firstParam(params.r) ?? 1000);
  const radiusM = normalizeRadiusM(Number.isFinite(rRaw) ? rRaw : 1000);
  const name = firstParam(params.name)?.trim().slice(0, 120) || undefined;
  const city = firstParam(params.city)?.trim().slice(0, 80) || undefined;

  return { lat, lng, radiusM, name, city };
}

/** Place phrase used in headings: "Indiranagar" or "this location". */
export function placeLabel(shortName: string): string {
  return /pinned location|your location/i.test(shortName)
    ? "this location"
    : shortName;
}

export const BUCKET_OPTIONS = [
  { value: "all", label: "All ideas" },
  { value: "food", label: "Food & drink" },
  { value: "retail", label: "Retail" },
  { value: "health", label: "Health" },
  { value: "services", label: "Services" },
] as const;

export type BucketFilter = (typeof BUCKET_OPTIONS)[number]["value"];
