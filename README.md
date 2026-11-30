# 黒霧と暁の宝珠（AI TRPG）

Gemini がゲームマスター（GM）を務める、王道 JRPG 風の短編テキストアドベンチャー。
選択肢を選ぶだけで、15〜30 ターンほどで結末（クリア / ゲームオーバー）までたどり着きます。ローカルで1人で遊ぶためのアプリです。

- 数値（HP・MP・ゴールド・ダイスの出目・戦闘の勝敗）はすべてコードが計算し、AI には語りと展開だけを任せます
- 進行はブラウザ（localStorage）に毎ターン自動で保存され、「つづきから」で再開できます

## 必要なもの

- Node.js 22 以上
- pnpm
- Google Gemini API キー（[Google AI Studio](https://aistudio.google.com/apikey) で取得）

## セットアップ

```bash
pnpm install
cp .env.example .env.local
```

`.env.local` に API キーとモデル ID を書きます。

```
GOOGLE_GENERATIVE_AI_API_KEY=取得した API キー
GEMINI_MODEL=gemini-3.8-flash
```

- `GEMINI_MODEL` には `models/` を付けずにモデル ID だけを書きます（Flash 系を想定）
- 使えるモデルは次のコマンドで確認できます

  ```bash
  set -a; . ./.env.local; set +a
  curl -s "https://generativelanguage.googleapis.com/v1beta/models?key=$GOOGLE_GENERATIVE_AI_API_KEY&pageSize=200" | grep -o '"name": "models/gemini-[^"]*flash[^"]*"'
  ```

## 遊び方

```bash
pnpm dev
```

http://localhost:3000 を開き、「はじめから」→ 名前と職業（戦士 / 魔法使い / 僧侶）を選んで冒険に出ます。

## コマンド

| コマンド | 内容 |
| --- | --- |
| `pnpm dev` | 開発サーバーを起動 |
| `pnpm test` | Vitest のテストをすべて実行（単体・コンポーネント・Storybook） |
| `pnpm test:unit` | 単体・コンポーネントのテストだけ実行 |
| `pnpm test:e2e` | Playwright の E2E テスト（初回は `pnpm exec playwright install chromium` が必要） |
| `pnpm coverage` | カバレッジ計測（90% 未満なら失敗） |
| `pnpm storybook` | Storybook を起動（http://localhost:6006） |
| `pnpm lint` | ESLint |
| `pnpm format` / `pnpm format:check` | Prettier で整形 / 整形の確認 |
| `pnpm build` | 本番ビルド（型チェック込み） |

### 自動通しプレイ

開発サーバーを起動した状態で、選択肢をランダムに選んで結末まで自動で遊び、各ターンの数値と GM のツール利用を記録します（Gemini を実際に呼びます）。

```bash
node scripts/playtest.mjs <warrior|mage|priest> [乱数シード] [出力ディレクトリ]
```

## 構成

| 場所 | 内容 |
| --- | --- |
| `docs/world.md` | 世界設定・ルール・数値の正本 |
| `src/lib/game/` | ゲームルールの純粋関数（世界設定・状態・ダイス・戦闘・技・ターン・プロンプト・1ターンの進行） |
| `src/lib/ai/` | AI SDK のツール定義・ターン終了の判定・エラー文 |
| `src/app/api/chat/route.ts` | Gemini を呼ぶ API ルート（1リクエスト = 1ターン） |
| `src/components/` | 画面（タイトル・キャラ作成・冒険） |
| `src/lib/storage.ts` | セーブ・ロード |

開発の方針や仕様の詳細は `CLAUDE.md` を参照してください。
