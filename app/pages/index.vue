<script setup lang="ts">
import { MAX_TRANSLATE_TEXT_LENGTH } from '#shared/schemas/translate'

const text = ref('')
const lang = useLang()
</script>

<template>
  <AppHeader v-model:lang="lang" title="かんたん翻訳" />
  <main class="wrap">
    <div class="card">
      <textarea v-model="text" rows="6" :maxlength="MAX_TRANSLATE_TEXT_LENGTH" aria-label="翻訳したい文章" placeholder="翻訳したい文章を入力" />
      <!-- key: 文章か言語が変わったら作り直し、古い翻訳を残さない -->
      <TranslateBlock :key="`${lang}:${text}`" :text="text" :lang="lang" />
    </div>
    <NuxtLink to="/login">利用者を選んでタイムラインへ</NuxtLink>
  </main>
</template>

<style scoped>
.card { display: flex; flex-direction: column; gap: 6px; background: var(--color-surface); border: 1px solid var(--color-line); border-radius: var(--radius-card); padding: 12px 14px; }
textarea { font: inherit; padding: 12px; border: 1px solid var(--color-input-line); border-radius: var(--radius-input); resize: vertical; }
</style>
