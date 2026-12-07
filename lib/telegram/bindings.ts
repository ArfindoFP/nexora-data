/**
 * Binding Telegram user ID ↔ profil staf.
 * Dipakai oleh webhook untuk memvalidasi pelapor.
 */

import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { StaffRole } from "@/lib/admin/types";

export interface StaffBinding {
  profileId: string;
  role: StaffRole;
  fullName: string;
}

/**
 * Cari profil staf dari Telegram user ID.
 * Hanya mengembalikan bila binding ada DAN staf aktif.
 */
export async function resolveStaffByTelegramId(
  telegramUserId: number,
): Promise<StaffBinding | null> {
  const supabase = createSupabaseAdminClient();

  const { data: binding, error } = await supabase
    .from("staff_telegram")
    .select("profile_id, profiles!inner(id, full_name, role, is_active)")
    .eq("telegram_user_id", telegramUserId)
    .maybeSingle<{
      profile_id: string;
      profiles: { id: string; full_name: string; role: StaffRole; is_active: boolean };
    }>();

  if (error) {
    console.error("resolveStaffByTelegramId query error:", error);
    return null;
  }
  if (!binding || !binding.profiles?.is_active) return null;

  return {
    profileId: binding.profile_id,
    role: binding.profiles.role,
    fullName: binding.profiles.full_name,
  };
}

/**
 * Cari profil staf lewat email (untuk perintah /ikat).
 * Email tidak ada di tabel profiles; dicari lewat auth.users.
 */
export async function findProfileByEmail(
  email: string,
): Promise<{ id: string; full_name: string; role: StaffRole } | null> {
  const supabase = createSupabaseAdminClient();

  const { data: users, error: userError } = await supabase.auth.admin.listUsers({
    page: 1,
    perPage: 200,
  });

  if (userError) {
    console.error("findProfileByEmail listUsers error:", userError);
    return null;
  }

  const target = users?.users.find(
    (user) => user.email?.toLowerCase() === email.toLowerCase(),
  );
  if (!target) return null;

  const { data, error } = await supabase
    .from("profiles")
    .select("id, full_name, role")
    .eq("id", target.id)
    .eq("is_active", true)
    .maybeSingle<{ id: string; full_name: string; role: StaffRole }>();

  if (error) {
    console.error("findProfileByEmail query error:", error);
    return null;
  }
  return data;
}

/**
 * Tautkan Telegram user ke profil staf (owner only).
 */
export async function linkStaff(
  telegramUserId: number,
  telegramChatId: number,
  profileId: string,
): Promise<{ ok: boolean; message: string }> {
  const supabase = createSupabaseAdminClient();

  const { error } = await supabase.from("staff_telegram").upsert(
    {
      profile_id: profileId,
      telegram_user_id: telegramUserId,
      telegram_chat_id: telegramChatId,
    },
    { onConflict: "profile_id" },
  );

  if (error) {
    console.error("linkStaff upsert error:", error);
    return { ok: false, message: "Gagal menyimpan binding." };
  }
  return { ok: true, message: "Berhasil mengikat akun teknisi." };
}