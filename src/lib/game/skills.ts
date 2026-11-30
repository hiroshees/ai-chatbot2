import { applyEffect } from './effects';
import { fail, ok } from './state';
import type { GameState, Result } from './state';
import { ENEMIES, JOBS, SKILLS } from './world';
import type { SkillId } from './world';

export type SkillOutcome = {
  state: GameState;
  /** この後の判定に加える修正値。回復・防御の技は 0 */
  checkBonus: number;
};

/**
 * 技・魔法を使う。MP の消費と効果はコードで決め、AI には技名だけを渡させる。
 * 使えない場合は状態を変えずにエラーを返す。
 */
export function castSkill(state: GameState, skillId: SkillId): Result<SkillOutcome> {
  const skill = SKILLS[skillId];
  if (state.status !== 'playing') return fail('ゲームはすでに終了しています');
  if (skill.job !== state.job) {
    return fail(
      `${skill.name}は${JOBS[skill.job].name}の技です（あなたは${JOBS[state.job].name}）`,
    );
  }
  // applyEffect は MP を 0 に丸めるので、不足は先に弾く
  if (state.mp < skill.mpCost) {
    return fail(`MP が足りません（${skill.name}には ${skill.mpCost} 必要、残り ${state.mp}）`);
  }

  const effect = skill.effect;
  switch (effect.type) {
    case 'checkBonus': {
      const after = applyEffect(state, { mp: -skill.mpCost });
      if (!after.ok) return after;
      // 敵の系統が弱点に一致するときだけ強化されたボーナスを使う
      const enemyTrait = state.battle ? ENEMIES[state.battle.enemyId].trait : undefined;
      const isWeak = effect.weakTo !== undefined && effect.weakTo === enemyTrait;
      const checkBonus = isWeak ? (effect.traitBonus ?? effect.bonus) : effect.bonus;
      return ok({ state: after.value, checkBonus });
    }
    case 'heal': {
      const after = applyEffect(state, { mp: -skill.mpCost, hp: effect.amount });
      if (!after.ok) return after;
      return ok({ state: after.value, checkBonus: 0 });
    }
    case 'shield': {
      if (!state.battle) return fail(`${skill.name}は戦闘中にしか使えません`);
      if (state.battle.shielded) return fail(`${skill.name}の氷壁はまだ残っています`);
      const after = applyEffect(state, { mp: -skill.mpCost });
      if (!after.ok) return after;
      return ok({
        state: { ...after.value, battle: { ...state.battle, shielded: true } },
        checkBonus: 0,
      });
    }
  }
}
