import { z } from 'zod';
import type { GameUIMessage } from '@/lib/ai/tools';
import { gameStateSchema } from '@/lib/game/state';
import type { GameState } from '@/lib/game/state';

/** localStorage のうち、ここで使う部分。テストではメモリ上の実装を渡す */
export type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export const SAVE_KEY = 'ai-trpg:save';
/** セーブデータの形式を変えたら上げる。古い形式は読み込まずに破棄する */
export const SAVE_VERSION = 1;

// 会話履歴は AI SDK の UIMessage。中身（パーツの詳細）は送信時にサーバーで検証されるので、
// ここでは形の骨組みだけを確かめる
const messageSchema = z.looseObject({
  id: z.string().min(1),
  role: z.enum(['system', 'user', 'assistant']),
  parts: z.array(z.looseObject({ type: z.string() })),
});

const saveDataSchema = z.object({
  version: z.literal(SAVE_VERSION),
  state: gameStateSchema,
  messages: z.array(messageSchema),
  savedAt: z.iso.datetime(),
});

export type SaveData = {
  version: typeof SAVE_VERSION;
  state: GameState;
  messages: GameUIMessage[];
  savedAt: string;
};

/** 現在のゲームを保存する（既存のセーブは上書き）。容量超過などで失敗したら false */
export function saveGame(
  storage: StorageLike,
  data: { state: GameState; messages: GameUIMessage[] },
  now: Date = new Date(),
): boolean {
  const save: SaveData = { version: SAVE_VERSION, ...data, savedAt: now.toISOString() };
  try {
    storage.setItem(SAVE_KEY, JSON.stringify(save));
    return true;
  } catch {
    return false;
  }
}

/**
 * セーブを読み込む。壊れている・旧形式・終了済みのデータは破棄して null を返す
 * （「つづきから」で不正な状態から再開させない）
 */
export function loadGame(storage: StorageLike): SaveData | null {
  const raw = storage.getItem(SAVE_KEY);
  if (raw === null) return null;

  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    clearSave(storage);
    return null;
  }

  const parsed = saveDataSchema.safeParse(json);
  if (!parsed.success || parsed.data.state.status !== 'playing') {
    clearSave(storage);
    return null;
  }
  // 骨組みは検証済み。パーツの詳細は次の送信時にサーバーの safeValidateUIMessages が検証する
  return { ...parsed.data, messages: parsed.data.messages as GameUIMessage[] };
}

/** 「つづきから」を押せるか（有効なセーブがあるか） */
export const hasSave = (storage: StorageLike): boolean => loadGame(storage) !== null;

export function clearSave(storage: StorageLike): void {
  storage.removeItem(SAVE_KEY);
}
