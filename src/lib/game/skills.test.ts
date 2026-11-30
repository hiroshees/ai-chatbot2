import { describe, expect, it } from 'vitest';
import { castSkill } from './skills';
import { createInitialState } from './state';
import type { BattleState, GameState, Result } from './state';
import type { EnemyId, JobId } from './world';

const makeState = (job: JobId, overrides: Partial<GameState> = {}): GameState => ({
  ...createInitialState('アレン', job),
  ...overrides,
});

const battleWith = (enemyId: EnemyId, overrides: Partial<BattleState> = {}): BattleState => ({
  enemyId,
  successes: 0,
  required: 2,
  fleeable: true,
  shielded: false,
  ...overrides,
});

function unwrap<T>(result: Result<T>): T {
  if (!result.ok) throw new Error(`失敗しました: ${result.error}`);
  return result.value;
}

describe('castSkill: 判定ボーナス系', () => {
  it('渾身斬りは MP3 を消費して判定に +5', () => {
    const { state, checkBonus } = unwrap(castSkill(makeState('warrior'), 'mightySlash'));
    expect(state.mp).toBe(3);
    expect(checkBonus).toBe(5);
  });

  it('MP がちょうど消費量なら使え、MP は 0 になる', () => {
    const { state } = unwrap(castSkill(makeState('warrior', { mp: 3 }), 'mightySlash'));
    expect(state.mp).toBe(0);
  });

  it('MP が1足りなければ使えず、状態は変わらない', () => {
    const before = makeState('warrior', { mp: 2 });
    expect(castSkill(before, 'mightySlash').ok).toBe(false);
    expect(before.mp).toBe(2);
  });

  it('ブレイズは霧系の敵に +8', () => {
    const state = makeState('mage', { battle: battleWith('mistMonk') });
    expect(unwrap(castSkill(state, 'blaze')).checkBonus).toBe(8);
  });

  it('ブレイズは霧系でない敵には +5', () => {
    const state = makeState('mage', { battle: battleWith('starEaterBat') });
    expect(unwrap(castSkill(state, 'blaze')).checkBonus).toBe(5);
  });

  it('退魔の光は闇系の敵に +8、それ以外には +5', () => {
    const dark = makeState('priest', { battle: battleWith('shadowHound') });
    const mist = makeState('priest', { battle: battleWith('mistMonk') });
    expect(unwrap(castSkill(dark, 'banishingLight')).checkBonus).toBe(8);
    expect(unwrap(castSkill(mist, 'banishingLight')).checkBonus).toBe(5);
  });

  it('戦闘外では系統ボーナスはつかない', () => {
    expect(unwrap(castSkill(makeState('mage'), 'blaze')).checkBonus).toBe(5);
  });
});

describe('castSkill: 回復・防御系', () => {
  it('癒やしの祈りは MP4 を消費して HP を 12 回復し、判定ボーナスはない', () => {
    const { state, checkBonus } = unwrap(
      castSkill(makeState('priest', { hp: 5 }), 'healingPrayer'),
    );
    expect(state.hp).toBe(17);
    expect(state.mp).toBe(12);
    expect(checkBonus).toBe(0);
  });

  it('癒やしの祈りの回復は最大 HP で止まる', () => {
    const { state } = unwrap(castSkill(makeState('priest', { hp: 20 }), 'healingPrayer'));
    expect(state.hp).toBe(24);
  });

  it('フロストウォールは戦闘中に MP5 を消費してシールドを張る', () => {
    const state = makeState('mage', { battle: battleWith('clockCrab') });
    const after = unwrap(castSkill(state, 'frostWall')).state;
    expect(after.battle?.shielded).toBe(true);
    expect(after.mp).toBe(15);
  });

  it('フロストウォールは戦闘外では使えない', () => {
    expect(castSkill(makeState('mage'), 'frostWall').ok).toBe(false);
  });

  it('シールドが残っている間はフロストウォールを重ねがけできない', () => {
    const state = makeState('mage', { battle: battleWith('clockCrab', { shielded: true }) });
    expect(castSkill(state, 'frostWall').ok).toBe(false);
  });
});

describe('castSkill: 使えない場合', () => {
  it('ほかの職業の技は使えない', () => {
    expect(castSkill(makeState('warrior'), 'blaze').ok).toBe(false);
    expect(castSkill(makeState('mage'), 'healingPrayer').ok).toBe(false);
  });

  it('ゲーム終了後は使えない', () => {
    expect(castSkill(makeState('warrior', { status: 'cleared' }), 'mightySlash').ok).toBe(false);
  });
});
