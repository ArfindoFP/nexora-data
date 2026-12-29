"use client";

import { useState } from "react";

import { buttonGhost, buttonPrimary, inputClass } from "@/components/admin/form-controls";
import { cn } from "@/lib/cn";

const monthLabel = new Intl.DateTimeFormat("id-ID", {
  month: "long",
  timeZone: "UTC",
});

export function ReportMonthPicker({
  month,
  years,
  maxMonth,
}: {
  month: string;
  years: number[];
  maxMonth: string;
}) {
  const initialYear = Number(month.slice(0, 4));
  const initialMonth = Number(month.slice(5, 7));
  const currentYear = Number(maxMonth.slice(0, 4));
  const currentMonth = Number(maxMonth.slice(5, 7));

  const [year, setYear] = useState(initialYear);
  const [monthNumber, setMonthNumber] = useState(initialMonth);

  const yearOptions = Array.from(new Set([...years, currentYear, initialYear]))
    .filter((item) => item <= currentYear)
    .sort((a, b) => b - a);
  const maxMonthNumber = year === currentYear ? currentMonth : 12;
  const monthOptions = Array.from(
    { length: maxMonthNumber },
    (_, index) => index + 1,
  );
  const selectedMonth = `${year}-${String(monthNumber).padStart(2, "0")}`;

  return (
    <form
      method="get"
      action="/admin/laporan"
      className="mb-5 flex flex-wrap items-end gap-2"
    >
      <label className="grid gap-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-[color:var(--bjork-text-muted)]">
        Tahun
        <select
          value={year}
          onChange={(event) => {
            const nextYear = Number(event.target.value);
            setYear(nextYear);
            if (nextYear === currentYear && monthNumber > currentMonth) {
              setMonthNumber(currentMonth);
            }
          }}
          className={cn(inputClass, "w-auto")}
        >
          {yearOptions.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </select>
      </label>
      <label className="grid gap-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-[color:var(--bjork-text-muted)]">
        Bulan
        <select
          value={monthNumber}
          onChange={(event) => setMonthNumber(Number(event.target.value))}
          className={cn(inputClass, "w-auto")}
        >
          {monthOptions.map((item) => (
            <option key={item} value={item}>
              {monthLabel.format(new Date(Date.UTC(2000, item - 1, 1)))}
            </option>
          ))}
        </select>
      </label>
      <input type="hidden" name="bulan" value={selectedMonth} />
      <button type="submit" className={buttonPrimary}>
        Tampilkan
      </button>
      <a
        href={`/api/admin/reports/export?bulan=${selectedMonth}`}
        className={buttonGhost}
      >
        Unduh CSV
      </a>
    </form>
  );
}
