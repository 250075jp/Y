import { createHash } from 'node:crypto'
import { createError } from 'h3'
import type { TranslateRequest, TranslateResponse } from '#shared/schemas/translate'
import {
  createTranslationProvider,
  resolveTranslationModel,
} from '../providers/geminiProvider'
import type { AiTranslationProvider } from '../providers/translationProvider'
import {
  type TranslationCacheRecord,
  type TranslationCacheRepository,
  translationCacheRepository,
} from '../repositories/translationCacheRepository'

export interface TranslateServiceDeps {
  repository?: TranslationCacheRepository
  provider?: AiTranslationProvider
  getProvider?: () => AiTranslationProvider
  resolveModel?: () => string
}

export function hashSourceText(normalizedText: string): string {
  return createHash('sha256').update(normalizedText).digest('hex')
}

export async function translateText(
  input: TranslateRequest,
  deps?: TranslateServiceDeps,
): Promise<TranslateResponse> {
  const repository = deps?.repository ?? translationCacheRepository
  const sourceHash = hashSourceText(input.text)
  const activeModel
    = deps?.resolveModel?.().trim()
      || deps?.provider?.model.trim()
      || resolveTranslationModel()

  // 1. DB キャッシュを確認（使用モデルごとに分離）
  // DB 障害時でも生 SQL 等のエラー詳細をクライアントへ漏らさず AI 翻訳へフォールバックする
  let cached: TranslationCacheRecord | null = null
  try {
    cached = await repository.find({
      sourceHash,
      targetLang: input.lang,
      model: activeModel,
    })
  }
  catch (err) {
    console.error('[translateService] Cache read error:', err)
  }

  const cachedText = cached?.translatedText.trim()
  if (cachedText) {
    return {
      translation: cachedText,
      cached: true,
    }
  }

  // 2. キャッシュが無ければ外部 AI プロバイダを遅延初期化して呼び出す
  // ※ API キー未設定エラー（500）を下の catch で 502 に潰さないよう try の直前で取得する
  const activeProvider
    = deps?.provider
      ?? (deps?.getProvider ? deps.getProvider() : createTranslationProvider())

  let translatedText: string
  try {
    const result = await activeProvider.translate({
      text: input.text,
      targetLang: input.lang,
    })
    const trimmed = result.translatedText?.trim()
    if (!trimmed) {
      throw new Error('AI translation provider returned an empty translation')
    }
    translatedText = trimmed
  }
  catch (err) {
    console.error('[translateService] AI provider error:', err)
    throw createError({
      statusCode: 502,
      statusMessage: 'Bad Gateway',
      message:
        'AI翻訳サービスとの通信に失敗しました。しばらくしてからお試しください',
    })
  }

  // 3. 翻訳結果を DB にキャッシュ保存（検索時と同じ activeModel で一貫させ、保存失敗はログに留める）
  try {
    await repository.save({
      sourceHash,
      targetLang: input.lang,
      model: activeModel,
      translatedText,
    })
  }
  catch (err) {
    console.error('[translateService] Cache save error:', err)
  }

  return {
    translation: translatedText,
    cached: false,
  }
}
