import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { TitleScreen } from './TitleScreen';

describe('TitleScreen', () => {
  it('タイトルと2つのボタンを表示する', () => {
    render(<TitleScreen canContinue onNewGame={() => {}} onContinue={() => {}} />);
    expect(screen.getByRole('heading', { name: '黒霧と暁の宝珠' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'はじめから' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'つづきから' })).toBeEnabled();
  });

  it('セーブがなければ「つづきから」は押せない', () => {
    render(<TitleScreen canContinue={false} onNewGame={() => {}} onContinue={() => {}} />);
    expect(screen.getByRole('button', { name: 'つづきから' })).toBeDisabled();
  });

  it('ボタンを押すと対応する処理を呼ぶ', async () => {
    const onNewGame = vi.fn();
    const onContinue = vi.fn();
    render(<TitleScreen canContinue onNewGame={onNewGame} onContinue={onContinue} />);
    await userEvent.click(screen.getByRole('button', { name: 'はじめから' }));
    await userEvent.click(screen.getByRole('button', { name: 'つづきから' }));
    expect(onNewGame).toHaveBeenCalledOnce();
    expect(onContinue).toHaveBeenCalledOnce();
  });
});
