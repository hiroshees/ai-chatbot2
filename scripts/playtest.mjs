// 自動通しプレイ: 開発サーバーの /api/chat をブラウザと同じ形式で呼び、ランダムに選択肢を選んで結末まで遊ぶ。
// 使い方: pnpm dev を起動した状態で
//   node scripts/playtest.mjs <warrior|mage|priest> [乱数シード] [出力ディレクトリ]
// 各ターンの要約を標準出力に、全ログを <出力ディレクトリ>/playtest-<職業>-<シード>.json に書く。
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { readUIMessageStream } from 'ai';

const BASE_URL = process.env.PLAYTEST_URL ?? 'http://localhost:3000';
const MAX_REQUESTS = 45;
const MAX_RETRIES = 3;

// 初期ステータスは src/lib/game/world.ts と同じ値（スクリプトから TS を直接読めないため複製）
const JOBS = {
  warrior: { hp: 30, mp: 6, attack: 8, defense: 6 },
  mage: { hp: 18, mp: 20, attack: 3, defense: 3 },
  priest: { hp: 24, mp: 16, attack: 5, defense: 5 },
};

const job = process.argv[2] ?? 'warrior';
const seed = Number(process.argv[3] ?? 1);
const outDir = process.argv[4] ?? '.';
if (!JOBS[job]) throw new Error(`職業は ${Object.keys(JOBS).join(' / ')} のどれか: ${job}`);

/** 再現できるよう、シードつきの乱数で選択肢を選ぶ（mulberry32） */
function createRng(s) {
  let a = s >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** SSE（data: {...}）を UI メッセージのチャンクに変換する */
async function* sseChunks(body) {
  const reader = body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) return;
    buffer += value;
    let end;
    while ((end = buffer.indexOf('\n\n')) >= 0) {
      const event = buffer.slice(0, end);
      buffer = buffer.slice(end + 2);
      for (const line of event.split('\n')) {
        if (line.startsWith('data: ') && line !== 'data: [DONE]') yield JSON.parse(line.slice(6));
      }
    }
  }
}

/** 1ターン分のリクエスト。完成したアシスタントのメッセージとストリーム中のエラーを返す */
async function playTurn(messages, state) {
  const res = await fetch(`${BASE_URL}/api/chat`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ messages, state }),
  });
  if (!res.ok) return { httpError: `${res.status} ${await res.text()}` };

  const errors = [];
  let message;
  const stream = ReadableStream.from(sseChunks(res.body));
  for await (const m of readUIMessageStream({ stream, onError: (e) => errors.push(String(e)) })) {
    message = m;
  }
  return { message, errors };
}

function summarize(message) {
  const tools = [];
  const failures = [];
  let narration = '';
  let choices = [];
  for (const part of message.parts) {
    if (part.type === 'text') narration += part.text;
    if (!part.type.startsWith('tool-')) continue;
    const name = part.type.slice(5);
    tools.push(name);
    if (part.state === 'output-available' && part.output?.ok === false) {
      failures.push(`${name}: ${part.output.error}`);
    }
    if (part.state === 'output-error') failures.push(`${name}: ${part.errorText}`);
    if (name === 'presentChoices' && part.output?.ok) choices = part.output.choices;
  }
  return { tools, failures, narration, choices };
}

const rng = createRng(seed);
let state = {
  name: 'テスト',
  job,
  ...JOBS[job],
  maxHp: JOBS[job].hp,
  maxMp: JOBS[job].mp,
  gold: 50,
  items: [{ id: 'healingLeaf', count: 2 }],
  turn: 1,
  status: 'playing',
  battle: null,
  flags: { spareGald: false, passedTrial: false },
};
const messages = [];
const log = [];
let next = '冒険を始める';
let requests = 0;

while (state.status === 'playing' && requests < MAX_REQUESTS) {
  const userMessage = { id: `u${requests}`, role: 'user', parts: [{ type: 'text', text: next }] };
  let result;
  // レート制限・一時エラー・途中で止まったターンは、同じ状態から再送する
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    requests++;
    result = await playTurn([...messages, userMessage], state);
    const complete = result.message?.metadata?.turnComplete;
    if (!result.httpError && result.errors.length === 0 && complete) break;
    console.log(
      `  ! 再送 ${attempt + 1}: ${result.httpError ?? result.errors.join(' / ') ?? 'ターン未完了'}`,
    );
    if (attempt === MAX_RETRIES) break;
    await sleep(result.httpError?.startsWith('429') ? 30_000 : 3_000);
  }
  if (!result.message?.metadata) {
    console.log('  × このターンを完了できずに中断');
    break;
  }

  const before = state;
  state = result.message.metadata.state;
  messages.push(userMessage, result.message);
  const s = summarize(result.message);
  log.push({ turn: before.turn, choice: next, before, after: state, ...s });

  const battle = state.battle
    ? ` 戦闘:${state.battle.enemyId}(${state.battle.successes}/${state.battle.required})`
    : '';
  console.log(
    `T${String(before.turn).padStart(2)} HP${state.hp}/${state.maxHp} MP${state.mp} ${state.gold}G${battle} | ${s.tools.join('>')} | 描写${s.narration.length}字` +
      (s.failures.length ? `\n     失敗: ${s.failures.join(' / ')}` : ''),
  );

  if (s.choices.length === 0) break;
  next = s.choices[Math.floor(rng() * s.choices.length)];
  console.log(`     → ${next}`);
}

const result = {
  job,
  seed,
  ending: state.status,
  turns: state.turn,
  requests,
  flags: state.flags,
  finalState: state,
  log,
};
mkdirSync(outDir, { recursive: true });
const file = path.join(outDir, `playtest-${job}-${seed}.json`);
writeFileSync(file, JSON.stringify(result, null, 2));
console.log(
  `\n結末: ${state.status} / ${state.turn} ターン / リクエスト ${requests} 回 / フラグ ${JSON.stringify(state.flags)}`,
);
console.log(`ログ: ${file}`);
