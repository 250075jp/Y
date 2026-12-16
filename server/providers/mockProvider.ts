import type {
  AiTranslationProvider,
  TranslateParams,
  TranslateResult,
} from './translationProvider'

/**
 * キャッシュ（translation_caches.model）に保存する仮の翻訳用モデル名。
 * 本物のモデル名と別にすることで、本物へ切り替えた後に仮の訳がキャッシュから返らないようにする。
 */
export const MOCK_MODEL = 'mock'

/**
 * API キーなしで画面を確かめるための仮の翻訳プロバイダ。
 * 同じ入力には必ず同じ `【仮訳:<lang>】<原文>` を返す（本物の訳でないと一目で分かる形）。
 */
export class MockTranslationProvider implements AiTranslationProvider {
  readonly model = MOCK_MODEL

  async translate({ text, targetLang }: TranslateParams): Promise<TranslateResult> {
    return {
      translatedText: `【仮訳:${targetLang}】${text}`,
      model: this.model,
    }
  }
}
