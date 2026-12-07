/**
 * Parser perintah bot Telegram.
 * Hanya mengenali format /command[@namabot] argumen...
 * Pesan biasa mengembalikan null.
 */

const COMMAND_REGEX = /^\/([a-zA-Z0-9_]+)(?:@\w+)?(?:\s+(.*))?$/;

export interface ParsedCommand {
  name: string;
  args: string[];
}

/**
 * Parse teks jadi perintah.
 * @returns ParsedCommand atau null bila bukan perintah.
 */
export function parseCommand(text: string): ParsedCommand | null {
  const trimmed = text.trim();
  const match = trimmed.match(COMMAND_REGEX);
  if (!match) return null;

  const name = match[1].toLowerCase();
  const rawArgs = match[2]?.trim() ?? "";
  const args = rawArgs ? rawArgs.split(/\s+/) : [];
  return { name, args };
}