import { describe, expect, it } from 'vitest';
import { rollCheck, rollD20 } from './dice';

/** 出目 n（1〜20）を返す乱数関数を作る */
const fixedRoll = (n: number) => () => (n - 1) / 20;

describe('rollD20', () => {
  it('乱数 0 なら出目 1', () => {
    expect(rollD20(() => 0)).toBe(1);
  });

  it('乱数が 1 未満の最大値なら出目 20', () => {
    expect(rollD20(() => 0.9999999)).toBe(20);
  });

  it('乱数 0.5 なら出目 11', () => {
    expect(rollD20(() => 0.5)).toBe(11);
  });

  it('乱数が [0, 1) の範囲外なら例外にする', () => {
    expect(() => rollD20(() => 1)).toThrow();
    expect(() => rollD20(() => -0.1)).toThrow();
    expect(() => rollD20(() => Number.NaN)).toThrow();
  });
});

describe('rollCheck', () => {
  it('出目 + 修正値が目標値ちょうどなら成功する', () => {
    const result = rollCheck({ modifier: 3, target: 12 }, fixedRoll(9));
    expect(result).toEqual({
      roll: 9,
      modifier: 3,
      total: 12,
      target: 12,
      success: true,
      critical: false,
      fumble: false,
    });
  });

  it('目標値に1足りなければ失敗する', () => {
    const result = rollCheck({ modifier: 3, target: 12 }, fixedRoll(8));
    expect(result.total).toBe(11);
    expect(result.success).toBe(false);
  });

  it('出目 20 は合計が目標値に届かなくても成功（会心）', () => {
    const result = rollCheck({ modifier: 0, target: 30 }, fixedRoll(20));
    expect(result.success).toBe(true);
    expect(result.critical).toBe(true);
    expect(result.fumble).toBe(false);
  });

  it('出目 1 は合計が目標値を超えていても失敗（痛恨）', () => {
    const result = rollCheck({ modifier: 20, target: 8 }, fixedRoll(1));
    expect(result.total).toBe(21);
    expect(result.success).toBe(false);
    expect(result.fumble).toBe(true);
    expect(result.critical).toBe(false);
  });

  it('出目 2 は痛恨ではなく、合計で判定する', () => {
    const result = rollCheck({ modifier: 6, target: 8 }, fixedRoll(2));
    expect(result.success).toBe(true);
    expect(result.fumble).toBe(false);
  });

  it('出目 19 は会心ではなく、合計で判定する', () => {
    const result = rollCheck({ modifier: 0, target: 20 }, fixedRoll(19));
    expect(result.success).toBe(false);
    expect(result.critical).toBe(false);
  });
});
