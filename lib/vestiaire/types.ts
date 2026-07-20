import { z } from "zod";

export const VestiaireItemSchema = z.object({
  // API returns numeric IDs; coerce to string for consistency
  id: z.union([z.string(), z.number()]).transform(String),
  name: z.string(),
  link: z.string(),
  brand: z
    .object({
      id: z.union([z.string(), z.number()]).transform(String),
      name: z.string(),
    })
    .optional(),
  price: z
    .object({
      cents: z.number(),
      currency: z.string(),
    })
    .optional(),
  discount: z.unknown().optional(),
  // API returns plain strings ("/produit/xxx.jpg"); normalize to {url} objects
  pictures: z
    .array(z.union([z.string(), z.object({ url: z.string() })]))
    .transform((pics) =>
      pics.map((p) => (typeof p === "string" ? { url: p } : p))
    )
    .optional(),
  seller: z
    .object({
      id: z.union([z.string(), z.number()]).transform(String).optional(),
      badge: z.string().optional(),
    })
    .optional(),
  // API returns either an array [{id, name}] or {originalId, all: [{id, name}]}
  colors: z
    .union([
      z.array(
        z.object({
          id: z.union([z.string(), z.number()]).transform(String),
          name: z.string(),
        })
      ),
      z
        .object({
          originalId: z.union([z.string(), z.number()]).optional(),
          all: z.array(
            z.object({
              id: z.union([z.string(), z.number()]).transform(String),
              name: z.string(),
            })
          ),
        })
        .transform((obj) => obj.all),
    ])
    .optional(),
  // API returns { id, label, types } — normalise to { name } for display
  size: z
    .object({
      id: z.union([z.string(), z.number()]).transform(String).optional(),
      name: z.string().optional(),
      label: z.string().optional(),
    })
    .transform((s) => ({ id: s.id, name: s.name ?? s.label }))
    .optional(),
  // API returns boolean or string depending on endpoint
  stock: z
    .union([z.string(), z.boolean()])
    .transform(String)
    .optional(),
  sold: z.boolean().optional(),
  dutyFree: z.boolean().optional(),
  // API uses `label` field, not `name`; normalise to `name` for internal use
  condition: z
    .object({
      id: z.union([z.string(), z.number()]).transform(String).optional(),
      name: z.string().optional(),
      label: z.string().optional(),
    })
    .transform((c) => ({ id: c.id, name: c.name ?? c.label }))
    .optional(),
  materialLvl0: z
    .object({
      id: z.union([z.string(), z.number()]).transform(String).optional(),
      name: z.string().optional(),
    })
    .optional(),
});

export type VestiaireItem = z.infer<typeof VestiaireItemSchema>;

export const VestiaireSearchResponseSchema = z.object({
  items: z.array(z.any()),
  paginationStats: z
    .object({
      totalHits: z.number(),
      offset: z.number(),
      limit: z.number(),
    })
    .optional(),
  facets: z.record(z.string(), z.any()).optional(),
});

export type VestiaireSearchResponse = z.infer<
  typeof VestiaireSearchResponseSchema
>;

export interface VestiaireSearchParams {
  brandIds?: string[];
  /** Filter on `categoryLvl1.id` */
  categoryIds?: string[];
  /** Filter on `categoryLvl2.id` */
  categoryLvl2Ids?: string[];
  colorIds?: string[];
  materialIds?: string[];
  sizeNames?: string[];
  q?: string;
  sold?: boolean;
  limit?: number;
  offset?: number;
  sortBy?: "relevance" | "price_asc" | "price_desc" | "recency";
  facetFields?: string[];
}

export const ExtractedFacetsSchema = z.object({
  brand: z.string(),
  category: z.string(),
  color: z.string(),
  material: z.string().optional(),
  retailPrice: z.number().optional(),
  gender: z.enum(["women", "men", "unisex"]).optional(),
  q: z.string().optional(),
  subtitle: z.string().optional(),
  tags: z.array(z.string()).optional(),
});

export type ExtractedFacets = z.infer<typeof ExtractedFacetsSchema>;

export function parseVestiaireItems(raw: unknown[]): VestiaireItem[] {
  return raw
    .map((item) => {
      const r = VestiaireItemSchema.safeParse(item);
      return r.success ? r.data : null;
    })
    .filter((item): item is VestiaireItem => item !== null);
}
