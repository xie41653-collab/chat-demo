<script setup lang="ts">
import { computed, onScopeDispose, ref } from "vue";
import type { User } from "../api/types";
import { ApiError, errorMessage } from "../api/client";
import { useChat } from "../composables/useChat";
import { compareIds, timeLabel } from "../utils/messages";
import AppIcon from "../components/AppIcon.vue";
import UserAvatar from "../components/UserAvatar.vue";
import PeopleDialog from "../components/PeopleDialog.vue";
import MembersDialog from "../components/MembersDialog.vue";
import MessagePane from "../components/MessagePane.vue";
const props = defineProps<{ user: User; token: string }>();
const emit = defineEmits<{ logout: []; expired: [] }>();
const chat = useChat(props.user, props.token, () => emit("expired"));
const {
  conversations,
  members,
  latest,
  unread,
  loading,
  hasMore,
  listError,
  notice,
  selected,
} = chat;
const { selectedId, current: thread } = chat.messages;
const { state: connection, hint: connectionHint } = chat.realtime;
const keyword = ref("");
const filter = ref<"all" | "direct" | "group">("all");
const peopleMode = ref<"direct" | "group" | "invite" | null>(null);
const showMembers = ref(false);
const membersBusy = ref(false);
let disposed = false;
onScopeDispose(() => {
  disposed = true;
});
const filtered = computed(() =>
  conversations.value
    .filter(
      (room) =>
        (filter.value === "all" || room.kind === filter.value) &&
        chat.title(room).toLowerCase().includes(keyword.value.toLowerCase()),
    )
    .sort((a, b) => {
      const aTime = latest.get(a.id)?.createTime;
      const bTime = latest.get(b.id)?.createTime;
      if (aTime && bTime) return Date.parse(bTime) - Date.parse(aTime);
      if (aTime || bTime) return aTime ? -1 : 1;
      return compareIds(b.id, a.id);
    }),
);
const totalUnread = computed(() =>
  [...unread.values()].reduce((sum, count) => sum + count, 0),
);
const selectedMembers = computed(() =>
  selected.value ? (members.get(selected.value.id) ?? []) : [],
);
const memberSummary = computed(() => {
  const room = selected.value;
  if (!room || room.kind === "direct") return "你们的专属对话";
  return members.has(room.id)
    ? `群聊 · ${selectedMembers.value.length} 位成员`
    : "群聊 · 正在加载成员";
});
const connectionLabel = computed(
  () =>
    ({
      connected: "实时已连接",
      connecting: "正在连接",
      reconnecting: "正在重连",
      offline: "网络已断开",
    })[connection.value],
);
function handleError(cause: unknown) {
  if (cause instanceof ApiError && cause.status === 401) emit("expired");
}
async function peopleAction(
  mode: "direct" | "group" | "invite",
  ids: string[],
  name: string,
) {
  if (mode === "group") await chat.createGroup(name, ids);
  else if (mode === "direct") {
    const id = ids[0];
    if (!id) throw new Error("请选择聊天伙伴");
    await chat.createDirect(id);
  } else {
    const room = selected.value;
    if (!room) throw new Error("请先选择群聊");
    await chat.invite(room.id, ids);
  }
}
async function openMembers() {
  const room = selected.value;
  if (!room || membersBusy.value) return;
  membersBusy.value = true;
  try {
    await chat.getMembers(room.id, true);
    if (!disposed && selected.value?.id === room.id) showMembers.value = true;
  } catch (cause) {
    if (!disposed) {
      notice.value = errorMessage(cause);
      handleError(cause);
    }
  } finally {
    if (!disposed) membersBusy.value = false;
  }
}
async function reloadThread(id: string) {
  if (chat.messages.get(id).initialized) await chat.messages.sync(id);
  else await chat.messages.load(id);
}
</script>
<template>
  <div class="workspace" :class="{ 'has-selection': selected }">
    <nav class="rail" aria-label="主导航">
      <div class="rail-brand" title="同频"><AppIcon name="chat" /></div>
      <button
        class="rail-button active"
        title="会话"
        aria-label="查看会话"
        @click="selectedId = null"
      >
        <AppIcon name="chat" /><span
          v-if="totalUnread"
          class="rail-unread"
        ></span></button
      ><button
        class="rail-button"
        title="通讯录"
        aria-label="打开通讯录"
        @click="peopleMode = 'direct'"
      >
        <AppIcon name="users" />
      </button>
      <div class="rail-bottom">
        <UserAvatar :name="user.nickname" :id="user.id" size="small" /><button
          class="rail-button"
          title="退出登录"
          aria-label="退出登录"
          @click="emit('logout')"
        >
          <AppIcon name="logout" />
        </button>
      </div>
    </nav>
    <aside class="sidebar" aria-label="会话列表">
      <header class="sidebar-heading">
        <div>
          <span class="mini-label">YOUR CONVERSATIONS</span>
          <h1>
            消息<span v-if="totalUnread" class="count-label">{{
              totalUnread > 99 ? "99+" : totalUnread
            }}</span>
          </h1>
        </div>
        <button
          class="new-chat-button icon-button"
          title="发起聊天"
          aria-label="发起聊天"
          @click="peopleMode = 'direct'"
        >
          <AppIcon name="plus" />
        </button>
      </header>
      <label class="search-field sidebar-search"
        ><AppIcon name="search" /><input
          v-model="keyword"
          placeholder="搜索会话"
          aria-label="搜索会话"
      /></label>
      <div class="conversation-filters" aria-label="会话筛选">
        <button
          :class="{ active: filter === 'all' }"
          :aria-pressed="filter === 'all'"
          @click="filter = 'all'"
        >
          全部</button
        ><button
          :class="{ active: filter === 'direct' }"
          :aria-pressed="filter === 'direct'"
          @click="filter = 'direct'"
        >
          单聊</button
        ><button
          :class="{ active: filter === 'group' }"
          :aria-pressed="filter === 'group'"
          @click="filter = 'group'"
        >
          群聊</button
        ><button
          class="icon-button refresh-button"
          aria-label="刷新会话"
          title="刷新会话"
          :disabled="loading"
          @click="chat.refresh()"
        >
          <AppIcon name="refresh" />
        </button>
      </div>
      <p v-if="listError" class="list-error" role="alert">
        {{ listError
        }}<button class="text-button" @click="chat.refresh()">重试</button>
      </p>
      <div class="conversation-list" :aria-busy="loading">
        <p v-if="loading && !conversations.length" class="empty-small">
          正在加载会话…
        </p>
        <div v-else-if="!filtered.length && !loading" class="sidebar-empty">
          <AppIcon name="chat" />
          <p>
            {{
              keyword || filter !== "all" ? "没有匹配的会话" : "这里，还很安静"
            }}
          </p>
          <small>{{
            keyword || filter !== "all"
              ? "试试其他关键词或筛选条件"
              : "找一位朋友，聊点什么吧"
          }}</small
          ><button
            v-if="!keyword && filter === 'all'"
            class="text-button"
            @click="peopleMode = 'direct'"
          >
            发起第一段对话 →
          </button>
        </div>
        <button
          v-for="room in filtered"
          :key="room.id"
          class="conversation-item"
          :class="{ selected: selected?.id === room.id }"
          :aria-current="selected?.id === room.id ? 'true' : undefined"
          @click="chat.select(room)"
        >
          <UserAvatar
            :name="chat.title(room)"
            :id="room.id"
            :group="room.kind === 'group'"
          /><span class="conversation-copy"
            ><span class="conversation-title"
              ><strong>{{ chat.title(room) }}</strong
              ><time v-if="latest.get(room.id)">{{
                timeLabel(latest.get(room.id)?.createTime ?? "")
              }}</time
              ><span v-else-if="room.kind === 'group'" class="group-label"
                >群聊</span
              ></span
            ><span class="conversation-preview"
              ><span>{{
                latest.get(room.id)?.content ?? "点击查看聊天记录"
              }}</span
              ><span
                v-if="unread.get(room.id)"
                class="unread-badge"
                :aria-label="`${unread.get(room.id)} 条本次登录未读消息`"
                >{{
                  (unread.get(room.id) ?? 0) > 99 ? "99+" : unread.get(room.id)
                }}</span
              ></span
            ></span
          >
        </button>
        <button
          v-if="hasMore"
          class="text-button load-conversations"
          :disabled="loading"
          @click="chat.refresh(false)"
        >
          {{ loading ? "加载中…" : "加载更多会话" }}
        </button>
      </div>
      <footer class="sidebar-footer">
        <span class="my-name"
          >{{ user.nickname }}<small>@{{ user.username }}</small></span
        ><span
          class="connection-status"
          :class="connection"
          :title="connectionHint"
          ><span></span>{{ connectionLabel }}</span
        >
      </footer>
    </aside>
    <main class="chat-main">
      <div v-if="notice" class="notice" role="status">
        <span>{{ notice }}</span
        ><button class="icon-button" aria-label="关闭提示" @click="notice = ''">
          <AppIcon name="close" />
        </button>
      </div>
      <template v-if="selected && thread">
        <header class="chat-heading">
          <button
            class="icon-button mobile-back"
            aria-label="返回会话列表"
            @click="selectedId = null"
          >
            <AppIcon name="back" /></button
          ><UserAvatar
            :name="chat.title(selected)"
            :id="selected.id"
            :group="selected.kind === 'group'"
          />
          <div class="chat-heading-copy">
            <h2>{{ chat.title(selected) }}</h2>
            <p>{{ memberSummary }}</p>
          </div>
          <button
            class="icon-button"
            :disabled="membersBusy"
            :aria-label="
              selected.kind === 'group' ? '查看群成员' : '查看聊天伙伴'
            "
            :title="selected.kind === 'group' ? '群成员' : '聊天伙伴'"
            @click="openMembers"
          >
            <AppIcon name="users" />
          </button>
        </header>
        <div
          v-if="connection !== 'connected'"
          class="connection-banner"
          role="status"
        >
          <span>{{ connectionHint }}</span
          ><button class="text-button" @click="chat.realtime.reconnect()">
            重新连接
          </button>
        </div>
        <MessagePane
          :key="selected.id"
          :conversation-id="selected.id"
          :thread="thread"
          :user-id="user.id"
          :group="selected.kind === 'group'"
          :sender-name="chat.senderName"
          :send="chat.send"
          :older="chat.messages.older"
          :retry="chat.messages.retry"
          :reload="reloadThread"
        />
      </template>
      <div v-else class="welcome">
        <div class="welcome-decoration" aria-hidden="true">
          <div class="welcome-circle circle-one"></div>
          <div class="welcome-circle circle-two"></div>
          <span class="welcome-chat"><AppIcon name="chat" /></span
          ><span class="welcome-spark">✦</span
          ><span class="welcome-bubble">你好呀。</span>
        </div>
        <span class="welcome-eyebrow">A LITTLE CLOSER, EVERY DAY</span>
        <h2>从一句「你好」开始</h2>
        <p>找一个聊得来的朋友，<br />或者，把大家聚在一个群里。</p>
        <button class="button primary" @click="peopleMode = 'direct'">
          开启一段对话<AppIcon name="arrow" />
        </button>
        <div class="welcome-features">
          <span><AppIcon name="chat" />自在单聊</span><i></i
          ><span><AppIcon name="users" />一起群聊</span>
        </div>
      </div>
      <footer v-if="!selected" class="welcome-footer">
        <span>同频，让对话自然发生。</span
        ><span
          class="connection-status"
          :class="connection"
          :title="connectionHint"
          ><span></span>{{ connectionLabel
          }}<button
            v-if="connection !== 'connected'"
            class="text-button"
            @click="chat.realtime.reconnect()"
          >
            重试
          </button></span
        >
      </footer>
    </main>
    <PeopleDialog
      v-if="peopleMode"
      :mode="peopleMode"
      :token="token"
      :user-id="user.id"
      :existing-ids="
        peopleMode === 'invite'
          ? selectedMembers.map((person) => person.id)
          : undefined
      "
      :action="peopleAction"
      :on-error="handleError"
      @close="peopleMode = null"
    />
    <MembersDialog
      v-if="showMembers && selected"
      :room="selected"
      :people="selectedMembers"
      :user-id="user.id"
      :leave="chat.leave"
      @close="showMembers = false"
      @invite="
        showMembers = false;
        peopleMode = 'invite';
      "
    />
  </div>
</template>
<style scoped src="../styles/workspace.css"></style>
