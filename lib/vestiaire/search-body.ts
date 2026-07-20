/**
 * Client-safe utilities for building Vestiaire search request bodies.
 * No Node.js APIs, no process.env — safe to import in browser hooks.
 */

import type { VestiaireSearchParams } from "./types";

export const VESTIAIRE_SEARCH_URL =
  "https://search.vestiairecollective.com/v1/product/search";

export const VESTIAIRE_FIELDS = [
  "name",
  "brand",
  "price",
  "discount",
  "link",
  "pictures",
  "seller",
  "colors",
  "size",
  "stock",
  "sold",
  "dutyFree",
  "condition",
  "materialLvl0",
];

export function buildSearchBody(params: VestiaireSearchParams) {
  const filters: Record<string, string[]> = {};

  if (params.brandIds?.length) filters["brand.id"] = params.brandIds;
  if (params.categoryIds?.length) filters["categoryLvl1.id"] = params.categoryIds;
  if (params.categoryLvl2Ids?.length) filters["categoryLvl2.id"] = params.categoryLvl2Ids;
  if (params.colorIds?.length) filters["color.id"] = params.colorIds;
  if (params.materialIds?.length) filters["materialLvl0.id"] = params.materialIds;
  if (params.sold != null) filters["sold"] = [params.sold ? "1" : "0"];

  return {
    pagination: {
      offset: params.offset ?? 0,
      limit: params.limit ?? 60,
    },
    fields: VESTIAIRE_FIELDS,
    ...(params.q ? { q: params.q } : {}),
    sortBy: params.sortBy ?? "relevance",
    filters,
    locale: {
      country: "US",
      currency: "USD",
      language: "us",
      sizeType: "US",
    },
    facets: {
      fields: params.facetFields ?? [
        "brand",
        "color",
        "materialLvl0",
        "categoryLvl1",
      ],
      stats: ["price"],
    },
  };
}
