<script setup lang="ts">
import {
  createEventRequestSchema,
  type EventItem,
  MAX_EVENT_DESCRIPTION_LENGTH,
  MAX_EVENT_LOCATION_LENGTH,
  MAX_EVENT_TITLE_LENGTH,
} from '#shared/schemas/event'
import { EVENT_FIELD_LABELS } from '~/utils/eventDisplay'

definePageMeta({ layout: 'tabs', middleware: 'require-user' })

const user = useCurrentUser()
const lang = useLang()
const title = ref('')
const eventDate = ref('')
const startTime = ref('')
const endTime = ref('')
const location = ref('')
const description = ref('')
const sending = ref(false)
const error = ref('')

// 時刻は「なし・開始のみ・開始と終了」の 3 通りだけにする。開始を消したら終了も消す
watch(startTime, (value) => {
  if (!value) endTime.value = ''
})

async function submit() {
  error.value = ''
  // 入力のルールは API と同じスキーマで確かめる（画面で書き直さない）
  const parsed = createEventRequestSchema.safeParse({
    title: title.value,
    eventDate: eventDate.value,
    startTime: startTime.value,
    endTime: endTime.value,
    location: location.value,
    description: description.value,
  })
  if (!parsed.success) {
    error.value = parsed.error.issues[0]?.message ?? '入力内容が正しくありません'
    return
  }
  sending.value = true
  try {
    await $fetch<EventItem>('/api/events', { method: 'POST', body: parsed.data })
    await navigateTo('/events')
  }
  catch (e: any) {
    error.value = e?.data?.message || '行事を作れませんでした'
  }
  finally {
    sending.value = false
  }
}
</script>

<template>
  <AppHeader v-model:lang="lang" title="行事を作る" />
  <main class="wrap">
    <!-- 表示の出し分けだけで、権限の確認は API がする -->
    <template v-if="user?.role !== 'teacher'">
      <p>行事を作れるのは先生だけです。</p>
      <NuxtLink to="/events">行事一覧へ戻る</NuxtLink>
    </template>
    <form v-else @submit.prevent="submit">
      <label for="title"><strong>行事の名前</strong><span class="req">必須</span></label>
      <input id="title" v-model="title" type="text" :maxlength="MAX_EVENT_TITLE_LENGTH" placeholder="例：就職ガイダンス">

      <label for="eventDate"><strong>開催日</strong><span class="req">必須</span></label>
      <input id="eventDate" v-model="eventDate" type="date">

      <div class="times">
        <div>
          <label for="startTime"><strong>開始時刻</strong><span class="opt">任意</span></label>
          <input id="startTime" v-model="startTime" type="time">
        </div>
        <div>
          <label for="endTime"><strong>終了時刻</strong><span class="opt">任意</span></label>
          <input id="endTime" v-model="endTime" type="time" :min="startTime || undefined" :disabled="!startTime">
        </div>
      </div>
      <span class="hint">終了時刻は、開始時刻を入れると入力できます。</span>

      <label for="location"><strong>{{ EVENT_FIELD_LABELS.location }}</strong><span class="opt">任意</span></label>
      <input id="location" v-model="location" type="text" :maxlength="MAX_EVENT_LOCATION_LENGTH" placeholder="例：大講義室">

      <label for="description"><strong>{{ EVENT_FIELD_LABELS.description }}</strong><span class="opt">任意</span></label>
      <textarea id="description" v-model="description" rows="6" :maxlength="MAX_EVENT_DESCRIPTION_LENGTH" placeholder="例：筆記用具と学生証を持ってきてください。" />
      <span class="count">{{ description.length }} / {{ MAX_EVENT_DESCRIPTION_LENGTH }}</span>

      <p v-if="error" class="error" role="alert">{{ error }}</p>
      <button type="submit" :disabled="sending || !title.trim() || !eventDate">{{ sending ? '作成中…' : '行事を作る' }}</button>
    </form>
  </main>
</template>

<style scoped>
form { display: flex; flex-direction: column; gap: 10px; }
label { display: flex; align-items: center; gap: 8px; }
.req, .opt { font-size: 11px; font-weight: 700; border-radius: 4px; padding: 0 6px; }
.req { color: var(--color-surface); background: var(--color-alert); }
.opt { color: var(--color-sub); border: 1px solid var(--color-line); }
input, textarea { font: inherit; padding: 12px; border: 1px solid var(--color-input-line); border-radius: var(--radius-input); background: var(--color-surface); }
input:disabled { background: var(--color-bg); }
textarea { resize: vertical; }
.times { display: flex; flex-wrap: wrap; gap: 12px; }
.times > div { flex: 1; min-width: 140px; display: flex; flex-direction: column; gap: 10px; }
.hint, .count { font-size: 12px; color: var(--color-sub); }
.count { align-self: flex-end; }
.error { margin: 0; color: var(--color-alert); }
button { align-self: flex-end; min-height: 48px; padding: 0 32px; border: 0; border-radius: var(--radius-input); background: var(--color-action); color: var(--color-surface); font: inherit; font-weight: 700; cursor: pointer; }
button:disabled { background: #6B7590; cursor: default; }
</style>
