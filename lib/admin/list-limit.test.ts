import { describe, expect, it } from "vitest";

import {
  LIST_MAX_LIMIT,
  LIST_PAGE_SIZE,
  nextListLimit,
  parseListLimit,
} from "./list-limit";

describe("parseListLimit", () => {
  it("memakai ukuran halaman untuk nilai kosong atau tidak valid", () => {
    expect(parseListLimit(undefined)).toBe(LIST_PAGE_SIZE);
    expect(parseListLimit("abc")).toBe(LIST_PAGE_SIZE);
  });

  it("membatasi nilai ke rentang aman", () => {
    expect(parseListLimit("50")).toBe(LIST_PAGE_SIZE);
    expect(parseListLimit("400")).toBe(400);
    expect(parseListLimit(String(LIST_MAX_LIMIT + 500))).toBe(LIST_MAX_LIMIT);
  });
});

describe("nextListLimit", () => {
  it("menambah satu halaman tanpa melewati batas", () => {
    expect(nextListLimit(LIST_PAGE_SIZE)).toBe(LIST_PAGE_SIZE * 2);
    expect(nextListLimit(LIST_MAX_LIMIT)).toBe(LIST_MAX_LIMIT);
  });
});
