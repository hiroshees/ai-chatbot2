import { google } from '@ai-sdk/google';
import {
  convertToModelMessages,
  createUIMessageStreamResponse,
  isStepCount,
  safeValidateUIMessages,
  streamText,
  toUIMessageStream,
} from 'ai';
import { z } from 'zod';
import { toUserErrorMessage } from '@/lib/ai/errors';
import { createGameTools } from '@/lib/ai/tools';
import { NARRATION_REMINDER, needsNarration, shouldStopTurn } from '@/lib/ai/turn-control';
import type { GameUIMessage } from '@/lib/ai/tools';
import { buildSystemPrompt } from '@/lib/game/prompt';
import { createGameSession } from '@/lib/game/session';
import { gameStateSchema } from '@/lib/game/state';

/** 1ターンで呼べるモデル呼び出しの上限（判定・状態変更を何度か挟んでも足りる数） */
const MAX_STEPS = 8;

const requestSchema = z.object({
  messages: z.array(z.unknown()).min(1),
  state: gameStateSchema,
});

const errorResponse = (status: number, error: string) => Response.json({ error }, { status });

/** 1リクエスト = 1ターン。クライアントから受け取った状態を検証し、GM の語りとツール結果をストリームで返す */
export async function POST(req: Request) {
  const modelId = process.env.GEMINI_MODEL;
  if (!process.env.GOOGLE_GENERATIVE_AI_API_KEY || !modelId) {
    return errorResponse(
      500,
      '.env.local に GOOGLE_GENERATIVE_AI_API_KEY と GEMINI_MODEL を設定してください。',
    );
  }

  const body: unknown = await req.json().catch(() => null);
  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) return errorResponse(400, 'リクエストの形式が正しくありません。');

  const { state } = parsed.data;
  if (state.status !== 'playing') return errorResponse(400, 'このゲームはすでに終了しています。');

  // メタデータ（ターン終了時の状態）はアシスタントのメッセージにしか付かず、モデルにも送らないので検証しない。
  // 状態そのものは上の state で検証済み
  const validated = await safeValidateUIMessages<GameUIMessage>({
    messages: parsed.data.messages,
  });
  if (!validated.success) {
    console.warn('[api/chat] 会話履歴の検証に失敗:', validated.error.message);
    return errorResponse(400, '会話履歴の形式が正しくありません。');
  }
  const messages = validated.data;

  const session = createGameSession(state);
  const instructions = buildSystemPrompt(state);
  const result = streamText({
    model: google(modelId),
    instructions,
    messages: await convertToModelMessages(messages),
    tools: createGameTools(session),
    // ツールは同じ状態を順に書き換えるので、並列にせずモデルが出した順で実行する
    toolCallConcurrency: 1,
    // presentChoices か endGame を呼び、かつ描写があればターン終了。暴走防止に上限も設ける
    stopWhen: [({ steps }) => shouldStopTurn(steps), isStepCount(MAX_STEPS)],
    // 描写なしで選択肢を出してしまった場合は、ツールを使えなくして描写だけを書かせる
    prepareStep: ({ steps }) =>
      needsNarration(steps)
        ? { toolChoice: 'none', instructions: `${instructions}\n\n${NARRATION_REMINDER}` }
        : undefined,
  });

  return createUIMessageStreamResponse({
    stream: toUIMessageStream({
      stream: result.stream,
      originalMessages: messages,
      // ターン終了時の状態（ターン数を進めた後）をメタデータでクライアントへ返す
      messageMetadata: ({ part }) => (part.type === 'finish' ? session.finish() : undefined),
      onError: (error) => {
        console.error('[api/chat]', error);
        return toUserErrorMessage(error);
      },
      // ツールは失敗を例外にせず結果として返すので、ツールエラーの文面は書き換えない
      redactToolErrors: false,
    }),
  });
}
