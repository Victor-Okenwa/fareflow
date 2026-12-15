import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  Alert02Icon,
  CheckmarkCircle02Icon,
  Clock01Icon,
} from "@hugeicons/core-free-icons";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { requireRoleContext } from "@/features/authentication/session";
import { verifyTransactionWithFiber } from "@/features/payments";
import { getTransactionReceiptForUser } from "@/features/transactions/queries";
import type { TransactionPurpose } from "@/lib/db/schema";
import { USER_ROLES } from "@/lib/db/schema/users";
import { formatCurrencyDisplay } from "@/lib/currencies";

const PURPOSE_LABELS: Record<TransactionPurpose, string> = {
  transport_fare: "Transport Fare",
  fuel_payment: "Fuel Payment",
  refund: "Payment Refund",
  wallet_topup: "Wallet Top-Up",
  wallet_withdrawal: "Wallet Withdrawal",
};

async function ReceiptContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const [{ id }, ctx] = await Promise.all([
    params,
    requireRoleContext(USER_ROLES),
  ]);

  let tx = await getTransactionReceiptForUser({
    transactionId: id,
    userId: ctx.user.id,
  });

  if (!tx) {
    notFound();
  }

  if (tx.status === "pending" || tx.status === "processing") {
    try {
      await verifyTransactionWithFiber(tx.id);
      const refreshed = await getTransactionReceiptForUser({
        transactionId: id,
        userId: ctx.user.id,
      });
      if (refreshed) tx = refreshed;
    } catch {
      // Keep current DB status if node is temporarily unreachable
    }
  }

  const isVerifiedPaid = tx.status === "succeeded" && tx.verifiedAt !== null;
  const isFailed = tx.status === "failed" || tx.status === "expired";
  const receiptCode = `FF-${tx.id.slice(0, 8).toUpperCase()}`;
  const backHref = ctx.activeRole === "driver" ? "/driver" : "/passenger";

  return (
    <div className="mx-auto w-full max-w-md space-y-4">
      <Card>
        <CardHeader className="space-y-3 text-center">
          <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-muted">
            {isVerifiedPaid ? (
              <HugeiconsIcon
                icon={CheckmarkCircle02Icon}
                strokeWidth={2}
                className="size-7 text-teal-600"
              />
            ) : isFailed ? (
              <HugeiconsIcon
                icon={Alert02Icon}
                strokeWidth={2}
                className="size-7 text-destructive"
              />
            ) : (
              <HugeiconsIcon
                icon={Clock01Icon}
                strokeWidth={2}
                className="size-7 text-primary"
              />
            )}
          </div>

          <div className="space-y-1">
            <CardTitle className="text-xl font-bold">
              {formatCurrencyDisplay(tx.amount, tx.asset)}
            </CardTitle>
            <CardDescription className="font-medium">
              {isVerifiedPaid
                ? "Paid & Verified"
                : tx.status === "failed"
                  ? "Payment Not Completed"
                  : tx.status === "expired"
                    ? "Payment Request Expired"
                    : "Confirming Payment"}
            </CardDescription>
          </div>
        </CardHeader>

        <CardContent className="space-y-4 text-xs">
          {tx.failureReason ? (
            <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-destructive">
              {tx.failureReason}
            </div>
          ) : null}

          <Separator />

          <div className="space-y-2.5">
            <div className="flex justify-between gap-4">
              <span className="text-muted-foreground">Receipt Reference</span>
              <span className="font-mono font-semibold text-foreground">
                {receiptCode}
              </span>
            </div>

            <div className="flex justify-between gap-4">
              <span className="text-muted-foreground">Type</span>
              <span className="font-medium text-foreground">
                {PURPOSE_LABELS[tx.purpose]}
              </span>
            </div>

            {tx.vehicle ? (
              <>
                <div className="flex justify-between gap-4">
                  <span className="text-muted-foreground">Vehicle</span>
                  <span className="font-medium text-foreground">
                    {tx.vehicle.displayCode} · {tx.vehicle.plateNumber}
                  </span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-muted-foreground">Route</span>
                  <span className="text-right font-medium text-foreground">
                    {tx.vehicle.routeLabel ?? "Standard Route"}
                  </span>
                </div>
              </>
            ) : null}

            <div className="flex justify-between gap-4">
              <span className="text-muted-foreground">
                {tx.purpose === "wallet_topup" ||
                tx.purpose === "wallet_withdrawal"
                  ? "Account"
                  : "Payer"}
              </span>
              <span className="font-medium text-foreground">
                {tx.payer.fullName}
              </span>
            </div>

            {tx.recipient &&
            tx.purpose !== "wallet_topup" &&
            tx.purpose !== "wallet_withdrawal" ? (
              <div className="flex justify-between gap-4">
                <span className="text-muted-foreground">Recipient</span>
                <span className="font-medium text-foreground">
                  {tx.recipient.fullName}
                </span>
              </div>
            ) : null}

            <div className="flex justify-between gap-4">
              <span className="text-muted-foreground">
                {tx.verifiedAt ? "Verified At" : "Created At"}
              </span>
              <span className="font-medium text-foreground">
                {(tx.verifiedAt ?? tx.createdAt).toLocaleString()}
              </span>
            </div>
          </div>

          <Separator />

          <div className="flex flex-col gap-2 sm:flex-row">
            <Link
              href={backHref}
              className="inline-flex h-10 flex-1 items-center justify-center rounded-md bg-primary px-4 text-xs font-medium text-primary-foreground hover:bg-primary/90"
            >
              Back to Home
            </Link>
            {ctx.activeRole === "passenger" ? (
              <Link
                href="/passenger/activity"
                className="inline-flex h-10 flex-1 items-center justify-center rounded-md border border-border bg-background px-4 text-xs font-medium text-foreground hover:bg-muted"
              >
                All Trips
              </Link>
            ) : null}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

export default function PassengerReceiptPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<Skeleton className="h-80 w-full rounded-xl" />}>
      <ReceiptContent params={params} />
    </Suspense>
  );
}
