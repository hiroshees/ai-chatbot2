import { describe, expect, it } from 'vitest';
import { endBattle, flee, resolveAttack, startBattle } from './battle';
import { createInitialState } from './state';
import type { BattleState, GameState, Result } from './state';
import type { EnemyId } from './world';

/** 戦士（HP30・防御6・50G） */
const makeState = (overrides: Partial<GameState> = {}): GameState => ({
  ...createInitialState('アレン', 'warrior'),
  ...overrides,
});

const inBattle = (
  enemyId: EnemyId,
  battle: Partial<BattleState> = {},
  overrides: Partial<GameState> = {},
): GameState =>
  makeState({
    battle: { enemyId, successes: 0, required: 2, fleeable: true, shielded: false, ...battle },
    ...overrides,
  });

function unwrap<T>(result: Result<T>): T {
  if (!result.ok) throw new Error(`失敗しました: ${result.error}`);
  return result.value;
}

describe('startBattle', () => {
  it('通常の敵は世界設定どおりの必要成功回数で、逃走できる', () => {
    const state = unwrap(startBattle(makeState(), 'clockCrab'));
    expect(state.battle).toEqual({
      enemyId: 'clockCrab',
      successes: 0,
      required: 2,
      fleeable: true,
      shielded: false,
    });
  });

  it('ボスからは逃走できない', () => {
    expect(unwrap(startBattle(makeState(), 'gald')).battle?.fleeable).toBe(false);
    expect(unwrap(startBattle(makeState(), 'valgrim')).battle?.fleeable).toBe(false);
  });

  it('戦闘中に別の戦闘は始められない', () => {
    expect(startBattle(inBattle('moleBeast'), 'clockCrab').ok).toBe(false);
  });

  it('ゲーム終了後は戦闘を始められない', () => {
    expect(startBattle(makeState({ status: 'gameover', hp: 0 }), 'moleBeast').ok).toBe(false);
  });

  describe('ラスボスの必要成功回数', () => {
    const required = (flags: GameState['flags']) =>
      unwrap(startBattle(makeState({ flags }), 'valgrim')).battle?.required;

    it('フラグなしなら 4', () => {
      expect(required({ spareGald: false, passedTrial: false })).toBe(4);
    });

    it('ザイラスの試練に成功していれば 3', () => {
      expect(required({ spareGald: false, passedTrial: true })).toBe(3);
    });

    it('ガルドを見逃していれば 1 減って 3', () => {
      expect(required({ spareGald: true, passedTrial: false })).toBe(3);
    });

    it('両方満たしていれば 2', () => {
      expect(required({ spareGald: true, passedTrial: true })).toBe(2);
    });
  });
});

describe('resolveAttack: 成功', () => {
  it('必要回数に1足りなければ、成功回数が増えるだけ', () => {
    const outcome = unwrap(resolveAttack(inBattle('clockCrab'), { success: true }));
    expect(outcome.result).toBe('hit');
    expect(outcome.state.battle?.successes).toBe(1);
    expect(outcome.state.gold).toBe(50);
  });

  it('必要回数に達したら撃破し、報酬ゴールドを得て戦闘が終わる', () => {
    const outcome = unwrap(
      resolveAttack(inBattle('clockCrab', { successes: 1 }), { success: true }),
    );
    expect(outcome.result).toBe('defeated');
    expect(outcome.reward).toBe(18);
    expect(outcome.state.gold).toBe(68);
    expect(outcome.state.battle).toBeNull();
    expect(outcome.state.status).toBe('playing');
  });

  it('ラスボスを撃破したらクリアが確定する', () => {
    const state = inBattle('valgrim', { successes: 3, required: 4, fleeable: false });
    const outcome = unwrap(resolveAttack(state, { success: true }));
    expect(outcome.result).toBe('defeated');
    expect(outcome.state.status).toBe('cleared');
  });
});

describe('resolveAttack: 失敗', () => {
  it('失敗すると「敵の攻撃力 − 防御」のダメージを受ける', () => {
    // カラクリガニ 攻撃9 − 戦士 防御6 = 3
    const outcome = unwrap(resolveAttack(inBattle('clockCrab'), { success: false }));
    expect(outcome.result).toBe('damaged');
    expect(outcome.damage).toBe(3);
    expect(outcome.state.hp).toBe(27);
    expect(outcome.state.battle?.successes).toBe(0);
  });

  it('防御が敵の攻撃力以上でもダメージは最低 1', () => {
    // モリモグラ 攻撃6 − 防御6 = 0 → 1
    const outcome = unwrap(resolveAttack(inBattle('moleBeast'), { success: false }));
    expect(outcome.damage).toBe(1);
    expect(outcome.state.hp).toBe(29);
  });

  it('氷壁があればダメージは 0 になり、氷壁は消える', () => {
    const outcome = unwrap(
      resolveAttack(inBattle('clockCrab', { shielded: true }), { success: false }),
    );
    expect(outcome.result).toBe('blocked');
    expect(outcome.damage).toBe(0);
    expect(outcome.state.hp).toBe(30);
    expect(outcome.state.battle?.shielded).toBe(false);
  });

  it('ダメージで HP が 0 になったらゲームオーバーで戦闘も終わる', () => {
    const state = inBattle('valgrim', { required: 4, fleeable: false }, { hp: 9 });
    const outcome = unwrap(resolveAttack(state, { success: false }));
    expect(outcome.state.hp).toBe(0);
    expect(outcome.state.status).toBe('gameover');
    expect(outcome.state.battle).toBeNull();
  });
});

describe('resolveAttack: 不正な呼び出し', () => {
  it('戦闘中でなければエラー', () => {
    expect(resolveAttack(makeState(), { success: true }).ok).toBe(false);
  });
});

describe('flee', () => {
  it('判定に成功すれば逃げられ、戦闘が終わる', () => {
    const outcome = unwrap(flee(inBattle('clockCrab'), { type: 'check', success: true }));
    expect(outcome.escaped).toBe(true);
    expect(outcome.state.battle).toBeNull();
  });

  it('判定に失敗すると逃げられず、敵の攻撃を受ける', () => {
    const outcome = unwrap(flee(inBattle('clockCrab'), { type: 'check', success: false }));
    expect(outcome.escaped).toBe(false);
    expect(outcome.damage).toBe(3);
    expect(outcome.state.battle).not.toBeNull();
  });

  it('煙玉を使えば判定なしで逃げられ、煙玉を1個消費する', () => {
    const state = inBattle('clockCrab', {}, { items: [{ id: 'smokeBomb', count: 2 }] });
    const outcome = unwrap(flee(state, { type: 'smokeBomb' }));
    expect(outcome.escaped).toBe(true);
    expect(outcome.state.items).toEqual([{ id: 'smokeBomb', count: 1 }]);
  });

  it('煙玉を持っていなければ使えない', () => {
    expect(flee(inBattle('clockCrab'), { type: 'smokeBomb' }).ok).toBe(false);
  });

  it('ボス戦では逃げられない（煙玉でも）', () => {
    const state = inBattle('gald', { fleeable: false }, { items: [{ id: 'smokeBomb', count: 1 }] });
    expect(flee(state, { type: 'check', success: true }).ok).toBe(false);
    expect(flee(state, { type: 'smokeBomb' }).ok).toBe(false);
  });

  it('戦闘中でなければエラー', () => {
    expect(flee(makeState(), { type: 'check', success: true }).ok).toBe(false);
  });
});

describe('endBattle（敵が退くなど、撃破せずに戦闘を終える）', () => {
  it('通常の敵とはいつでも終えられ、報酬はない', () => {
    const state = unwrap(endBattle(inBattle('clockCrab', {}, { turn: 5 })));
    expect(state.battle).toBeNull();
    expect(state.gold).toBe(50);
  });

  it('ガルド戦は 19 ターン目には終えられない', () => {
    expect(endBattle(inBattle('gald', { fleeable: false }, { turn: 19 })).ok).toBe(false);
  });

  it('ガルド戦は 20 ターン目からは終えられる（改心して鍵を渡す展開）', () => {
    expect(
      unwrap(endBattle(inBattle('gald', { fleeable: false }, { turn: 20 }))).battle,
    ).toBeNull();
  });

  it('魔王戦はいつでも終えられない', () => {
    expect(endBattle(inBattle('valgrim', { fleeable: false }, { turn: 30 })).ok).toBe(false);
  });

  it('戦闘中でなければエラー', () => {
    expect(endBattle(makeState()).ok).toBe(false);
  });
});

describe('flee: 氷壁', () => {
  it('逃走に失敗しても、氷壁があればダメージは 0 で氷壁が消える', () => {
    const outcome = unwrap(
      flee(inBattle('clockCrab', { shielded: true }), { type: 'check', success: false }),
    );
    expect(outcome).toMatchObject({ escaped: false, damage: 0 });
    expect(outcome.state.battle?.shielded).toBe(false);
    expect(outcome.state.hp).toBe(30);
  });
});

describe('ゲーム終了後の戦闘操作', () => {
  const ended = inBattle('clockCrab', {}, { status: 'cleared' });

  it('攻撃・逃走・戦闘終了はすべて拒否する', () => {
    expect(resolveAttack(ended, { success: true }).ok).toBe(false);
    expect(flee(ended, { type: 'check', success: true }).ok).toBe(false);
    expect(endBattle(ended).ok).toBe(false);
  });
});

describe('startBattle: フラグの影響範囲', () => {
  it('フラグはラスボス以外の必要成功回数を変えない', () => {
    const state = makeState({ flags: { spareGald: true, passedTrial: true } });
    expect(unwrap(startBattle(state, 'gald')).battle?.required).toBe(3);
  });
});
