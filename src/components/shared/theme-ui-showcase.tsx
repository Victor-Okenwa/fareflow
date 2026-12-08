"use client";

import * as React from "react";
import Image from "next/image";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useIsMobile } from "@/hooks/use-mobile";

type ThemeMode = "light" | "dark";

interface ColorTokenDef {
  label: string;
  variable: string;
  lightValue: string;
  darkValue: string;
}

interface ColorGroupDef {
  title: string;
  description: string;
  tokens: ColorTokenDef[];
}

const COLOR_GROUPS: ColorGroupDef[] = [
  {
    title: "Brand & Core Surfaces",
    description:
      "Primary Royal Blue (#2563eb), Secondary Navy (#0f172a), and core canvas/card/popover tokens.",
    tokens: [
      {
        label: "Background",
        variable: "--background",
        lightValue: "oklch(1 0 0)",
        darkValue: "oklch(0.145 0 0)",
      },
      {
        label: "Foreground",
        variable: "--foreground",
        lightValue: "oklch(0.145 0 0)",
        darkValue: "oklch(0.985 0 0)",
      },
      {
        label: "Primary",
        variable: "--primary",
        lightValue: "#2563eb",
        darkValue: "#2563eb",
      },
      {
        label: "Primary Foreground",
        variable: "--primary-foreground",
        lightValue: "#ffffff",
        darkValue: "#ffffff",
      },
      {
        label: "Secondary",
        variable: "--secondary",
        lightValue: "#0f172a",
        darkValue: "#0f172a",
      },
      {
        label: "Secondary Foreground",
        variable: "--secondary-foreground",
        lightValue: "#ffffff",
        darkValue: "#ffffff",
      },
      {
        label: "Card",
        variable: "--card",
        lightValue: "oklch(1 0 0)",
        darkValue: "oklch(0.205 0 0)",
      },
      {
        label: "Card Foreground",
        variable: "--card-foreground",
        lightValue: "oklch(0.145 0 0)",
        darkValue: "oklch(0.985 0 0)",
      },
      {
        label: "Popover",
        variable: "--popover",
        lightValue: "oklch(1 0 0)",
        darkValue: "oklch(0.205 0 0)",
      },
      {
        label: "Popover Foreground",
        variable: "--popover-foreground",
        lightValue: "oklch(0.145 0 0)",
        darkValue: "oklch(0.985 0 0)",
      },
    ],
  },
  {
    title: "UI States & Form Controls",
    description:
      "Muted, accent, destructive, border, input, and focus ring tokens.",
    tokens: [
      {
        label: "Muted",
        variable: "--muted",
        lightValue: "oklch(0.97 0 0)",
        darkValue: "oklch(0.269 0 0)",
      },
      {
        label: "Muted Foreground",
        variable: "--muted-foreground",
        lightValue: "oklch(0.556 0 0)",
        darkValue: "oklch(0.708 0 0)",
      },
      {
        label: "Accent",
        variable: "--accent",
        lightValue: "oklch(0.97 0 0)",
        darkValue: "oklch(0.269 0 0)",
      },
      {
        label: "Accent Foreground",
        variable: "--accent-foreground",
        lightValue: "oklch(0.205 0 0)",
        darkValue: "oklch(0.985 0 0)",
      },
      {
        label: "Destructive",
        variable: "--destructive",
        lightValue: "oklch(0.577 0.245 27.325)",
        darkValue: "oklch(0.704 0.191 22.216)",
      },
      {
        label: "Border",
        variable: "--border",
        lightValue: "oklch(0.922 0 0)",
        darkValue: "oklch(1 0 0 / 10%)",
      },
      {
        label: "Input",
        variable: "--input",
        lightValue: "oklch(0.922 0 0)",
        darkValue: "oklch(1 0 0 / 15%)",
      },
      {
        label: "Ring",
        variable: "--ring",
        lightValue: "#2563eb",
        darkValue: "#2563eb",
      },
    ],
  },
  {
    title: "Sidebar Tokens",
    description: "Dedicated navigation surface and Royal Blue active tokens.",
    tokens: [
      {
        label: "Sidebar",
        variable: "--sidebar",
        lightValue: "oklch(0.985 0 0)",
        darkValue: "oklch(0.205 0 0)",
      },
      {
        label: "Sidebar Foreground",
        variable: "--sidebar-foreground",
        lightValue: "oklch(0.145 0 0)",
        darkValue: "oklch(0.985 0 0)",
      },
      {
        label: "Sidebar Primary",
        variable: "--sidebar-primary",
        lightValue: "#2563eb",
        darkValue: "#2563eb",
      },
      {
        label: "Sidebar Primary Fg",
        variable: "--sidebar-primary-foreground",
        lightValue: "#ffffff",
        darkValue: "#ffffff",
      },
      {
        label: "Sidebar Accent",
        variable: "--sidebar-accent",
        lightValue: "oklch(0.97 0 0)",
        darkValue: "oklch(0.269 0 0)",
      },
      {
        label: "Sidebar Accent Fg",
        variable: "--sidebar-accent-foreground",
        lightValue: "oklch(0.205 0 0)",
        darkValue: "oklch(0.985 0 0)",
      },
      {
        label: "Sidebar Border",
        variable: "--sidebar-border",
        lightValue: "oklch(0.922 0 0)",
        darkValue: "oklch(1 0 0 / 10%)",
      },
      {
        label: "Sidebar Ring",
        variable: "--sidebar-ring",
        lightValue: "#2563eb",
        darkValue: "#2563eb",
      },
    ],
  },
  {
    title: "Chart Palette",
    description: "Data visualization scale configured in globals.css.",
    tokens: [
      {
        label: "Chart 1",
        variable: "--chart-1",
        lightValue: "oklch(0.87 0 0)",
        darkValue: "oklch(0.87 0 0)",
      },
      {
        label: "Chart 2",
        variable: "--chart-2",
        lightValue: "oklch(0.556 0 0)",
        darkValue: "oklch(0.556 0 0)",
      },
      {
        label: "Chart 3",
        variable: "--chart-3",
        lightValue: "oklch(0.439 0 0)",
        darkValue: "oklch(0.439 0 0)",
      },
      {
        label: "Chart 4",
        variable: "--chart-4",
        lightValue: "oklch(0.371 0 0)",
        darkValue: "oklch(0.371 0 0)",
      },
      {
        label: "Chart 5",
        variable: "--chart-5",
        lightValue: "oklch(0.269 0 0)",
        darkValue: "oklch(0.269 0 0)",
      },
    ],
  },
];

const BUTTON_VARIANTS = [
  { variant: "default", label: "Default (Primary)" },
  { variant: "secondary", label: "Secondary (Navy)" },
  { variant: "outline", label: "Outline" },
  { variant: "ghost", label: "Ghost" },
  { variant: "destructive", label: "Destructive" },
  { variant: "link", label: "Link" },
] as const;

const BUTTON_SIZES = [
  { size: "xs", label: "Extra Small (xs)" },
  { size: "sm", label: "Small (sm)" },
  { size: "default", label: "Default" },
  { size: "lg", label: "Large (lg)" },
] as const;

function ColorSwatchCard({
  token,
  mode,
}: {
  token: ColorTokenDef;
  mode: ThemeMode;
}) {
  const configuredValue = mode === "light" ? token.lightValue : token.darkValue;

  return (
    <div className="flex items-center gap-3 rounded-lg border bg-card p-2.5 text-card-foreground">
      <div
        className="size-10 shrink-0 rounded-md border border-border shadow-xs"
        style={{ backgroundColor: `var(${token.variable})` }}
        aria-hidden="true"
      />
      <div className="min-w-0 flex-1">
        <p className="truncate text-xs font-medium text-foreground">
          {token.label}
        </p>
        <p className="truncate font-mono text-[11px] text-muted-foreground">
          {token.variable}
        </p>
        <p className="truncate font-mono text-[10px] text-muted-foreground">
          {configuredValue}
        </p>
      </div>
    </div>
  );
}

function ThemeGroupingPanel({
  mode,
  portalContainer,
  isMobile,
}: {
  mode: ThemeMode;
  portalContainer?: React.RefObject<HTMLDivElement | null>;
  isMobile: boolean;
}) {
  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-foreground">
            {mode === "light" ? "Light Theme (:root)" : "Dark Theme (.dark)"}
          </h2>
          <p className="text-xs text-muted-foreground">
            {mode === "light"
              ? "Default daylight palette on --background."
              : "Previewed inside a bg-foreground container with .dark CSS variables active."}
          </p>
        </div>
        <span className="inline-flex items-center rounded-full border border-border bg-card px-3 py-1 font-mono text-[11px] text-card-foreground">
          {mode === "light" ? ":root" : "bg-foreground > .dark"}
        </span>
      </div>

      {/* 1. Configured globals.css Colors */}
      <section className="space-y-5">
        <div>
          <h3 className="text-sm font-semibold text-foreground">
            Configured globals.css Colors
          </h3>
          <p className="text-xs text-muted-foreground">
            Swatches bind directly to each CSS custom property so you see the live
            computed theme values.
          </p>
        </div>

        <div className="space-y-5">
          {COLOR_GROUPS.map((group) => (
            <div key={group.title} className="space-y-2.5">
              <div>
                <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  {group.title}
                </h4>
                <p className="text-xs text-muted-foreground">
                  {group.description}
                </p>
              </div>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {group.tokens.map((token) => (
                  <ColorSwatchCard
                    key={`${mode}-${token.variable}`}
                    token={token}
                    mode={mode}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>

      <Separator />

      {/* 2. Buttons & Variants */}
      <section className="space-y-4">
        <div>
          <h3 className="text-sm font-semibold text-foreground">
            Button Variants &amp; Sizes
          </h3>
          <p className="text-xs text-muted-foreground">
            All shadcn button variants, sizes, Tooltip, and Sonner toast wiring.
          </p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Variants</CardTitle>
            <CardDescription>
              Primary uses Royal Blue (#2563eb) and Secondary uses Navy (#0f172a).
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap items-center gap-2.5">
              {BUTTON_VARIANTS.map(({ variant, label }) => (
                <Button key={variant} variant={variant}>
                  {label}
                </Button>
              ))}
              <Button disabled>Disabled</Button>
            </div>

            <Separator />

            <div className="flex flex-wrap items-center gap-2.5">
              {BUTTON_SIZES.map(({ size, label }) => (
                <Button key={size} size={size} variant="outline">
                  {label}
                </Button>
              ))}

              <Tooltip>
                <TooltipTrigger render={<Button variant="secondary" />}>
                  Hover for Tooltip
                </TooltipTrigger>
                <TooltipContent>
                  TooltipProvider wired in root layout
                </TooltipContent>
              </Tooltip>

              <Button
                variant="default"
                onClick={() =>
                  toast.success("FareFlow UI verified", {
                    description: `Sonner positioned top-right with 5s duration (${mode} preview).`,
                  })
                }
              >
                Trigger Sonner Toast
              </Button>
            </div>
          </CardContent>
        </Card>
      </section>

      <Separator />

      {/* 3. Responsive Dialog (Modal on Desktop / Drawer on Mobile) */}
      <section className="space-y-4">
        <div>
          <h3 className="text-sm font-semibold text-foreground">
            Responsive Dialog ({isMobile ? "Mobile Drawer" : "Desktop Modal"})
          </h3>
          <p className="text-xs text-muted-foreground">
            Configured in src/components/ui/dialog.tsx: renders a bottom Drawer
            below 768px and a centered Dialog on larger screens.
          </p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Mobile-First Dialog Test</CardTitle>
            <CardDescription>
              Resize your browser across 768px (or toggle device toolbar) and open
              the trigger below to test both behaviors.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap items-center gap-3">
            <Dialog>
              <DialogTrigger render={<Button variant="default" size="lg" />}>
                Open {isMobile ? "Mobile Drawer" : "Desktop Dialog"}
              </DialogTrigger>
              <DialogContent container={portalContainer}>
                <DialogHeader>
                  <DialogTitle>Confirm Fare — Keke KK-42</DialogTitle>
                  <DialogDescription>
                    {isMobile
                      ? "Rendered as a swipeable bottom Drawer because viewport width is < 768px."
                      : "Rendered as a centered modal Dialog because viewport width is ≥ 768px."}
                  </DialogDescription>
                </DialogHeader>

                <div className="space-y-2 rounded-lg border bg-muted/50 p-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Vehicle</span>
                    <span className="font-medium text-foreground">
                      KK-42 (LAG-482-KK)
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Route</span>
                    <span className="font-medium text-foreground">
                      Yaba → Oshodi
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Fare</span>
                    <span className="font-semibold text-primary">100 CKB</span>
                  </div>
                </div>

                <DialogFooter showCloseButton>
                  <DialogClose
                    render={
                      <Button
                        variant="default"
                        onClick={() =>
                          toast.success("Sample fare dialog confirmed", {
                            description:
                              "Responsive Dialog/Drawer interaction works cleanly.",
                          })
                        }
                      />
                    }
                  >
                    Confirm Fare
                  </DialogClose>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </CardContent>
        </Card>
      </section>
    </div>
  );
}

export function ThemeUiShowcase() {
  const isMobile = useIsMobile();
  const darkPortalRef = React.useRef<HTMLDivElement | null>(null);

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <header className="flex flex-col gap-4 rounded-2xl border bg-card p-5 text-card-foreground shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3.5">
          <Image
            src="/assets/brand/logo.svg"
            alt="FareFlow logo"
            width={44}
            height={36}
            priority
          />
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-foreground">
              FareFlow UI &amp; Theme Verification
            </h1>
            <p className="text-xs text-muted-foreground">
              Testing globals.css tokens, button variants, Tooltip, Sonner, and
              mobile-first Dialog/Drawer behavior.
            </p>
          </div>
        </div>

        <div className="inline-flex w-fit items-center gap-2 rounded-full border bg-muted px-3 py-1.5 text-xs font-medium text-foreground">
          <span
            className="size-2 rounded-full bg-teal-500"
            aria-hidden="true"
          />
          <span>
            {isMobile
              ? "Viewport < 768px → Drawer mode"
              : "Viewport ≥ 768px → Dialog mode"}
          </span>
        </div>
      </header>

      <Tabs defaultValue="light" className="space-y-4">
        <TabsList>
          <TabsTrigger value="light">Light Theme</TabsTrigger>
          <TabsTrigger value="dark">Dark Theme (bg-foreground)</TabsTrigger>
        </TabsList>

        <TabsContent value="light">
          <div className="rounded-2xl border bg-background p-5 text-foreground shadow-xs sm:p-8">
            <ThemeGroupingPanel mode="light" isMobile={isMobile} />
          </div>
        </TabsContent>

        <TabsContent value="dark">
          {/* Outer bg-foreground uses :root dark foreground; inner .dark scopes dark CSS variables */}
          <div className="rounded-2xl border border-border/20 bg-foreground p-5 shadow-xs sm:p-8">
            <div ref={darkPortalRef} className="dark text-foreground">
              <ThemeGroupingPanel
                mode="dark"
                portalContainer={darkPortalRef}
                isMobile={isMobile}
              />
            </div>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
