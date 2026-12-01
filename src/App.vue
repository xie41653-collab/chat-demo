<script setup lang="ts">
import { onErrorCaptured, onMounted, ref } from "vue";
import { useSession } from "./composables/useSession";
import AuthView from "./views/AuthView.vue";
import ChatWorkspace from "./views/ChatWorkspace.vue";
import AppIcon from "./components/AppIcon.vue";
const {
  status,
  user,
  token,
  error,
  busy,
  storageNotice,
  restore,
  authenticate,
  logout,
  expire,
} = useSession();
const unexpected = ref(false);
onMounted(restore);
onErrorCaptured(() => {
  unexpected.value = true;
  return false;
});
function reload() {
  location.reload();
}
</script>
<template>
  <div v-if="unexpected" class="recovery-screen">
    <AppIcon name="chat" />
    <h1>页面遇到了一点问题</h1>
    <p>刷新后可重新加载已保存的聊天记录。</p>
    <button class="button primary" @click="reload">刷新页面</button>
  </div>
  <div
    v-else-if="status === 'checking' || status === 'error'"
    class="recovery-screen"
  >
    <span class="brand-tiny">同频 TONGPIN</span
    ><span v-if="status === 'checking'" class="spinner"></span>
    <h1>
      {{ status === "checking" ? "正在连接你的聊天空间" : "暂时无法恢复会话" }}
    </h1>
    <p v-if="error" role="alert">{{ error }}</p>
    <div v-if="status === 'error'" class="recovery-actions">
      <button class="button primary" @click="restore">重新连接</button
      ><button class="button secondary" @click="logout()">返回登录</button>
    </div>
  </div>
  <ChatWorkspace
    v-else-if="status === 'authenticated' && user"
    :key="user.id"
    :user="user"
    :token="token"
    @logout="logout()"
    @expired="expire"
  />
  <AuthView
    v-else
    :busy="busy"
    :error="error"
    :submit="authenticate"
    @clear-error="error = ''"
  />
  <p v-if="storageNotice" class="storage-notice" role="status">
    {{ storageNotice }}
  </p>
</template>
