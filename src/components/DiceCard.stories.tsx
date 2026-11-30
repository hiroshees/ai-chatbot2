import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { expect, within } from 'storybook/test';
import { stateOf } from '@/test/chat-stream';
import { DiceCard } from './DiceCard';

const check = {
  roll: 9,
  modifier: 3,
  total: 12,
  target: 12,
  success: true,
  critical: false,
  fumble: false,
};

const meta = {
  title: '部品/ダイス判定',
  component: DiceCard,
  args: {
    input: {
      purpose: 'attack',
      kind: 'power',
      difficulty: 'normal',
      reason: 'カラクリガニに斬りかかる',
    },
    output: {
      ok: true,
      state: stateOf(),
      check,
      attack: { result: 'hit', damage: 0, reward: 0, enemyName: 'カラクリガニ' },
    },
  },
  decorators: [
    (Story) => (
      <div style={{ maxWidth: 560, padding: 16 }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof DiceCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const 命中: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText('成功')).toBeVisible();
    await expect(canvas.getByText('カラクリガニに一撃を与えた！')).toBeVisible();
  },
};

export const 会心で撃破: Story = {
  args: {
    output: {
      ok: true,
      state: stateOf(),
      check: { ...check, roll: 20, total: 23, critical: true },
      attack: { result: 'defeated', damage: 0, reward: 18, enemyName: 'カラクリガニ' },
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText('会心！')).toBeVisible();
    await expect(canvas.getByText('カラクリガニを倒した！ 18G を手に入れた')).toBeVisible();
  },
};

export const 痛恨で反撃: Story = {
  args: {
    output: {
      ok: true,
      state: stateOf(),
      check: { ...check, roll: 1, total: 4, success: false, fumble: true },
      attack: { result: 'damaged', damage: 3, reward: 0, enemyName: 'カラクリガニ' },
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText('痛恨…')).toBeVisible();
    await expect(canvas.getByText('反撃を受けて 3 のダメージ！')).toBeVisible();
  },
};
