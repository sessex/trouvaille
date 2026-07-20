"use client";

import { useState } from "react";
import { SearchForm } from "./components/SearchForm";
import { TopBar } from "./components/TopBar";
import { Logo } from "./components/Logo";
import { ResultsGrid } from "./components/ResultsGrid";
import type { ExtractedFacets } from "@/lib/vestiaire/types";
import type { SearchOpts } from "./components/SearchForm";

type PageState = "search" | "results";

interface ResultsState {
  facets: ExtractedFacets;
  sourceUrl: string;
  opts: SearchOpts;
}

export default function Home() {
  const [page, setPage] = useState<PageState>("search");
  const [results, setResults] = useState<ResultsState | null>(null);
  const [visible, setVisible] = useState(true);
  const [scrolled, setScrolled] = useState(false);

  function handleExtracted(
    facets: ExtractedFacets,
    sourceUrl: string,
    opts: SearchOpts
  ) {
    setVisible(false);
    setTimeout(() => {
      setResults({ facets, sourceUrl, opts });
      setPage("results");
      setScrolled(false);
      setVisible(true);
    }, 220);
  }

  function handleBack() {
    setVisible(false);
    setTimeout(() => {
      setPage("search");
      setResults(null);
      setScrolled(false);
      setVisible(true);
    }, 220);
  }

  return (
    <div className="h-dvh bg-[#F5F5F3] flex flex-col">
      <div
        className="flex-1 flex flex-col min-h-0 transition-opacity duration-200"
        style={{ opacity: visible ? 1 : 0 }}
      >
        {page === "search" ? (
          <div className="flex-1 flex flex-col">
            <header className="px-6 pt-6 pb-0">
              <Logo />
            </header>
            <div className="flex-1 flex flex-col items-center justify-center px-6 pb-20">
              <div className="mb-10 text-center max-w-2xl">
                <h1
                  className="text-5xl sm:text-6xl lg:text-8xl leading-[1.05] tracking-[-0.01em] text-[#1A1A1A]"
                  style={{
                    fontFamily: "var(--font-display)",
                    fontStyle: "italic",
                    fontWeight: 400,
                  }}
                >
                The find you almost
                <br />
                paid full price for.
                </h1>
              </div>
              <SearchForm onExtracted={handleExtracted} />
            </div>
          </div>
        ) : results ? (
          <div className="flex flex-col flex-1 min-h-0">
            <div className="shrink-0 z-10 bg-[#F5F5F3]">
              <header className="px-6 pt-4 pb-0">
                <Logo />
              </header>
              <TopBar
                facets={results.facets}
                sourceUrl={results.sourceUrl}
                onBack={handleBack}
                condensed={scrolled}
              />
            </div>
            <ResultsGrid
              facets={results.facets}
              opts={results.opts}
              onScrollChange={setScrolled}
            />
          </div>
        ) : null}
      </div>
    </div>
  );
}
