import {
  CATEGORY_IDS,
  CATEGORY_MAP,
} from "./data/categories";
import { LOCALITY_SEEDS, type LocalitySeed } from "./data/seeds";
import { clamp, distanceMeters, round } from "./geo";
import { deriveCharacter, nearestSeed } from "./engine/demo";
import type {
  AnchorType,
  Archetype,
  CategoryId,
  CompetitorStats,
  LocalityProfile,
  LocationSuggestion,
  MapPoint,
} from "./types";

const GEOAPIFY_BASE = "https://api.geoapify.com";
const PLACES_RADIUS_M = 3000;

export function getGeoapifyKey(): string | undefined {
  const key = process.env.GEOAPIFY_API_KEY?.trim();
  return key ? key : undefined;
}

export function hasGeoapifyKey(): boolean {
  return Boolean(getGeoapifyKey());
}

function timeoutSignal(ms = 8000): AbortSignal {
  return AbortSignal.timeout(ms);
}

interface AutocompleteResult {
  place_id?: string;
  lat?: number;
  lon?: number;
  formatted?: string;
  name?: string;
  address_line1?: string;
  address_line2?: string;
  city?: string;
  town?: string;
  village?: string;
  municipality?: string;
  county?: string;
  state?: string;
  suburb?: string;
  postcode?: string;
}

export async function autocompleteAddress(
  query: string,
  limit = 6,
): Promise<LocationSuggestion[]> {
  const key = getGeoapifyKey();
  if (!key) return [];
  const url = new URL(`${GEOAPIFY_BASE}/v1/geocode/autocomplete`);
  url.searchParams.set("text", query);
  url.searchParams.set("filter", "countrycode:in");
  url.searchParams.set("limit", String(limit));
  url.searchParams.set("lang", "en");
  url.searchParams.set("format", "json");
  url.searchParams.set("apiKey", key);

  const res = await fetch(url, { signal: timeoutSignal(6500) });
  if (!res.ok) throw new Error(`Geoapify autocomplete failed (${res.status})`);
  const json = (await res.json()) as { results?: AutocompleteResult[] };
  const results = json.results ?? [];
  const seen = new Set<string>();

  return results
    .filter(
      (item): item is AutocompleteResult & { lat: number; lon: number } =>
        typeof item.lat === "number" && typeof item.lon === "number",
    )
    .map((item, index) => {
      const formatted = item.formatted || item.address_line1 || query;
      const first = formatted.split(",")[0]?.trim();
      const name =
        item.name?.trim() ||
        item.address_line1?.trim() ||
        item.suburb?.trim() ||
        first ||
        "Location";
      const city =
        item.city ||
        item.town ||
        item.village ||
        item.municipality ||
        item.county ||
        item.state ||
        "";
      const id = item.place_id || `${item.lat},${item.lon},${index}`;
      return {
        id,
        name,
        city,
        label: formatted,
        lat: round(item.lat, 6),
        lng: round(item.lon, 6),
      };
    })
    .filter((item) => {
      if (seen.has(item.id)) return false;
      seen.add(item.id);
      return true;
    })
    .slice(0, limit);
}

interface ReverseResult {
  formatted?: string;
  name?: string;
  address_line1?: string;
  address_line2?: string;
  neighbourhood?: string;
  suburb?: string;
  district?: string;
  city_district?: string;
  city?: string;
  town?: string;
  village?: string;
  municipality?: string;
  county?: string;
  state_district?: string;
  state?: string;
}

function firstText(...values: Array<string | undefined>): string | undefined {
  for (const value of values) {
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return undefined;
}

export async function reverseGeocode(
  lat: number,
  lng: number,
): Promise<{ name: string; city: string; label: string } | null> {
  const key = getGeoapifyKey();
  if (!key) return null;
  const url = new URL(`${GEOAPIFY_BASE}/v1/geocode/reverse`);
  url.searchParams.set("lat", String(lat));
  url.searchParams.set("lon", String(lng));
  url.searchParams.set("limit", "1");
  url.searchParams.set("lang", "en");
  url.searchParams.set("format", "json");
  url.searchParams.set("apiKey", key);

  const res = await fetch(url, { signal: timeoutSignal(6500) });
  if (!res.ok) throw new Error(`Geoapify reverse geocode failed (${res.status})`);
  const json = (await res.json()) as { results?: ReverseResult[] };
  const item = json.results?.[0];
  if (!item) return null;
  const label = firstText(
    item.formatted,
    [item.address_line1, item.address_line2].filter(Boolean).join(", "),
  );
  const name =
    firstText(
      item.neighbourhood,
      item.suburb,
      item.district,
      item.city_district,
      item.city,
      item.town,
      item.village,
      item.name,
      item.address_line1,
      label?.split(",")[0],
    ) ?? "Pinned location";
  const city = firstText(
    item.city,
    item.town,
    item.village,
    item.municipality,
    item.county,
    item.state_district,
    item.state,
  );
  return { name, city: city ?? "", label: label ?? name };
}

interface PlaceFeature {
  type: "Feature";
  geometry: { type: "Point"; coordinates: [number, number] };
  properties: {
    place_id?: string;
    name?: string;
    categories?: string[];
    distance?: number;
    formatted?: string;
  };
}

interface ParsedPlace {
  id: string;
  name: string;
  lat: number;
  lng: number;
  categories: string[];
}

async function searchPlaces(params: {
  categories: string[];
  lat: number;
  lng: number;
  limit: number;
  radiusM?: number;
}): Promise<ParsedPlace[]> {
  const key = getGeoapifyKey();
  if (!key) return [];
  const radius = params.radiusM ?? PLACES_RADIUS_M;
  const url = new URL(`${GEOAPIFY_BASE}/v2/places`);
  url.searchParams.set("categories", params.categories.join(","));
  url.searchParams.set("filter", `circle:${params.lng},${params.lat},${radius}`);
  url.searchParams.set("bias", `proximity:${params.lng},${params.lat}`);
  url.searchParams.set("limit", String(params.limit));
  url.searchParams.set("lang", "en");
  url.searchParams.set("apiKey", key);

  const res = await fetch(url, { signal: timeoutSignal(9000) });
  if (!res.ok) throw new Error(`Geoapify Places failed (${res.status})`);
  const json = (await res.json()) as { features?: PlaceFeature[] };
  const features = json.features ?? [];

  return features
    .map((feature, index) => {
      const [lng, lat] = feature.geometry.coordinates;
      const props = feature.properties;
      return {
        id: props.place_id || `${lat.toFixed(5)},${lng.toFixed(5)},${index}`,
        name: props.name?.trim() || "",
        lat,
        lng,
        categories: props.categories ?? [],
      };
    })
    .filter(
      (place) =>
        Number.isFinite(place.lat) &&
        Number.isFinite(place.lng) &&
        distanceMeters(params.lat, params.lng, place.lat, place.lng) <=
          radius + 25,
    );
}

async function mapWithConcurrency<T, R>(
  items: T[],
  limit: number,
  fn: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let nextIndex = 0;
  const workers = Array.from(
    { length: Math.min(limit, items.length) },
    async () => {
      while (nextIndex < items.length) {
        const index = nextIndex;
        nextIndex += 1;
        results[index] = await fn(items[index], index);
      }
    },
  );
  await Promise.all(workers);
  return results;
}

interface AnchorQuery {
  type: AnchorType;
  categories: string[];
  limit: number;
}

const ANCHOR_QUERIES: AnchorQuery[] = [
  {
    type: "transit",
    categories: [
      "public_transport.bus",
      "public_transport.subway",
      "public_transport.train",
      "public_transport.tram",
      "public_transport.ferry",
    ],
    limit: 50,
  },
  {
    type: "education",
    categories: [
      "education.school",
      "education.college",
      "education.university",
      "education.library",
    ],
    limit: 50,
  },
  {
    type: "office",
    categories: [
      "office.company",
      "office.coworking",
      "office.it",
      "office.financial",
      "office.consulting",
    ],
    limit: 100,
  },
  {
    type: "healthcare",
    categories: [
      "healthcare.hospital",
      "healthcare.clinic_or_praxis",
      "healthcare.dentist",
      "healthcare.pharmacy",
    ],
    limit: 100,
  },
  {
    type: "market",
    categories: [
      "commercial.supermarket",
      "commercial.marketplace",
      "commercial.shopping_mall",
      "commercial.convenience",
    ],
    limit: 50,
  },
  {
    type: "leisure",
    categories: [
      "catering.restaurant",
      "catering.fast_food",
      "entertainment.cinema",
      "entertainment.culture",
    ],
    limit: 100,
  },
];

const ANCHOR_NAMES: Record<AnchorType, string> = {
  transit: "Transit stop",
  education: "School / college",
  office: "Office / coworking",
  healthcare: "Clinic / hospital",
  market: "Market / store",
  leisure: "Food & leisure spot",
  residential: "Residential cluster",
};

const LIVE_AREA_TYPE: Record<Archetype, string> = {
  premium: "Premium mixed-use neighbourhood",
  office: "Office & residential belt",
  student: "Student & residential belt",
  residential: "Residential neighbourhood",
  market: "Local market area",
  suburban: "Emerging suburb",
};

const EMPTY_ANCHORS: Record<AnchorType, number> = {
  transit: 0,
  education: 0,
  office: 0,
  healthcare: 0,
  market: 0,
  leisure: 0,
  residential: 0,
};

const EMPTY_COMPETITORS: Record<CategoryId, CompetitorStats> = Object.fromEntries(
  CATEGORY_IDS.map((id) => [id, { within500: 0, within1000: 0, within3000: 0, live: true }]),
) as Record<CategoryId, CompetitorStats>;

function countWithin(
  places: ParsedPlace[],
  lat: number,
  lng: number,
  meters: number,
): number {
  return places.filter(
    (place) => distanceMeters(lat, lng, place.lat, place.lng) <= meters,
  ).length;
}

function nearestCuratedSeed(lat: number, lng: number): {
  seed: LocalitySeed | undefined;
  distance: number;
} {
  const { seed, distance } = nearestSeed(lat, lng);
  return { seed: distance <= 15_000 ? seed : undefined, distance };
}

export interface LiveProfileInput {
  lat: number;
  lng: number;
  radiusM: number;
  name?: string;
  city?: string;
}

/**
 * Build a locality profile from live Geoapify data.
 * Throws if the upstream service is unavailable so callers can fall back to demo mode.
 */
export async function buildLiveProfile(
  input: LiveProfileInput,
): Promise<LocalityProfile> {
  if (!getGeoapifyKey()) throw new Error("Geoapify key is not configured");
  const { lat, lng, radiusM } = input;

  type QueryOutcome<T> = { ok: true; value: T } | { ok: false };

  const competitorJobs = CATEGORY_IDS.map((id) => ({
    id,
    categories: CATEGORY_MAP[id].competitorCategories,
    limit: 100,
    namePattern: CATEGORY_MAP[id].competitorNamePattern,
  }));

  const [competitorOutcomes, anchorOutcomes] = await Promise.all([
    mapWithConcurrency(competitorJobs, 4, async (job): Promise<QueryOutcome<{
      id: CategoryId;
      places: ParsedPlace[];
    }>> => {
      try {
        const places = await searchPlaces({
          categories: job.categories,
          lat,
          lng,
          limit: job.limit,
          radiusM: PLACES_RADIUS_M,
        });
        const regex = job.namePattern ? new RegExp(job.namePattern, "i") : null;
        return {
          ok: true,
          value: {
            id: job.id,
            places: regex ? places.filter((p) => regex.test(p.name)) : places,
          },
        };
      } catch (error) {
        console.error("Geoapify competitor query failed:", job.id, error);
        return { ok: false };
      }
    }),
    mapWithConcurrency(ANCHOR_QUERIES, 3, async (query): Promise<QueryOutcome<{
      type: AnchorType;
      places: ParsedPlace[];
    }>> => {
      try {
        const places = await searchPlaces({
          categories: query.categories,
          lat,
          lng,
          limit: query.limit,
          radiusM: PLACES_RADIUS_M,
        });
        return { ok: true, value: { type: query.type, places } };
      } catch (error) {
        console.error("Geoapify anchor query failed:", query.type, error);
        return { ok: false };
      }
    }),
  ]);

  const failedCompetitorQueries = competitorOutcomes.filter((o) => !o.ok).length;
  if (failedCompetitorQueries > 6) {
    throw new Error("Too many Geoapify queries failed");
  }

  const competitors: Record<CategoryId, CompetitorStats> = {
    ...EMPTY_COMPETITORS,
  };
  const anchorCounts: Record<AnchorType, number> = { ...EMPTY_ANCHORS };
  const mapPoints: MapPoint[] = [];
  let placesScanned = 0;

  for (const outcome of competitorOutcomes) {
    if (!outcome.ok) continue;
    const { id, places } = outcome.value;
    placesScanned += places.length;
    competitors[id] = {
      within500: countWithin(places, lat, lng, 500),
      within1000: countWithin(places, lat, lng, 1000),
      within3000: countWithin(places, lat, lng, 3000),
      live: true,
    };
    const closest = [...places]
      .sort(
        (a, b) =>
          distanceMeters(lat, lng, a.lat, a.lng) -
          distanceMeters(lat, lng, b.lat, b.lng),
      )
      .slice(0, 8);
    closest.forEach((place, index) => {
      mapPoints.push({
        id: `competitor-${id}-${place.id}-${index}`,
        lat: round(place.lat, 6),
        lng: round(place.lng, 6),
        name: place.name || `${CATEGORY_MAP[id].name} competitor`,
        kind: "competitor",
        group: id,
        distanceM: Math.round(distanceMeters(lat, lng, place.lat, place.lng)),
      });
    });
  }

  for (const outcome of anchorOutcomes) {
    if (!outcome.ok) continue;
    const { type, places } = outcome.value;
    placesScanned += places.length;
    const withinRadius = places.filter(
      (place) => distanceMeters(lat, lng, place.lat, place.lng) <= radiusM,
    );
    anchorCounts[type] = withinRadius.length;
    const closest = withinRadius
      .sort(
        (a, b) =>
          distanceMeters(lat, lng, a.lat, a.lng) -
          distanceMeters(lat, lng, b.lat, b.lng),
      )
      .slice(0, type === "office" || type === "leisure" ? 3 : 2);
    closest.forEach((place, index) => {
      mapPoints.push({
        id: `anchor-${type}-${place.id}-${index}`,
        lat: round(place.lat, 6),
        lng: round(place.lng, 6),
        name: place.name || ANCHOR_NAMES[type],
        kind: "anchor",
        group: type,
        distanceM: Math.round(distanceMeters(lat, lng, place.lat, place.lng)),
      });
    });
  }

  const areaRatio = (radiusM / 1000) ** 2;
  const { seed, distance } = nearestCuratedSeed(lat, lng);

  // Residential clusters are estimated from the nearest curated area or a default density.
  const residentialPerKm2 = seed ? seed.anchors.residential : 16;
  anchorCounts.residential = Math.max(
    0,
    Math.round(residentialPerKm2 * areaRatio),
  );

  // Normalise live counts to a 1 km-equivalent to choose a comparable archetype.
  const norm = (count: number) => count / Math.max(0.2, areaRatio);
  const nOffice = norm(anchorCounts.office);
  const nEducation = norm(anchorCounts.education);
  const nLeisure = norm(anchorCounts.leisure);
  const nMarket = norm(anchorCounts.market);
  const nTransit = norm(anchorCounts.transit);

  const densityPerKm2 = seed ? Math.round(seed.population / Math.PI) : 20_000;
  const fallbackArchetype: Archetype =
    nOffice >= 26
      ? "office"
      : nEducation >= 11 && nLeisure >= 12
        ? "student"
        : nMarket >= 7
          ? "market"
          : nOffice >= 18
            ? "premium"
            : densityPerKm2 < 16_000
              ? "suburban"
              : "residential";
  const archetype: Archetype = seed?.archetype ?? fallbackArchetype;

  const fallbackFootfall = clamp(
    Math.round(
      28 + 2.2 * Math.min(nTransit, 10) + 0.55 * Math.min(nOffice, 50) +
        1.4 * Math.min(nMarket, 12) + 0.5 * Math.min(nLeisure, 25),
    ),
    25,
    94,
  );
  const fallbackAccess = clamp(
    Math.round(
      50 + 2 * Math.min(nTransit, 12) + 0.3 * Math.min(nMarket, 15) +
        0.25 * Math.min(nOffice, 50) + 0.3 * Math.min(nEducation, 20),
    ),
    38,
    92,
  );

  const footfallIndex = seed?.footfallIndex ?? fallbackFootfall;
  const purchasingPowerIndex = seed?.purchasingPowerIndex ?? 68;
  const accessScore = seed?.accessScore ?? fallbackAccess;
  const rentIndex = seed?.rentIndex ?? 1.0;

  const population = Math.round(densityPerKm2 * Math.PI * areaRatio);

  const character = deriveCharacter(
    archetype,
    footfallIndex,
    purchasingPowerIndex,
    accessScore,
  );
  const extraTags: string[] = [];
  if (nOffice >= 20) extraTags.push("Office hub");
  if (nEducation >= 10) extraTags.push("Student belt");
  if (nTransit >= 4) extraTags.push("Transit-friendly");
  if (nMarket >= 8) extraTags.push("Retail high street");
  const mergedCharacter = Array.from(new Set([...character, ...extraTags])).slice(0, 4);

  const name = input.name?.trim() || "Pinned location";
  return {
    lat,
    lng,
    radiusM,
    name,
    shortName: name,
    city: input.city?.trim() || seed?.city || "India",
    areaType: seed?.areaType ?? LIVE_AREA_TYPE[archetype],
    archetype,
    character: mergedCharacter,
    population,
    densityPerKm2,
    footfallIndex,
    purchasingPowerIndex,
    accessScore,
    rentIndex,
    anchorCounts,
    competitors,
    mapPoints,
    source: "geoapify",
    curated: Boolean(seed) && distance <= 3500,
    placesScanned,
    generatedAt: new Date().toISOString(),
  };
}

/** Local demo search fallback, shared by the API and non-JS fallback paths. */
export function seedSuggestions(
  query: string,
  matches: LocalitySeed[],
): LocationSuggestion[] {
  return matches.map((seed) => ({
    id: seed.id,
    name: seed.shortName,
    city: seed.city,
    label: `${seed.name}, ${seed.city}`,
    lat: seed.lat,
    lng: seed.lng,
  }));
}

export function defaultSeedSuggestions(): LocationSuggestion[] {
  return seedSuggestions(
    "",
    [...LOCALITY_SEEDS].sort((a, b) => b.footfallIndex - a.footfallIndex),
  );
}
