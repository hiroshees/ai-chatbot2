import { describe, expect, it } from 'vitest';
import { buildSystemPrompt } from './prompt';
import { createInitialState } from './state';
import type { GameState } from './state';
import { turnInstruction } from './turn';

const makeState = (overrides: Partial<GameState> = {}): GameState => ({
  ...createInitialState('アレン', 'mage'),
  ...overrides,
});

describe('buildSystemPrompt', () => {
  it('現在のステータス（名前・職業・HP/MP・ゴールド・所持品）を含む', () => {
    const prompt = buildSystemPrompt(makeState({ hp: 7, gold: 123 }));
    expect(prompt).toContain('アレン');
    expect(prompt).toContain('魔法使い');
    expect(prompt).toContain('HP 7/18');
    expect(prompt).toContain('MP 20/20');
    expect(prompt).toContain('123G');
    expect(prompt).toContain('癒やしの葉 ×2');
  });

  it('所持品がなければ「なし」と書く', () => {
    expect(buildSystemPrompt(makeState({ items: [] }))).toContain('所持品: なし');
  });

  it('自分の職業の技を ID つきで含み、ほかの職業の技は含まない', () => {
    const prompt = buildSystemPrompt(makeState());
    expect(prompt).toContain('blaze');
    expect(prompt).toContain('frostWall');
    expect(prompt).not.toContain('mightySlash');
    expect(prompt).not.toContain('healingPrayer');
  });

  it('startBattle に渡す敵 ID と、アイテム ID を含む', () => {
    const prompt = buildSystemPrompt(makeState());
    expect(prompt).toContain('valgrim');
    expect(prompt).toContain('clockCrab');
    expect(prompt).toContain('smokeBomb');
  });

  it('戦闘中なら敵の名前と撃破までの成功回数を含む', () => {
    const battle = {
      enemyId: 'clockCrab' as const,
      successes: 1,
      required: 2,
      fleeable: true,
      shielded: false,
    };
    const prompt = buildSystemPrompt(makeState({ battle }));
    expect(prompt).toContain('戦闘中: カラクリガニ');
    expect(prompt).toContain('成功 1/2');
  });

  it('戦闘中でなければ「戦闘: なし」と書く', () => {
    expect(buildSystemPrompt(makeState())).toContain('戦闘: なし');
  });

  it('立っている物語フラグだけを書く', () => {
    const prompt = buildSystemPrompt(makeState({ flags: { spareGald: true, passedTrial: false } }));
    expect(prompt).toContain('ガルドにとどめを刺さなかった');
    expect(prompt).not.toContain('ザイラスの試練に成功した');
  });

  it('ターン数に応じた指示を含み、20・30ターン目で指示が変わる', () => {
    const at19 = buildSystemPrompt(makeState({ turn: 19 }));
    const at20 = buildSystemPrompt(makeState({ turn: 20 }));
    const at30 = buildSystemPrompt(makeState({ turn: 30 }));
    expect(at19).toContain(turnInstruction(19));
    expect(at20).toContain(turnInstruction(20));
    expect(at30).toContain(turnInstruction(30));
    expect(at19).not.toContain('クライマックス');
    expect(at20).toContain('クライマックス');
    expect(at30).toContain('最終ターン');
  });

  it('毎ターン最後に presentChoices を呼ぶルールを含む', () => {
    expect(buildSystemPrompt(makeState())).toContain('presentChoices');
  });

  it('戦闘中は場面を移さず、撃破せずに終えるときは endBattle を使うルールを含む', () => {
    const prompt = buildSystemPrompt(makeState());
    expect(prompt).toContain('戦闘中は場面を移さない');
    expect(prompt).toContain('endBattle');
  });

  it('ボス戦の前に準備の選択肢を出すルールを含む', () => {
    expect(buildSystemPrompt(makeState())).toContain('ボスとの戦闘を始める前');
  });

  describe('HP が少ないときの回復の促し（魔法使い 最大HP 18）', () => {
    it('HP が最大値の 1/3 ちょうど（6）なら、回復の選択肢を求める', () => {
      expect(buildSystemPrompt(makeState({ hp: 6 }))).toContain('回復できる選択肢を必ず1つ含める');
    });

    it('HP が 1/3 を超えていれば（7）、回復の選択肢は求めない', () => {
      expect(buildSystemPrompt(makeState({ hp: 7 }))).not.toContain(
        '回復できる選択肢を必ず1つ含める',
      );
    });
  });
});
