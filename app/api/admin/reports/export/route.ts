import {
  isMonthKey,
  jakartaMonthKey,
  reportToCsv,
} from "@/lib/admin/report";
import { loadMonthlyReport } from "@/lib/admin/report-data";
import { getStaffSession, ownerOnly } from "@/lib/supabase/auth";
import { jsonError } from "@/lib/supabase/http";

export async function GET(request: Request) {
  const session = await getStaffSession();
  if (!session) return jsonError("Sesi admin tidak ditemukan atau sudah habis. Login ulang di /admin/login lalu coba lagi.", 401);

  const forbidden = ownerOnly(session);
  if (forbidden) return forbidden;

  const now = new Date();
  const currentMonth = jakartaMonthKey(now);
  const bulan =
    new URL(request.url).searchParams.get("bulan") ?? currentMonth;
  if (!isMonthKey(bulan)) {
    return jsonError("Format bulan harus YYYY-MM. Perbaiki parameter bulan lalu coba lagi.", 422);
  }
  if (bulan > currentMonth) {
    return jsonError("Bulan laporan tidak boleh melewati bulan berjalan.", 422);
  }

  const report = await loadMonthlyReport(bulan);
  if ("error" in report) return jsonError(report.error, 500);

  return new Response(reportToCsv(report.data.lines), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="laporan-${bulan}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
