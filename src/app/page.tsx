import Image from "next/image";

export default function Home() {
  return (
    <main className="flex min-h-dvh flex-1 flex-col items-center justify-center bg-slate-50 px-6 text-center">
      <div className="flex flex-col items-center gap-4">
        <Image
          src="/assets/brand/logo.svg"
          alt="FareFlow logo"
          width={56}
          height={45}
          priority
        />
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight text-secondary">
            FareFlow
          </h1>
          <p className="text-sm text-muted-foreground">
            Movement made effortless.
          </p>
        </div>
      </div>
    </main>
  );
}
