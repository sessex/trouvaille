import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { resolveAll } from "@/lib/vestiaire/resolvers";

// Query param schema — facets as JSON-encoded object
const QuerySchema = z.object({
  brand: z.string().min(1),
  category: z.string().min(1),
  color: z.string().min(1),
  material: z.string().optional(),
  q: z.string().optional(),
  gender: z.enum(["women", "men", "unisex"]).optional(),
  sizes: z
    .string()
    .optional()
    .transform((s) => (s ? s.split(",").filter(Boolean) : [])),
  allBrands: z
    .string()
    .optional()
    .transform((s) => s === "true"),
});

export async function GET(req: NextRequest) {
  const { searchParams } = req.nextUrl;

  const parsed = QuerySchema.safeParse({
    brand: searchParams.get("brand"),
    category: searchParams.get("category"),
    color: searchParams.get("color"),
    material: searchParams.get("material") ?? undefined,
    q: searchParams.get("q") ?? undefined,
    sizes: searchParams.get("sizes") ?? undefined,
    allBrands: searchParams.get("allBrands") ?? undefined,
  });

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid query params", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { brand, category, color, material, q, gender } = parsed.data;

  // Brand is resolved via q text search in the cascade (brand.id resolution requires
  // server-side Vestiaire requests which are blocked by Cloudflare WAF).
  let ids;
  try {
    ids = await resolveAll({ category, color, material, gender });
  } catch (err) {
    return NextResponse.json(
      { error: "Failed to resolve facet IDs", details: String(err) },
      { status: 502 }
    );
  }

  return NextResponse.json({
    resolvedIds: {
      brandIds: [],
      categoryIds: ids.categoryIds,
      categoryLvl2Ids: ids.categoryLvl2Ids,
      colorIds: ids.colorIds,
      materialIds: ids.materialIds,
    },
    // brand is passed separately so the cascade can inject it into q
    brand,
    q,
  });
}
