"use client";

import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

export function DemoModeBadge() {
  return (
    <div className="fixed bottom-3 left-3 z-50 hidden md:block">
      <Popover>
        <PopoverTrigger
          render={
            <button
              type="button"
              className="flex flex-col items-start rounded-lg border border-amber-600 bg-amber-500 px-2.5 py-1.5 text-left text-amber-950 shadow-lg transition-colors hover:bg-amber-400"
            />
          }
        >
          <span className="text-[12px] font-bold leading-tight tracking-wide">
            DEMO
          </span>
          <span className="text-[9px] font-medium leading-tight text-amber-950/90">
            Click here for more info
          </span>
        </PopoverTrigger>
        <PopoverContent
          side="top"
          align="start"
          sideOffset={8}
          className="w-72 sm:w-80 bg-card text-card-foreground border-border shadow-xl"
        >
          <div className="space-y-2">
            <p className="text-xs font-semibold text-foreground">
              Hosted Demo Mode
            </p>
            <p className="text-[11px] leading-relaxed text-muted-foreground">
              The live Fiber Network RPC node is not available in this hosted
              environment.
            </p>
            <p className="text-[11px] leading-relaxed text-muted-foreground">
              Payments, BLE vehicle discovery, and Wokwi hardware alerts are
              simulated here so you can test the full Passenger, Driver, and
              Filling Station flows end-to-end.
            </p>
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
}
