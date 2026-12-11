import type { SupportedLang } from '#shared/schemas/translate'

export interface TranslateParams {
  text: string
  targetLang: SupportedLang
}

export interface TranslateResult {
  translatedText: string
  model: string
}

export interface AiTranslationProvider {
  readonly model: string
  translate(params: TranslateParams): Promise<TranslateResult>
}
