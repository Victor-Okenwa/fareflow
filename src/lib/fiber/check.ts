import { getPayeeFiberClient } from "./client";
import { decimalToHexQuantity, hexQuantityToDecimal } from "./hex";
import { checkFiberReadiness } from "./readiness";

async function main() {
  console.log("Checking local Fiber node readiness...");
  const summary = await checkFiberReadiness();
  console.log(JSON.stringify(summary, null, 2));

  if (!summary.connected || !summary.currency) {
    console.error("Fiber node is not reachable. Check FIBER_RPC_URL.");
    process.exit(1);
  }

  const client = getPayeeFiberClient();
  const nodeInfo = await client.nodeInfo();
  const targetAsset = summary.defaultAsset;
  const targetUdt =
    targetAsset === "CKB"
      ? null
      : (nodeInfo.udt_cfg_infos.find(
          (u) => u.name.trim().toUpperCase() === targetAsset
        ) ?? null);

  const invoiceAssetLabel = targetUdt ? targetUdt.name : "CKB";
  const testAmountSmallest = "20000000000"; // 200 units (8 decimals)

  console.log(
    `\nRunning non-destructive ${invoiceAssetLabel} invoice lifecycle smoke check...`
  );
  const created = await client.newInvoice({
    amount: decimalToHexQuantity(testAmountSmallest),
    currency: summary.currency,
    description: `FareFlow fiber:check ${invoiceAssetLabel} diagnostic invoice`,
    expiry: decimalToHexQuantity(300n),
    ...(targetUdt ? { udt_type_script: targetUdt.script } : {}),
  });

  const paymentHash = created.invoice.data.payment_hash;
  const parsed = await client.parseInvoice(created.invoice_address);
  if (parsed.invoice.data.payment_hash !== paymentHash) {
    throw new Error("Parsed invoice payment_hash mismatch.");
  }

  const fetchedOpen = await client.getInvoice(paymentHash);
  if (fetchedOpen.status !== "Open") {
    throw new Error(`Expected Open invoice status, got ${fetchedOpen.status}`);
  }

  const parsedAmount = parsed.invoice.amount
    ? hexQuantityToDecimal(parsed.invoice.amount)
    : "null";

  const cancelled = await client.cancelInvoice(paymentHash);
  if (cancelled.status !== "Cancelled") {
    throw new Error(
      `Expected Cancelled invoice status, got ${cancelled.status}`
    );
  }

  console.log(
    `Invoice lifecycle verified (${invoiceAssetLabel}): created=${paymentHash}, amountSmallest=${parsedAmount}, open->cancelled OK.`
  );

  if (summary.actionRequired) {
    console.log(`\nNote: ${summary.actionRequired}`);
  }
}

main().catch((error) => {
  console.error("Fiber diagnostic failed:", error);
  process.exit(1);
});
