import { describe, expect, it } from "vitest";
import { parseCommand } from "./commands";

describe("parseCommand", () => {
  it("mengembalikan null untuk pesan biasa", () => {
    expect(parseCommand("solusi done install ulang")).toBeNull();
    expect(parseCommand("  halo ")).toBeNull();
    expect(parseCommand("")).toBeNull();
  });

  it("membaca perintah tanpa argumen", () => {
    expect(parseCommand("/lapor")).toEqual({ name: "lapor", args: [] });
    expect(parseCommand("/START")).toEqual({ name: "start", args: [] });
    expect(parseCommand("  /lapor  ")).toEqual({ name: "lapor", args: [] });
  });

  it("membaca perintah dengan argumen", () => {
    expect(parseCommand("/ikat 12345 budi@nexora.id")).toEqual({
      name: "ikat",
      args: ["12345", "budi@nexora.id"],
    });
    expect(parseCommand("/claim secret123")).toEqual({
      name: "claim",
      args: ["secret123"],
    });
  });

  it("mengabaikan suffix @namabot", () => {
    expect(parseCommand("/lapor@NexoraBot")).toEqual({ name: "lapor", args: [] });
    expect(parseCommand("/ikat@MyBot 123 email@x.y")).toEqual({
      name: "ikat",
      args: ["123", "email@x.y"],
    });
  });

  it("angka dan underscore di nama perintah diizinkan", () => {
    expect(parseCommand("/cmd_123 abc")).toEqual({ name: "cmd_123", args: ["abc"] });
  });
});