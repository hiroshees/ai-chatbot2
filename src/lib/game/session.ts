import { z } from 'zod';
import { endBattle, flee, resolveAttack, startBattle } from './battle';
import type { AttackOutcome, FleeOutcome } from './battle';
import { rollCheck } from './dice';
import type { CheckResult, Rng } from './dice';
import { applyEffect, buyItem, consumeItem, restAtInn } from './effects';
import { castSkill } from './skills';
import type { GameState, Result } from './state';
import { advanceTurn } from './turn';
import {
  APTITUDE_BONUS,
  CHECK_KINDS,
  DIFFICULTIES,
  DIFFICULTY_TARGETS,
  ENEMIES,
  ENEMY_IDS,
  ITEM_IDS,
  JOBS,
  SKILL_IDS,
  SKILLS,
} from './world';

// AI のツール引数のスキーマ。AI SDK の tool() に渡し、ここでも同じ型で受け取る。
// 増減幅に上限を設け、AI が大きな数値を捏造できないようにする。
export const toolInputSchemas = {
  startBattle: z.object({
    enemyId: z.enum(ENEMY_IDS).describe('戦う敵の ID'),
  }),
  rollCheck: z.object({
    purpose: z
      .enum(['attack', 'flee', 'other'])
      .describe('attack: 戦闘中の攻撃 / flee: 戦闘から逃げる / other: 戦闘以外の判定'),
    kind: z.enum(CHECK_KINDS).describe('判定の種類'),
    difficulty: z.enum(DIFFICULTIES).describe('難易度（flee では無視され、常にふつう）'),
    skillId: z.enum(SKILL_IDS).optional().describe('判定ボーナスの技・魔法を使う場合の ID'),
    reason: z.string().max(100).describe('何の判定か（短く）'),
  }),
  updateStatus: z.object({
    action: z
      .enum(['adjust', 'useItem', 'useSkill', 'buy', 'rest', 'endBattle'])
      .describe(
        'adjust: 罠・宝箱・報酬などの増減 / useItem: アイテムを使う / useSkill: 回復・防御の技を使う / buy: 道具屋で買う / rest: 宿屋に泊まる / endBattle: 敵が退く・降参するなど、撃破せずに戦闘を終える（報酬なし）',
      ),
    hp: z.int().min(-15).max(15).optional().describe('adjust: HP の増減'),
    mp: z.int().min(-10).max(10).optional().describe('adjust: MP の増減'),
    gold: z.int().min(-100).max(100).optional().describe('adjust: ゴールドの増減'),
    items: z
      .array(z.object({ id: z.enum(ITEM_IDS), delta: z.int().min(-3).max(3) }))
      .max(4)
      .optional()
      .describe('adjust: アイテムの増減'),
    flags: z
      .object({ spareGald: z.boolean().optional(), passedTrial: z.boolean().optional() })
      .optional()
      .describe('adjust: 物語フラグ'),
    itemId: z.enum(ITEM_IDS).optional().describe('useItem / buy: アイテムの ID'),
    skillId: z.enum(SKILL_IDS).optional().describe('useSkill: 技の ID'),
    quantity: z.int().min(1).max(5).optional().describe('buy: 個数（省略時 1）'),
    discounted: z.boolean().optional().describe('buy: ペトラとの値切りに成功したか'),
    reason: z.string().max(100).describe('変更の理由（短く）'),
  }),
  presentChoices: z.object({
    choices: z
      .array(z.string().min(1).max(40))
      .min(2)
      .max(4)
      .describe('次の行動の選択肢（2〜4個）'),
  }),
  endGame: z.object({
    result: z.enum(['clear', 'gameover']).describe('clear: 魔王を撃破 / gameover: HP が 0'),
  }),
};

export type ToolInput<K extends keyof typeof toolInputSchemas> = z.infer<
  (typeof toolInputSchemas)[K]
>;

type Failure = { ok: false; error: string };
type Success<T> = { ok: true; state: GameState } & T;

export type StartBattleOutput =
  Success<{ enemyName: string; required: number; fleeable: boolean }> | Failure;
export type RollCheckOutput =
  | Success<{
      check: CheckResult;
      attack?: Omit<AttackOutcome, 'state'> & { enemyName: string };
      flee?: Omit<FleeOutcome, 'state'>;
    }>
  | Failure;
export type UpdateStatusOutput = Success<object> | Failure;
export type PresentChoicesOutput = { ok: true; choices: string[] } | Failure;
export type EndGameOutput = { ok: true; result: 'clear' | 'gameover' } | Failure;
export type ToolOutput =
  StartBattleOutput | RollCheckOutput | UpdateStatusOutput | PresentChoicesOutput | EndGameOutput;

export type TurnSummary = {
  state: GameState;
  /** presentChoices か endGame でターンを締めくくれたか。false ならクライアントは再試行を促す */
  turnComplete: boolean;
};

const failure = (error: string): Failure => ({ ok: false, error });

/**
 * 1ターン（1リクエスト）分のゲーム進行。ツールはここを通して状態を変える。
 * ツールは状態を順に書き換えるため、呼び出し側で直列実行する前提。
 */
export function createGameSession(initial: GameState, rng: Rng = Math.random) {
  let state = initial;
  let ending: 'choices' | 'ended' | null = null;

  /** ターンを締めくくったあとや、ゲーム終了後の変更を防ぐ */
  const guard = (): Failure | null => {
    if (ending) return failure('このターンはすでに終了しています。ツールを呼ばずに終えてください');
    if (state.status !== 'playing') {
      return failure('ゲームは終了しています。endGame を呼んで物語を締めくくってください');
    }
    return null;
  };

  const commit = (result: Result<GameState>): UpdateStatusOutput => {
    if (!result.ok) return failure(result.error);
    state = result.value;
    return { ok: true, state };
  };

  return {
    getState: () => state,

    startBattle({ enemyId }: ToolInput<'startBattle'>): StartBattleOutput {
      const blocked = guard();
      if (blocked) return blocked;
      const result = startBattle(state, enemyId);
      if (!result.ok) return failure(result.error);
      state = result.value;
      const battle = result.value.battle!;
      return {
        ok: true,
        state,
        enemyName: ENEMIES[enemyId].name,
        required: battle.required,
        fleeable: battle.fleeable,
      };
    },

    rollCheck(input: ToolInput<'rollCheck'>): RollCheckOutput {
      const blocked = guard();
      if (blocked) return blocked;
      const { purpose, kind, skillId } = input;

      // ダイスを振る前に、成立しない判定を弾く（無駄に出目を消費しない）
      if (purpose !== 'other' && !state.battle) {
        return failure('戦闘中ではありません。先に startBattle で戦闘を始めてください');
      }
      if (purpose === 'flee' && state.battle && !state.battle.fleeable) {
        return failure(`${ENEMIES[state.battle.enemyId].name}からは逃げられません`);
      }
      if (purpose === 'flee' && skillId) return failure('逃走判定には技を使えません');
      if (skillId && SKILLS[skillId].effect.type !== 'checkBonus') {
        return failure(
          `${SKILLS[skillId].name}は判定には使えません。updateStatus の useSkill で使ってください`,
        );
      }

      let current = state;
      let skillBonus = 0;
      if (skillId) {
        const cast = castSkill(current, skillId);
        if (!cast.ok) return failure(cast.error);
        current = cast.value.state;
        skillBonus = cast.value.checkBonus;
      }

      const aptitude = JOBS[current.job].aptitude === kind ? APTITUDE_BONUS : 0;
      // 逃走は常にふつう判定（docs/world.md 6章）
      const difficulty = purpose === 'flee' ? 'normal' : input.difficulty;
      const check = rollCheck(
        { modifier: aptitude + skillBonus, target: DIFFICULTY_TARGETS[difficulty] },
        rng,
      );

      if (purpose === 'attack') {
        const enemyName = ENEMIES[current.battle!.enemyId].name;
        const outcome = resolveAttack(current, check);
        if (!outcome.ok) return failure(outcome.error);
        const { state: next, ...attack } = outcome.value;
        state = next;
        return { ok: true, state, check, attack: { ...attack, enemyName } };
      }
      if (purpose === 'flee') {
        const outcome = flee(current, { type: 'check', success: check.success });
        if (!outcome.ok) return failure(outcome.error);
        const { state: next, ...fleeResult } = outcome.value;
        state = next;
        return { ok: true, state, check, flee: fleeResult };
      }
      state = current;
      return { ok: true, state, check };
    },

    updateStatus(input: ToolInput<'updateStatus'>): UpdateStatusOutput {
      const blocked = guard();
      if (blocked) return blocked;

      switch (input.action) {
        case 'adjust':
          return commit(
            applyEffect(state, {
              hp: input.hp,
              mp: input.mp,
              gold: input.gold,
              items: input.items,
              flags: input.flags,
            }),
          );
        case 'useItem': {
          if (!input.itemId) return failure('useItem には itemId が必要です');
          // 煙玉は戦闘からの逃走として扱う
          if (input.itemId === 'smokeBomb') {
            const outcome = flee(state, { type: 'smokeBomb' });
            return commit(outcome.ok ? { ok: true, value: outcome.value.state } : outcome);
          }
          return commit(consumeItem(state, input.itemId));
        }
        case 'useSkill': {
          if (!input.skillId) return failure('useSkill には skillId が必要です');
          if (SKILLS[input.skillId].effect.type === 'checkBonus') {
            return failure(
              `${SKILLS[input.skillId].name}は rollCheck の skillId に指定して使ってください`,
            );
          }
          const cast = castSkill(state, input.skillId);
          return commit(cast.ok ? { ok: true, value: cast.value.state } : cast);
        }
        case 'buy':
          if (!input.itemId) return failure('buy には itemId が必要です');
          return commit(
            buyItem(state, input.itemId, {
              quantity: input.quantity,
              discounted: input.discounted,
            }),
          );
        case 'rest':
          return commit(restAtInn(state));
        case 'endBattle':
          return commit(endBattle(state));
      }
    },

    presentChoices({ choices }: ToolInput<'presentChoices'>): PresentChoicesOutput {
      const blocked = guard();
      if (blocked) return blocked;
      ending = 'choices';
      return { ok: true, choices };
    },

    endGame({ result }: ToolInput<'endGame'>): EndGameOutput {
      if (ending) return failure('このターンはすでに終了しています');
      // 結末はコードが確定させた状態と一致する場合だけ受け付ける
      if (result === 'clear' && state.status !== 'cleared') {
        return failure('まだ魔王ヴァルグリムを倒していません');
      }
      if (result === 'gameover' && state.status !== 'gameover') {
        return failure('HP が残っているのでゲームオーバーにはできません');
      }
      ending = 'ended';
      return { ok: true, result };
    },

    /** ターンの終わりに呼ぶ。選択肢を出して続くターンなら、ターン数を1進める */
    finish(): TurnSummary {
      if (ending === 'choices' && state.status === 'playing') {
        const next = advanceTurn(state);
        if (next.ok) state = next.value;
      }
      return { state, turnComplete: ending !== null };
    },
  };
}

export type GameSession = ReturnType<typeof createGameSession>;
