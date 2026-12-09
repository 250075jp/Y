<script setup lang="ts">
import { SUPPORTED_LANGUAGES, type SupportedLang } from '#shared/schemas/translate'

defineProps<{ title: string }>()
const lang = defineModel<SupportedLang>('lang', { required: true })
</script>

<template>
  <header class="header">
    <h1>{{ title }}</h1>
    <select v-model="lang" aria-label="翻訳先の言語">
      <option v-for="l in SUPPORTED_LANGUAGES" :key="l.code" :value="l.code">{{ l.label }}</option>
    </select>
  </header>
</template>

<style scoped>
.header { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 12px 16px; background: var(--color-surface); border-bottom: 1px solid var(--color-line); }
h1 { margin: 0; font-size: 18px; }
select { min-height: 44px; font: inherit; padding: 0 8px; border: 1px solid var(--color-input-line); border-radius: var(--radius-input); background: var(--color-surface); }
</style>
