import { describe, expect, it } from 'vitest';
import { advanceTurn, getChapter, getTurnPhase, turnInstruction } from './turn';
import { createInitialState } from './state';

describe('getTurnPhase', () => {
  it('19ターン目までは通常', () => {
    expect(getTurnPhase(1)).toBe('normal');
    expect(getTurnPhase(19)).toBe('normal');
  });

  it('20〜29ターン目はクライマックス', () => {
    expect(getTurnPhase(20)).toBe('climax');
    expect(getTurnPhase(29)).toBe('climax');
  });

  it('30ターン目以降は強制終幕', () => {
    expect(getTurnPhase(30)).toBe('finale');
    expect(getTurnPhase(31)).toBe('finale');
  });

  it('1未満や整数でないターン数は例外にする', () => {
    expect(() => getTurnPhase(0)).toThrow();
    expect(() => getTurnPhase(1.5)).toThrow();
  });
});

describe('getChapter', () => {
  it('ターン数に応じた章を返す（境界）', () => {
    expect(getChapter(4).name).toBe('序章');
    expect(getChapter(5).name).toBe('第1章');
    expect(getChapter(10).name).toBe('第1章');
    expect(getChapter(11).name).toBe('第2章');
    expect(getChapter(19).name).toBe('第2章');
    expect(getChapter(20).name).toBe('終章');
  });

  it('30ターンを超えても終章のまま', () => {
    expect(getChapter(35).name).toBe('終章');
  });
});

describe('turnInstruction', () => {
  it('通常時はボス戦や終幕を指示しない', () => {
    const text = turnInstruction(19);
    expect(text).toContain('19');
    expect(text).not.toContain('endGame');
    expect(text).not.toContain('クライマックス');
  });

  it('20ターン目はクライマックス（ボス戦）へ向かうよう指示する', () => {
    const text = turnInstruction(20);
    expect(text).toContain('クライマックス');
    expect(text).toContain('黒霧の城');
    // ガルド戦の途中でクライマックスを迎えた場合に、戦闘を終える手段を示す
    expect(text).toContain('endBattle');
  });

  it('30ターン目は最終決戦を始め、決着したら endGame を呼ぶよう指示する', () => {
    const text = turnInstruction(30);
    expect(text).toContain('最終決戦');
    expect(text).toContain('endGame');
  });
});

describe('advanceTurn', () => {
  it('ターン数を1進める', () => {
    const state = createInitialState('アレン', 'warrior');
    const next = advanceTurn(state);
    expect(next.ok && next.value.turn).toBe(2);
    expect(state.turn).toBe(1);
  });

  it('ゲーム終了後は進めない', () => {
    const state = { ...createInitialState('アレン', 'warrior'), status: 'cleared' as const };
    expect(advanceTurn(state).ok).toBe(false);
  });
});
