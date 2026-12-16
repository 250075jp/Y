<script setup lang="ts">
import type { Post } from '#shared/schemas/post'
import type { SupportedLang } from '#shared/schemas/translate'

const props = defineProps<{ post: Post, lang: SupportedLang }>()

// サーバーと画面で同じ表示になるよう、時間帯を固定する
const postedAt = computed(() => new Intl.DateTimeFormat('ja-JP', {
  timeZone: 'Asia/Tokyo', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit',
}).format(new Date(props.post.createdAt)))
</script>

<template>
  <article class="post" :class="{ important: post.isImportant }">
    <strong v-if="post.isImportant" class="notice">重要なお知らせ</strong>
    <div class="meta">
      <span class="avatar" :class="{ teacher: post.authorRole === 'teacher' }" aria-hidden="true">{{ post.authorName.charAt(0) }}</span>
      <strong>{{ post.authorName }}</strong>
      <span v-if="post.authorRole === 'teacher'" class="badge">先生</span>
      <span class="time">{{ postedAt }}</span>
    </div>
    <p class="body">{{ post.body }}</p>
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
