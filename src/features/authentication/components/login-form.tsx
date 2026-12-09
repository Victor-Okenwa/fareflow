"use client";

import * as React from "react";
import Link from "next/link";
import { toast } from "sonner";
import { GoogleOAuthButton } from "@/components/shared/google-oauth-button";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Spinner } from "@/components/ui/spinner";
import { signInWithEmailAction } from "@/features/authentication/actions";

export function LoginForm({
  nextPath,
  callbackError,
}: {
  nextPath?: string;
  callbackError?: string;
}) {
  const [state, formAction, isPending] = React.useActionState(
    signInWithEmailAction,
    null
  );

  React.useEffect(() => {
    if (state?.error) {
      toast.error("Sign in failed", { description: state.error });
    }
  }, [state]);

  React.useEffect(() => {
    if (callbackError) {
      toast.error("Sign in interrupted", {
        description: "Please try signing in again.",
      });
    }
  }, [callbackError]);

  return (
    <Card className="w-full border-border/80 shadow-sm">
      <CardHeader className="space-y-1">
        <CardTitle className="text-lg font-semibold">
          Sign in to FareFlow
        </CardTitle>
        <CardDescription>
          Pay fares, receive driver alerts, or manage your filling station.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        <GoogleOAuthButton nextPath={nextPath} />

        <div className="relative flex items-center gap-3">
          <Separator className="flex-1" />
          <span className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
            or with email
          </span>
          <Separator className="flex-1" />
        </div>

        <form action={formAction} className="space-y-4">
          {nextPath ? (
            <input type="hidden" name="next" value={nextPath} />
          ) : null}

          <div className="space-y-1.5">
            <Label htmlFor="login-email">Email</Label>
            <Input
              id="login-email"
              name="email"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              className="h-10"
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="login-password">Password</Label>
            <Input
              id="login-password"
              name="password"
              type="password"
              autoComplete="current-password"
              placeholder="Enter your password"
              className="h-10"
              required
            />
          </div>

          {state?.error ? (
            <div
              role="alert"
              className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
            >
              {state.error}
            </div>
          ) : null}

          <Button
            type="submit"
            size="lg"
            className="h-11 w-full text-sm font-medium"
            disabled={isPending}
          >
            {isPending ? (
              <>
                <Spinner className="size-4" />
                <span>Signing in…</span>
              </>
            ) : (
              "Sign In"
            )}
          </Button>
        </form>

        <p className="text-center text-xs text-muted-foreground">
          New to FareFlow?{" "}
          <Link
            href="/register"
            className="font-medium text-primary hover:underline"
          >
            Create an account
          </Link>
        </p>
      </CardContent>
    </Card>
  );
}
