This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

---

## Local Fiber Testing: Wallet Top-Up & Withdrawal

With a dual-node local Fiber setup (`FIBER_RPC_URL=http://localhost:8227` as payee/receiver and `FIBER_PAYER_RPC_URL=http://localhost:8229` as payer/sender), verify readiness first:

```bash
bun run fiber:check
```

### 1. Wallet Top-Up
1. Open `/passenger` and click **Top Up**.
2. Enter an amount and click **Generate Top-Up Request** (this creates a real Fiber invoice on the payee node `8227`).
3. Copy the generated invoice string (`fibt...`) and pay it from your payer node (`8229`):

```bash
curl -sS -X POST http://127.0.0.1:8229 \
  -H 'Content-Type: application/json' \
  -d '{"id":1,"jsonrpc":"2.0","method":"send_payment","params":[{"invoice":"PASTE_INVOICE_HERE"}]}'
```

4. FareFlow polls `/api/payments/[id]/verify` every `2.5s` (or when you click **Check Status**) and credits your wallet balance once settled.

### 2. Wallet Withdrawal
1. Generate an **NGN** payment request (`new_invoice`) on an external/receiver Fiber node (e.g. `8227` — example below is `100 NGN` = `0x2540be400` smallest units; you can also use the **Amount Hex Helper** inside the Withdraw dialog to convert any NGN amount to `0x...`):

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

2. Copy `result.invoice_address` from the response.
3. On `/passenger`, click **Withdraw**, paste the invoice string, optionally click **Check Amount**, and click **Confirm Withdrawal**.
4. FareFlow verifies `amount <= availableBalance` on the server with `BigInt`, dispatches `send_payment` from `8229`, and opens the verified receipt.

---

## Wokwi Hardware Simulation & Live Demo Guide

FareFlow separates **real payment settlement** from **simulated discovery and virtual hardware**:

| Component | Status | How It Runs |
|---|---|---|
| **Fiber Payments (`NGN` xUDT)** | **Live / Real** | Server-side JSON-RPC to dual Fiber nodes (`8227` / `8229`) with backend preimage/invoice verification. |
| **BLE Beacon Discovery** | **Simulated (Disclosed)** | Simulates vehicle (`BLE-KEKE-042`) and station (`BLE-STN-NHV-01`) beacons (`isSimulated: true`) for proximity UX; never performs offline settlement. |
| **Wokwi ESP32 Vehicle Beacon** | **Simulated (Disclosed)** | Virtual `ESP32 DevKitC v4` + `128x64 I2C SSD1306 OLED` (`GPIO 21` SDA, `GPIO 22` SCL) + `Piezo Buzzer` (`GPIO 26`) + onboard LED (`GPIO 2`). |

### How We Use Wokwi With FareFlow
Wokwi does not emulate ESP32 BLE radios and runs its browser simulator in an isolated sandbox. To preserve anti-fake-screenshot security, FareFlow generates a `CONFIRM|...` serial command **only after** the backend confirms settlement with Fiber Network (`status === "succeeded"` and `verifiedAt !== null`).

1. Open our Wokwi circuit: **[For FlareFlow BLE](https://wokwi.com/projects/482391944466963457)** (or create an ESP32 project with an SSD1306 I2C OLED on `GPIO 21/22` and a buzzer on `GPIO 26`).
2. Copy the firmware from [`FAREFLOW-SIM.cpp`](./FAREFLOW-SIM.cpp) into `sketch.ino` in Wokwi, confirm `libraries.txt` contains `Adafruit SSD1306` and `Adafruit GFX Library`, and click **Start Simulation**. The OLED boots to **`READY`**.
3. Open FareFlow in another tab (`/passenger` and `/driver`). Select a nearby vehicle (`KK-482KK` / `ENU-482-KK`) and pay the fare using live Fiber NGN.
4. On `/driver`, the **In-App Virtual Beacon** chimes and updates immediately alongside a **Copy Serial Command** button (e.g. `CONFIRM|KK-482KK|NGN 200.00|FF-1A2B3C`).
5. Paste that line into Wokwi's **Serial Monitor** and press `Enter`:
   - The `128x64` OLED switches to **`FARE VERIFIED`**, displaying the amount, vehicle code, and receipt reference.
   - The piezo buzzer (`GPIO 26`) plays a 3-note confirmation chime and the ESP32 onboard LED (`GPIO 2`) illuminates for `8 seconds`, then resets cleanly back to **`READY`**.
