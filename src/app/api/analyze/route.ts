import { analyzeProfile } from "@/lib/engine/engine";
import { getProfile } from "@/lib/engine/profile";
import { analyzeRequestSchema } from "@/lib/validation";

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = analyzeRequestSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      {
        error: "Invalid location. Provide lat, lng and an optional radius.",
        issues: parsed.error.issues.map((issue) => issue.message),
      },
      { status: 400 },
    );
  }

  try {
    const profile = await getProfile(parsed.data);
    const analysis = analyzeProfile(profile);
    return Response.json(analysis, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    console.error("Analyze failed:", error);
    return Response.json(
      { error: "Could not analyse this location right now. Please try again." },
      { status: 500 },
    );
  }
}
