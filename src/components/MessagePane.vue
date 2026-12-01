<script setup lang="ts">
import { computed, nextTick, onScopeDispose, ref, watch } from "vue";
import type { Message } from "../api/types";
import type { Thread } from "../composables/useMessages";
import { errorMessage } from "../api/client";
import { dateLabel, timeLabel } from "../utils/messages";
import AppIcon from "./AppIcon.vue";
import UserAvatar from "./UserAvatar.vue";
const props = defineProps<{
  thread: Thread;
  conversationId: string;
  userId: string;
  group: boolean;
  senderName: (roomId: string, id: string) => string;
  send: (id: string, content: string) => Promise<boolean>;
  older: (id: string) => Promise<void>;
  retry: (id: string, clientId: string) => Promise<void>;
  reload: (id: string) => Promise<void>;
}>();
const draft = ref("");
const busy = ref(false);
const error = ref("");
const viewport = ref<HTMLDivElement | null>(null);
const nearBottom = ref(true);
const showEmoji = ref(false);
let preserving = false;
let disposed = false;
const length = computed(() => Array.from(draft.value.trim()).length);
const rows = computed(() => {
  let previous = "";
  return props.thread.messages.map((message: Message) => {
    const date = new Date(message.createTime).toDateString();
    const separator = date !== previous;
    previous = date;
    return { message, separator, date: dateLabel(message.createTime) };
  });
});
function name(id: string) {
  return props.senderName(props.conversationId, id);
}
function bottom() {
  const element = viewport.value;
  if (element) {
    element.scrollTop = element.scrollHeight;
    nearBottom.value = true;
  }
}
function onScroll() {
  const element = viewport.value;
  if (element)
    nearBottom.value =
      element.scrollHeight - element.scrollTop - element.clientHeight < 90;
}
watch(
  () => [
    props.thread.messages.at(-1)?.id,
    props.thread.pending.length,
    props.thread.initialized,
  ],
  async () => {
    if (!preserving && nearBottom.value) {
      await nextTick();
      if (!disposed) bottom();
    }
  },
  { flush: "post" },
);
async function older() {
  const element = viewport.value;
  if (!element || props.thread.loadingOlder) return;
  preserving = true;
  const height = element.scrollHeight;
  const top = element.scrollTop;
  try {
    await props.older(props.conversationId);
    await nextTick();
    if (!disposed) element.scrollTop = top + element.scrollHeight - height;
  } finally {
    preserving = false;
  }
}
async function submit() {
  if (busy.value || length.value === 0 || length.value > 2000) return;
  const content = draft.value.trim();
  draft.value = "";
  error.value = "";
  showEmoji.value = false;
  busy.value = true;
  nearBottom.value = true;
  try {
    await props.send(props.conversationId, content);
  } catch (cause) {
    if (!disposed) {
      error.value = errorMessage(cause);
      if (!draft.value) draft.value = content;
    }
  } finally {
    if (!disposed) busy.value = false;
  }
}
function keydown(event: KeyboardEvent) {
  if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
    event.preventDefault();
    void submit();
  }
}
onScopeDispose(() => {
  disposed = true;
});
</script>
<template>
  <div class="message-area">
    <div
      ref="viewport"
      class="message-scroll"
      role="log"
      aria-label="聊天消息"
      aria-live="polite"
      aria-relevant="additions"
      :aria-busy="thread.loading"
      @scroll="onScroll"
    >
      <div class="history-control">
        <button
          v-if="thread.hasOlder"
          class="text-button"
          :disabled="thread.loadingOlder"
          @click="older"
        >
          {{ thread.loadingOlder ? "正在加载…" : "查看更早的消息" }}</button
        ><span v-else-if="thread.initialized && thread.messages.length"
          >故事，从这里开始</span
        >
      </div>
      <p v-if="thread.loading" class="empty-small">
        <span class="spinner"></span>正在加载聊天记录…
      </p>
      <div v-if="thread.error" class="thread-error error-box" role="alert">
        {{ thread.error
        }}<button class="text-button" @click="reload(conversationId)">
          重新加载
        </button>
      </div>
      <div
        v-if="
          !thread.loading &&
          thread.initialized &&
          !thread.messages.length &&
          !thread.pending.length
        "
        class="first-message"
      >
        <span class="first-message-icon"><AppIcon name="chat" /></span>
        <h3>第一句话，你来开场</h3>
        <p>一句简单的「你好」，就很美好。</p>
      </div>
      <template v-for="row in rows" :key="row.message.id">
        <div v-if="row.separator" class="date-divider">
          <span>{{ row.date }}</span>
        </div>
        <div
          class="message-row"
          :class="{ outgoing: row.message.senderId === userId }"
        >
          <UserAvatar
            :name="name(row.message.senderId)"
            :id="row.message.senderId"
            size="small"
          />
          <div class="message-body">
            <span
              v-if="group && row.message.senderId !== userId"
              class="sender-name"
              >{{ name(row.message.senderId) }}</span
            >
            <div class="message-bubble">{{ row.message.content }}</div>
            <div class="message-meta">
              <time :datetime="row.message.createTime">{{
                timeLabel(row.message.createTime)
              }}</time
              ><AppIcon
                v-if="row.message.senderId === userId"
                name="check"
              /><span v-if="row.message.senderId === userId" class="sr-only"
                >已发送</span
              >
            </div>
          </div>
        </div>
      </template>
      <div
        v-for="pending in thread.pending"
        :key="pending.clientId"
        class="message-row outgoing pending-message"
      >
        <UserAvatar :name="name(userId)" :id="userId" size="small" />
        <div class="message-body">
          <div class="message-bubble">{{ pending.content }}</div>
          <div class="message-meta">
            <span v-if="pending.state === 'sending'">发送中…</span
            ><button
              v-else
              class="text-button danger"
              @click="retry(conversationId, pending.clientId)"
            >
              发送失败 · 点击重试
            </button>
          </div>
          <p v-if="pending.error" class="pending-error" role="alert">
            {{ pending.error }}
          </p>
        </div>
      </div>
    </div>
    <button
      v-if="!nearBottom && thread.messages.length"
      class="new-message-button button secondary"
      @click="bottom"
    >
      <AppIcon name="down" />回到最新消息
    </button>
    <form class="composer" @submit.prevent="submit">
      <div v-if="showEmoji" class="emoji-picker" aria-label="选择表情">
        <button
          v-for="emoji in ['😊', '👋', '🎉', '❤️', '👍', '☕', '✨', '🤔']"
          :key="emoji"
          type="button"
          :aria-label="`插入表情 ${emoji}`"
          @click="
            draft += emoji;
            showEmoji = false;
          "
        >
          {{ emoji }}
        </button>
      </div>
      <label class="sr-only" for="message-draft">输入消息</label
      ><textarea
        id="message-draft"
        v-model="draft"
        name="message"
        placeholder="说点什么，让对话继续…"
        rows="2"
        maxlength="8000"
        aria-describedby="composer-help"
        @keydown="keydown"
      ></textarea>
      <p v-if="error" class="error-box" role="alert">{{ error }}</p>
      <div class="composer-toolbar">
        <button
          class="icon-button"
          type="button"
          aria-label="选择表情"
          :aria-expanded="showEmoji"
          @click="showEmoji = !showEmoji"
        >
          <AppIcon name="smile" /></button
        ><span id="composer-help" class="composer-help"
          >Enter 发送<span> · Shift + Enter 换行</span></span
        ><span class="character-count" :class="{ danger: length > 2000 }"
          >{{ length }}/2000</span
        ><button
          class="button primary send-button"
          type="submit"
          :disabled="busy || length === 0 || length > 2000"
        >
          {{ busy ? "发送中" : "发送" }}<AppIcon name="send" />
        </button>
      </div>
    </form>
  </div>
</template>
<style scoped>
.message-area {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
  position: relative;
}
.message-scroll {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 0 36px 24px;
  scroll-behavior: auto;
  overscroll-behavior: contain;
}
.history-control {
  text-align: center;
  min-height: 42px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 10px;
  color: #a3aba3;
}
.history-control button {
  font-size: 11px;
}
.date-divider {
  display: flex;
  justify-content: center;
  margin: 20px 0 25px;
}
.date-divider span {
  padding: 5px 11px;
  color: #75836f;
  background: #f0f2ec;
  border-radius: 7px;
  font-size: 10px;
}
.message-row {
  display: flex;
  align-items: flex-start;
  gap: 11px;
  margin-bottom: 18px;
}
.message-row.outgoing {
  flex-direction: row-reverse;
}
.message-body {
  max-width: min(75%, 580px);
  min-width: 0;
}
.message-bubble {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  background: #fff;
  border: 1px solid #e9ede6;
  padding: 12px 16px;
  border-radius: 0 15px 15px;
  font-size: 14px;
  line-height: 1.8;
  color: #34473c;
  box-shadow: 0 2px 4px #183f2203;
}
.outgoing .message-bubble {
  background: #dcefc6;
  border-color: #dcefc6;
  border-radius: 15px 0 15px 15px;
}
.sender-name {
  display: block;
  font-size: 10px;
  color: #6d7d69;
  margin-bottom: 6px;
}
.message-meta {
  display: flex;
  align-items: center;
  gap: 5px;
  color: #788571;
  font-size: 10px;
  margin-top: 6px;
  padding: 0 2px;
}
.message-meta svg {
  width: 13px;
  height: 13px;
  color: #80a46d;
}
.outgoing .message-meta {
  justify-content: flex-end;
}
.pending-message .message-bubble {
  opacity: 0.65;
}
.pending-error {
  text-align: right;
  color: var(--danger);
  font-size: 10px;
  max-width: 300px;
  margin-top: 5px;
}
.first-message {
  text-align: center;
  padding: 50px 10px;
  color: var(--muted);
}
.first-message-icon {
  width: 55px;
  height: 55px;
  display: grid;
  place-items: center;
  background: #e8eee2;
  border-radius: 20px;
  color: #88a077;
  margin: 0 auto 16px;
}
.first-message h3 {
  font-weight: 500;
  color: #788772;
  font-size: 15px;
  margin: 0 0 10px;
}
.first-message p {
  font-size: 12px;
}
.composer {
  margin: 0 24px 20px;
  border: 1px solid #e1e7db;
  background: #fff;
  border-radius: 16px;
  padding: 15px 16px 10px;
  position: relative;
  box-shadow: 0 4px 20px #213b1b03;
}
.composer:focus-within {
  border-color: #9db38b;
}
.composer textarea {
  width: 100%;
  resize: none;
  border: 0;
  box-shadow: none;
  outline: none;
  background: transparent;
  padding: 0 3px;
  line-height: 1.7;
  font-size: 13px;
  min-height: 45px;
  max-height: 160px;
}
.composer textarea:focus {
  outline: none;
  box-shadow: none;
}
.composer-toolbar {
  display: flex;
  gap: 9px;
  align-items: center;
}
.composer-help {
  color: #788571;
  font-size: 9px;
  flex: 1;
}
.character-count {
  color: #788571;
  font-size: 9px;
}
.send-button {
  padding: 8px 15px;
  font-size: 12px;
  border-radius: 9px;
}
.send-button svg {
  width: 14px;
  height: 14px;
}
.emoji-picker {
  position: absolute;
  bottom: 100%;
  left: 0;
  display: flex;
  flex-wrap: wrap;
  padding: 10px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: #fff;
  box-shadow: var(--shadow);
  margin-bottom: 8px;
}
.emoji-picker button {
  border: none;
  background: none;
  font-size: 20px;
  padding: 7px;
  border-radius: 7px;
}
.emoji-picker button:hover {
  background: var(--canvas);
}
.new-message-button {
  position: absolute;
  bottom: 150px;
  left: 50%;
  transform: translateX(-50%);
  font-size: 11px;
  box-shadow: var(--shadow);
  white-space: nowrap;
}
.new-message-button svg {
  width: 14px;
}
.thread-error {
  display: flex;
  gap: 10px;
  align-items: center;
  justify-content: space-between;
}
.thread-error button {
  white-space: nowrap;
}
@media (max-width: 760px) {
  .message-scroll {
    padding: 0 15px 15px;
  }
  .message-body {
    max-width: 78%;
  }
  .composer {
    margin: 0 12px 12px;
    padding: 12px;
  }
  .composer-help span {
    display: none;
  }
  .composer-toolbar {
    gap: 6px;
  }
  .message-bubble {
    padding: 10px 13px;
  }
  .character-count {
    font-size: 8px;
  }
}
</style>
