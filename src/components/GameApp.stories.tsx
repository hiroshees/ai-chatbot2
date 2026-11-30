import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { expect, userEvent, within } from 'storybook/test';
import { stateOf } from '@/test/chat-stream';
import { mockChatFetch } from '@/test/story-fetch';
import { GameApp } from './GameApp';

const meta = {
  title: 'アプリ/全体の流れ',
  component: GameApp,
} satisfies Meta<typeof GameApp>;

export default meta;
type Story = StoryObj<typeof meta>;

export const はじめから冒険へ: Story = {
  beforeEach: () =>
    mockChatFetch([
      {
        text: '僧侶セナの旅が始まった。',
        state: stateOf('priest', { name: 'セナ', turn: 2 }),
        choices: ['A', 'B'],
      },
    ]),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: 'はじめから' }));
    await userEvent.type(canvas.getByLabelText('勇者の名前'), 'セナ');
    await userEvent.click(canvas.getByRole('radio', { name: /僧侶/ }));
    await userEvent.click(canvas.getByRole('button', { name: '冒険に出る' }));
    await expect(await canvas.findByText('僧侶セナの旅が始まった。')).toBeVisible();
    await expect(canvas.getByRole('heading', { name: 'セナ' })).toBeVisible();
  },
};
