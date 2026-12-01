import { isRecord } from "./schema";
import type { Guard } from "./schema";

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  constructor(message: string, status = 0, code = "") {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}
export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "操作未完成，请稍后重试";
}
export function isCancelled(error: unknown): boolean {
  return error instanceof DOMException && error.name === "AbortError";
}
interface Options {
  method?: "GET" | "POST" | "DELETE";
  token?: string;
  body?: unknown;
  signal?: AbortSignal;
}
// 统一校验 HTTP 状态、业务码和载荷形状，领域 API 只返回已验证的 data。
export async function request<T>(
  path: string,
  guard: Guard<T>,
  options: Options = {},
): Promise<T> {
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (options.signal?.aborted) controller.abort();
  options.signal?.addEventListener("abort", abort, { once: true });
  const timer = setTimeout(
    () =>
      controller.abort(
        new DOMException("请求超时，请检查网络后重试", "TimeoutError"),
      ),
    15000,
  );
  try {
    const headers = new Headers({ Accept: "application/json" });
    if (options.token) headers.set("Authorization", `Bearer ${options.token}`);
    if (options.body !== undefined)
      headers.set("Content-Type", "application/json");
    let response: Response;
    try {
      response = await fetch(`/api/v1${path}`, {
        method: options.method ?? "GET",
        headers,
        body:
          options.body === undefined ? undefined : JSON.stringify(options.body),
        signal: controller.signal,
        credentials: "same-origin",
      });
    } catch (error) {
      if (options.signal?.aborted)
        throw new DOMException("请求已取消", "AbortError");
      if (controller.signal.aborted)
        throw new ApiError("请求超时，请检查网络后重试");
      if (isCancelled(error)) throw error;
      throw new ApiError("无法连接服务，请检查网络或后端是否已启动");
    }
    let envelope: unknown;
    try {
      envelope = await response.json();
    } catch {
      if (options.signal?.aborted)
        throw new DOMException("请求已取消", "AbortError");
      if (controller.signal.aborted)
        throw new ApiError("请求超时，请检查网络后重试");
      throw new ApiError(
        "服务响应格式异常，请检查后端接口与代理配置",
        response.status,
      );
    }
    if (
      !isRecord(envelope) ||
      typeof envelope.code !== "string" ||
      typeof envelope.msg !== "string" ||
      !("data" in envelope)
    )
      throw new ApiError("接口响应不符合约定", response.status);
    if (!response.ok || envelope.code !== "00000") {
      const message =
        response.status === 503
          ? `${envelope.msg}，请确认后端数据库已就绪`
          : envelope.msg;
      throw new ApiError(message || "请求失败", response.status, envelope.code);
    }
    if (!guard(envelope.data))
      throw new ApiError(
        "接口数据格式异常，请确认前后端版本一致",
        response.status,
      );
    return envelope.data;
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener("abort", abort);
  }
}
