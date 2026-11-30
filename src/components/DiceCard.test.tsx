import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { CheckResult } from '@/lib/game/dice';
import type { ToolInput } from '@/lib/game/session';
import { stateOf } from '@/test/chat-stream';
import { DiceCard } from './DiceCard';

const input: ToolInput<'rollCheck'> = {
  purpose: 'attack',
  kind: 'power',
  difficulty: 'normal',
  reason: 'カラクリガニを斬る',
};

const check = (overrides: Partial<CheckResult> = {}): CheckResult => ({
  roll: 10,
  modifier: 3,
  total: 13,
  target: 12,
  success: true,
  critical: false,
  fumble: false,
  ...overrides,
});

type Output = Parameters<typeof DiceCard>[0]['output'];
const renderCard = (output: Partial<Output>, cardInput = input) =>
  render(
    <DiceCard
      input={cardInput}
      output={{ ok: true, state: stateOf(), check: check(), ...output }}
    />,
  );

describe('DiceCard: 出目と成否', () => {
  it('判定の種類・理由・出目・修正値・合計・目標値を表示する', () => {
    renderCard({});
    expect(screen.getByText(/力（戦闘・突破）の判定/)).toBeInTheDocument();
    expect(screen.getByText('カラクリガニを斬る')).toBeInTheDocument();
    expect(screen.getByText('10')).toBeInTheDocument();
    expect(screen.getByText(/\+ 3 = 13（目標 12）/)).toBeInTheDocument();
    expect(screen.getByText('成功')).toBeInTheDocument();
  });

  it('失敗なら「失敗」', () => {
    renderCard({ check: check({ roll: 5, total: 8, success: false }) });
    expect(screen.getByText('失敗')).toBeInTheDocument();
  });

  it('出目 20 は「会心！」、出目 1 は「痛恨…」として強調する', () => {
    const { unmount } = renderCard({ check: check({ roll: 20, total: 23, critical: true }) });
    expect(screen.getByText('会心！')).toHaveClass('animate-pulse');
    unmount();
    renderCard({ check: check({ roll: 1, total: 4, success: false, fumble: true }) });
    expect(screen.getByText('痛恨…')).toHaveClass('animate-pulse');
  });

  it('修正値が負なら「−」で表示する', () => {
    renderCard({ check: check({ modifier: -2, total: 8 }) });
    expect(screen.getByText(/− 2 = 8/)).toBeInTheDocument();
  });

  it('理由が空なら理由の欄は出さない', () => {
    renderCard({}, { ...input, reason: '' });
    expect(screen.queryByText('カラクリガニを斬る')).not.toBeInTheDocument();
  });
});

describe('DiceCard: 攻撃・逃走の結末', () => {
  const attack = (result: 'hit' | 'defeated' | 'damaged' | 'blocked', damage = 0, reward = 0) => ({
    attack: { result, damage, reward, enemyName: 'カラクリガニ' },
  });

  it.each([
    ['命中', attack('hit'), 'カラクリガニに一撃を与えた！'],
    ['撃破（報酬あり）', attack('defeated', 0, 18), 'カラクリガニを倒した！ 18G を手に入れた'],
    ['撃破（報酬なし）', attack('defeated'), 'カラクリガニを倒した！'],
    ['被ダメージ', attack('damaged', 3), '反撃を受けて 3 のダメージ！'],
    ['氷壁で防御', attack('blocked'), '氷壁が反撃を防いだ！'],
    ['逃走成功', { flee: { escaped: true, damage: 0 } }, 'うまく逃げ切った！'],
    ['逃走失敗', { flee: { escaped: false, damage: 4 } }, '逃げられない！ 4 のダメージ！'],
  ])('%s', (_, output, text) => {
    renderCard(output);
    expect(screen.getByText(text)).toBeInTheDocument();
  });

  it('戦闘以外の判定では結末の一文は出さない', () => {
    const { container } = renderCard({});
    expect(container.querySelectorAll('p')).toHaveLength(0);
  });
});
