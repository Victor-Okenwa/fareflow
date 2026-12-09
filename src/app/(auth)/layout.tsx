import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-1 flex-col items-center justify-center bg-slate-50 px-4 py-8">
      <div className="w-full max-w-md space-y-6">
        <Link
          href="/"
          className="flex items-center justify-center gap-2.5 text-center"
        >
          <Image
            src="/assets/brand/logo.svg"
            alt="FareFlow logo"
            width={40}
            height={32}
            priority
          />
          <div className="text-left">
            <p className="text-lg font-semibold leading-none tracking-tight text-secondary">
              Fare<span className="text-primary">Flow</span>
            </p>
            <p className="text-[11px] text-muted-foreground">
              Movement made effortless.
            </p>
          </div>
        </Link>

        {children}
      </div>
    </div>
  );
}
