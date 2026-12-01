# 同频 · Chat Demo

基于现有 Vue 3 + TypeScript + Vite 项目实现的聊天前端，连接配套 Gin 后端。保留 npm、原生 CSS 与 Vue Composition API，没有新增运行时依赖。

支持注册/登录、通讯录搜索、发起单聊、创建群聊、群主邀请成员、普通成员退群、文本与表情消息、历史分页、实时推送、断线补拉、失败重试及移动端布局。

## 本地联调

先启动最新后端，并确认 MySQL 数据库已存在、聊天建表脚本已执行：

```sh
cd /Users/edy/Documents/goproject/base
mysql -u root -p base < sql/mysql/002_chat.sql
# 在此后端终端设置真实配置，密钥不要放进前端 .env。
export BASE_SECURITY_SECRET='replace-with-your-own-secret-at-least-32-bytes'
export BASE_DATABASE_ENABLED=true
export BASE_DATABASE_DSN='root:your_password@tcp(127.0.0.1:3306)/base?charset=utf8mb4&parseTime=True&loc=UTC&timeout=3s&readTimeout=5s&writeTimeout=5s'
go run . -config configs/dev.yaml
```

若 8080 已有旧进程，请在原终端停止旧进程后重新启动。开发时观察到旧版本的 `/healthz` 正常，但 `/api/v1/auth/register` 返回 404；这说明进程没有加载新增聊天接口。修改 Go 源码不会自动更新已启动的进程。

另开终端启动前端：

```sh
cd /Users/edy/Documents/webproject/chat-demo
npm ci
# 默认代理到 http://127.0.0.1:8080，可不复制配置直接启动。
# 需要改后端地址时复制并编辑 .env.local。
cp .env.example .env.local
npm run dev
```

访问 `http://127.0.0.1:5173`。已有同项目 Vite 服务运行时，代码会热更新；修改代理地址后需重启 Vite。端口占用时程序会明确退出，避免误访问另一套服务。

环境变量 `CHAT_API_TARGET` 只配置 Vite 开发/预览服务器的代理目标，必须是无凭据、路径、query 的 HTTP/HTTPS origin。示例：

```sh
CHAT_API_TARGET=http://127.0.0.1:8081 npm run dev
```

浏览器始终请求同源 `/api/v1`。HTTP 与 WebSocket 均通过 Vite 代理，保留原始 Host/Origin，兼容后端同源检查；没有关闭校验或强制改写 Origin。不要把后端签名密钥或数据库密码放入 `VITE_*`、源码或前端配置。

## 两个账号测试

1. 在普通窗口注册 Alice，另一个浏览器或无痕窗口注册 Bob。注册成功后自动登录。账号昵称可以中文，用户名为 3–32 位字母/数字，密码至少 8 个字符且最多 72 字节。
2. Alice 点击“发起聊天”，搜索 Bob，选择后开始单聊。两端都能收发消息。
3. 在“发起聊天”弹窗切换“群聊”，填写群名并选择成员；群主可在群成员弹窗继续邀请用户。
4. 普通成员可在群成员弹窗退出；群主不展示退群入口。新成员可查看全部群历史，与当前后端规则一致。
5. 断开 Bob 的网络，Alice 继续发送消息，恢复网络后检查 Bob 自动补拉。网络关闭时发送失败的消息可点击“重试”，保留原 clientId。
6. 查看历史超过 30 条的会话，点击“查看更早的消息”；向前翻页时保持阅读位置。

首次进入为空会话列表是正常状态，没有预置账户或伪造聊天记录。新邀请会话可点击刷新查看，也会在收到首条消息或后台轮询时出现。

## 接口与状态约定

- 以配套后端的 `api/swagger.json`、`internal/auth/model` 和 `internal/chat/model` 为契约。业务成功码为字符串 `00000`，统一客户端解包 `data`；HTTP/业务失败和载荷格式异常均抛出错误。
- 用户、会话、消息 ID 始终使用十进制字符串，通过 BigInt 比较，不转成 JavaScript Number。
- 请求和响应在领域 API 边界做运行时校验；组件不猜测数组位置或成功码。
- 发送使用 HTTP POST；WebSocket 只接收推送。客户端使用 crypto.randomUUID 生成消息 ID，失败重试沿用原 ID 和内容。
- WebSocket 通过登录接口颁发的令牌申请 30 秒一次性凭证，长期 token 不进入 WebSocket URL。断线采用退避重连，重连后补拉已打开过的会话。
- 初次消息倒序查询后按 ID 正序显示；历史翻页与向后补拉分别维护游标，实时事件/HTTP 确认/历史重叠按服务端消息 ID 去重。
- 未读角标仅统计当前页面运行期间收到且未查看的实时消息，不表示后端持久化未读数。勾号表示已发送，不表示对方已读。后端尚无在线名单和已读接口，界面不伪造这些状态。
- 新会话名称与消息预览仅使用真实成员/消息数据；未加载时展示加载或提示状态。
- 登录 token 保存在 sessionStorage，仅当前标签页会话使用。刷新时调用 `/auth/me` 校验；401 清除本地会话。退出登录只清除本地凭据，当前 JWT 后端没有单独撤销接口。
- 密码、聊天正文和待发送消息不写入浏览器持久存储；退出或刷新会清除本地草稿和失败队列。已保存到后端的消息可从历史恢复。
- 搜索会取消旧请求；卸载会清理请求、监听、定时器和 WebSocket。消息按会话隔离，切换会话时旧请求不会覆盖新会话记录。
- 原生 dialog 提供焦点管理与 Escape 关闭；表单有标签和错误反馈，消息使用 Vue 文本转义。

## 文件职责

```text
src/
  api/                 统一 HTTP 客户端、账户/聊天 API、类型和响应守卫
  composables/
    useSession.ts      登录、注册、恢复与清除会话
    useChat.ts         会话列表、成员和业务操作
    useMessages.ts     历史、补拉、消息去重与失败重试
    useRealtime.ts     一次性凭证、连接状态、退避重连和清理
  views/               登录页与聊天工作区
  components/          头像、图标、消息面板、用户选择与成员弹窗
  styles/              页面局部样式，经 scoped 样式入口加载
  utils/messages.ts    ID 排序、消息合并、日期和头像纯函数
  style.css            全局主题 token 与基础控件样式
```

项目是单页聊天应用，当前不需要额外引入路由、Pinia 或 UI 库。

## 验证与构建

本次使用 Node 26.13.1、npm 11.20.0 验证。测试命令使用 Node 原生 TypeScript 类型擦除能力。

```sh
npm run type-check
npm test
npm run build
npm run preview
```

现有项目没有 ESLint/Stylelint 命令，本次未额外引入另一套检查工具链。单元测试验证大整数 ID、接口契约守卫及历史/实时/确认消息去重。浏览器联调使用 Chrome、三个隔离账号及真实 Gin HTTP/WebSocket 接口，验证登录、单聊、群聊、邀请、退群、断线补拉、重试幂等键、刷新恢复、失效会话和 390px 手机布局；测试后端使用临时内存 SQLite，测试数据未写入用户 MySQL。生产 MySQL 需按前述步骤启动后再联调。

## 生产部署

`npm run build` 生成 dist。生产静态服务器需把 `/api/` 代理到 Gin 后端，并支持 WebSocket Upgrade。同一站点提供前端与 API，保留 Host、Origin 一致，使用 HTTPS/WSS；后端 MySQL/Redis 地址和密钥只配置在服务端。Vite 开发代理配置不会自动成为生产代理。

WebSocket Origin 处理参考 [Vite 官方代理说明](https://vite.dev/config/server-options.html#server-proxy)。
