"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Check,
  CheckCheck,
  CircleCheck,
  CircleX,
  Info,
  Landmark,
  Layers,
  MapPinned,
  PiggyBank,
  RefreshCw,
  Route,
  ShieldCheck,
  Sparkles,
  Target,
  TrendingUp,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { CATEGORY_MAP } from "@/lib/data/categories";
import {
  assessBusiness,
  getDefaultAssumptions,
  radiusLabel,
} from "@/lib/engine/engine";
import {
  cx,
  formatINR,
  formatNumber,
  formatPercent,
  scoreColor,
  verdictColor,
} from "@/lib/format";
import { businessHref, exploreHref } from "@/lib/links";
import type {
  Assumptions,
  CashflowPoint,
  CategoryConfig,
  CategoryId,
  FactorKey,
  LocalityProfile,
  ReasonTone,
  VerdictLevel,
} from "@/lib/types";
import { CategoryIcon } from "./Icons";
import { MapView } from "./MapView";
import { ScoreRing } from "./ScoreRing";
import { CASHFLOW_SERIES, CashflowChart } from "./charts/CashflowChart";
import {
  InvestmentDonut,
  SETUP_COLORS,
} from "./charts/InvestmentDonut";

export interface RankedOption {
  categoryId: CategoryId;
  score: number;
  verdict: VerdictLevel;
  verdictLabel: string;
  monthlyProfit: number;
}

interface BusinessViewProps {
  profile: LocalityProfile;
  category: CategoryConfig;
  ranked: RankedOption[];
}

interface FieldStrings {
  rent: string;
  ticket: string;
  customersPerDay: string;
  investment: string;
}

type FieldKey = keyof FieldStrings;

const FIELD_CONFIG: {
  key: FieldKey;
  label: string;
  prefix?: string;
  allowDecimal: boolean;
  hint: (defaults: Assumptions) => string;
}[] = [
  {
    key: "rent",
    label: "Monthly rent",
    prefix: "₹",
    allowDecimal: false,
    hint: (defaults) => `Estimate ${formatINR(defaults.rent)}/mo`,
  },
  {
    key: "ticket",
    label: "Average bill",
    prefix: "₹",
    allowDecimal: true,
    hint: (defaults) => `Category avg ${formatINR(defaults.ticket)}`,
  },
  {
    key: "customersPerDay",
    label: "Customers / day",
    allowDecimal: true,
    hint: (defaults) => `Estimate ${formatNumber(defaults.customersPerDay, 1)}/day`,
  },
  {
    key: "investment",
    label: "Setup cost",
    prefix: "₹",
    allowDecimal: false,
    hint: (defaults) => `Estimate ${formatINR(defaults.investment)}`,
  },
];

const FACTOR_ICONS: Record<FactorKey, LucideIcon> = {
  demand: TrendingUp,
  competition: Target,
  access: Route,
  cost: Wallet,
  fit: Layers,
};

const REASON_ICONS: Record<ReasonTone, LucideIcon> = {
  positive: CircleCheck,
  neutral: Info,
  negative: CircleX,
};

function isGenericName(name: string): boolean {
  return /pinned location|your location/i.test(name);
}

function toFields(assumptions: Assumptions): FieldStrings {
  return {
    rent: String(Math.round(assumptions.rent)),
    ticket: String(Math.round(assumptions.ticket * 100) / 100),
    customersPerDay: String(Math.round(assumptions.customersPerDay * 10) / 10),
    investment: String(Math.round(assumptions.investment)),
  };
}

function parseField(value: string): number {
  if (value.trim() === "") return 0;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
}

function cleanField(raw: string, allowDecimal: boolean): string {
  let cleaned = raw.replace(allowDecimal ? /[^0-9.]/g : /[^0-9]/g, "");
  if (allowDecimal) {
    const [first, ...rest] = cleaned.split(".");
    cleaned =
      rest.length > 0 ? `${first}.${rest.join("").slice(0, 2)}` : first;
  }
  return cleaned.replace(/^0+(?=\d)/, "").slice(0, 11);
}

function recoveryMonth(
  points: CashflowPoint[],
  key: "base" | "conservative" | "optimistic",
): number | null {
  for (const point of points) {
    if (point.month > 0 && point[key] >= 0) return point.month;
  }
  return null;
}

export function BusinessView({ profile, category, ranked }: BusinessViewProps) {
  const defaults = useMemo(
    () => getDefaultAssumptions(profile, category.id),
    [profile, category.id],
  );

  const [fields, setFields] = useState<FieldStrings>(() => toFields(defaults));
  const [updateTick, setUpdateTick] = useState(0);
  const [justUpdated, setJustUpdated] = useState(false);
  const [doneSteps, setDoneSteps] = useState<Set<number>>(() => new Set());

  const assumptions = useMemo<Assumptions>(
    () => ({
      rent: parseField(fields.rent),
      ticket: parseField(fields.ticket),
      customersPerDay: parseField(fields.customersPerDay),
      investment: parseField(fields.investment),
    }),
    [fields],
  );

  const assessment = useMemo(
    () => assessBusiness(profile, category.id, assumptions),
    [profile, category.id, assumptions],
  );

  useEffect(() => {
    if (updateTick === 0) return;
    const show = window.setTimeout(() => setJustUpdated(true), 0);
    const hide = window.setTimeout(() => setJustUpdated(false), 1400);
    return () => {
      window.clearTimeout(show);
      window.clearTimeout(hide);
    };
  }, [updateTick]);

  const generic = isGenericName(profile.shortName);
  const place = generic ? "this location" : profile.shortName;

  const link = useMemo(
    () => ({
      lat: profile.lat,
      lng: profile.lng,
      radiusM: profile.radiusM,
      name: isGenericName(profile.name) ? undefined : profile.name,
      city:
        profile.city && !/^(your location|india)$/i.test(profile.city)
          ? profile.city
          : undefined,
    }),
    [profile],
  );
  const localityHref = exploreHref(link);

  const mapPoints = useMemo(
    () =>
      profile.mapPoints.filter(
        (point) =>
          point.kind === "anchor" || point.group === category.id,
      ),
    [profile.mapPoints, category.id],
  );

  const competitorStats = profile.competitors[category.id];
  const activeBandLabel =
    profile.radiusM <= 500 ? "500 m" : profile.radiusM <= 1500 ? "1 km" : "3 km";

  const colors = verdictColor(assessment.verdict);
  const monthly = assessment.monthly;
  const baseScenario = assessment.scenarios.find((s) => s.key === "base");
  const paybackMonths = baseScenario?.paybackMonths ?? null;
  const baseRecovery = recoveryMonth(assessment.cashflow, "base");
  const conservativeRecovery = recoveryMonth(
    assessment.cashflow,
    "conservative",
  );
  const bufferPct = Math.round(assessment.marginOfSafetyPct * 100);
  const rentHeadroom = assessment.maxAffordableRent - assessment.assumptions.rent;

  const isDefault =
    Math.abs(assessment.assumptions.rent - defaults.rent) < 0.5 &&
    Math.abs(assessment.assumptions.ticket - defaults.ticket) < 0.005 &&
    Math.abs(assessment.assumptions.customersPerDay - defaults.customersPerDay) <
      0.05 &&
    Math.abs(assessment.assumptions.investment - defaults.investment) < 0.5;

  const scoreNote =
    assessment.verdict === "strong"
      ? "Clears the 70+ bar with positive base-case profit at your inputs."
      : assessment.verdict === "moderate"
        ? monthly.profit > 0
          ? "Profitable in the base case — better rent or demand would push this higher."
          : "The base case needs fixing before this becomes worth exploring."
        : monthly.profit <= 0
          ? "The base case loses money at these inputs. Lower rent or raise demand to test a path to profit."
          : "Scored below 55 — demand, competition or fit needs a closer look.";

  const verdictSubline =
    assessment.verdict === "strong"
      ? "Base case is profitable"
      : assessment.verdict === "moderate"
        ? "Base case is profitable · worth a closer look"
        : "Treat as high risk on these numbers";

  function handleFieldChange(
    key: FieldKey,
    raw: string,
    allowDecimal: boolean,
  ) {
    const cleaned = cleanField(raw, allowDecimal);
    setFields((previous) => ({ ...previous, [key]: cleaned }));
    setUpdateTick((tick) => tick + 1);
    setDoneSteps(new Set());
  }

  function handleFieldBlur(key: FieldKey) {
    const normalized = toFields(assessment.assumptions)[key];
    setFields((previous) =>
      previous[key] === normalized ? previous : { ...previous, [key]: normalized },
    );
  }

  function resetAssumptions() {
    setFields(toFields(defaults));
    setUpdateTick((tick) => tick + 1);
    setDoneSteps(new Set());
  }

  function toggleStep(index: number) {
    setDoneSteps((previous) => {
      const next = new Set(previous);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  }

  const otherOptions = ranked.slice(0, 5);

  return (
    <div className="page-shell">
      <div className="container-page">
        <nav className="crumbs" aria-label="Breadcrumb">
          <Link href={localityHref}>
            <ArrowLeft size={14} aria-hidden="true" />
            Back to {place}
          </Link>
          <span aria-hidden="true">/</span>
          <span>Explore</span>
          <span aria-hidden="true">/</span>
          <span style={{ color: "var(--ink-2)" }}>{category.name}</span>
        </nav>

        {/* ------------------------------ Hero ------------------------------ */}
        <section className="assess-hero rise">
          <div className="assess-hero-grid">
            <div>
              <div className="assess-cat-row">
                <CategoryIcon
                  id={category.id}
                  accent={category.accent}
                  size="lg"
                />
                <div>
                  <div className="assess-cat-name">{category.name}</div>
                  <div className="assess-cat-place">
                    {place} · {radiusLabel(profile.radiusM)} radius ·{" "}
                    {profile.areaType}
                  </div>
                </div>
              </div>
              <h1 className="assess-title">{assessment.headline}</h1>
              <div className="assess-hero-foot">
                <span
                  className="assess-verdict-pill"
                  style={{ background: colors.solid }}
                >
                  <BadgeCheck size={15} aria-hidden="true" />
                  {assessment.verdictLabel} · {assessment.score}/100
                </span>
                <span className="assess-hero-chip">
                  {profile.source === "geoapify"
                    ? "Live Geoapify data"
                    : "Demo dataset"}
                </span>
                <span className="assess-hero-chip">
                  {assessment.confidenceLabel}
                </span>
                <span className="assess-hero-note">{verdictSubline}</span>
              </div>
            </div>

            <div className="assess-score-box">
              <ScoreRing
                score={assessment.score}
                size={96}
                unit="of 100"
                label={`${category.name} opportunity score`}
              />
              <div className="assess-score-copy">
                <div className="assess-score-label">Opportunity score</div>
                <p className="assess-score-headline">
                  {assessment.verdictLabel} at these assumptions
                </p>
                <p className="assess-score-sub">{scoreNote}</p>
              </div>
            </div>
          </div>
        </section>

        {/* ----------------------------- Metrics ----------------------------- */}
        <div className="metric-grid">
          <div className="metric-card highlight">
            <div className="metric-label">
              <Wallet size={14} aria-hidden="true" />
              Profit / month (base case)
            </div>
            <div
              className="metric-value tabular"
              style={{
                color:
                  monthly.profit > 0 ? "var(--green-700)" : "var(--red-700)",
              }}
            >
              {formatINR(monthly.profit)}
            </div>
            <div
              className={cx("metric-note", monthly.profit > 0 ? "good" : "bad")}
            >
              {formatPercent(monthly.marginPct, 1)} net margin on{" "}
              {formatINR(monthly.revenue)}/mo revenue
            </div>
          </div>

          <div className="metric-card">
            <div className="metric-label">
              <Users size={14} aria-hidden="true" />
              Break-even customers
            </div>
            <div className="metric-value tabular">
              {formatNumber(assessment.breakEvenCustomers, 1)}/day
            </div>
            <div className={cx("metric-note", bufferPct >= 0 ? "good" : "bad")}>
              You assume {formatNumber(assessment.customersPerDay, 1)}/day ·{" "}
              {bufferPct >= 0
                ? `${bufferPct}% above break-even`
                : `${Math.abs(bufferPct)}% short of break-even`}
            </div>
          </div>

          <div className="metric-card">
            <div className="metric-label">
              <PiggyBank size={14} aria-hidden="true" />
              Setup cost &amp; payback
            </div>
            <div className="metric-value tabular">
              {formatINR(assessment.assumptions.investment)}
            </div>
            <div
              className={cx(
                "metric-note",
                paybackMonths === null
                  ? "bad"
                  : paybackMonths <= 36
                    ? "good"
                    : undefined,
              )}
            >
              {paybackMonths !== null
                ? `Payback ≈ ${paybackMonths} months from base-case profit`
                : "No payback while base-case profit is not positive"}
            </div>
          </div>

          <div className="metric-card">
            <div className="metric-label">
              <Landmark size={14} aria-hidden="true" />
              Max affordable rent
            </div>
            <div className="metric-value tabular">
              {formatINR(assessment.maxAffordableRent)}
            </div>
            <div
              className={cx("metric-note", rentHeadroom >= 0 ? "good" : "bad")}
            >
              {rentHeadroom >= 0
                ? `${formatINR(rentHeadroom)} of headroom at ${formatINR(assessment.assumptions.rent)} rent`
                : `${formatINR(-rentHeadroom)} above this ceiling at ${formatINR(assessment.assumptions.rent)} rent`}
            </div>
          </div>
        </div>

        {/* ------------------------ Assumptions editor ------------------------ */}
        <section className="panel assumptions-panel" id="assumptions">
          <div className="panel-head">
            <div>
              <span className="panel-kicker gold">Your assumptions</span>
              <h2 className="panel-title" style={{ marginTop: 6 }}>
                Tune the numbers
              </h2>
              <p className="panel-sub">
                Rent, average bill, customers and setup cost are yours to
                change. Every score, chart and verdict on this page recalculates
                instantly.
              </p>
            </div>
            <div className="assumptions-actions">
              <span
                className={cx("recalc-flash", justUpdated && "visible")}
                role="status"
                aria-live="polite"
              >
                <CheckCheck size={14} aria-hidden="true" />
                Numbers updated
              </span>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={resetAssumptions}
                disabled={isDefault}
              >
                <RefreshCw size={14} aria-hidden="true" />
                Reset to estimates
              </button>
            </div>
          </div>

          <div className="assumption-grid">
            {FIELD_CONFIG.map((field) => (
              <label key={field.key} className="assumption-field">
                <span className="field-label">
                  {field.label}
                  <small>{field.hint(defaults)}</small>
                </span>
                <span className="input-wrap">
                  {field.prefix ? (
                    <span className="input-prefix" aria-hidden="true">
                      {field.prefix}
                    </span>
                  ) : null}
                  <input
                    className={cx(
                      "field-input tabular",
                      field.prefix && "has-prefix",
                    )}
                    type="text"
                    inputMode={field.allowDecimal ? "decimal" : "numeric"}
                    autoComplete="off"
                    spellCheck={false}
                    value={fields[field.key]}
                    onChange={(event) =>
                      handleFieldChange(
                        field.key,
                        event.target.value,
                        field.allowDecimal,
                      )
                    }
                    onBlur={() => handleFieldBlur(field.key)}
                    onFocus={(event) => event.target.select()}
                  />
                </span>
              </label>
            ))}
          </div>

          <p className="assumption-note">
            Default estimates: rent is the category benchmark scaled by this
            locality&apos;s rent index ({profile.rentIndex.toFixed(2)}×); setup
            cost is all-in (deposit, fit-out, equipment, stock and working
            capital). Staff, utilities, marketing and other costs stay at
            category defaults in the P&amp;L below.
          </p>
        </section>

        {/* ------------------------------- Layout ------------------------------ */}
        <div className="assess-layout">
          <div className="assess-main">
            {/* Score factors */}
            <section className="panel">
              <div className="panel-head">
                <div>
                  <span className="panel-kicker">Score breakdown</span>
                  <h2 className="panel-title" style={{ marginTop: 6 }}>
                    Why this score
                  </h2>
                  <p className="panel-sub">
                    Each factor scores 0–100, then is weighted specifically for
                    a {category.name.toLowerCase()}.
                  </p>
                </div>
              </div>

              <div className="bottom-line">
                <Sparkles size={16} aria-hidden="true" />
                <div>
                  <span>Bottom line</span>
                  <p>{assessment.topReason}</p>
                </div>
              </div>

              <div className="factor-list" style={{ marginTop: 18 }}>
                {assessment.factors.map((factor) => {
                  const Icon = FACTOR_ICONS[factor.key];
                  const color = scoreColor(factor.score);
                  return (
                    <div className="factor-row" key={factor.key}>
                      <div className="factor-name">
                        <span
                          className="factor-icon"
                          style={{ background: `${color}1a`, color }}
                          aria-hidden="true"
                        >
                          <Icon size={14} />
                        </span>
                        {factor.label}
                        <span className="weight-tag">
                          {factor.weight}% weight
                        </span>
                      </div>
                      <div className="factor-score tabular" style={{ color }}>
                        {factor.score}
                        <small>/100</small>
                      </div>
                      <div className="factor-track">
                        <div
                          className="factor-fill"
                          style={{
                            width: `${factor.score}%`,
                            background: color,
                          }}
                        />
                      </div>
                      <div className="factor-explain">
                        {factor.explanation}
                      </div>
                    </div>
                  );
                })}
              </div>

              <p className="panel-footnote">
                Demand blends nearby anchors, footfall, spending power and
                density. The competition gap compares direct competitors in the{" "}
                {activeBandLabel} band with a healthy ceiling of about{" "}
                {Math.round(
                  category.competitionCeiling *
                    (profile.radiusM <= 500
                      ? 0.3
                      : profile.radiusM <= 1500
                        ? 1
                        : 4.2),
                )}{" "}
                for this radius. Cost fit rewards net margin and faster payback.
              </p>
            </section>

            {/* Scenarios + cashflow */}
            <section className="panel">
              <div className="panel-head">
                <div>
                  <span className="panel-kicker">Stress test</span>
                  <h2 className="panel-title" style={{ marginTop: 6 }}>
                    Three demand scenarios
                  </h2>
                  <p className="panel-sub">
                    Same rent, bill size and setup cost — only customers per
                    day changes: −30% (conservative), as entered (base) and
                    +30% (optimistic).
                  </p>
                </div>
                <span className="chip chip-blue">12-month view</span>
              </div>

              <div className="scenario-grid">
                {assessment.scenarios.map((scenario) => (
                  <div
                    key={scenario.key}
                    className={cx(
                      "scenario-card",
                      scenario.key === "base" && "base",
                    )}
                  >
                    <div className="scenario-top">
                      <span className="scenario-name">{scenario.label}</span>
                      <span className="scenario-mult">
                        ×{scenario.demandFactor.toFixed(1)}
                      </span>
                    </div>
                    <div
                      className={cx(
                        "scenario-profit tabular",
                        scenario.monthlyProfit > 0 ? "pos" : "neg",
                      )}
                    >
                      {formatINR(scenario.monthlyProfit)}
                    </div>
                    <div className="scenario-caption">
                      {scenario.monthlyProfit > 0
                        ? "estimated profit / month"
                        : "estimated loss / month"}
                    </div>
                    <div className="scenario-rows">
                      <div className="scenario-row">
                        <span>Customers / day</span>
                        <strong className="tabular">
                          {formatNumber(scenario.customersPerDay, 1)}
                        </strong>
                      </div>
                      <div className="scenario-row">
                        <span>Revenue / month</span>
                        <strong className="tabular">
                          {formatINR(scenario.monthlyRevenue)}
                        </strong>
                      </div>
                      <div className="scenario-row">
                        <span>Profit / year</span>
                        <strong className="tabular">
                          {formatINR(scenario.annualProfit)}
                        </strong>
                      </div>
                      <div className="scenario-row">
                        <span>Payback</span>
                        <strong className="tabular">
                          {scenario.paybackMonths !== null
                            ? `${scenario.paybackMonths} months`
                            : "—"}
                        </strong>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="chart-head">
                <div>
                  <h3 className="mini-title">
                    Cumulative cashflow · first 12 months
                  </h3>
                  <p className="mini-sub">
                    Starts at negative setup cost. Where a line crosses zero,
                    that scenario has recovered its setup cost.
                  </p>
                </div>
                <div className="chart-legend">
                  {CASHFLOW_SERIES.map((series) => (
                    <span key={series.key} className="legend-item">
                      <span
                        className="legend-dot"
                        style={{ background: series.color }}
                      />
                      {series.label}
                    </span>
                  ))}
                </div>
              </div>
              <CashflowChart data={assessment.cashflow} />
              <div className="chart-insight">
                <Info size={15} aria-hidden="true" />
                <span>
                  <strong>Base case:</strong>{" "}
                  {assessment.assumptions.investment <= 0
                    ? "no setup cost entered, so cashflow starts at zero."
                    : baseRecovery !== null
                      ? `recovers setup cost around month ${baseRecovery}.`
                      : "does not recover setup cost within 12 months."}{" "}
                  <strong>Conservative case:</strong>{" "}
                  {conservativeRecovery !== null
                    ? `recovers around month ${conservativeRecovery}.`
                    : "does not recover within 12 months."}
                </span>
              </div>
            </section>

            {/* Money picture */}
            <section className="panel">
              <div className="panel-head">
                <div>
                  <span className="panel-kicker">Unit economics</span>
                  <h2 className="panel-title" style={{ marginTop: 6 }}>
                    Where the money goes
                  </h2>
                  <p className="panel-sub">
                    How the setup cost splits up, and what one month looks like
                    at your current assumptions.
                  </p>
                </div>
              </div>

              <div className="money-grid">
                <div className="money-col">
                  <h3 className="mini-title">Setup cost breakdown</h3>
                  <p className="mini-sub">
                    All-in estimate of{" "}
                    {formatINR(assessment.assumptions.investment)}.
                  </p>
                  <div className="investment-wrap">
                    <InvestmentDonut
                      items={assessment.setupBreakdown}
                      total={assessment.assumptions.investment}
                    />
                    <div className="investment-legend">
                      {assessment.setupBreakdown.map((item, index) => (
                        <div
                          className="investment-legend-row"
                          key={item.label}
                        >
                          <span
                            className="dot"
                            style={{
                              background:
                                SETUP_COLORS[index % SETUP_COLORS.length],
                            }}
                          />
                          <span className="name">{item.label}</span>
                          <strong className="tabular">
                            {formatINR(item.amount)}{" "}
                            <small>{item.pct}%</small>
                          </strong>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="money-col">
                  <h3 className="mini-title">Monthly P&amp;L · base case</h3>
                  <p className="mini-sub">
                    {formatNumber(assessment.customersPerDay, 1)} customers/day
                    × {formatINR(assessment.assumptions.ticket)} ×{" "}
                    {category.daysPerMonth} days.
                  </p>
                  <div className="pl-list">
                    <div className="pl-row">
                      <span>Revenue</span>
                      <strong className="tabular">
                        {formatINR(monthly.revenue)}
                      </strong>
                    </div>
                    <div className="pl-row">
                      <span>Variable costs (stock &amp; consumables)</span>
                      <strong className="tabular">
                        −{formatINR(monthly.variableCosts)}
                      </strong>
                    </div>
                    <div className="pl-row subtotal">
                      <span>Gross profit</span>
                      <strong className="tabular">
                        {formatINR(monthly.grossProfit)}
                      </strong>
                    </div>
                    <div className="pl-row">
                      <span>Rent</span>
                      <strong className="tabular">
                        −{formatINR(monthly.rent)}
                      </strong>
                    </div>
                    <div className="pl-row">
                      <span>Staff</span>
                      <strong className="tabular">
                        −{formatINR(monthly.staff)}
                      </strong>
                    </div>
                    <div className="pl-row">
                      <span>Utilities</span>
                      <strong className="tabular">
                        −{formatINR(monthly.utilities)}
                      </strong>
                    </div>
                    <div className="pl-row">
                      <span>Marketing</span>
                      <strong className="tabular">
                        −{formatINR(monthly.marketing)}
                      </strong>
                    </div>
                    <div className="pl-row">
                      <span>Other costs</span>
                      <strong className="tabular">
                        −{formatINR(monthly.other)}
                      </strong>
                    </div>
                    <div
                      className="pl-row total"
                      style={{
                        color:
                          monthly.profit > 0
                            ? "var(--green-700)"
                            : "var(--red-700)",
                      }}
                    >
                      <span>Net profit</span>
                      <strong className="tabular">
                        {formatINR(monthly.profit)}{" "}
                        <small>
                          {formatPercent(monthly.marginPct, 1)} margin
                        </small>
                      </strong>
                    </div>
                  </div>
                </div>
              </div>

              <p className="panel-footnote">
                Category benchmarks: {Math.round(category.grossMarginPct * 100)}
                % gross margin, {Math.round(category.targetMarginPct * 100)}%+
                healthy net margin, and about {category.competitionCeiling}{" "}
                direct competitors at 1 km before the market feels crowded.
                Staff costs assume {category.staffCount}{" "}
                {category.staffCount === 1 ? "person" : "people"} at{" "}
                {formatINR(category.salaryPerStaff)}/month.
              </p>
            </section>

            {/* Reasons */}
            <section className="panel">
              <div className="panel-head">
                <div>
                  <span className="panel-kicker">In plain language</span>
                  <h2 className="panel-title" style={{ marginTop: 6 }}>
                    What drives this verdict
                  </h2>
                  <p className="panel-sub">
                    The story behind each factor — updated with your
                    assumptions.
                  </p>
                </div>
              </div>

              <div className="reason-list">
                {assessment.reasons.map((reason) => {
                  const Icon = REASON_ICONS[reason.tone];
                  return (
                    <div className="reason-item" key={reason.title}>
                      <span
                        className={cx("reason-icon", reason.tone)}
                        aria-hidden="true"
                      >
                        <Icon size={16} />
                      </span>
                      <div>
                        <div className="reason-title">{reason.title}</div>
                        <div className="reason-detail">{reason.detail}</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Validation checklist */}
            <section className="panel">
              <div className="panel-head">
                <div>
                  <span className="panel-kicker">Before you commit</span>
                  <h2 className="panel-title" style={{ marginTop: 6 }}>
                    Ground-truth checklist
                  </h2>
                  <p className="panel-sub">
                    Five minutes on the street beats a hundred assumptions.
                    Tick items off as you verify them — nothing is saved.
                  </p>
                </div>
                <span className="chip">
                  {doneSteps.size} of {assessment.validationSteps.length}{" "}
                  checked
                </span>
              </div>

              <ul className="check-list">
                {assessment.validationSteps.map((step, index) => {
                  const checked = doneSteps.has(index);
                  return (
                    <li key={`${index}-${step.slice(0, 24)}`}>
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={checked}
                        className={cx("check-item", checked && "done")}
                        onClick={() => toggleStep(index)}
                      >
                        <span className="check-box" aria-hidden="true">
                          {checked ? <Check size={13} strokeWidth={3} /> : null}
                        </span>
                        <span>{step}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          </div>

          {/* ------------------------------ Sidebar ------------------------------ */}
          <aside className="assess-side">
            <div className="map-card">
              <div className="map-card-head">
                <div className="map-card-title">
                  <MapPinned size={16} aria-hidden="true" />
                  Competitors &amp; anchors
                </div>
                <span className="chip chip-blue">
                  {radiusLabel(profile.radiusM)}
                </span>
              </div>
              <div className="map-frame" style={{ height: 250 }}>
                <MapView
                  mode="display"
                  center={{ lat: profile.lat, lng: profile.lng }}
                  radiusM={profile.radiusM}
                  points={mapPoints}
                />
              </div>
              <div className="map-counts">
                <div className="map-count">
                  <span>Within 500 m</span>
                  <strong className="tabular">{competitorStats.within500}</strong>
                </div>
                <div
                  className={cx(
                    "map-count",
                    activeBandLabel === "1 km" && "active",
                  )}
                >
                  <span>Within 1 km</span>
                  <strong className="tabular">
                    {competitorStats.within1000}
                  </strong>
                </div>
                <div
                  className={cx(
                    "map-count",
                    activeBandLabel === "3 km" && "active",
                  )}
                >
                  <span>Within 3 km</span>
                  <strong className="tabular">
                    {competitorStats.within3000}
                  </strong>
                </div>
              </div>
              <div className="map-legend">
                <span className="legend-item">
                  <span
                    className="legend-dot"
                    style={{
                      background: "#0b4f9c",
                      boxShadow: "0 0 0 2px #f2cb63",
                    }}
                  />
                  Your pin
                </span>
                <span className="legend-item">
                  <span
                    className="legend-dot"
                    style={{ background: "#0b4f9c" }}
                  />
                  Demand anchors
                </span>
                <span className="legend-item">
                  <span
                    className="legend-dot"
                    style={{ background: "#e07a1f" }}
                  />
                  {category.name} competitors
                </span>
                <span className="legend-item">
                  <span
                    className="legend-dot legend-dot-ring"
                    style={{ border: "2px dashed #0b4f9c" }}
                  />
                  {radiusLabel(profile.radiusM)} radius
                </span>
              </div>
            </div>

            <div className="card-flat options-card">
              <div className="options-head">
                <h2 className="snapshot-title">Other ideas for {place}</h2>
                <p className="mini-sub" style={{ marginTop: 5 }}>
                  Same location and defaults, ranked by match score.
                </p>
              </div>
              <div className="other-list">
                {otherOptions.map((option) => {
                  const config = CATEGORY_MAP[option.categoryId];
                  return (
                    <Link
                      key={option.categoryId}
                      href={businessHref(option.categoryId, link)}
                      className="other-row"
                    >
                      <CategoryIcon
                        id={config.id}
                        accent={config.accent}
                        size="sm"
                      />
                      <span style={{ minWidth: 0, flex: 1 }}>
                        <span className="other-name">{config.name}</span>
                        <span className="other-meta">
                          {option.verdictLabel} ·{" "}
                          {formatINR(option.monthlyProfit)}/mo est. profit
                        </span>
                      </span>
                      <span
                        className="other-score tabular"
                        style={{ color: scoreColor(option.score) }}
                        aria-label={`Score ${option.score} out of 100`}
                      >
                        {option.score}
                      </span>
                    </Link>
                  );
                })}
              </div>
              <Link href={localityHref} className="options-foot">
                Explore all 10 ideas for {place}
                <ArrowRight size={14} aria-hidden="true" />
              </Link>
            </div>
          </aside>
        </div>

        <div className="assess-disclaimer">
          <ShieldCheck size={18} aria-hidden="true" />
          <div>
            <strong>
              How much to trust this: {assessment.confidenceLabel.toLowerCase()}.
            </strong>{" "}
            {assessment.dataNote} Planning estimate, not financial advice —
            validate rent, licences, supplier quotes and footfall on the ground
            before investing.
          </div>
        </div>
      </div>
    </div>
  );
}
