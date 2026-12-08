import { describe, expect, it } from "vitest";
import { addPendingMedia, pickLargestPhoto } from "./media";

const photo = (width: number, height: number, id = "u") => ({
  file_id: `f${id}${width}`,
  file_unique_id: `uniq-${id}-${width}`,
  width,
  height,
});

describe("pickLargestPhoto", () => {
  it("memilih ukuran piksel terbesar", () => {
    const picked = pickLargestPhoto([photo(90, 90), photo(800, 600), photo(320, 240)]);
    expect(picked?.width).toBe(800);
  });

  it("null bila tidak ada foto", () => {
    expect(pickLargestPhoto([])).toBeNull();
    expect(pickLargestPhoto(undefined)).toBeNull();
  });
});

describe("addPendingMedia", () => {
  it("menolak duplikat", () => {
    const first = addPendingMedia([], { fileId: "a", uniqueId: "u1" });
    expect(first.added).toBe(true);
    const second = addPendingMedia(first.list, { fileId: "a", uniqueId: "u1" });
    expect(second.added).toBe(false);
    expect(second.list).toHaveLength(1);
  });

  it("maksimal 6 foto", () => {
    let list: { fileId: string; uniqueId: string }[] = [];
    for (let i = 0; i < 6; i += 1) {
      list = addPendingMedia(list, { fileId: `f${i}`, uniqueId: `u${i}` }).list;
    }
    expect(
      addPendingMedia(list, { fileId: "f7", uniqueId: "u7" }).added,
    ).toBe(false);
  });
});
