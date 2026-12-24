import { distanceMeters } from "@/lib/geo";
import { nearestSeed } from "@/lib/engine/demo";
import { hasGeoapifyKey, reverseGeocode } from "@/lib/geoapify";
import { reverseQuerySchema } from "@/lib/validation";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const parsed = reverseQuerySchema.safeParse({
    lat: url.searchParams.get("lat"),
    lng: url.searchParams.get("lng"),
  });

  if (!parsed.success) {
    return Response.json(
      { error: "Provide valid lat and lng coordinates." },
      { status: 400 },
    );
  }

  const { lat, lng } = parsed.data;

  if (hasGeoapifyKey()) {
    try {
      const result = await reverseGeocode(lat, lng);
      if (result) {
        return Response.json({
          location: {
            name: result.name,
            city: result.city,
            label: result.label,
            lat,
            lng,
          },
          source: "geoapify",
        });
      }
    } catch (error) {
      console.error("Reverse geocoding failed:", error);
    }
  }

  const { seed, distance } = nearestSeed(lat, lng);
  let name = "Pinned location";
  let city = "";
  if (distance <= 3500) {
    name = seed.shortName;
    city = seed.city;
  } else if (distance <= 40_000) {
    city = seed.city;
  }

  return Response.json({
    location: {
      name,
      city,
      label: name === "Pinned location" ? "Pinned location" : `${name}, ${city}`,
      lat,
      lng,
    },
    source: "demo",
    mode: "demo",
    note:
      distanceMeters(lat, lng, seed.lat, seed.lng) <= 40_000
        ? "Demo mode uses curated Bengaluru sample data."
        : "Demo mode uses generic estimates outside the sample area.",
  });
}
