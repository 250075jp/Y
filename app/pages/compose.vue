<script setup lang="ts">
import { MAX_POST_BODY_LENGTH, type Post } from '#shared/schemas/post'

definePageMeta({ layout: 'tabs', middleware: 'require-user' })

const user = useCurrentUser()
const lang = useLang()
const body = ref('')
const isImportant = ref(false)
const sending = ref(false)
const error = ref('')

async function submit() {
  sending.value = true
  error.value = ''
  try {
    await $fetch<Post>('/api/posts', { method: 'POST', body: { body: body.value, isImportant: isImportant.value } })
    await navigateTo('/timeline')
  }
  catch (e: any) {
    error.value = e?.data?.message || '投稿に失敗しました'
  }
  finally {
    sending.value = false
  }
}
</script>

<template>
  <AppHeader v-model:lang="lang" title="投稿する" />
  <main class="wrap">
    <form @submit.prevent="submit">
      <label for="body"><strong>本文（どの言語でも書けます）</strong></label>
      <textarea id="body" v-model="body" rows="9" :maxlength="MAX_POST_BODY_LENGTH" placeholder="みんなに知らせたいことを入力" />
      <span class="count">{{ body.length }} / {{ MAX_POST_BODY_LENGTH }}</span>
      <label v-if="user?.role === 'teacher'" class="check">
        <input v-model="isImportant" type="checkbox">
        重要なお知らせにする（先生だけに表示）
      </label>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
      <button type="submit" :disabled="sending || !body.trim()">{{ sending ? '投稿中…' : '投稿する' }}</button>
    </form>
  </main>
</template>

<style scoped>
form { display: flex; flex-direction: column; gap: 10px; }
textarea { font: inherit; padding: 12px; border: 1px solid var(--color-input-line); border-radius: var(--radius-input); resize: vertical; }
.count { align-self: flex-end; font-size: 12px; color: var(--color-sub); }
.check { min-height: 44px; display: flex; align-items: center; gap: 8px; }
.check input { width: 20px; height: 20px; }
.error { margin: 0; color: var(--color-alert); }
button { align-self: flex-end; min-height: 48px; padding: 0 32px; border: 0; border-radius: var(--radius-input); background: var(--color-action); color: var(--color-surface); font: inherit; font-weight: 700; cursor: pointer; }
button:disabled { background: #6B7590; cursor: default; }
</style>
