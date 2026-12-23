"use client";

import { useState, type ReactNode } from "react";

import { buttonGhost, buttonPrimary } from "@/components/admin/form-controls";
import { cn } from "@/lib/cn";

/**
 * Kerangka cetak nota: roll thermal 72 mm atau half A4 2 ply landscape
 * (putih-pink) untuk Epson LX 310.
 */
export function NotaPaper({
  back,
  children,
}: {
  back: ReactNode;
  children: ReactNode;
}) {
  const [a5, setA5] = useState(false);

  return (
    <div>
      {a5 ? (
        // Ganti ukuran kertas saat dicetak ke LX 310 (form half A4 2 ply 241x140 mm landscape).
        <style>{"@page { size: 241mm 140mm; margin: 6mm 16mm; }"}</style>
      ) : null}

      <div className="mx-auto mb-3 flex w-full max-w-[148mm] flex-wrap items-center justify-between gap-2 px-2 print:hidden">
        {back}
        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-pressed={!a5}
            onClick={() => setA5(false)}
            className={cn(a5 ? buttonGhost : buttonPrimary)}
          >
            72 mm
          </button>
          <button
            type="button"
            aria-pressed={a5}
            onClick={() => setA5(true)}
            className={cn(a5 ? buttonPrimary : buttonGhost)}
          >
            Half A4 2 ply
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className={buttonPrimary}
          >
            Cetak nota
          </button>
        </div>
      </div>

      <div
        data-paper={a5 ? "a5" : "thermal"}
        className={cn(
          "group mx-auto",
          a5 ? "w-[194mm] max-w-full" : "w-[72mm]",
        )}
      >
        {children}
      </div>
    </div>
  );
}

/** Baris label–nilai pada nota. */
export function NotaRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex gap-1">
      <dt className="w-[26mm] shrink-0">{label}</dt>
      <dd className="min-w-0 flex-1">: {value}</dd>
    </div>
  );
}
