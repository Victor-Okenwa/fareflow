"use client";

import * as React from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import {
  assignStationCashierAction,
  removeStationCashierAction,
} from "@/features/stations/actions";

interface StaffItem {
  id: string;
  role: string;
  user: {
    id: string;
    fullName: string;
    email: string | null;
  };
}

export function StationStaffPanel({ staff }: { staff: StaffItem[] }) {
  const [state, formAction, isPending] = React.useActionState(
    assignStationCashierAction,
    null
  );

  React.useEffect(() => {
    if (state?.error) {
      toast.error("Could not add cashier", { description: state.error });
    } else if (state?.success) {
      toast.success("Cashier added to station");
    }
  }, [state]);

  return (
    <Card data-tour="business-add-cashier">
      <CardHeader>
        <CardTitle>Station Staff &amp; Permissions</CardTitle>
        <CardDescription>
          Assign cashiers by email to view live pump payments and process
          refunds.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <form action={formAction} className="flex gap-2">
          <Input
            name="email"
            type="email"
            placeholder="cashier@example.com"
            className="h-9 flex-1"
            required
          />
          <Button type="submit" size="sm" className="h-9" disabled={isPending}>
            {isPending ? <Spinner className="size-3.5" /> : "Add Cashier"}
          </Button>
        </form>

        <div className="space-y-2">
          {staff.map((member) => (
            <div
              key={member.id}
              className="flex items-center justify-between rounded-lg border bg-muted/40 px-3 py-2 text-xs"
            >
              <div>
                <p className="font-medium text-foreground">
                  {member.user.fullName}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  {member.user.email ?? "No email"} ·{" "}
                  <span className="capitalize">
                    {member.role.replace("_", " ")}
                  </span>
                </p>
              </div>
              {member.role === "station_cashier" ? (
                <form action={removeStationCashierAction}>
                  <input type="hidden" name="roleId" value={member.id} />
                  <Button type="submit" variant="ghost" size="sm">
                    Remove
                  </Button>
                </form>
              ) : (
                <span className="rounded bg-primary/10 px-2 py-0.5 text-[10px] font-medium text-primary">
                  Owner
                </span>
              )}
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
