/** Parameter daftar admin: ukuran halaman, rentang, label, dan href berbasis URL. */
export const PAGE_SIZES = [25, 50, 100, 250] as const;
export type PageSize = (typeof PAGE_SIZES)[number];
export const DEFAULT_PAGE_SIZE: PageSize = 25;

const SEARCH_MAX = 120;

export type ListState = { page: number; pageSize: PageSize; search: string };
export type ListFilters = Record<string, string | undefined>;
export type ListPatch = {
  page?: number;
  pageSize?: number;
  search?: string;
  [key: string]: string | number | undefined;
};

function firstValue(raw: string | string[] | undefined): string | undefined {
  return Array.isArray(raw) ? raw[0] : raw;
}

/** Baca `?hal=&tampil=&cari=`; nilai tidak valid kembali ke default. */
export function parseListState(
  params: Record<string, string | string[] | undefined>,
): ListState {
  const parsedPage = Number.parseInt(firstValue(params.hal) ?? "", 10);
  const page = Number.isFinite(parsedPage) && parsedPage >= 1 ? parsedPage : 1;
  const parsedSize = Number(firstValue(params.tampil));
  const pageSize = (PAGE_SIZES as readonly number[]).includes(parsedSize)
    ? (parsedSize as PageSize)
    : DEFAULT_PAGE_SIZE;
  const search = (firstValue(params.cari) ?? "").trim().slice(0, SEARCH_MAX);
  return { page, pageSize, search };
}

/** Jendela halaman yang sudah di-clamp; `from`/`to` 1-basis untuk label. */
export function pageWindow(
  state: ListState,
  total: number,
): { page: number; pageCount: number; from: number; to: number } {
  const pageCount = Math.max(1, Math.ceil(total / state.pageSize));
  const page = Math.min(Math.max(state.page, 1), pageCount);
  if (total <= 0) return { page, pageCount, from: 0, to: 0 };
  return {
    page,
    pageCount,
    from: (page - 1) * state.pageSize + 1,
    to: Math.min(total, page * state.pageSize),
  };
}

/** Argumen `.range(from, to)` Supabase (nol-basis). */
export function rangeFor(
  page: number,
  pageSize: number,
): { from: number; to: number } {
  return { from: (page - 1) * pageSize, to: page * pageSize - 1 };
}

const numberFormat = new Intl.NumberFormat("id-ID");

/** Label "1–25 dari 1.284 data". */
export function rangeLabel(range: {
  from: number;
  to: number;
  total: number;
}): string {
  if (range.total <= 0) return "Belum ada data";
  return `${numberFormat.format(range.from)}–${numberFormat.format(range.to)} dari ${numberFormat.format(range.total)} data`;
}

/** Bangun href daftar dengan filter terbawa; nilai default dihilangkan dari URL. */
export function listHref(
  path: string,
  state: ListState,
  filters: ListFilters,
  patch: ListPatch = {},
): string {
  const mergedFilters: ListFilters = { ...filters };
  for (const [key, value] of Object.entries(patch)) {
    if (key === "page" || key === "pageSize" || key === "search") continue;
    if (value === undefined) delete mergedFilters[key];
    else if (typeof value === "string") mergedFilters[key] = value;
  }

  const page = patch.page ?? state.page;
  const pageSize = patch.pageSize ?? state.pageSize;
  const search = patch.search ?? state.search;

  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(mergedFilters)) {
    if (value) params.set(key, value);
  }
  if (page > 1) params.set("hal", String(page));
  if (pageSize !== DEFAULT_PAGE_SIZE) params.set("tampil", String(pageSize));
  if (search) params.set("cari", search);

  const query = params.toString();
  return query ? `${path}?${query}` : path;
}

/** Escape nilai agar aman di dalam filter `or=(...)` PostgREST. */
export function escapeLike(term: string): string {
  return term.replace(/[\\%"_,()]/g, (char) => `\\${char}`);
}

/** Filter `ilike` dengan nilai ter-quote; gabungkan antar kolom memakai koma di `.or()`. */
export function ilikeFilter(column: string, term: string): string {
  return `${column}.ilike."%${escapeLike(term)}%"`;
}
