export type PagedQuery<T> = {
  range(
    from: number,
    to: number,
  ): PromiseLike<{
    data: T[] | null;
    error: { message: string } | null;
  }>;
};

/**
 * PostgREST membatasi satu request ke 1000 baris. Query chart bisa melewati
 * batas itu untuk rentang panjang, jadi hasilnya diambil per halaman.
 * shortcut: cap 50k baris, pindah ke RPC agregasi bila bisnis melewati itu.
 */
export async function fetchAll<T>(
  query: PagedQuery<T>,
  pageSize = 1000,
  cap = 50_000,
): Promise<T[]> {
  const rows: T[] = [];
  let from = 0;

  while (from < cap) {
    const to = Math.min(from + pageSize - 1, cap - 1);
    const { data, error } = await query.range(from, to);
    if (error) throw new Error(error.message);
    if (!data || data.length === 0) break;
    rows.push(...data);
    if (data.length < pageSize) break;
    from += pageSize;
  }

  return rows;
}
