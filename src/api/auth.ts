import { request } from "./client";
import { isLogin, isUser } from "./schema";
import type { Credentials, Registration } from "./types";
export const authApi = {
  login: (form: Credentials, signal?: AbortSignal) =>
    request("/auth/login", isLogin, { method: "POST", body: form, signal }),
  register: (form: Registration, signal?: AbortSignal) =>
    request("/auth/register", isUser, { method: "POST", body: form, signal }),
  me: (token: string, signal?: AbortSignal) =>
    request("/auth/me", isUser, { token, signal }),
};
