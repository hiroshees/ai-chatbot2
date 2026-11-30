// Storybook 用: /api/chat への fetch を、用意した応答に差し替える（Gemini は呼ばない）
import { chatResponse } from './chat-stream';
import type { ScriptedTurn } from './chat-stream';

/**
 * 呼ばれるたびに次の応答を返す fetch に差し替え、元に戻す関数を返す。
 * 応答を使い切ったら最後の応答を繰り返す。
 */
export function mockChatFetch(responses: Array<ScriptedTurn | (() => Response)>): () => void {
  const original = globalThis.fetch;
  let index = 0;
  globalThis.fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    if (!url.includes('/api/chat')) return original(input, init);
    const next = responses[Math.min(index++, responses.length - 1)];
    return typeof next === 'function' ? next() : chatResponse(next);
  };
  window.localStorage.clear();
  return () => {
    globalThis.fetch = original;
    window.localStorage.clear();
  };
}
