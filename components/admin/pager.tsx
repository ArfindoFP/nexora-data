import Link from "next/link";

import {
  PAGE_SIZES,
  listHref,
  pageWindow,
  rangeLabel,
  type ListFilters,
  type ListState,
} from "@/lib/admin/list-params";

import { buttonSmall } from "./form-controls";

/** Navigasi halaman daftar admin: rentang data, ukuran halaman, sebelumnya/berikutnya. */
export function Pager({
  path,
  state,
  total,
  filters = {},
}: {
  path: string;
  state: ListState;
  total: number;
  filters?: ListFilters;
}) {
  const win = pageWindow(state, total);
  const prevHref =
    win.page > 1
      ? listHref(path, state, filters, { page: win.page - 1 })
      : null;
  const nextHref =
    win.page < win.pageCount
      ? listHref(path, state, filters, { page: win.page + 1 })
      : null;

  const sizeHref = (size: number) =>
    listHref(path, state, filters, { pageSize: size, page: 1 });

  return (
    <div className="flex flex-col gap-3 rounded-lg border border-[color:var(--bjork-border)] bg-[var(--bjork-panel)] px-4 py-3 text-xs text-[color:var(--bjork-text-muted)] lg:flex-row lg:items-center lg:justify-between">
      <p>{rangeLabel({ from: win.from, to: win.to, total })}</p>

      <div className="flex flex-wrap items-center gap-3">
        <div
          className="flex items-center gap-1"
          role="group"
          aria-label="Baris per halaman"
        >
          <span className="mr-1">Baris per halaman</span>
          {PAGE_SIZES.map((size) => (
            <Link
              key={size}
              href={sizeHref(size)}
              aria-current={size === state.pageSize ? "page" : undefined}
              className={
                size === state.pageSize
                  ? `${buttonSmall} border-[color:var(--bjork-accent)] text-[color:var(--bjork-accent)]`
                  : buttonSmall
              }
            >
              {size}
            </Link>
          ))}
        </div>

        <div className="flex items-center gap-2">
          {prevHref ? (
            <Link href={prevHref} className={buttonSmall} rel="prev">
              ‹ Sebelumnya
            </Link>
          ) : (
            <span
              aria-disabled="true"
              className={`${buttonSmall} pointer-events-none opacity-40`}
            >
              ‹ Sebelumnya
            </span>
          )}
          <span aria-live="polite">
            Halaman {win.page} dari {win.pageCount}
          </span>
          {nextHref ? (
            <Link href={nextHref} className={buttonSmall} rel="next">
              Berikutnya ›
            </Link>
          ) : (
            <span
              aria-disabled="true"
              className={`${buttonSmall} pointer-events-none opacity-40`}
            >
              Berikutnya ›
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
