"use client";

import { useEffect, useRef, useState } from "react";

export interface FilterOption {
  value: string;
  count: number;
}

interface FilterBarProps {
  colorOptions: FilterOption[];
  materialOptions: FilterOption[];
  selectedColors: Set<string>;
  selectedMaterials: Set<string>;
  onToggleColor: (value: string) => void;
  onToggleMaterial: (value: string) => void;
  onClear: () => void;
}

export function FilterBar({
  colorOptions,
  materialOptions,
  selectedColors,
  selectedMaterials,
  onToggleColor,
  onToggleMaterial,
  onClear,
}: FilterBarProps) {
  const anyActive = selectedColors.size > 0 || selectedMaterials.size > 0;
  const hasColors = colorOptions.length > 0;
  const hasMaterials = materialOptions.length > 0;

  if (!hasColors && !hasMaterials) return null;

  return (
    <div className="flex items-center gap-2 flex-wrap">
      {hasColors && (
        <FilterDropdown
          label="Color"
          options={colorOptions}
          selected={selectedColors}
          onToggle={onToggleColor}
        />
      )}
      {hasMaterials && (
        <FilterDropdown
          label="Material"
          options={materialOptions}
          selected={selectedMaterials}
          onToggle={onToggleMaterial}
        />
      )}
      {anyActive && (
        <button
          type="button"
          onClick={onClear}
          className="text-[11px] tracking-[0.08em] uppercase text-[#737373] hover:text-[#1A1A1A] transition-colors px-2 py-1"
        >
          Clear
        </button>
      )}
    </div>
  );
}

interface FilterDropdownProps {
  label: string;
  options: FilterOption[];
  selected: Set<string>;
  onToggle: (value: string) => void;
}

function FilterDropdown({ label, options, selected, onToggle }: FilterDropdownProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onDocClick(e: MouseEvent) {
      if (!rootRef.current) return;
      if (!rootRef.current.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const count = selected.size;

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        className={`inline-flex items-center gap-2 h-8 px-3 text-[11px] tracking-[0.08em] uppercase border transition-colors ${
          count > 0
            ? "bg-[#1A1A1A] text-white border-[#1A1A1A]"
            : "bg-white text-[#1A1A1A] border-[#E8E8E4] hover:border-[#1A1A1A]"
        }`}
      >
        <span>{label}</span>
        {count > 0 && (
          <span className="text-[10px] opacity-80">· {count}</span>
        )}
        <svg
          width="8"
          height="8"
          viewBox="0 0 8 8"
          aria-hidden="true"
          style={{
            transform: open ? "rotate(180deg)" : "rotate(0deg)",
            transition: "transform 160ms ease-out",
          }}
        >
          <path d="M1 2.5 L4 5.5 L7 2.5" stroke="currentColor" strokeWidth="1" fill="none" />
        </svg>
      </button>

      {open && (
        <div
          role="listbox"
          className="absolute left-0 top-[calc(100%+4px)] z-20 min-w-[200px] max-h-[320px] overflow-y-auto bg-white border border-[#E8E8E4] shadow-sm"
        >
          {options.map((opt) => {
            const checked = selected.has(opt.value);
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={checked}
                onClick={() => onToggle(opt.value)}
                className="w-full flex items-center justify-between gap-3 px-3 py-2 text-[12px] text-left hover:bg-[#F5F5F3] transition-colors"
              >
                <span className="flex items-center gap-2 min-w-0">
                  <span
                    aria-hidden="true"
                    className={`w-3 h-3 border flex items-center justify-center flex-shrink-0 ${
                      checked ? "bg-[#1A1A1A] border-[#1A1A1A]" : "bg-white border-[#C4C4C0]"
                    }`}
                  >
                    {checked && (
                      <svg width="8" height="8" viewBox="0 0 8 8" aria-hidden="true">
                        <path
                          d="M1.5 4 L3.5 6 L6.5 2"
                          stroke="white"
                          strokeWidth="1.2"
                          fill="none"
                        />
                      </svg>
                    )}
                  </span>
                  <span className="truncate text-[#1A1A1A]">{opt.value}</span>
                </span>
                <span className="text-[11px] text-[#999] flex-shrink-0">{opt.count}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
