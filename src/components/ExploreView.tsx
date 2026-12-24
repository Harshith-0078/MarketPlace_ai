"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  IndianRupee,
  Info,
  Layers,
  LoaderCircle,
  MapPinned,
  Route,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  TrendingUp,
  Users,
  Wallet,
} from "lucide-react";
import { BUCKET_LABELS, CATEGORY_MAP } from "@/lib/data/categories";
import {
  ALLOWED_RADII,
  radiusLabel,
  type RadiusM,
} from "@/lib/engine/engine";
import {
  cx,
  formatINR,
  formatNumber,
  formatPercent,
  verdictColor,
} from "@/lib/format";
import {
  BUCKET_OPTIONS,
  businessHref,
  exploreHref,
  type BucketFilter,
} from "@/lib/links";
import type { AnalysisResult, Bucket, CategoryId } from "@/lib/types";
import { CategoryIcon } from "./Icons";
import { MapView } from "./MapView";
import { ScoreRing } from "./ScoreRing";

type SortKey = "score" | "profit" | "low-investment";

const SORT_OPTIONS: { value: SortKey; label: string }[] = [
  { value: "score", label: "Best match score" },
  { value: "profit", label: "Highest monthly profit" },
  { value: "low-investment", label: "Lowest setup cost" },
];

const SNAPSHOT_ICONS = [Users, Layers, TrendingUp, Wallet, Route, IndianRupee];

function isGenericName(name: string): boolean {
  return /pinned location|your location/i.test(name);
}

export function ExploreView({ analysis }: { analysis: AnalysisResult }) {
  const { profile, assessments } = analysis;
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [bucket, setBucket] = useState<BucketFilter>("all");
  const [sort, setSort] = useState<SortKey>("score");
  const [activeCategory, setActiveCategory] = useState<CategoryId | null>(null);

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

  const top = assessments[0];
  const topCategory = top ? CATEGORY_MAP[top.categoryId] : null;

  const visible = useMemo(() => {
    const filtered = assessments.filter(
      (item) =>
        bucket === "all" ||
        CATEGORY_MAP[item.categoryId].bucket === (bucket as Bucket),
    );
    return [...filtered].sort((a, b) => {
      if (sort === "profit") {
        return b.monthly.profit - a.monthly.profit || b.score - a.score;
      }
      if (sort === "low-investment") {
        return (
          a.assumptions.investment - b.assumptions.investment ||
          b.score - a.score
        );
      }
      return b.score - a.score || b.monthly.profit - a.monthly.profit;
    });
  }, [assessments, bucket, sort]);

  const mapCategoryId: CategoryId =
    (activeCategory && visible.some((a) => a.categoryId === activeCategory)
      ? activeCategory
      : visible[0]?.categoryId) ?? assessments[0].categoryId;
  const mapCategory = CATEGORY_MAP[mapCategoryId];
  const mapPoints = useMemo(
    () =>
      profile.mapPoints.filter(
        (point) =>
          point.kind === "anchor" || point.group === mapCategoryId,
      ),
    [profile.mapPoints, mapCategoryId],
  );
  const evidenceLabel =
    profile.source === "geoapify"
      ? profile.placesScanned >= 40
        ? "Medium confidence"
        : "Low confidence"
      : profile.curated
        ? "Medium confidence"
        : "Low confidence";
  const evidenceDetail =
    profile.source === "geoapify"
      ? `${formatNumber(profile.placesScanned)} places scanned from OpenStreetMap via Geoapify`
      : profile.curated
        ? "curated demo sample for this locality"
        : "generic demo model for this pin";

  function switchRadius(radius: RadiusM) {
    if (radius === profile.radiusM || isPending) return;
    startTransition(() => {
      router.push(exploreHref({ ...link, radiusM: radius }), {
        scroll: false,
      });
    });
  }

  const snapshot = [
    {
      label: "Population (est.)",
      value: formatNumber(profile.population),
      icon: SNAPSHOT_ICONS[0],
    },
    {
      label: "Residents / km²",
      value: formatNumber(profile.densityPerKm2),
      icon: SNAPSHOT_ICONS[1],
    },
    {
      label: "Footfall index",
      value: `${profile.footfallIndex}/100`,
      icon: SNAPSHOT_ICONS[2],
    },
    {
      label: "Spending power",
      value: `${profile.purchasingPowerIndex}/100`,
      icon: SNAPSHOT_ICONS[3],
    },
    {
      label: "Access score",
      value: `${profile.accessScore}/100`,
      icon: SNAPSHOT_ICONS[4],
    },
    {
      label: "Rent index",
      value: `${profile.rentIndex.toFixed(2)}×`,
      icon: SNAPSHOT_ICONS[5],
    },
  ];

  return (
    <div className="page-shell">
      <div className="container-page">
        <nav className="crumbs" aria-label="Breadcrumb">
          <Link href="/#locate">
            <ArrowLeft size={14} aria-hidden="true" />
            Change location
          </Link>
          <span aria-hidden="true">/</span>
          <span>Explore</span>
          <span aria-hidden="true">/</span>
          <span style={{ color: "var(--ink-2)" }}>{place}</span>
        </nav>

        {/* --------------------------- Locality hero --------------------------- */}
        <section className="explore-hero rise">
          <div className="explore-hero-grid">
            <div>
              <span className="explore-kicker">
                <MapPinned size={14} aria-hidden="true" />
                Locality snapshot · {radiusLabel(profile.radiusM)} radius
              </span>
              <h1 className="explore-title">
                {generic
                  ? "What works at this location"
                  : `What works in ${profile.shortName}`}
              </h1>
              <p className="explore-sub">
                We scored 10 neighbourhood businesses on demand, competition,
                access, cost and fit using data for a{" "}
                {radiusLabel(profile.radiusM)} radius around your pin. Switch
                the radius, filter by type, and open any idea for a full
                stress test.
              </p>
              <div className="explore-chips">
                <span
                  className={cx(
                    "explore-chip",
                    profile.source === "geoapify" ? "green" : "gold",
                  )}
                >
                  {profile.source === "geoapify" ? (
                    <TrendingUp size={12} aria-hidden="true" />
                  ) : (
                    <Sparkles size={12} aria-hidden="true" />
                  )}
                  {profile.source === "geoapify"
                    ? "Live Geoapify data"
                    : "Demo dataset"}
                </span>
                {profile.character.slice(0, 3).map((tag) => (
                  <span key={tag} className="explore-chip">
                    {tag}
                  </span>
                ))}
              </div>
            </div>

            {top && topCategory ? (
              <div className="explore-top-card">
                <div className="explore-top-label">Top recommendation</div>
                <div className="explore-top-row">
                  <CategoryIcon
                    id={topCategory.id}
                    accent={topCategory.accent}
                    size="md"
                  />
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div className="explore-top-name">{topCategory.name}</div>
                    <div className="explore-top-meta">
                      Score {top.score}/100 · {top.verdictLabel} ·{" "}
                      {formatINR(top.monthly.profit)}/mo est. profit
                    </div>
                  </div>
                  <ScoreRing
                    score={top.score}
                    size={54}
                    label={`${topCategory.name} score`}
                  />
                </div>
                <p className="explore-top-reason">{top.topReason}</p>
                <Link
                  href={businessHref(top.categoryId, link)}
                  className="explore-top-link"
                >
                  <span>See the {topCategory.name} scorecard</span>
                  <ArrowRight size={16} aria-hidden="true" />
                </Link>
              </div>
            ) : null}
          </div>
        </section>

        {profile.source === "demo" ? (
          <div className="demo-banner" role="note">
            <Info size={16} aria-hidden="true" style={{ flex: "none", marginTop: 2 }} />
            <span>
              {profile.curated
                ? "Demo mode: scores use a curated Bengaluru sample dataset, not live place counts. Add a free Geoapify key as GEOAPIFY_API_KEY in .env.local for live address search and OpenStreetMap place counts. "
                : "Demo mode: this pin is outside the curated Bengaluru sample, so scores come from a generic locality model and confidence is low. "}
              <Link href="/#how-it-works">See how scoring works</Link>.
            </span>
          </div>
        ) : null}

        <div className="explore-body">
          {isPending ? (
            <div className="loading-overlay explore-overlay" role="status">
              <span className="loading-pill">
                <LoaderCircle size={15} className="spin" aria-hidden="true" />
                Re-scoring {radiusLabel(profile.radiusM)} radius…
              </span>
            </div>
          ) : null}

          <div className="explore-layout">
            <div className="explore-main">
              <div className="filter-row">
                <div className="filter-pills" role="group" aria-label="Filter by business type">
                  {BUCKET_OPTIONS.map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      className={cx(
                        "filter-pill",
                        bucket === option.value && "active",
                      )}
                      aria-pressed={bucket === option.value}
                      onClick={() => setBucket(option.value)}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
                <div className="filter-right">
                  <span className="filter-count">
                    {visible.length} of {assessments.length} ideas
                  </span>
                  <div className="select-wrap">
                    <SlidersHorizontal size={14} aria-hidden="true" />
                    <select
                      id="sort-recs"
                      className="filter-select"
                      value={sort}
                      onChange={(event) =>
                        setSort(event.target.value as SortKey)
                      }
                      aria-label="Sort recommendations"
                    >
                      {SORT_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                    <ChevronDown
                      size={14}
                      aria-hidden="true"
                      className="select-chevron"
                    />
                  </div>
                </div>
              </div>

              {visible.length === 0 ? (
                <div className="empty-state">
                  <h3>No ideas match this filter</h3>
                  <p>
                    Try another business type, or switch to “All ideas” to see
                    every category scored for this location.
                  </p>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => setBucket("all")}
                  >
                    Show all ideas
                  </button>
                </div>
              ) : (
                <div className="rec-list">
                  {visible.map((item, index) => {
                    const category = CATEGORY_MAP[item.categoryId];
                    const colors = verdictColor(item.verdict);
                    const base = item.scenarios.find(
                      (scenario) => scenario.key === "base",
                    );
                    const href = businessHref(item.categoryId, link);
                    return (
                      <article
                        key={item.categoryId}
                        className="rec-card rise"
                        style={{ animationDelay: `${Math.min(index, 7) * 45}ms` }}
                        onMouseEnter={() => setActiveCategory(item.categoryId)}
                      >
                        <div className="rec-card-top">
                          <span className="rec-rank" aria-hidden="true">
                            {String(index + 1).padStart(2, "0")}
                          </span>
                          <CategoryIcon
                            id={category.id}
                            accent={category.accent}
                            size="lg"
                          />
                          <div className="rec-heading">
                            <div className="rec-title-row">
                              <h3 className="rec-title">
                                <Link href={href}>{category.name}</Link>
                              </h3>
                              <span
                                className="chip"
                                style={{
                                  background: colors.bg,
                                  color: colors.text,
                                  borderColor: colors.border,
                                }}
                              >
                                {item.verdictLabel}
                              </span>
                              {index === 0 &&
                              sort === "score" &&
                              bucket === "all" ? (
                                <span className="chip chip-gold">
                                  Best match
                                </span>
                              ) : null}
                              <span className="chip">
                                {BUCKET_LABELS[category.bucket]}
                              </span>
                            </div>
                            <p className="rec-tagline">{category.tagline}</p>
                          </div>
                          <div className="rec-score">
                            <ScoreRing
                              score={item.score}
                              size={58}
                              label={`${category.name} score`}
                            />
                          </div>
                        </div>

                        <p className="rec-reason">
                          <Sparkles size={15} aria-hidden="true" />
                          <span>{item.topReason}</span>
                        </p>

                        <div className="rec-metrics">
                          <div className="rec-metric">
                            <span>Profit / month</span>
                            <strong
                              style={{
                                color:
                                  item.monthly.profit > 0
                                    ? "var(--green-700)"
                                    : "var(--red-700)",
                              }}
                            >
                              {formatINR(item.monthly.profit)}
                            </strong>
                          </div>
                          <div className="rec-metric">
                            <span>Setup cost</span>
                            <strong>
                              {formatINR(item.assumptions.investment)}
                            </strong>
                          </div>
                          <div className="rec-metric">
                            <span>Payback</span>
                            <strong>
                              {base?.paybackMonths != null
                                ? `${base.paybackMonths} mo`
                                : "—"}
                            </strong>
                          </div>
                        </div>

                        <div className="rec-card-foot">
                          <span className="rec-foot-note">
                            {formatPercent(item.monthly.marginPct, 0)} net
                            margin · break-even at {item.breakEvenCustomers}
                            /day · your estimate {item.customersPerDay}/day
                          </span>
                          <Link href={href} className="rec-cta">
                            View scorecard
                            <ArrowRight size={15} aria-hidden="true" />
                          </Link>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>

            {/* ------------------------------ Sidebar ----------------------------- */}
            <aside className="explore-side side-stack">
              <div className="map-card">
                <div className="map-card-head">
                  <div className="map-card-title">
                    <MapPinned size={16} aria-hidden="true" />
                    Around this pin
                  </div>
                  <div
                    className="radius-switch"
                    role="group"
                    aria-label="Analysis radius"
                  >
                    {ALLOWED_RADII.map((radius) => (
                      <button
                        key={radius}
                        type="button"
                        className={cx(profile.radiusM === radius && "active")}
                        aria-pressed={profile.radiusM === radius}
                        disabled={isPending}
                        onClick={() => switchRadius(radius)}
                      >
                        {radius === 1000 ? "1 km" : radius === 500 ? "500 m" : "3 km"}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="map-frame" style={{ height: 300 }}>
                  <MapView
                    mode="display"
                    center={{ lat: profile.lat, lng: profile.lng }}
                    radiusM={profile.radiusM}
                    points={mapPoints}
                  />
                </div>
                <div className="map-legend">
                  <span className="legend-item">
                    <span
                      className="legend-dot"
                      style={{ background: "#0b4f9c", boxShadow: "0 0 0 2px #f2cb63" }}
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
                    {mapCategory.name} competitors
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

              <div className="card-flat snapshot-card">
                <h2 className="snapshot-title">
                  Locality snapshot
                  <span className="snapshot-title-sub">
                    {" "}
                    · {radiusLabel(profile.radiusM)} radius
                  </span>
                </h2>
                <div className="snapshot-grid">
                  {snapshot.map((item) => {
                    const Icon = item.icon;
                    return (
                      <div key={item.label} className="snapshot-item">
                        <span>
                          <Icon size={13} aria-hidden="true" />
                          {item.label}
                        </span>
                        <strong className="tabular">{item.value}</strong>
                      </div>
                    );
                  })}
                </div>
                <p className="snapshot-foot">
                  Population and density are estimates for a{" "}
                  {radiusLabel(profile.radiusM)} circle. Footfall, spending
                  power and access are 0–100 planning indices, and rent index
                  scales category rent benchmarks ({profile.rentIndex.toFixed(2)}×).
                </p>
                <div className="confidence-bar">
                  <ShieldCheck size={15} aria-hidden="true" />
                  <span>
                    <strong>{evidenceLabel}</strong> · {evidenceDetail}. Rent,
                    footfall and competition are planning estimates — verify on
                    the ground before investing.
                  </span>
                </div>
              </div>

              <div className="card-flat snapshot-card">
                <h2 className="snapshot-title">What the colours mean</h2>
                <div className="score-key">
                  <div className="score-key-row">
                    <span className="chip chip-green">Strong fit</span>
                    <span>Score 70+ and profitable in the base case</span>
                  </div>
                  <div className="score-key-row">
                    <span className="chip chip-orange">Worth exploring</span>
                    <span>Score 55–69 and profitable in the base case</span>
                  </div>
                  <div className="score-key-row">
                    <span className="chip chip-red">High risk</span>
                    <span>Score under 55, or the base case loses money</span>
                  </div>
                </div>
                <p className="snapshot-foot" style={{ marginTop: 12 }}>
                  Scores weight demand, competition gap, access, cost fit and
                  category fit differently for each business. Open a scorecard
                  to see each factor&apos;s weight.
                </p>
              </div>
            </aside>
          </div>
        </div>

        <div className="explore-footnote">
          <Info size={15} aria-hidden="true" />
          <span>
            Planning estimate, not financial advice. Scores compare businesses
            within one locality — use them to decide what to investigate, not
            as a guarantee of demand or returns.
          </span>
        </div>
      </div>
    </div>
  );
}
