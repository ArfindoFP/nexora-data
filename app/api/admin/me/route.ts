import { getStaffSession } from "@/lib/supabase/auth";
import { jsonError, jsonOk } from "@/lib/supabase/http";

export async function GET() {
  const session = await getStaffSession();
  if (!session) return jsonError("Sesi admin tidak ditemukan atau sudah habis. Login ulang di /admin/login lalu coba lagi.", 401);

  return jsonOk({
    user: {
      id: session.userId,
      email: session.email,
      role: session.role,
      full_name: session.fullName,
    },
  });
}
