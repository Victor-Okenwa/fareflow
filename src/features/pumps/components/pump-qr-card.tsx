"use client";

import * as React from "react";
import QRCode from "qrcode";
import { Button } from "@/components/ui/button";

export function PumpQrCard({
  stationName,
  pumpNumber,
  fuelType,
  code,
}: {
  stationName: string;
  pumpNumber: string;
  fuelType: string;
  code: string;
}) {
  const [svgMarkup, setSvgMarkup] = React.useState<string>("");

  React.useEffect(() => {
    let active = true;
    QRCode.toString(code, {
      type: "svg",
      margin: 1,
      width: 140,
      color: { dark: "#0f172a", light: "#ffffff" },
    })
      .then((svg) => {
        if (active) setSvgMarkup(svg);
      })
      .catch(() => {
        if (active) setSvgMarkup("");
      });
    return () => {
      active = false;
    };
  }, [code]);

  function handlePrint() {
    if (!svgMarkup) return;
    const win = window.open("", "_blank", "width=420,height=560");
    if (!win) return;
    win.document.write(`
      <!doctype html>
      <html>
        <head>
          <title>${pumpNumber} - ${code}</title>
          <style>
            body { font-family: system-ui, sans-serif; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; }
            .card { border: 2px solid #0f172a; border-radius: 16px; padding: 28px; text-align: center; max-width: 300px; }
            h1 { font-size: 16px; margin: 0 0 4px; color: #0f172a; }
            p { font-size: 13px; margin: 0 0 16px; color: #475569; }
            .qr { display: inline-block; padding: 8px; background: #fff; }
            .code { font-family: monospace; font-size: 20px; font-weight: 700; margin-top: 12px; color: #0f172a; }
          </style>
        </head>
        <body>
          <div class="card">
            <h1>${stationName}</h1>
            <p>${pumpNumber} · ${fuelType}</p>
            <div class="qr">${svgMarkup}</div>
            <div class="code">${code}</div>
          </div>
          <script>window.onload = () => { window.print(); }</script>
        </body>
      </html>
    `);
    win.document.close();
  }

  return (
    <div className="flex flex-col items-center gap-2.5 rounded-lg border border-dashed bg-muted/40 p-3 text-center">
      {svgMarkup ? (
        <div
          className="overflow-hidden rounded-lg border bg-white p-2"
          dangerouslySetInnerHTML={{ __html: svgMarkup }}
        />
      ) : (
        <div className="flex size-[140px] items-center justify-center rounded-lg border bg-white text-xs text-muted-foreground">
          Generating…
        </div>
      )}

      <div>
        <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
          Code
        </p>
        <p className="font-mono text-sm font-bold text-foreground">{code}</p>
      </div>

      <Button
        type="button"
        variant="outline"
        size="sm"
        className="w-full"
        onClick={handlePrint}
        disabled={!svgMarkup}
      >
        Print QR Code
      </Button>
    </div>
  );
}
