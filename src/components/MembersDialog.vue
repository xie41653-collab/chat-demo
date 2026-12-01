<script setup lang="ts">
import { onScopeDispose, ref } from "vue";
import type { Conversation, User } from "../api/types";
import { errorMessage } from "../api/client";
import ModalShell from "./ModalShell.vue";
import UserAvatar from "./UserAvatar.vue";
import AppIcon from "./AppIcon.vue";
const props = defineProps<{
  room: Conversation;
  people: User[];
  userId: string;
  leave: (id: string) => Promise<void>;
}>();
const emit = defineEmits<{ close: []; invite: [] }>();
const confirming = ref(false);
const busy = ref(false);
const error = ref("");
let disposed = false;
async function leaveGroup() {
  if (busy.value) return;
  busy.value = true;
  try {
    await props.leave(props.room.id);
    if (!disposed) emit("close");
  } catch (cause) {
    if (!disposed) error.value = errorMessage(cause);
  } finally {
    if (!disposed) busy.value = false;
  }
}
onScopeDispose(() => {
  disposed = true;
});
</script>
<template>
  <ModalShell
    :title="room.kind === 'group' ? '群聊成员' : '聊天伙伴'"
    :busy="busy"
    @close="emit('close')"
    ><p class="subtitle">
      {{ room.kind === "group" ? room.name : "你们的专属对话" }} ·
      {{ people.length }} 位成员
    </p>
    <div class="member-list">
      <div v-for="person in people" :key="person.id" class="member">
        <UserAvatar :name="person.nickname" :id="person.id" /><span
          ><strong
            >{{ person.nickname
            }}<small v-if="person.id === userId">（我）</small></strong
          ><small>@{{ person.username }}</small></span
        ><span
          v-if="room.kind === 'group' && person.id === room.ownerId"
          class="owner-badge"
          >群主</span
        >
      </div>
    </div>
    <button
      v-if="room.kind === 'group' && room.ownerId === userId"
      class="button secondary full"
      @click="emit('invite')"
    >
      <AppIcon name="plus" />邀请新成员</button
    ><template v-if="room.kind === 'group' && room.ownerId !== userId"
      ><p v-if="confirming" class="error-box">
        退出后将无法查看本群消息。确定退出吗？
      </p>
      <button
        v-if="!confirming"
        class="text-button danger full"
        @click="confirming = true"
      >
        退出群聊
      </button>
      <div v-else class="leave-actions">
        <button
          class="button secondary"
          :disabled="busy"
          @click="confirming = false"
        >
          再想想</button
        ><button
          class="button danger-button"
          :disabled="busy"
          @click="leaveGroup"
        >
          {{ busy ? "正在退出…" : "确认退出" }}
        </button>
      </div></template
    >
    <p v-if="error" class="error-box" role="alert">{{ error }}</p></ModalShell
  >
</template>
<style scoped>
.subtitle {
  color: var(--muted);
  font-size: 12px;
  margin-bottom: 20px;
  overflow-wrap: anywhere;
}
.member-list {
  max-height: 340px;
  overflow-y: auto;
  margin-bottom: 20px;
}
.member {
  display: flex;
  align-items: center;
  gap: 13px;
  padding: 10px 0;
}
.member > span:not(.avatar):not(.owner-badge) {
  flex: 1;
  min-width: 0;
}
.member strong {
  font-size: 13px;
  font-weight: 550;
  display: block;
  overflow-wrap: anywhere;
}
.member small {
  color: var(--muted);
  font-size: 11px;
  font-weight: normal;
}
.owner-badge {
  padding: 4px 7px;
  color: var(--green);
  background: #e9f1e6;
  font-size: 10px;
  border-radius: 5px;
}
.full {
  width: 100%;
}
.leave-actions {
  display: flex;
  gap: 10px;
  justify-content: flex-end;
  margin-top: 15px;
}
</style>
