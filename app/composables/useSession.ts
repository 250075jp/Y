import type { SupportedLang } from '#shared/schemas/translate'
import type { User } from '#shared/schemas/user'

export function useCurrentUser() {
  return useState<User | null>('current-user', () => null)
}

// 画面を移っても選んだ言語を保つ
export function useLang() {
  return useState<SupportedLang>('lang', () => 'en')
}
