<script setup lang="ts">
import type { SupportedLang, TranslateResponse } from '#shared/schemas/translate'
import { EVENT_FIELD_LABELS, type EventTranslationField, type EventTranslationTarget } from '~/utils/eventDisplay'

// 見た目と動きは TranslateBlock にそろえる。違いは、1 つのボタンで複数の項目を訳すこと。
// 翻訳の API は 1 回に 2000 文字までなので、項目ごとに並行して呼ぶ（つなげると上限を超えることがある）。
const props = defineProps<{ targets: EventTranslationTarget[], lang: SupportedLang }>()

type TranslatedItem = { field: EventTranslationField, translation: string, cached: boolean }

const results = ref<TranslatedItem[]>()
const open = ref(false)
const loading = ref(false)
const error = ref('')

async function onTranslate() {
  loading.value = true
  error.value = ''
  try {
    results.value = await Promise.all(props.targets.map(async (target) => {
      const res = await $fetch<TranslateResponse>('/api/translate', {
        method: 'POST',
        body: { text: target.text, lang: props.lang },
      })
      return { field: target.field, translation: res.translation, cached: res.cached }
    }))
    open.value = true
  }
  catch (e: any) {
    error.value = e?.data?.message || e?.data?.statusMessage || '翻訳に失敗しました'
  }
  finally {
    loading.value = false
  }
}

function onClick() {
  if (results.value) open.value = !open.value
  else onTranslate()
}

const label = computed(() => {
  if (loading.value) return '翻訳中…'
  if (error.value) return 'もう一度試す'
  return open.value ? '翻訳を閉じる' : '翻訳する'
})

// どの項目もキャッシュから出せたときだけ「キャッシュから表示」にする
const allCached = computed(() => !!results.value?.every(item => item.cached))
</script>

<template>
  <div class="translate">
    <div v-if="open && results" class="translated" :lang="lang">
      <template v-for="item in results" :key="item.field">
        <p v-if="item.field === 'title'" class="title">{{ item.translation }}</p>
        <p v-else><span class="label">{{ EVENT_FIELD_LABELS[item.field] }}</span>{{ item.translation }}</p>
      </template>
      <span class="note">{{ allCached ? 'キャッシュから表示' : 'AI翻訳' }}</span>
    </div>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <button type="button" :disabled="loading || !targets.length" @click="onClick">
      {{ label }}
    </button>
  </div>
</template>

<style scoped>
.translate { display: flex; flex-direction: column; align-items: flex-start; gap: 6px; }
.translated { align-self: stretch; display: flex; flex-direction: column; gap: 4px; background: var(--color-translated); border-radius: 8px; padding: 8px 10px; }
.translated p { margin: 0; white-space: pre-wrap; }
.translated .title { font-weight: 700; }
.label { display: block; font-size: 12px; color: var(--color-translated-note); }
.note { font-size: 11px; color: var(--color-translated-note); }
.error { margin: 0; color: var(--color-alert); }
button { min-height: 44px; border: 0; background: none; padding: 0; font: inherit; font-weight: 700; color: var(--color-action); cursor: pointer; }
button:disabled { color: var(--color-sub); cursor: default; }
</style>
