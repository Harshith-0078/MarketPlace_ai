import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { BusinessView, type RankedOption } from "@/components/BusinessView";
import { CATEGORY_MAP, isCategoryId } from "@/lib/data/categories";
import { analyzeProfile } from "@/lib/engine/engine";
import { getProfile } from "@/lib/engine/profile";
import { parseLocationParams, type SearchParamsRecord } from "@/lib/links";

interface BusinessPageProps {
  params: Promise<{ category: string }>;
  searchParams: Promise<SearchParamsRecord>;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ category: string }>;
}): Promise<Metadata> {
  const { category } = await params;
  if (!isCategoryId(category)) return { title: "Business assessment" };
  const config = CATEGORY_MAP[category];
  return {
    title: `${config.name} feasibility`,
    description: `${config.description} Check the opportunity score, break-even, rent ceiling and cashflow for a ${config.name.toLowerCase()} at your location.`,
  };
}

export default async function BusinessPage({
  params,
  searchParams,
}: BusinessPageProps) {
  const [{ category }, rawSearch] = await Promise.all([params, searchParams]);
  if (!isCategoryId(category)) notFound();

  const location = parseLocationParams(rawSearch);
  if (!location) redirect(`/?category=${category}#locate`);

  const profile = await getProfile(location);
  const analysis = analyzeProfile(profile);
  const config = CATEGORY_MAP[category];

  const ranked: RankedOption[] = analysis.assessments
    .filter((item) => item.categoryId !== category)
    .map((item) => ({
      categoryId: item.categoryId,
      score: item.score,
      verdict: item.verdict,
      verdictLabel: item.verdictLabel,
      monthlyProfit: item.monthly.profit,
    }));

  return <BusinessView profile={profile} category={config} ranked={ranked} />;
}
