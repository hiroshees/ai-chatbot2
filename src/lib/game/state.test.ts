import { describe, expect, it } from 'vitest';
import { createInitialState, gameStateSchema, MAX_NAME_LENGTH } from './state';

describe('createInitialState', () => {
  it('戦士は HP30・MP6・攻撃8・防御6・50G で始まる', () => {
    const state = createInitialState('アレン', 'warrior');
    expect(state).toMatchObject({
      name: 'アレン',
      job: 'warrior',
      hp: 30,
      maxHp: 30,
      mp: 6,
      maxMp: 6,
      attack: 8,
      defense: 6,
      gold: 50,
    });
  });

  it('魔法使いは HP18・MP20・攻撃3・防御3 で始まる', () => {
    const state = createInitialState('リナ', 'mage');
    expect(state).toMatchObject({ hp: 18, maxHp: 18, mp: 20, maxMp: 20, attack: 3, defense: 3 });
  });

  it('僧侶は HP24・MP16・攻撃5・防御5 で始まる', () => {
    const state = createInitialState('セナ', 'priest');
    expect(state).toMatchObject({ hp: 24, maxHp: 24, mp: 16, maxMp: 16, attack: 5, defense: 5 });
  });

  it('全職業共通で癒やしの葉を2個持ち、1ターン目・戦闘なし・フラグなしで始まる', () => {
    const state = createInitialState('アレン', 'mage');
    expect(state.items).toEqual([{ id: 'healingLeaf', count: 2 }]);
    expect(state.turn).toBe(1);
    expect(state.status).toBe('playing');
    expect(state.battle).toBeNull();
    expect(state.flags).toEqual({ spareGald: false, passedTrial: false });
  });

  it('名前の前後の空白は取り除く', () => {
    expect(createInitialState('  アレン　', 'warrior').name).toBe('アレン');
  });

  it('空白だけの名前は拒否する', () => {
    expect(() => createInitialState('   ', 'warrior')).toThrow();
  });

  it(`名前は ${MAX_NAME_LENGTH} 文字までは受け付け、それを超えると拒否する`, () => {
    expect(createInitialState('あ'.repeat(MAX_NAME_LENGTH), 'warrior').name).toHaveLength(
      MAX_NAME_LENGTH,
    );
    expect(() => createInitialState('あ'.repeat(MAX_NAME_LENGTH + 1), 'warrior')).toThrow();
  });

  it('存在しない職業は拒否する', () => {
    // 外部（フォーム・セーブデータ）から不正な値が来た場合を想定して型を外す
    expect(() => createInitialState('アレン', 'ninja' as never)).toThrow();
  });
});

describe('gameStateSchema', () => {
  const valid = createInitialState('アレン', 'warrior');

  it('初期状態はスキーマを満たす', () => {
    expect(gameStateSchema.safeParse(valid).success).toBe(true);
  });

  it('未知のフラグを含む状態は拒否する', () => {
    const invalid = { ...valid, flags: { ...valid.flags, killedKing: true } };
    expect(gameStateSchema.safeParse(invalid).success).toBe(false);
  });

  it('HP が最大値を超える状態は拒否する', () => {
    expect(gameStateSchema.safeParse({ ...valid, hp: 31 }).success).toBe(false);
  });

  it('MP が最大値を超える状態は拒否する', () => {
    expect(gameStateSchema.safeParse({ ...valid, mp: 7 }).success).toBe(false);
  });

  it('負のゴールドは拒否する', () => {
    expect(gameStateSchema.safeParse({ ...valid, gold: -1 }).success).toBe(false);
  });

  it('個数が0以下のアイテムは拒否する', () => {
    const invalid = { ...valid, items: [{ id: 'healingLeaf', count: 0 }] };
    expect(gameStateSchema.safeParse(invalid).success).toBe(false);
  });

  it('存在しないアイテムは拒否する', () => {
    const invalid = { ...valid, items: [{ id: 'legendarySword', count: 1 }] };
    expect(gameStateSchema.safeParse(invalid).success).toBe(false);
  });

  it('戦闘中の状態（成功回数が必要回数未満）は受け付ける', () => {
    const inBattle = {
      ...valid,
      battle: { enemyId: 'clockCrab', successes: 1, required: 2, fleeable: true, shielded: false },
    };
    expect(gameStateSchema.safeParse(inBattle).success).toBe(true);
  });

  it('成功回数が必要回数に達したままの戦闘は拒否する（撃破済みなら battle は null のはず）', () => {
    const invalid = {
      ...valid,
      battle: { enemyId: 'clockCrab', successes: 2, required: 2, fleeable: true, shielded: false },
    };
    expect(gameStateSchema.safeParse(invalid).success).toBe(false);
  });
});
