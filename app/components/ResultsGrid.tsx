"use client";

import { useState, useEffect, useMemo } from "react";
import { useVestiaireSearch } from "@/hooks/useVestiaireSearch";
import type { VestiaireItem, ExtractedFacets } from "@/lib/vestiaire/types";
import type { SearchOpts } from "./SearchForm";
import { ResultCard } from "./ResultCard";
import { DetailPanel } from "./DetailPanel";
import { FilterBar, type FilterOption } from "./FilterBar";

interface ResultsGridProps {
  facets: ExtractedFacets;
  opts: SearchOpts;
  onScrollChange?: (scrolled: boolean) => void;
}

function ProgressBar({ loading, done }: { loading: boolean; done: boolean }) {
  const [pct, setPct] = useState(0);
  const [exiting, setExiting] = useState(false);
  const [gone, setGone] = useState(false);

  useEffect(() => {
    if (!loading && !done) {
      const t = setTimeout(() => {
        setPct(0);
        setExiting(false);
        setGone(false);
      }, 0);
      return () => clearTimeout(t);
    }
    if (done) {
      // Fill to 100%, then begin collapse
      const t0 = setTimeout(() => setPct(100), 0);
      const t1 = setTimeout(() => setExiting(true), 550);
      const t2 = setTimeout(() => setGone(true), 980);
      return () => {
        clearTimeout(t0);
        clearTimeout(t1);
        clearTimeout(t2);
      };
    }
    // Loading stagger
    const t0 = setTimeout(() => setPct(15), 0);
    const t1 = setTimeout(() => setPct(45), 600);
    const t2 = setTimeout(() => setPct(70), 2000);
    const t3 = setTimeout(() => setPct(85), 4500);
    return () => {
      clearTimeout(t0);
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
  }, [loading, done]);

  if ((!loading && !done) || gone) return null;

  return (
    <div
      aria-live="polite"
      style={{
        overflow: "hidden",
        opacity: exiting ? 0 : 1,
        maxHeight: exiting ? "0px" : "72px",
        marginTop: exiting ? "0px" : "40px",
        transition:
          "opacity 360ms ease-out, max-height 430ms ease-in-out, margin-top 430ms ease-in-out",
      }}
    >
      <div className="w-full max-w-xs mx-auto">
        <div className="h-px bg-[#E8E8E4] overflow-hidden">
          <div
            className="h-full bg-[#1A1A1A] transition-all duration-700 ease-out"
            style={{ width: `${pct}%` }}
            role="progressbar"
            aria-valuenow={pct}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Loading results"
          />
        </div>
        <p className="mt-2 text-center text-[10px] tracking-[0.14em] uppercase text-[#ADADAD]">
          {pct < 50 ? "Searching Vestiaire…" : pct < 100 ? "Ranking matches…" : "Done"}
        </p>
      </div>
    </div>
  );
}

function EmptyState({ error }: { error: string | null }) {
  return (
    <div className="flex flex-col items-center justify-center py-24 text-center">
      <p className="text-[13px] tracking-[0.08em] uppercase text-[#999]">
        {error ?? "No matches found"}
      </p>
      {error && (
        <p className="mt-1 text-[12px] text-[#C4C4C0]">
          Try a different URL or broader search
        </p>
      )}
    </div>
  );
}

export function ResultsGrid({ facets, opts, onScrollChange }: ResultsGridProps) {
  const { items, soldItems, strictCount, loading, error } = useVestiaireSearch({
    brand: facets.brand,
    category: facets.category,
    color: facets.color,
    material: facets.material,
    q: facets.q,
    gender: facets.gender,
    allBrands: opts.allBrands,
    retailPrice: facets.retailPrice,
  });

  const [selectedItem, setSelectedItem] = useState<VestiaireItem | null>(null);
  const panelOpen = selectedItem !== null;
  const done = !loading;

  // Detect true mobile (< sm = 640px) — below this the side panel becomes a
  // bottom sheet. Between 640–1023 px the grid simply loses columns instead.
  const [isMobile, setIsMobile] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return window.matchMedia("(max-width: 639px)").matches;
  });
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 639px)");
    const handler = (e: MediaQueryListEvent) => setIsMobile(e.matches);
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, []);

  // Lock background scroll when mobile sheet is open
  useEffect(() => {
    if (isMobile && panelOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => { document.body.style.overflow = ""; };
  }, [isMobile, panelOpen]);

  function handleSelect(item: VestiaireItem) {
    setSelectedItem((prev) => (prev?.id === item.id ? null : item));
  }

  // ── Post-result filters (client-side) ──────────────────────────────────
  // Options are derived from the combined result pool (strict + close) with
  // live counts. Multi-select, OR within a facet, AND across facets. Reset
  // whenever the source search changes (new facets object identity).
  const [selectedColors, setSelectedColors] = useState<Set<string>>(() => new Set());
  const [selectedMaterials, setSelectedMaterials] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    setSelectedColors(new Set());
    setSelectedMaterials(new Set());
  }, [facets]);

  const { colorOptions, materialOptions } = useMemo(() => {
    const colorCounts = new Map<string, number>();
    const materialCounts = new Map<string, number>();
    for (const item of items) {
      const seenColors = new Set<string>();
      for (const c of item.colors ?? []) {
        if (!c.name || seenColors.has(c.name)) continue;
        seenColors.add(c.name);
        colorCounts.set(c.name, (colorCounts.get(c.name) ?? 0) + 1);
      }
      const mat = item.materialLvl0?.name;
      if (mat) materialCounts.set(mat, (materialCounts.get(mat) ?? 0) + 1);
    }
    const toOptions = (m: Map<string, number>): FilterOption[] =>
      Array.from(m.entries())
        .map(([value, count]) => ({ value, count }))
        .sort((a, b) => b.count - a.count || a.value.localeCompare(b.value));
    return {
      colorOptions: toOptions(colorCounts),
      materialOptions: toOptions(materialCounts),
    };
  }, [items]);

  function itemPassesFilters(item: VestiaireItem): boolean {
    if (selectedColors.size > 0) {
      const names = (item.colors ?? []).map((c) => c.name);
      if (!names.some((n) => selectedColors.has(n))) return false;
    }
    if (selectedMaterials.size > 0) {
      const mat = item.materialLvl0?.name;
      if (!mat || !selectedMaterials.has(mat)) return false;
    }
    return true;
  }

  const filtersActive = selectedColors.size > 0 || selectedMaterials.size > 0;
  const allStrict = items.slice(0, strictCount);
  const allClose = items.slice(strictCount);
  const strictItems = filtersActive ? allStrict.filter(itemPassesFilters) : allStrict;
  const closeItems = filtersActive ? allClose.filter(itemPassesFilters) : allClose;
  const hasStrict = strictItems.length > 0;
  const hasClose = closeItems.length > 0;
  const filteredEmpty = filtersActive && !hasStrict && !hasClose;

  function toggleColor(v: string) {
    setSelectedColors((prev) => {
      const next = new Set(prev);
      if (next.has(v)) next.delete(v);
      else next.add(v);
      return next;
    });
  }
  function toggleMaterial(v: string) {
    setSelectedMaterials((prev) => {
      const next = new Set(prev);
      if (next.has(v)) next.delete(v);
      else next.add(v);
      return next;
    });
  }
  function clearFilters() {
    setSelectedColors(new Set());
    setSelectedMaterials(new Set());
  }

  // Grid cols are viewport-width based; between 640–1023 px the side panel
  // narrows the container so 2 cols is the natural fit. 4 cols only at xl+
  // gives comfortable card widths even with the panel open.
  const gridCols = "grid-cols-2 md:grid-cols-3 xl:grid-cols-4";

  return (
    <div className="flex flex-1 min-h-0">
      {/* pl-6 only — rightmost cards stay flush against the panel edge */}
      <div
        className="flex-1 min-w-0 overflow-y-auto"
        style={{ overflowAnchor: "none" }}
        onScroll={(e) => {
          if (!onScrollChange) return;
          const y = e.currentTarget.scrollTop;
          // Hysteresis: condense at 80px, uncondense at 20px.
          // Prevents oscillation when header height change shifts scrollTop.
          if (y > 80) onScrollChange(true);
          else if (y < 20) onScrollChange(false);
        }}
      >
        <div className="px-6 py-6">
          <ProgressBar loading={loading} done={done} />

          {!loading && items.length === 0 && !error && <EmptyState error={null} />}
          {error && <EmptyState error={error} />}

          {items.length > 0 && (
            <>
              {(colorOptions.length > 0 || materialOptions.length > 0) && (
                <div className="mt-6 mb-2">
                  <FilterBar
                    colorOptions={colorOptions}
                    materialOptions={materialOptions}
                    selectedColors={selectedColors}
                    selectedMaterials={selectedMaterials}
                    onToggleColor={toggleColor}
                    onToggleMaterial={toggleMaterial}
                    onClear={clearFilters}
                  />
                </div>
              )}

              {filteredEmpty && (
                <div className="flex flex-col items-center justify-center py-24 text-center">
                  <p className="text-[13px] tracking-[0.08em] uppercase text-[#999]">
                    No results match these filters
                  </p>
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="mt-3 text-[11px] tracking-[0.08em] uppercase text-[#1A1A1A] underline"
                  >
                    Clear filters
                  </button>
                </div>
              )}

              {hasStrict && (
                <>
                  {hasClose && (
                    <p className="mt-8 mb-3 text-[11px] font-medium tracking-[0.12em] uppercase text-[#737373]">
                      Exact matches · {strictItems.length}
                    </p>
                  )}
                  <div
                    className={`${hasClose ? "" : "mt-8"} grid ${gridCols} gap-px bg-[#E8E8E4]`}
                  >
                    {strictItems.map((item) => (
                      <ResultCard
                        key={item.id}
                        item={item}
                        retailPrice={facets.retailPrice}
                        isSelected={selectedItem?.id === item.id}
                        onSelect={() => handleSelect(item)}
                      />
                    ))}
                  </div>
                </>
              )}

              {hasClose && (
                <>
                  <p className="mt-8 mb-3 text-[11px] font-medium tracking-[0.12em] uppercase text-[#737373]">
                    Close matches · {closeItems.length}
                  </p>
                  <div className={`grid ${gridCols} gap-px bg-[#E8E8E4]`}>
                    {closeItems.map((item) => (
                      <ResultCard
                        key={item.id}
                        item={item}
                        retailPrice={facets.retailPrice}
                        isSelected={selectedItem?.id === item.id}
                        onSelect={() => handleSelect(item)}
                      />
                    ))}
                  </div>
                </>
              )}

              {hasStrict && !hasClose && (
                <p className="mt-3 pr-6 text-[11px] tracking-[0.08em] uppercase text-[#C4C4C0] text-right">
                  {strictItems.length} {strictItems.length === 1 ? "match" : "matches"}
                </p>
              )}
            </>
          )}
        </div>
      </div>

      {/* ── Mobile backdrop ───────────────────────────────────────────────── */}
      {isMobile && (
        <div
          className="fixed inset-0 z-40 bg-black/40"
          style={{
            opacity: panelOpen ? 1 : 0,
            pointerEvents: panelOpen ? "auto" : "none",
            transition: "opacity 280ms ease-out",
          }}
          onClick={() => setSelectedItem(null)}
          aria-hidden="true"
        />
      )}

      {/* ── Detail panel ──────────────────────────────────────────────────── */}
      {/*
        Mobile  — fixed bottom sheet that slides up; grid stays intact.
        Desktop — curtain-reveal from the right (width animation).
      */}
      <div
        className="bg-[#F5F5F3]"
        style={
          isMobile
            ? {
                // Bottom sheet: full-width, 90 % of viewport height
                position: "fixed",
                bottom: 0,
                left: 0,
                right: 0,
                zIndex: 50,
                height: "90dvh",
                transform: panelOpen ? "translateY(0)" : "translateY(105%)",
                transition: "transform 320ms cubic-bezier(0.4, 0, 0.2, 1)",
              }
            : {
                // Desktop side panel — width-clip curtain
                flexShrink: 0,
                overflow: "hidden",
                width: panelOpen ? "444px" : "0px",
                transition: "width 320ms cubic-bezier(0.4, 0, 0.2, 1)",
              }
        }
        aria-hidden={!panelOpen}
      >
        <div
          className="h-full flex flex-col bg-white border-[#E8E8E4]"
          style={
            isMobile
              ? {
                  // Mobile: full-width, rounded top corners, top border
                  width: "100%",
                  borderTop: "1px solid #E8E8E4",
                  borderRadius: "4px 4px 0 0",
                }
              : {
                  // Desktop: fixed 420 px, slide-in opacity + translate
                  width: "420px",
                  borderLeft: "1px solid #E8E8E4",
                  borderRight: "1px solid #E8E8E4",
                  opacity: panelOpen ? 1 : 0,
                  transform: panelOpen ? "translateX(0)" : "translateX(24px)",
                  transition:
                    "opacity 240ms ease-out 60ms, transform 300ms cubic-bezier(0.4, 0, 0.2, 1) 40ms",
                }
          }
        >
          {/* Drag-handle hint (mobile only) */}
          {isMobile && (
            <div className="flex justify-center pt-3 pb-1 flex-shrink-0">
              <div className="w-8 h-1 rounded-full bg-[#D0D0CC]" />
            </div>
          )}

          {selectedItem && (
            <DetailPanel
              item={selectedItem}
              retailPrice={facets.retailPrice}
              onClose={() => setSelectedItem(null)}
              soldItems={soldItems}
            />
          )}
        </div>
      </div>
    </div>
  );
}
