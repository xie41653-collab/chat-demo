import { onMounted, onScopeDispose, ref } from "vue";
import { chatApi } from "../api/chat";
import { ApiError, errorMessage, isCancelled } from "../api/client";
import { isMessageEvent } from "../api/schema";
import type { Message } from "../api/types";

export type ConnectionState =
  | "connecting"
  | "connected"
  | "reconnecting"
  | "offline";
interface Options {
  token: string;
  onMessage: (message: Message) => void;
  onReady: () => Promise<void>;
  onUnauthorized: () => void;
}
export function useRealtime(options: Options) {
  const state = ref<ConnectionState>("connecting");
  const hint = ref("正在建立实时连接");
  let socket: WebSocket | null = null;
  let retryTimer: ReturnType<typeof setTimeout> | undefined;
  let timeout: ReturnType<typeof setTimeout> | undefined;
  let controller: AbortController | null = null;
  let stopped = false;
  let generation = 0;
  let attempts = 0;
  function cleanup() {
    clearTimeout(retryTimer);
    clearTimeout(timeout);
    controller?.abort();
    controller = null;
    if (socket) {
      socket.onopen = null;
      socket.onclose = null;
      socket.onerror = null;
      socket.onmessage = null;
      socket.close();
      socket = null;
    }
  }
  function schedule(message: string) {
    if (stopped) return;
    clearTimeout(retryTimer);
    state.value = navigator.onLine ? "reconnecting" : "offline";
    hint.value = message;
    if (!navigator.onLine) return;
    const delay = Math.min(1000 * 2 ** Math.min(attempts++, 5), 30000);
    retryTimer = setTimeout(() => {
      void connect();
    }, delay);
  }
  async function connect() {
    if (stopped) return;
    const version = ++generation;
    cleanup();
    if (!navigator.onLine) {
      state.value = "offline";
      hint.value = "网络已断开，恢复后会自动重连";
      return;
    }
    state.value = attempts ? "reconnecting" : "connecting";
    hint.value = "正在建立实时连接";
    const requestController = new AbortController();
    controller = requestController;
    try {
      const ticket = await chatApi.ticket(
        options.token,
        requestController.signal,
      );
      if (stopped || version !== generation) return;
      const url = new URL("/api/v1/chat/ws", location.origin);
      url.protocol = location.protocol === "https:" ? "wss:" : "ws:";
      url.searchParams.set("ticket", ticket.ticket);
      const connection = new WebSocket(url);
      socket = connection;
      let openedAt = 0;
      timeout = setTimeout(() => {
        connection.close();
        schedule("实时连接超时，正在重试");
      }, 10000);
      connection.onopen = () => {
        if (stopped || version !== generation) {
          connection.close();
          return;
        }
        clearTimeout(timeout);
        openedAt = Date.now();
        state.value = "connected";
        hint.value = "实时连接已建立";
        void options.onReady().catch((cause) => {
          if (!stopped) hint.value = `历史同步未完成：${errorMessage(cause)}`;
        });
      };
      connection.onmessage = (event) => {
        if (stopped || version !== generation) return;
        try {
          const data: unknown = JSON.parse(String(event.data));
          if (!isMessageEvent(data)) throw new Error("实时消息格式异常");
          options.onMessage(data.data);
        } catch {
          hint.value = "实时消息格式异常，正在重新同步";
          connection.close();
        }
      };
      connection.onerror = () => {
        if (!stopped) hint.value = "实时连接失败，正在重试";
      };
      connection.onclose = () => {
        if (stopped || version !== generation) return;
        clearTimeout(timeout);
        if (openedAt && Date.now() - openedAt > 10000) attempts = 0;
        schedule("连接已断开，正在自动重连并补拉消息");
      };
    } catch (cause) {
      if (stopped || version !== generation || isCancelled(cause)) return;
      if (cause instanceof ApiError && cause.status === 401) {
        options.onUnauthorized();
        return;
      }
      schedule(errorMessage(cause));
    }
  }
  function online() {
    void connect();
  }
  function offline() {
    ++generation;
    cleanup();
    state.value = "offline";
    hint.value = "网络已断开，恢复后会自动重连";
  }
  onMounted(() => {
    window.addEventListener("online", online);
    window.addEventListener("offline", offline);
    void connect();
  });
  onScopeDispose(() => {
    stopped = true;
    ++generation;
    cleanup();
    window.removeEventListener("online", online);
    window.removeEventListener("offline", offline);
  });
  return { state, hint, reconnect: connect };
}
