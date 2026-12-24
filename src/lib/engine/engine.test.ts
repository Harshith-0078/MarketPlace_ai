import { describe, expect, it } from "vitest";
import { CATEGORIES, CATEGORY_MAP } from "../data/categories";
import { LOCALITY_SEEDS } from "../data/seeds";
import { buildDemoProfile } from "./demo";
import {
  ALLOWED_RADII,
  analyzeProfile,
  assessBusiness,
  getDefaultAssumptions,
  normalizeRadiusM,
} from "./engine";

const indiranagar = LOCALITY_SEEDS.find((seed) => seed.id === "indiranagar")!;
const hsr = LOCALITY_SEEDS.find((seed) => seed.id === "hsr-layout")!;

function profileFor(seed: typeof indiranagar, radiusM = 1000) {
  return buildDemoProfile({
    lat: seed.lat,
    lng: seed.lng,
    radiusM,
    name: seed.shortName,
    city: seed.city,
  });
}

describe("demo profiles", () => {
  it("is deterministic for the same pin", () => {
    const a = profileFor(hsr);
    const b = profileFor(hsr);
    expect({ ...a, generatedAt: "" }).toEqual({ ...b, generatedAt: "" });
  });

  it("uses curated data near a known locality", () => {
    const profile = profileFor(indiranagar);
    expect(profile.source).toBe("demo");
    expect(profile.curated).toBe(true);
    expect(profile.archetype).toBe("premium");
    expect(profile.population).toBe(indiranagar.population);
    expect(profile.competitors.cafe.within1000).toBe(
      indiranagar.competitors.cafe,
    );
  });

  it("scales population and anchors with radius", () => {
    const small = profileFor(hsr, 500);
    const large = profileFor(hsr, 3000);
    expect(small.densityPerKm2).toBe(large.densityPerKm2);
    expect(large.population).toBeGreaterThan(small.population * 20);
    expect(large.anchorCounts.residential).toBeGreaterThan(
      small.anchorCounts.residential,
    );
    expect(large.mapPoints.length).toBeGreaterThan(0);
  });

  it("generates a low-confidence generic profile far from the sample", () => {
    const profile = buildDemoProfile({
      lat: 28.6139,
      lng: 77.209,
      radiusM: 1000,
    });
    expect(profile.curated).toBe(false);
    const assessment = assessBusiness(profile, "cafe");
    expect(assessment.confidence).toBe("low");
    expect(assessment.score).toBeGreaterThanOrEqual(0);
    expect(assessment.score).toBeLessThanOrEqual(100);
  });
});

describe("assessment scoring", () => {
  it("computes a weighted score consistent with factor weights", () => {
    const profile = profileFor(indiranagar);
    for (const category of CATEGORIES) {
      const assessment = assessBusiness(profile, category.id);
      const weightSum = Object.values(category.weights).reduce(
        (sum, weight) => sum + weight,
        0,
      );
      expect(weightSum).toBe(100);
      const weighted = assessment.factors.reduce(
        (sum, factor) => sum + factor.score * factor.weight,
        0,
      );
      // Factor scores are rounded before the weighted sum, so allow ±1.
      expect(Math.abs(assessment.score - weighted / 100)).toBeLessThanOrEqual(
        1.01,
      );
      expect(assessment.factors).toHaveLength(5);
      expect(assessment.factors.map((f) => f.key)).toEqual([
        "demand",
        "competition",
        "access",
        "cost",
        "fit",
      ]);
      for (const factor of assessment.factors) {
        expect(factor.score).toBeGreaterThanOrEqual(0);
        expect(factor.score).toBeLessThanOrEqual(100);
        expect(factor.explanation.length).toBeGreaterThan(10);
      }
    }
  });

  it("applies the verdict thresholds and requires positive profit", () => {
    const profile = profileFor(indiranagar);
    for (const category of CATEGORIES) {
      const assessment = assessBusiness(profile, category.id);
      if (assessment.monthly.profit <= 0) {
        expect(assessment.verdict).toBe("weak");
      } else if (assessment.score >= 70) {
        expect(assessment.verdict).toBe("strong");
      } else if (assessment.score >= 55) {
        expect(assessment.verdict).toBe("moderate");
      } else {
        expect(assessment.verdict).toBe("weak");
      }
    }
  });

  it("always flags a loss-making base case as high risk", () => {
    const profile = profileFor(indiranagar);
    const assessment = assessBusiness(profile, "cafe", {
      rent: 5_000_000,
    });
    expect(assessment.monthly.profit).toBeLessThan(0);
    expect(assessment.verdict).toBe("weak");
    expect(assessment.verdictLabel).toBe("High risk");
    expect(assessment.maxAffordableRent).toBeGreaterThanOrEqual(0);
    expect(assessment.validationSteps[0]).toContain("above");
  });

  it("follows the documented unit-economics formulas", () => {
    const profile = profileFor(indiranagar);
    const category = CATEGORY_MAP.cafe;
    const assessment = assessBusiness(profile, "cafe");
    const { rent, ticket, customersPerDay, investment } =
      assessment.assumptions;

    const revenue = customersPerDay * ticket * category.daysPerMonth;
    const grossProfit = revenue * category.grossMarginPct;
    const nonRentFixed =
      category.staffCount * category.salaryPerStaff +
      category.utilities +
      category.marketing +
      category.otherCosts;
    const profit = grossProfit - rent - nonRentFixed;

    expect(assessment.monthly.revenue).toBe(Math.round(revenue));
    expect(assessment.monthly.profit).toBe(Math.round(profit));
    expect(assessment.monthly.fixedCosts).toBe(Math.round(rent + nonRentFixed));
    expect(assessment.maxAffordableRent).toBe(
      Math.round(grossProfit - nonRentFixed),
    );

    const breakEven =
      (rent + nonRentFixed) / (ticket * category.grossMarginPct * category.daysPerMonth);
    expect(assessment.breakEvenCustomers).toBeCloseTo(breakEven, 1);

    const base = assessment.scenarios.find((s) => s.key === "base")!;
    const conservative = assessment.scenarios.find(
      (s) => s.key === "conservative",
    )!;
    const optimistic = assessment.scenarios.find(
      (s) => s.key === "optimistic",
    )!;
    expect(conservative.customersPerDay).toBeCloseTo(customersPerDay * 0.7, 1);
    expect(optimistic.customersPerDay).toBeCloseTo(customersPerDay * 1.3, 1);
    expect(optimistic.monthlyProfit).toBeGreaterThan(base.monthlyProfit);
    expect(base.monthlyProfit).toBeGreaterThan(conservative.monthlyProfit);
    expect(base.annualProfit).toBe(Math.round(base.monthlyProfit * 12));
    if (base.monthlyProfit > 0) {
      expect(base.paybackMonths).toBeCloseTo(
        investment / base.monthlyProfit,
        1,
      );
    } else {
      expect(base.paybackMonths).toBeNull();
    }

    // Cashflow starts at -investment and grows by monthly profit each month.
    expect(assessment.cashflow).toHaveLength(13);
    expect(assessment.cashflow[0].base).toBe(-Math.round(investment));
    expect(assessment.cashflow[12].base).toBe(
      Math.round(-investment + base.monthlyProfit * 12),
    );
  });

  it("never lets zero customers produce a positive profit", () => {
    const profile = profileFor(hsr);
    const assessment = assessBusiness(profile, "grocery", {
      customersPerDay: 0,
    });
    expect(assessment.monthly.revenue).toBe(0);
    expect(assessment.monthly.profit).toBeLessThan(0);
    expect(assessment.verdict).toBe("weak");
    expect(assessment.marginOfSafetyPct).toBe(0);
    expect(assessment.breakEvenCustomers).toBeGreaterThan(0);
    expect(assessment.scenarios.every((s) => s.monthlyProfit < 0)).toBe(true);
    expect(assessment.scenarios.every((s) => s.paybackMonths === null)).toBe(
      true,
    );
  });

  it("is monotonic in rent: higher rent never improves profit or cost fit", () => {
    const profile = profileFor(hsr);
    const low = assessBusiness(profile, "bakery", { rent: 30_000 });
    const mid = assessBusiness(profile, "bakery", { rent: 50_000 });
    const high = assessBusiness(profile, "bakery", { rent: 70_000 });

    expect(Math.abs(mid.monthly.profit - (low.monthly.profit - 20_000))).toBeLessThanOrEqual(2);
    expect(Math.abs(high.monthly.profit - (mid.monthly.profit - 20_000))).toBeLessThanOrEqual(2);
    const cost = (a: typeof low) =>
      a.factors.find((f) => f.key === "cost")!.score;
    expect(cost(high)).toBeLessThanOrEqual(cost(mid));
    expect(cost(mid)).toBeLessThanOrEqual(cost(low));
    expect(high.score).toBeLessThanOrEqual(low.score);
    expect(high.maxAffordableRent).toBe(low.maxAffordableRent);
  });

  it("clamps malformed assumptions and keeps inputs finite", () => {
    const profile = profileFor(hsr);
    const assessment = assessBusiness(profile, "gym", {
      rent: -50_000,
      ticket: 0,
      customersPerDay: Number.NaN,
      investment: -1,
    });
    expect(assessment.assumptions.rent).toBe(0);
    expect(assessment.assumptions.ticket).toBe(1);
    expect(assessment.assumptions.investment).toBe(0);
    expect(Number.isFinite(assessment.monthly.profit)).toBe(true);
    expect(Number.isFinite(assessment.score)).toBe(true);
    expect(assessment.score).toBeGreaterThanOrEqual(0);
    expect(assessment.score).toBeLessThanOrEqual(100);
  });

  it("default assumptions equal the sanitised defaults used by an assessment", () => {
    const profile = profileFor(hsr);
    for (const category of CATEGORIES) {
      expect(getDefaultAssumptions(profile, category.id)).toEqual(
        assessBusiness(profile, category.id).assumptions,
      );
    }
  });

  it("uses the 500 m and 3 km competition bands for scoring", () => {
    const profile = profileFor(hsr);
    const assessment = assessBusiness(profile, "cafe", {
      rent: 30_000,
      ticket: 280,
      customersPerDay: 40,
    });
    const competition = assessment.factors.find(
      (f) => f.key === "competition",
    )!;
    const expectedCount = profile.competitors.cafe.within1000;
    expect(competition.explanation).toContain(`${expectedCount} direct`);
    expect(competition.explanation).toContain("1 km");

    // The competition score is 100 − 55 × (count ÷ healthy capacity) for the active band.
    const expectedCompetition = Math.round(
      Math.max(8, Math.min(100, 100 - 55 * (expectedCount / 26))),
    );
    expect(competition.score).toBe(expectedCompetition);
  });

  it("handles every allowed radius and snaps arbitrary radii to the nearest option", () => {
    expect(ALLOWED_RADII).toEqual([500, 1000, 3000]);
    expect(normalizeRadiusM(480)).toBe(500);
    expect(normalizeRadiusM(900)).toBe(1000);
    expect(normalizeRadiusM(2800)).toBe(3000);
    expect(normalizeRadiusM(1200)).toBe(1000);

    for (const radius of ALLOWED_RADII) {
      const profile = profileFor(hsr, radius);
      const assessment = assessBusiness(profile, "grocery");
      expect(assessment.score).toBeGreaterThanOrEqual(0);
      expect(assessment.score).toBeLessThanOrEqual(100);
      expect(assessment.factors.find((f) => f.key === "competition")!.explanation).toContain(
        radius === 500 ? "500 m" : radius === 1000 ? "1 km" : "3 km",
      );
    }
  });
});

describe("locality analysis", () => {
  it("ranks all ten categories by score, then profit", () => {
    const profile = profileFor(hsr);
    const analysis = analyzeProfile(profile);
    expect(analysis.assessments).toHaveLength(10);
    expect(analysis.source).toBe("demo");
    const ids = new Set(analysis.assessments.map((a) => a.categoryId));
    expect(ids.size).toBe(10);
    for (let i = 1; i < analysis.assessments.length; i += 1) {
      const previous = analysis.assessments[i - 1];
      const current = analysis.assessments[i];
      expect(previous.score).toBeGreaterThanOrEqual(current.score);
      if (previous.score === current.score) {
        expect(previous.monthly.profit).toBeGreaterThanOrEqual(
          current.monthly.profit,
        );
      }
    }
  });

  it("produces human-readable outputs for every seed and category", () => {
    for (const seed of LOCALITY_SEEDS) {
      const profile = profileFor(seed);
      expect(profile.curated).toBe(true);
      const analysis = analyzeProfile(profile);
      for (const item of analysis.assessments) {
        expect(item.headline.length).toBeGreaterThan(20);
        expect(item.topReason.length).toBeGreaterThan(10);
        expect(item.reasons.length).toBeGreaterThanOrEqual(5);
        expect(item.validationSteps.length).toBeGreaterThanOrEqual(5);
        expect(item.setupBreakdown.reduce((sum, s) => sum + s.pct, 0)).toBe(100);
        expect(item.dataNote).toContain("Demo mode");
        expect(item.confidenceLabel).toBe("Medium confidence");
        expect(item.headline).not.toContain("undefined");
        expect(item.topReason).not.toContain("undefined");
      }
    }
  });
});
