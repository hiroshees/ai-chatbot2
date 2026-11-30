# AI TRPG チャットボット（個人用）

Gemini がゲームマスター（GM）を務める、王道 JRPG 風ファンタジーの短編テキストアドベンチャー。
自分だけがローカルで遊ぶ Web アプリ。

## 概要

| 項目 | 内容 |
| --- | --- |
| 用途 | エンタメ（1人用 TRPG・物語ゲーム） |
| 利用者 | 自分のみ（認証なし） |
| 実行環境 | ローカルのみ（`pnpm dev`）。デプロイはしない |
| LLM | Google Gemini API・Flash 系モデル |
| 入力方式 | **選択肢のみ**（ゲーム中の自由入力なし） |
| 1プレイ | 短編（15〜30ターン）でクリア or ゲームオーバー |
| 保存 | ブラウザ（localStorage）にオートセーブ。1プレイ分のみ |

## 技術スタック

- Next.js（App Router）+ TypeScript
- Vercel AI SDK（`ai`, `@ai-sdk/react`）+ `@ai-sdk/google`（Gemini に直接接続）
  - Vercel へのデプロイとは無関係。ツール呼び出しのループとストリーミング UI（`useChat`）を自前実装しないために採用
- Tailwind CSS
- Zod（ツール引数・ゲーム状態のスキーマ）
- Vitest（単体・コンポーネント・Storybook のテスト）+ `@vitest/coverage-v8`、Testing Library + jsdom
- Storybook 10（`@storybook/nextjs-vite` + `@storybook/addon-vitest`）、Playwright（E2E）
- パッケージマネージャーは `pnpm`。Node.js 22 以上（AI SDK 7 の要件）

### 実装時の注意

- AI SDK・Next.js の API は記憶に頼らず、`node_modules/ai/docs/` と `node_modules/next/dist/docs/` を確認してから書く
- `export const runtime = 'edge'` は使わない（Node.js ランタイムでストリーミング可能）
- 依存パッケージを上記以外に追加する場合は事前に確認する

## 環境変数（`.env.local`、コミットしない）

```
GOOGLE_GENERATIVE_AI_API_KEY=   # Gemini API キー
GEMINI_MODEL=                   # 使用する Flash 系モデルID（実装時に最新のIDを確認して設定）
```

- API キーはサーバー側（Route Handler）でのみ使用し、クライアントに露出させない
- `.env.example` にキー名だけ記載する

## ゲーム仕様

### 世界観

- 王道 JRPG 風のファンタジー（勇者・魔王・王国・村・ダンジョン・モンスター）
- 明るく親しみやすいトーン。ターン制の戦闘、宿屋での回復、ゴールドでの買い物など定番要素を含む
- **固有名詞（国名・地名・人物名・呪文名・モンスター名）はすべてオリジナル**にする。既存作品の名称・キャラクター・呪文・音楽などは使わない
- 世界設定の詳細（地名・人物・職業・判定/戦闘ルール・モンスター・アイテム・進行）は `docs/world.md` を正とする
- 実装では `src/lib/game/world.ts` に定数として定義し、システムプロンプトに埋め込む

### ゲームの流れ

1. タイトル画面：「はじめから」「つづきから」（オートセーブがある場合のみ有効）
2. キャラクター作成：名前（テキスト入力はここだけ）と職業を選ぶ
   - 職業: 戦士 / 魔法使い / 僧侶（初期ステータスはコードで定義）
3. 冒険：GM の描写 → 選択肢（2〜4個）をボタンで選ぶ → 次の描写…を繰り返す
4. 終了：クリア or ゲームオーバーのエンディングを表示し、タイトルへ戻る

### ステータス（コードで管理し、AI に数値を捏造させない）

- `hp / maxHp`, `mp / maxMp`, `attack`, `defense`, `gold`, `items`（名前と個数）, `turn`
- 状態の変更は必ずツール経由で行い、純粋関数で計算する（例: `applyEffect(state, effect)`）
- HP が 0 になったらコード側でゲームオーバーを確定する
- 値の範囲チェック（HP は 0〜maxHp、ゴールド・個数は 0 未満にならない等）をコード側で保証する

### AI のツール（Function Calling）

| ツール | 役割 |
| --- | --- |
| `startBattle` | 戦闘を開始する。敵 ID から必要成功回数・逃走可否をコードで決め、`battle` 状態に記録する |
| `rollCheck` | 判定ダイス。`1d20 + 修正値` を目標値と比較し、出目と成否を返す（乱数・修正値はコードで計算。戦闘中は撃破・被ダメージもコードで判定） |
| `updateStatus` | HP/MP/ゴールド/アイテムの増減と物語フラグの設定、アイテム使用・回復の技・買い物・宿屋、撃破せずに戦闘を終える（`endBattle`）。適用後の状態を返す |
| `presentChoices` | そのターンの選択肢（2〜4個）を提示する。**毎ターン最後に必ず1回呼ぶ** |
| `endGame` | クリア / ゲームオーバーでゲームを終了する |

### ターン数の制御

- 1プレイの目安は 15〜30 ターン。現在ターン数をシステムプロンプトに渡す
- 20ターン目以降はクライマックス（ボス戦）へ向かうよう指示する
- 30ターン目で強制的に結末へ向かわせ、`endGame` を呼ばせる

### セーブ

- 各ターン終了時に、ゲーム状態・会話履歴を localStorage にオートセーブ
- 保存データにはスキーマバージョンを持たせ、読み込み時に Zod で検証する（不正・旧形式なら破棄して「はじめから」）
- 「はじめから」で既存セーブを上書きする（確認ダイアログを出す）

## 画面・UI

- GM の描写はストリーミングで表示する
- 画面構成: メインに物語ログ、サイドまたは上部にステータス（HP/MP バー、ゴールド、所持品）
- ダイス判定は結果（出目・目標値・成否）を物語ログ内に見やすく表示する
- 選択肢ボタンはストリーミング完了後に表示し、生成中は押せないようにする
- API エラー時はエラーメッセージと「再試行」ボタンを表示する
- スマホ幅でも崩れないレスポンシブ（ローカル利用だがブラウザ幅は可変）

## ディレクトリ構成（予定）

```
src/
  app/
    page.tsx                 # タイトル / キャラ作成 / 冒険画面
    api/chat/route.ts        # Gemini 呼び出し（streamText + tools）
  components/                # UI コンポーネント（GameApp / Adventure / StoryLog / DiceCard / StatusPanel など）
  lib/
    game/
      world.ts               # 世界設定（固有名詞・地名など）
      state.ts               # GameState の型と Zod スキーマ、初期ステータス
      effects.ts             # applyEffect などの純粋関数
      dice.ts                # ダイス（乱数を注入可能にしてテストする）
      battle.ts              # 戦闘（開始・撃破判定・被ダメージ・逃走）
      skills.ts              # 技・魔法（MP 消費・判定ボーナス）
      turn.ts                # ターン制御（クライマックス・強制終幕の指示）
      prompt.ts              # システムプロンプト生成
      session.ts             # 1ターン分の進行（AI ツールの処理本体）
    ai/
      tools.ts               # AI SDK のツール定義とメッセージの型
      turn-control.ts        # ターン終了の判定（描写なしの選択肢を防ぐ）
      errors.ts              # API エラーを表示用の文面に変換
    storage.ts               # localStorage の読み書き
    chat-view.ts             # 会話履歴から表示用の状態・選択肢を求める
```

## テスト方針

- `src/lib/game/` の純粋関数は Vitest で単体テストを書く（ダイス、状態変更、境界値、ゲームオーバー判定、セーブデータ検証）
- ダイスは乱数生成関数を引数で注入し、テストで出目を固定する（本番コードにテスト用分岐を入れない）
- Gemini API はテストで実際に呼ばない。ルートハンドラのテストが必要な場合はモデル部分のみモックする
- テストは4種類。カバレッジ（`src/` 全体）は 90% 以上を保つ（`vitest.config.mts` の閾値で検査）
  | 種類 | 場所 | 実行環境 |
  | --- | --- | --- |
  | 単体（`unit`） | `src/**/*.test.ts` | Vitest・Node |
  | コンポーネント（`component`） | `src/**/*.test.tsx` | Vitest・jsdom + Testing Library |
  | Storybook（`storybook`） | `src/**/*.stories.tsx` の play 関数 | Vitest・実ブラウザ（Chromium） |
  | E2E | `e2e/*.spec.ts` | Playwright（デスクトップ・スマホ） |
- 画面のテストでは `/api/chat` の応答を `src/test/chat-stream.ts` で組み立てて差し替える（fetch / page.route）

## コマンド

```bash
pnpm dev        # 開発サーバー起動（http://localhost:3000）
pnpm test            # Vitest（unit / component / storybook）をすべて実行
pnpm test:unit       # unit と component だけ（速い）
pnpm test:storybook  # Storybook の stories を実ブラウザで実行
pnpm test:e2e        # Playwright の E2E（開発サーバーが動いていれば再利用）
pnpm coverage        # カバレッジ計測（90% 未満なら失敗）
pnpm storybook       # Storybook を起動（http://localhost:6006）
pnpm lint       # ESLint
pnpm build      # 本番ビルド（型チェック込み）
```

## コーディング規約

- セミコロンあり、シングルクォート、インデント2スペース
- 重要なロジック（ゲームルール、ターン制御、状態検証）には日本語で簡潔にコメントを書く
- コミットは Conventional Commits 形式・日本語、1コミット1目的
