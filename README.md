# FareFlow

<p align="center"><strong>Movement made effortless.\</strong> </p>

## What is FareFlow?

FareFlow is a mobility payment platform that makes paying for transportation and fuel easier for passengers, drivers and filling stations.

Think of it as a **POS system built for everyday mobility**. Instead of relying on physical cash, searching for a POS agent or waiting for a bank transfer alert, passengers can pay drivers digitally, drivers can receive verified payments, and filling stations can accept and manage payments from drivers through one connected platform.

FareFlow connects three important parts of everyday movement:

- **Passengers:** Discover participating vehicles, pay their fares digitally and receive payment confirmation and transaction records.
- **Drivers:** Receive verified fare payments, reduce their dependence on cash and pay for fuel at participating filling stations.
- **Filling stations:** Accept digital payments from drivers, associate payments with specific pumps, manage refunds and keep better transaction records.

Our goal is not to build another ride-hailing application. We want to improve how people pay for the transportation they already use every day.

## The problem we're solving

In Nigeria, paying for everyday transportation can still be surprisingly inconvenient.

A passenger might have enough money in their bank account but not enough physical cash to pay for a Keke or bus. The driver may refuse a bank transfer because of delayed alerts, unreliable network connections or fake payment screenshots. The passenger is then left looking for a POS agent, withdrawing cash and sometimes walking a considerable distance just to complete a simple transport payment.

Drivers have their own challenges. Carrying cash exposes them to robbery, and they also need physical cash available to give passengers change. Accepting transfers is not always straightforward because they have to confirm that the money has actually arrived before allowing a passenger to leave.

Filling stations experience similar challenges with payment verification, transaction reconciliation and situations where customers pay more than the fuel they eventually receive.

These may seem like small inconveniences individually, but they happen repeatedly across millions of everyday transactions.

**We believe paying for movement should be as straightforward as paying for anything else digitally.**

## Why now? The opportunity in Nigeria

Nigeria is already moving towards a more digitally connected economy, and the growth of electronic payments makes this an important time to solve the problems surrounding everyday mobility payments.

According to the [NITDA Nigeria Tech Outlook 2026](https://nitda.gov.ng/wp-content/uploads/2026/11/NITDA26-NG-TECH-OUTLOOK-compressed.pdf), Nigeria's NIBSS Instant Payment infrastructure processed approximately **8 billion transactions worth ₦1.2 quadrillion in 2025**. The same report puts POS activity at approximately **5.1 billion transactions worth ₦70 trillion**.

These figures show that Nigerians are already becoming comfortable with digital payments across different parts of the economy. However, the opportunity is not simply to introduce another way to transfer money. It is to bring the convenience and reliability of digital payments into everyday transportation and fuel purchases.

There is still a gap between the growth of digital payments and the realities of cash-dependent transport services. A November 2026 report by NIBSS, discussing the 2026 State of Inclusive Instant Payment Systems in Africa report, also highlighted that many users still rely heavily on cash, despite the expansion of instant payment infrastructure.

This is where FareFlow comes in. We want to connect an existing digital payment ecosystem to an everyday activity that millions of Nigerians depend on: getting from one place to another.

We are starting with Enugu, where we intend to build relationships with drivers, transport parks and filling stations before expanding into other cities.

## How it works

At its core, FareFlow connects users, payment infrastructure and physical devices.

1. A passenger identifies a participating vehicle and confirms the fare.
2. The passenger initiates payment through FareFlow.
3. Fiber Network processes the payment, while our backend verifies the payment result.
4. The driver receives a trusted confirmation through the application and, where available, a connected beacon.
5. The transaction is recorded so both parties can refer to it later.

The same payment infrastructure extends to fuel stations, where drivers can identify a station and pump, make payments and receive confirmation. Stations can also manage transaction records and eligible refunds.

FareFlow uses **Fiber Network** as its payment infrastructure, bringing fast, verifiable digital payments into real-world transport and fuel transactions.

Our long-term focus is to make the experience simple enough that people can use it without needing to understand the blockchain technology working behind it.


## 2. Application Layers & Role-Tailored Experiences

FareFlow is a single **Next.js 16.5 (App Router)** application with distinct, mobile-first interfaces per role. A single account can hold multiple roles (e.g. `driver` + `passenger`) and share one unified `NGN` wallet balance.

| Layer / Role                  | Route Group   | Key Capabilities                                                                                                                                                                                                                    |
| ----------------------------- | ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Passenger**                 | `(passenger)` | Simulated BLE & **Leaflet/OpenStreetMap** discovery (`List \| Map`), short-code + plate verification, instant Fiber `NGN` fare payments, unified wallet **Top Up** & **Withdraw**, and verified receipts.                           |
| **Driver**                    | `(driver)`    | Live incoming fare monitor with Web Audio chime, **In-App Virtual ESP32 Beacon** OLED mirror, vehicle registration (auto short-code), **Pump QR** fuel payments (`before \| during \| after` dispensing), and earnings withdrawals. |
| **Station Manager & Cashier** | `(business)`  | Live station sales & net reconciliation, printable scannable **Pump QR** cards, cashier staff permissions, and separate return-payment **Partial/Full Refunds** (`By Money` or `By Litres`) with `BigInt` over-refund protection.   |

### Architecture Stack
- **Frontend & Server:** Next.js `16.5.0` (App Router, `cacheComponents`, `src/proxy.ts`), React `19`, TypeScript, Tailwind CSS `4`, `shadcn/ui`.
- **Database:** SQLite (`local.db`) / Turso (`libsql://`) via **Drizzle ORM** (`11` tables; all monetary amounts stored as `text` smallest-unit integer strings for exact `BigInt` math).
- **Auth:** **Supabase Auth** (Email + Password & Google OAuth) synced to Drizzle `users` and `user_roles`.
- **Payment Rail:** **Fiber Network (`v0.10.1`)** JSON-RPC client (`src/lib/fiber/`) + **Nervos CKB** (`src/lib/nervos/`).

---

## 3. How Fiber Network & `NGN` xUDT Work Together

1. **Server-Side Payment Orchestration (`src/features/payments/orchestrator.ts`):**
   - Browser clients never talk to Fiber nodes directly. Every payment uses an `idempotencyKey` and transitions through `pending → processing → succeeded | failed | expired`.
   - A transaction is marked `succeeded` (and `verifiedAt` is recorded) **only after** backend Fiber RPC confirms settlement (`get_payment` / `get_invoice`).
2. **How We Use `NGN` with Fiber:**
   - FareFlow settles in a real **`NGN` xUDT** token minted on **CKB Testnet** (`8` decimal places, `1 NGN = 100,000,000` smallest units).
   - Both Fiber nodes (`8227` payee and `8229` payer) whitelist the `NGN` UDT script in `udt_cfg_infos` and maintain funded `NGN` payment channels.
   - `createPaymentInvoice` automatically attaches the `NGN` `udt_type_script` to every `new_invoice` call, and `executeWalletWithdrawal` decodes external invoices via `parse_invoice` + canonical Molecule script verification (`src/lib/fiber/molecule.ts`) to ensure only `NGN` requests are paid.

---

## 4. Running Locally & Testing Fiber Payments

### Quick Start
```bash
bun install
bun run db:migrate
bun run db:seed
bun dev
```
Open [http://localhost:5000](http://localhost:5000).

### How to Run & Verify Fiber (`8227` + `8229`)
Start both local Fiber nodes (`FIBER_RPC_URL=http://localhost:8227` as payee/receiver and `FIBER_PAYER_RPC_URL=http://localhost:8229` as payer/sender), then verify channel readiness and `NGN` UDT whitelisting:

```bash
bun run fiber:check
```

### Wallet Top-Up
1. Open `/passenger` and click **Top Up** (or use the top-bar wallet menu).
2. Enter an NGN amount and click **Generate Top-Up Request** (creates a real `NGN` invoice on `8227`).
3. Pay the generated invoice from your payer node (`8229`):

```bash
curl -sS -X POST http://127.0.0.1:8229 \
  -H 'Content-Type: application/json' \
  -d '{"id":1,"jsonrpc":"2.0","method":"send_payment","params":[{"invoice":"PASTE_INVOICE_HERE"}]}'
```

4. FareFlow polls `/api/payments/[id]/verify` every `2.5s` and credits your unified balance once settled.

### Wallet Withdrawal
1. Generate an **NGN** invoice (`new_invoice`) on an external/receiver Fiber node (e.g. `8227` — example below is `100 NGN` = `0x2540be400`; you can also use the **Amount Hex Generator** inside the Withdraw dialog):

```bash
curl -sS -X POST http://127.0.0.1:8227 \
  -H 'Content-Type: application/json' \
  -d '{
    "id": 1,
    "jsonrpc": "2.0",
    "method": "new_invoice",
    "params": [{
      "amount": "0x2540be400",
      "currency": "Fibt",
      "description": "External wallet NGN withdrawal",
      "udt_type_script": {
        "code_hash": "0x25c29dc317811a6f6f3985a7a9ebc4838bd388d19d0feeecf0bcd60f6c0975bb",
        "hash_type": "type",
        "args": "0x1a8e233a37c73be1f28009ab6a6f71abd7cec8ff3ec2a968446c37767968c209"
      }
    }]
  }'
```

2. Copy `result.invoice_address`, click **Withdraw**, paste it, and click **Confirm Withdrawal**. FareFlow enforces `amount <= availableBalance` on the server with `BigInt` and dispatches `send_payment` from `8229`.

---

## 5. Hardware & Wokwi Simulation

![FareFlow Wokwi ESP32 Beacon Circuit](./public/assets/images/wokwi-beacon-circuit.png)

Commercial vehicles carry a low-cost confirmation beacon (**ESP32 DevKitC v4 + 128×64 I2C SSD1306 OLED + Piezo Buzzer**) so drivers hear and see verified payments immediately without looking at a phone.

- **Wokwi Project:** [For FlareFlow BLE](https://wokwi.com/projects/482391944466963457)
- **Firmware:** [`FAREFLOW-SIM.cpp`](./FAREFLOW-SIM.cpp)
- **Pinout:** OLED `SDA → GPIO 21`, `SCL → GPIO 22` (`0x3C`); Piezo Buzzer `→ GPIO 26`; Onboard LED `→ GPIO 2`.
- **Libraries:** `Adafruit SSD1306`, `Adafruit GFX Library`.

### Live vs. Simulated Boundaries
| Component                           | Mode            | Details                                                                                                                                                                                                     |
| ----------------------------------- | --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Fiber `NGN` Payments & Refunds**  | **Live / Real** | Executed and verified via Fiber RPC + `BigInt` accounting.                                                                                                                                                  |
| **BLE Discovery & Map Coordinates** | **Simulated**   | Disclosed `Simulated BLE` beacons (`isSimulated: true`) & Enugu hub coordinates.                                                                                                                            |
| **Wokwi ESP32 Beacon**              | **Simulated**   | [`FAREFLOW-SIM.cpp`](./FAREFLOW-SIM.cpp) runs a `READY` → `5s` → `FARE VERIFIED (NGN 500.00)` chime demo on free-tier Wokwi, and also accepts `CONFIRM\|...` / `FAIL\|...` Serial commands (`115200 baud`). |
