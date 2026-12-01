import type {
  Conversation,
  History,
  LoginResult,
  Message,
  MessageEvent,
  Page,
  Ticket,
  User,
} from "./types";
export type Guard<T> = (value: unknown) => value is T;
export function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}
export function isId(v: unknown): v is string {
  return (
    typeof v === "string" &&
    /^[1-9]\d{0,18}$/.test(v) &&
    BigInt(v) <= 9223372036854775807n
  );
}
function isCursor(v: unknown): v is string {
  return v === "0" || isId(v);
}
function isInteger(v: unknown): v is number {
  return typeof v === "number" && Number.isSafeInteger(v) && v >= 0;
}
export const isUser: Guard<User> = (v: unknown): v is User =>
  isRecord(v) &&
  isId(v.id) &&
  typeof v.username === "string" &&
  typeof v.nickname === "string";
export const isLogin: Guard<LoginResult> = (v: unknown): v is LoginResult =>
  isRecord(v) &&
  typeof v.accessToken === "string" &&
  v.accessToken.length > 0 &&
  v.tokenType === "Bearer" &&
  isUser(v.user);
export const isConversation: Guard<Conversation> = (
  v: unknown,
): v is Conversation =>
  isRecord(v) &&
  isId(v.id) &&
  (v.kind === "direct" || v.kind === "group") &&
  typeof v.name === "string" &&
  isId(v.ownerId);
export const isMessage: Guard<Message> = (v: unknown): v is Message =>
  isRecord(v) &&
  isId(v.id) &&
  isId(v.conversationId) &&
  isId(v.senderId) &&
  typeof v.clientId === "string" &&
  typeof v.content === "string" &&
  typeof v.createTime === "string" &&
  Number.isFinite(Date.parse(v.createTime));
export function arrayOf<T>(guard: Guard<T>): Guard<T[]> {
  return (v: unknown): v is T[] => Array.isArray(v) && v.every(guard);
}
export function pageOf<T>(guard: Guard<T>): Guard<Page<T>> {
  return (v: unknown): v is Page<T> =>
    isRecord(v) &&
    arrayOf(guard)(v.list) &&
    isInteger(v.total) &&
    isInteger(v.pageNum) &&
    v.pageNum > 0 &&
    isInteger(v.pageSize) &&
    v.pageSize > 0 &&
    v.pageSize <= 100;
}
export const isHistory: Guard<History> = (v: unknown): v is History =>
  isRecord(v) &&
  arrayOf(isMessage)(v.list) &&
  typeof v.hasMore === "boolean" &&
  isCursor(v.nextCursor);
export const isTicket: Guard<Ticket> = (v: unknown): v is Ticket =>
  isRecord(v) &&
  typeof v.ticket === "string" &&
  /^[a-f0-9]{64}$/.test(v.ticket) &&
  isInteger(v.expiresIn) &&
  v.expiresIn > 0;
export const isMessageEvent: Guard<MessageEvent> = (
  v: unknown,
): v is MessageEvent =>
  isRecord(v) && v.type === "message" && isMessage(v.data);
export const isNull: Guard<null> = (v: unknown): v is null => v === null;
