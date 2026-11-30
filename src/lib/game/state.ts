import { z } from 'zod';
import { ENEMY_IDS, ITEM_IDS, JOB_IDS, JOBS, STARTING_ITEMS } from './world';
import type { JobId } from './world';

export const MAX_NAME_LENGTH = 12;

const count = z.int().nonnegative();

export const nameSchema = z.string().trim().min(1).max(MAX_NAME_LENGTH);

export const itemStackSchema = z.strictObject({
  id: z.enum(ITEM_IDS),
  // 個数0のアイテムは持たない（使い切ったら一覧から消す）
  count: z.int().positive(),
});

export const battleSchema = z
  .strictObject({
    enemyId: z.enum(ENEMY_IDS),
    successes: count,
    required: z.int().positive(),
    fleeable: z.boolean(),
    shielded: z.boolean(),
  })
  // 必要回数に達したら撃破済みで battle は null になるので、到達したままの状態は不正
  .refine((b) => b.successes < b.required, { message: '撃破済みの戦闘が残っています' });

// キーを固定し、未知のフラグは拒否する
export const flagsSchema = z.strictObject({
  spareGald: z.boolean(),
  passedTrial: z.boolean(),
});

export const GAME_STATUSES = ['playing', 'cleared', 'gameover'] as const;

export const gameStateSchema = z
  .strictObject({
    name: nameSchema,
    job: z.enum(JOB_IDS),
    hp: count,
    maxHp: z.int().positive(),
    mp: count,
    maxMp: count,
    attack: count,
    defense: count,
    gold: count,
    items: z.array(itemStackSchema),
    turn: z.int().positive(),
    status: z.enum(GAME_STATUSES),
    battle: battleSchema.nullable(),
    flags: flagsSchema,
  })
  .refine((s) => s.hp <= s.maxHp, { message: 'HP が最大値を超えています', path: ['hp'] })
  .refine((s) => s.mp <= s.maxMp, { message: 'MP が最大値を超えています', path: ['mp'] });

export type GameState = z.infer<typeof gameStateSchema>;
export type BattleState = z.infer<typeof battleSchema>;
export type ItemStack = z.infer<typeof itemStackSchema>;
export type GameStatus = (typeof GAME_STATUSES)[number];

/** 失敗しうる状態変更の戻り値。ツールはエラー文をそのまま AI に返す */
export type Result<T> = { ok: true; value: T } | { ok: false; error: string };

export const ok = <T>(value: T): Result<T> => ({ ok: true, value });
export const fail = <T>(error: string): Result<T> => ({ ok: false, error });

/** 名前と職業から初期状態を作る。不正な入力は例外にする（キャラ作成フォームで事前に検証する） */
export function createInitialState(name: string, job: JobId): GameState {
  const parsedJob = z.enum(JOB_IDS).parse(job);
  const stats = JOBS[parsedJob];
  return gameStateSchema.parse({
    name: nameSchema.parse(name),
    job: parsedJob,
    hp: stats.hp,
    maxHp: stats.hp,
    mp: stats.mp,
    maxMp: stats.mp,
    attack: stats.attack,
    defense: stats.defense,
    gold: stats.gold,
    items: STARTING_ITEMS.map((item) => ({ ...item })),
    turn: 1,
    status: 'playing',
    battle: null,
    flags: { spareGald: false, passedTrial: false },
  });
}
