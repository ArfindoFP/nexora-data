"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { createSupabaseBrowserClient } from "@/lib/supabase/client";

/** Refresh saat security.alert baru masuk audit_logs, plus indikator. */
export function SecurityAlertsRealtime() {
  const router = useRouter();
  const [lastUpdate, setLastUpdate] = useState<Date | null>(null);

  useEffect(() => {
    const supabase = createSupabaseBrowserClient();
    let timer: ReturnType<typeof setTimeout> | null = null;

    const schedule = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        router.refresh();
        setLastUpdate(new Date());
      }, 2000);
    };

    const channel = supabase
      .channel("security-alerts")
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "audit_logs",
          filter: "action=eq.security.alert",
        },
        schedule,
      )
      .subscribe();

    return () => {
      if (timer) clearTimeout(timer);
      void channel.unsubscribe();
    };
  }, [router]);

  return lastUpdate ? (
    <p className="text-xs text-blk-text-secondary">
      Diperbarui otomatis {lastUpdate.toLocaleTimeString("id-ID")}
    </p>
  ) : null;
}
