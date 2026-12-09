import { describe, expect, it } from "vitest";
import { channelOrigin } from "./discussion";

describe("channelOrigin", () => {
  it("membaca forward_origin model baru", () => {
    expect(
      channelOrigin({
        forward_origin: {
          type: "channel",
          chat: { id: -1005654846696 },
          message_id: 67,
        },
      }),
    ).toEqual({ channelChatId: -1005654846696, channelMessageId: 67 });
  });

  it("masih membaca field lama sebagai fallback", () => {
    expect(
      channelOrigin({
        forward_from_chat: { id: -1005654846696 },
        forward_from_message_id: 67,
      }),
    ).toEqual({ channelChatId: -1005654846696, channelMessageId: 67 });
  });

  it("menolak asal bukan channel", () => {
    expect(
      channelOrigin({
        forward_origin: { type: "user", chat: { id: 1 }, message_id: 2 },
      }),
    ).toBeNull();
  });

  it("menolak data tidak lengkap", () => {
    expect(channelOrigin({})).toBeNull();
    expect(
      channelOrigin({ forward_origin: { type: "channel", chat: { id: 1 } } }),
    ).toBeNull();
  });
});
