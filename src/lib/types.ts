export type CategoryId =
  | "grocery"
  | "cafe"
  | "bakery"
  | "tea-snacks"
  | "pharmacy"
  | "salon"
  | "mobile-repair"
  | "stationery"
  | "gym"
  | "laundry";

export type FactorKey = "demand" | "competition" | "access" | "cost" | "fit";

export type AnchorType =
  | "transit"
  | "education"
  | "office"
  | "healthcare"
  | "market"
  | "leisure"
  | "residential";

export type Archetype =
  | "premium"
  | "office"
  | "student"
  | "residential"
  | "market"
  | "suburban";

export type VerdictLevel = "strong" | "moderate" | "weak";
export type Confidence = "high" | "medium" | "low";
export type Accent = "blue" | "gold" | "green" | "orange" | "red";
export type Bucket = "food" | "retail" | "health" | "services";

export interface CategoryConfig {
  id: CategoryId;
  name: string;
  entity: string;
  aEntity: string;
  tagline: string;
  description: string;
  accent: Accent;
  bucket: Bucket;
  /** Typical all-in setup cost, in INR. */
  investment: number;
  /** Average customer spend / bill, in INR. */
  ticket: number;
  /** Gross margin as a fraction (0–1). */
  grossMarginPct: number;
  /** Estimated customers (or equivalent bills) per day at an average 1 km location. */
  baseCustomersPerDay: number;
  daysPerMonth: number;
  staffCount: number;
  salaryPerStaff: number;
  utilities: number;
  marketing: number;
  otherCosts: number;
  /** Monthly rent benchmark at rentIndex 1.0, in INR. */
  baseRent: number;
  /** Healthy net margin target as a fraction of revenue. */
  targetMarginPct: number;
  /** Number of direct competitors at 1 km where competition starts to bite. */
  competitionCeiling: number;
  weights: Record<FactorKey, number>;
  anchorWeights: Partial<Record<AnchorType, number>>;
  areaAffinity: Record<Archetype, number>;
  /** Geoapify Places category keys used for live competitor counts. */
  competitorCategories: string[];
  /** Optional name filter for competitor results (used where OSM categories are approximate). */
  competitorNamePattern?: string;
  setup: { label: string; pct: number }[];
  validation: string[];
}

export interface CompetitorStats {
  within500: number;
  within1000: number;
  within3000: number;
  /** 1 when live data was fetched, 0 when demo data. */
  live?: boolean;
}

export interface MapPoint {
  id: string;
  lat: number;
  lng: number;
  name: string;
  kind: "anchor" | "competitor";
  /** Anchor category label, or competitor category id. */
  group: string;
  distanceM?: number;
}

export interface LocalityProfile {
  lat: number;
  lng: number;
  radiusM: number;
  name: string;
  shortName: string;
  city: string;
  areaType: string;
  archetype: Archetype;
  character: string[];
  /** Estimated residents within the selected radius. */
  population: number;
  /** Estimated residents per square kilometre. */
  densityPerKm2: number;
  footfallIndex: number;
  purchasingPowerIndex: number;
  accessScore: number;
  rentIndex: number;
  anchorCounts: Record<AnchorType, number>;
  competitors: Record<CategoryId, CompetitorStats>;
  mapPoints: MapPoint[];
  source: "demo" | "geoapify";
  /** True when the profile is backed by a curated seed row. */
  curated: boolean;
  placesScanned: number;
  generatedAt: string;
}

export type ReasonTone = "positive" | "negative" | "neutral";

export interface Reason {
  tone: ReasonTone;
  title: string;
  detail: string;
}

export interface FactorScore {
  key: FactorKey;
  label: string;
  score: number;
  weight: number;
  explanation: string;
}

export interface Assumptions {
  rent: number;
  ticket: number;
  customersPerDay: number;
  investment: number;
}

export interface Scenario {
  key: "conservative" | "base" | "optimistic";
  label: string;
  demandFactor: number;
  customersPerDay: number;
  monthlyRevenue: number;
  monthlyProfit: number;
  annualProfit: number;
  paybackMonths: number | null;
}

export interface CashflowPoint {
  month: number;
  label: string;
  conservative: number;
  base: number;
  optimistic: number;
}

export interface SetupItem {
  label: string;
  pct: number;
  amount: number;
}

export interface MonthlyEconomics {
  revenue: number;
  variableCosts: number;
  grossProfit: number;
  rent: number;
  staff: number;
  utilities: number;
  marketing: number;
  other: number;
  fixedCosts: number;
  totalCosts: number;
  profit: number;
  marginPct: number;
}

export interface Assessment {
  categoryId: CategoryId;
  score: number;
  verdict: VerdictLevel;
  verdictLabel: string;
  confidence: Confidence;
  confidenceLabel: string;
  headline: string;
  topReason: string;
  factors: FactorScore[];
  reasons: Reason[];
  assumptions: Assumptions;
  customersPerDay: number;
  breakEvenCustomers: number;
  marginOfSafetyPct: number;
  maxAffordableRent: number;
  monthly: MonthlyEconomics;
  setupBreakdown: SetupItem[];
  scenarios: Scenario[];
  cashflow: CashflowPoint[];
  validationSteps: string[];
  dataNote: string;
}

export interface AnalysisResult {
  profile: LocalityProfile;
  assessments: Assessment[];
  source: LocalityProfile["source"];
  generatedAt: string;
}

export interface LocationSuggestion {
  id: string;
  name: string;
  city: string;
  label: string;
  lat: number;
  lng: number;
}
