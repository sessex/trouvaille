"use client";

import { useState, useEffect, useRef } from "react";

const SCRAMBLE_POOL = "$$$$$$$$$$$$$$$$$$$$!@#%^&*ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789~|¥€";
const LUCKY = "lucky find";
const HOME = "trouvaille";

// Idle → scramble to "lucky find" → hold → scramble back → repeat
const IDLE_MS = 9000;
const HOLD_MS = 3500;
const TICK_MS = 35;
const SETTLE_EVERY = 5; // ticks per letter

export function Logo() {
  const [display, setDisplay] = useState(HOME);
  const interval = useRef<ReturnType<typeof setInterval> | null>(null);
  const loopTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hovered = useRef(false);
  const phase = useRef<"home" | "lucky">("home");

  function clearAll() {
    if (interval.current) { clearInterval(interval.current); interval.current = null; }
    if (loopTimer.current) { clearTimeout(loopTimer.current); loopTimer.current = null; }
  }

  function scrambleTo(target: string, onDone?: () => void) {
    clearAll();
    let tick = 0;
    let settled = 0;

    interval.current = setInterval(() => {
      tick++;
      if (tick % SETTLE_EVERY === 0 && settled < target.length) settled++;

      const out = target
        .split("")
        .map((ch, i) => {
          if (i < settled) return ch;
          if (ch === " ") return " ";
          return SCRAMBLE_POOL[Math.floor(Math.random() * SCRAMBLE_POOL.length)];
        })
        .join("");

      setDisplay(out);

      if (settled >= target.length) {
        clearInterval(interval.current!);
        interval.current = null;
        setDisplay(target);
        onDone?.();
      }
    }, TICK_MS);
  }

  function scheduleLoop() {
    loopTimer.current = setTimeout(() => {
      if (hovered.current) return; // don't auto-trigger while user is hovering
      scrambleTo(LUCKY, () => {
        phase.current = "lucky";
        loopTimer.current = setTimeout(() => {
          if (hovered.current) return;
          scrambleTo(HOME, () => {
            phase.current = "home";
            scheduleLoop();
          });
        }, HOLD_MS);
      });
    }, IDLE_MS);
  }

  // Start the loop on mount
  useEffect(() => {
    scheduleLoop();
    return clearAll;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleEnter() {
    hovered.current = true;
    if (phase.current !== "lucky") {
      scrambleTo(LUCKY, () => { phase.current = "lucky"; });
    }
  }

  function handleLeave() {
    hovered.current = false;
    scrambleTo(HOME, () => {
      phase.current = "home";
      scheduleLoop();
    });
  }

  return (
    <span
      style={{
        fontSize: 15,
        fontWeight: 500,
        letterSpacing: "0.04em",
        color: "#1A1A1A",
        cursor: "default",
        userSelect: "none",
        minWidth: "10ch",
        display: "inline-block",
      }}
      onMouseEnter={handleEnter}
      onMouseLeave={handleLeave}
    >
      {display}
    </span>
  );
}
