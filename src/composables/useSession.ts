import { onScopeDispose, ref } from "vue";
import { authApi } from "../api/auth";
import { ApiError, errorMessage, isCancelled } from "../api/client";
import type { Credentials, Registration, User } from "../api/types";

const storageKey = "tongpin.chat.session.v1";
export function useSession() {
  const status = ref<"checking" | "guest" | "authenticated" | "error">(
    "checking",
  );
  const user = ref<User | null>(null);
  const token = ref("");
  const error = ref("");
  const storageNotice = ref("");
  const busy = ref(false);
  const controller = new AbortController();
  let disposed = false;
  function persist(value: string) {
    try {
      if (value) sessionStorage.setItem(storageKey, value);
      else sessionStorage.removeItem(storageKey);
    } catch {
      storageNotice.value = "浏览器限制了会话存储，刷新页面后需要重新登录。";
    }
  }
  function logout(message = "") {
    persist("");
    token.value = "";
    user.value = null;
    status.value = "guest";
    error.value = message;
  }
  function expire() {
    logout("登录已过期或账户不可用，请重新登录。");
  }
  async function restore() {
    status.value = "checking";
    error.value = "";
    try {
      if (!token.value) {
        try {
          token.value = sessionStorage.getItem(storageKey) ?? "";
        } catch {
          storageNotice.value = "会话存储不可用，登录仅在当前页面生效。";
        }
      }
      if (!token.value) {
        status.value = "guest";
        return;
      }
      const current = await authApi.me(token.value, controller.signal);
      if (!disposed) {
        user.value = current;
        status.value = "authenticated";
      }
    } catch (cause) {
      if (disposed || isCancelled(cause)) return;
      if (cause instanceof ApiError && cause.status === 401) expire();
      else {
        error.value = errorMessage(cause);
        status.value = "error";
      }
    }
  }
  async function authenticate(
    form: Credentials | Registration,
    register: boolean,
  ): Promise<boolean> {
    if (busy.value) return false;
    busy.value = true;
    error.value = "";
    let registered = false;
    try {
      if (register && "nickname" in form) {
        await authApi.register(form, controller.signal);
        registered = true;
      }
      const result = await authApi.login(
        { username: form.username, password: form.password },
        controller.signal,
      );
      if (disposed) return false;
      token.value = result.accessToken;
      user.value = result.user;
      persist(result.accessToken);
      status.value = "authenticated";
      return true;
    } catch (cause) {
      if (!disposed && !isCancelled(cause)) {
        error.value = registered
          ? `账号已创建，请切换到登录后重试：${errorMessage(cause)}`
          : errorMessage(cause);
      }
      return false;
    } finally {
      if (!disposed) busy.value = false;
    }
  }
  onScopeDispose(() => {
    disposed = true;
    controller.abort();
  });
  return {
    status,
    user,
    token,
    error,
    busy,
    storageNotice,
    restore,
    authenticate,
    logout,
    expire,
  };
}
