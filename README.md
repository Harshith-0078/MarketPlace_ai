# MarketPlace AI

**Find the right neighbourhood business for a location — and stress-test the numbers before you sign a lease.**

MarketPlace AI is a location-intelligence web app for small businesses in India. Pick a location by using your current position, searching an address, or dropping a pin on a map. The app profiles the catchment around that pin, scores 10 neighbourhood business categories on demand, competition, access, cost and fit, and then lets you edit the assumptions behind a chosen idea to see break-even, scenarios and 12-month cashflow.

It runs **without any API keys** in demo mode using a curated Bengaluru dataset. Add a free Geoapify key to switch on live address search, reverse geocoding, real place counts and Geoapify map tiles.

> MarketPlace AI is an independent planning tool. It is not financial advice, and it is not affiliated with any government body or payments authority.

---

## Features

- **Three ways to set a location:** current location (browser GPS), address/locality search, or pin on a Leaflet map.
- **Two radii of analysis:** 500 m, 1 km (default) and 3 km.
- **10 business categories:** Grocery / Kirana, Café, Bakery, Tea & Snacks, Pharmacy, Salon, Mobile Repair, Stationery & Print, Gym and Laundry.
- **Ranked recommendations:** every category is scored 0–100 against the same locality profile, with a transparent reason for the top pick and a full "other ideas" list.
- **Full scorecard for any idea:** five weighted factors with explanations, a plain-language verdict, and confidence / data-source labels.
- **Editable unit economics:** change monthly rent, average bill, customers per day and setup cost; every score, chart, scenario and verdict recalculates instantly.
- **Visualisations:** score rings, demand-factor bars, investment donut, monthly P&L, three demand scenarios, 12-month cashflow chart and interactive local maps.
- **Ground-truth checklist:** automated validation prompts based on your rent ceiling and break-even volume.
- **Demo mode:** fully usable with no keys and no sign-up.
- **Light, unobtrusive motion** with reduced-motion support.

---

## Quick start

Requires Node.js 20+ and npm.

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

No environment variables are needed to try the app — it will show **Demo mode** in the header and use curated sample data.

```bash
npm run build      # production build
npm run start      # serve the production build
npm run lint       # eslint
npm run typecheck  # tsc --noEmit
npm test           # vitest (engine tests)
```

---

## API key setup (optional, for live data)

The only external service used is **Geoapify**, which provides address search, reverse geocoding, place counts around a pin and (optionally) map tiles. Its free tier includes 3,000 credits per day and does not require a card.

1. Sign in at [https://myprojects.geoapify.com/](https://myprojects.geoapify.com/) and create a project.
2. Open **API Keys** and copy the project API key.
3. Copy `.env.example` to `.env.local` in the project root and add the key in both places:

   ```env
   GEOAPIFY_API_KEY=your_geoapify_key_here
   NEXT_PUBLIC_GEOAPIFY_API_KEY=your_geoapify_key_here
   ```

   - `GEOAPIFY_API_KEY` is used **server-side** for address search, reverse geocoding and place counts.
   - `NEXT_PUBLIC_GEOAPIFY_API_KEY` is exposed to the browser so maps can use Geoapify tiles. Without it, maps fall back to free OpenStreetMap tiles even if the server key is set.
4. Restart the dev or production server.

**Recommended for deployment:** in the Geoapify dashboard, restrict the browser key by HTTP referrer (your domain) so the `NEXT_PUBLIC_` key cannot be used elsewhere. `.env.local` is git-ignored.

If the live provider fails or times out, the server falls back to the demo dataset and logs the error, so the app stays usable.

### Live mode vs demo mode

| | Demo mode (no key) | Live mode (key set) |
| --- | --- | --- |
| Address search | 10 curated Bengaluru localities | Any address via Geoapify |
| Reverse geocoding | Returns "Pinned location" | Resolves the place name |
| Competitor & anchor counts | Curated per locality; generic model outside curated areas | Counted from OpenStreetMap places via Geoapify around the pin |
| Map tiles | OpenStreetMap | Geoapify (if `NEXT_PUBLIC_GEOAPIFY_API_KEY` is set) |
| Locality profile | Curated Bengaluru seeds | Live counts + estimated footfall, spending, density and rent index |

Demo-mode profiles for curated localities are marked **Medium confidence**; pins outside the curated set use a generic model marked **Low confidence**.

---

## How scoring works

All numbers come from a deterministic TypeScript engine (`src/lib/engine/`). No LLM is used to produce scores or financial figures.

### 1. Locality profile

For the chosen point and radius, the engine builds a profile containing:

- Counts of demand anchors: **transit, education, office, healthcare, market, leisure, residential**
- **Footfall index** (0–100), **purchasing power index** (0–100), **population density**, **access score** (0–100)
- **Archetype** (e.g. premium mixed-use, residential, commercial) and a **rent index** multiplier
- Direct **competitor counts** in three bands: 500 m, 1 km and 3 km

In live mode, anchor and competitor counts come from Geoapify places; population, footfall, spending, access and rent index are still planning estimates derived from the profile.

### 2. Five factor scores (each 0–100)

**Demand**
`0.45 × anchor score + 0.25 × footfall index + 0.15 × purchasing power + 0.15 × density score`
where anchor score weights each anchor type by the category's demand emphasis, and density score `= clamp(density per km² / 32,000 × 100, 0, 100)`. Sparse catchments (weighted total under 14) are rebased slightly so one nearby office does not read as zero demand.

**Competition gap**
`clamp(100 − 55 × pressure, 5, 100)` where `pressure = competitors in band / band capacity` and
`capacity = max(1, competition ceiling × band factor)` with band factors `0.3` (500 m), `1` (1 km) and `4.2` (3 km). Fewer competitors relative to the category's healthy ceiling means a higher score.

**Access**
The locality's access score directly.

**Cost fit**
`0.75 × margin score + 0.25 × payback score`, where
`margin score = clamp(net margin / (2 × target margin), 0, 1) × 100`, and when profit and investment are positive,
`payback score = clamp(1 − (payback months − 12) / 36, 0, 1) × 100`.

**Category fit**
`0.6 × anchor score + 0.4 × area affinity`, where area affinity is how well the category's target archetypes match the locality character.

### 3. Weighted score and verdict

Each category has its own factor weights (summing to 100):

`score = round( Σ factor score × weight / 100 )`, clamped to 0–100.

| Verdict | Rule | Colour |
| --- | --- | --- |
| **Strong fit** | score ≥ 70 **and** base-case monthly profit > 0 | Green |
| **Worth exploring** | score 55–69 **and** base-case monthly profit > 0 | Orange |
| **High risk** | anything else (including any loss-making base case) | Red |

The same colour thresholds apply to rings and bars: ≥ 70 green, ≥ 55 orange, otherwise red.

### 4. Unit economics

Inputs you can edit: **monthly rent**, **average bill (ticket)**, **customers per day**, **setup cost / investment**. Category defaults define days per month, gross margin, staff count and salary, utilities, marketing, other costs and a target net margin.

- `revenue = customers/day × ticket × days per month`
- `gross profit = revenue × gross margin %`; `variable costs = revenue − gross profit`
- `fixed costs = rent + staff + utilities + marketing + other`
- `monthly profit = revenue − variable costs − fixed costs`
- `break-even customers/day = fixed costs ÷ (ticket × gross margin % × days per month)`
- `maximum affordable rent = gross profit − non-rent fixed costs`
- `payback months = investment ÷ monthly profit` (only when profit > 0)
- `margin of safety = (customers/day − break-even customers) ÷ customers/day` (0 when customers/day is 0)

Scenarios apply demand multipliers of **0.7× (conservative)**, **1.0× (base)** and **1.3× (optimistic)** to customers per day. Cashflow is cumulative monthly profit minus the full setup investment, starting at month 0 (`−investment`) and running to month 12.

---

## Data, attribution and limits

- **Maps:** [Leaflet](https://leafletjs.com/) with tiles from [Geoapify](https://www.geoapify.com/) when `NEXT_PUBLIC_GEOAPIFY_API_KEY` is configured, otherwise [OpenStreetMap](https://www.openstreetmap.org/copyright) tiles. Map data © OpenStreetMap contributors.
- **Places:** live search, reverse geocoding and place counts are provided by Geoapify from OpenStreetMap data.
- **Demo dataset:** curated sample profiles for 10 Bengaluru localities (Indiranagar, Koramangala, HSR Layout, Jayanagar, Whitefield, Yelahanka and others) plus a generic fallback for any other pin.
- **Planning estimates:** rent, population, density, footfall, spending and access indices are estimates. Competitor counts from map data are a snapshot of what is mapped, not a census of every shop. Coverage can be sparse in some areas.
- **Not advice:** scores, verdicts and projections are illustrative planning estimates, not financial, legal or investment advice or a guarantee of returns. Validate rent, footfall, competition and licensing on the ground before committing money.

---

## Project structure

```text
src/
├── app/
│   ├── page.tsx                     Landing page: location picker, steps, categories
│   ├── explore/page.tsx             Ranked recommendations for a location
│   ├── business/[category]/page.tsx Full scorecard and stress-test for one idea
│   ├── api/
│   │   ├── location/search/         Address search (Geoapify or demo)
│   │   ├── location/reverse/        Reverse geocoding (Geoapify or demo)
│   │   ├── analyze/                 Rank all 10 categories for a point
│   │   └── assess/                  Score one category with custom assumptions
│   ├── globals.css                  "High Street Ledger" design system
│   ├── layout.tsx                   Fonts, metadata, header/footer shell
│   └── not-found.tsx
├── components/                      LocationPicker, ExploreView, BusinessView, maps, charts
└── lib/
    ├── data/                        categories.ts, seeds.ts, popular.ts
    ├── engine/                      engine.ts (scoring + economics), demo.ts, profile.ts
    ├── geoapify.ts                  Live provider integration
    ├── geo.ts, format.ts, links.ts, validation.ts, types.ts
```

### API routes

| Route | Method | Purpose |
| --- | --- | --- |
| `/api/location/search?q=` | GET | Address / locality suggestions |
| `/api/location/reverse?lat=&lng=` | GET | Name a point from coordinates |
| `/api/analyze` | POST | Locality profile + all 10 assessments. JSON body: `{ lat, lng, radiusM?, name?, city? }` |
| `/api/assess` | POST | One category with optional custom assumptions. JSON body: `{ categoryId, lat, lng, radiusM?, name?, city?, assumptions?: { rent?, ticket?, customersPerDay?, investment? } }` |

---

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start Next.js in development |
| `npm run build` | Production build |
| `npm run start` | Serve the production build |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript check (`tsc --noEmit`) |
| `npm test` | Vitest engine tests |

---

## Tech stack

Next.js 16 (App Router) · React 19 · TypeScript · Tailwind CSS v4 · Leaflet / react-leaflet · Recharts · Zod · Vitest · lucide-react.
