# AI.app

（アプリの内容は未定）

## 概要
このリポジトリは、AI.app の開発用です。

## メンバー
- （追記予定）

## 使い方

本プロジェクトでは、パッケージマネージャを **`pnpm`**（ロックファイルは `pnpm-lock.yaml`）に統一しています。`npm` ではなく `pnpm` を使ってください。

### 前提環境
- Node.js（**v22.18 以上**）
  - `pnpm test` は Node.js 標準の TypeScript 実行（v22.18 で既定有効化）と `module.registerHooks` を利用しているため、**v22.18 以上**が必要です。現在のバージョンは `node -v` で確認できます。
- `pnpm`（未導入の場合は `npm install -g pnpm` などで導入してください）

### 初回セットアップ手順

1. **依存パッケージをインストールする**
   ```bash
   pnpm install
   ```

2. **環境変数ファイル（`.env`）を作成する**
   `.env.example` をコピーして `.env` を作成し、`NUXT_GEMINI_API_KEY` に API キーを設定します。
   ```bash
   # macOS / Linux
   cp .env.example .env

   # Windows (PowerShell)
   Copy-Item .env.example .env
   ```
   | 変数名 | 用途 | 既定値 |
   |---|---|---|
   | `NUXT_GEMINI_API_KEY` | Gemini API キー（Google AI Studio で発行） | （空文字・`.env` に設定） |
   | `NUXT_GEMINI_MODEL` | 使用する Gemini モデル | `gemini-3.5-flash-lite` |
   | `NUXT_TRANSLATION_PROVIDER` | 翻訳の提供元（`gemini` / `mock`） | （空文字＝`gemini`） |
   | `NUXT_DATABASE_URL` | ローカル SQLite ファイルパス | `file:./data/app.db` |

   > ※ `.env` は `.gitignore` で除外済みです。API キーをコミットしないよう注意してください。

   > API キーが無いときは `NUXT_TRANSLATION_PROVIDER=mock` にすると、Gemini を呼ばず仮の訳（`【仮訳:en】原文`）で画面を確かめられます。
   > 仮の訳はキャッシュ上も本物と別扱い（model 名 `mock`）です。**発表では使いません**（`gemini` か空に戻す）。

3. **ローカル DB（SQLite）を初期化する**
   ```bash
   pnpm db:push
   ```
   `data/app.db` にスキーマが反映されます（`data/*.db` は `.gitignore` で除外済みです）。

4. **開発サーバーを起動する**
   ```bash
   pnpm dev
   ```
   ブラウザで `http://localhost:3000` を開いて動作を確認してください。

### よく使うコマンド

| コマンド | 内容 |
|---|---|
| `pnpm dev` | 開発サーバーを起動 |
| `pnpm typecheck` | TypeScript の型チェックを実行 |
| `pnpm test` | ユニットテストを実行（Node.js v22.18 以上が必要） |
| `pnpm db:push` | `server/db/schema.ts` の定義をローカル SQLite へ反映 |
| `pnpm db:seed` | 初期データを投入（利用者 3 人。行事が 0 件のときは行事のサンプルも） |
| `pnpm db:studio` | Drizzle Studio を起動し、ブラウザから DB の中身を確認 |
| `pnpm build` | ビルドを実行 |

## 開発ルール
1. `main` には直接 push しません。
2. 作業は、`main` から新しいブランチを作って行います。
3. 作業が終わったら PR（確認依頼）を作り、メンバー1人以上が確認してから `main` に合体します。

### ブランチ名の決め方
| 種類 | 例 |
|---|---|
| 機能を作る | `feature/ログイン画面` |
| 不具合を直す | `fix/ボタンの色` |
| 文書・設定 | `docs/readme-update`、`chore/setup` |

### 守ること
- パスワード・APIキーなどの秘密情報は、絶対にコミットしません（`.env` は `.gitignore` で除外済み）。
- 作業前に `git pull` で最新を取り込みます。
