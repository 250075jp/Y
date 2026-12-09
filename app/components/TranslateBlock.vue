<script setup lang="ts">
import type { SupportedLang, TranslateResponse } from '#shared/schemas/translate'

const props = defineProps<{ text: string, lang: SupportedLang }>()

const result = ref<TranslateResponse>()
const open = ref(false)
const loading = ref(false)
const error = ref('')

async function onTranslate() {
  loading.value = true
  error.value = ''
  try {
    result.value = await $fetch<TranslateResponse>('/api/translate', {
      method: 'POST',
      body: { text: props.text, lang: props.lang },
    })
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
  if (result.value) open.value = !open.value
  else onTranslate()
}

const label = computed(() => {
  if (loading.value) return '翻訳中…'
  if (error.value) return 'もう一度試す'
  return open.value ? '翻訳を閉じる' : '翻訳する'
})
</script>

<template>
  <div class="translate">
    <div v-if="open && result" class="translated" :lang="lang">
      <p>{{ result.translation }}</p>
      <span>{{ result.cached ? 'キャッシュから表示' : 'AI翻訳' }}</span>
    </div>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <button type="button" :disabled="loading || !text.trim()" @click="onClick">
      {{ label }}
    </button>
  </div>
</template>

<style scoped>
.translate { display: flex; flex-direction: column; align-items: flex-start; gap: 6px; }
.translated { align-self: stretch; background: var(--color-translated); border-radius: 8px; padding: 8px 10px; }
.translated p { margin: 0; white-space: pre-wrap; }
.translated span { font-size: 11px; color: var(--color-translated-note); }
.error { margin: 0; color: var(--color-alert); }
button { min-height: 44px; border: 0; background: none; padding: 0; font: inherit; font-weight: 700; color: var(--color-action); cursor: pointer; }
button:disabled { color: var(--color-sub); cursor: default; }
</style>
