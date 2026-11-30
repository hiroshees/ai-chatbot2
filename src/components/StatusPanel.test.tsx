import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { stateOf } from '@/test/chat-stream';
import { StatusPanel } from './StatusPanel';

describe('StatusPanel', () => {
  it('名前・職業・ターン・HP/MP・攻撃・防御・ゴールド・所持品を表示する', () => {
    render(<StatusPanel state={stateOf('mage', { hp: 10, mp: 7, gold: 123, turn: 4 })} />);
    expect(screen.getByRole('heading', { name: 'アレン' })).toBeInTheDocument();
    expect(screen.getByText('魔法使い')).toBeInTheDocument();
    expect(screen.getByText('ターン 4 / 30')).toBeInTheDocument();
    expect(screen.getByRole('meter', { name: 'HP' })).toHaveAttribute('aria-valuenow', '10');
    expect(screen.getByRole('meter', { name: 'HP' })).toHaveAttribute('aria-valuemax', '18');
    expect(screen.getByRole('meter', { name: 'MP' })).toHaveAttribute('aria-valuenow', '7');
    expect(screen.getByText('123G')).toBeInTheDocument();
    expect(screen.getByText('癒やしの葉')).toBeInTheDocument();
    expect(screen.getByText('×2')).toBeInTheDocument();
  });

  it('HP が最大値の 3 割以下なら警告色、それより多ければ通常色', () => {
    const { rerender } = render(<StatusPanel state={stateOf('warrior', { hp: 9 })} />);
    const bar = () => screen.getByRole('meter', { name: 'HP' }).firstElementChild;
    expect(bar()).toHaveClass('bg-hp');
    rerender(<StatusPanel state={stateOf('warrior', { hp: 10 })} />);
    expect(bar()).toHaveClass('bg-hp-safe');
  });

  it('所持品がなければ「なし」と表示する', () => {
    render(<StatusPanel state={stateOf('warrior', { items: [] })} />);
    expect(screen.getByText('なし')).toBeInTheDocument();
  });

  it('30 ターンを超えたら、実際のターン数に「終幕」を添える', () => {
    render(<StatusPanel state={stateOf('warrior', { turn: 31 })} />);
    expect(screen.getByText('ターン 31（終幕）')).toBeInTheDocument();
  });

  it('戦闘中は敵の名前と、撃破までの進み具合（●成功・○残り）を表示する', () => {
    const battle = {
      enemyId: 'gald' as const,
      successes: 1,
      required: 3,
      fleeable: false,
      shielded: true,
    };
    render(<StatusPanel state={stateOf('warrior', { battle })} />);
    const box = screen.getByText('戦闘中').parentElement!;
    expect(within(box).getByText('黒騎士ガルド')).toBeInTheDocument();
    expect(within(box).getByText('●○○')).toBeInTheDocument();
    expect(within(box).getByLabelText('撃破まで 2 回')).toBeInTheDocument();
    expect(box).toHaveTextContent('逃げられない・氷壁あり');
  });

  it('逃走できる戦闘では「逃走可」と表示する', () => {
    const battle = {
      enemyId: 'moleBeast' as const,
      successes: 0,
      required: 1,
      fleeable: true,
      shielded: false,
    };
    render(<StatusPanel state={stateOf('warrior', { battle })} />);
    expect(screen.getByText('逃走可')).toBeInTheDocument();
  });

  it('戦闘中でなければ戦闘欄は出さない', () => {
    render(<StatusPanel state={stateOf()} />);
    expect(screen.queryByText('戦闘中')).not.toBeInTheDocument();
  });
});
