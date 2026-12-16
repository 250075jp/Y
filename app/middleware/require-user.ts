import type { SessionResponse } from '#shared/schemas/session'

export default defineNuxtRouteMiddleware(async () => {
  // サーバー側の描画でも Cookie を API に渡すため useRequestFetch を使う
  const current = useCurrentUser()
  const { user } = await useRequestFetch()<SessionResponse>('/api/session')
  current.value = user
  if (!user) return navigateTo('/login')
})
