import { tool } from 'ai';
import type { InferUITools, UIMessage } from 'ai';
import { z } from 'zod';
import { toolInputSchemas } from '@/lib/game/session';
import type { GameSession } from '@/lib/game/session';
import { gameStateSchema } from '@/lib/game/state';

/**
 * AI（GM）に渡すツール。計算はすべて GameSession（純粋関数）に任せ、ここは配線だけ。
 * 失敗は例外にせず { ok: false, error } を返し、AI が文面を読んで立て直せるようにする。
 */
export function createGameTools(session: GameSession) {
  return {
    startBattle: tool({
      description: 'モンスターとの戦闘を始める。必要成功回数と逃走可否はコードが決める',
      inputSchema: toolInputSchemas.startBattle,
      execute: async (input) => session.startBattle(input),
    }),
    rollCheck: tool({
      description:
        '1d20 の判定を行う。出目・修正値・成否はコードが決める。戦闘中の attack は撃破・被ダメージ・報酬まで処理し、flee は逃走を処理する',
      inputSchema: toolInputSchemas.rollCheck,
      execute: async (input) => session.rollCheck(input),
    }),
    updateStatus: tool({
      description:
        'HP・MP・ゴールド・アイテム・物語フラグを変える。アイテム使用・回復/防御の技・買い物・宿屋は対応する action を使う（価格や回復量はコードが決める）',
      inputSchema: toolInputSchemas.updateStatus,
      execute: async (input) => session.updateStatus(input),
    }),
    presentChoices: tool({
      description:
        'このターンの最後に、次の行動の選択肢を 2〜4 個提示する。毎ターン必ず最後に1回だけ呼ぶ',
      inputSchema: toolInputSchemas.presentChoices,
      execute: async (input) => session.presentChoices(input),
    }),
    endGame: tool({
      description: '魔王を撃破した（clear）か HP が 0 になった（gameover）ときに、物語を終える',
      inputSchema: toolInputSchemas.endGame,
      execute: async (input) => session.endGame(input),
    }),
  };
}

export type GameTools = ReturnType<typeof createGameTools>;

/** アシスタントのメッセージに付けるメタデータ。ターン終了時の状態をクライアントへ返す */
export const turnMetadataSchema = z.object({
  state: gameStateSchema,
  turnComplete: z.boolean(),
});
export type TurnMetadata = z.infer<typeof turnMetadataSchema>;

export type GameUIMessage = UIMessage<TurnMetadata, never, InferUITools<GameTools>>;
