import Link from "next/link";

import { LIST_MAX_LIMIT, nextListLimit } from "@/lib/admin/list-limit";

import { buttonSmall } from "./form-controls";

/**
 * Tombol "Muat lagi" untuk daftar yang dibatasi. Baris berikutnya diambil
 * lewat navigasi `?batas=` agar tetap di server dan mengikuti izin RLS.
 */
export function LoadMore({
  shown,
  total,
  href,
}: {
  shown: number;
  total: number;
  /** URL halaman yang sama dengan `batas` baru. */
  href: (limit: number) => string;
}) {
  if (total <= 0) return null;

  const note = "text-xs text-[color:var(--bjork-text-muted)]";

  if (shown >= total) {
    return <p className={note}>Menampilkan semua {total} data.</p>;
  }

  if (shown >= LIST_MAX_LIMIT) {
    return (
      <p className={note}>
        Menampilkan {shown} dari {total} data terbaru; satu tampilan dibatasi{" "}
        {LIST_MAX_LIMIT} baris.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
      <p className={note}>
        Menampilkan {shown} dari {total} data terbaru.
      </p>
      <Link href={href(nextListLimit(shown))} className={buttonSmall}>
        Muat lagi
      </Link>
    </div>
  );
}
