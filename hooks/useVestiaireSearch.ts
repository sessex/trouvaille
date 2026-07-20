"use client";

import { useState, useEffect, useRef } from "react";
import type { VestiaireItem } from "@/lib/vestiaire/types";
import { VestiaireSearchResponseSchema, parseVestiaireItems } from "@/lib/vestiaire/types";
import { VESTIAIRE_SEARCH_URL, buildSearchBody } from "@/lib/vestiaire/search-body";
import { runRelaxationCascade } from "@/lib/matcher/relax";
import { sortByScore } from "@/lib/matcher/rank";
import type { SearchFn } from "@/lib/matcher/relax";

export interface SearchFacets {
  brand: string;
  category: string;
  color: string;
  material?: string;
  q?: string;
  gender?: "women" | "men" | "unisex";
  allBrands?: boolean;
  retailPrice?: number;
}

export interface SearchState {
  items: VestiaireItem[];
  soldItems: VestiaireItem[];
  strictCount: number;
  closeCount: number;
  activeCount: number;
  loading: boolean;
  error: string | null;
}

// ─── Browser-side Vestiaire search ───────────────────────────────────────────

function postSearch(body: object, signal: AbortSignal): Promise<Response> {
  return fetch(VESTIAIRE_SEARCH_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      "x-usecase": "plpStandard",
    },
    body: JSON.stringify(body),
    credentials: "omit",
    signal,
  });
}

const searchFn: SearchFn = async (params, signal) => {
  const baseParams = {
    brandIds: params.brandIds,
    categoryIds: params.categoryIds,
    categoryLvl2Ids: params.categoryLvl2Ids,
    colorIds: params.colorIds,
    materialIds: params.materialIds,
    q: params.q,
    limit: 60,
  };

  // Two dedicated requests — active and sold are mutually exclusive scopes.
  // Sold items need their own call so active listings never crowd them out.
  const [activeRes, soldRes] = await Promise.all([
    postSearch(buildSearchBody({ ...baseParams, sold: false }), signal),
    postSearch(buildSearchBody({ ...baseParams, sold: true, sortBy: "recency" }), signal),
  ]);

  if (!activeRes.ok) throw new Error(`Vestiaire search failed: ${activeRes.status}`);

  const activeParsed = VestiaireSearchResponseSchema.safeParse(await activeRes.json());
  if (!activeParsed.success) throw new Error("Vestiaire response parse error");

  const activeItems = parseVestiaireItems(activeParsed.data.items ?? []);

  let soldItems: VestiaireItem[] = [];
  if (soldRes.ok) {
    const soldParsed = VestiaireSearchResponseSchema.safeParse(await soldRes.json());
    if (soldParsed.success) {
      soldItems = parseVestiaireItems(soldParsed.data.items ?? []).filter(
        (item) => (item.price?.cents ?? 0) > 0
      );
    }
  }

  return {
    items: activeItems,
    soldItems,
    totalHits: activeParsed.data.paginationStats?.totalHits ?? activeItems.length,
  };
};

// ─── Hook ─────────────────────────────────────────────────────────────────────

export function useVestiaireSearch(facets: SearchFacets | null): SearchState {
  const [state, setState] = useState<SearchState>({
    items: [],
    soldItems: [],
    strictCount: 0,
    closeCount: 0,
    activeCount: 0,
    loading: false,
    error: null,
  });

  const abortRef = useRef<AbortController | null>(null);

  // Stable serialized key to avoid re-running on object identity changes
  const facetsKey = facets ? JSON.stringify(facets) : null;

  useEffect(() => {
    if (!facetsKey || !facets) return;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    const loadingTimer = setTimeout(
      () => setState((s) => ({ ...s, loading: true, error: null })),
      0
    );

    async function run() {
      // Step 1: resolve facet names → Vestiaire IDs (server-side, uses seed tables)
      const params = new URLSearchParams({
        brand: facets!.brand,
        category: facets!.category,
        color: facets!.color,
        ...(facets!.material ? { material: facets!.material } : {}),
        ...(facets!.q ? { q: facets!.q } : {}),
        ...(facets!.gender ? { gender: facets!.gender } : {}),
        ...(facets!.allBrands ? { allBrands: "true" } : {}),
      });

      const resolveRes = await fetch(`/api/match?${params}`, {
        signal: controller.signal,
      });
      if (!resolveRes.ok) {
        throw new Error(`Failed to resolve IDs: ${resolveRes.status}`);
      }
      const { resolvedIds: rawIds, brand: resolvedBrand, q } = await resolveRes.json();
      // Ensure categoryLvl2Ids is always present (older cached responses may lack it)
      const resolvedIds = { categoryLvl2Ids: [], ...rawIds };

      // Step 2: run relaxation cascade browser-side (avoids Cloudflare blocking Vercel IPs)
      const { strictItems, closeItems, activeCount, soldItems } =
        await runRelaxationCascade(
          resolvedIds,
          q,
          facets!.allBrands ?? false,
          searchFn,
          controller.signal,
          resolvedBrand ?? facets!.brand
        );

      // Step 3: rank within each tier — brand match first, then by value score
      const retailPrice = facets!.retailPrice;
      const brand = facets!.brand;
      const strictSorted = sortByScore(strictItems, retailPrice, brand);
      const closeSorted = sortByScore(closeItems, retailPrice, brand);

      setState({
        items: [...strictSorted, ...closeSorted],
        soldItems,
        strictCount: strictSorted.length,
        closeCount: closeSorted.length,
        activeCount,
        loading: false,
        error: null,
      });
    }

    run().catch((err) => {
      if (err.name === "AbortError") return;
      setState((s) => ({ ...s, loading: false, error: err.message }));
    });

    return () => {
      clearTimeout(loadingTimer);
      controller.abort();
    };
  }, [facetsKey]); // eslint-disable-line react-hooks/exhaustive-deps

  return state;
}
