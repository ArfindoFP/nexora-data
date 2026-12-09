/**
 * Asal post channel dari pesan auto-forward di grup diskusi.
 * Bot API baru memakai `forward_origin`; field lama hanya fallback.
 */

export type ChannelOrigin = {
  channelChatId: number;
  channelMessageId: number;
};

type OriginMessage = {
  forward_origin?: {
    type?: string;
    chat?: { id?: number };
    message_id?: number;
  };
  forward_from_chat?: { id?: number };
  forward_from_message_id?: number;
};

export function channelOrigin(message: OriginMessage): ChannelOrigin | null {
  const origin =
    message.forward_origin?.type === "channel" ? message.forward_origin : null;
  const channelChatId =
    origin?.chat?.id ?? message.forward_from_chat?.id;
  const channelMessageId =
    origin?.message_id ?? message.forward_from_message_id;

  if (!channelChatId || !channelMessageId) return null;
  return { channelChatId, channelMessageId };
}
