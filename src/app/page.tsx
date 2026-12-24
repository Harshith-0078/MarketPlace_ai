import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  Calculator,
  Layers,
  MapPin,
} from "lucide-react";
import { LocationPicker } from "@/components/LocationPicker";
import { CategoryIcon } from "@/components/Icons";
import { CATEGORIES, isCategoryId } from "@/lib/data/categories";
import { cx, formatINR } from "@/lib/format";
import { hasGeoapifyKey } from "@/lib/geoapify";
import { firstParam, type SearchParamsRecord } from "@/lib/links";

const STEPS = [
  {
    number: "01",
    title: "Set the exact spot",
    copy: "Use your current location, type any address, or drop a pin on the map. We analyse a 1 km radius by default, and you can switch to 500 m or 3 km on the next screen.",
    color: "#0F4C81",
    icon: MapPin,
  },
  {
    number: "02",
    title: "See what the area can sustain",
    copy: "All 10 businesses are scored from 0–100 on demand, competition gap, access, cost fit and category fit — then ranked with the reasons behind each score.",
    color: "#A87B12",
    icon: Layers,
  },
  {
    number: "03",
    title: "Stress-test the idea",
    copy: "Open a business to edit rent, ticket size, customers and setup cost. Watch break-even, your maximum affordable rent, three demand scenarios and 12-month cashflow update live.",
    color: "#178A50",
    icon: Calculator,
  },
];

const INSIGHT_POINTS = [
  "Anchor-led demand: schools, offices, transit, clinics and markets carry different weight for every category.",
  "Competition in bands: 500 m, 1 km and 3 km counts are judged against category-specific healthy ceilings.",
  "Reality check: every number is an editable assumption, not a promise — try the conservative case first.",
];

const TRUST_POINTS = [
  {
    title: "Deterministic scoring",
    copy: "Same inputs, same result. Every factor shows its weight and reasoning — no black-box guesswork.",
  },
  {
    title: "Works without keys",
    copy: "Demo mode runs on curated Bengaluru sample data, so the whole product is usable offline.",
  },
  {
    title: "Live when you add a key",
    copy: "Add a free Geoapify key for address search, reverse geocoding and real place counts near your pin.",
  },
  {
    title: "Uncertainty is labelled",
    copy: "Confidence tags, demo/live badges and planning-estimate disclaimers are built into every result.",
  },
];

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<SearchParamsRecord>;
}) {
  const params = await searchParams;
  const categoryParam = firstParam(params.category);
  const initialCategory =
    categoryParam && isCategoryId(categoryParam) ? categoryParam : undefined;
  const live = hasGeoapifyKey();

  return (
    <>
      {/* ------------------------------- Hero ------------------------------- */}
      <section className="hero" id="locate">
        <div className="container-page hero-grid">
          <div className="hero-copy rise">
            <p className="hero-kicker">
              Location intelligence for small businesses
            </p>
            <h1 className="hero-title">
              Find the right business for the <em>right corner.</em>
            </h1>
            <p className="hero-sub">
              MarketPlace AI reads the neighbourhood around your pin — demand,
              competition, access and rent — then shows which of 10 local
              businesses could work there, and what the numbers look like
              before you commit.
            </p>

            <ul className="hero-points">
              <li>Recommendations ranked for your area</li>
              <li>Unit economics you can edit</li>
              <li>Maps, scenarios and break-even</li>
            </ul>

            <div className="hero-trust" aria-label="At a glance">
              <div className="hero-stat">
                <strong>10</strong>
                <span>business categories</span>
              </div>
              <div className="hero-stat">
                <strong>5</strong>
                <span>scored factors</span>
              </div>
              <div className="hero-stat">
                <strong>3</strong>
                <span>demand scenarios</span>
              </div>
              <div className="hero-stat">
                <strong>{live ? "Live" : "Demo"}</strong>
                <span>{live ? "Geoapify data enabled" : "no API key needed"}</span>
              </div>
            </div>
          </div>

          <div className="hero-visual">
            <LocationPicker
              pendingCategory={initialCategory}
              demoMode={!live}
            />
          </div>
        </div>
      </section>

      {/* --------------------------- How it works --------------------------- */}
      <section className="section" id="how-it-works">
        <div className="container-page">
          <div className="section-head">
            <span className="eyebrow">How it works</span>
            <h2 className="section-title">From pin to plan in three steps</h2>
            <p className="section-sub">
              You do not need a research team or a spreadsheet. Start with a
              location and get a ranked shortlist, a scorecard, and a
              stress-tested money picture.
            </p>
          </div>

          <div className="steps-grid">
            {STEPS.map((step) => {
              const Icon = step.icon;
              return (
                <article
                  key={step.number}
                  className="step-card"
                  style={
                    {
                      "--step-color": step.color,
                    } as React.CSSProperties
                  }
                >
                  <div className="step-top">
                    <span className="step-number">{step.number}</span>
                    <Icon size={20} color={step.color} aria-hidden="true" />
                  </div>
                  <h3>{step.title}</h3>
                  <p>{step.copy}</p>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* ------------------------------ Approach ----------------------------- */}
      <section className="section section-tight-top" id="trust">
        <div className="container-page">
          <div className="feature-band">
            <div className="insight-panel">
              <span className="eyebrow gold">Why location first</span>
              <h3>
                A great product in the wrong lane is still a costly lesson.
              </h3>
              <p>
                Rent and footfall decide more small-business outcomes than most
                founders expect. MarketPlace AI makes those assumptions
                explicit, so you can argue with them before the market does.
              </p>
              <div className="insight-points">
                {INSIGHT_POINTS.map((point, index) => (
                  <div className="insight-point" key={point}>
                    <span className="insight-point-index">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    <span>{point}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="trust-card">
              <div>
                <span className="eyebrow gold">Our approach</span>
                <h3>Honest by design</h3>
                <p>
                  A feasibility tool is only useful if you can see how it
                  reached its answer and where the data is thin.
                </p>
              </div>
              <ol className="trust-list">
                {TRUST_POINTS.map((point, index) => (
                  <li key={point.title}>
                    <span className="trust-index">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    <span>
                      <strong>{point.title}.</strong> {point.copy}
                    </span>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </div>
      </section>

      {/* ----------------------------- Categories ---------------------------- */}
      <section className="section section-paper" id="categories">
        <div className="container-page">
          <div className="section-head">
            <span className="eyebrow">10 neighbourhood businesses</span>
            <h2 className="section-title">
              Pick an idea you&apos;re curious about
            </h2>
            <p className="section-sub">
              Each category has its own demand anchors, cost structure and
              healthy competition level. Choose one, set your location, and
              we&apos;ll open its scorecard straight away.
            </p>
          </div>

          <div className="category-index">
            {CATEGORIES.map((category) => {
              const selected = initialCategory === category.id;
              return (
                <Link
                  key={category.id}
                  href={
                    selected
                      ? "/#locate"
                      : `/?category=${category.id}#locate`
                  }
                  className={cx("category-row", selected && "selected")}
                  aria-label={`Assess a ${category.name} at your location`}
                >
                  <CategoryIcon
                    id={category.id}
                    accent={category.accent}
                    size="md"
                  />
                  <div className="category-row-copy">
                    <h3>{category.name}</h3>
                    <p>{category.tagline}</p>
                  </div>
                  <div className="category-row-meta">
                    <span>from {formatINR(category.investment)}</span>
                    <ArrowUpRight size={16} aria-hidden="true" />
                  </div>
                </Link>
              );
            })}
          </div>

          <div className="cta-band">
            <div>
              <span className="eyebrow gold">Not sure yet?</span>
              <h3>Let the location suggest the business.</h3>
              <p>
                Drop a pin and get all 10 ideas ranked by fit — with the
                reasons and numbers behind each one.
              </p>
            </div>
            <Link href="/#locate" className="btn btn-gold btn-lg">
              Choose a location
              <ArrowRight size={17} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
