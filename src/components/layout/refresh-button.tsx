"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { HugeiconsIcon } from "@hugeicons/react";
import { RefreshIcon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function RefreshButton() {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      disabled={isPending}
      onClick={() => startTransition(() => router.refresh())}
      className="h-8 gap-1.5 text-xs"
    >
      <HugeiconsIcon
        icon={RefreshIcon}
        strokeWidth={2}
        className={cn("size-3.5", isPending && "animate-spin")}
      />
      <span className="hidden sm:inline">Refresh</span>
    </Button>
  );
}
