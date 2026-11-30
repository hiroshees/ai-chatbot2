import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { expect, within } from 'storybook/test';
import { stateOf } from '@/test/chat-stream';
import { START_MESSAGE, StoryLog } from './StoryLog';

const meta = {
  title: '部品/物語ログ',
  component: StoryLog,
  args: {
    messages: [
      { id: 'u1', role: 'user', parts: [{ type: 'text', text: START_MESSAGE }] },
      {
        id: 'a1',
        role: 'assistant',
        parts: [{ type: 'text', text: '朝露に濡れるハルナ村。北の空には黒い霧が迫っている。' }],
      },
      { id: 'u2', role: 'user', parts: [{ type: 'text', text: 'ささやきの森へ向かう' }] },
      {
        id: 'a2',
        role: 'assistant',
        parts: [
          {
            type: 'tool-startBattle',
            toolCallId: 's',
            state: 'output-available',
            input: { enemyId: 'mistMonk' },
            output: {
              ok: true,
              state: stateOf(),
              enemyName: 'キリボウズ',
              required: 1,
              fleeable: true,
            },
          },
          {
            type: 'tool-rollCheck',
            toolCallId: 'r',
            state: 'output-available',
            input: {
              purpose: 'attack',
              kind: 'power',
              difficulty: 'normal',
              reason: '霧の小坊主を斬る',
            },
            output: {
              ok: true,
              state: stateOf(),
              check: {
                roll: 14,
                modifier: 3,
                total: 17,
                target: 12,
                success: true,
                critical: false,
                fumble: false,
              },
              attack: { result: 'defeated', damage: 0, reward: 10, enemyName: 'キリボウズ' },
            },
          },
          { type: 'text', text: '一閃。霧の小坊主はかき消えた。' },
        ],
      },
    ],
  },
  decorators: [
    (Story) => (
      <div style={{ maxWidth: 640, padding: 16 }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof StoryLog>;

export default meta;
type Story = StoryObj<typeof meta>;

export const 戦闘を含むログ: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText('― 冒険の始まり ―')).toBeVisible();
    await expect(canvas.getByText('▶ ささやきの森へ向かう')).toBeVisible();
    await expect(canvas.getByText(/キリボウズが現れた！/)).toBeVisible();
    await expect(canvas.getByRole('figure', { name: '判定 成功' })).toBeVisible();
    await expect(canvas.getByText('一閃。霧の小坊主はかき消えた。')).toBeVisible();
  },
};
