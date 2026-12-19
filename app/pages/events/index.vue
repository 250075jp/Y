<script setup lang="ts">
import type { EventListResponse } from '#shared/schemas/event'

definePageMeta({ layout: 'tabs', middleware: 'require-user' })

const user = useCurrentUser()
const lang = useLang()
// 並びは API のまま（開催日の近い順）
const { data, error, refresh } = await useFetch<EventListResponse>('/api/events')
</script>

<template>
  <AppHeader v-model:lang="lang" title="行事一覧" />
  <main class="wrap">
    <!-- 表示の出し分けだけで、権限の確認は API がする -->
    <NuxtLink v-if="user?.role === 'teacher'" to="/events/new" class="create">行事を作る</NuxtLink>
    <p v-if="error" role="alert">行事を読み込めませんでした</p>
    <p v-else-if="!data?.items.length">まだ行事がありません。</p>
    <EventCard v-for="event in data?.items" :key="event.id" :event="event" :lang="lang" @deleted="refresh()" />
  </main>
</template>

<style scoped>
.create { align-self: flex-end; min-height: 48px; display: flex; align-items: center; padding: 0 24px; border-radius: var(--radius-input); background: var(--color-action); color: var(--color-surface); font-weight: 700; text-decoration: none; }
</style>
