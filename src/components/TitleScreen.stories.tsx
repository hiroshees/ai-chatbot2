import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { expect, fn, userEvent, within } from 'storybook/test';
import { TitleScreen } from './TitleScreen';

const meta = {
  title: '画面/タイトル',
  component: TitleScreen,
  args: { canContinue: true, onNewGame: fn(), onContinue: fn() },
} satisfies Meta<typeof TitleScreen>;

export default meta;
type Story = StoryObj<typeof meta>;

export const セーブあり: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: 'つづきから' }));
    await expect(args.onContinue).toHaveBeenCalledOnce();
    await userEvent.click(canvas.getByRole('button', { name: 'はじめから' }));
    await expect(args.onNewGame).toHaveBeenCalledOnce();
  },
};

export const セーブなし: Story = {
  args: { canContinue: false },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole('button', { name: 'つづきから' })).toBeDisabled();
  },
};
