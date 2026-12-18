"use client";

import { useEffect, useRef, useState } from "react";

export function DemoModeBadge() {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    function handlePointerDown(event: PointerEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
      }
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="fixed bottom-3 left-3 z-50">
      {open && (
        <div
          role="dialog"
          aria-label="Hosted demo information"
          className="absolute bottom-full left-0 mb-2 w-72 sm:w-80 rounded-xl border border-border bg-card p-3.5 text-card-foreground shadow-xl"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-foreground">
                Hosted Demo Mode
              </p>
              <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
                The live Fiber Network RPC node is not available in this hosted
                environment.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close demo info"
              className="rounded-md px-1.5 py-0.5 text-xs text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              ✕
            </button>
          </div>
          <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
            Payments, BLE vehicle discovery, and Wokwi hardware alerts are
            simulated here so you can test the full Passenger, Driver, and
            Filling Station flows end-to-end.
          </p>
        </div>
      )}

      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        className="flex flex-col items-start rounded-lg border border-amber-500/40 bg-amber-500/15 px-2.5 py-1.5 text-left text-amber-950 shadow-md backdrop-blur-md transition-colors hover:bg-amber-500/25 dark:text-amber-100"
      >
        <span className="text-[12px] font-bold leading-tight tracking-wide">
          DEMO
        </span>
        <span className="text-[9px] leading-tight opacity-80">
          Click here for more info
        </span>
      </button>
    </div>
  );
}
