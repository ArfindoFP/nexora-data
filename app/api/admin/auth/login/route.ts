import { dbErrorResponse, getClientIp, jsonError, jsonOk, parseBody } from "@/lib/supabase/http";
import { rateLimit } from "@/lib/supabase/rate-limit";
import { loginSchema } from "@/lib/supabase/schemas";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  const limit = await rateLimit(`admin-login:${getClientIp(request)}`, 10, 5 * 60_000);
  if (!limit.ok) {
    return jsonError(
      "Terlalu banyak percobaan login. Tunggu 5 menit lalu coba login lagi.",
      429,
    );
  }

  const body = await parseBody(request, loginSchema);
  if ("error" in body) return body.error;

  const supabase = await createSupabaseServerClient();

  const { data, error } = await supabase.auth.signInWithPassword({
    email: body.data.email,
    password: body.data.password,
  });

  if (error || !data.user) {
    // Catat login gagal untuk security monitoring
    rateLimit(`admin-login-fail:${getClientIp(request)}`, 1000, 5 * 60_000);
    return jsonError(
      "Email atau password salah. Periksa kembali lalu coba login lagi.",
      401,
    );
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role, full_name, is_active")
    .eq("id", data.user.id)
    .maybeSingle<{ role: string; full_name: string | null; is_active: boolean }>();

  if (profileError) {
    return (
      dbErrorResponse(profileError) ??
      jsonError(
        "Gagal membaca profil akun. Tunggu beberapa saat lalu coba login lagi.",
        500,
      )
    );
  }

  if (!profile || !profile.is_active) {
    await supabase.auth.signOut();
    return jsonError(
      "Akun tidak aktif atau bukan staf. Minta owner mengaktifkan akun Anda lalu login lagi.",
      403,
    );
  }

  if (
    profile.role !== "owner" &&
    profile.role !== "admin" &&
    profile.role !== "teknisi"
  ) {
    await supabase.auth.signOut();
    return jsonError(
      "Akun tidak memiliki akses admin. Minta owner memakai akun staf yang terdaftar.",
      403,
    );
  }

  return jsonOk({
    user: {
      id: data.user.id,
      email: data.user.email ?? null,
      role: profile.role,
      full_name: profile.full_name ?? "",
    },
  });
}
