// テスト用: /api/chat が返す UI メッセージストリーム（SSE）を組み立てる。
// Gemini を呼ばずに、画面がサーバーの応答をどう表示するかを確かめるために使う。
import { createInitialState } from '@/lib/game/state';
import type { GameState } from '@/lib/game/state';
import type { JobId } from '@/lib/game/world';

export type ScriptedTool = { name: string; input: unknown; output: unknown };

export type ScriptedTurn = {
  /** GM の描写 */
  text?: string;
  /** 描写の前に呼ばれたツール */
  tools?: ScriptedTool[];
  /** ターン終了時の状態（メッセージのメタデータ） */
  state?: GameState;
  turnComplete?: boolean;
  /** 選択肢（presentChoices の出力として最後に付ける） */
  choices?: string[];
};

let callId = 0;

/** SSE の本文（data: {...} の並び）を作る */
export function buildChatStream(turn: ScriptedTurn): string {
  const chunks: unknown[] = [{ type: 'start' }, { type: 'start-step' }];
  const tools = [...(turn.tools ?? [])];
  if (turn.choices) {
    tools.push({
      name: 'presentChoices',
      input: { choices: turn.choices },
      output: { ok: true, choices: turn.choices },
    });
  }
  // 描写は判定などのツールの後、選択肢の前に置く（実際の GM の手順と同じ）
  const beforeText = tools.filter((t) => t.name !== 'presentChoices' && t.name !== 'endGame');
  const afterText = tools.filter((t) => t.name === 'presentChoices' || t.name === 'endGame');

  const pushTool = (tool: ScriptedTool) => {
    const toolCallId = `call-${++callId}`;
    chunks.push(
      { type: 'tool-input-available', toolCallId, toolName: tool.name, input: tool.input },
      { type: 'tool-output-available', toolCallId, output: tool.output },
    );
  };
  beforeText.forEach(pushTool);
  if (turn.text) {
    chunks.push(
      { type: 'text-start', id: 't' },
      { type: 'text-delta', id: 't', delta: turn.text },
      { type: 'text-end', id: 't' },
    );
  }
  afterText.forEach(pushTool);
  chunks.push({ type: 'finish-step' });
  chunks.push({
    type: 'finish',
    finishReason: 'tool-calls',
    ...(turn.state
      ? { messageMetadata: { state: turn.state, turnComplete: turn.turnComplete ?? true } }
      : {}),
  });

  return `${chunks.map((c) => `data: ${JSON.stringify(c)}\n\n`).join('')}data: [DONE]\n\n`;
}

export const SSE_HEADERS = {
  'content-type': 'text/event-stream',
  'x-vercel-ai-ui-message-stream': 'v1',
};

/** fetch の差し替えに使う Response */
export const chatResponse = (turn: ScriptedTurn): Response =>
  new Response(buildChatStream(turn), { status: 200, headers: SSE_HEADERS });

export const errorResponse = (status: number, error: string): Response =>
  Response.json({ error }, { status });

/** テスト用の状態（初期状態の一部を上書き） */
export const stateOf = (job: JobId = 'warrior', overrides: Partial<GameState> = {}): GameState => ({
  ...createInitialState('アレン', job),
  ...overrides,
});
