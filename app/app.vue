<script setup lang="ts">
import {
  MAX_TRANSLATE_TEXT_LENGTH,
  SUPPORTED_LANGUAGES,
  type SupportedLang,
} from '#shared/schemas/translate'

const text = ref('')
const lang = ref<SupportedLang>('en')

useHead({
  link: [{ rel: 'stylesheet', href: 'https://fonts.googleapis.com/css2?family=Noto+Sans+JP:wght@400;500;700&display=swap' }],
})
</script>

<template>
  <header class="header">
    <h1>かんたん翻訳</h1>
    <select v-model="lang" aria-label="翻訳先の言語">
      <option v-for="l in SUPPORTED_LANGUAGES" :key="l.code" :value="l.code">{{ l.label }}</option>
    </select>
  </header>
  <main class="wrap">
    <div class="card">
      <textarea v-model="text" rows="6" :maxlength="MAX_TRANSLATE_TEXT_LENGTH" aria-label="翻訳したい文章" placeholder="翻訳したい文章を入力" />
      <!-- key: 文章か言語が変わったら作り直し、古い翻訳を残さない -->
      <TranslateBlock :key="`${lang}:${text}`" :text="text" :lang="lang" />
    </div>
  </main>
</template>

<style>
body { margin: 0; background: #F3F5F9; color: #1A2238; font-family: 'Noto Sans JP', sans-serif; font-size: 14px; line-height: 1.7; }
.header { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 12px 16px; background: #FFFFFF; border-bottom: 1px solid #DDE2EC; }
.header h1 { margin: 0; font-size: 18px; }
.header select { min-height: 44px; font: inherit; padding: 0 8px; border: 1px solid #8A93AA; border-radius: 10px; background: #FFFFFF; }
.wrap { max-width: 640px; margin: 0 auto; padding: 12px; }
.card { display: flex; flex-direction: column; gap: 6px; background: #FFFFFF; border: 1px solid #DDE2EC; border-radius: 12px; padding: 12px 14px; }
textarea { font: inherit; padding: 12px; border: 1px solid #8A93AA; border-radius: 10px; resize: vertical; }
</style>
