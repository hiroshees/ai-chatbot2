import type { GameUIMessage } from '@/lib/ai/tools';
import { gameStateSchema } from '@/lib/game/state';
import type { GameState } from '@/lib/game/state';

type Part = GameUIMessage['parts'][number];

/** 成功したツールの出力に含まれる、適用後の状態を取り出す */
function stateFromToolPart(part: Part): GameState | null {
  if (!part.type.startsWith('tool-') || !('state' in part) || part.state !== 'output-available') {
    return null;
  }
  const output: unknown = part.output;
  if (typeof output !== 'object' || output === null || !('state' in output)) return null;
  if (!('ok' in output) || output.ok !== true) return null;
  const parsed = gameStateSchema.safeParse(output.state);
  return parsed.success ? parsed.data : null;
}

/** ターンを締めくくったメッセージなら、その時点の状態 */
function completedStateOf(message: GameUIMessage): GameState | null {
  return message.role === 'assistant' && message.metadata?.turnComplete
    ? message.metadata.state
    : null;
}

/**
 * 次のリクエストに添える状態。最後に「完了した」ターンの状態を使う。
 * 途中で失敗したターンの変化（HP の減少など）は含めず、再試行はターン開始時からやり直す。
 */
export function committedState(
  messages: ReadonlyArray<GameUIMessage>,
  initial: GameState,
): GameState {
  for (let i = messages.length - 1; i >= 0; i--) {
    const state = completedStateOf(messages[i]);
    if (state) return state;
  }
  return initial;
}

/** 画面に出す状態。ストリーミング中もツールの結果が届くたびに更新する */
export function liveState(messages: ReadonlyArray<GameUIMessage>, initial: GameState): GameState {
  for (let i = messages.length - 1; i >= 0; i--) {
    const message = messages[i];
    if (message.role !== 'assistant') continue;
    const completed = completedStateOf(message);
    if (completed) return completed;
    for (let j = message.parts.length - 1; j >= 0; j--) {
      const state = stateFromToolPart(message.parts[j]);
      if (state) return state;
    }
  }
  return initial;
}

/** 最後のターンが選択肢つきで完了し、ゲームが続いていれば、その選択肢 */
export function currentChoices(messages: ReadonlyArray<GameUIMessage>): string[] | null {
  const last = messages.at(-1);
  if (!last) return null;
  const state = completedStateOf(last);
  if (!state || state.status !== 'playing') return null;
  for (const part of last.parts) {
    if (
      part.type === 'tool-presentChoices' &&
      part.state === 'output-available' &&
      part.output.ok
    ) {
      return part.output.choices;
    }
  }
  return null;
}

const GENERIC_ERROR = 'GM の応答中にエラーが起きました。再試行してください。';

/** useChat のエラーを表示用の文面にする。ルートが返す {"error": "..."} は中身を取り出す */
export function toDisplayError(error: Error): string {
  const message = error.message.trim();
  if (!message) return GENERIC_ERROR;
  try {
    const json: unknown = JSON.parse(message);
    if (
      typeof json === 'object' &&
      json !== null &&
      'error' in json &&
      typeof json.error === 'string'
    ) {
      return json.error;
    }
  } catch {
    // JSON でなければ、ストリーム中のエラー文としてそのまま使う
  }
  return message;
}
