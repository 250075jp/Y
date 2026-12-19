<template>
  <div class="app">
    <div class="content">
      <slot />
    </div>
    <nav class="nav" aria-label="メイン">
      <strong class="brand">学内SNS</strong>
      <NuxtLink to="/timeline">ホーム</NuxtLink>
      <NuxtLink to="/compose">投稿する</NuxtLink>
      <NuxtLink to="/events">行事</NuxtLink>
    </nav>
  </div>
</template>

<style scoped>
.app { display: flex; flex-direction: column; min-height: 100vh; }
.content { flex: 1; min-width: 0; }
.nav { display: flex; position: sticky; bottom: 0; background: var(--color-surface); border-top: 1px solid var(--color-line); padding: 8px 8px 16px; }
.nav a { flex: 1; min-height: 48px; display: flex; align-items: center; justify-content: center; border-radius: var(--radius-input); text-decoration: none; color: var(--color-sub); }
.nav a.router-link-active { font-weight: 700; color: var(--color-action); background: var(--color-translated); }
.brand { display: none; }
@media (min-width: 900px) {
  .app { flex-direction: row; }
  .nav { order: -1; flex-direction: column; gap: 8px; width: 220px; box-sizing: border-box; position: static; border-top: 0; border-right: 1px solid var(--color-line); padding: 24px 16px; }
  .nav a { flex: none; justify-content: flex-start; padding: 0 12px; min-height: 44px; }
  .brand { display: block; font-size: 20px; padding: 0 12px 12px; }
}
</style>
