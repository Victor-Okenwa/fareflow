import { Suspense } from "react";
import Link from "next/link";
import { desc, eq, or } from "drizzle-orm";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { requireRoleContext } from "@/features/authentication/session";
import { describeUserTransaction } from "@/features/transactions/queries";
import { db, transactions } from "@/lib/db";
import { formatCurrencyDisplay } from "@/lib/currencies";
import { cn } from "@/lib/utils";

async function PassengerActivityContent() {
  const ctx = await requireRoleContext(["passenger"]);

  const items = await db.query.transactions.findMany({
    where: or(
      eq(transactions.payerUserId, ctx.user.id),
      eq(transactions.recipientUserId, ctx.user.id)
    ),
    orderBy: [desc(transactions.createdAt)],
    limit: 30,
    with: {
      vehicle: true,
      station: true,
    },
  });

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-semibold text-foreground">
          Payment Activity
        </h1>
        <p className="text-xs text-muted-foreground">
          Tap any transaction to open its verified payment receipt.
        </p>
      </div>

      {items.length === 0 ? (
        <Card>
          <CardContent className="py-8 text-center text-xs text-muted-foreground">
            You don&apos;t have any fare payments or wallet transactions yet.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-2.5">
          {items.map((tx) => {
            const { title, isCredit } = describeUserTransaction(
              tx,
              ctx.user.id
            );

            return (
              <Link
                key={tx.id}
                href={`/passenger/receipt/${tx.id}`}
                className="block"
              >
                <Card className="transition-colors hover:border-primary/40">
                  <CardContent className="flex items-center justify-between py-3">
                    <div className="space-y-0.5">
                      <p className="text-xs font-medium text-foreground">
                        {title}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {tx.createdAt.toLocaleDateString()} ·{" "}
                        {tx.status === "succeeded"
                          ? "Verified"
                          : tx.status}
                      </p>
                    </div>
                    <span
                      className={cn(
                        "font-mono text-xs font-semibold",
                        isCredit && tx.status === "succeeded"
                          ? "text-teal-600"
                          : "text-foreground"
                      )}
                    >
                      {isCredit ? "+" : "-"}
                      {formatCurrencyDisplay(tx.amount, tx.asset)}
                    </span>
                  </CardContent>
                </Card>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function PassengerActivityPage() {
  return (
    <Suspense fallback={<Skeleton className="h-48 w-full rounded-xl" />}>
      <PassengerActivityContent />
    </Suspense>
  );
}
