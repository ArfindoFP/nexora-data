/**
 * Uji regresi keamanan database setelah migrasi 037 dan 038.
 * Jalankan hanya pada Supabase lokal/staging: node scripts/verify-db-security.mjs
 *
 * Skrip ini menguji jalur penolakan dan trigger notifikasi. Alur status sukses
 * tidak dijalankan otomatis karena riwayat status append-only tidak bisa
 * dihapus lewat API sehingga akan meninggalkan data uji; alur sukses tetap
 * diuji manual di smoke test.
 */
import crypto from "node:crypto";
import { createClient } from "@supabase/supabase-js";

if (
  !process.env.NEXT_PUBLIC_SUPABASE_URL ||
  !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  !process.env.SUPABASE_SERVICE_ROLE_KEY
) {
  process.loadEnvFile(".env.local");
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !anonKey || !serviceKey) {
  console.error("FAIL: env Supabase tidak lengkap.");
  process.exit(1);
}

const service = createClient(url, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const anon = createClient(url, anonKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const problems = [];
const created = {
  users: [],
  orders: [],
  devices: [],
  customers: [],
};

function expectError(label, error) {
  if (!error) problems.push(`${label}: seharusnya ditolak, tetapi berhasil.`);
}

async function createTempStaff(role) {
  const email = `verify-db-${Date.now()}-${role}-${crypto.randomInt(1000, 9999)}@example.com`;
  const password = crypto.randomUUID();
  const { data, error } = await service.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: "Uji Keamanan DB" },
  });

  if (error || !data.user) {
    throw new Error(`gagal membuat staf ${role}: ${error?.message ?? "tanpa user"}`);
  }

  const userId = data.user.id;
  created.users.push(userId);

  const { error: profileError } = await service
    .from("profiles")
    .update({ role, is_active: true })
    .eq("id", userId);
  if (profileError) throw new Error(`gagal set role ${role}: ${profileError.message}`);

  const { error: permError } = await service.from("staff_permissions").upsert(
    [
      {
        profile_id: userId,
        module: "orders",
        can_view: true,
        can_manage: true,
        can_delete: false,
        can_view_cost: false,
      },
    ],
    { onConflict: "profile_id,module" },
  );
  if (permError) throw new Error(`gagal set izin ${role}: ${permError.message}`);

  const client = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error: signInError } = await client.auth.signInWithPassword({ email, password });
  if (signInError) throw new Error(`gagal sign in ${role}: ${signInError.message}`);

  return { id: userId, client };
}

async function createCustomerDevice() {
  const phone = `08${String(Date.now()).slice(-9)}${crypto.randomInt(100, 999)}`;
  const { data: customer, error: customerError } = await service
    .from("customers")
    .insert({ full_name: "Uji Keamanan DB", phone })
    .select("id")
    .single();
  if (customerError || !customer) {
    throw new Error(`gagal membuat pelanggan: ${customerError?.message ?? "kosong"}`);
  }
  created.customers.push(customer.id);

  const { data: device, error: deviceError } = await service
    .from("devices")
    .insert({
      customer_id: customer.id,
      device_type: "hp",
      brand: "Uji",
      model: "Keamanan",
    })
    .select("id")
    .single();
  if (deviceError || !device) {
    throw new Error(`gagal membuat perangkat: ${deviceError?.message ?? "kosong"}`);
  }
  created.devices.push(device.id);

  return { customerId: customer.id, deviceId: device.id };
}

async function createOrder({ customerId, deviceId, status = "masuk", technicianId = null }) {
  const { data: order, error } = await service
    .from("service_orders")
    .insert({
      customer_id: customerId,
      device_id: deviceId,
      complaint: "Uji keamanan database",
      status,
      assigned_technician_id: technicianId,
    })
    .select("id, status")
    .single();
  if (error || !order) {
    throw new Error(`gagal membuat order: ${error?.message ?? "kosong"}`);
  }
  created.orders.push(order.id);
  return order;
}

async function cleanup() {
  for (const orderId of created.orders) {
    const { data: notifications } = await service
      .from("notifications")
      .select("id")
      .contains("data", { order_id: orderId });
    if (notifications?.length) {
      await service
        .from("notifications")
        .delete()
        .in(
          "id",
          notifications.map((row) => row.id),
        );
    }

    const { data: invoices } = await service
      .from("invoices")
      .select("id")
      .eq("order_id", orderId);
    for (const invoice of invoices ?? []) {
      await service.from("payments").delete().eq("invoice_id", invoice.id);
      await service.from("invoice_items").delete().eq("invoice_id", invoice.id);
    }
    await service.from("invoices").delete().eq("order_id", orderId);
    await service.from("service_warranties").delete().eq("order_id", orderId);

    const { error } = await service.from("service_orders").delete().eq("id", orderId);
    if (error) {
      problems.push(`cleanup order ${orderId} gagal: ${error.message}`);
    }
  }

  for (const deviceId of created.devices) {
    const { error } = await service.from("devices").delete().eq("id", deviceId);
    if (error) problems.push(`cleanup perangkat ${deviceId} gagal: ${error.message}`);
  }
  for (const customerId of created.customers) {
    const { error } = await service.from("customers").delete().eq("id", customerId);
    if (error) problems.push(`cleanup pelanggan ${customerId} gagal: ${error.message}`);
  }
  for (const userId of created.users) {
    const { error } = await service.auth.admin.deleteUser(userId);
    if (error) problems.push(`cleanup user ${userId} gagal: ${error.message}`);
  }
}

try {
  // 1. RPC notifikasi internal tidak boleh bisa dipanggil anon.
  expectError(
    "anon create_notification",
    (
      await anon.rpc("create_notification", {
        p_user_id: crypto.randomUUID(),
        p_type: "sistem",
        p_title: "uji",
        p_message: "uji",
      })
    ).error,
  );
  expectError(
    "anon create_notification_for_all_staff",
    (
      await anon.rpc("create_notification_for_all_staff", {
        p_type: "sistem",
        p_title: "uji",
        p_message: "uji",
      })
    ).error,
  );
  expectError(
    "anon cleanup_old_notifications",
    (await anon.rpc("cleanup_old_notifications", { p_older_than_days: 0 })).error,
  );

  const admin = await createTempStaff("admin");
  const technician = await createTempStaff("teknisi");

  // 2. Staf authenticated tidak boleh insert notifikasi langsung.
  for (const [label, staff] of [
    ["admin", admin],
    ["teknisi", technician],
  ]) {
    expectError(
      `${label} insert notifications`,
      (
        await staff.client.from("notifications").insert({
          user_id: staff.id,
          type: "sistem",
          title: "uji",
          message: "uji",
        })
      ).error,
    );
  }

  const { customerId, deviceId } = await createCustomerDevice();

  // 3. Trigger order baru tetap membuat notifikasi untuk semua staf aktif.
  const triggerOrder = await createOrder({ customerId, deviceId });
  const { data: notifications, error: notificationError } = await service
    .from("notifications")
    .select("user_id")
    .contains("data", { order_id: triggerOrder.id });
  if (notificationError) {
    problems.push(`baca notifikasi trigger gagal: ${notificationError.message}`);
  } else {
    const receivers = new Set((notifications ?? []).map((row) => row.user_id));
    for (const [label, staff] of [
      ["admin", admin],
      ["teknisi", technician],
    ]) {
      if (!receivers.has(staff.id)) {
        problems.push(`notifikasi trigger tidak dikirim ke ${label} aktif.`);
      }
    }
  }

  // 4. Teknisi tidak boleh update status langsung lewat REST.
  const handoverOrder = await createOrder({
    customerId,
    deviceId,
    status: "selesai",
    technicianId: technician.id,
  });
  expectError(
    "teknisi update status langsung",
    await technician.client
      .from("service_orders")
      .update({ status: "diambil" })
      .eq("id", handoverOrder.id),
  );
  const { data: afterTechUpdate } = await service
    .from("service_orders")
    .select("status")
    .eq("id", handoverOrder.id)
    .single();
  if (afterTechUpdate?.status !== "selesai") {
    problems.push(
      `status order berubah oleh update langsung: ${afterTechUpdate?.status}`,
    );
  }

  // 5. RPC change_order_status menolak serah terima tanpa invoice lunas.
  expectError(
    "admin change_order_status diambil tanpa lunas",
    (
      await admin.client.rpc("change_order_status", {
        p_order_id: handoverOrder.id,
        p_new_status: "diambil",
        p_note: null,
        p_warranty_days: null,
        p_warranty_terms: null,
        p_returned_equipment: null,
        p_equipment_snapshot: null,
      })
    ).error,
  );
  const { data: afterRpc } = await service
    .from("service_orders")
    .select("status")
    .eq("id", handoverOrder.id)
    .single();
  if (afterRpc?.status !== "selesai") {
    problems.push(`status order berubah tanpa pelunasan: ${afterRpc?.status}`);
  }
} catch (error) {
  problems.push(`eksekusi gagal: ${error instanceof Error ? error.message : String(error)}`);
} finally {
  await cleanup();
}

if (problems.length > 0) {
  for (const problem of problems) console.error(`FAIL: ${problem}`);
  process.exit(1);
}

console.log("PASS: keamanan RPC/policy notifikasi dan penolakan serah terima ilegal terverifikasi.");
