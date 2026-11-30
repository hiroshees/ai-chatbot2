import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { MAX_NAME_LENGTH } from '@/lib/game/state';
import { CharacterCreate } from './CharacterCreate';

const setup = () => {
  const onStart = vi.fn();
  const onBack = vi.fn();
  render(<CharacterCreate onStart={onStart} onBack={onBack} />);
  return { onStart, onBack };
};

describe('CharacterCreate', () => {
  it('3つの職業と、それぞれの初期ステータス・技を表示する', () => {
    setup();
    expect(screen.getByRole('radio', { name: /戦士/ })).toBeChecked();
    expect(screen.getByRole('radio', { name: /魔法使い/ })).not.toBeChecked();
    expect(screen.getByRole('radio', { name: /僧侶/ })).not.toBeChecked();
    expect(screen.getByText('渾身斬り（MP 3）')).toBeInTheDocument();
    expect(screen.getByText('癒やしの祈り（MP 4）')).toBeInTheDocument();
  });

  it('名前を空のまま始めようとすると、エラーを出して進まない', async () => {
    const { onStart } = setup();
    await userEvent.click(screen.getByRole('button', { name: '冒険に出る' }));
    expect(screen.getByRole('alert')).toHaveTextContent(`1〜${MAX_NAME_LENGTH} 文字`);
    expect(screen.getByLabelText('勇者の名前')).toHaveAttribute('aria-invalid', 'true');
    expect(onStart).not.toHaveBeenCalled();
  });

  it('空白だけの名前も受け付けない', async () => {
    const { onStart } = setup();
    await userEvent.type(screen.getByLabelText('勇者の名前'), '   ');
    await userEvent.click(screen.getByRole('button', { name: '冒険に出る' }));
    expect(onStart).not.toHaveBeenCalled();
  });

  it('入力し直すとエラーは消える', async () => {
    setup();
    await userEvent.click(screen.getByRole('button', { name: '冒険に出る' }));
    await userEvent.type(screen.getByLabelText('勇者の名前'), 'リ');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it(`名前の入力欄は ${MAX_NAME_LENGTH} 文字までに制限する`, () => {
    setup();
    expect(screen.getByLabelText('勇者の名前')).toHaveAttribute(
      'maxLength',
      String(MAX_NAME_LENGTH),
    );
  });

  it('選んだ職業と、前後の空白を除いた名前で冒険を始める', async () => {
    const { onStart } = setup();
    await userEvent.type(screen.getByLabelText('勇者の名前'), ' リナ ');
    await userEvent.click(screen.getByRole('radio', { name: /魔法使い/ }));
    await userEvent.click(screen.getByRole('button', { name: '冒険に出る' }));
    expect(onStart).toHaveBeenCalledWith('リナ', 'mage');
  });

  it('「タイトルへ戻る」で戻る', async () => {
    const { onBack } = setup();
    await userEvent.click(screen.getByRole('button', { name: 'タイトルへ戻る' }));
    expect(onBack).toHaveBeenCalledOnce();
  });
});
