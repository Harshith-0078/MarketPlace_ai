import {
  ARCHETYPE_LABELS,
  CATEGORIES,
  CATEGORY_IDS,
  CATEGORY_MAP,
} from "../data/categories";
import { clamp, round } from "../geo";
import { formatINR, formatPercent } from "../format";
import type {
  AnalysisResult,
  AnchorType,
  Archetype,
  Assessment,
  Assumptions,
  CashflowPoint,
  CategoryConfig,
  CategoryId,
  Confidence,
  FactorKey,
  FactorScore,
  LocalityProfile,
  MonthlyEconomics,
  Reason,
  Scenario,
  SetupItem,
  VerdictLevel,
} from "../types";

export const ALLOWED_RADII = [500, 1000, 3000] as const;
export type RadiusM = (typeof ALLOWED_RADII)[number];

export const FACTOR_LABELS: Record<FactorKey, string> = {
  demand: "Demand",
  competition: "Competition gap",
  access: "Access",
  cost: "Cost fit",
  fit: "Category fit",
};

const FACTOR_ORDER: FactorKey[] = [
  "demand",
  "competition",
  "access",
  "cost",
  "fit",
];

const ANCHOR_SHORT: Record<AnchorType, { singular: string; plural: string }> = {
  transit: { singular: "transit stop", plural: "transit stops" },
  education: { singular: "school/college", plural: "schools & colleges" },
  office: { singular: "office", plural: "offices & coworking spaces" },
  healthcare: { singular: "clinic/hospital", plural: "clinics & hospitals" },
  market: { singular: "market/store", plural: "markets & stores" },
  leisure: { singular: "food & leisure spot", plural: "food & leisure spots" },
  residential: { singular: "residential cluster", plural: "residential clusters" },
};

export function normalizeRadiusM(value: number): RadiusM {
  let best: RadiusM = 1000;
  let diff = Number.POSITIVE_INFINITY;
  for (const radius of ALLOWED_RADII) {
    const d = Math.abs(radius - value);
    if (d < diff) {
      best = radius;
      diff = d;
    }
  }
  return best;
}

export function radiusLabel(radiusM: number): string {
  if (radiusM <= 500) return "500 m";
  if (radiusM <= 1000) return "1 km";
  if (radiusM <= 2000) return "2 km";
  return `${round(radiusM / 1000, 1)} km`;
}

interface BandInfo {
  band: 500 | 1000 | 3000;
  count: number;
  capacity: number;
  bandLabel: string;
}

function getBandInfo(
  profile: LocalityProfile,
  category: CategoryConfig,
  radiusM: number,
): BandInfo {
  const band: 500 | 1000 | 3000 =
    radiusM <= 500 ? 500 : radiusM <= 1500 ? 1000 : 3000;
  const stats = profile.competitors[category.id];
  const count = band === 500 ? stats.within500 : band === 1000 ? stats.within1000 : stats.within3000;
  const bandFactor = band === 500 ? 0.3 : band === 1000 ? 1 : 4.2;
  const capacity = Math.max(1, category.competitionCeiling * bandFactor);
  return {
    band,
    count,
    capacity,
    bandLabel: band === 500 ? "500 m" : band === 1000 ? "1 km" : "3 km",
  };
}

interface NonCostFactors {
  demand: number;
  competition: number;
  access: number;
  fit: number;
  anchorScore: number;
  areaAffinity: number;
  band: BandInfo;
  topAnchors: { type: AnchorType; count: number; weight: number }[];
}

function computeNonCostFactors(
  profile: LocalityProfile,
  category: CategoryConfig,
): NonCostFactors {
  const weights = category.anchorWeights;
  let numerator = 0;
  let denominator = 0;
  let weightedTotal = 0;

  for (const type of Object.keys(ANCHOR_SHORT) as AnchorType[]) {
    const count = profile.anchorCounts[type] ?? 0;
    if (count <= 0) continue;
    const weight = weights[type] ?? 0;
    const effective = count + 0.25;
    numerator += effective * weight;
    denominator += effective * 5;
    weightedTotal += effective;
  }
  // If no anchors at all, anchorScore defaults to low.
  let anchorScore = denominator > 0 ? clamp((numerator / denominator) * 100, 0, 100) : 20;

  // Sparse anchors are common at 500 m; rebase slightly against a small floor
  // so a single nearby office does not read as zero demand.
  if (weightedTotal > 0 && weightedTotal < 14) {
    anchorScore = clamp(anchorScore * 0.82 + 10, 0, 100);
  }

  const densityScore = clamp((profile.densityPerKm2 / 32_000) * 100, 0, 100);
  const demand = clamp(
    0.45 * anchorScore +
      0.25 * profile.footfallIndex +
      0.15 * profile.purchasingPowerIndex +
      0.15 * densityScore,
    0,
    100,
  );

  const band = getBandInfo(profile, category, profile.radiusM);
  const pressure = band.count / band.capacity;
  const competition = clamp(100 - 55 * pressure, 5, 100);

  const access = clamp(profile.accessScore, 0, 100);
  const areaAffinity = category.areaAffinity[profile.archetype as Archetype] ?? 60;
  const fit = clamp(0.6 * anchorScore + 0.4 * areaAffinity, 0, 100);

  const topAnchors = (Object.keys(ANCHOR_SHORT) as AnchorType[])
    .map((type) => ({
      type,
      count: profile.anchorCounts[type] ?? 0,
      weight: weights[type] ?? 0,
    }))
    .filter((item) => item.count > 0 && item.weight > 0)
    .sort((a, b) => b.count * b.weight - a.count * a.weight)
    .slice(0, 3);

  return {
    demand,
    competition,
    access,
    fit,
    anchorScore,
    areaAffinity,
    band,
    topAnchors,
  };
}

function estimateCustomersFromFactors(
  profile: LocalityProfile,
  category: CategoryConfig,
  factors: NonCostFactors,
): number {
  const radiusMultiplier = Math.sqrt(profile.radiusM / 1000);
  const demandMul = 0.62 + 0.76 * (factors.demand / 100);
  const accessMul = 0.78 + 0.44 * (factors.access / 100);
  const competitionMul = 0.62 + 0.52 * (factors.competition / 100);
  const fitMul = 0.82 + 0.34 * (factors.fit / 100);

  const raw =
    category.baseCustomersPerDay *
    demandMul *
    accessMul *
    competitionMul *
    fitMul *
    radiusMultiplier;

  return Math.max(0.5, round(raw, 1));
}

export function getDefaultAssumptions(
  profile: LocalityProfile,
  categoryId: CategoryId,
): Assumptions {
  const category = CATEGORY_MAP[categoryId];
  const factors = computeNonCostFactors(profile, category);
  return {
    rent: Math.round((category.baseRent * profile.rentIndex) / 500) * 500,
    ticket: category.ticket,
    customersPerDay: estimateCustomersFromFactors(profile, category, factors),
    investment: category.investment,
  };
}

export function sanitizeAssumptions(
  category: CategoryConfig,
  input: Partial<Assumptions> | undefined,
  fallback: Assumptions,
): Assumptions {
  const numberOr = (value: unknown, fallbackValue: number) =>
    typeof value === "number" && Number.isFinite(value) ? value : fallbackValue;

  return {
    rent: clamp(numberOr(input?.rent, fallback.rent), 0, 100_000_000),
    ticket: clamp(numberOr(input?.ticket, fallback.ticket), 1, 10_000_000),
    customersPerDay: clamp(
      numberOr(input?.customersPerDay, fallback.customersPerDay),
      0,
      1_000_000,
    ),
    investment: clamp(
      numberOr(input?.investment, fallback.investment),
      0,
      10_000_000_000,
    ),
  };
}

interface EconomicsResult {
  monthly: MonthlyEconomics;
  nonRentFixed: number;
  breakEvenCustomers: number;
  rentCeiling: number;
}

function computeEconomics(
  category: CategoryConfig,
  assumptions: Assumptions,
): EconomicsResult {
  const customers = Math.max(0, assumptions.customersPerDay);
  const days = category.daysPerMonth;
  const revenue = customers * assumptions.ticket * days;
  const grossProfit = revenue * category.grossMarginPct;
  const variableCosts = revenue - grossProfit;

  const staff = category.staffCount * category.salaryPerStaff;
  const utilities = category.utilities;
  const marketing = category.marketing;
  const other = category.otherCosts;
  const nonRentFixed = staff + utilities + marketing + other;
  const fixedCosts = assumptions.rent + nonRentFixed;
  const totalCosts = variableCosts + fixedCosts;
  const profit = revenue - totalCosts;
  const marginPct = revenue > 0 ? profit / revenue : 0;
  const contributionPerCustomer = assumptions.ticket * category.grossMarginPct;
  const breakEvenCustomers =
    contributionPerCustomer > 0
      ? fixedCosts / (contributionPerCustomer * days)
      : 0;
  const rentCeiling = Math.max(0, grossProfit - nonRentFixed);

  return {
    monthly: {
      revenue: Math.round(revenue),
      variableCosts: Math.round(variableCosts),
      grossProfit: Math.round(grossProfit),
      rent: Math.round(assumptions.rent),
      staff: Math.round(staff),
      utilities: Math.round(utilities),
      marketing: Math.round(marketing),
      other: Math.round(other),
      fixedCosts: Math.round(fixedCosts),
      totalCosts: Math.round(totalCosts),
      profit: Math.round(profit),
      marginPct,
    },
    nonRentFixed,
    breakEvenCustomers: round(breakEvenCustomers, 1),
    rentCeiling: Math.round(rentCeiling),
  };
}

function computeCostFit(
  category: CategoryConfig,
  monthly: MonthlyEconomics,
  investment: number,
): number {
  const marginScore =
    clamp(monthly.marginPct / (2 * category.targetMarginPct), 0, 1) * 100;

  let paybackScore = 0;
  if (monthly.profit > 0 && investment > 0) {
    const paybackMonths = investment / monthly.profit;
    paybackScore = clamp(1 - (paybackMonths - 12) / 36, 0, 1) * 100;
  }

  return clamp(0.75 * marginScore + 0.25 * paybackScore, 0, 100);
}

function getVerdict(
  score: number,
  monthlyProfit: number,
): { verdict: VerdictLevel; label: string } {
  if (monthlyProfit > 0 && score >= 70) {
    return { verdict: "strong", label: "Strong fit" };
  }
  if (monthlyProfit > 0 && score >= 55) {
    return { verdict: "moderate", label: "Worth exploring" };
  }
  return { verdict: "weak", label: "High risk" };
}

function getConfidence(profile: LocalityProfile): {
  confidence: Confidence;
  label: string;
} {
  if (profile.source === "geoapify") {
    return profile.placesScanned >= 40
      ? { confidence: "medium", label: "Medium confidence" }
      : { confidence: "low", label: "Low confidence" };
  }
  return profile.curated
    ? { confidence: "medium", label: "Medium confidence" }
    : { confidence: "low", label: "Low confidence" };
}

function isGenericPlace(shortName: string): boolean {
  return /pinned location|your location|near /i.test(shortName);
}

function anchorSentence(factors: NonCostFactors, radiusM: number): string {
  const label = radiusLabel(radiusM);
  const parts = factors.topAnchors.map((item) => {
    const names = ANCHOR_SHORT[item.type];
    const text = item.count === 1 ? names.singular : names.plural;
    return `${item.count} ${text}`;
  });
  if (parts.length === 0) return `Few demand anchors were found within ${label}.`;
  if (parts.length === 1) return `${parts[0]} within ${label}.`;
  if (parts.length === 2) return `${parts[0]} and ${parts[1]} within ${label}.`;
  return `${parts[0]}, ${parts[1]} and ${parts[2]} within ${label}.`;
}

function buildReasons(params: {
  profile: LocalityProfile;
  category: CategoryConfig;
  factors: NonCostFactors;
  monthly: MonthlyEconomics;
  assumptions: Assumptions;
  costScore: number;
  breakEvenCustomers: number;
  paybackMonths: number | null;
}): Reason[] {
  const {
    profile,
    category,
    factors,
    monthly,
    assumptions,
    costScore,
    breakEvenCustomers,
    paybackMonths,
  } = params;
  const reasons: Reason[] = [];
  const place = isGenericPlace(profile.shortName) ? "this location" : profile.shortName;
  const areaType = profile.areaType.toLowerCase();
  const capacity = Math.round(factors.band.capacity);
  const ratio = factors.band.count / factors.band.capacity;

  // Demand
  if (factors.demand >= 70) {
    reasons.push({
      tone: "positive",
      title: "Strong demand signals",
      detail: `${anchorSentence(factors, profile.radiusM)} Footfall scores ${Math.round(profile.footfallIndex)}/100 and spending power ${Math.round(profile.purchasingPowerIndex)}/100.`,
    });
  } else if (factors.demand >= 50) {
    reasons.push({
      tone: "neutral",
      title: "Steady demand base",
      detail: `${anchorSentence(factors, profile.radiusM)} There is a base to build on, but you will need to earn visibility.`,
    });
  } else {
    reasons.push({
      tone: "negative",
      title: "Demand looks thin",
      detail: `Only a few relevant demand anchors sit around ${place}. Footfall (${Math.round(profile.footfallIndex)}/100) and spending power (${Math.round(profile.purchasingPowerIndex)}/100) are modest.`,
    });
  }

  // Competition
  if (factors.band.count === 0) {
    reasons.push({
      tone: "positive",
      title: "No direct competitors in the data",
      detail: `No ${category.name} competitors were found within ${factors.band.bandLabel}. That can mean an opening — or that the data is sparse. Validate demand in person.`,
    });
  } else if (factors.competition >= 65) {
    reasons.push({
      tone: "positive",
      title: `Room for another ${category.entity}`,
      detail: `${factors.band.count} direct competitors within ${factors.band.bandLabel} — below the ~${capacity} level where this catchment starts to feel crowded.`,
    });
  } else if (factors.competition >= 40) {
    reasons.push({
      tone: "neutral",
      title: "Competition is manageable",
      detail: `${factors.band.count} direct competitors within ${factors.band.bandLabel}, close to the ~${capacity} level where the market starts to feel crowded.`,
    });
  } else {
    reasons.push({
      tone: "negative",
      title: "Crowded market",
      detail: `${factors.band.count} direct ${category.name} competitors within ${factors.band.bandLabel} — about ${ratio.toFixed(1)}× the ~${capacity} level this catchment can comfortably absorb. You will need a clear edge.`,
    });
  }

  // Cost fit
  if (monthly.profit <= 0) {
    reasons.push({
      tone: "negative",
      title: "Costs outweigh gross profit",
      detail: `At these assumptions, the business loses about ${formatINR(Math.abs(monthly.profit))} a month. Break-even rent is about ${formatINR(Math.max(0, monthly.grossProfit - (monthly.staff + monthly.utilities + monthly.marketing + monthly.other)))}/month, or you need ~${breakEvenCustomers} customers/day.`,
    });
  } else {
    const target = category.targetMarginPct;
    const paybackText =
      paybackMonths !== null ? ` Payback on ${formatINR(assumptions.investment)} is about ${paybackMonths} months.` : "";
    if (monthly.marginPct >= target) {
      reasons.push({
        tone: "positive",
        title: "Unit economics work at these assumptions",
        detail: `Base case: about ${formatINR(monthly.profit)}/month profit on ${formatINR(monthly.revenue)} revenue (${formatPercent(monthly.marginPct, 1)} net margin).${paybackText}`,
      });
    } else if (costScore >= 55) {
      reasons.push({
        tone: "neutral",
        title: "Profitable, but margins are thin",
        detail: `Base case profit is about ${formatINR(monthly.profit)}/month (${formatPercent(monthly.marginPct, 1)} net margin) — below the ${formatPercent(target, 0)} we look for in ${category.name}.${paybackText}`,
      });
    } else {
      reasons.push({
        tone: "negative",
        title: "Thin buffer for surprises",
        detail: `Base case profit is about ${formatINR(monthly.profit)}/month (${formatPercent(monthly.marginPct, 1)} net margin). One slow month or a rent hike could wipe it out.${paybackText}`,
      });
    }
  }

  // Fit
  if (factors.fit >= 70) {
    const tags = profile.character.slice(0, 2).join(" and ").toLowerCase();
    reasons.push({
      tone: "positive",
      title: "Fits the neighbourhood",
      detail: `${place} is a ${areaType}${tags ? ` with ${tags}` : ""} — a strong match for ${category.aEntity}.`,
    });
  } else if (factors.fit >= 50) {
    reasons.push({
      tone: "neutral",
      title: "Reasonable neighbourhood fit",
      detail: `${place} is a ${areaType}; the match with ${category.aEntity} is workable but not obvious. Think carefully about your positioning.`,
    });
  } else {
    reasons.push({
      tone: "negative",
      title: "Weak neighbourhood fit",
      detail: `A ${areaType} does not naturally bring ${category.entity} customers. Expect to spend more on marketing and education.`,
    });
  }

  // Access
  if (factors.access >= 75) {
    reasons.push({
      tone: "positive",
      title: "Easy to reach",
      detail: `Access score ${Math.round(profile.accessScore)}/100 — good roads and transit make it easier to pull customers from beyond the immediate lane.`,
    });
  } else if (factors.access >= 55) {
    reasons.push({
      tone: "neutral",
      title: "Reasonable access",
      detail: `Access score ${Math.round(profile.accessScore)}/100. Nearby customers can reach you, but a destination business may struggle.`,
    });
  } else {
    reasons.push({
      tone: "negative",
      title: "Access may limit walk-ins",
      detail: `Access score ${Math.round(profile.accessScore)}/100. Weak connectivity or long travel times can cap your catchment.`,
    });
  }

  return reasons;
}

function topReasonText(params: {
  profile: LocalityProfile;
  category: CategoryConfig;
  factors: NonCostFactors;
  costScore: number;
  reasons: Reason[];
}): string {
  const { profile, category, factors, costScore, reasons } = params;
  const place = isGenericPlace(profile.shortName)
    ? "this location"
    : profile.shortName;
  const capacity = Math.round(factors.band.capacity);

  if (factors.competition >= 65 && factors.band.count > 0) {
    return `${factors.band.count} competitors within ${factors.band.bandLabel} (vs ~${capacity} healthy) — room for a well-differentiated ${category.entity}.`;
  }
  if (factors.demand >= 70) {
    return `Strong demand signals: ${anchorSentence(factors, profile.radiusM)}`.replace(/\.$/, "");
  }
  if (factors.fit >= 70) {
    return `Good fit with ${place}'s ${profile.areaType.toLowerCase()} character.`;
  }
  if (costScore >= 60) {
    return `Economics work at the estimated rent and customer volume.`;
  }
  if (factors.band.count === 0) {
    return `No direct competitors within ${factors.band.bandLabel} in the data we scanned.`;
  }
  const firstPositive = reasons.find((reason) => reason.tone === "positive");
  return firstPositive?.title ?? reasons[0]?.title ?? "Demand and cost fit need validation.";
}

function buildScenarios(
  category: CategoryConfig,
  assumptions: Assumptions,
): { scenarios: Scenario[]; cashflow: CashflowPoint[] } {
  const defs: { key: Scenario["key"]; label: string; demandFactor: number }[] = [
    { key: "conservative", label: "Conservative", demandFactor: 0.7 },
    { key: "base", label: "Base case", demandFactor: 1 },
    { key: "optimistic", label: "Optimistic", demandFactor: 1.3 },
  ];

  const scenarios: Scenario[] = defs.map((def) => {
    const scenarioAssumptions: Assumptions = {
      ...assumptions,
      customersPerDay: round(assumptions.customersPerDay * def.demandFactor, 1),
    };
    const econ = computeEconomics(category, scenarioAssumptions);
    const profit = econ.monthly.profit;
    return {
      key: def.key,
      label: def.label,
      demandFactor: def.demandFactor,
      customersPerDay: round(scenarioAssumptions.customersPerDay, 1),
      monthlyRevenue: econ.monthly.revenue,
      monthlyProfit: profit,
      annualProfit: Math.round(profit * 12),
      paybackMonths:
        profit > 0 && assumptions.investment > 0
          ? round(assumptions.investment / profit, 1)
          : null,
    };
  });

  const byKey = Object.fromEntries(scenarios.map((s) => [s.key, s])) as Record<
    Scenario["key"],
    Scenario
  >;
  const cashflow: CashflowPoint[] = [];
  for (let month = 0; month <= 12; month += 1) {
    cashflow.push({
      month,
      label: month === 0 ? "Now" : `M${month}`,
      conservative: Math.round(
        -assumptions.investment + byKey.conservative.monthlyProfit * month,
      ),
      base: Math.round(-assumptions.investment + byKey.base.monthlyProfit * month),
      optimistic: Math.round(
        -assumptions.investment + byKey.optimistic.monthlyProfit * month,
      ),
    });
  }

  return { scenarios, cashflow };
}

export function dataNoteFor(profile: LocalityProfile): string {
  if (profile.source === "geoapify") {
    return "Competitor counts come from live Geoapify (OpenStreetMap) data around this pin. Population, rent and spending indices are estimates. Treat the result as a planning estimate.";
  }
  if (profile.curated) {
    return "Demo mode: this profile uses a curated Bengaluru sample dataset. It helps you explore the product without API keys; validate rent, footfall and competition on the ground before investing.";
  }
  return "Demo mode: this pin is outside the curated sample, so estimates come from a generic locality model. Treat scores as a starting hypothesis only.";
}

function buildSetup(category: CategoryConfig, investment: number): SetupItem[] {
  return category.setup.map((item) => ({
    label: item.label,
    pct: item.pct,
    amount: Math.round((investment * item.pct) / 100),
  }));
}

function buildValidationSteps(params: {
  category: CategoryConfig;
  assumptions: Assumptions;
  rentCeiling: number;
  breakEvenCustomers: number;
  customers: number;
}): string[] {
  const { category, assumptions, rentCeiling, breakEvenCustomers, customers } = params;
  const dynamic: string[] = [];
  if (assumptions.rent > rentCeiling) {
    dynamic.push(
      `Rent of ${formatINR(assumptions.rent)}/month is above the ~${formatINR(rentCeiling)} break-even ceiling. Negotiate below it or walk away.`,
    );
  } else {
    dynamic.push(
      `Rent of ${formatINR(assumptions.rent)}/month sits inside the ~${formatINR(rentCeiling)} break-even ceiling. Still negotiate a short lock-in.`,
    );
  }
  dynamic.push(
    `You need about ${breakEvenCustomers} customers/day just to break even; the base case assumes ${customers}/day. Test this with a 30-minute footfall count at peak and off-peak hours.`,
  );
  return [...dynamic, ...category.validation];
}

export function assessBusiness(
  profile: LocalityProfile,
  categoryId: CategoryId,
  assumptionsInput?: Partial<Assumptions>,
): Assessment {
  const category = CATEGORY_MAP[categoryId];
  const factorsBase = computeNonCostFactors(profile, category);
  const estimatedCustomers = estimateCustomersFromFactors(profile, category, factorsBase);
  const defaults: Assumptions = {
    rent: Math.round((category.baseRent * profile.rentIndex) / 500) * 500,
    ticket: category.ticket,
    customersPerDay: estimatedCustomers,
    investment: category.investment,
  };
  const assumptions = sanitizeAssumptions(category, assumptionsInput, defaults);
  const econ = computeEconomics(category, assumptions);
  const costFit = computeCostFit(category, econ.monthly, assumptions.investment);

  const scores: Record<FactorKey, number> = {
    demand: factorsBase.demand,
    competition: factorsBase.competition,
    access: factorsBase.access,
    cost: costFit,
    fit: factorsBase.fit,
  };

  const explanations: Record<FactorKey, string> = {
    demand: anchorSentence(factorsBase, profile.radiusM),
    competition: `${factorsBase.band.count} direct competitors within ${factorsBase.band.bandLabel} (healthy level ≈ ${Math.round(factorsBase.band.capacity)}).`,
    access: `Access score ${Math.round(profile.accessScore)}/100.`,
    cost:
      econ.monthly.profit > 0
        ? `Base case profit ${formatINR(econ.monthly.profit)}/month (${formatPercent(econ.monthly.marginPct, 1)} net margin).`
        : `Base case loss ${formatINR(Math.abs(econ.monthly.profit))}/month at these assumptions.`,
    fit: `${ARCHETYPE_LABELS[profile.archetype]} area; anchor relevance ${Math.round(factorsBase.anchorScore)}/100.`,
  };

  const factors: FactorScore[] = FACTOR_ORDER.map((key) => ({
    key,
    label: FACTOR_LABELS[key],
    score: Math.round(scores[key]),
    weight: category.weights[key],
    explanation: explanations[key],
  }));

  const weightedScore = FACTOR_ORDER.reduce(
    (sum, key) => sum + scores[key] * category.weights[key],
    0,
  );
  const score = Math.round(clamp(weightedScore / 100, 0, 100));
  const { verdict, label: verdictLabel } = getVerdict(score, econ.monthly.profit);
  const { confidence, label: confidenceLabel } = getConfidence(profile);

  const paybackMonths =
    econ.monthly.profit > 0 && assumptions.investment > 0
      ? round(assumptions.investment / econ.monthly.profit, 1)
      : null;

  const reasons = buildReasons({
    profile,
    category,
    factors: factorsBase,
    monthly: econ.monthly,
    assumptions,
    costScore: costFit,
    breakEvenCustomers: econ.breakEvenCustomers,
    paybackMonths,
  });

  const { scenarios, cashflow } = buildScenarios(category, assumptions);
  const placePhrase = isGenericPlace(profile.shortName)
    ? "at this location"
    : `in ${profile.shortName}`;
  const placeFor = isGenericPlace(profile.shortName)
    ? "this location"
    : profile.shortName;
  const capitalized = category.aEntity.charAt(0).toUpperCase() + category.aEntity.slice(1);
  const headline =
    verdict === "strong"
      ? `${capitalized} looks like a strong fit for ${placeFor}.`
      : verdict === "moderate"
        ? `${capitalized} could work ${placePhrase} — if the rent and execution are right.`
        : `${capitalized} looks like a tough bet ${placePhrase} on these numbers.`;

  return {
    categoryId,
    score,
    verdict,
    verdictLabel,
    confidence,
    confidenceLabel,
    headline,
    topReason: topReasonText({
      profile,
      category,
      factors: factorsBase,
      costScore: costFit,
      reasons,
    }),
    factors,
    reasons,
    assumptions,
    customersPerDay: round(assumptions.customersPerDay, 1),
    breakEvenCustomers: econ.breakEvenCustomers,
    marginOfSafetyPct:
      assumptions.customersPerDay > 0
        ? clamp(
            (assumptions.customersPerDay - econ.breakEvenCustomers) /
              assumptions.customersPerDay,
            -1,
            1,
          )
        : 0,
    maxAffordableRent: econ.rentCeiling,
    monthly: econ.monthly,
    setupBreakdown: buildSetup(category, assumptions.investment),
    scenarios,
    cashflow,
    validationSteps: buildValidationSteps({
      category,
      assumptions,
      rentCeiling: econ.rentCeiling,
      breakEvenCustomers: econ.breakEvenCustomers,
      customers: round(assumptions.customersPerDay, 1),
    }),
    dataNote: dataNoteFor(profile),
  };
}

export function analyzeProfile(profile: LocalityProfile): AnalysisResult {
  const assessments = CATEGORY_IDS.map((categoryId) =>
    assessBusiness(profile, categoryId),
  ).sort((a, b) => b.score - a.score || b.monthly.profit - a.monthly.profit);

  return {
    profile,
    assessments,
    source: profile.source,
    generatedAt: new Date().toISOString(),
  };
}

/** Convenience helper for client-side recalculations of other categories. */
export function scoreCategories(profile: LocalityProfile): Record<CategoryId, number> {
  const result = {} as Record<CategoryId, number>;
  for (const category of CATEGORIES) {
    result[category.id] = assessBusiness(profile, category.id).score;
  }
  return result;
}
