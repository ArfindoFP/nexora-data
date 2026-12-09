import { expect, it } from "vitest";

import { fetchAll } from "./fetch-all";

function fakeQuery(total: number) {
  return {
    async range(from: number, to: number) {
      const length = Math.max(0, Math.min(total, to + 1) - from);
      return {
        data: Array.from({ length }, (_, index) => from + index),
        error: null,
      };
    },
  };
}

it("fetchAll mengambil semua baris melewati batas 1000", async () => {
  await expect(fetchAll(fakeQuery(1500))).resolves.toHaveLength(1500);
});

it("fetchAll berhenti di cap", async () => {
  await expect(fetchAll(fakeQuery(60000), 1000, 50000)).resolves.toHaveLength(50000);
});

it("fetchAll melempar error dari Supabase", async () => {
  const query = {
    async range() {
      return { data: null, error: { message: "gagal" } };
    },
  };
  await expect(fetchAll(query)).rejects.toThrow("gagal");
});
