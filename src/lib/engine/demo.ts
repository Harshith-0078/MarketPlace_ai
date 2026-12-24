import { CATEGORIES, CATEGORY_MAP, CATEGORY_IDS } from "../data/categories";
import {
  DEFAULT_CENTER,
  LOCALITY_SEEDS,
  type LocalitySeed,
} from "../data/seeds";
import {
  clamp,
  distanceMeters,
  hashString,
  offsetPoint,
  round,
  seededRandom,
} from "../geo";
import type {
  AnchorType,
  Archetype,
  CategoryId,
  LocalityProfile,
  MapPoint,
} from "../types";

const ANCHOR_TYPES: AnchorType[] = [
  "transit",
  "education",
  "office",
  "healthcare",
  "market",
  "leisure",
  "residential",
];

const ANCHOR_LABELS: Record<AnchorType, string> = {
  transit: "Transit stop",
  education: "School / college",
  office: "Office / coworking",
  healthcare: "Clinic / hospital",
  market: "Market / store",
  leisure: "Food & leisure spot",
  residential: "Residential cluster",
};

const ANCHOR_MARKER_CAP: Record<AnchorType, number> = {
  transit: 3,
  education: 3,
  office: 3,
  healthcare: 3,
  market: 2,
  leisure: 3,
  residential: 2,
};

const ARCHETYPES: Archetype[] = [
  "premium",
  "office",
  "student",
  "residential",
  "market",
  "suburban",
];

const ARCHETYPE_AREA_TYPE: Record<Archetype, string> = {
  premium: "Mixed-use neighbourhood",
  office: "Office & residential belt",
  student: "Student & residential belt",
  residential: "Residential neighbourhood",
  market: "Local market area",
  suburban: "Emerging suburb",
};

export interface DemoProfileInput {
  lat: number;
  lng: number;
  radiusM: number;
  name?: string;
  city?: string;
}

export function nearestSeed(lat: number, lng: number): {
  seed: LocalitySeed;
  distance: number;
} {
  let best = LOCALITY_SEEDS[0];
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const seed of LOCALITY_SEEDS) {
    const distance = distanceMeters(lat, lng, seed.lat, seed.lng);
    if (distance < bestDistance) {
      best = seed;
      bestDistance = distance;
    }
  }
  return { seed: best, distance: bestDistance };
}

export function findSeed(id: string): LocalitySeed | undefined {
  return LOCALITY_SEEDS.find((seed) => seed.id === id);
}

export function searchSeeds(query: string, limit = 6): LocalitySeed[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const tokens = q.split(/\s+/).filter(Boolean);
  return LOCALITY_SEEDS.map((seed) => {
    const haystack = [
      seed.name,
      seed.shortName,
      seed.city,
      seed.areaType,
      ...seed.aliases,
    ]
      .join(" ")
      .toLowerCase();
    const matchesAll = tokens.every((token) => haystack.includes(token));
    const starts = seed.name.toLowerCase().startsWith(tokens[0]) ? 2 : 0;
    return { seed, score: matchesAll ? 1 + starts : 0 };
  })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((entry) => entry.seed);
}

function genericBase(lat: number, lng: number): LocalitySeed {
  const key = `${lat.toFixed(3)},${lng.toFixed(3)}`;
  const rand = seededRandom(hashString(key));
  const archetype = ARCHETYPES[Math.floor(rand() * ARCHETYPES.length)];
  const population = 48_000 + Math.floor(rand() * 38_000);
  const footfallIndex = 46 + Math.floor(rand() * 34);
  const purchasingPowerIndex =
    archetype === "premium" || archetype === "office"
      ? 78 + Math.floor(rand() * 10)
      : 62 + Math.floor(rand() * 16);
  const accessScore = 56 + Math.floor(rand() * 24);
  const rentBase: Record<Archetype, number> = {
    premium: 1.3,
    office: 1.12,
    student: 1.05,
    residential: 0.94,
    market: 1.0,
    suburban: 0.76,
  };
  const rentIndex = round(rentBase[archetype] + (rand() - 0.5) * 0.08, 2);
  const density = population / 60_000;
  const anchors: Record<AnchorType, number> = {
    transit: Math.max(1, Math.round((2 + rand() * 3) * density * 1.4)),
    education: Math.max(2, Math.round((6 + rand() * 5) * density)),
    office: Math.max(4, Math.round((8 + rand() * 22) * density)),
    healthcare: Math.max(2, Math.round((4 + rand() * 5) * density)),
    market: Math.max(2, Math.round((3 + rand() * 4) * density)),
    leisure: Math.max(3, Math.round((6 + rand() * 10) * density)),
    residential: Math.max(8, Math.round((14 + rand() * 12) * density)),
  };
  const competitionFactor = 0.75 + rand() * 0.7;
  const competitors = Object.fromEntries(
    CATEGORIES.map((category) => [
      category.id,
      Math.max(
        2,
        Math.round(category.competitionCeiling * competitionFactor * (0.85 + rand() * 0.3)),
      ),
    ]),
  ) as Record<CategoryId, number>;

  return {
    id: "pinned",
    name: "Pinned location",
    shortName: "Pinned location",
    city: "Your location",
    lat,
    lng,
    areaType: ARCHETYPE_AREA_TYPE[archetype],
    archetype,
    population,
    footfallIndex,
    purchasingPowerIndex,
    accessScore,
    rentIndex,
    anchors,
    competitors,
    character: deriveCharacter(archetype, footfallIndex, purchasingPowerIndex, accessScore),
    aliases: [],
  };
}

export function deriveCharacter(
  archetype: Archetype,
  footfall: number,
  purchasingPower: number,
  access: number,
): string[] {
  const tags: string[] = [];
  if (archetype === "premium") tags.push("Premium spending");
  if (archetype === "office") tags.push("Office hub");
  if (archetype === "student") tags.push("Student crowd");
  if (archetype === "residential") tags.push("Family residential");
  if (archetype === "market") tags.push("Market high street");
  if (archetype === "suburban") tags.push("Emerging suburb");
  if (footfall >= 75) tags.push("High footfall");
  else if (footfall <= 55) tags.push("Quiet catchment");
  if (purchasingPower >= 82) tags.push("High purchasing power");
  if (access >= 75) tags.push("Well connected");
  return tags.slice(0, 4);
}

/**
 * Pure, deterministic demo profile. Works offline, with no API keys.
 * If the point is within 3.5 km of a curated seed, the seed profile is used;
 * within 15 km, the nearest seed is perturbed; beyond that, a generic profile
 * is generated from the rounded coordinates.
 */
export function buildDemoProfile(input: DemoProfileInput): LocalityProfile {
  const radiusM = input.radiusM;
  const { seed: near, distance } = nearestSeed(input.lat, input.lng);
  let base: LocalitySeed;
  let curated = false;

  if (distance <= 3500) {
    base = near;
    curated = true;
  } else if (distance <= 15_000) {
    const rand = seededRandom(
      hashString(`${input.lat.toFixed(3)},${input.lng.toFixed(3)}`),
    );
    const jitter = (spread: number) => 1 + (rand() - 0.5) * spread;
    base = {
      ...near,
      id: `near-${near.id}`,
      name: input.name?.trim() || `Near ${near.shortName}`,
      shortName: input.name?.trim() || `Near ${near.shortName}`,
      population: Math.round(near.population * jitter(0.3)),
      footfallIndex: clamp(Math.round(near.footfallIndex * jitter(0.25)), 20, 98),
      purchasingPowerIndex: clamp(
        Math.round(near.purchasingPowerIndex * jitter(0.16)),
        25,
        98,
      ),
      accessScore: clamp(Math.round(near.accessScore * jitter(0.22)), 20, 98),
      rentIndex: round(clamp(near.rentIndex * jitter(0.14), 0.55, 1.6), 2),
      anchors: Object.fromEntries(
        ANCHOR_TYPES.map((type) => [
          type,
          Math.max(1, Math.round(near.anchors[type] * jitter(0.35))),
        ]),
      ) as Record<AnchorType, number>,
      competitors: Object.fromEntries(
        CATEGORY_IDS.map((id) => [
          id,
          Math.max(2, Math.round(near.competitors[id] * jitter(0.35))),
        ]),
      ) as Record<CategoryId, number>,
      aliases: [],
    };
  } else {
    base = genericBase(input.lat, input.lng);
  }

  const areaRatio = (radiusM / 1000) ** 2;
  const anchors = Object.fromEntries(
    ANCHOR_TYPES.map((type) => [
      type,
      Math.max(0, Math.round(base.anchors[type] * areaRatio)),
    ]),
  ) as Record<AnchorType, number>;

  const competitors = Object.fromEntries(
    CATEGORY_IDS.map((id) => {
      const c = base.competitors[id];
      return [
        id,
        {
          within500: Math.max(0, Math.round(c * 0.24)),
          within1000: c,
          within3000: Math.round(c * 5.2),
        },
      ];
    }),
  ) as LocalityProfile["competitors"];

  const shortName =
    input.name?.trim() ||
    (curated ? base.shortName : base.id === "pinned" ? "Pinned location" : base.shortName);
  const city =
    input.city?.trim() || (base.city === "Your location" ? "Your location" : base.city);

  const mapPoints = buildDemoMapPoints({
    lat: input.lat,
    lng: input.lng,
    radiusM,
    anchorCounts: anchors,
    competitorCounts: Object.fromEntries(
      CATEGORY_IDS.map((id) => [id, base.competitors[id]]),
    ) as Record<CategoryId, number>,
  });

  const character = curated
    ? base.character
    : deriveCharacter(
        base.archetype,
        base.footfallIndex,
        base.purchasingPowerIndex,
        base.accessScore,
      );

  return {
    lat: input.lat,
    lng: input.lng,
    radiusM,
    name: base.name === "Pinned location" ? shortName : input.name?.trim() || base.name,
    shortName,
    city,
    areaType: base.areaType,
    archetype: base.archetype,
    character,
    population: Math.round(base.population * areaRatio),
    densityPerKm2: Math.round(base.population / (Math.PI * 1 * 1)),
    footfallIndex: base.footfallIndex,
    purchasingPowerIndex: base.purchasingPowerIndex,
    accessScore: base.accessScore,
    rentIndex: base.rentIndex,
    anchorCounts: anchors,
    competitors,
    mapPoints,
    source: "demo",
    curated,
    placesScanned: estimatePlacesScanned(base),
    generatedAt: new Date().toISOString(),
  };
}

function estimatePlacesScanned(seed: LocalitySeed): number {
  return Object.values(seed.competitors).reduce((sum, count) => sum + count, 0);
}

interface MapPointInput {
  lat: number;
  lng: number;
  radiusM: number;
  anchorCounts: Record<AnchorType, number>;
  competitorCounts: Record<CategoryId, number>;
}

function buildDemoMapPoints(input: MapPointInput): MapPoint[] {
  const points: MapPoint[] = [];
  const baseKey = `${input.lat.toFixed(4)},${input.lng.toFixed(4)}`;
  const maxAnchorDist = Math.max(250, input.radiusM * 0.9);

  for (const type of ANCHOR_TYPES) {
    const capped = Math.min(
      ANCHOR_MARKER_CAP[type],
      Math.max(0, Math.round(input.anchorCounts[type] > 0 ? ANCHOR_MARKER_CAP[type] * Math.min(1, input.anchorCounts[type] / 2) : 0)),
    );
    for (let i = 0; i < capped; i += 1) {
      const rand = seededRandom(hashString(`${baseKey}:anchor:${type}:${i}`));
      const bearing = rand() * 360;
      const distance = 80 + rand() * maxAnchorDist;
      const pos = offsetPoint(input.lat, input.lng, bearing, distance);
      points.push({
        id: `anchor-${type}-${i}`,
        lat: round(pos.lat, 6),
        lng: round(pos.lng, 6),
        name: ANCHOR_LABELS[type],
        kind: "anchor",
        group: type,
        distanceM: Math.round(distance),
      });
    }
  }

  for (const id of CATEGORY_IDS) {
    const count = input.competitorCounts[id];
    const n = clamp(Math.round(Math.sqrt(count) * 1.05), 2, 8);
    for (let i = 0; i < n; i += 1) {
      const rand = seededRandom(hashString(`${baseKey}:competitor:${id}:${i}`));
      const bearing = rand() * 360;
      const distance = 160 + rand() ** 1.35 * 2840;
      const pos = offsetPoint(input.lat, input.lng, bearing, distance);
      points.push({
        id: `competitor-${id}-${i}`,
        lat: round(pos.lat, 6),
        lng: round(pos.lng, 6),
        name: `${CATEGORY_MAP[id].name} competitor`,
        kind: "competitor",
        group: id,
        distanceM: Math.round(distance),
      });
    }
  }

  return points;
}

/** A safe fallback point (central Bengaluru) for when no location is provided. */
export function demoCenter(): { lat: number; lng: number } {
  return { ...DEFAULT_CENTER };
}
