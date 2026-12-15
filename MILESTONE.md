# FareFlow — Engineering & Simulation Milestones

> **Tagline:** Movement made effortless.
> **Hackathon:** *Show Me the Use Case: Fiber Network Product Hackathon* (Nervos Community Catalyst, Dec 4–18, 2026)
> **Companion Docs:** [AGENTS.md](./AGENTS.md) · [docs/PROJECT_CONTEXT.md](./docs/PROJECT_CONTEXT.md)

---

## High-Level Category Roadmap

| Category | Priority | Focus | Status |
|---|---|---|---|
| **Category 1 — Core Platform Foundation & Data Layer** | `P0` | `src/` structure, Brand/UI, Drizzle SQLite/Turso DB, Demo Seed, Docs | ✅ Completed |
| **Category 2 — Fiber Network Payment Rail & Server Verification** | `P0` | Local Fiber RPC client, invoice/payment/verification, idempotency | ✅ Completed (`M2.1`–`M2.3`; `M2.4` optional) |
| **Category 3 — Identity, Multi-Role Sessions & Role-Tailored UX** | `P0` | Supabase Auth (Email + Google), `activeRole` switcher, Passenger / Driver / Station shells | ✅ Completed |
| **Category 4 — Core Mobility Payment Flows** | `P0` → `P1` | Passenger → Driver, Driver → Station QR fuel flow, Partial Refunds | 🚧 In Progress (`M4.1`–`M4.2` ✅; `M4.3`–`M4.4` Next Up) |
| **Category 5 — Discovery, Wokwi Hardware & Software-Hardware Simulation** | `P1` | Simulated BLE discovery, Wokwi ESP32 circuit/firmware, bridge & tests | ⏳ Pending |
| **Category 6 — Testing, Deployment & Hackathon Submission** | `P0`/`P1` Gate | End-to-end invariants, Vercel + Turso deploy, demo video & docs | ⏳ Pending |
| **Category 7 — Post-Hackathon Roadmap** | `P2` | Fleet management, subscriptions, physical BLE hardware, NGN rails | 🗓️ Deferred |

---

## Live vs. Simulated Boundary Matrix

Hackathon submissions must clearly separate real on-chain/channel settlement from simulated hardware and discovery:

| Component | Mode | How It Works |
|---|---|---|
| **Fiber Payments (`src/lib/fiber/`)** | **Live / Real** | Server-side JSON-RPC calls to local/hosted Fiber node (`new_invoice`, `send_payment`, settlement & preimage verification). Never fabricated. |
| **Database & Refund Invariants (`src/lib/db/`)** | **Live / Real** | SQLite (`local.db`) / Turso (`libsql://`), `BigInt` smallest-unit accounting, server-enforced remaining refundable cap. |
| **BLE Discovery (`src/features/discovery/`)** | **Simulated (Disclosed)** | Simulates nearby vehicle (`BLE-KEKE-042`) & station (`BLE-STN-NHV-01`) beacons (`isSimulated: true`) with visual `displayCode` disambiguation. **Never** performs offline settlement. |
| **Wokwi ESP32 Vehicle Beacon (`hardware/wokwi/`)** | **Simulated (Disclosed)** | Virtual ESP32 + SSD1306 OLED + Buzzer + LED in Wokwi triggered via serial confirmation payload only **after** backend Fiber RPC verification succeeds. |

---

## Category 1 — Core Platform Foundation & Data Layer (`P0`)

### M1.1 App Scaffold, `src/` Migration & Brand Design System
- [x] Migrate Next.js `16.5.0` App Router project into `src/` (`tsconfig.json` `@/* -> ./src/*`, `components.json` `src/app/globals.css`).
- [x] Configure `Inter` (`--font-sans`), `Geist_Mono` (`--font-mono`), Royal Blue `#2563EB` (`--primary`), and Navy `#0F172A` (`--secondary`) while preserving Tailwind `teal`, `slate`, and `white`.
- [x] Configure `shadcn/ui` (`base-mira`, `@hugeicons/react`), global `TooltipProvider`, and Sonner `<Toaster position="top-right" duration={5000} />` in `src/components/providers.tsx`.
- [x] Add FareFlow brand logo SVG at `public/assets/brand/logo.svg`.
- **Done Criteria:** Clean `bun run build && bunx tsc --noEmit` with brand tokens and global providers active.

### M1.2 Database Foundation (SQLite + Turso-Ready Drizzle ORM)
- [x] Install `drizzle-orm`, `@libsql/client`, and `drizzle-kit`; configure `drizzle.config.ts` and `next.config.ts` (`serverExternalPackages: ["@libsql/client"]`).
- [x] Implement 11-table P0/P1 modular schema under `src/lib/db/schema/` (`users`, `user_roles`, `sessions`, `driver_profiles`, `stations`, `pumps`, `vehicles`, `devices`, `transactions`, `fuel_transactions`, `refunds`) storing amounts as `text` smallest-unit integer strings for `BigInt` math.
- [x] Generate migration `drizzle/0000_lying_korvac.sql`, run `db:migrate`, and implement idempotent demo seed (`src/lib/db/seed.ts`) with Tunde, multi-role Emeka + Keke `ENU-482-KK` (`KK-482KK`, `BLE-KEKE-042`), Amina, Chidi, and **FareFlow Demo Station — New Haven** (`FF-NHV-P1`, `FF-NHV-P2`, `BLE-STN-NHV-01`).
- **Done Criteria:** `db:generate`, `db:migrate`, double `db:seed`, and Drizzle relational queries verified with zero errors.

### M1.3 Persistent Project Memory & Documentation
- [x] Persist rules, architecture layers, and environment gotchas in `AGENTS.md` (keeping Next.js managed blocks intact).
- [x] Write comprehensive companion context in `docs/PROJECT_CONTEXT.md`.
- [x] Create `MILESTONE.md` covering software, Fiber, and Wokwi hardware simulation testing.
- **Done Criteria:** All project memory and planning documents cross-linked and under rule byte budgets.

---

## Category 2 — Fiber Network Payment Rail & Server Verification (`P0`)

### M2.1 Fiber Documentation Audit & Local Node Readiness
- [x] Study official Fiber Network documentation (`https://www.fiber.world/docs`) covering RPC API, payments, invoices, channels, routing, liquidity, and auth.
- [x] Verify local Fiber node(s) RPC URL(s), authentication configuration, open payment channels, and funded asset(s) (`CKB` and/or supported UDTs).
- [x] Document required environment variables in `.env.example` (e.g. `FIBER_RPC_URL`, optional payer/payee node URLs, RPC bearer token if enabled).
- **Done Criteria:** Local Fiber node responds to live JSON-RPC `node_info` / channel queries from a server script without errors.

### M2.2 Server-Only Fiber RPC Client (`src/lib/fiber/`)
- [x] Create typed JSON-RPC client (`src/lib/fiber/client.ts`) strictly on the server (never expose node URLs or auth tokens to `NEXT_PUBLIC_*` or client components).
- [x] Implement core operations verified against Fiber RPC docs: node/channel health check, invoice creation, payment initiation, and payment status / preimage lookup.
- [x] Handle network timeouts, insufficient liquidity, route failures, and expired invoices cleanly with structured errors.
- **Done Criteria:** Automated server verification script creates a real invoice, pays it via Fiber, and confirms settled status + preimage.

### M2.3 Payment Orchestration & Idempotency (`src/features/payments/`)
- [x] Implement server-side payment lifecycle (`pending` → `processing` → `succeeded` | `failed` | `expired`) backed by `transactions.idempotencyKey`.
- [x] Enforce invariant: `verifiedAt` and `status = "succeeded"` are written **only** after backend Fiber RPC confirmation.
- [x] Prevent duplicate payment execution when users double-tap or retry with the same `idempotencyKey`.
- **Done Criteria:** Repeat submissions with the same `idempotencyKey` return the existing transaction without initiating a second Fiber payment.

### M2.5 Native `NGN` xUDT on CKB Testnet + Fiber Channel (`src/lib/nervos/`, `src/lib/currencies.ts`)
- [x] Phase A: `bun run ckb:ngn <init|balance|mint>` issues/mints a real `NGN` xUDT on CKB Testnet L1 (8 base decimals, 2 kobo UI decimals) and prints the Fiber `udt_whitelist` block.
- [x] Phase B: dual local Fiber nodes (`:8227` payee, `:8229` payer via `.fiber-node2/`) both whitelist `NGN`; `bun run fiber:open-ngn-channel` opened a `ChannelReady` 2,000,000 NGN channel; `bun run fiber:check` verifies NGN invoice lifecycle.
- [x] Phase C: `src/lib/fiber/molecule.ts` verifies invoice `udt_script` against the whitelisted NGN script; orchestrator defaults to `NGN` and rejects wrong-asset withdrawals.
- [x] Phase D: seed, fares, wallet, receipts, driver and station screens display `₦` (`formatCurrencyDisplay`); DB column defaults left as `CKB` (no table-rebuild migration) because every insert now sets `asset` explicitly.

### M2.4 Optional Nervos CKB L1 Verification Anchor (`src/lib/nervos/`)
- [ ] Evaluate whether a lightweight CKB L1 anchor (e.g., vehicle/station registration digest or settlement receipt hash) adds genuine value without jeopardizing P0/P1 delivery.
- [ ] Implement strictly if time permits; never place routine dashboard CRUD on L1.
- **Done Criteria:** Optional L1 proof link resolves cleanly on testnet explorer if enabled.

---

## Category 3 — Identity, Multi-Role Sessions & Role-Tailored UX (`P0`)

### M3.1 Authentication & Multi-Role Session Engine (`src/features/authentication/`, `src/app/(auth)/`)
- [x] Integrate **Supabase Auth** (`@supabase/ssr`, `@supabase/supabase-js`) supporting Email + Password and **Google OAuth** (`/auth/callback`, `src/proxy.ts`).
- [x] Sync Supabase Auth identities into Drizzle `users` (`supabaseId`, `avatarUrl`, `activeRole`) and `user_roles` (`passenger | driver | station_cashier | station_manager`) via migration `0001_lying_tyger_tiger.sql`.
- [x] Build onboarding flow (`/onboarding`), multi-role switcher (`switchActiveRoleAction`, `addUserRoleAction`, `RoleSwitcherMenu`), and server-enforced `requireRoleContext` guards.
- **Done Criteria:** Users can sign in with Email or Google, complete role onboarding, switch active roles safely on the server, and access only shells permitted for their roles.

### M3.2 Role-Tailored Mobile-First App Shells
- [x] Build distinct navigation & mobile-first layouts under `src/app/(passenger)/`, `src/app/(driver)/`, and `src/app/(business)/` (never reuse one generic admin shell for every user).
- [x] Enforce plain, familiar everyday payment language (zero crypto/HTLC/preimage jargon in passenger, driver, or cashier screens).
- **Done Criteria:** All three experiences render cleanly at `375px` mobile width and desktop widths with consistent FareFlow branding.

---

## Category 4 — Core Mobility Payment Flows (`P0` → `P1`)

### M4.1 Passenger → Driver Fare Payment Flow (`P0`)
- [x] **Deliverables:** `src/app/(passenger)/`, `src/features/vehicles/`, `src/app/api/payments/`
- [x] Display nearby discovered vehicles with auto-generated `displayCode` (e.g. `KK-482KK`), `plateNumber` (`ENU-482-KK`), route (`Ogbete Main Market → New Haven`), and fare.
- [x] Passenger confirms fare (editable or default fare) and initiates a real Fiber payment.
- [x] Show clear real-time status (`Pending` → `Confirming` → `Paid` / `Failed`) and generate a shareable/viewable payment receipt + history list.
- **Done Criteria:** Tunde pays Emeka end-to-end via real Fiber RPC; receipt and transaction history persist in SQLite/Turso.

### M4.2 Driver Live Payment Confirmation & Earnings (`P0`)
- [x] **Deliverables:** `src/app/(driver)/`, `src/features/transactions/`
- [x] Driver dashboard polls or subscribes via SSE to backend-verified incoming payments (`status === "succeeded"`).
- [x] Play audible chime (Web Audio API / sound alert) + show high-contrast visual confirmation card and Sonner toast on verified arrival.
- [x] Provide driver vehicle view, daily/total earnings breakdown, and transaction history.
- **Done Criteria:** Driver screen updates automatically with verified fare amount, passenger display name, and audible alert only after backend Fiber verification.

### M4.3 Driver → Filling Station & Pump QR Flow (`P1`)
- [ ] **Deliverables:** `src/app/(driver)/fuel/`, `src/features/stations/`, `src/features/pumps/`
- [ ] Allow driver to discover participating station (`FareFlow Demo Station — New Haven`) and identify the exact pump via QR scan or manual pump code (`FF-NHV-P1`, `FF-NHV-P2`).
- [ ] Support flexible `fuel_transactions` lifecycle (`initiated` → `dispensing` → `dispensed` → `paid` → `reconciled` | `cancelled`) so payment can happen **before, during, or after** fueling.
- [ ] Execute real Fiber payment tied to `stationId`, `pumpId`, and `fuelTransactionId`.
- **Done Criteria:** Driver completes a pump-linked fuel payment before or after dispensing and sees the fuel receipt in history.

### M4.4 Station Operations Dashboard & Partial Refund Engine (`P1`)
- [ ] **Deliverables:** `src/app/(business)/`, `src/features/refunds/`
- [ ] **Cashier view:** Live incoming pump payments, pump status, and quick confirmation indicators.
- [ ] **Manager view:** Station totals, pump reconciliation (`expectedAmount` vs `dispensedAmount` vs paid), staff role management, and refund controls.
- [ ] **Refund workflow:** Enforce `station_cashier` / `station_manager` permissions, require `reason`, implement refund as a **separate Fiber return payment** referencing `originalTransactionId` and `refundTransactionId`, and enforce on backend with `BigInt`:
  `Remaining refundable = Original payment amount − Sum(previous non-failed refunds)`.
- **Done Criteria:** Multiple partial refunds work end-to-end; attempting to refund `1` shannon over remaining refundable balance is rejected with `400/422`.

---

## Category 5 — Discovery, Wokwi Hardware & Software-Hardware Simulation (`P1`)

> **Why this category has dedicated testing milestones:** Wokwi simulates the physical ESP32 + OLED + Buzzer + LED circuit and firmware, but Wokwi does **not** emulate ESP32 BLE radio communication. We therefore isolate simulated BLE discovery from the verified Wokwi serial bridge and verify both independently and together.

### Software-to-Wokwi Verified Confirmation Flow

```mermaid
sequenceDiagram
    participant P as Passenger App
    participant API as FareFlow Server API
    participant F as Local Fiber Node RPC
    participant DB as SQLite / Turso DB
    participant D as Driver App / Bridge
    participant W as Wokwi ESP32 (Serial)

    P->>API: Confirm fare for KK-42 (idempotencyKey)
    API->>F: new_invoice + send_payment
    F-->>API: Settled (payment_hash + preimage)
    API->>DB: Update status = succeeded, verifiedAt
    API-->>P: Verified Receipt
    API-->>D: Push verified confirmation + beacon payload
    D->>W: Serial: CONFIRM|KK-42|100 CKB|<txRef>
    W->>W: Show amount on OLED + Sound Buzzer + Light Green LED
    Note over W: Auto-reset to "READY - KK-42" after 8s
```

### M5.1 Simulated BLE Discovery Layer (`src/features/discovery/`)
- [ ] Implement simulated proximity beacon scanner returning registered nearby devices (`BLE-KEKE-042` for Keke `KK-42`, `BLE-STN-NHV-01` for New Haven Station) from `devices` table (`isSimulated: true`).
- [ ] Support simulating multiple nearby vehicles at a motor park so the UI tests `displayCode` (`KK-42`) + `plateNumber` (`ENU-482-KK`) disambiguation before payment.
- [ ] Display an unmistakable **"Simulated BLE Discovery"** indicator in the UI and clearly note that BLE is discovery-only (settlement always runs through Fiber).
- **Done Criteria:** Passenger can scan/select `KK-42` from simulated nearby beacons and avoid selecting an adjacent decoy vehicle.

### M5.2 Wokwi Virtual ESP32 Beacon Circuit & Firmware (`hardware/wokwi/`)
- [ ] Create `hardware/wokwi/diagram.json` wiring:
  - `board-esp32-devkit-c-v4`
  - `board-ssd1306` OLED (I2C: SDA `GPIO 21`, SCL `GPIO 22`)
  - `wokwi-buzzer` Piezo Buzzer (`GPIO 15`)
  - `wokwi-led` Green Confirmation LED (`GPIO 2` + resistor)
  - `wokwi-led` Blue Standby / Status LED (`GPIO 4` + resistor)
- [ ] Create `hardware/wokwi/sketch.ino` firmware supporting:
  - Idle/Standby OLED state (`FareFlow Beacon` / `Vehicle: KK-42` / `Waiting for fare...`).
  - Serial line parser (`115200 baud`) accepting verified confirmation commands (e.g., `CONFIRM|KK-42|100 CKB|FF-9A21`) and error/test commands (`FAIL|...`, `PING`).
  - Confirmation sequence: update OLED with verified amount & ref, sound dual-tone confirmation chime on buzzer, illuminate Green LED for `8s`, then cleanly return to Standby state.
- [ ] Add `hardware/wokwi/README.md` with step-by-step instructions to load and test in `https://wokwi.com`.
- **Done Criteria:** Pasting a `CONFIRM|...` serial line into Wokwi's Serial Monitor reliably drives the OLED, buzzer, and LED and resets cleanly.

### M5.3 Software-to-Wokwi Bridge & In-App Virtual Beacon Mirror (`src/features/devices/`)
- [ ] Add server endpoint / helper that formats a Wokwi serial payload **only** for transactions where `status === "succeeded"` and `verifiedAt !== null`.
- [ ] Build an **In-App Virtual Beacon Panel** on the Driver screen (mirroring the exact OLED + LED + audio buzzer state in real time for remote/online hackathon judges).
- [ ] Provide **one-click "Copy Serial Command"** and optional **Web Serial API** direct send button (for Chromium browsers connected to a Wokwi/physical serial bridge or ESP32) so developers can test software → Wokwi hardware seamlessly.
- **Done Criteria:** A live Fiber payment immediately updates the Driver Virtual Beacon UI and produces the exact verified serial string that triggers the Wokwi ESP32 simulation.

### M5.4 Software + Hardware Simulation Test Matrix
Run and record results for all 6 end-to-end simulation scenarios before moving to Category 6:
- [ ] **S1 — Verified Fare → Wokwi Alert:** Passenger pays `KK-42` via Fiber → backend verifies → Driver Virtual Beacon & Wokwi Serial Monitor receive `CONFIRM|KK-42|...`, OLED shows amount, buzzer chimes, Green LED lights and resets.
- [ ] **S2 — Unverified / Failed Payment Guard:** Simulate a failed or pending Fiber payment → verify **no** `CONFIRM|` payload is generated and Driver/Wokwi beacon stays in standby (anti-fake-screenshot protection).
- [ ] **S3 — Idempotency / Double-Tap Guard:** Re-submit the same `idempotencyKey` → verify only 1 Fiber payment and 1 beacon alert occur.
- [ ] **S4 — Multi-Vehicle Proximity Disambiguation:** Display 2+ simulated Keke beacons in range → verify passenger must confirm `displayCode` + `plateNumber` before paying.
- [ ] **S5 — Station Pump QR + Flexible Fuel Timing:** Scan/enter `FF-NHV-P1` (`Pump 1`), pay **before** dispensing and **after** dispensing in separate runs → verify both map to `fuel_transactions` and appear in Cashier/Manager dashboard.
- [ ] **S6 — Partial Refunds & Over-Refund Block:** Issue two partial refunds against a verified fuel payment → verify Fiber return payments succeed and a 3rd refund exceeding `Remaining refundable` is rejected on the server.

---

## Category 6 — Testing, Deployment & Hackathon Submission (`P0` / `P1` Gate)

### M6.1 End-to-End Verification & Production Build
- [ ] Add automated verification tests/scripts for `BigInt` refund math, idempotency invariants, and Fiber RPC error paths.
- [ ] Verify mobile-first layouts (`375px`) and desktop station dashboard (`1280px`) with zero console errors.
- [ ] Run `bun run build && bunx tsc --noEmit && bun run lint` cleanly.
- **Done Criteria:** Zero TypeScript, ESLint, or Next.js build errors; all S1–S6 tests passing.

### M6.2 Hosted Deployment (Vercel + Turso + Fiber Access)
- [ ] Provision production Turso database, apply Drizzle migrations (`DATABASE_URL` + `DATABASE_AUTH_TOKEN`), and run `db:seed` for demo personas.
- [ ] Deploy Next.js app to Vercel and confirm Fiber node connectivity strategy for live judging (public testnet node / tunneled local node endpoint with auth).
- **Done Criteria:** Hosted Vercel URL completes live demo flows end-to-end.

### M6.3 Hackathon Submission Package (Due Dec 18, 2026)
- [ ] Update root `README.md` with project summary, Fiber Network technical breakdown, architecture diagram, and explicit **Live vs. Simulated** disclosure.
- [ ] Document Nigerian market research, target users, user acquisition / GTM strategy, and real-world NGN liquidity/regulatory roadmap.
- [ ] Record end-to-end demo video showing: Passenger simulated BLE discovery → real Fiber payment → Driver + Wokwi ESP32 OLED/Buzzer/LED confirmation → Driver Pump QR fuel payment → Station dashboard & partial refund.
- **Done Criteria:** All CKBoost submission requirements verified and uploaded.

---

## Category 7 — Post-Hackathon Roadmap (`P2` — Deferred)

- [ ] **Fleet Management (`(fleet)/`, `fleets`, `fleet_vehicles`):** Multi-vehicle registration, driver assignments, park/operator collection tracking, fleet earnings reports.
- [ ] **Merchant Monetization:** Station SaaS subscriptions, multi-branch reporting, premium driver earnings & expense exports.
- [ ] **Physical Hardware & Real BLE:** Flash firmware onto physical ESP32 + BLE GATT advertising/notification modules replacing the simulated BLE layer.
- [ ] **Production NGN Off-Ramp / Liquidity Partners:** Integrate licensed Nigerian payment & liquidity partners for NGN settlement compliance.
