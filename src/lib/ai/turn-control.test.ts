import { describe, expect, it } from 'vitest';
import { hasNarration, isTurnEnded, needsNarration, shouldStopTurn } from './turn-control';

const step = (text: string, ...toolNames: string[]) => ({
  text,
  toolCalls: toolNames.map((toolName) => ({ toolName })),
});

describe('isTurnEnded', () => {
  it('presentChoices か endGame を呼んだらターン終了', () => {
    expect(isTurnEnded([step('', 'rollCheck'), step('', 'presentChoices')])).toBe(true);
    expect(isTurnEnded([step('', 'endGame')])).toBe(true);
  });

  it('それ以外のツールだけなら終了していない', () => {
    expect(isTurnEnded([step('描写', 'rollCheck', 'updateStatus')])).toBe(false);
    expect(isTurnEnded([])).toBe(false);
  });
});

describe('hasNarration', () => {
  it('どこかのステップに描写があれば true', () => {
    expect(hasNarration([step('', 'rollCheck'), step('森が揺れた。', 'presentChoices')])).toBe(
      true,
    );
  });

  it('空白だけの文章は描写とみなさない', () => {
    expect(hasNarration([step('  \n ', 'presentChoices')])).toBe(false);
  });
});

describe('shouldStopTurn / needsNarration', () => {
  it('描写と選択肢がそろえば止める', () => {
    const steps = [step('', 'rollCheck'), step('一撃が命中した。', 'presentChoices')];
    expect(shouldStopTurn(steps)).toBe(true);
    expect(needsNarration(steps)).toBe(false);
  });

  it('描写なしで選択肢だけ出たら止めず、描写を書かせる', () => {
    const steps = [step('', 'rollCheck'), step('', 'presentChoices')];
    expect(shouldStopTurn(steps)).toBe(false);
    expect(needsNarration(steps)).toBe(true);
  });

  it('まだ選択肢が出ていなければ止めず、描写の催促もしない', () => {
    const steps = [step('', 'rollCheck')];
    expect(shouldStopTurn(steps)).toBe(false);
    expect(needsNarration(steps)).toBe(false);
  });
});
