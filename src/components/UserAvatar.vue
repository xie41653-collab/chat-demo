<script setup lang="ts">
import { avatarLetter, avatarTone } from "../utils/messages";
import AppIcon from "./AppIcon.vue";
withDefaults(
  defineProps<{
    name: string;
    id: string;
    group?: boolean;
    size?: "small" | "normal" | "large";
  }>(),
  { group: false, size: "normal" },
);
</script>
<template>
  <span
    class="avatar"
    :class="size"
    :data-tone="group ? 'group' : avatarTone(id)"
    aria-hidden="true"
    ><AppIcon v-if="group" name="users" /><template v-else>{{
      avatarLetter(name)
    }}</template></span
  >
</template>
<style scoped>
.avatar {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  border-radius: 15px;
  font-size: 17px;
  font-weight: 650;
  flex-shrink: 0;
  background: #e0eeea;
  color: #316d60;
}
.avatar.small {
  width: 32px;
  height: 32px;
  font-size: 13px;
  border-radius: 11px;
}
.avatar.large {
  width: 54px;
  height: 54px;
  border-radius: 19px;
  font-size: 22px;
}
.avatar[data-tone="peach"] {
  background: #f6e4d9;
  color: #975e42;
}
.avatar[data-tone="lavender"] {
  background: #e9e5f5;
  color: #76609b;
}
.avatar[data-tone="blue"] {
  background: #dfebf5;
  color: #51779b;
}
.avatar[data-tone="group"] {
  background: #e5ece0;
  color: #657a4e;
}
</style>
