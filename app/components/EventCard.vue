<script setup lang="ts">
import type { EventItem } from '#shared/schemas/event'
import type { SupportedLang } from '#shared/schemas/translate'
import {
  buildEventTranslationTargets,
  EVENT_FIELD_LABELS,
  formatEventDate,
  formatEventTimeRange,
} from '~/utils/eventDisplay'

const props = defineProps<{ event: EventItem, lang: SupportedLang }>()
const emit = defineEmits<{ deleted: [] }>()

// 表示の出し分けだけで、権限の確認は API がする（行事の削除は先生だけ）
const user = useCurrentUser()
const canDelete = computed(() => user.value?.role === 'teacher')
const confirming = ref(false)
const deleting = ref(false)
const error = ref('')

async function remove() {
  deleting.value = true
  error.value = ''
  try {
    await $fetch(`/api/events/${props.event.id}`, { method: 'DELETE' })
    emit('deleted')
  }
  catch (e: any) {
    // すでに消えている（404）ときも、一覧を取り直して画面を今の状態に合わせる
    if (e?.statusCode === 404) {
      emit('deleted')
      return
    }
    error.value = e?.data?.message || '削除に失敗しました'
  }
  finally {
    deleting.value = false
  }
}

// 開催日と時刻は、時間帯を持たない「学校の現地の日時」なので、Date で変換せずに文字列から作る
const dateLabel = computed(() => formatEventDate(props.event.eventDate))
const timeLabel = computed(() => formatEventTimeRange(props.event.startTime, props.event.endTime))
const translationTargets = computed(() => buildEventTranslationTargets(props.event))
</script>

<template>
  <article class="event">
    <p class="when">
      <strong>{{ dateLabel }}</strong>
      <span v-if="timeLabel">{{ timeLabel }}</span>
    </p>
    <h2 class="title">{{ event.title }}</h2>
    <p v-if="event.location" class="field">
      <span class="label">{{ EVENT_FIELD_LABELS.location }}</span>{{ event.location }}
    </p>
    <p v-if="event.description" class="field description">
      <span class="label">{{ EVENT_FIELD_LABELS.description }}</span>{{ event.description }}
    </p>
    <p class="author">登録：{{ event.authorName }}</p>
    <!-- key: 言語を切り替えたら作り直し、前の言語の翻訳を残さない -->
    <EventTranslateBlock :key="lang" :targets="translationTargets" :lang="lang" />
    <div v-if="canDelete" class="delete">
      <template v-if="confirming">
        <span>この行事を削除しますか？</span>
        <button type="button" :disabled="deleting" @click="remove">削除する</button>
        <button type="button" class="cancel" :disabled="deleting" @click="confirming = false">やめる</button>
      </template>
      <button v-else type="button" @click="confirming = true">削除</button>
    </div>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
  </article>
</template>

<style scoped>
.event { display: flex; flex-direction: column; gap: 6px; background: var(--color-surface); border: 1px solid var(--color-line); border-radius: var(--radius-card); padding: 12px 14px; }
.when { margin: 0; display: flex; flex-wrap: wrap; align-items: baseline; gap: 8px; color: var(--color-action); }
.title { margin: 0; font-size: 16px; }
.field { margin: 0; }
.description { white-space: pre-wrap; }
.label { display: block; font-size: 12px; color: var(--color-sub); }
.author { margin: 0; font-size: 12px; color: var(--color-sub); }
.delete { display: flex; flex-wrap: wrap; justify-content: flex-end; align-items: center; gap: 12px; }
.delete button { min-height: 44px; border: 0; background: none; padding: 0; font: inherit; color: var(--color-alert); cursor: pointer; }
.delete .cancel { color: var(--color-sub); }
.error { margin: 0; color: var(--color-alert); }
</style>
