type PublicStatus = {
  ticket_number: string;
  device_type: string | null;
  status: string;
  estimated_finish_at: string | null;
};

/**
 * Pilih hanya field aman untuk pelacakan publik. Field lain dari query
 * (id, telepon, nama pelanggan, keluhan) sengaja tidak ikut keluar.
 */
export function toPublicStatus(
  input: PublicStatus & { [key: string]: unknown },
): PublicStatus {
  return {
    ticket_number: input.ticket_number,
    device_type: input.device_type,
    status: input.status,
    estimated_finish_at: input.estimated_finish_at,
  };
}

export type TimelineEntry = {
  status: string;
  note: string | null;
  created_at: string;
};

export type PublicTracking = PublicStatus & {
  timeline: TimelineEntry[];
};

/**
 * Mapper untuk respons cek status publik.
 * Hanya field aman; catatan internal tidak ikut.
 */
export function toPublicTracking(input: {
  ticket_number: string;
  device_type: string | null;
  status: string;
  estimated_finish_at: string | null;
  timeline: Array<{ to_status: string; public_note: string | null; created_at: string }>;
}): PublicTracking {
  const safeTimeline: TimelineEntry[] = [];
  for (const entry of input.timeline ?? []) {
    const dt = new Date(entry.created_at);
    if (Number.isNaN(dt.getTime())) continue;
    safeTimeline.push({
      status: entry.to_status,
      note: entry.public_note,
      created_at: entry.created_at,
    });
  }
  return {
    ticket_number: input.ticket_number,
    device_type: input.device_type,
    status: input.status,
    estimated_finish_at: input.estimated_finish_at,
    timeline: safeTimeline,
  };
}
