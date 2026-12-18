import { jsonError, jsonOk } from "@/lib/supabase/http";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function POST() {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signOut();

  if (error) {
    console.error("logout:", error);
    return jsonError(
      "Gagal logout dari sesi admin. Muat ulang halaman lalu coba logout lagi.",
      400,
    );
  }

  return jsonOk({ signedOut: true });
}
