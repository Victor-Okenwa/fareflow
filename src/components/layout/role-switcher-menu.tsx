"use client";

import * as React from "react";
import { toast } from "sonner";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  Add01Icon,
  ArrowDown01Icon,
  CheckmarkCircle02Icon,
  Logout01Icon,
} from "@hugeicons/core-free-icons";
import { StationCityCombobox } from "@/components/station-city-combobox";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Spinner } from "@/components/ui/spinner";
import {
  addUserRoleAction,
  signOutAction,
  switchActiveRoleAction,
} from "@/features/authentication/actions";
import { ROLE_LABELS } from "@/features/authentication/role-routes";
import type { UserRoleType } from "@/lib/db/schema/users";

export interface RoleSummaryItem {
  id: string;
  role: UserRoleType;
  stationName?: string | null;
}

const ADDABLE_ROLES: Array<"passenger" | "driver" | "station_manager"> = [
  "passenger",
  "driver",
  "station_manager",
];

export function RoleSwitcherMenu({
  fullName,
  email,
  activeRole,
  roles,
  triggerClassName,
}: {
  fullName: string;
  email: string | null;
  activeRole: UserRoleType;
  roles: RoleSummaryItem[];
  triggerClassName?: string;
}) {
  const [showAddRole, setShowAddRole] = React.useState(false);
  const [newRole, setNewRole] = React.useState<
    "passenger" | "driver" | "station_manager"
  >("passenger");
  const [addState, addAction, isAdding] = React.useActionState(
    addUserRoleAction,
    null
  );

  React.useEffect(() => {
    if (addState?.error) {
      toast.error("Could not add role", { description: addState.error });
    }
  }, [addState]);

  const heldSet = new Set(roles.map((r) => r.role));
  const availableToAdd = ADDABLE_ROLES.filter((r) => !heldSet.has(r));

  React.useEffect(() => {
    if (availableToAdd.length > 0 && !availableToAdd.includes(newRole)) {
      setNewRole(availableToAdd[0]);
    }
  }, [availableToAdd, newRole]);

  return (
    <Dialog>
      <DialogTrigger
        render={
          <Button
            variant="outline"
            size="sm"
            className={
              triggerClassName ??
              "h-8 gap-1.5 rounded-full px-3 text-xs font-medium"
            }
          />
        }
      >
        <span>{ROLE_LABELS[activeRole]}</span>
        <HugeiconsIcon icon={ArrowDown01Icon} strokeWidth={2} className="size-3.5" />
      </DialogTrigger>

      <DialogContent>
        <DialogHeader>
          <DialogTitle>{fullName}</DialogTitle>
          <DialogDescription>
            {email ?? "Signed-in FareFlow account"} · Active mode:{" "}
            <span className="font-medium text-foreground">
              {ROLE_LABELS[activeRole]}
            </span>
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Switch Role
            </p>
            <div className="space-y-1.5">
              {roles.map((item) => {
                const isCurrent = item.role === activeRole;
                return (
                  <form key={item.id} action={switchActiveRoleAction}>
                    <input type="hidden" name="role" value={item.role} />
                    <button
                      type="submit"
                      disabled={isCurrent}
                      className="flex w-full items-center justify-between rounded-lg border bg-card px-3 py-2 text-left text-xs transition-colors hover:bg-muted/60 disabled:border-primary/40 disabled:bg-primary/5"
                    >
                      <div>
                        <p className="font-medium text-foreground">
                          {ROLE_LABELS[item.role]}
                        </p>
                        {item.stationName ? (
                          <p className="text-[11px] text-muted-foreground">
                            {item.stationName}
                          </p>
                        ) : null}
                      </div>
                      {isCurrent ? (
                        <HugeiconsIcon
                          icon={CheckmarkCircle02Icon}
                          strokeWidth={2}
                          className="size-4 text-primary"
                        />
                      ) : (
                        <span className="text-[11px] font-medium text-primary">
                          Switch
                        </span>
                      )}
                    </button>
                  </form>
                );
              })}
            </div>
          </div>

          {availableToAdd.length > 0 ? (
            <>
              <Separator />
              <div className="space-y-2">
                {!showAddRole ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="w-full justify-start gap-2"
                    onClick={() => setShowAddRole(true)}
                  >
                    <HugeiconsIcon
                      icon={Add01Icon}
                      strokeWidth={2}
                      className="size-3.5"
                    />
                    <span>Add another role to my account</span>
                  </Button>
                ) : (
                  <form action={addAction} className="space-y-3 rounded-lg border bg-muted/40 p-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-foreground">
                        Enable additional role
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowAddRole(false)}
                        className="text-[11px] text-muted-foreground hover:text-foreground"
                      >
                        Cancel
                      </button>
                    </div>

                    <div className="grid grid-cols-1 gap-1.5">
                      {availableToAdd.map((roleOption) => (
                        <label
                          key={roleOption}
                          className="flex cursor-pointer items-center gap-2 rounded-md border bg-background px-2.5 py-2 text-xs"
                        >
                          <input
                            type="radio"
                            name="role"
                            value={roleOption}
                            checked={newRole === roleOption}
                            onChange={() => setNewRole(roleOption)}
                            className="accent-primary"
                          />
                          <span className="font-medium">
                            {ROLE_LABELS[roleOption]}
                          </span>
                        </label>
                      ))}
                    </div>

                    {newRole === "station_manager" ? (
                      <div className="space-y-2">
                        <div className="space-y-1">
                          <Label htmlFor="add-station-name">Station Name</Label>
                          <Input
                            id="add-station-name"
                            name="stationName"
                            placeholder="e.g. FareFlow New Haven Station"
                            className="h-9 bg-background"
                            required
                          />
                        </div>
                        <div className="space-y-1">
                          <Label htmlFor="add-station-city">City / Area</Label>
                          <StationCityCombobox
                            id="add-station-city"
                            name="stationCity"
                            placeholder="Select city / area..."
                          />
                        </div>
                        <div className="space-y-1">
                          <Label htmlFor="add-station-address">
                            Address{" "}
                            <span className="text-muted-foreground">
                              (optional)
                            </span>
                          </Label>
                          <Input
                            id="add-station-address"
                            name="stationAddress"
                            placeholder="e.g. 14 Chime Avenue"
                            className="h-9 bg-background"
                          />
                        </div>
                      </div>
                    ) : null}

                    <Button
                      type="submit"
                      size="sm"
                      className="w-full"
                      disabled={isAdding}
                    >
                      {isAdding ? (
                        <>
                          <Spinner className="size-3.5" />
                          <span>Adding…</span>
                        </>
                      ) : (
                        "Enable & Switch"
                      )}
                    </Button>
                  </form>
                )}
              </div>
            </>
          ) : null}

          <Separator />

          <form action={signOutAction}>
            <Button
              type="submit"
              variant="destructive"
              size="sm"
              className="w-full gap-2"
            >
              <HugeiconsIcon
                icon={Logout01Icon}
                strokeWidth={2}
                className="size-3.5"
              />
              <span>Sign Out</span>
            </Button>
          </form>
        </div>
      </DialogContent>
    </Dialog>
  );
}
