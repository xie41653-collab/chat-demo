import { request } from "./client";
import {
  arrayOf,
  isConversation,
  isHistory,
  isId,
  isMessage,
  isNull,
  isTicket,
  isUser,
  pageOf,
} from "./schema";
import type { MessageInput } from "./types";
function roomPath(id: string): string {
  if (!isId(id)) throw new Error("无效的会话 ID");
  return `/chat/conversations/${id}`;
}
export const chatApi = {
  users: (
    token: string,
    pageNum: number,
    keyword: string,
    signal?: AbortSignal,
  ) =>
    request(
      `/chat/users?${new URLSearchParams({ pageNum: String(pageNum), pageSize: "30", keyword })}`,
      pageOf(isUser),
      { token, signal },
    ),
  conversations: (token: string, pageNum: number, signal?: AbortSignal) =>
    request(
      `/chat/conversations?pageNum=${pageNum}&pageSize=20`,
      pageOf(isConversation),
      { token, signal },
    ),
  members: (token: string, id: string, signal?: AbortSignal) =>
    request(`${roomPath(id)}/members`, arrayOf(isUser), { token, signal }),
  direct: (token: string, peerId: string, signal?: AbortSignal) =>
    request("/chat/direct-conversations", isConversation, {
      method: "POST",
      token,
      body: { peerId },
      signal,
    }),
  group: (
    token: string,
    name: string,
    memberIds: string[],
    signal?: AbortSignal,
  ) =>
    request("/chat/group-conversations", isConversation, {
      method: "POST",
      token,
      body: { name, memberIds },
      signal,
    }),
  invite: (
    token: string,
    id: string,
    userIds: string[],
    signal?: AbortSignal,
  ) =>
    request(`${roomPath(id)}/members`, isNull, {
      method: "POST",
      token,
      body: { userIds },
      signal,
    }),
  leave: (token: string, id: string, signal?: AbortSignal) =>
    request(`${roomPath(id)}/members/me`, isNull, {
      method: "DELETE",
      token,
      signal,
    }),
  ticket: (token: string, signal?: AbortSignal) =>
    request("/chat/ws-tickets", isTicket, { method: "POST", token, signal }),
  async history(
    token: string,
    id: string,
    cursor: { beforeId?: string; afterId?: string },
    signal?: AbortSignal,
  ) {
    const query = new URLSearchParams({ limit: "30", ...cursor });
    const data = await request(`${roomPath(id)}/messages?${query}`, isHistory, {
      token,
      signal,
    });
    if (!data.list.every((message) => message.conversationId === id))
      throw new Error("消息所属会话与请求不一致");
    return data;
  },
  async send(
    token: string,
    id: string,
    body: MessageInput,
    signal?: AbortSignal,
  ) {
    const data = await request(`${roomPath(id)}/messages`, isMessage, {
      method: "POST",
      token,
      body,
      signal,
    });
    if (data.conversationId !== id || data.clientId !== body.clientId)
      throw new Error("消息确认与发送内容不一致");
    return data;
  },
};
