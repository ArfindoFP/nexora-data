import {
  PRESETS,
  permissionsToRows,
  type PermissionRow,
  type PresetKey,
} from "@/lib/admin/access";
import { logAudit } from "@/lib/admin/audit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getStaffSession, ownerOnly } from "@/lib/supabase/auth";
import { dbErrorResponse, jsonError, jsonOk, parseBody } from "@/lib/supabase/http";
import { staffCreateSchema } from "@/lib/supabase/schemas";
import {
  listStaffMembers,
  replaceStaffPermissions,
} from "@/lib/supabase/staff";

function resolveRows(input: {
  preset?: PresetKey;
  permissions?: { module: PermissionRow["module"]; can_view: boolean; can_manage: boolean; can_delete: boolean; can_view_cost?: boolean }[];
}): PermissionRow[] {
  if (input.permissions && input.permissions.length > 0) {
    return input.permissions.map((row) => ({
      module: row.module,
      can_view: row.can_view,
      can_manage: row.can_manage,
      can_delete: row.can_delete,
      can_view_cost: false,
    }));
  }
  return permissionsToRows(PRESETS[input.preset ?? "teknisi"].permissions);
}

export async function GET() {
  const session = await getStaffSession();
  if (!session) return jsonError("Sesi admin tidak ditemukan atau sudah habis. Login ulang di /admin/login lalu coba lagi.", 401);

  const forbidden = ownerOnly(session);
  if (forbidden) return forbidden;

  const { members, error } = await listStaffMembers();
  if (error) return jsonError(error, 500);

  return jsonOk({ items: members });
}

export async function POST(request: Request) {
  const session = await getStaffSession();
  if (!session) return jsonError("Sesi admin tidak ditemukan atau sudah habis. Login ulang di /admin/login lalu coba lagi.", 401);

  const forbidden = ownerOnly(session);
  if (forbidden) return forbidden;

  const body = await parseBody(request, staffCreateSchema);
  if ("error" in body) return body.error;

  const admin = createSupabaseAdminClient();
  const origin = new URL(request.url).origin;
  const redirectTo = `${origin}/auth/confirm?next=/admin/set-password`;

  const invite = body.data.mode === "invite";
  const created = invite
    ? await admin.auth.admin.inviteUserByEmail(body.data.email, {
        data: { full_name: body.data.full_name },
        redirectTo,
      })
    : await admin.auth.admin.createUser({
        email: body.data.email,
        password: body.data.password ?? "",
        email_confirm: true,
        user_metadata: { full_name: body.data.full_name },
      });

  const createdUser = "data" in created ? created.data.user : null;

  if (created.error || !createdUser) {
    console.error("staff create auth:", created.error);
    const message = created.error?.message ?? "";
    if (/already|registered|exists/i.test(message)) {
      return jsonError(
        "Email sudah terdaftar. Gunakan email lain atau undang ulang staf yang sudah ada.",
        409,
      );
    }
    if (invite) {
      return jsonError(
        "Undangan gagal dikirim. Periksa SMTP dan Site URL Supabase, atau gunakan mode password manual.",
        400,
      );
    }
    return jsonError(
      "Gagal membuat akun staf. Periksa email dan password lalu coba lagi.",
      400,
    );
  }

  const userId = createdUser.id;

  // Trigger handle_new_user membuat profil dengan role default "admin".
  if (body.data.role !== "admin") {
    const { error: roleError } = await admin
      .from("profiles")
      .update({ role: body.data.role })
      .eq("id", userId);

    if (roleError) {
      await admin.auth.admin.deleteUser(userId);
      return (
        dbErrorResponse(roleError) ??
        jsonError("Gagal menetapkan role akun. Muat ulang halaman staf lalu coba lagi.", 500)
      );
    }
  }

  if (body.data.role !== "owner") {
    const rows = resolveRows(body.data);
    const { error: permissionError } = await replaceStaffPermissions(
      admin,
      userId,
      rows,
      session.userId,
    );

    if (permissionError) {
      await admin.auth.admin.deleteUser(userId);
      return (
        dbErrorResponse(permissionError) ??
        jsonError("Gagal menyimpan izin staf. Muat ulang halaman staf lalu coba lagi.", 500)
      );
    }
  }

  await logAudit({
    action: "staff.create",
    entity: "profiles",
    entityId: userId,
    metadata: { role: body.data.role },
  });

  return jsonOk(
    {
      id: userId,
      email: createdUser.email ?? null,
      role: body.data.role,
      mode: body.data.mode,
    },
    201,
  );
}
