import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { expect, fn, userEvent, within } from 'storybook/test';
import { errorResponse, stateOf } from '@/test/chat-stream';
import { mockChatFetch } from '@/test/story-fetch';
import { Adventure } from './Adventure';

const meta = {
  title: '画面/冒険',
  component: Adventure,
  args: { initialState: stateOf('mage'), initialMessages: [], onExit: fn() },
} satisfies Meta<typeof Adventure>;

export default meta;
type Story = StoryObj<typeof meta>;

export const 選択肢で進む: Story = {
  beforeEach: () =>
    mockChatFetch([
      {
        text: '朝露に濡れるハルナ村。',
        state: stateOf('mage', { turn: 2 }),
        choices: ['森へ向かう', '村を見回る'],
      },
      {
        text: '霧の小坊主が現れた。',
        state: stateOf('mage', {
          turn: 3,
          battle: {
            enemyId: 'mistMonk',
            successes: 0,
            required: 1,
            fleeable: true,
            shielded: false,
          },
        }),
        tools: [
          {
            name: 'startBattle',
            input: { enemyId: 'mistMonk' },
            output: {
              ok: true,
              state: stateOf('mage'),
              enemyName: 'キリボウズ',
              required: 1,
              fleeable: true,
            },
          },
        ],
        choices: ['ブレイズを放つ', '逃げる'],
      },
    ]),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(await canvas.findByRole('button', { name: '▶ 森へ向かう' }));
    await expect(await canvas.findByText('霧の小坊主が現れた。')).toBeVisible();
    await expect(canvas.getByText('戦闘中')).toBeVisible();
    await expect(canvas.getByRole('button', { name: '▶ ブレイズを放つ' })).toBeEnabled();
  },
};

export const エラーから再試行: Story = {
  beforeEach: () =>
    mockChatFetch([
      () => errorResponse(429, 'Gemini API が混み合っています。'),
      { text: '改めて、ハルナ村の朝。', state: stateOf('mage', { turn: 2 }), choices: ['A', 'B'] },
    ]),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(await canvas.findByRole('alert')).toHaveTextContent(
      'Gemini API が混み合っています。',
    );
    await userEvent.click(canvas.getByRole('button', { name: '再試行' }));
    await expect(await canvas.findByText('改めて、ハルナ村の朝。')).toBeVisible();
  },
};

export const ゲームオーバー: Story = {
  beforeEach: () =>
    mockChatFetch([
      {
        text: '魔王の雷が身を貫いた……。',
        state: stateOf('mage', { hp: 0, status: 'gameover', turn: 24 }),
        tools: [
          {
            name: 'endGame',
            input: { result: 'gameover' },
            output: { ok: true, result: 'gameover' },
          },
        ],
      },
    ]),
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const ending = await canvas.findByRole('region', { name: 'エンディング' });
    await expect(ending).toHaveTextContent('GAME OVER');
    await userEvent.click(canvas.getByRole('button', { name: 'タイトルへ戻る' }));
    await expect(args.onExit).toHaveBeenCalledOnce();
  },
};
