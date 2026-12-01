<script setup lang="ts">
import { computed, ref, watch } from "vue";
import type { Credentials, Registration } from "../api/types";
import AppIcon from "../components/AppIcon.vue";
const props = defineProps<{
  busy: boolean;
  error: string;
  submit: (
    form: Credentials | Registration,
    register: boolean,
  ) => Promise<boolean>;
}>();
const emit = defineEmits<{ clearError: [] }>();
const mode = ref<"login" | "register">("login");
const username = ref("");
const nickname = ref("");
const password = ref("");
const confirmation = ref("");
const showPassword = ref(false);
const validation = ref("");
const registering = computed(() => mode.value === "register");
watch(mode, () => {
  emit("clearError");
  validation.value = "";
  password.value = "";
  confirmation.value = "";
});
async function handleSubmit() {
  validation.value = "";
  if (!/^[a-zA-Z0-9]{3,32}$/.test(username.value)) {
    validation.value = "用户名须为 3–32 位英文字母或数字";
    return;
  }
  if (new TextEncoder().encode(password.value).length > 72) {
    validation.value = "密码不能超过 72 字节";
    return;
  }
  if (
    registering.value &&
    (Array.from(password.value).length < 8 ||
      !nickname.value.trim() ||
      Array.from(nickname.value.trim()).length > 50)
  ) {
    validation.value = "请填写昵称，密码至少需要 8 个字符";
    return;
  }
  if (registering.value && password.value !== confirmation.value) {
    validation.value = "两次输入的密码不一致";
    return;
  }
  const form = registering.value
    ? {
        username: username.value,
        password: password.value,
        nickname: nickname.value.trim(),
      }
    : { username: username.value, password: password.value };
  if (await props.submit(form, registering.value)) {
    password.value = "";
    confirmation.value = "";
  }
}
</script>
<template>
  <main class="auth-layout">
    <section class="story" aria-label="同频聊天">
      <a class="brand" href="./"
        ><span class="brand-mark"><AppIcon name="chat" /></span>同频<span
          class="brand-en"
          >TONGPIN</span
        ></a
      >
      <div class="story-content">
        <span class="eyebrow">GOOD CONVERSATIONS START HERE</span>
        <h1>让每一句话，<br />都有回应<span>。</span></h1>
        <p>和朋友聊日常，和伙伴碰灵感。<br />在同频，让距离近一点。</p>
        <div class="conversation-art" aria-hidden="true">
          <div class="orbit orbit-one"></div>
          <div class="orbit orbit-two"></div>
          <div class="art-bubble first">
            <span class="art-avatar">Hi</span>
            <div>今天，有什么新鲜事？<small>一段好对话的开始</small></div>
          </div>
          <div class="art-bubble second">有，想和你聊聊。<span>✦</span></div>
          <div class="art-note">
            <span class="live-dot"></span>连接彼此的每个瞬间
          </div>
        </div>
      </div>
      <div class="story-footer">
        <span>聊得来，就在同频。</span><span>EST. 2026</span>
      </div>
    </section>
    <section class="auth-panel">
      <div class="auth-card">
        <div class="auth-kicker"><span></span>你们的聊天空间</div>
        <h2>{{ registering ? "从这里认识彼此" : "很高兴，再次见到你" }}</h2>
        <p class="auth-description">
          {{
            registering
              ? "创建一个账号，开启你的第一段对话。"
              : "登录同频，接着聊那些没聊完的话题。"
          }}
        </p>
        <div class="auth-tabs" aria-label="账户操作">
          <button
            type="button"
            :class="{ active: !registering }"
            :aria-pressed="!registering"
            :disabled="busy"
            @click="mode = 'login'"
          >
            登录</button
          ><button
            type="button"
            :class="{ active: registering }"
            :aria-pressed="registering"
            :disabled="busy"
            @click="mode = 'register'"
          >
            注册账号
          </button>
        </div>
        <form @submit.prevent="handleSubmit">
          <label
            >用户名<input
              v-model="username"
              name="username"
              autocomplete="username"
              required
              minlength="3"
              maxlength="32"
              placeholder="输入你的用户名"
              :disabled="busy"
              aria-describedby="auth-error"
          /></label>
          <label v-if="registering"
            >昵称<input
              v-model="nickname"
              name="nickname"
              autocomplete="nickname"
              required
              maxlength="50"
              placeholder="希望大家怎么称呼你"
              :disabled="busy"
          /></label>
          <label
            >密码<span class="password-field"
              ><input
                v-model="password"
                name="password"
                :type="showPassword ? 'text' : 'password'"
                :autocomplete="
                  registering ? 'new-password' : 'current-password'
                "
                required
                :minlength="registering ? 8 : 1"
                maxlength="72"
                placeholder="输入密码"
                :disabled="busy"
                aria-describedby="auth-error" /><button
                class="icon-button"
                type="button"
                :aria-label="showPassword ? '隐藏密码' : '显示密码'"
                :aria-pressed="showPassword"
                @click="showPassword = !showPassword"
              >
                <AppIcon name="eye" /></button></span
          ></label>
          <label v-if="registering"
            >确认密码<input
              v-model="confirmation"
              name="confirmation"
              type="password"
              autocomplete="new-password"
              required
              maxlength="72"
              placeholder="再次输入密码"
              :disabled="busy"
          /></label>
          <p
            v-if="validation || error"
            id="auth-error"
            class="error-box"
            role="alert"
          >
            {{ validation || error }}
          </p>
          <button
            class="button primary auth-submit"
            type="submit"
            :disabled="busy"
          >
            <span v-if="busy" class="spinner"></span
            >{{
              busy
                ? "正在连接你的空间…"
                : registering
                  ? "创建账号并登录"
                  : "进入聊天"
            }}<AppIcon v-if="!busy" name="arrow" />
          </button>
        </form>
        <p class="privacy-note">
          <AppIcon name="lock" />安心登录，轻松开始每一段对话
        </p>
      </div>
      <span class="auth-bottom">一处连接，每一次靠近。</span>
    </section>
  </main>
</template>
<style scoped src="../styles/auth.css"></style>
