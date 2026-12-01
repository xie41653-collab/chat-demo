<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from "vue";
import AppIcon from "./AppIcon.vue";
const props = withDefaults(defineProps<{ title: string; busy?: boolean }>(), {
  busy: false,
});
const emit = defineEmits<{ close: [] }>();
const dialog = ref<HTMLDialogElement | null>(null);
let previous: HTMLElement | null = null;
function close() {
  if (!props.busy) {
    dialog.value?.close();
    emit("close");
  }
}
onMounted(() => {
  previous =
    document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;
  dialog.value?.showModal();
});
onBeforeUnmount(() => {
  dialog.value?.close();
  if (previous?.isConnected) previous.focus();
});
</script>
<template>
  <dialog
    ref="dialog"
    class="modal"
    aria-labelledby="modal-title"
    @cancel.prevent="close"
    @click="
      (event) => {
        if (event.target === dialog) close();
      }
    "
  >
    <div class="modal-heading">
      <h2 id="modal-title">{{ title }}</h2>
      <button
        class="icon-button"
        type="button"
        aria-label="关闭弹窗"
        :disabled="busy"
        @click="close"
      >
        <AppIcon name="close" />
      </button>
    </div>
    <slot />
  </dialog>
</template>
<style scoped>
.modal {
  width: min(440px, calc(100vw - 32px));
  padding: 26px;
  border: 1px solid var(--line);
  border-radius: 22px;
  box-shadow: 0 24px 100px #0a2d3933;
  color: var(--text);
  max-height: calc(100dvh - 50px);
  overflow-y: auto;
}
.modal::backdrop {
  background: #19342c65;
  backdrop-filter: blur(4px);
}
.modal-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 18px;
}
.modal-heading h2 {
  font-size: 20px;
  margin: 0;
  font-weight: 600;
}
</style>
