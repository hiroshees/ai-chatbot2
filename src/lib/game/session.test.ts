import { describe, expect, it } from 'vitest';
import { createGameSession, toolInputSchemas } from './session';
import type { ToolOutput } from './session';
import { createInitialState } from './state';
import type { GameState } from './state';
import type { JobId } from './world';

/** 出目 n（1〜20）を順に返す乱数関数 */
const rolls =
  (...values: number[]) =>
  () => {
    const n = values.shift();
    if (n === undefined) throw new Error('用意した出目を使い切りました');
    return (n - 1) / 20;
  };

const makeState = (job: JobId = 'warrior', overrides: Partial<GameState> = {}): GameState => ({
  ...createInitialState('アレン', job),
  ...overrides,
});

/** 成功した出力を前提に中身を取り出す */
function expectOk<T extends ToolOutput>(output: T): Extract<T, { ok: true }> {
  if (!output.ok) throw new Error(`失敗しました: ${output.error}`);
  return output as Extract<T, { ok: true }>;
}

describe('rollCheck', () => {
  it('得意な種類の判定には +3 がつく（戦士の力判定）', () => {
    const session = createGameSession(makeState('warrior'), rolls(9));
    const out = expectOk(
      session.rollCheck({
        purpose: 'other',
        kind: 'power',
        difficulty: 'normal',
        reason: '扉を押し開ける',
      }),
    );
    expect(out.check).toMatchObject({ roll: 9, modifier: 3, total: 12, target: 12, success: true });
  });

  it('得意でない種類の判定には修正がつかない', () => {
    const session = createGameSession(makeState('warrior'), rolls(9));
    const out = expectOk(
      session.rollCheck({
        purpose: 'other',
        kind: 'wisdom',
        difficulty: 'normal',
        reason: '謎解き',
      }),
    );
    expect(out.check).toMatchObject({ modifier: 0, total: 9, success: false });
  });

  it('難易度から目標値を決める', () => {
    const session = createGameSession(makeState(), rolls(10, 10));
    const easy = expectOk(
      session.rollCheck({ purpose: 'other', kind: 'heart', difficulty: 'easy', reason: '' }),
    );
    const hard = expectOk(
      session.rollCheck({ purpose: 'other', kind: 'heart', difficulty: 'hard', reason: '' }),
    );
    expect(easy.check.target).toBe(8);
    expect(hard.check.target).toBe(16);
  });

  it('技を使うと MP を消費し、判定ボーナスが加わる', () => {
    const state = makeState('mage', {
      battle: { enemyId: 'mistMonk', successes: 0, required: 1, fleeable: true, shielded: false },
    });
    const session = createGameSession(state, rolls(5));
    const out = expectOk(
      session.rollCheck({
        purpose: 'attack',
        kind: 'wisdom',
        difficulty: 'normal',
        skillId: 'blaze',
        reason: '',
      }),
    );
    // 出目5 + 得意3 + ブレイズ（霧系）8 = 16
    expect(out.check.total).toBe(16);
    expect(session.getState().mp).toBe(16);
  });

  it('回復・防御の技は判定には使えない', () => {
    const session = createGameSession(makeState('priest'), rolls(10));
    const out = session.rollCheck({
      purpose: 'other',
      kind: 'heart',
      difficulty: 'normal',
      skillId: 'healingPrayer',
      reason: '',
    });
    expect(out.ok).toBe(false);
    expect(session.getState().mp).toBe(16);
  });

  it('戦闘中の攻撃判定は撃破判定まで行い、報酬を得る', () => {
    const session = createGameSession(makeState(), rolls(15));
    expectOk(session.startBattle({ enemyId: 'moleBeast' }));
    const out = expectOk(
      session.rollCheck({ purpose: 'attack', kind: 'power', difficulty: 'normal', reason: '' }),
    );
    expect(out.attack).toMatchObject({ result: 'defeated', reward: 8, enemyName: 'モリモグラ' });
    expect(session.getState().gold).toBe(58);
    expect(session.getState().battle).toBeNull();
  });

  it('攻撃に失敗すると敵の攻撃を受ける', () => {
    const session = createGameSession(makeState(), rolls(2));
    expectOk(session.startBattle({ enemyId: 'clockCrab' }));
    const out = expectOk(
      session.rollCheck({ purpose: 'attack', kind: 'power', difficulty: 'normal', reason: '' }),
    );
    expect(out.attack).toMatchObject({ result: 'damaged', damage: 3 });
    expect(session.getState().hp).toBe(27);
  });

  it('戦闘中でなければ攻撃判定はできず、ダイスも振らない', () => {
    const session = createGameSession(makeState(), rolls());
    expect(
      session.rollCheck({ purpose: 'attack', kind: 'power', difficulty: 'normal', reason: '' }).ok,
    ).toBe(false);
  });

  it('逃走判定は難易度に関係なく「ふつう」で行い、成功すれば戦闘が終わる', () => {
    const session = createGameSession(makeState(), rolls(9));
    expectOk(session.startBattle({ enemyId: 'clockCrab' }));
    const out = expectOk(
      session.rollCheck({ purpose: 'flee', kind: 'power', difficulty: 'hard', reason: '' }),
    );
    expect(out.check.target).toBe(12);
    expect(out.flee).toMatchObject({ escaped: true });
    expect(session.getState().battle).toBeNull();
  });

  it('ボス戦では逃走判定そのものを拒否する（ダイスを振らない）', () => {
    const session = createGameSession(makeState(), rolls());
    expectOk(session.startBattle({ enemyId: 'gald' }));
    expect(
      session.rollCheck({ purpose: 'flee', kind: 'power', difficulty: 'normal', reason: '' }).ok,
    ).toBe(false);
  });
});

describe('updateStatus', () => {
  it('adjust: HP・ゴールド・アイテム・フラグをまとめて増減する', () => {
    const session = createGameSession(makeState(), rolls());
    expectOk(
      session.updateStatus({
        action: 'adjust',
        hp: -5,
        gold: 30,
        items: [{ id: 'starKey', delta: 1 }],
        flags: { passedTrial: true },
        reason: '試練を越えて鍵を得た',
      }),
    );
    const state = session.getState();
    expect(state).toMatchObject({ hp: 25, gold: 80 });
    expect(state.items).toContainEqual({ id: 'starKey', count: 1 });
    expect(state.flags.passedTrial).toBe(true);
  });

  it('adjust: 所持金を超える支払いは拒否し、状態を変えない', () => {
    const session = createGameSession(makeState(), rolls());
    expect(session.updateStatus({ action: 'adjust', gold: -60, reason: '' }).ok).toBe(false);
    expect(session.getState().gold).toBe(50);
  });

  it('useItem: 癒やしの葉を使う', () => {
    const session = createGameSession(makeState('warrior', { hp: 10 }), rolls());
    expectOk(session.updateStatus({ action: 'useItem', itemId: 'healingLeaf', reason: '' }));
    expect(session.getState().hp).toBe(25);
  });

  it('useItem: 戦闘中の煙玉で確実に逃げる', () => {
    const session = createGameSession(
      makeState('warrior', { items: [{ id: 'smokeBomb', count: 1 }] }),
      rolls(),
    );
    expectOk(session.startBattle({ enemyId: 'clockCrab' }));
    expectOk(session.updateStatus({ action: 'useItem', itemId: 'smokeBomb', reason: '' }));
    expect(session.getState().battle).toBeNull();
    expect(session.getState().items).toEqual([]);
  });

  it('useItem: itemId がなければ拒否する', () => {
    const session = createGameSession(makeState(), rolls());
    expect(session.updateStatus({ action: 'useItem', reason: '' }).ok).toBe(false);
  });

  it('useSkill: 癒やしの祈りで回復する', () => {
    const session = createGameSession(makeState('priest', { hp: 5 }), rolls());
    expectOk(session.updateStatus({ action: 'useSkill', skillId: 'healingPrayer', reason: '' }));
    expect(session.getState()).toMatchObject({ hp: 17, mp: 12 });
  });

  it('useSkill: 判定ボーナスの技は rollCheck で使うよう拒否する', () => {
    const session = createGameSession(makeState('warrior'), rolls());
    expect(
      session.updateStatus({ action: 'useSkill', skillId: 'mightySlash', reason: '' }).ok,
    ).toBe(false);
    expect(session.getState().mp).toBe(6);
  });

  it('buy: 値切り成功なら割引価格で買う', () => {
    const session = createGameSession(makeState(), rolls());
    expectOk(
      session.updateStatus({ action: 'buy', itemId: 'manaDrop', discounted: true, reason: '' }),
    );
    expect(session.getState().gold).toBe(30);
  });

  it('rest: 宿屋で全回復する', () => {
    const session = createGameSession(makeState('warrior', { hp: 1 }), rolls());
    expectOk(session.updateStatus({ action: 'rest', reason: '' }));
    expect(session.getState()).toMatchObject({ hp: 30, gold: 30 });
  });

  it('endBattle: 20ターン目以降はガルドとの戦闘を撃破せずに終えられる', () => {
    const session = createGameSession(makeState('warrior', { turn: 20 }), rolls());
    expectOk(session.startBattle({ enemyId: 'gald' }));
    expectOk(session.updateStatus({ action: 'endBattle', reason: 'ガルドが改心した' }));
    expect(session.getState().battle).toBeNull();
  });

  it('endBattle: 魔王戦は終えられない', () => {
    const session = createGameSession(makeState('warrior', { turn: 30 }), rolls());
    expectOk(session.startBattle({ enemyId: 'valgrim' }));
    expect(session.updateStatus({ action: 'endBattle', reason: '' }).ok).toBe(false);
    expect(session.getState().battle?.enemyId).toBe('valgrim');
  });
});

describe('ターンの終わり方', () => {
  it('presentChoices のあとに finish するとターンが進む', () => {
    const session = createGameSession(makeState(), rolls());
    expectOk(session.presentChoices({ choices: ['森へ進む', '村に戻る'] }));
    expect(session.finish()).toMatchObject({ turnComplete: true, state: { turn: 2 } });
  });

  it('presentChoices を呼ばずに終わったらターンは進まず、未完了になる', () => {
    const session = createGameSession(makeState(), rolls());
    expect(session.finish()).toMatchObject({ turnComplete: false, state: { turn: 1 } });
  });

  it('presentChoices のあとは同じターンでほかのツールを使えない', () => {
    const session = createGameSession(makeState(), rolls(10));
    expectOk(session.presentChoices({ choices: ['A', 'B'] }));
    expect(
      session.rollCheck({ purpose: 'other', kind: 'power', difficulty: 'easy', reason: '' }).ok,
    ).toBe(false);
    expect(session.presentChoices({ choices: ['C', 'D'] }).ok).toBe(false);
  });

  it('ゲームオーバーになったら presentChoices は拒否し、endGame を求める', () => {
    const session = createGameSession(makeState('warrior', { hp: 1 }), rolls());
    expectOk(session.updateStatus({ action: 'adjust', hp: -5, reason: '罠' }));
    const out = session.presentChoices({ choices: ['A', 'B'] });
    expect(out.ok).toBe(false);
    expect(!out.ok && out.error).toContain('endGame');
  });

  it('endGame(gameover) は HP が 0 のときだけ受け付け、ターンは進めない', () => {
    const alive = createGameSession(makeState(), rolls());
    expect(alive.endGame({ result: 'gameover' }).ok).toBe(false);

    const dead = createGameSession(makeState('warrior', { hp: 1 }), rolls());
    expectOk(dead.updateStatus({ action: 'adjust', hp: -1, reason: '' }));
    expectOk(dead.endGame({ result: 'gameover' }));
    expect(dead.finish()).toMatchObject({
      turnComplete: true,
      state: { turn: 1, status: 'gameover' },
    });
  });

  it('endGame(clear) はラスボスを倒したあとだけ受け付ける', () => {
    const session = createGameSession(makeState(), rolls(20));
    expect(session.endGame({ result: 'clear' }).ok).toBe(false);

    expectOk(session.startBattle({ enemyId: 'valgrim' }));
    // 必要成功回数 4 のうち 3 回成功済みにしておく
    const almost = createGameSession(
      { ...session.getState(), battle: { ...session.getState().battle!, successes: 3 } },
      rolls(20),
    );
    expectOk(
      almost.rollCheck({ purpose: 'attack', kind: 'power', difficulty: 'hard', reason: '' }),
    );
    expectOk(almost.endGame({ result: 'clear' }));
    expect(almost.finish().state.status).toBe('cleared');
  });
});

describe('toolInputSchemas', () => {
  it('presentChoices は 2〜4 個の選択肢だけを受け付ける', () => {
    const schema = toolInputSchemas.presentChoices;
    expect(schema.safeParse({ choices: ['A'] }).success).toBe(false);
    expect(schema.safeParse({ choices: ['A', 'B'] }).success).toBe(true);
    expect(schema.safeParse({ choices: ['A', 'B', 'C', 'D'] }).success).toBe(true);
    expect(schema.safeParse({ choices: ['A', 'B', 'C', 'D', 'E'] }).success).toBe(false);
  });

  it('updateStatus の adjust は1回の増減幅に上限がある（AI に大きな数値を捏造させない）', () => {
    const schema = toolInputSchemas.updateStatus;
    expect(schema.safeParse({ action: 'adjust', gold: 100, reason: '' }).success).toBe(true);
    expect(schema.safeParse({ action: 'adjust', gold: 101, reason: '' }).success).toBe(false);
    expect(schema.safeParse({ action: 'adjust', hp: -16, reason: '' }).success).toBe(false);
  });

  it('未知の敵 ID は受け付けない', () => {
    expect(toolInputSchemas.startBattle.safeParse({ enemyId: 'dragon' }).success).toBe(false);
  });
});

describe('rollCheck: 判定の前に弾くケース（ダイスを振らない）', () => {
  it('技の MP が足りなければエラーにし、出目も MP も消費しない', () => {
    const state = makeState('warrior', {
      mp: 2,
      battle: { enemyId: 'clockCrab', successes: 0, required: 2, fleeable: true, shielded: false },
    });
    const session = createGameSession(state, rolls());
    const out = session.rollCheck({
      purpose: 'attack',
      kind: 'power',
      difficulty: 'normal',
      skillId: 'mightySlash',
      reason: '',
    });
    expect(out.ok).toBe(false);
    expect(session.getState().mp).toBe(2);
  });

  it('逃走判定に技は使えない', () => {
    const session = createGameSession(makeState('mage'), rolls());
    expectOk(session.startBattle({ enemyId: 'clockCrab' }));
    const out = session.rollCheck({
      purpose: 'flee',
      kind: 'wisdom',
      difficulty: 'normal',
      skillId: 'blaze',
      reason: '',
    });
    expect(out.ok).toBe(false);
  });

  it('ゲームオーバー後は判定できない', () => {
    const session = createGameSession(makeState('warrior', { hp: 0, status: 'gameover' }), rolls());
    const out = session.rollCheck({
      purpose: 'other',
      kind: 'power',
      difficulty: 'easy',
      reason: '',
    });
    expect(out.ok).toBe(false);
    expect(!out.ok && out.error).toContain('endGame');
  });
});

describe('rollCheck: 逃走の失敗', () => {
  it('逃走に失敗すると戦闘は続き、反撃を受ける', () => {
    const session = createGameSession(makeState(), rolls(2));
    expectOk(session.startBattle({ enemyId: 'clockCrab' }));
    const out = expectOk(
      session.rollCheck({ purpose: 'flee', kind: 'power', difficulty: 'normal', reason: '' }),
    );
    expect(out.flee).toEqual({ escaped: false, damage: 3 });
    expect(session.getState().battle).not.toBeNull();
    expect(session.getState().hp).toBe(27);
  });
});

describe('startBattle / updateStatus: そのほかのエラー', () => {
  it('戦闘中に別の戦闘は始められない', () => {
    const session = createGameSession(makeState(), rolls());
    expectOk(session.startBattle({ enemyId: 'moleBeast' }));
    expect(session.startBattle({ enemyId: 'clockCrab' }).ok).toBe(false);
  });

  it('startBattle は敵の名前・必要回数・逃走可否を返す', () => {
    const session = createGameSession(makeState(), rolls());
    const out = expectOk(session.startBattle({ enemyId: 'gald' }));
    expect(out).toMatchObject({ enemyName: '黒騎士ガルド', required: 3, fleeable: false });
  });

  it('buy・useSkill は ID が抜けていれば拒否する', () => {
    const session = createGameSession(makeState(), rolls());
    expect(session.updateStatus({ action: 'buy', reason: '' }).ok).toBe(false);
    expect(session.updateStatus({ action: 'useSkill', reason: '' }).ok).toBe(false);
  });

  it('useSkill: 使えない技（他職業）は状態を変えずに拒否する', () => {
    const session = createGameSession(makeState('warrior', { hp: 10 }), rolls());
    expect(
      session.updateStatus({ action: 'useSkill', skillId: 'healingPrayer', reason: '' }).ok,
    ).toBe(false);
    expect(session.getState().hp).toBe(10);
  });

  it('useItem: 戦闘外で煙玉は使えない', () => {
    const session = createGameSession(
      makeState('warrior', { items: [{ id: 'smokeBomb', count: 1 }] }),
      rolls(),
    );
    expect(session.updateStatus({ action: 'useItem', itemId: 'smokeBomb', reason: '' }).ok).toBe(
      false,
    );
    expect(session.getState().items).toEqual([{ id: 'smokeBomb', count: 1 }]);
  });
});

describe('endGame: 二重呼び出し', () => {
  it('ターンを締めくくったあとの endGame は拒否する', () => {
    const session = createGameSession(makeState('warrior', { hp: 1 }), rolls());
    expectOk(session.updateStatus({ action: 'adjust', hp: -1, reason: '' }));
    expectOk(session.endGame({ result: 'gameover' }));
    expect(session.endGame({ result: 'gameover' }).ok).toBe(false);
  });

  it('presentChoices のあとの endGame も拒否する', () => {
    const session = createGameSession(makeState(), rolls());
    expectOk(session.presentChoices({ choices: ['A', 'B'] }));
    expect(session.endGame({ result: 'clear' }).ok).toBe(false);
  });
});
