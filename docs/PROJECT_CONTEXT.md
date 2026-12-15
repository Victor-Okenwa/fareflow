# FareFlow — Project Context, Architecture & Status Reference

> **Tagline:** Movement made effortless.
> **Category:** Mobility Payments & Merchant Management (Web application / Fintech / Web3)
> **Hackathon:** *Show Me the Use Case: Fiber Network Product Hackathon* (Nervos Community Catalyst, Dec 4–18, 2026, CKBoost)

---

## 1. Problem & Product Mission

FareFlow connects **passengers**, **commercial drivers** (Keke tricycles, buses, taxis, Okadas), **filling stations**, and (in P2) **fleet operators** in the Nigerian transportation ecosystem (launching with Enugu State first, built to expand across states) through fast, verifiable digital payments powered by **Fiber Network** and **Nervos CKB**.

### Real-World Problems Addressed
- **Passengers:** Insufficient physical cash, opaque fares, drivers refusing bank transfers, slow/unreliable payment confirmation.
- **Drivers:** Delayed bank transfer alerts, fake transfer screenshots, manual payment verification overhead, disorganized earnings records, friction paying for fuel.
- **Filling Stations:** Payment verification bottlenecks, manual reconciliation, difficulty tying payments to specific fuel pumps, overpayments/dispensing discrepancies, poor refund audit trails.
- **Transport Operators (P2):** Lack of centralized multi-vehicle/driver collection tracking and daily/periodic earnings visibility.

### UX & Product Principles
- **Simplicity & Familiarity:** Feel like a modern everyday payment app—never expose raw blockchain/payment-channel jargon to passengers, drivers, or station attendants.
- **Role-Tailored Interfaces:** Distinct mobile-first experiences for Passenger, Driver, and Station/Business—never a generic admin dashboard reused for all roles.
- **Verifiable Trust:** Never display a successful payment state before the server verifies settlement with Fiber Network.
- **Multi-Role Support:** One user account can hold multiple roles (e.g., Driver + Passenger) and switch `activeRole`.

---

## 2. Technology Stack & Repository Conventions

| Area | Choice | Notes |
|---|---|---|
| Framework | Next.js `16.5.0` (App Router) | `cacheComponents: true`, `partialPrefetching: true`, `serverExternalPackages: ["@libsql/client"]` |
| Language | TypeScript `^5` | Strict mode; `@/*` maps to `./src/*` |
| Runtime / Package Mgr | Bun `1.3.2` + Node `v24.10.0` | Use Bun for scripts/installs (`--network-concurrency=2` for large binaries); keep Node in PATH for `next build` |
| UI & Styling | Tailwind CSS `4.3.3`, `shadcn/ui` (`base-mira`), `@hugeicons/react`, `sonner` | `Inter` (`--font-sans`), `Geist_Mono` (`--font-mono`) |
| Database | SQLite + Drizzle ORM `0.45.4` + `@libsql/client` `0.18.0` | Local `file:./local.db` in dev; Turso (`libsql://...`) on Vercel |
| Payments & L1 | Fiber Network (`src/lib/fiber/`) + Nervos CKB (`src/lib/nervos/`) | Server-only RPC & credentials. Settlement unit is an `NGN` xUDT issued on CKB Testnet (`bun run ckb:ngn`), moved over Fiber UDT channels; second local node in `.fiber-node2/` (RPC `:8229`) |
| Hardware Simulation | Wokwi (ESP32 + OLED + Buzzer + LED) | Serial confirmation simulation (Wokwi does not emulate BLE) |
| Hosting | Vercel | Single repository (no monorepo, no TurboRepo, no pnpm, no microservices) |

### Brand & Theme (`src/app/globals.css`, `src/components/providers.tsx`, `public/assets/brand/`)
- **Primary:** Royal Blue `#2563EB` (`--primary`, `--ring`, `--sidebar-primary`, `#ffffff` foreground)
- **Secondary:** Navy `#0F172A` (`--secondary`, `#ffffff` foreground)
- **Supporting Palette:** Teal `#14B8A6`, Light Slate `#F1F5F9`, White `#FFFFFF` (use Tailwind defaults)
- **Logo:** `public/assets/brand/logo.svg` (served at `/assets/brand/logo.svg`)
- **Global Providers:** `ThemeProvider` (default `light`), `TooltipProvider`, Sonner `<Toaster position="top-right" duration={5000} />`

---

## 3. Application Layers (`src/`)

```text
src/
  app/
    (auth)/          # Registration, login, multi-role onboarding/switching
    (passenger)/     # Nearby vehicle discovery, fare confirmation, Fiber payment, receipts
    (driver)/        # Live incoming fare confirmations, beacon view, earnings, fuel payments
    (business)/      # Station dashboard, pumps & QR codes, reconciliation, refunds, permissions
    (fleet)/         # [P2] Multi-vehicle & driver fleet management
    api/             # Server route handlers (Fiber RPC orchestration, verification, webhooks/SSE)
  components/
    ui/              # shadcn/ui primitives (base-mira + Hugeicons + Tooltip + Sonner)
    shared/          # Reusable domain UI without business logic
    layout/          # Role-specific shells & navigation
  features/          # Domain modules introduced incrementally as needed
  lib/
    db/              # [DONE] Drizzle client, schema/*, migrate.ts, seed.ts
    fiber/           # [DONE] Server-only Fiber v0.10.1 RPC client, readiness check, hex helpers
    nervos/          # [LATER] Selective CKB L1 verification/registration helpers
    validation/      # Zod/server input schemas
    utils/           # Shared utilities (including cn & smallest-unit BigInt formatting)
drizzle/             # Generated SQL migrations (0000_lying_korvac.sql)
public/assets/brand/ # Brand SVG & visual assets
```

---

## 4. Database Foundation (`src/lib/db/`) — Completed

- **Client (`src/lib/db/index.ts`):** `@libsql/client` singleton cached on `globalThis` in development; exports `db`, `client`, `Database`. Intentionally omits `import "server-only"` so Bun CLI scripts (`db:migrate`, `db:seed`) run cleanly.
- **Precision Rule:** All monetary amounts are stored as `text` smallest-unit integer strings (e.g., `1 CKB = 100,000,000 shannons`; `"10000000000"` = `100 CKB`) and computed with `BigInt` on the server.
- **11 Core Tables (`src/lib/db/schema/`):**
  - `users.ts`: `users`, `user_roles` (`passenger`, `driver`, `station_cashier`, `station_manager`, optional `station_id`), `sessions` (`active_role`), `driver_profiles`
  - `stations.ts`: `stations`, `pumps` (unique `qr_code`, `fuel_type`: `PMS | AGO | DPK`)
  - `vehicles.ts`: `vehicles` (`vehicle_type`: `keke | bus | taxi | okada`, auto-generated short `display_code` like `KK-482KK` from vehicle prefix + plate characters after first dash), `devices` (`vehicle_beacon | station_beacon`, `is_simulated` boolean)
  - `transactions.ts`:
    - `transactions` (`idempotency_key`, `purpose`, `destination_type`, `status`: `pending | processing | succeeded | failed | expired`, `fiber_payment_hash`, `fiber_invoice`, `fiber_preimage`, `verified_at`)
    - `fuel_transactions` (`lifecycle_status`: `initiated | dispensing | dispensed | paid | reconciled | cancelled` — supports paying before, during, or after fueling)
    - `refunds` (`original_transaction_id`, `refund_transaction_id`, `initiated_by_user_id`, `approved_by_user_id`, `reason`, `status`)
  - `relations.ts` & `index.ts`: Bidirectional Drizzle relations and barrel exports.
- **Deferred (P2):** `fleets`, `fleet_vehicles`, `passenger_profiles`.

### Demo Seed Personas (`bun run db:seed`, password: `fareflow-demo-2026`)
| ID | Name | Phone | Roles | Assets / Scope |
|---|---|---|---|---|
| `demo-user-tunde` | Tunde Adeyemi | `+2348010000001` | `passenger` | Demo passenger |
| `demo-user-emeka` | Emeka Okafor | `+2348010000002` | `driver`, `passenger` | Keke `ENU-482-KK` (`KK-482KK`, `Ogbete Main Market → New Haven`, `100 CKB`), simulated beacon `BLE-KEKE-042` |
| `demo-user-amina` | Amina Bello | `+2348010000003` | `station_manager` | Owns **FareFlow Demo Station — New Haven** (`demo-station-newhaven`, Enugu), Pump 1 (`PMS`, `FF-NHV-P1`), Pump 2 (`AGO`, `FF-NHV-P2`), beacon `BLE-STN-NHV-01` |
| `demo-user-chidi` | Chidi Nwosu | `+2348010000004` | `station_cashier` | Cashier scoped to `demo-station-newhaven` |

---

## 5. Fiber, CKB, BLE & Hardware Rules

1. **Fiber Network (`https://www.fiber.world/docs`):**
   - Study RPC API (`new_invoice`, `send_payment`, `get_payment`, node/channel/liquidity RPCs) before writing `src/lib/fiber/`.
   - Never expose node credentials or private keys to browser code.
   - Never fabricate or mark a Fiber payment `succeeded` without server-side RPC verification.
   - Support partial/full station refunds as separate return-payment transactions with strict `BigInt` remaining-balance enforcement.
2. **BLE & Wokwi Simulation Boundaries:**
   - BLE is strictly for nearby device discovery and local confirmation UX—it does **not** perform offline Fiber settlement.
   - Always clearly label simulated BLE discovery and Wokwi ESP32 serial simulation (`isSimulated: true`) in UI and hackathon documentation.
3. **Commercial Viability (Nigeria):**
   - Fiber does not directly settle NGN; hackathon demos use supported Fiber assets (e.g., `CKB` / supported stablecoins) while documenting NGN liquidity/settlement partners and regulatory requirements for real-world rollout.

---

## 6. Milestone Tracker

> For the detailed, category-by-category execution plan—including the dedicated **Wokwi hardware simulation & software-to-hardware test matrix**—see [MILESTONE.md](../MILESTONE.md).

- [x] **Category 1 (M1.1–M1.3) — Platform Foundation, DB & Memory:** `src/` migration, Brand/UI tokens, Drizzle SQLite/Turso schema (`0000_lying_korvac.sql`), idempotent demo seed, `AGENTS.md`, `PROJECT_CONTEXT.md`, and `MILESTONE.md`.
- [x] **Category 2 (M2.1–M2.3) — Fiber Network Payment Rail (`src/lib/fiber/`, `src/features/payments/`):** Local Fiber `v0.10.1` RPC client (`http://localhost:8227`, `Fibt`, `CKB` + `RUSD`), `/api/fiber/status`, `bun run fiber:check`, idempotent payment orchestrator, and 7 passing unit/integration tests.
- [x] **Category 3 (M3.1–M3.2) — Auth, Multi-Role Sessions & Role-Tailored UX:** Supabase Auth (Email + Password & Google OAuth via `@supabase/ssr` & `src/proxy.ts`), Drizzle `users.supabase_id` sync (`0001_lying_tyger_tiger.sql`), `/onboarding`, `RoleSwitcherMenu`, and Passenger / Driver / Station mobile-first shells.
- [~] **Category 4 — Core Mobility Payment Flows (`P0` → `P1`):** `M4.1`–`M4.2` Passenger → Driver fare flow, vehicle registration (auto short-code & plate dash validation), receipts & driver live Web Audio alerts completed; `M4.3`–`M4.4` Driver → Station QR fuel flow & partial refunds next.
- [ ] **Category 5 — Discovery, Wokwi Hardware & Simulation Testing (`P1`):** Simulated BLE discovery, Wokwi ESP32 + OLED + Buzzer + LED circuit/firmware, software-to-Wokwi bridge, and S1–S6 test matrix.
- [ ] **Category 6 — Testing, Deployment & Hackathon Submission:** End-to-end invariant checks, Turso + Vercel deploy, README breakdown, and demo video.
