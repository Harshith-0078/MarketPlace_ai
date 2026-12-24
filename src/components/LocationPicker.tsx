"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import {
  CircleExclamationPoint,
  Crosshair,
  Info,
  LoaderCircle,
  LocateFixed,
  MapPin,
  Navigation,
  Search,
  X,
} from "lucide-react";
import { CATEGORY_MAP } from "@/lib/data/categories";
import { POPULAR_PLACES } from "@/lib/data/popular";
import { businessHref, exploreHref } from "@/lib/links";
import type { CategoryId, LocationSuggestion } from "@/lib/types";
import { cx } from "@/lib/format";
import { CategoryIcon } from "./Icons";
import { MapView } from "./MapView";

type PickerTab = "gps" | "search" | "pin";

interface LocationPickerProps {
  pendingCategory?: CategoryId;
  demoMode?: boolean;
}

const PIN_DEFAULT_CENTER = { lat: 12.9716, lng: 77.5946 };

const TABS: { id: PickerTab; label: string; icon: typeof LocateFixed }[] = [
  { id: "gps", label: "Near me", icon: LocateFixed },
  { id: "search", label: "Search", icon: Search },
  { id: "pin", label: "Pin map", icon: MapPin },
];

interface SearchResponse {
  results?: LocationSuggestion[];
  source?: "geoapify" | "demo";
  error?: string;
}

interface ReverseResponse {
  location?: { name?: string; city?: string; label?: string };
  source?: "geoapify" | "demo";
}

export function LocationPicker({
  pendingCategory,
  demoMode = true,
}: LocationPickerProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [tab, setTab] = useState<PickerTab>("search");

  // ----- navigation -------------------------------------------------------
  const go = useCallback(
    (loc: { lat: number; lng: number; name?: string; city?: string }) => {
      const payload = { ...loc, radiusM: 1000 };
      const href = pendingCategory
        ? businessHref(pendingCategory, payload)
        : exploreHref(payload);
      startTransition(() => {
        router.push(href);
      });
    },
    [pendingCategory, router],
  );

  // ----- address search ---------------------------------------------------
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<LocationSuggestion[]>([]);
  const [searchState, setSearchState] = useState<
    "idle" | "loading" | "done" | "error"
  >("idle");
  const [searchSource, setSearchSource] = useState<"geoapify" | "demo" | null>(
    null,
  );
  const [open, setOpen] = useState(false);
  const [highlighted, setHighlighted] = useState(0);
  const searchBoxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      const reset = window.setTimeout(() => {
        setResults([]);
        setSearchState("idle");
        setSearchSource(null);
        setOpen(false);
      }, 0);
      return () => window.clearTimeout(reset);
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setSearchState("loading");
      try {
        const res = await fetch(
          `/api/location/search?q=${encodeURIComponent(trimmed)}`,
          { signal: controller.signal },
        );
        const json = (await res.json()) as SearchResponse;
        if (controller.signal.aborted) return;
        if (!res.ok) throw new Error(json.error ?? "Search failed");
        setResults(json.results ?? []);
        setSearchSource(json.source ?? "demo");
        setHighlighted(0);
        setSearchState("done");
        setOpen(true);
      } catch (error) {
        if ((error as Error).name === "AbortError") return;
        setResults([]);
        setSearchSource(null);
        setSearchState("error");
        setOpen(true);
      }
    }, 260);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  useEffect(() => {
    function onPointerDown(event: PointerEvent) {
      if (
        searchBoxRef.current &&
        !searchBoxRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    }
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, []);

  function chooseSuggestion(suggestion: LocationSuggestion) {
    setOpen(false);
    go({
      lat: suggestion.lat,
      lng: suggestion.lng,
      name: suggestion.name,
      city: suggestion.city,
    });
  }

  function onSearchKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (results.length > 0) {
        setOpen(true);
        setHighlighted((value) => (value + 1) % results.length);
      }
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      if (results.length > 0) {
        setOpen(true);
        setHighlighted(
          (value) => (value - 1 + results.length) % results.length,
        );
      }
    } else if (event.key === "Enter") {
      if (open && results[highlighted]) {
        event.preventDefault();
        chooseSuggestion(results[highlighted]);
      }
    } else if (event.key === "Escape") {
      setOpen(false);
    }
  }

  // ----- current location -------------------------------------------------
  const [gpsState, setGpsState] = useState<"idle" | "locating" | "resolving">(
    "idle",
  );
  const [gpsMessage, setGpsMessage] = useState<{
    tone: "error" | "info";
    text: string;
  } | null>(null);

  function useCurrentLocation() {
    setGpsMessage(null);
    if (typeof window !== "undefined" && window.isSecureContext === false) {
      setGpsMessage({
        tone: "error",
        text: "Browsers only share location on HTTPS or localhost. Search your area or drop a pin on the map instead.",
      });
      return;
    }
    if (!("geolocation" in navigator)) {
      setGpsMessage({
        tone: "error",
        text: "This browser does not support location access. Search your area or drop a pin instead.",
      });
      return;
    }

    setGpsState("locating");
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const lat = position.coords.latitude;
        const lng = position.coords.longitude;
        setGpsState("resolving");
        let name: string | undefined;
        let city: string | undefined;
        try {
          const res = await fetch(
            `/api/location/reverse?lat=${lat.toFixed(6)}&lng=${lng.toFixed(6)}`,
          );
          if (res.ok) {
            const json = (await res.json()) as ReverseResponse;
            const resolvedName = json.location?.name?.trim();
            if (resolvedName && !/^pinned location$/i.test(resolvedName)) {
              name = resolvedName;
            }
            city = json.location?.city?.trim() || undefined;
          }
        } catch {
          // Reverse geocoding is best-effort; coordinates alone are enough.
        }
        setGpsState("idle");
        go({ lat, lng, name, city });
      },
      (error) => {
        setGpsState("idle");
        const text =
          error.code === error.PERMISSION_DENIED
            ? "Location access was blocked. Allow location for this site in your browser settings, or search / pin your area instead."
            : error.code === error.TIMEOUT
              ? "Finding your location took too long. Try again, or search / pin your area instead."
              : "We couldn't determine your location right now. Try again, or search / pin your area instead.";
        setGpsMessage({ tone: "error", text });
      },
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 60_000 },
    );
  }

  // ----- pin on map -------------------------------------------------------
  const [pinned, setPinned] = useState<{ lat: number; lng: number } | null>(
    null,
  );
  const [pinName, setPinName] = useState<string | null>(null);
  const [pinCity, setPinCity] = useState<string | null>(null);
  const [pinState, setPinState] = useState<"idle" | "resolving">("idle");
  const pinSeq = useRef(0);
  const pinTimer = useRef<number | null>(null);
  const pinAbort = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      if (pinTimer.current) window.clearTimeout(pinTimer.current);
      pinAbort.current?.abort();
    };
  }, []);

  const handlePick = useCallback((rawLat: number, rawLng: number) => {
    const lat = Math.round(rawLat * 1_000_000) / 1_000_000;
    const lng = Math.round(rawLng * 1_000_000) / 1_000_000;
    setPinned({ lat, lng });
    setPinName(null);
    setPinCity(null);
    setPinState("resolving");

    const seq = pinSeq.current + 1;
    pinSeq.current = seq;
    if (pinTimer.current) window.clearTimeout(pinTimer.current);
    pinAbort.current?.abort();

    pinTimer.current = window.setTimeout(async () => {
      const controller = new AbortController();
      pinAbort.current = controller;
      try {
        const res = await fetch(
          `/api/location/reverse?lat=${lat.toFixed(6)}&lng=${lng.toFixed(6)}`,
          { signal: controller.signal },
        );
        if (!res.ok) throw new Error("Reverse geocode failed");
        const json = (await res.json()) as ReverseResponse;
        if (seq !== pinSeq.current) return;
        const name = json.location?.name?.trim();
        const city = json.location?.city?.trim();
        if (name && !/^pinned location$/i.test(name)) setPinName(name);
        if (city) setPinCity(city);
      } catch {
        // Keep coordinates as the label.
      } finally {
        if (seq === pinSeq.current) setPinState("idle");
      }
    }, 420);
  }, []);

  function confirmPin() {
    if (!pinned) return;
    go({
      lat: pinned.lat,
      lng: pinned.lng,
      name: pinName ?? "Pinned location",
      city: pinCity ?? undefined,
    });
  }

  // ----- render -----------------------------------------------------------
  const category = pendingCategory ? CATEGORY_MAP[pendingCategory] : null;
  const pinLabel = pinName
    ? `${pinName}${pinCity ? `, ${pinCity}` : ""}`
    : pinState === "resolving"
      ? "Looking up this spot…"
      : "Pinned location";
  const busy = isPending;

  function onTabKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    const index = TABS.findIndex((item) => item.id === tab);
    const next =
      event.key === "ArrowRight"
        ? (index + 1) % TABS.length
        : (index - 1 + TABS.length) % TABS.length;
    setTab(TABS[next].id);
  }

  return (
    <div className="location-card" aria-busy={busy}>
      {busy ? (
        <div className="loading-overlay location-card-overlay" role="status">
          <span className="loading-pill">
            <LoaderCircle size={15} className="spin" aria-hidden="true" />
            Analysing this location…
          </span>
        </div>
      ) : null}

      {category ? (
        <div className="picker-context">
          <CategoryIcon id={category.id} accent={category.accent} size="sm" />
          <div className="picker-context-copy">
            <strong>Assessing a {category.name}?</strong>
            <span>Pick a location and we&apos;ll open its scorecard directly.</span>
          </div>
          <Link
            href="/#locate"
            className="picker-context-clear"
            aria-label="Clear selected business"
          >
            <X size={15} aria-hidden="true" />
          </Link>
        </div>
      ) : null}

      <div className="location-card-top">
        <div className="location-card-title">
          <span className="location-card-icon" aria-hidden="true">
            <MapPin size={18} />
          </span>
          Where are you planning?
        </div>
      </div>

      <div
        className="location-tabs"
        role="tablist"
        aria-label="Choose how to set your location"
        onKeyDown={onTabKeyDown}
      >
        {TABS.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              id={`loc-tab-${item.id}`}
              aria-selected={active}
              aria-controls={`loc-panel-${item.id}`}
              tabIndex={active ? 0 : -1}
              className={cx("location-tab", active && "active")}
              onClick={() => setTab(item.id)}
            >
              <Icon size={15} aria-hidden="true" />
              {item.label}
            </button>
          );
        })}
      </div>

      <div className="location-panel">
        {/* ---------------- Current location ---------------- */}
        {tab === "gps" ? (
          <div
            id="loc-panel-gps"
            role="tabpanel"
            aria-labelledby="loc-tab-gps"
            className="gps-panel fade"
          >
            <div className="gps-icon" aria-hidden="true">
              {gpsState === "idle" ? (
                <Crosshair size={26} />
              ) : (
                <LoaderCircle size={26} className="spin" />
              )}
            </div>
            <h3>
              {gpsState === "locating"
                ? "Finding your location…"
                : gpsState === "resolving"
                  ? "Naming your neighbourhood…"
                  : "Use your current location"}
            </h3>
            <p>
              {demoMode
                ? "We read your coordinates once to find the nearest area. In demo mode, the 10 curated Bengaluru localities have hand-tuned data; other locations use a generic model."
                : "We read your coordinates once to look up the locality around you. Nothing is stored."}
            </p>
            <button
              type="button"
              className="btn btn-primary"
              onClick={useCurrentLocation}
              disabled={gpsState !== "idle" || busy}
            >
              {gpsState === "idle" ? (
                <Navigation size={16} aria-hidden="true" />
              ) : (
                <LoaderCircle size={16} className="spin" aria-hidden="true" />
              )}
              {gpsState === "idle" ? "Use my current location" : "Locating…"}
            </button>
            {gpsMessage ? (
              <div
                className={cx(
                  "location-message",
                  gpsMessage.tone === "info" && "info",
                )}
                role="alert"
              >
                <CircleExclamationPoint size={15} aria-hidden="true" style={{ flex: "none", marginTop: 1 }} />
                <span>{gpsMessage.text}</span>
              </div>
            ) : (
              <div className="gps-privacy">
                <Info size={13} aria-hidden="true" />
                Your browser will ask for permission first.
              </div>
            )}
          </div>
        ) : null}

        {/* ---------------- Search ---------------- */}
        {tab === "search" ? (
          <div
            id="loc-panel-search"
            role="tabpanel"
            aria-labelledby="loc-tab-search"
            className="fade"
          >
            <div className="search-box" ref={searchBoxRef}>
              <div className="search-input-wrap">
                <Search size={18} aria-hidden="true" />
                <input
                  className="search-input"
                  type="text"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  onFocus={() => {
                    if (results.length > 0 || searchState === "error") {
                      setOpen(true);
                    }
                  }}
                  onKeyDown={onSearchKeyDown}
                  placeholder="Type a locality, street or landmark"
                  aria-label="Search for an address or locality"
                  role="combobox"
                  aria-expanded={open}
                  aria-controls="location-suggestions"
                  aria-autocomplete="list"
                  aria-activedescendant={
                    open && results[highlighted]
                      ? `location-suggestion-${highlighted}`
                      : undefined
                  }
                  autoComplete="off"
                  spellCheck={false}
                />
                {searchState === "loading" ? (
                  <span className="search-spinner" aria-hidden="true">
                    <LoaderCircle size={17} className="spin" />
                  </span>
                ) : query ? (
                  <button
                    type="button"
                    className="search-clear"
                    aria-label="Clear search"
                    onClick={() => {
                      setQuery("");
                      setOpen(false);
                    }}
                  >
                    <X size={15} />
                  </button>
                ) : null}
              </div>

              {open ? (
                <div
                  id="location-suggestions"
                  className="suggestions"
                  role="listbox"
                  aria-label="Location suggestions"
                >
                  {searchState === "error" ? (
                    <div className="suggestions-empty">
                      <strong>Search is not reachable right now.</strong>
                      <span>
                        Check your connection, or{" "}
                        <button
                          type="button"
                          className="inline-link"
                          onClick={() => setTab("pin")}
                        >
                          drop a pin on the map
                        </button>
                        .
                      </span>
                    </div>
                  ) : results.length > 0 ? (
                    <>
                      {results.map((suggestion, index) => (
                        <button
                          key={suggestion.id}
                          id={`location-suggestion-${index}`}
                          type="button"
                          role="option"
                          aria-selected={index === highlighted}
                          className={cx(
                            "suggestion",
                            index === highlighted && "highlighted",
                          )}
                          onMouseEnter={() => setHighlighted(index)}
                          onClick={() => chooseSuggestion(suggestion)}
                        >
                          <span className="suggestion-icon" aria-hidden="true">
                            <MapPin size={16} />
                          </span>
                          <span className="suggestion-copy">
                            <span className="suggestion-name">
                              {suggestion.name}
                            </span>
                            <span className="suggestion-label">
                              {suggestion.label}
                            </span>
                          </span>
                        </button>
                      ))}
                      <div className="suggestions-foot">
                        {searchSource === "geoapify"
                          ? "Live address search · Geoapify"
                          : "Demo localities · add GEOAPIFY_API_KEY for any Indian address"}
                      </div>
                    </>
                  ) : searchState === "done" ? (
                    <div className="suggestions-empty">
                      <strong>No matches for “{query.trim()}”.</strong>
                      <span>
                        Try a locality name, or{" "}
                        <button
                          type="button"
                          className="inline-link"
                          onClick={() => setTab("pin")}
                        >
                          drop a pin on the map
                        </button>
                        .
                      </span>
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>

            <p className="search-helper">
              {demoMode
                ? "Demo mode searches 10 curated Bengaluru localities. Add a free Geoapify key to search any address in India."
                : "Start typing an area, street or landmark. Pick a suggestion to analyse it."}
            </p>
          </div>
        ) : null}

        {/* ---------------- Pin on map ---------------- */}
        {tab === "pin" ? (
          <div
            id="loc-panel-pin"
            role="tabpanel"
            aria-labelledby="loc-tab-pin"
            className="fade"
          >
            <div className="pick-map">
              <MapView
                mode="picker"
                center={pinned ?? PIN_DEFAULT_CENTER}
                picked={pinned}
                onPick={handlePick}
                radiusM={1000}
              />
            </div>
            <div className="pick-helper">
              <Info size={14} aria-hidden="true" style={{ flex: "none", marginTop: 2 }} />
              <span>
                Tap anywhere on the map to drop a pin — drag it to fine-tune.
                We analyse a 1 km radius around it; you can change that on the
                next screen.
              </span>
            </div>
            <div className="pin-confirm">
              <div className="pin-status">
                <span className="pin-status-label">{pinLabel}</span>
                {pinned ? (
                  <span className="pin-coords tabular">
                    {pinned.lat.toFixed(5)}, {pinned.lng.toFixed(5)}
                  </span>
                ) : (
                  <span className="pin-coords">
                    No pin yet — tap the map to place one.
                  </span>
                )}
              </div>
              <button
                type="button"
                className="btn btn-primary"
                onClick={confirmPin}
                disabled={!pinned || busy}
              >
                {busy ? (
                  <LoaderCircle size={16} className="spin" aria-hidden="true" />
                ) : (
                  <Crosshair size={16} aria-hidden="true" />
                )}
                Analyse this spot
              </button>
            </div>
          </div>
        ) : null}
      </div>

      <div className="quick-places">
        <span className="quick-label">Popular in Bengaluru</span>
        {POPULAR_PLACES.map((place) => (
          <button
            key={place.name}
            type="button"
            className="quick-chip"
            disabled={busy}
            onClick={() =>
              go({
                lat: place.lat,
                lng: place.lng,
                name: place.name,
                city: place.city,
              })
            }
          >
            {place.name}
          </button>
        ))}
      </div>
    </div>
  );
}
