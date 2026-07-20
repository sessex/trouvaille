"use client";

import { useState, useId } from "react";
import type { ExtractedFacets } from "@/lib/vestiaire/types";

export interface SearchOpts {
  sizes: string[];
  allBrands: boolean;
}

interface SearchFormProps {
  onExtracted: (facets: ExtractedFacets, sourceUrl: string, opts: SearchOpts) => void;
}

export function SearchForm({ onExtracted }: SearchFormProps) {
  const [url, setUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const urlId = useId();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!url.trim()) return;

    setLoading(true);
    setError(null);

    try {
      const res = await fetch(`/api/extract?url=${encodeURIComponent(url.trim())}`);

      const data = await res.json();

      if (!res.ok) {
        setError(data.reason ?? data.error ?? "Could not extract product details");
        return;
      }

      onExtracted(data as ExtractedFacets, url.trim(), {
        sizes: [],
        allBrands: false,
      });
    } catch {
      setError("Network error — please try again");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="w-full max-w-2xl mx-auto">
      <form onSubmit={handleSubmit} noValidate>
        {/* ── URL input ─────────────────────────────────────────────────── */}
        <label
          htmlFor={urlId}
          className="block text-[11px] font-medium tracking-[0.15em] text-[#737373] uppercase mb-4"
        >
          Paste designer URL
        </label>

        <div className="flex items-end gap-0 border-b-2 border-[#1A1A1A] pb-2 group">
          <input
            id={urlId}
            type="url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://store.brand.com/item-id..."
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            disabled={loading}
            className="flex-1 bg-transparent text-[#1A1A1A] text-xl placeholder:text-[#C4C4C0] outline-none disabled:opacity-40 min-w-0 py-1"
            aria-label="Product URL"
          />
          <button
            type="submit"
            disabled={loading || !url.trim()}
            aria-label={loading ? "Searching…" : "Search"}
            className="shrink-0 ml-3 w-10 h-10 flex items-center justify-center bg-[#1A1A1A] text-white disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed transition-opacity duration-150 hover:opacity-80"
          >
            {loading ? (
              <svg
                className="animate-spin"
                width="16"
                height="16"
                viewBox="0 0 16 16"
                fill="none"
                aria-hidden="true"
              >
                <circle
                  cx="8" cy="8" r="6"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeDasharray="25 13"
                />
              </svg>
            ) : (
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                <path
                  d="M3 8h10M9 4l4 4-4 4"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            )}
          </button>
        </div>

        {/* ── Error message ──────────────────────────────────────────────── */}
        {error ? (
          <p
            role="alert"
            className="mt-3 text-[13px] text-[#C0392B] tracking-wide"
          >
            {error}
          </p>
        ) : (
          <p className="mt-3 text-[11px] font-medium tracking-[0.15em] text-[#ADADAD] uppercase">
            Searches Vestiaire Collective for matching listings
          </p>
        )}

      </form>
    </div>
  );
}
