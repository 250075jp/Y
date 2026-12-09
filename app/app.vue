<script setup lang="ts">
useHead({
  link: [{ rel: 'stylesheet', href: 'https://fonts.googleapis.com/css2?family=Noto+Sans+JP:wght@400;500;700&display=swap' }],
})
</script>

<template>
  <NuxtPage />
</template>

<style>
body { margin: 0; background: #F3F5F9; color: #1A2238; font-family: 'Noto Sans JP', sans-serif; font-size: 14px; line-height: 1.7; }
.wrap { max-width: 640px; margin: 0 auto; padding: 12px; display: flex; flex-direction: column; gap: 10px; }
</style>
