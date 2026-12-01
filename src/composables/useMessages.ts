import { computed, onScopeDispose, reactive, ref } from "vue";
import { chatApi } from "../api/chat";
import { errorMessage, isCancelled } from "../api/client";
import type { Message, PendingMessage } from "../api/types";
import { compareIds, mergeMessages } from "../utils/messages";

export interface Thread {
  messages: Message[];
  pending: PendingMessage[];
  initialized: boolean;
  loading: boolean;
  loadingOlder: boolean;
  syncing: boolean;
  hasOlder: boolean;
  oldestCursor: string;
  syncCursor: string;
  error: string;
}
export function useMessages(
  token: string,
  userId: string,
  onError: (cause: unknown) => void,
) {
  const threads = reactive(new Map<string, Thread>());
  const selectedId = ref<string | null>(null);
  const controller = new AbortController();
  let disposed = false;
  function get(id: string): Thread {
    let thread = threads.get(id);
    if (!thread) {
      thread = reactive<Thread>({
        messages: [],
        pending: [],
        initialized: false,
        loading: false,
        loadingOlder: false,
        syncing: false,
        hasOlder: false,
        oldestCursor: "0",
        syncCursor: "0",
        error: "",
      });
      threads.set(id, thread);
    }
    return thread;
  }
  const current = computed(() =>
    selectedId.value ? get(selectedId.value) : null,
  );
  function receive(message: Message) {
    if (disposed) return;
    const thread = get(message.conversationId);
    thread.messages = mergeMessages(thread.messages, [message]);
    if (message.senderId === userId)
      thread.pending = thread.pending.filter(
        (item) => item.clientId !== message.clientId,
      );
  }
  function fail(thread: Thread, cause: unknown) {
    if (!disposed && !isCancelled(cause)) {
      thread.error = errorMessage(cause);
      onError(cause);
    }
  }
  async function load(id: string) {
    const thread = get(id);
    if (thread.loading || thread.initialized) return;
    thread.loading = true;
    thread.error = "";
    try {
      const data = await chatApi.history(token, id, {}, controller.signal);
      if (disposed) return;
      thread.messages = mergeMessages(thread.messages, data.list);
      thread.hasOlder = data.hasMore;
      thread.oldestCursor = data.nextCursor;
      // 实时事件不推进补拉位置；只有已完成的历史查询能确认中间没有遗漏。
      thread.syncCursor = data.list[0]?.id ?? "0";
      thread.initialized = true;
    } catch (cause) {
      fail(thread, cause);
    } finally {
      if (!disposed) thread.loading = false;
    }
  }
  async function older(id: string) {
    const thread = get(id);
    if (thread.loadingOlder || !thread.hasOlder) return;
    thread.loadingOlder = true;
    thread.error = "";
    try {
      const data = await chatApi.history(
        token,
        id,
        { beforeId: thread.oldestCursor },
        controller.signal,
      );
      if (disposed) return;
      thread.messages = mergeMessages(thread.messages, data.list);
      thread.hasOlder = data.hasMore;
      thread.oldestCursor = data.nextCursor;
    } catch (cause) {
      fail(thread, cause);
    } finally {
      if (!disposed) thread.loadingOlder = false;
    }
  }
  async function sync(id: string) {
    const thread = get(id);
    if (!thread.initialized || thread.syncing || disposed) return;
    thread.syncing = true;
    thread.error = "";
    try {
      if (thread.syncCursor === "0") {
        // 后端 afterId=0 表示首次历史查询，空会话离线后须向前翻页补齐全部新增记录。
        let data = await chatApi.history(token, id, {}, controller.signal);
        const newest = data.list[0]?.id ?? "0";
        if (disposed) return;
        thread.messages = mergeMessages(thread.messages, data.list);
        while (data.hasMore && !disposed) {
          const previous = data.nextCursor;
          data = await chatApi.history(
            token,
            id,
            { beforeId: previous },
            controller.signal,
          );
          if (disposed) return;
          if (data.hasMore && compareIds(data.nextCursor, previous) >= 0)
            throw new Error("历史消息游标未前进");
          thread.messages = mergeMessages(thread.messages, data.list);
        }
        thread.syncCursor = newest;
      } else {
        let hasMore = true;
        while (hasMore && !disposed) {
          const previous = thread.syncCursor;
          const data = await chatApi.history(
            token,
            id,
            { afterId: previous },
            controller.signal,
          );
          if (disposed) return;
          if (data.hasMore && compareIds(data.nextCursor, previous) <= 0)
            throw new Error("补拉消息游标未前进");
          thread.messages = mergeMessages(thread.messages, data.list);
          if (compareIds(data.nextCursor, thread.syncCursor) > 0)
            thread.syncCursor = data.nextCursor;
          hasMore = data.hasMore;
        }
      }
    } catch (cause) {
      fail(thread, cause);
    } finally {
      if (!disposed) thread.syncing = false;
    }
  }
  async function perform(
    id: string,
    pending: PendingMessage,
  ): Promise<boolean> {
    const thread = get(id);
    pending.state = "sending";
    pending.error = "";
    try {
      const message = await chatApi.send(
        token,
        id,
        { clientId: pending.clientId, content: pending.content },
        controller.signal,
      );
      if (disposed) return false;
      receive(message);
      return true;
    } catch (cause) {
      if (disposed || isCancelled(cause)) return false;
      // HTTP 确认丢失但 WebSocket 已确认时，不将成功消息错误地标成失败。
      if (!thread.pending.some((item) => item.clientId === pending.clientId))
        return true;
      pending.state = "failed";
      pending.error = errorMessage(cause);
      onError(cause);
      return false;
    }
  }
  async function send(id: string, content: string): Promise<boolean> {
    const text = content.trim();
    if (!text || Array.from(text).length > 2000) return false;
    const pending: PendingMessage = reactive({
      clientId: crypto.randomUUID(),
      content: text,
      conversationId: id,
      createdAt: new Date().toISOString(),
      state: "sending",
      error: "",
    });
    get(id).pending.push(pending);
    return perform(id, pending);
  }
  async function retry(id: string, clientId: string) {
    const item = get(id).pending.find(
      (message) => message.clientId === clientId,
    );
    if (item?.state === "failed") await perform(id, item);
  }
  async function syncLoaded() {
    for (const [id, thread] of threads)
      if (thread.initialized && !disposed) await sync(id);
  }
  onScopeDispose(() => {
    disposed = true;
    controller.abort();
  });
  return {
    threads,
    selectedId,
    current,
    get,
    receive,
    load,
    older,
    sync,
    syncLoaded,
    send,
    retry,
  };
}
