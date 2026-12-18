export type ApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; message: string };

let pending = 0;
const listeners = new Set<() => void>();

function setPending(delta: number) {
  pending += delta;
  for (const listener of listeners) listener();
}

/** Jumlah permintaan API yang sedang berjalan, untuk indikator progres. */
export function subscribeApiPending(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getApiPending() {
  return pending;
}

/** Pemanggil endpoint admin dari komponen client. */
export async function apiRequest<T>(
  url: string,
  init?: RequestInit,
): Promise<ApiResult<T>> {
  setPending(1);

  try {
    const response = await fetch(url, {
      cache: "no-store",
      headers: {
        "Content-Type": "application/json",
        ...(init?.headers ?? {}),
      },
      ...init,
    });

    const payload = (await response.json().catch(() => null)) as
      | {
          data?: T;
          error?: {
            message?: string;
            details?: Array<{ path?: string; message?: string }>;
          };
        }
      | null;

    if (!response.ok) {
      const detail = Array.isArray(payload?.error?.details)
        ? payload.error.details[0]
        : undefined;
      const detailMessage = detail?.message
        ? `${detail.path ? `${detail.path}: ` : ""}${detail.message}`
        : null;
      return {
        ok: false,
        message:
          payload?.error?.message ??
          detailMessage ??
          `Gagal memproses permintaan (HTTP ${response.status}). Coba lagi beberapa saat lagi.`,
      };
    }

    if (!payload || payload.data === undefined) {
      return {
        ok: false,
        message:
          "Respons server tidak berisi data yang diharapkan. Muat ulang halaman lalu coba lagi.",
      };
    }

    return { ok: true, data: payload.data };
  } catch {
    return {
      ok: false,
      message: "Gagal menghubungi server. Periksa koneksi lalu coba lagi.",
    };
  } finally {
    setPending(-1);
  }
}
