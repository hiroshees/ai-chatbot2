import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { expect, fn, userEvent, within } from 'storybook/test';
import { CharacterCreate } from './CharacterCreate';

const meta = {
  title: '画面/キャラ作成',
  component: CharacterCreate,
  args: { onStart: fn(), onBack: fn() },
} satisfies Meta<typeof CharacterCreate>;

export default meta;
type Story = StoryObj<typeof meta>;

export const 初期表示: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole('radio', { name: /戦士/ })).toBeChecked();
  },
};

export const 名前が空: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: '冒険に出る' }));
    await expect(canvas.getByRole('alert')).toHaveTextContent(
      '名前を 1〜12 文字で入力してください',
    );
    await expect(args.onStart).not.toHaveBeenCalled();
  },
};

export const 魔法使いで出発: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await userEvent.type(canvas.getByLabelText('勇者の名前'), 'リナ');
    await userEvent.click(canvas.getByRole('radio', { name: /魔法使い/ }));
    await userEvent.click(canvas.getByRole('button', { name: '冒険に出る' }));
    await expect(args.onStart).toHaveBeenCalledWith('リナ', 'mage');
  },
};
