import vue from "@vitejs/plugin-vue";
import { defineConfig, loadEnv } from "vite";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const target = new URL(env.CHAT_API_TARGET || "http://127.0.0.1:8080");
  if (
    !["http:", "https:"].includes(target.protocol) ||
    target.username ||
    target.password ||
    target.pathname !== "/" ||
    target.search ||
    target.hash
  )
    throw new Error("CHAT_API_TARGET 必须是无凭据和路径的 HTTP/HTTPS 服务地址");
  // 保留浏览器 Host 与 Origin，使后端同源检查有效；不通过改写 Origin 绕过校验。
  const proxy = {
    "/api": { target: target.origin, ws: true, changeOrigin: false },
  };
  return {
    plugins: [vue()],
    server: { host: "127.0.0.1", port: 5173, strictPort: true, proxy },
    preview: { proxy },
  };
});
