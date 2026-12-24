# MarketPlace AI — Implementation Plan

> Goal: help a user pick a location (current location, searched address, or pinned point), recommend which local businesses suit that location, and assess whether a chosen business is likely to work there — with clear visual explanations and honest confidence levels.

The repository is currently empty, so this plan assumes a greenfield build.

---

## 1. Product decisions (keep v1 focused)

### Core flow
1. **Choose a location** — "Use my location", "Search address", or "Pin on map". Default radius: 1 km (options: 500 m / 1 km / 3 km).
2. **See locality snapshot** — area name, locality character (e.g. "Residential-heavy, good transit"), data confidence.
3. **Get recommendations** — ranked business categories with suitability score, investment range, estimated monthly profit range, and confidence. Filters: budget, category, radius.
4. **Check a chosen business** — verdict ("Strong fit" / "Worth exploring" / "High risk"), factor breakdown, competitors on map, profit scenarios, break-even, and editable assumptions.
5. **Save / share** — shareable URL in v1; saved reports after sign-in in v1.1.

### Initial business categories (10)
Kirana/grocery, café, bakery, tea & snacks, pharmacy, salon, mobile repair, stationery & print, gym, laundry/dry cleaning.

Avoid full-service restaurants in v1 — their unit economics are too variable for a reliable first model.

### Honest positioning
- Never say "this will definitely be profitable".
- Show **estimated ranges**, **assumptions**, **confidence**, and **what would need to be true** (e.g. "works if monthly rent is under ₹X and you serve Y customers/day").
- A deterministic, testable scoring engine is more trustworthy than an LLM. No LLM is needed in v1 for numbers; templated explanations are generated from actual factors. An optional LLM can reword summaries later.

---

## 2. Recommended stack

| Layer | Choice | Why |
|---|---|---|
| Framework | **Next.js (App Router) + TypeScript** | One codebase for UI and API routes; easy Vercel deploy |
| Styling | **Tailwind CSS + shadcn/ui (Radix)** | Fast, accessible, consistent cards/buttons/sheets |
| Icons | **lucide-react** | Lightweight, consistent |
| Map | **MapLibre GL JS** (or React Leaflet) + Geoapify map style | No vendor lock-in; smooth map without heavy dependencies |
| Charts | **Recharts** | Simple responsive SVG charts, easy theme colors |
| Server logic | **Next.js Route Handlers + Zod** | Keeps API keys server-side; validates inputs |
| Scoring engine | **Pure TypeScript modules + Vitest** | Deterministic, testable, portable |
| Data fetching | React Query (TanStack Query) | Loading/error/caching states for analyze/assess |
| Database (v1.1) | **Supabase** (Postgres + PostGIS + Auth) | Saved reports, durable POI cache, optional auth |
| Hosting | **Vercel** + Supabase | Free tiers sufficient for MVP |

**Keep v1 to one external key: Geoapify.** Add Supabase and other keys only when the feature needs them.

---

## 3. API keys and data sources

### Primary: Geoapify (free tier — enough for MVP)
Geoapify's free plan is **3,000 credits/day, no credit card, and allows commercial use with attribution** (checked Dec 2026). It covers everything needed:
- Map tiles/styles for MapLibre
- Address autocomplete + geocoding + reverse geocoding
- Places API for competitors and demand anchors (transit, colleges, offices, hospitals, markets)
- Optional isoline API for travel-time catchments

**Keys / environment variables**
```env
# Browser (restrict by HTTP referrer in Geoapify dashboard)
NEXT_PUBLIC_GEOAPIFY_API_KEY=

# Server only
GEOAPIFY_API_KEY=
```

Notes:
- The browser key is only for map tiles. Geocoding and Places calls go through our server routes so the general key and caching stay under our control.
- Show "Powered by Geoapify" and OpenStreetMap attribution on the map.
- Use `@geoapify/geocoder-autocomplete` (or a custom combobox) for address search.

### Why not MapTiler / Google Maps in v1?
- **MapTiler free tier is non-commercial**; commercial use requires a paid plan.
- **Google Places API (New)** has better POI depth in India but needs billing and cost controls. Add it later behind the same `PlacesProvider` interface if needed.

### No API key needed
- **Browser geolocation** — user must tap a button first; handle permission denied/timeouts gracefully.
- **OSM Overpass** — free fallback for development only; do not rely on public Overpass in production.

### No reliable free rent API
Rent is the biggest driver of profitability. There is no dependable free rent API for Indian localities. Approach:
- Store curated rent bands for the pilot city in versioned config (sources documented).
- Always let the user edit monthly rent; if unknown, use the locality estimate but lower the confidence score.
- Do not scrape property portals.

### Optional later keys
```env
# v1.1 — saved reports + durable cache
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=      # server only

# v2 — better POI coverage behind provider adapter
GOOGLE_MAPS_API_KEY=            # server only, set billing caps

# v2 — reword explanations only; never generates scores/numbers
GEMINI_API_KEY=                 # server only
```
Add `.env.local` to `.gitignore`; commit only `.env.example`.

### Pilot-city data (manual, small)
Pick **one pilot city** (e.g. Bengaluru) and seed 20–40 localities with:
- Ward/locality population from Census/data.gov.in or open city datasets
- Manual rent bands from local listings/field visits
- Category unit economics (avg ticket, gross margin, staff, investment) validated with 3–5 local owners per category

Everything is stored in typed config files with a `source` and `asOf` field.

---

## 4. Scoring and profitability model

### Locality profile (from geo data + profile data)
- **Demand**: population/households, POI mix (residential, offices, colleges, hospitals, transit, markets), category-specific anchor relevance.
- **Competition**: count of same-category businesses within 500 m / 1 km / 3 km; quality-weighted if ratings/review counts are available.
- **Access**: road class nearby, transit stops, intersection density, general parking/access signals.
- **Cost**: rent estimate/user input, deposit, fit-out, working capital vs budget.
- **Fit**: match between locality character and category rules (e.g. café near colleges/offices, grocery near residential, pharmacy near clinics).

### Suitability score
- Five normalized factors (0–100): Demand, Competition gap, Access, Cost fit, Category fit.
- Category-specific weights, e.g.:

| Category | Demand | Competition | Access | Cost | Fit |
|---|---|---|---|---|---|
| Grocery/Kirana | 30 | 20 | 15 | 20 | 15 |
| Café/Bakery | 20 | 20 | 20 | 20 | 20 |
| Pharmacy | 25 | 20 | 20 | 15 | 20 |
| Salon/Gym/Repair | 25 | 20 | 15 | 20 | 20 |

- `score = Σ(weight × factor)`
- Verdict: **75+ Strong fit**, **55–74 Worth exploring**, **< 55 High risk**.
- **Confidence** (High/Medium/Low) is separate from score; it drops when rent is user-unknown, POI coverage is thin, or data is stale.
- Every result carries 2–4 plain-language reasons and "next validation steps".

### Profit projection
- `monthly revenue = customers/day × avg ticket × operating days`
- `monthly profit = revenue × gross margin − fixed costs (rent, staff, utilities, marketing, loan EMI)`
- `break-even customers/day = fixed costs ÷ (avg ticket × gross margin)`
- `payback months = initial investment ÷ monthly profit`
- Three scenarios: Conservative (×0.7 demand), Base (×1.0), Optimistic (×1.3).
- Show editable assumptions: rent, avg ticket, customers/day, investment. Recalculate instantly.
- Show **maximum affordable rent** for the category at that location — very actionable for a founder.

All category assumptions live in `src/lib/data/categories.ts`; city rent bands in `src/lib/data/benchmarks/`.

### Growth path
After real outcomes exist (user opened business / 6-month survival), collect opt-in feedback and calibrate weights or move to a learned model. Do not fake ML before then.

---

## 5. UI / visual direction

**Aadhaar-app-inspired: trustworthy, clean, card-based. Do not use the Aadhaar name/logo or imply government affiliation.**

### Color tokens
- Blue (primary): `#0B4F9C`, dark `#083A75`, tint `#EAF2FC`
- Gold (accent/highlights): `#C9971C`, tint `#FFF6DD`
- Green (positive): `#178A50`, tint `#E8F6EE`
- Orange (caution): `#D96B16`, tint `#FFF1E3`
- Red (risk): `#C93B3B`, tint `#FDEDED`
- Background `#F5F8FC`, surface `#FFFFFF`, text `#172033`, muted `#64748B`, border `#E2E8F0`
- Font: Plus Jakarta Sans (headings/UI) with system fallback; tabular numbers for money.
- 16–20 px card radius, subtle border + shadow, 8 px spacing grid.
- Use gold as accent/border, not small text on white (contrast). Pair every status color with an icon and label.

### Screens
1. **Landing** — white top bar with blue wordmark + gold accent; hero with one clear card: "Where are you planning to start?" with three location options; "How it works" 3-step strip.
2. **Locality + recommendations** — locality summary chips, map with pin/radius, ranked business cards (score ring, investment, profit range, confidence badge, top reason), budget filter. Sticky "Change location".
3. **Business assessment** — verdict banner, score + confidence, factor bars, map with competitor/anchor layers, scenario cards, charts, assumptions editor (bottom sheet on mobile), validation checklist.
4. **Optional compare** — 2–3 businesses side by side (v1.1).

### Smooth, light motion
- 150–240 ms ease-out for hovers, fades, step transitions; 400 ms chart draw once.
- CSS transitions first; Framer Motion only for step/page transitions if needed.
- Lazy-load map and charts with `next/dynamic`; skeleton placeholders.
- Respect `prefers-reduced-motion`; no parallax/particles/3D/constant animations.
- Mobile-first, touch targets ≥ 44 px, charts have text summaries for accessibility.

### Visualizations
1. **Map** — pin, 500 m/1 km/3 km ring, competitor pins, anchor pins, optional opportunity grid overlay (toggled).
2. **Score gauge** — overall suitability.
3. **Factor bars** — Demand, Competition gap, Access, Cost fit, Category fit.
4. **Competitor chart** — counts at 500 m/1 km/3 km vs category healthy range; rating mix when available.
5. **Investment breakdown** — stacked bar or donut (fit-out, equipment, deposit, working capital).
6. **12-month cumulative cash flow** — three scenario lines + break-even marker.
7. **Scenario cards** — customers/day, monthly revenue, monthly profit, payback.
8. **Sensitivity strip (v1.1)** — e.g. rent +20%, customers −20% impact.

---

## 6. Architecture and APIs

```
Browser (Next.js client)
  LocationPicker  ──► MapLibre + Geoapify style
  Recommendations / Assessment ──► Recharts
        │ fetch
Next.js Route Handlers (server)
  /api/location/search   → Geoapify Geocoding
  /api/location/reverse  → Geoapify Reverse Geocoding
  /api/analyze           → cached POIs → locality profile → scores (all categories)
  /api/assess            → selected category → factors → economics → scenarios
        │
  Scoring engine (pure TS, tested) ← category config + city benchmarks
        │
  Next data cache / Supabase cache (v1.1)
```

### Endpoints
| Method | Route | Input | Output |
|---|---|---|---|
| GET | `/api/location/search?q=` | query | address candidates `{lat, lng, label, city, postcode}` |
| GET | `/api/location/reverse?lat=&lng=` | coords | formatted address + locality fields |
| POST | `/api/analyze` | `{lat, lng, radiusM, budget?}` | locality profile + ranked category recommendations |
| POST | `/api/assess` | `{lat, lng, radiusM, categoryId, assumptions?}` | factors, verdict, competitors, economics, scenarios, confidence, reasons |

- Shareable URL state: `/analyze?lat=..&lng=..&radius=1000`; `/business/cafe?lat=..&lng=..&radius=1000`.
- Analyze returns scores for all categories in one call so recommendations don't trigger 10 separate assessments.
- Cache key: H3/geohash cell + radius bucket + provider/config version. TTL ~7 days for POIs. Coalesce in-flight requests and rate-limit public routes.
- Keep scoring code free of network/UI imports so it can be unit-tested and later moved to a worker.

### Suggested folder structure
```
src/
  app/
    page.tsx
    analyze/page.tsx
    business/[category]/page.tsx
    api/location/search/route.ts
    api/location/reverse/route.ts
    api/analyze/route.ts
    api/assess/route.ts
  components/
    layout/ location/ business/ charts/ ui/
  lib/
    geo/geoapify.ts
    geo/cache.ts
    geo/profile.ts
    data/categories.ts
    data/benchmarks/<city>.ts
    scoring/score.ts
    scoring/economics.ts
    scoring/confidence.ts
    scoring/explain.ts
    validation/schemas.ts
  types/
tests/
  scoring.test.ts
  economics.test.ts
.env.example
```

### Data shapes (initial)
- `CategoryConfig`: id, name, icon, investment, ticket, grossMarginPct, staffCount, daysPerMonth, weights, anchorPreferences, competitorCategories, defaultRadiusM, rentToRevenueMax.
- `LocalityProfile`: areaName, city, lat, lng, radiusM, poiCountsByGroup, anchors, characterTags, dataQuality.
- `Recommendation`: categoryId, score, verdict, confidence, estimatedInvestment, monthlyProfitRange, topReasons.
- `Assessment`: all recommendation fields + factors, competitors, assumptions, scenarios, breakEvenCustomers, maxAffordableRent, validationSteps, sources, generatedAt.

---

## 7. Build phases (MVP ≈ 8–12 focused days)

| Phase | Scope | Est. |
|---|---|---|
| **0. Setup** | Next.js + TS + Tailwind + shadcn init, design tokens, `/api/health`, `.env.example`, README, lint/test setup | 0.5–1 day |
| **1. Location UX** | Map + pin drag, "Use my location", address autocomplete, reverse geocode, radius switch, error/permission states, mobile layout | 1–2 days |
| **2. Data layer** | Geoapify server client, category mappings, POI normalization, locality-profile builder, caching, config + pilot-city seed data | 2–3 days |
| **3. Scoring engine** | Factor calculation, category weights, verdicts, confidence, economics + scenarios, explanations; Vitest coverage for key cases | 2–3 days |
| **4. Recommendations UI** | Locality snapshot, ranked cards, filters, score rings, map layers, loading/empty/error states | 1.5–2 days |
| **5. Assessment + charts** | Verdict banner, factor bars, competitor chart, investment breakdown, cash-flow projection, assumptions editor, validation steps | 2–3 days |
| **6. Polish + launch** | Motion, accessibility, mobile QA, Lighthouse, rate limits, deploy on Vercel, README/demo script | 1–2 days |

**v1.1+**: Supabase auth + saved reports, compare 2–3 businesses, durable cache, Google Places adapter, neighbourhood grid overlay, multilingual UI, feedback loop for calibration.

---

## 8. Guardrails

- **Accuracy**: show assumptions + sources + "last updated"; estimate ranges, not point predictions; minimum data threshold before showing high confidence.
- **Privacy**: ask for location only on explicit action; do not store raw coordinates unless the user saves a report; exclude coordinates from analytics.
- **Security**: server-only keys never exposed; validate all inputs with Zod; rate-limit `/api/*`; restrict browser map key by referrer; `.env.local` ignored.
- **Performance**: map and charts lazy-loaded; SVG charts; no heavy animation library beyond a tiny use case; keep map markers clustered.
- **Attribution/legal**: Geoapify + OpenStreetMap credit; no Aadhaar branding or government implication; financial disclaimer ("planning estimate, not financial advice").

---

## 9. Definition of done for MVP

- [ ] All three location methods work on mobile and desktop, with graceful failures.
- [ ] Analysis returns ranked recommendations for all 10 categories.
- [ ] Chosen business page shows verdict, confidence, factor bars, competitor map layers, investment breakdown, 3-scenario cash flow, break-even.
- [ ] Editing rent/ticket/customers/investment recalculates results immediately.
- [ ] Scoring and economics logic covered by unit tests; numbers reproducible.
- [ ] API keys not exposed in client bundle or repo; routes validated and rate-limited.
- [ ] Lighthouse mobile: Performance ≥ 90, Accessibility ≥ 95 (best effort).
- [ ] Deployed URL + README with setup steps and data-source notes.

---

## 10. Inputs needed before coding

1. **Pilot city** (default assumption if none given: Bengaluru).
2. Whether the app is India-only for v1 (assumed yes; INR formatting, `en-IN`).
3. Whether login/saved reports are needed at launch or can wait for v1.1.
