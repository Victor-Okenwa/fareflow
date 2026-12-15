
<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

<!-- BEGIN:nextjs-agent-feedback -->

## Report Next.js feedback

The project owner enabled `experimental.agentFeedback`, authorizing this feedback pass. When enabled, `next dev` writes this block and restores it if removed. Commit `AGENTS.md` with your work to keep the tree clean.

During the current user request, retain anonymized facts as feedback candidates for meaningful or recurring Next.js issues:

- Crashes, hangs, OOMs, or unexpected slowness
- Incorrect behavior, output, errors, or diagnostics
- Missing, unclear, or conflicting documentation
- Unexpected CLI, codemod, Skill, or upgrade behavior and non-obvious workarounds

Continue the current user request without reporting immediately. Routine debugging is not feedback. Verify changes before retaining them as feedback candidates. Never retain code, logs, paths, URLs, secrets, personal information, or project-specific data.

Retain qualifying friction even if it is later fixed or worked around; record the final outcome during the reporting pass.

Before the final response, run one reporting pass. If candidates remain, run `npx --no-install next internal agent-feedback-instructions` once from the directory whose `package.json` declares `next` without piping or truncating its output. Follow its output or error guidance. If a network sandbox blocks it, retry with network access; if it still returns no output, continue normally.

<!-- END:nextjs-agent-feedback -->

# FareFlow — Persistent Project Memory & Engineering Rules

> Full unabridged product brief, persona problem statements, schema catalog, and hackathon details live in `docs/PROJECT_CONTEXT.md`.

## 1. Project Identity & Mission

- **Name:** FareFlow — *"Movement made effortless."*
- **Category:** Mobility Payments & Merchant Management (Web app / Fintech / Web3).
- **Target Market:** Launching first in Enugu State, Nigeria commercial transport ecosystem (Keke tricycles, buses, taxis, Okadas, motor parks, filling stations) with future multi-state expansion in mind — use Enugu State locations, routes, and plate formats for seed data and realistic presets (never locations outside Enugu for initial launch data), **without** hardcoding `"Enugu"` into UI field names, headings, or generic app copy. Solving cash shortages, delayed bank transfers, fake transfer screenshots, manual station reconciliation, and pump-to-payment mismatches.
- **Core Rule:** Everyday users (passengers, Keke drivers, cashiers) must experience a familiar, fast mobile payment app with **zero exposed crypto/blockchain jargon** (`channel`, `preimage`, `HTLC`, etc.).
- **Hackathon:** *Show Me the Use Case: Fiber Network Product Hackathon* (Nervos Community Catalyst, Dec 4–18, 2026, CKBoost). Functional demos required; clearly separate **live Fiber settlement** from **simulated BLE discovery** and **simulated Wokwi hardware**.
- **Hackathon Judging Criteria (Top Priority for All Code Decisions):** Every feature and architectural choice must actively satisfy all criteria achievable in code:
  1. **Functional completeness** (real working end-to-end flows, no dead buttons)
  2. **User flow and experience** (fast, role-tailored mobile-first flows)
  3. **Relevance to Fiber Network and CKB** (real Fiber RPC settlement, selective CKB L1 where meaningful)
  4. **Technical soundness** (server-side verification, `BigInt` math, idempotency, strict role/refund guards)
  5. **User friendliness** (plain everyday payment language, zero crypto jargon)
  6. **Market viability** (practical Nigerian mobility & station workflows)
  7. **Documentation quality** (clear live vs. simulated boundaries, architecture, setup)
  8. **Practical usefulness** (solves cash shortage, fake transfer screenshots, pump reconciliation)
  9. **Potential for further development** (modular `src/features/`, P2 fleet/multi-state extensibility)

## 2. User Experiences & Multi-Role Model

FareFlow is **one unified Next.js application** with role-tailored, mobile-first interfaces — **NEVER** build one generic admin dashboard and adapt it for every role. A single user can hold multiple roles (e.g., `driver` + `passenger`) and switch `activeRole` in their session.

- **Roles (`USER_ROLES`):** `passenger`, `driver`, `station_cashier`, `station_manager` (plus future P2 `fleet`).
- **Flow 1 — Passenger → Driver (`P0`):**
  1. Passenger discovers nearby registered vehicles (simulated BLE beacon + auto-generated visual `displayCode` e.g. `KK-482KK` + plate number to prevent mis-selection).
  2. Passenger confirms fare and initiates a **real Fiber payment**.
  3. Backend executes/verifies via Fiber node RPC before marking `succeeded` (never trust frontend payment status).
  4. Driver receives trusted visual + audible confirmation (and simulated Wokwi beacon alert).
- **Flow 2 — Driver → Filling Station (`P1`):**
  1. Driver discovers participating station and identifies the exact pump via its unique QR code (e.g. `FF-NHV-P1`).
  2. Flexible `fuel_transactions` lifecycle (`initiated` → `dispensing` → `dispensed` → `paid` → `reconciled` | `cancelled`) — supports payment **before, during, or after** dispensing.
  3. Backend verifies Fiber payment and records it on the station dashboard.
- **Flow 3 — Station Refunds (`P1`):**
  - Fiber payments cannot be assumed reversible in-place — implement refunds as a **separate return-payment flow** referencing `originalTransactionId` and `refundTransactionId`.
  - Enforce `station_cashier` / `station_manager` permissions, require a `reason`, support multiple partial refunds, and enforce on the backend with `BigInt`:
    `Remaining refundable = Original payment amount − Sum(previous non-failed refunds)`.

## 3. Architecture Layers (`src/`)

Single Next.js repository using the **App Router** (NO monorepo, NO TurboRepo, NO pnpm, NO microservices).

| Layer | Location | Key Decisions & Current State |
|---|---|---|
| **Runtime & Tooling** | Root | Next.js `16.5.0`, React `19.3.1`, TypeScript 5, **Bun `1.3.2`**, Tailwind CSS `4.3.3`, `shadcn/ui` (`base-mira`, `@base-ui/react`, `@hugeicons/react`). `next.config.ts` has `cacheComponents: true`, `partialPrefetching: true`, `serverExternalPackages: ["@libsql/client"]`. |
| **Layer 1: App & Routing** | `src/app/`, `src/proxy.ts` | Route groups `(auth)`, `(passenger)`, `(driver)`, `(business)`, `(fleet)` and `api/`. Next.js 16 uses `src/proxy.ts` (not `middleware.ts`), `cacheComponents: true` (wrap `cookies()`/`getCurrentAuthContext()`/`requireRoleContext()` calls in `<Suspense>`). Keep business logic out of presentation components. |
| **Layer 2: UI, Brand & Theme** | `src/components/`, `src/app/globals.css`, `public/assets/brand/` | **Completed.** `Inter` (`--font-sans`) + `Geist_Mono` (`--font-mono`). `globals.css`: `--primary` = Royal Blue `#2563eb` (`#ffffff` fg), `--secondary` = Navy `#0f172a` (`#ffffff` fg); keep Tailwind's `teal` (`#14B8A6`), `slate` (`#F1F5F9`), `white` intact. `src/components/providers.tsx` wraps `ThemeProvider` (`light`), `TooltipProvider`, and Sonner `<Toaster position="top-right" duration={5000} />`. Logo SVG at `public/assets/brand/logo.svg` (`/assets/brand/logo.svg`). |
| **Layer 3: Domain Features** | `src/features/` | **`authentication` (`M3.1`–`M3.2`), `vehicles` (`M4.1`–`M4.2`), `payments` (`M2.3`, `M4.1`), `transactions` (`M4.2`)** completed. Introduce remaining modules incrementally: `discovery`, `stations`, `pumps`, `refunds`, `devices`, `fleet`. |
| **Layer 4: Database Foundation** | `src/lib/db/`, `drizzle/` | **Completed.** Drizzle ORM `0.45.4` + `@libsql/client` `0.18.0` (`file:./local.db` locally, `libsql://...` + `DATABASE_AUTH_TOKEN` for Turso on Vercel). **Do NOT add `import "server-only"`** in `src/lib/db/index.ts` (breaks standalone `bun run db:migrate` / `db:seed`). Store all monetary amounts as `text` smallest-unit integer strings (8 decimals; e.g. NGN `"20000000000"` = ₦200) for exact `BigInt` math. **Settlement asset is a real `NGN` xUDT on CKB Testnet** settled over Fiber UDT channels (`DEFAULT_ASSET` in `src/lib/currencies.ts`; always set `asset` explicitly on inserts — DB column defaults still say `CKB`). 11 tables in `src/lib/db/schema/{users,stations,vehicles,transactions,relations,index}.ts`; `fleets` & `fleet_vehicles` deferred to P2. |
| **Layer 5: Fiber Network Service** | `src/lib/fiber/`, `src/features/payments/` | **Completed (`M2.1`–`M2.3`).** Typed Fiber `v0.10.1` JSON-RPC client, `0x` hex/BigInt helpers, readiness diagnostic (`bun run fiber:check`), `/api/fiber/status` (`await connection()`), and idempotent payment orchestrator (`createPaymentInvoice`, `executeManagedPayment`, `verifyTransactionWithFiber`) verified against local node `http://localhost:8227` (`Fibt`, `CKB` + `RUSD`). Keep credentials strictly server-side (`typeof window !== "undefined"` guard; no `NEXT_PUBLIC_*`). |
| **Layer 6: Nervos CKB** | `src/lib/nervos/` | Use L1 CKB only where genuinely beneficial (verifiable registrations/ownership/anchors), never for routine dashboard CRUD. |
| **Layer 7: Discovery & Hardware** | `src/features/discovery/`, `src/features/devices/`, Wokwi | BLE is for local discovery/confirmation only — **never** offline settlement. Wokwi simulates `ESP32 + OLED + Buzzer + LED` via serial commands (`is_simulated = true` in `devices`). |

## 4. Development Priorities & Local Environment Gotchas

- **Milestone Tracking (`MILESTONE.md`):** Always use `MILESTONE.md` as the single source of truth to track where we are, decide what comes next, and check off (`[x]`) items as milestones are completed.
- **Priorities:** **P0** (Auth/multi-role sessions, `src/lib/fiber/` real RPC integration, verified Passenger → Driver flow) → **P1** (Simulated BLE & Wokwi beacon, Driver → Station QR fuel flow, station dashboard & partial refunds) → **P2** (Fleet, advanced reports, subscriptions).
- **DB Commands:** `bun run db:generate`, `bun run db:migrate`, `bun run db:push`, `bun run db:studio`, `bun run db:seed` (4 demo users: Tunde, multi-role Emeka + Keke `ENU-482-KK` / `KK-482KK` + `BLE-KEKE-042`, Amina & Chidi at **FareFlow Demo Station — New Haven** with `FF-NHV-P1`, `FF-NHV-P2`, `BLE-STN-NHV-01`).
- **Non-login shell PATH:** Always prepend `export VOLTA_HOME="$HOME/.volta" && export PATH="$HOME/.local/bin:$VOLTA_HOME/bin:$HOME/.nvm/versions/node/v24.10.0/bin:$PATH"` when running `bun` or `next build` so `node` v24.10.0 is resolved (without `node` on `PATH`, Bun tries to run `next build` under its own runtime and fails on `app-page-turbo.runtime.prod.js`).
- **Package Installs:** Use `bun add --network-concurrency=2 <pkg>` sequentially for large binary packages to avoid tarball truncation.
- **Typecheck Order:** `tsconfig.json` uses `"target": "ES2022"` for native `BigInt` literals. After `rm -rf .next`, run `bun run build` (or `bunx next typegen`) before `bunx tsc --noEmit` so `.next/types` (`LayoutProps`, etc.) exists. If changing `tsconfig.json` compiler options, delete `.next/cache/.tsbuildinfo` before re-running `bun run build`.
