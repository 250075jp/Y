<script setup lang="ts">
import type { Post } from '#shared/schemas/post'
import type { SupportedLang } from '#shared/schemas/translate'

const props = defineProps<{ post: Post, lang: SupportedLang }>()
const emit = defineEmits<{ changed: [] }>()

// 表示の出し分けだけで、権限の確認は API がする
const user = useCurrentUser()
const canDelete = computed(() => user.value?.role === 'teacher' || user.value?.id === props.post.authorId)
const confirming = ref(false)
const deleting = ref(false)
const error = ref('')

async function remove() {
  deleting.value = true
  error.value = ''
  try {
    await $fetch(`/api/posts/${props.post.id}`, { method: 'DELETE' })
  }
  catch (e: any) {
    error.value = e?.data?.message || '削除に失敗しました'
  }
  finally {
    // 失敗でも取り直す（すでに消されていた投稿を一覧に残さないため）
    emit('changed')
    deleting.value = false
  }
}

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
    <div v-if="canDelete" class="delete">
      <template v-if="confirming">
        <span>この投稿を削除しますか？</span>
        <button type="button" :disabled="deleting" @click="remove">削除する</button>
        <button type="button" class="cancel" :disabled="deleting" @click="confirming = false">やめる</button>
      </template>
      <button v-else type="button" @click="confirming = true">削除</button>
    </div>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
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
.delete { display: flex; flex-wrap: wrap; justify-content: flex-end; align-items: center; gap: 12px; }
.delete button { min-height: 44px; border: 0; background: none; padding: 0; font: inherit; color: var(--color-alert); cursor: pointer; }
.delete .cancel { color: var(--color-sub); }
.error { margin: 0; color: var(--color-alert); }
</style>
