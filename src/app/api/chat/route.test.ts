import { APICallError } from 'ai';
import { MockLanguageModelV4, convertArrayToReadableStream } from 'ai/test';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createInitialState } from '@/lib/game/state';
import type { GameState } from '@/lib/game/state';

// Gemini は呼ばない。プロバイダが返すモデルだけをテスト用のモデルに差し替える
const mocks = vi.hoisted(() => ({ model: undefined as unknown }));
vi.mock('@ai-sdk/google', () => ({ google: () => mocks.model }));

const { POST } = await import('./route');

const usage = {
  inputTokens: { total: 10, noCache: 10, cacheRead: undefined, cacheWrite: undefined },
  outputTokens: { total: 5, text: 5, reasoning: undefined },
};

/** モデルの1ステップ分の出力（描写とツール呼び出し） */
type Step = { text?: string; toolCalls?: Array<{ toolName: string; input: unknown }> };

function streamOf(step: Step) {
  const chunks: unknown[] = [];
  if (step.text) {
    chunks.push(
      { type: 'text-start', id: 't' },
      { type: 'text-delta', id: 't', delta: step.text },
      { type: 'text-end', id: 't' },
    );
  }
  (step.toolCalls ?? []).forEach((call, i) => {
    chunks.push({
      type: 'tool-call',
      toolCallId: `call-${i}`,
      toolName: call.toolName,
      input: JSON.stringify(call.input),
    });
  });
  chunks.push({
    type: 'finish',
    finishReason: { unified: step.toolCalls?.length ? 'tool-calls' : 'stop', raw: undefined },
    usage,
  });
  return convertArrayToReadableStream(chunks as never[]);
}

/** ステップごとに決まった出力を返すモデル。呼ばれたときの引数も記録する */
function scriptedModel(steps: Step[]) {
  const calls: Array<{ toolChoice?: { type: string } }> = [];
  const model = new MockLanguageModelV4({
    doStream: async (options) => {
      calls.push({ toolChoice: options.toolChoice as { type: string } | undefined });
      const step = steps[calls.length - 1] ?? { text: '（予備）' };
      return { stream: streamOf(step) };
    },
  });
  return { model, calls };
}

const userMessage = { id: 'u1', role: 'user', parts: [{ type: 'text', text: '冒険を始める' }] };
const initial = createInitialState('アレン', 'warrior');

const post = (body: unknown) =>
  POST(
    new Request('http://localhost/api/chat', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    }),
  );

/** SSE の応答を読み、チャンクの配列にする */
async function readChunks(res: Response) {
  const text = await res.text();
  return text
    .split('\n')
    .filter((line) => line.startsWith('data: {'))
    .map((line) => JSON.parse(line.slice(6)) as Record<string, unknown>);
}

const textOf = (chunks: Array<Record<string, unknown>>) =>
  chunks
    .filter((c) => c.type === 'text-delta')
    .map((c) => c.delta)
    .join('');

const metadataOf = (chunks: Array<Record<string, unknown>>) =>
  chunks.find((c) => c.type === 'finish')?.messageMetadata as
    { state: GameState; turnComplete: boolean } | undefined;

beforeEach(() => {
  vi.stubEnv('GOOGLE_GENERATIVE_AI_API_KEY', 'test-key');
  vi.stubEnv('GEMINI_MODEL', 'test-model');
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('POST /api/chat: リクエストの検証', () => {
  it('API キーかモデル ID が未設定なら 500', async () => {
    vi.stubEnv('GEMINI_MODEL', '');
    const res = await post({ messages: [userMessage], state: initial });
    expect(res.status).toBe(500);
    expect((await res.json()).error).toContain('.env.local');
  });

  it('JSON として読めなければ 400', async () => {
    const res = await post('{broken');
    expect(res.status).toBe(400);
  });

  it('状態がスキーマに合わなければ 400', async () => {
    const res = await post({ messages: [userMessage], state: { ...initial, hp: 999 } });
    expect(res.status).toBe(400);
  });

  it('会話履歴が空なら 400', async () => {
    const res = await post({ messages: [], state: initial });
    expect(res.status).toBe(400);
  });

  it('終了済みのゲームなら 400', async () => {
    const res = await post({
      messages: [userMessage],
      state: { ...initial, hp: 0, status: 'gameover' },
    });
    expect(res.status).toBe(400);
    expect((await res.json()).error).toContain('終了');
  });

  it('会話履歴の形が不正なら 400', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const res = await post({ messages: [{ id: 'x', role: 'user' }], state: initial });
    expect(res.status).toBe(400);
    expect((await res.json()).error).toContain('会話履歴');
  });
});

describe('POST /api/chat: 1ターンの進行', () => {
  it('描写と選択肢が出たらターン終了。ターン数を進めた状態をメタデータで返す', async () => {
    const { model, calls } = scriptedModel([
      {
        text: 'ハルナ村の朝。',
        toolCalls: [{ toolName: 'presentChoices', input: { choices: ['森へ', '村へ'] } }],
      },
    ]);
    mocks.model = model;

    const chunks = await readChunks(await post({ messages: [userMessage], state: initial }));
    expect(textOf(chunks)).toBe('ハルナ村の朝。');
    expect(metadataOf(chunks)).toMatchObject({ turnComplete: true, state: { turn: 2 } });
    expect(calls).toHaveLength(1);
  });

  it('描写なしで選択肢を出したら、ツールを使えなくしてもう1ステップ描写を書かせる', async () => {
    const { model, calls } = scriptedModel([
      { toolCalls: [{ toolName: 'presentChoices', input: { choices: ['A', 'B'] } }] },
      { text: '森の奥へ道が続いている。' },
    ]);
    mocks.model = model;

    const chunks = await readChunks(await post({ messages: [userMessage], state: initial }));
    expect(calls).toHaveLength(2);
    expect(calls[1].toolChoice?.type).toBe('none');
    expect(textOf(chunks)).toBe('森の奥へ道が続いている。');
    expect(metadataOf(chunks)?.turnComplete).toBe(true);
  });

  it('ツールの結果（戦闘開始）を反映した状態を返す', async () => {
    const { model } = scriptedModel([
      { toolCalls: [{ toolName: 'startBattle', input: { enemyId: 'moleBeast' } }] },
      {
        text: 'モリモグラが飛び出した！',
        toolCalls: [{ toolName: 'presentChoices', input: { choices: ['戦う', '逃げる'] } }],
      },
    ]);
    mocks.model = model;

    const chunks = await readChunks(await post({ messages: [userMessage], state: initial }));
    expect(metadataOf(chunks)?.state.battle).toMatchObject({ enemyId: 'moleBeast', required: 1 });
  });

  it('選択肢を出さずに終わったら、ターンを進めず未完了として返す', async () => {
    const { model } = scriptedModel([{ text: '……' }]);
    mocks.model = model;

    const chunks = await readChunks(await post({ messages: [userMessage], state: initial }));
    expect(metadataOf(chunks)).toMatchObject({ turnComplete: false, state: { turn: 1 } });
  });
});

describe('POST /api/chat: モデルのエラー', () => {
  it('API キーが無効（401）なら、ストリームに日本語の案内を流す', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    mocks.model = new MockLanguageModelV4({
      doStream: async () => {
        throw new APICallError({
          message: 'unauthorized',
          url: 'https://example.invalid',
          requestBodyValues: {},
          statusCode: 401,
          isRetryable: false,
        });
      },
    });

    const chunks = await readChunks(await post({ messages: [userMessage], state: initial }));
    const error = chunks.find((c) => c.type === 'error');
    expect(error?.errorText).toContain('API キー');
  });
});
