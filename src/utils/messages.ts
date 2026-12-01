import type { Message } from "../api/types";
export function compareIds(a: string, b: string): number {
  const left = BigInt(a);
  const right = BigInt(b);
  return left < right ? -1 : left > right ? 1 : 0;
}
export function mergeMessages(
  current: Message[],
  incoming: Message[],
): Message[] {
  const unique = new Map(current.map((message) => [message.id, message]));
  for (const message of incoming) unique.set(message.id, message);
  return [...unique.values()].sort((a, b) => compareIds(a.id, b.id));
}
export function timeLabel(time: string): string {
  return new Intl.DateTimeFormat("zh-CN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(time));
}
export function dateLabel(time: string): string {
  return new Intl.DateTimeFormat("zh-CN", {
    month: "long",
    day: "numeric",
  }).format(new Date(time));
}
export function avatarLetter(name: string): string {
  return Array.from(name.trim())[0]?.toUpperCase() ?? "?";
}
export function avatarTone(id: string): string {
  return (
    ["mint", "peach", "lavender", "blue"][Number(BigInt(id) % 4n)] ?? "mint"
  );
}
