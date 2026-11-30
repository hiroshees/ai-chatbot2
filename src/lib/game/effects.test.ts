import { describe, expect, it } from 'vitest';
import { applyEffect, buyItem, isGameOver, restAtInn, consumeItem } from './effects';
import { createInitialState } from './state';
import type { GameState, Result } from './state';

/** 戦士（HP30/MP6/50G、癒やしの葉×2）をもとに一部を上書きした状態 */
const makeState = (overrides: Partial<GameState> = {}): GameState => ({
  ...createInitialState('アレン', 'warrior'),
  ...overrides,
});

/** 成功を前提に値を取り出す。失敗ならエラー文つきでテストを落とす */
function unwrap<T>(result: Result<T>): T {
  if (!result.ok) throw new Error(`失敗しました: ${result.error}`);
  return result.value;
}

describe('applyEffect: HP・MP', () => {
  it('ダメージで HP が減る', () => {
    expect(unwrap(applyEffect(makeState(), { hp: -10 })).hp).toBe(20);
  });

  it('最大値を超える回復は最大値で止まる', () => {
    const state = unwrap(applyEffect(makeState({ hp: 25 }), { hp: 100 }));
    expect(state.hp).toBe(30);
  });

  it('HP を超えるダメージは 0 で止まり、ゲームオーバーになる', () => {
    const state = unwrap(applyEffect(makeState({ hp: 5 }), { hp: -99 }));
    expect(state.hp).toBe(0);
    expect(state.status).toBe('gameover');
    expect(isGameOver(state)).toBe(true);
  });

  it('HP がちょうど 0 になってもゲームオーバー', () => {
    const state = unwrap(applyEffect(makeState({ hp: 5 }), { hp: -5 }));
    expect(state.hp).toBe(0);
    expect(state.status).toBe('gameover');
  });

  it('HP が 1 残ればゲームオーバーにならない', () => {
    const state = unwrap(applyEffect(makeState({ hp: 5 }), { hp: -4 }));
    expect(state.hp).toBe(1);
    expect(state.status).toBe('playing');
    expect(isGameOver(state)).toBe(false);
  });

  it('戦闘中に倒れたら戦闘は終わる', () => {
    const battle = {
      enemyId: 'moleBeast' as const,
      successes: 0,
      required: 1,
      fleeable: true,
      shielded: false,
    };
    const state = unwrap(applyEffect(makeState({ hp: 3, battle }), { hp: -3 }));
    expect(state.battle).toBeNull();
  });

  it('MP は 0〜最大値に収まる', () => {
    expect(unwrap(applyEffect(makeState({ mp: 2 }), { mp: -5 })).mp).toBe(0);
    expect(unwrap(applyEffect(makeState({ mp: 2 }), { mp: 50 })).mp).toBe(6);
  });

  it('整数でない増減は拒否する', () => {
    expect(applyEffect(makeState(), { hp: -1.5 }).ok).toBe(false);
  });
});

describe('applyEffect: ゴールド', () => {
  it('ゴールドを得る', () => {
    expect(unwrap(applyEffect(makeState(), { gold: 30 })).gold).toBe(80);
  });

  it('所持金ちょうどを支払うと 0 になる', () => {
    expect(unwrap(applyEffect(makeState(), { gold: -50 })).gold).toBe(0);
  });

  it('所持金を超える支払いはエラーにし、勝手に 0 にしない', () => {
    const result = applyEffect(makeState(), { gold: -51 });
    expect(result.ok).toBe(false);
  });
});

describe('applyEffect: アイテム', () => {
  it('新しいアイテムを得る', () => {
    const state = unwrap(applyEffect(makeState(), { items: [{ id: 'smokeBomb', delta: 1 }] }));
    expect(state.items).toContainEqual({ id: 'smokeBomb', count: 1 });
  });

  it('持っているアイテムは個数が増える', () => {
    const state = unwrap(applyEffect(makeState(), { items: [{ id: 'healingLeaf', delta: 3 }] }));
    expect(state.items).toEqual([{ id: 'healingLeaf', count: 5 }]);
  });

  it('個数が 0 になったアイテムは一覧から消える', () => {
    const state = unwrap(applyEffect(makeState(), { items: [{ id: 'healingLeaf', delta: -2 }] }));
    expect(state.items).toEqual([]);
  });

  it('持っている数より多くは減らせない', () => {
    expect(applyEffect(makeState(), { items: [{ id: 'healingLeaf', delta: -3 }] }).ok).toBe(false);
  });

  it('持っていないアイテムは減らせない', () => {
    expect(applyEffect(makeState(), { items: [{ id: 'manaDrop', delta: -1 }] }).ok).toBe(false);
  });
});

describe('applyEffect: フラグ・全体', () => {
  it('物語フラグを立てる', () => {
    const state = unwrap(applyEffect(makeState(), { flags: { passedTrial: true } }));
    expect(state.flags).toEqual({ spareGald: false, passedTrial: true });
  });

  it('一部が失敗したら何も適用しない（元の状態も変えない）', () => {
    const before = makeState();
    const result = applyEffect(before, { hp: -10, gold: -999 });
    expect(result.ok).toBe(false);
    expect(before.hp).toBe(30);
    expect(before.gold).toBe(50);
  });

  it('ゲームが終わったあとは状態を変えられない', () => {
    expect(applyEffect(makeState({ hp: 0, status: 'gameover' }), { hp: 10 }).ok).toBe(false);
  });
});

describe('consumeItem', () => {
  it('癒やしの葉で HP を 15 回復し、1個消費する', () => {
    const state = unwrap(consumeItem(makeState({ hp: 10 }), 'healingLeaf'));
    expect(state.hp).toBe(25);
    expect(state.items).toEqual([{ id: 'healingLeaf', count: 1 }]);
  });

  it('回復量が最大値を超える場合は最大値で止まる', () => {
    expect(unwrap(consumeItem(makeState({ hp: 28 }), 'healingLeaf')).hp).toBe(30);
  });

  it('魔力の雫で MP を 10 回復する', () => {
    const state = makeState({ mp: 0, items: [{ id: 'manaDrop', count: 1 }] });
    const after = unwrap(consumeItem(state, 'manaDrop'));
    expect(after.mp).toBe(6);
    expect(after.items).toEqual([]);
  });

  it('持っていないアイテムは使えない', () => {
    expect(consumeItem(makeState(), 'manaDrop').ok).toBe(false);
  });

  it('煙玉はここでは使えない（戦闘の逃走で使う）', () => {
    expect(consumeItem(makeState({ items: [{ id: 'smokeBomb', count: 1 }] }), 'smokeBomb').ok).toBe(
      false,
    );
  });
});

describe('buyItem', () => {
  it('定価で買うとゴールドが減り、アイテムが増える', () => {
    const state = unwrap(buyItem(makeState(), 'manaDrop'));
    expect(state.gold).toBe(25);
    expect(state.items).toContainEqual({ id: 'manaDrop', count: 1 });
  });

  it('値切りに成功していれば2割引きになる', () => {
    expect(unwrap(buyItem(makeState(), 'manaDrop', { discounted: true })).gold).toBe(30);
    expect(unwrap(buyItem(makeState(), 'smokeBomb', { discounted: true })).gold).toBe(38);
  });

  it('複数個まとめて買える', () => {
    const state = unwrap(buyItem(makeState(), 'healingLeaf', { quantity: 3 }));
    expect(state.gold).toBe(20);
    expect(state.items).toEqual([{ id: 'healingLeaf', count: 5 }]);
  });

  it('所持金ちょうどなら買える', () => {
    expect(unwrap(buyItem(makeState({ gold: 25 }), 'manaDrop')).gold).toBe(0);
  });

  it('所持金が足りなければ買えない', () => {
    expect(buyItem(makeState({ gold: 24 }), 'manaDrop').ok).toBe(false);
  });

  it('非売品は買えない', () => {
    expect(buyItem(makeState(), 'starKey').ok).toBe(false);
  });

  it('個数が 1 未満なら拒否する', () => {
    expect(buyItem(makeState(), 'healingLeaf', { quantity: 0 }).ok).toBe(false);
  });
});

describe('restAtInn', () => {
  it('20G で HP・MP が全回復する', () => {
    const state = unwrap(restAtInn(makeState({ hp: 1, mp: 0 })));
    expect(state).toMatchObject({ hp: 30, mp: 6, gold: 30 });
  });

  it('所持金がちょうど 20G なら泊まれる', () => {
    expect(unwrap(restAtInn(makeState({ gold: 20 }))).gold).toBe(0);
  });

  it('所持金が 20G 未満なら泊まれない', () => {
    expect(restAtInn(makeState({ gold: 19 })).ok).toBe(false);
  });

  it('戦闘中は泊まれない', () => {
    const battle = {
      enemyId: 'moleBeast' as const,
      successes: 0,
      required: 1,
      fleeable: true,
      shielded: false,
    };
    expect(restAtInn(makeState({ battle })).ok).toBe(false);
  });
});

describe('consumeItem: 回復以外のアイテム', () => {
  it('星の鍵は「使う」ことができず、所持数も変わらない', () => {
    const state = makeState({ items: [{ id: 'starKey', count: 1 }] });
    const result = consumeItem(state, 'starKey');
    expect(result.ok).toBe(false);
    expect(state.items).toEqual([{ id: 'starKey', count: 1 }]);
  });
});

describe('applyEffect: そのほかの検証', () => {
  it('アイテムの増減が整数でなければ拒否する', () => {
    expect(applyEffect(makeState(), { items: [{ id: 'healingLeaf', delta: 0.5 }] }).ok).toBe(false);
  });

  it('複数のアイテム変更のうち1つでも不足があれば、すべて適用しない', () => {
    const before = makeState();
    const result = applyEffect(before, {
      items: [
        { id: 'smokeBomb', delta: 1 },
        { id: 'manaDrop', delta: -1 },
      ],
    });
    expect(result.ok).toBe(false);
    expect(before.items).toEqual([{ id: 'healingLeaf', count: 2 }]);
  });
});
