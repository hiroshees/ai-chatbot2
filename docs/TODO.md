# 実装計画 TODO

`CLAUDE.md`（仕様）と `docs/world.md`（世界設定）をもとにした実装順のチェックリスト。
各フェーズの終わりに `pnpm test` / `pnpm lint` / `pnpm build` が通る状態でコミットする（1コミット1目的）。

## 設計の決定事項

1. **戦闘**: `GameState.battle` で敵への成功回数を持ち、撃破はコードで判定する。AI の文脈には任せない
2. **物語フラグ**: `GameState.flags` で持つ。ガルドを見逃したか（`spareGald`）、ザイラスの試練に成功したか（`passedTrial`）
3. **技・魔法**: MP 消費と判定ボーナスはコード側で処理する。AI は技名を渡すだけ

4. **ツール**: 戦闘開始用に `startBattle` ツールを追加する。フラグは `updateStatus` の引数で立てる（`CLAUDE.md` のツール表に反映済み）

- [x] 使用する Gemini Flash 系モデルの ID を確認し、`.env.local` に設定する

## フェーズ0: プロジェクトの土台

- [x] `create-next-app` で Next.js（App Router・TypeScript・Tailwind・ESLint・`src/`）を作る（`pnpm`）
- [x] 依存を追加する: `ai`, `@ai-sdk/react`, `@ai-sdk/google`, `zod`
- [x] 開発依存を追加する: `vitest`, `prettier`, `eslint-config-prettier`
- [x] `package.json` に `test` スクリプトを追加し、`engines.node >= 22` を指定する
- [x] `.env.example` を作る（`GOOGLE_GENERATIVE_AI_API_KEY`, `GEMINI_MODEL`）。`.gitignore` に `.env*.local` が入っているか確認する
- [x] Prettier/ESLint の設定をそろえる（セミコロンあり・シングルクォート・2スペース）
- [x] `node_modules/ai/docs/` と `node_modules/next/dist/docs/` を読み、`streamText`・`tool`・`useChat`・Route Handler の現行 API を確認する

## フェーズ1: ゲームロジック（純粋関数 + Vitest）

テストを先に書いてから実装する（Red → Green → Refactor）。

### `src/lib/game/world.ts`
- [x] 舞台・人物・職業・技・モンスター・アイテム・宿屋・ターン配分を定数として定義する（`docs/world.md` が正）

### `src/lib/game/state.ts`
- [x] `GameState` の Zod スキーマと型（name, job, hp/maxHp, mp/maxMp, attack, defense, gold, items, turn, status, battle, flags）
  - `battle: { enemyId, successes, required, fleeable, shielded } | null`（`shielded` はフロストウォールの効果）
  - `flags: { spareGald: boolean, passedTrial: boolean }`（キーは固定し、Zod の enum で未知のフラグを拒否する）
- [x] `createInitialState(name, job)`（職業別の初期ステータスと癒やしの葉 ×2、`battle: null`、フラグはすべて false）
- [x] テスト: 3職業の初期値、不正な職業・空の名前を拒否する、未知のフラグを拒否する

### `src/lib/game/skills.ts`（技・魔法）
- [x] `castSkill(state, skillId)`（`use〜` は React Hooks の lint 規則に引っかかるため改名。敵の系統は `state.battle` から引く） → MP を消費した状態と判定ボーナスを返す
  - 自分の職業の技でなければエラー、MP が足りなければエラー（状態は変えない）
  - 敵の系統によるボーナスを加える（ブレイズは霧系に +8、退魔の光は闇系に +8、それ以外は +5）
  - 癒やしの祈りは HP を 12 回復（判定なし）、フロストウォールは `battle.shielded = true`
- [x] テスト: MP がちょうど足りる／1足りない、他職業の技、系統ボーナスの有無、戦闘外でフロストウォールを使う

### `src/lib/game/battle.ts`（戦闘）
- [x] `startBattle(state, enemyId)`: `world.ts` から必要成功回数を引く。ボス戦は逃走不可にする
  - ラスボスの必要成功回数: 基本は 4。`passedTrial` なら 3、`spareGald` ならさらに −1（下限 1）
- [x] `resolveAttack(state, checkResult)`: 成功なら `successes + 1` して、規定数に達したら撃破して報酬ゴールドを加える。失敗なら `max(1, 敵の攻撃力 - 防御)` のダメージを受ける（`shielded` のときは 0 にして解除）
- [x] ラスボスを撃破したら `status: 'cleared'` をコード側で確定する
- [x] `flee(state, { type: 'check', success } | { type: 'smokeBomb' })`: 逃げられない戦闘ではエラー。煙玉は確実に成功し、1個消費する
- [x] 戦闘中でないのに攻撃・逃走しようとしたらエラー
- [x] テスト: 撃破の境界（required − 1 / required）、ダメージの下限 1、シールドで 0、ボスから逃げる、フラグの組み合わせごとのラスボスの必要回数

### `src/lib/game/dice.ts`
- [x] `rollD20(rng)` と `rollCheck({ modifier, target }, rng)` → `{ roll, modifier, total, target, success, critical, fumble }`
- [x] テスト: 出目1は必ず失敗、出目20は必ず成功、total と target が同じなら成功（境界値）、1つ足りなければ失敗

### `src/lib/game/effects.ts`
- [x] `applyEffect(state, effect)`（HP/MP/ゴールド/アイテムの増減、フラグの設定）
- [x] 範囲の保証: HP・MP は 0〜最大値、ゴールド・個数は 0 未満にならない、個数が 0 になったアイテムは消す
- [x] 買い物: ゴールドが足りないときはエラーを返す（勝手に 0 にしない）
- [x] `isGameOver(state)`: HP が 0 ならゲームオーバー
- [x] `consumeItem`（回復アイテムを使う）・`buyItem`（値切りで2割引き）・`restAtInn`（宿屋）。価格や回復量を AI に決めさせないため追加
- [x] 失敗しうる変更は例外ではなく `Result`（`{ ok, value } | { ok, error }`）で返し、ツールがエラー文を AI に返せるようにする
- [x] テスト: 境界値（最大値を超える回復、0 を下回るダメージ、ちょうど 0、持っていないアイテムを使う）

### `src/lib/game/turn.ts`（ターン制御）
- [x] `advanceTurn(state)` と、ターン数から GM への指示（通常 / 20ターン以降はクライマックス / 30ターンで強制終幕）を返す関数
- [x] テスト: 19・20・29・30ターン目の境界

### `src/lib/game/prompt.ts`
- [x] 世界設定・GM の語りのルール・現在の状態・ターン指示を組み込んだシステムプロンプトを生成する
- [x] テスト: 現在のステータスとターン指示が含まれること、20/30ターン目で指示が変わること

## フェーズ2: AI ルート（`src/app/api/chat/route.ts`）

- [x] `streamText` + `@ai-sdk/google` で Gemini を呼ぶ（モデル ID は `GEMINI_MODEL` から読む。Node.js ランタイム）
- [x] ツールを定義する（引数は Zod で検証し、計算は純粋関数に任せる）
  - [x] `startBattle`: 敵 ID を受け取って `battle` を開始し、敵の情報（名前・必要成功回数・逃走可否）を返す。戦闘中に呼ばれたらエラー
  - [x] `rollCheck`: 乱数はサーバー側で生成し、出目と成否を返す。引数は `{ purpose: attack | flee | other, kind, difficulty, skillId?, reason }`
    - 修正値はコードが計算する（職業の得意判定 + 技のボーナス）。AI に数値を渡させない
    - 戦闘中の攻撃判定なら `resolveAttack` を続けて適用し、撃破や被ダメージの結果も返す
  - [x] `updateStatus`: `action`（adjust / useItem / useSkill / buy / rest）で処理を分ける。adjust の増減幅には上限を設ける（HP ±15・MP ±10・ゴールド ±100・アイテム ±3）
  - [x] `presentChoices`: 2〜4個の選択肢を受け取る（クライアントでボタンとして描画する）
  - [x] `endGame`: クリア / ゲームオーバーで終了する
- [x] 状態の受け渡し: クライアントが `GameState` を送り、サーバーで Zod 検証してからツールに使う
- [x] ツールは同じ状態を書き換えるので `toolCallConcurrency: 1` で直列に実行する
- [x] ターン終了時の状態（ターン数を進めた後）と `turnComplete` をメッセージのメタデータで返す
- [x] ループ制御: `presentChoices` か `endGame` を呼び、かつ描写があればターン終了（上限 8 ステップ）。描写なしで選択肢を出したら、ツールなしで描写だけ書かせる追加ステップを入れる
- [x] エラー時（API キーなし・レート制限など）に適切なステータスとメッセージを返す
- [x] ツールの処理本体は `src/lib/game/session.ts` に置いて単体テストし、ルートは実際の Gemini で動作確認する（モデルをモックしたルートのテストは見送り）

## フェーズ3: 保存（`src/lib/storage.ts`）

- [x] セーブデータのスキーマ（`version`, `state`, `messages`, `savedAt`）を Zod で定義する
- [x] `saveGame` / `loadGame` / `clearSave` / `hasSave`（書き込み失敗は例外にせず false を返す）
- [x] 読み込み時に検証し、不正なデータ・古い形式・終了済みのゲームなら破棄して `null` を返す
- [x] テスト: 正常に保存・復元できる、壊れた JSON、バージョン違い、必須項目の欠落（localStorage はテスト用の実装を注入する）

## フェーズ4: UI（`src/app/page.tsx` + `src/components/`）

- [x] 画面の状態遷移: タイトル → キャラ作成 → 冒険 → エンディング → タイトル
- [x] タイトル画面: 「はじめから」「つづきから」（セーブがあるときだけ押せる）。上書き時は確認ダイアログを出す
- [x] キャラ作成: 名前の入力（必須・長さ制限）と職業選び（初期ステータスを見せる）
- [x] 冒険画面
  - [x] 物語ログ（`useChat` でストリーミング表示し、新しいメッセージまで自動でスクロールする）
  - [x] ダイス判定カード（出目・修正値・目標値・成否、会心・痛恨を強調）
  - [x] ステータスパネル（HP/MP バー、ゴールド、所持品、ターン数）
  - [x] 戦闘中は敵の名前と撃破までの進み具合（例: ●●○）を表示する
  - [x] 選択肢ボタン（ストリーミング完了後に表示し、生成中は押せない）
    - 選択肢は最後の `presentChoices` の出力から作る。描写より前に届くこともあるので、表示は常に描写の後ろにする
    - ステータスはアシスタントのメッセージの `metadata.state` で更新する。`turnComplete` が false なら再試行を促す
  - [x] エラー表示と「再試行」ボタン
- [x] エンディング（クリア / ゲームオーバー）→ タイトルへ戻る。セーブを消す（別画面にせず、最後の描写の下にエンディング枠を出す）
- [x] 各ターン終了時にオートセーブする
- [x] レスポンシブ（スマホ幅ではステータスを上部に、広い画面ではサイドに）
- [x] 表示用の状態・選択肢・リクエストに添える状態は `src/lib/chat-view.ts` の純粋関数で求めてテストする（再試行はターン開始時の状態からやり直す）
- [x] 開発時の StrictMode で初回の自動送信が中断されないよう、送信をタイマーで遅らせてクリーンアップで取り消す
- [x] ブラウザで通し確認: キャラ作成の入力チェック、戦闘とダイス表示、リロード後の「つづきから」、エラーからの再試行、ゲームオーバー、スマホ幅

## フェーズ5: 通しプレイと調整

- [x] 3職業それぞれで最後まで遊び、クリアとゲームオーバーの両方を確認する（`scripts/playtest.mjs` で自動通しプレイ。戦士・僧侶はクリア、魔法使いはゲームオーバー。ブラウザでのクリア表示も確認済み）
- [x] 15〜30ターンに収まるか、20ターン以降にボス戦へ向かうか、30ターンで終わるか確認する（通しプレイは24〜27ターンで決着し、城への到着は19〜25ターン目。30ターン目の強制終幕は、フェーズ4のブラウザ確認で30ターン目の状態から始め、すぐ最終決戦に移ることを確認）
- [x] GM が文章だけで数値を変えていないか、既存作品の固有名詞が出ていないか確認する（描写中の HP・所持金・価格はすべて実際の値と一致。固有名詞はオリジナルのみ）
- [x] 難易度（目標値・ダメージ・価格）を調整し、`docs/world.md` に反映する（通しプレイの結果を踏まえ、数値は現状維持と判断。魔王戦の勝率は概算で5割前後）
- [x] リロードした後に「つづきから」で正しく再開できるか確認する（フェーズ4のブラウザ確認で実施）
- [x] `README.md` にセットアップ手順（`.env.local` の設定、`pnpm dev`）を書く
- [x] 通しプレイで見つかった問題を修正: ボス戦の途中で場面が進み物語と状態が食い違う（`endBattle` を追加）、低 HP のまま回復の機会なく最終決戦に入る（回復・準備の選択肢を出す指示を追加）
