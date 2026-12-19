import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { MAX_EVENT_DESCRIPTION_LENGTH, MAX_EVENT_LOCATION_LENGTH, MAX_EVENT_TITLE_LENGTH } from '#shared/schemas/event'
import { MAX_TRANSLATE_TEXT_LENGTH } from '#shared/schemas/translate'
import {
  buildEventTranslationTargets,
  formatEventDate,
  formatEventTimeRange,
} from '../app/utils/eventDisplay'

describe('formatEventDate', () => {
  it('開催日を「月日（曜日）」にする', () => {
    assert.equal(formatEventDate('2026-12-11'), '12月11日（金）')
    assert.equal(formatEventDate('2027-02-03'), '2月3日（水）')
    assert.equal(formatEventDate('2027-01-27'), '1月27日（水）')
  })

  it('うるう日や年をまたぐ日付でも曜日がずれない', () => {
    assert.equal(formatEventDate('2028-02-29'), '2月29日（火）')
    assert.equal(formatEventDate('2026-12-31'), '12月31日（木）')
    assert.equal(formatEventDate('2027-01-01'), '1月1日（金）')
  })

  it('実行する環境の時間帯に左右されない（Date の時間帯の変換を使わない）', () => {
    const original = process.env.TZ
    try {
      for (const tz of ['UTC', 'Asia/Tokyo', 'America/Los_Angeles', 'Pacific/Kiritimati']) {
        process.env.TZ = tz
        assert.equal(formatEventDate('2027-02-03'), '2月3日（水）', tz)
      }
    }
    finally {
      if (original === undefined) delete process.env.TZ
      else process.env.TZ = original
    }
  })

  it('形式が違う文字列は、そのまま返す', () => {
    assert.equal(formatEventDate('2027/02/03'), '2027/02/03')
  })
})

describe('formatEventTimeRange', () => {
  it('時刻なし・開始のみ・開始と終了の 3 通りを出し分ける', () => {
    assert.equal(formatEventTimeRange(null, null), '')
    assert.equal(formatEventTimeRange('13:00', null), '13:00〜')
    assert.equal(formatEventTimeRange('13:00', '15:00'), '13:00〜15:00')
  })
})

describe('buildEventTranslationTargets', () => {
  it('値がある項目だけを、タイトル・場所・持ち物と詳しい内容の順に並べる', () => {
    assert.deepEqual(
      buildEventTranslationTargets({ title: '就職ガイダンス', location: '大講義室', description: '筆記用具\n学生証' }),
      [
        { field: 'title', text: '就職ガイダンス' },
        { field: 'location', text: '大講義室' },
        { field: 'description', text: '筆記用具\n学生証' },
      ],
    )
    assert.deepEqual(
      buildEventTranslationTargets({ title: '卒業式', location: null, description: null }),
      [{ field: 'title', text: '卒業式' }],
    )
  })

  it('空白だけの項目は送らない', () => {
    assert.deepEqual(
      buildEventTranslationTargets({ title: '卒業式', location: '  ', description: '\n' }),
      [{ field: 'title', text: '卒業式' }],
    )
  })

  it('どの項目も上限いっぱいでも、1 回に送る文章は翻訳の上限（2000 文字）を超えない', () => {
    const targets = buildEventTranslationTargets({
      title: 'あ'.repeat(MAX_EVENT_TITLE_LENGTH),
      location: 'い'.repeat(MAX_EVENT_LOCATION_LENGTH),
      description: 'う'.repeat(MAX_EVENT_DESCRIPTION_LENGTH),
    })
    assert.equal(targets.length, 3)
    for (const target of targets) {
      assert.ok(target.text.length <= MAX_TRANSLATE_TEXT_LENGTH, `${target.field}: ${target.text.length}`)
    }
  })
})
