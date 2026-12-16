<script setup lang="ts">
useHead({
  link: [{ rel: 'stylesheet', href: 'https://fonts.googleapis.com/css2?family=Noto+Sans+JP:wght@400;500;700&display=swap' }],
})
</script>

<template>
  <NuxtLayout>
    <NuxtPage />
  </NuxtLayout>
</template>

<style>
:root {
  --color-action: #1F4FC4;
  --color-text: #1A2238;
  --color-sub: #55607A;
  --color-bg: #F3F5F9;
  --color-surface: #FFFFFF;
  --color-line: #DDE2EC;
  --color-input-line: #8A93AA;
  --color-translated: #E8EEFC;
  --color-translated-note: #44507A;
  --color-alert: #A5271B;
  --radius-card: 12px;
  --radius-input: 10px;
}
body { margin: 0; background: var(--color-bg); color: var(--color-text); font-family: 'Noto Sans JP', sans-serif; font-size: 14px; line-height: 1.7; }
.wrap { max-width: 640px; margin: 0 auto; padding: 12px; display: flex; flex-direction: column; gap: 10px; }
</style>
