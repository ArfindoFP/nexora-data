"use client";

import { useEffect, useState, type ReactNode } from "react";

import { buttonGhost, buttonPrimary } from "@/components/admin/form-controls";
import { cn } from "@/lib/cn";

const PAPER_MODE_KEY = "nx:nota-paper-mode";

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

  useEffect(() => {
    try {
      if (window.localStorage.getItem(PAPER_MODE_KEY) === "a5") {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- baca preferensi sekali setelah mount, SSR tetap default termal
        setA5(true);
      }
    } catch {
      // localStorage bisa diblokir; pakai default termal.
    }
  }, []);

  function selectPaperMode(next: boolean) {
    setA5(next);
    try {
      window.localStorage.setItem(PAPER_MODE_KEY, next ? "a5" : "thermal");
    } catch {
      // localStorage bisa diblokir; pilihan hanya berlaku sesi ini.
    }
  }

  return (
    <div>
      {a5 ? (
        // Ganti ukuran kertas saat dicetak ke LX 310 (form half A4 2 ply 241x140 mm landscape).
        <style>{"@page { size: 241mm 140mm; margin: 7mm 37.5mm 3mm; }"}</style>
      ) : null}

      <div className="mx-auto mb-3 flex w-full max-w-[148mm] flex-wrap items-center justify-between gap-2 px-2 print:hidden">
        {back}
        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-pressed={!a5}
            onClick={() => selectPaperMode(false)}
            className={cn(a5 ? buttonGhost : buttonPrimary)}
          >
            72 mm
          </button>
          <button
            type="button"
            aria-pressed={a5}
            onClick={() => selectPaperMode(true)}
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

      <div className="mx-auto mb-3 max-w-[148mm] px-2 text-[11px] text-black/60 print:hidden">
        {a5 ? (
          <>
            <p>
              LX-310: kertas Half A4 2 ply 24,1×14 cm · Portrait · Skala 100% ·
              Margins Default (konten 166×130 mm center, margin @page 7mm 37,5mm 3mm
              otomatis).
            </p>
            <details className="mt-1">
              <summary className="cursor-pointer select-none">
                Panduan cetak LX-310
              </summary>
              <ol className="mt-1 list-decimal space-y-0.5 pl-4">
                <li>
                  Sekali: buat form kertas Width 24,1 cm × Height 14 cm, margin
                  0 di Print Server Properties → Forms.
                </li>
                <li>
                  Printing Defaults Epson LX-310: pilih form tersebut,
                  Orientation Portrait, Paper Source Tractor.
                </li>
                <li>
                  Printer LX-310: Page length for tractor = 5.5 inch (140 mm).
                </li>
                <li>
                  Chrome: pilih form tersebut, Layout Portrait, Scale 100,
                  Margins Default. Jangan pilih None/Custom agar margin @page 7mm 37,5mm
                  3mm dipakai.
                </li>
                <li>
                  Kalau driver menukar lebar/tinggi: form 14×24,1 cm +
                  Orientation Landscape.
                </li>
                <li>
                  Lebar cetak head LX-310 sekitar 203 mm; konten 166 mm center
                  bertepi kanan 203,5 mm. Kalau sisi kanan masih terpotong, pakai
                  fallback: lebar konten 162 mm center atau 190 mm tidak center
                  (kiri 13,5 mm).
                </li>
              </ol>
            </details>
          </>
        ) : (
          <>
            <p>
              Thermal: roll 80 mm · Portrait · Skala 100% · Margins Default
              (area konten 72 mm, margin @page 4 mm otomatis).
            </p>
            <details className="mt-1">
              <summary className="cursor-pointer select-none">
                Panduan cetak thermal 72 mm
              </summary>
              <ol className="mt-1 list-decimal space-y-0.5 pl-4">
                <li>
                  Pilih printer thermal roll, paper width 80 mm / continuous
                  roll, Orientation Portrait.
                </li>
                <li>
                  Chrome: Scale 100, Margins Default. Jangan pilih None/Custom
                  agar margin @page 4 mm dipakai.
                </li>
                <li>
                  Paper length auto/continuous (bukan fixed) supaya kertas tidak
                  terpotong di tengah.
                </li>
                <li>
                  Kalau hasil bergeser atau terpotong: cek lebar roll 80 mm di
                  driver dan pastikan driver tidak menambah margin lain.
                </li>
              </ol>
            </details>
          </>
        )}
      </div>

      <div
        data-paper={a5 ? "a5" : "thermal"}
        className={cn(
          "group mx-auto",
          a5 ? "w-[166mm] max-w-full" : "w-[72mm]",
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
