<script setup lang="ts">
import type { SupportedLang } from '#shared/schemas/translate'

defineProps<{
  post: {
    author: string
    isTeacher: boolean
    important: boolean
    postedAt: string
    body: string
    bodyLang: string
  }
  lang: SupportedLang
}>()
</script>

<template>
  <article class="post" :class="{ important: post.important }">
    <strong v-if="post.important" class="notice">重要なお知らせ</strong>
    <div class="meta">
      <span class="avatar" :class="{ teacher: post.isTeacher }" aria-hidden="true">{{ post.author.charAt(0) }}</span>
      <strong>{{ post.author }}</strong>
      <span v-if="post.isTeacher" class="badge">先生</span>
      <span class="time">{{ post.postedAt }}</span>
    </div>
    <p class="body" :lang="post.bodyLang">{{ post.body }}</p>
    <!-- key: 言語を切り替えたら作り直し、前の言語の翻訳を残さない -->
    <TranslateBlock :key="lang" :text="post.body" :lang="lang" />
  </article>
</template>

<style scoped>
.post { display: flex; flex-direction: column; gap: 6px; background: var(--color-surface); border: 1px solid var(--color-line); border-radius: var(--radius-card); padding: 12px 14px; }
.important { border: 2px solid var(--color-alert); }
.notice { align-self: flex-start; font-size: 12px; color: var(--color-surface); background: var(--color-alert); border-radius: 4px; padding: 0 8px; }
.meta { display: flex; align-items: center; gap: 8px; }
.avatar { width: 32px; height: 32px; border-radius: 50%; background: var(--color-line); display: flex; align-items: center; justify-content: center; font-size: 13px; }
.avatar.teacher { background: var(--color-text); color: var(--color-surface); }
.badge { font-size: 11px; font-weight: 700; color: var(--color-surface); background: var(--color-text); border-radius: 4px; padding: 0 6px; }
.time { margin-left: auto; font-size: 12px; color: var(--color-sub); }
.body { margin: 0; white-space: pre-wrap; }
</style>
