/** [0, 1) の乱数を返す関数。本番は Math.random、テストでは固定値を注入する */
export type Rng = () => number;

export type CheckInput = { modifier: number; target: number };

export type CheckResult = {
  roll: number;
  modifier: number;
  total: number;
  target: number;
  success: boolean;
  /** 出目 20: 無条件で成功 */
  critical: boolean;
  /** 出目 1: 無条件で失敗 */
  fumble: boolean;
};

export function rollD20(rng: Rng = Math.random): number {
  const value = rng();
  // 範囲外の乱数を黙って丸めると出目が偏るので、注入ミスとして例外にする
  if (!(value >= 0 && value < 1)) {
    throw new RangeError(`乱数は [0, 1) の範囲である必要があります: ${value}`);
  }
  return Math.floor(value * 20) + 1;
}

/** 1d20 + 修正値 を目標値と比較する。出目 20 は必ず成功、出目 1 は必ず失敗 */
export function rollCheck({ modifier, target }: CheckInput, rng: Rng = Math.random): CheckResult {
  const roll = rollD20(rng);
  const total = roll + modifier;
  const critical = roll === 20;
  const fumble = roll === 1;
  const success = critical || (!fumble && total >= target);
  return { roll, modifier, total, target, success, critical, fumble };
}
