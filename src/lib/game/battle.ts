import { applyEffect } from './effects';
import { fail, ok } from './state';
import type { BattleState, GameState, Result } from './state';
import { CLIMAX_TURN } from './turn';
import { ENEMIES, FINAL_BOSS_ID } from './world';
import type { EnemyId } from './world';

// 敵の HP は持たず、「撃破に必要な成功回数」で決着をつける（docs/world.md 6章）

/** ラスボスの必要成功回数: 基本 4、試練に成功していれば 3、ガルドを見逃していればさらに −1（下限 1） */
function requiredSuccesses(state: GameState, enemyId: EnemyId): number {
  const base = ENEMIES[enemyId].required;
  if (enemyId !== FINAL_BOSS_ID) return base;
  const weakened = state.flags.passedTrial ? base - 1 : base;
  const withAlly = state.flags.spareGald ? weakened - 1 : weakened;
  return Math.max(1, withAlly);
}

export function startBattle(state: GameState, enemyId: EnemyId): Result<GameState> {
  if (state.status !== 'playing') return fail('ゲームはすでに終了しています');
  if (state.battle) {
    return fail(`すでに${ENEMIES[state.battle.enemyId].name}と戦闘中です`);
  }
  const battle: BattleState = {
    enemyId,
    successes: 0,
    required: requiredSuccesses(state, enemyId),
    fleeable: !ENEMIES[enemyId].boss,
    shielded: false,
  };
  return ok({ ...state, battle });
}

export type CounterOutcome = { state: GameState; damage: number; blocked: boolean };

/** 敵の攻撃を受ける。ダメージは max(1, 攻撃力 − 防御)。氷壁があれば 0 にして氷壁を消す */
function takeEnemyAttack(state: GameState, battle: BattleState): Result<CounterOutcome> {
  if (battle.shielded) {
    return ok({
      state: { ...state, battle: { ...battle, shielded: false } },
      damage: 0,
      blocked: true,
    });
  }
  const damage = Math.max(1, ENEMIES[battle.enemyId].attack - state.defense);
  // HP が 0 になった場合のゲームオーバー確定と戦闘終了は applyEffect が行う
  const after = applyEffect(state, { hp: -damage });
  if (!after.ok) return after;
  return ok({ state: after.value, damage, blocked: false });
}

export type AttackOutcome = {
  state: GameState;
  /** hit: 命中（撃破まで届かず） / defeated: 撃破 / damaged: 反撃を受けた / blocked: 反撃を氷壁で防いだ */
  result: 'hit' | 'defeated' | 'damaged' | 'blocked';
  damage: number;
  reward: number;
};

/** 戦闘判定の結果を戦闘状態に反映する */
export function resolveAttack(
  state: GameState,
  check: { success: boolean },
): Result<AttackOutcome> {
  const battle = state.battle;
  if (state.status !== 'playing') return fail('ゲームはすでに終了しています');
  if (!battle) return fail('戦闘中ではありません。先に startBattle で戦闘を始めてください');

  if (!check.success) {
    const counter = takeEnemyAttack(state, battle);
    if (!counter.ok) return counter;
    const { state: next, damage, blocked } = counter.value;
    return ok({ state: next, result: blocked ? 'blocked' : 'damaged', damage, reward: 0 });
  }

  const successes = battle.successes + 1;
  if (successes < battle.required) {
    return ok({
      state: { ...state, battle: { ...battle, successes } },
      result: 'hit',
      damage: 0,
      reward: 0,
    });
  }

  // 撃破: 報酬を得て戦闘終了。ラスボスならクリアをコード側で確定する
  const reward = ENEMIES[battle.enemyId].reward;
  const rewarded = applyEffect({ ...state, battle: null }, { gold: reward });
  if (!rewarded.ok) return rewarded;
  const status = battle.enemyId === FINAL_BOSS_ID ? 'cleared' : rewarded.value.status;
  return ok({ state: { ...rewarded.value, status }, result: 'defeated', damage: 0, reward });
}

export type FleeMethod = { type: 'check'; success: boolean } | { type: 'smokeBomb' };
export type FleeOutcome = { state: GameState; escaped: boolean; damage: number };

/** 逃げる。判定（ふつう）に失敗したら敵の攻撃を受ける。煙玉は確実に成功する。ボス戦では逃げられない */
export function flee(state: GameState, method: FleeMethod): Result<FleeOutcome> {
  const battle = state.battle;
  if (state.status !== 'playing') return fail('ゲームはすでに終了しています');
  if (!battle) return fail('戦闘中ではありません');
  if (!battle.fleeable) return fail(`${ENEMIES[battle.enemyId].name}からは逃げられません`);

  if (method.type === 'smokeBomb') {
    const used = applyEffect(state, { items: [{ id: 'smokeBomb', delta: -1 }] });
    if (!used.ok) return used;
    return ok({ state: { ...used.value, battle: null }, escaped: true, damage: 0 });
  }

  if (method.success) return ok({ state: { ...state, battle: null }, escaped: true, damage: 0 });

  const counter = takeEnemyAttack(state, battle);
  if (!counter.ok) return counter;
  return ok({ state: counter.value.state, escaped: false, damage: counter.value.damage });
}

/**
 * 撃破せずに戦闘を終える（敵が退く・降参するなど。報酬なし）。
 * docs/world.md の「20ターンを過ぎたらガルドが改心して鍵を渡す」展開を実現するためのもの。
 * 魔王戦は終えられず、ボス（ガルド）はクライマックス以降だけ終えられる。
 */
export function endBattle(state: GameState): Result<GameState> {
  const battle = state.battle;
  if (state.status !== 'playing') return fail('ゲームはすでに終了しています');
  if (!battle) return fail('戦闘中ではありません');
  const enemy = ENEMIES[battle.enemyId];
  if (battle.enemyId === FINAL_BOSS_ID)
    return fail(`${enemy.name}との戦いは決着がつくまで終わりません`);
  if (enemy.boss && state.turn < CLIMAX_TURN) {
    return fail(`${enemy.name}との戦いは、まだ撃破せずに終えることはできません`);
  }
  return ok({ ...state, battle: null });
}
