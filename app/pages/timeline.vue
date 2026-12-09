<script setup lang="ts">
import type { SupportedLang } from '#shared/schemas/translate'

const lang = ref<SupportedLang>('en')

// 仮データ。投稿テーブル（#8）が決まったら API からの取得に置き換える
const posts = [
  { id: 1, author: '佐藤先生', isTeacher: true, important: true, postedAt: '10:20', bodyLang: 'ja', body: '金曜日の午後は大掃除です。ぞうきんを1枚持ってきてください。' },
  { id: 2, author: 'Linh', isTeacher: false, important: false, postedAt: '昨日', bodyLang: 'vi', body: 'Có ai muốn học nhóm ở thư viện sau giờ học không?' },
  { id: 3, author: '田中', isTeacher: false, important: false, postedAt: '昨日', bodyLang: 'ja', body: '2階の教室に青い水筒の忘れ物がありました。' },
]
</script>

<template>
  <AppHeader v-model:lang="lang" title="タイムライン" />
  <main class="wrap">
    <PostCard v-for="post in posts" :key="post.id" :post="post" :lang="lang" />
  </main>
</template>
