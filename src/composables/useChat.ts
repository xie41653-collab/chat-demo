import { computed, onMounted, onScopeDispose, reactive, ref } from "vue";
import { chatApi } from "../api/chat";
import { ApiError, errorMessage, isCancelled } from "../api/client";
import type { Conversation, Message, User } from "../api/types";
import { compareIds } from "../utils/messages";
import { useMessages } from "./useMessages";
import { useRealtime } from "./useRealtime";

export function useChat(user: User, token: string, onExpired: () => void) {
  const conversations = ref<Conversation[]>([]);
  const members = reactive(new Map<string, User[]>());
  const latest = reactive(new Map<string, Message>());
  const unread = reactive(new Map<string, number>());
  const ignored = new Set<string>();
  const loading = ref(false);
  const hasMore = ref(false);
  const listError = ref("");
  const notice = ref("");
  const controller = new AbortController();
  const memberRequests = new Map<string, Promise<void>>();
  let queuedRefresh = false;
  let page = 0;
  let disposed = false;
  let timer: ReturnType<typeof setInterval> | undefined;
  function authError(cause: unknown) {
    if (cause instanceof ApiError && cause.status === 401) onExpired();
  }
  const messages = useMessages(token, user.id, authError);
  const selected = computed(
    () =>
      conversations.value.find(
        (room) => room.id === messages.selectedId.value,
      ) ?? null,
  );
  function title(room: Conversation): string {
    return room.kind === "group"
      ? room.name
      : (members.get(room.id)?.find((person) => person.id !== user.id)
          ?.nickname ?? "单聊会话");
  }
  function senderName(roomId: string, id: string): string {
    return id === user.id
      ? user.nickname
      : (members.get(roomId)?.find((person) => person.id === id)?.nickname ??
          `用户 ${id}`);
  }
  function upsert(room: Conversation) {
    conversations.value = [
      ...conversations.value.filter((item) => item.id !== room.id),
      room,
    ].sort((a, b) => compareIds(b.id, a.id));
  }
  async function getMembers(id: string, force = false): Promise<void> {
    if (!force && members.has(id)) return;
    const existing = memberRequests.get(id);
    if (existing) return existing;
    const promise = chatApi
      .members(token, id, controller.signal)
      .then((list) => {
        if (!disposed) members.set(id, list);
      })
      .finally(() => {
        memberRequests.delete(id);
      });
    memberRequests.set(id, promise);
    return promise;
  }
  async function select(room: Conversation) {
    messages.selectedId.value = room.id;
    unread.set(room.id, 0);
    try {
      await Promise.all([messages.load(room.id), getMembers(room.id)]);
      if (!disposed) {
        const last = messages.get(room.id).messages.at(-1);
        const previous = latest.get(room.id);
        if (last && (!previous || compareIds(last.id, previous.id) > 0))
          latest.set(room.id, last);
      }
    } catch (cause) {
      if (!disposed && !isCancelled(cause)) {
        messages.get(room.id).error = errorMessage(cause);
        authError(cause);
      }
    }
  }
  async function refresh(reset = true) {
    if (disposed) return;
    if (loading.value) {
      if (reset) queuedRefresh = true;
      return;
    }
    loading.value = true;
    listError.value = "";
    try {
      const nextPage = reset ? 1 : page + 1;
      const data = await chatApi.conversations(
        token,
        nextPage,
        controller.signal,
      );
      if (disposed) return;
      for (const room of data.list) if (!ignored.has(room.id)) upsert(room);
      page = nextPage;
      hasMore.value = nextPage * data.pageSize < data.total;
      for (const room of data.list) {
        if (disposed) return;
        if (room.kind === "direct" && !members.has(room.id)) {
          try {
            await getMembers(room.id);
          } catch (cause) {
            if (!isCancelled(cause)) {
              authError(cause);
              listError.value = `部分会话信息加载失败：${errorMessage(cause)}`;
            }
          }
        }
      }
    } catch (cause) {
      if (!disposed && !isCancelled(cause)) {
        listError.value = errorMessage(cause);
        authError(cause);
      }
    } finally {
      if (!disposed) {
        loading.value = false;
        if (queuedRefresh) {
          queuedRefresh = false;
          void refresh();
        }
      }
    }
  }
  function incoming(message: Message) {
    if (ignored.has(message.conversationId)) return;
    const alreadyReceived = messages
      .get(message.conversationId)
      .messages.some((item) => item.id === message.id);
    messages.receive(message);
    const previous = latest.get(message.conversationId);
    if (!previous || compareIds(message.id, previous.id) > 0)
      latest.set(message.conversationId, message);
    if (
      !alreadyReceived &&
      message.senderId !== user.id &&
      (messages.selectedId.value !== message.conversationId || document.hidden)
    )
      unread.set(
        message.conversationId,
        (unread.get(message.conversationId) ?? 0) + 1,
      );
    if (!conversations.value.some((room) => room.id === message.conversationId))
      void refresh();
  }
  const realtime = useRealtime({
    token,
    onMessage: incoming,
    onUnauthorized: onExpired,
    onReady: async () => {
      await refresh();
      await messages.syncLoaded();
    },
  });
  async function mutate<T>(action: () => Promise<T>): Promise<T> {
    try {
      return await action();
    } catch (cause) {
      authError(cause);
      throw cause;
    }
  }
  async function createDirect(peerId: string) {
    const room = await mutate(() =>
      chatApi.direct(token, peerId, controller.signal),
    );
    if (!disposed) {
      ignored.delete(room.id);
      upsert(room);
      await select(room);
    }
  }
  async function createGroup(name: string, ids: string[]) {
    const room = await mutate(() =>
      chatApi.group(token, name, ids, controller.signal),
    );
    if (!disposed) {
      upsert(room);
      await select(room);
    }
  }
  async function invite(id: string, ids: string[]) {
    await mutate(() => chatApi.invite(token, id, ids, controller.signal));
    if (!disposed) {
      await getMembers(id, true);
      notice.value = "成员已加入群聊";
    }
  }
  async function leave(id: string) {
    await mutate(() => chatApi.leave(token, id, controller.signal));
    if (disposed) return;
    ignored.add(id);
    conversations.value = conversations.value.filter((room) => room.id !== id);
    members.delete(id);
    unread.delete(id);
    messages.threads.delete(id);
    if (messages.selectedId.value === id) messages.selectedId.value = null;
    notice.value = "已退出群聊";
  }
  async function send(id: string, content: string) {
    const success = await messages.send(id, content);
    if (success) {
      const last = messages.get(id).messages.at(-1);
      if (last) latest.set(id, last);
    }
    return success;
  }
  function visible() {
    if (!document.hidden) {
      if (messages.selectedId.value) {
        unread.set(messages.selectedId.value, 0);
        void messages.sync(messages.selectedId.value);
      }
      void refresh();
    }
  }
  onMounted(() => {
    timer = setInterval(() => {
      if (!document.hidden) void refresh();
    }, 30000);
    document.addEventListener("visibilitychange", visible);
  });
  onScopeDispose(() => {
    disposed = true;
    controller.abort();
    clearInterval(timer);
    document.removeEventListener("visibilitychange", visible);
  });
  return {
    conversations,
    members,
    latest,
    unread,
    loading,
    hasMore,
    listError,
    notice,
    selected,
    messages,
    realtime,
    title,
    senderName,
    select,
    refresh,
    getMembers,
    createDirect,
    createGroup,
    invite,
    leave,
    send,
  };
}
