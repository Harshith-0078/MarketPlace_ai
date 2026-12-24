import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ExploreView } from "@/components/ExploreView";
import { analyzeProfile } from "@/lib/engine/engine";
import { getProfile } from "@/lib/engine/profile";
import { parseLocationParams, type SearchParamsRecord } from "@/lib/links";

export const metadata: Metadata = {
  title: "Explore a locality",
  description:
    "See which neighbourhood businesses suit a location, ranked by a transparent demand, competition, access, cost and fit score.",
};

export default async function ExplorePage({
  searchParams,
}: {
  searchParams: Promise<SearchParamsRecord>;
}) {
  const params = await searchParams;
  const location = parseLocationParams(params);
  if (!location) {
    redirect("/#locate");
  }

  const profile = await getProfile(location);
  const analysis = analyzeProfile(profile);

  return <ExploreView analysis={analysis} />;
}
