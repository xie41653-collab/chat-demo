<script setup lang="ts">
import { computed, onScopeDispose, ref, watch } from "vue";
import { chatApi } from "../api/chat";
import { errorMessage, isCancelled } from "../api/client";
import type { User } from "../api/types";
import AppIcon from "./AppIcon.vue";
import ModalShell from "./ModalShell.vue";
import UserAvatar from "./UserAvatar.vue";
const props = defineProps<{
  mode: "direct" | "group" | "invite";
  token: string;
  userId: string;
  existingIds?: string[];
  action: (
    mode: "direct" | "group" | "invite",
    ids: string[],
    name: string,
  ) => Promise<void>;
  onError: (cause: unknown) => void;
}>();
const emit = defineEmits<{ close: [] }>();
const mode = ref(props.mode);
const keyword = ref("");
const name = ref("");
const users = ref<User[]>([]);
const selected = ref<string[]>([]);
const loading = ref(false);
const busy = ref(false);
const error = ref("");
const hasMore = ref(false);
let page = 0;
let version = 0;
let disposed = false;
let controller: AbortController | undefined;
let timer: ReturnType<typeof setTimeout> | undefined;
const title = computed(() =>
  mode.value === "invite"
    ? "邀请新伙伴"
    : mode.value === "group"
      ? "创建一个群聊"
      : "开启一段对话",
);
const visibleUsers = computed(() =>
  users.value.filter(
    (user) => user.id !== props.userId && !props.existingIds?.includes(user.id),
  ),
);
async function load(reset: boolean) {
  const requestVersion = ++version;
  controller?.abort();
  controller = new AbortController();
  loading.value = true;
  error.value = "";
  try {
    const data = await chatApi.users(
      props.token,
      reset ? 1 : page + 1,
      keyword.value.trim(),
      controller.signal,
    );
    if (disposed || requestVersion !== version) return;
    page = data.pageNum;
    hasMore.value = page * data.pageSize < data.total;
    users.value = reset ? data.list : [...users.value, ...data.list];
  } catch (cause) {
    if (!disposed && requestVersion === version && !isCancelled(cause)) {
      error.value = errorMessage(cause);
      props.onError(cause);
    }
  } finally {
    if (!disposed && requestVersion === version) loading.value = false;
  }
}
watch(
  keyword,
  () => {
    clearTimeout(timer);
    ++version;
    controller?.abort();
    loading.value = true;
    timer = setTimeout(() => {
      void load(true);
    }, 250);
  },
  { immediate: true },
);
watch(mode, () => {
  selected.value = [];
  error.value = "";
});
function toggle(id: string) {
  if (busy.value) return;
  if (mode.value === "direct") {
    selected.value = [id];
    return;
  }
  selected.value = selected.value.includes(id)
    ? selected.value.filter((value) => value !== id)
    : [...selected.value, id];
}
async function submit() {
  if (busy.value || !selected.value.length) return;
  if (selected.value.length > 99) {
    error.value = "一次最多选择 99 位成员";
    return;
  }
  if (mode.value === "group" && !name.value.trim()) {
    error.value = "给新群聊起个名字吧";
    return;
  }
  busy.value = true;
  error.value = "";
  try {
    await props.action(mode.value, [...selected.value], name.value.trim());
    if (!disposed) emit("close");
  } catch (cause) {
    if (!disposed && !isCancelled(cause)) {
      error.value = errorMessage(cause);
      props.onError(cause);
    }
  } finally {
    if (!disposed) busy.value = false;
  }
}
onScopeDispose(() => {
  disposed = true;
  ++version;
  controller?.abort();
  clearTimeout(timer);
});
</script>
<template>
  <ModalShell :title="title" :busy="busy" @close="emit('close')">
    <p class="dialog-description">
      {{
        mode === "invite"
          ? "邀请朋友加入，一起聊点新鲜的。"
          : "好对话，从找到对的人开始。"
      }}
    </p>
    <div v-if="props.mode !== 'invite'" class="segmented">
      <button
        type="button"
        :class="{ active: mode === 'direct' }"
        :disabled="busy"
        @click="mode = 'direct'"
      >
        单聊</button
      ><button
        type="button"
        :class="{ active: mode === 'group' }"
        :disabled="busy"
        @click="mode = 'group'"
      >
        群聊
      </button>
    </div>
    <form @submit.prevent="submit">
      <label v-if="mode === 'group'" class="field-label"
        >群聊名称<input
          v-model="name"
          placeholder="例如：周末去哪儿"
          maxlength="100"
          required
          :disabled="busy"
      /></label>
      <label class="search-field"
        ><AppIcon name="search" /><input
          v-model="keyword"
          aria-label="搜索用户"
          placeholder="搜索用户名或昵称"
          maxlength="50"
          :disabled="busy"
      /></label>
      <div class="people-list" :aria-busy="loading">
        <p v-if="loading && !users.length" class="empty-small">正在寻找伙伴…</p>
        <p v-else-if="!visibleUsers.length && !loading" class="empty-small">
          {{
            keyword
              ? "没有找到匹配的用户"
              : "暂无可选择的用户，可请朋友先注册账号。"
          }}
        </p>
        <button
          v-for="person in visibleUsers"
          :key="person.id"
          class="person-option"
          :class="{ chosen: selected.includes(person.id) }"
          :aria-pressed="selected.includes(person.id)"
          type="button"
          :disabled="busy"
          @click="toggle(person.id)"
        >
          <UserAvatar :name="person.nickname" :id="person.id" /><span
            class="person-copy"
            ><strong>{{ person.nickname }}</strong
            ><small>@{{ person.username }}</small></span
          ><span class="selection-indicator"
            ><AppIcon v-if="selected.includes(person.id)" name="check"
          /></span>
        </button>
        <button
          v-if="hasMore"
          class="text-button more-people"
          type="button"
          :disabled="loading || busy"
          @click="load(false)"
        >
          {{ loading ? "加载中…" : "加载更多用户" }}
        </button>
      </div>
      <p v-if="error" class="error-box" role="alert">
        {{ error }}
        <button
          v-if="!users.length"
          type="button"
          class="text-button"
          @click="load(true)"
        >
          重试
        </button>
      </p>
      <div class="dialog-footer">
        <span>{{
          selected.length
            ? `已选择 ${selected.length} 位伙伴`
            : "请选择聊天伙伴"
        }}</span
        ><button
          type="submit"
          class="button primary"
          :disabled="busy || !selected.length || loading"
        >
          {{
            busy
              ? "正在准备…"
              : mode === "group"
                ? "创建群聊"
                : mode === "invite"
                  ? "邀请加入"
                  : "开始聊天"
          }}<AppIcon name="arrow" />
        </button>
      </div>
    </form>
  </ModalShell>
</template>
<style scoped>
.dialog-description {
  font-size: 13px;
  color: var(--muted);
  margin-bottom: 20px;
}
.segmented {
  display: flex;
  border-bottom: 1px solid var(--line);
  gap: 24px;
  margin-bottom: 20px;
}
.segmented button {
  border: none;
  background: none;
  padding: 0 4px 12px;
  color: var(--muted);
  border-bottom: 2px solid transparent;
}
.segmented button.active {
  color: var(--green);
  border-color: var(--green);
  font-weight: 600;
}
.field-label {
  font-size: 12px;
  display: grid;
  gap: 8px;
  margin-bottom: 16px;
}
.search-field {
  margin-bottom: 16px;
}
.people-list {
  min-height: 100px;
  max-height: 300px;
  overflow: auto;
}
.person-option {
  display: flex;
  gap: 13px;
  align-items: center;
  text-align: left;
  width: 100%;
  border: 1px solid transparent;
  border-radius: 12px;
  background: transparent;
  padding: 10px;
  margin-bottom: 5px;
}
.person-option:hover,
.person-option.chosen {
  background: #eff5ed;
}
.person-copy {
  flex: 1;
  min-width: 0;
}
.person-copy strong {
  font-size: 13px;
  font-weight: 550;
  display: block;
  overflow-wrap: anywhere;
}
.person-copy small {
  font-size: 11px;
  color: var(--muted);
}
.selection-indicator {
  width: 20px;
  height: 20px;
  border-radius: 50%;
  border: 1px solid #d8dfd5;
  display: grid;
  place-items: center;
  flex-shrink: 0;
}
.chosen .selection-indicator {
  background: var(--green);
  border-color: var(--green);
  color: white;
}
.selection-indicator svg {
  width: 13px;
  height: 13px;
}
.dialog-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding-top: 20px;
  margin-top: 10px;
  border-top: 1px solid var(--line);
}
.dialog-footer > span {
  font-size: 11px;
  color: var(--muted);
}
.more-people {
  width: 100%;
  margin-top: 10px;
}
</style>
