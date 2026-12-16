<script setup lang="ts">
import type { ActiveSessionResponse } from '#shared/schemas/session'
import type { UserListResponse } from '#shared/schemas/user'

const current = useCurrentUser()
const { data, error: loadError } = await useFetch<UserListResponse>('/api/users')
const error = ref('')

async function select(userId: number) {
  error.value = ''
  try {
    const res = await $fetch<ActiveSessionResponse>('/api/session', { method: 'POST', body: { userId } })
    current.value = res.user
    await navigateTo('/timeline')
  }
  catch (e: any) {
    error.value = e?.data?.message || '利用者を切り替えられませんでした'
  }
}
</script>

<template>
  <main class="login">
    <div>
      <h1>学内SNS</h1>
      <p>デモ用：利用者を選んでください。<br><span lang="en">Demo: choose a user.</span></p>
    </div>
    <button
      v-for="user in data?.items"
      :key="user.id"
      type="button"
      :class="{ teacher: user.role === 'teacher' }"
      @click="select(user.id)"
    >
      {{ user.name }}（{{ user.role === 'teacher' ? '先生 / Teacher' : '生徒 / Student' }}）
    </button>
    <p v-if="loadError || error" class="error" role="alert">{{ error || '利用者を読み込めませんでした' }}</p>
  </main>
</template>

<style scoped>
.login { max-width: 420px; margin: 0 auto; padding: 32px 24px; display: flex; flex-direction: column; gap: 16px; }
h1 { margin: 0; font-size: 28px; }
p { margin: 4px 0 0; color: var(--color-sub); }
button { min-height: 56px; border: 0; border-radius: var(--radius-input); background: var(--color-action); color: var(--color-surface); font: inherit; font-weight: 700; cursor: pointer; }
button.teacher { background: var(--color-text); }
.error { color: var(--color-alert); }
</style>
