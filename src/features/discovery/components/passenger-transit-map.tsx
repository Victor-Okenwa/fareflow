"use client";

import dynamic from "next/dynamic";
import { Skeleton } from "@/components/ui/skeleton";

export const PassengerTransitMap = dynamic(
  () =>
    import("./passenger-transit-map-client").then(
      (mod) => mod.PassengerTransitMapClient
    ),
  {
    ssr: false,
    loading: () => <Skeleton className="h-[340px] w-full rounded-xl" />,
  }
);
