<script setup lang="ts">
import type { PostListResponse } from '#shared/schemas/post'

definePageMeta({ layout: 'tabs', middleware: 'require-user' })

const lang = useLang()
const { data, error, refresh } = await useFetch<PostListResponse>('/api/posts')
</script>

<template>
  <AppHeader v-model:lang="lang" title="タイムライン" />
  <main class="wrap">
    <p v-if="error" role="alert">投稿を読み込めませんでした</p>
    <p v-else-if="!data?.items.length">まだ投稿がありません。</p>
    <PostCard v-for="post in data?.items" :key="post.id" :post="post" :lang="lang" @changed="refresh()" />
  </main>
</template>
