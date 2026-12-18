"use client";

import { useEffect, useState } from "react";
import {
  Tour,
  TourArrow,
  TourClose,
  TourDescription,
  TourFooter,
  TourHeader,
  TourNext,
  TourPortal,
  TourPrev,
  TourSkip,
  TourSpotlight,
  TourSpotlightRing,
  TourStep,
  TourStepCounter,
  TourTitle,
} from "@/components/ui/tour";

export interface RoleTourStep {
  target: string;
  title: string;
  description: string;
  side?: "top" | "right" | "bottom" | "left";
  align?: "start" | "center" | "end";
}

interface RoleTourProps {
  role: string;
  steps: RoleTourStep[];
}

export function RoleTour({ role, steps }: RoleTourProps) {
  const [open, setOpen] = useState(false);
  const storageKey = `fareflow_tour_seen_${role}`;

  useEffect(() => {
    try {
      const seen = window.localStorage.getItem(storageKey);
      if (!seen) {
        const timer = window.setTimeout(() => setOpen(true), 450);
        return () => window.clearTimeout(timer);
      }
    } catch {
      // Ignore storage access errors
    }
  }, [storageKey]);

  const markSeen = () => {
    try {
      window.localStorage.setItem(storageKey, "true");
    } catch {
      // Ignore storage access errors
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="fixed bottom-3 right-3 z-40 hidden rounded-lg border border-border bg-card px-2.5 py-1.5 text-[11px] font-semibold text-foreground shadow-md transition-colors hover:bg-muted md:inline-flex"
      >
        Take Tour
      </button>

      <Tour
        open={open}
        onOpenChange={(nextOpen) => {
          setOpen(nextOpen);
          if (!nextOpen) {
            markSeen();
          }
        }}
        onComplete={markSeen}
        onSkip={markSeen}
      >
        <TourPortal>
          <TourSpotlight />
          <TourSpotlightRing />
          {steps.map((step) => (
            <TourStep
              key={step.target}
              target={step.target}
              side={step.side ?? "bottom"}
              align={step.align ?? "center"}
            >
              <TourArrow />
              <TourClose />
              <TourHeader>
                <TourTitle>{step.title}</TourTitle>
                <TourDescription>{step.description}</TourDescription>
              </TourHeader>
              <TourFooter>
                <TourStepCounter />
                <div className="flex items-center gap-2">
                  <TourSkip>Skip</TourSkip>
                  <TourPrev>Back</TourPrev>
                  <TourNext>Next</TourNext>
                </div>
              </TourFooter>
            </TourStep>
          ))}
        </TourPortal>
      </Tour>
    </>
  );
}
