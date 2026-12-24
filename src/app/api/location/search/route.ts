import { searchSeeds } from "@/lib/engine/demo";
import {
  autocompleteAddress,
  hasGeoapifyKey,
  seedSuggestions,
} from "@/lib/geoapify";
import { searchQuerySchema } from "@/lib/validation";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const parsed = searchQuerySchema.safeParse({
    q: url.searchParams.get("q") ?? "",
  });

  if (!parsed.success) {
    return Response.json(
      { results: [], error: "Type at least one character to search." },
      { status: 400 },
    );
  }

  const query = parsed.data.q;
  const localSeeds = seedSuggestions(query, searchSeeds(query, 6));

  if (hasGeoapifyKey()) {
    try {
      const results = await autocompleteAddress(query, 6);
      if (results.length > 0) {
        return Response.json({ results, source: "geoapify" });
      }
    } catch (error) {
      console.error("Address search failed:", error);
    }
  }

  return Response.json({ results: localSeeds, source: "demo" });
}
