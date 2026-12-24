import { isCategoryId } from "@/lib/data/categories";
import { assessBusiness } from "@/lib/engine/engine";
import { getProfile } from "@/lib/engine/profile";
import { assessRequestSchema } from "@/lib/validation";

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = assessRequestSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      {
        error: "Invalid request.",
        issues: parsed.error.issues.map((issue) => issue.message),
      },
      { status: 400 },
    );
  }

  const { categoryId } = parsed.data;
  if (!isCategoryId(categoryId)) {
    return Response.json({ error: "Unknown business category." }, { status: 400 });
  }

  try {
    const profile = await getProfile(parsed.data);
    const assessment = assessBusiness(
      profile,
      categoryId,
      parsed.data.assumptions,
    );
    return Response.json(
      { profile, assessment },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Assess failed:", error);
    return Response.json(
      { error: "Could not assess this business right now. Please try again." },
      { status: 500 },
    );
  }
}
