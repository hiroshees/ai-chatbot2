import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { expect, within } from 'storybook/test';
import { stateOf } from '@/test/chat-stream';
import { StatusPanel } from './StatusPanel';

const meta = {
  title: '部品/ステータス',
  component: StatusPanel,
  args: { state: stateOf('warrior') },
  decorators: [
    (Story) => (
      <div style={{ maxWidth: 280, padding: 16 }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof StatusPanel>;

export default meta;
type Story = StoryObj<typeof meta>;

export const 通常: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole('meter', { name: 'HP' })).toHaveAttribute('aria-valuenow', '30');
    await expect(canvas.getByText('50G')).toBeVisible();
  },
};

export const HPが少ない: Story = {
  args: { state: stateOf('mage', { hp: 4, mp: 2 }) },
  play: async ({ canvasElement }) => {
    const bar = within(canvasElement).getByRole('meter', { name: 'HP' }).firstElementChild;
    await expect(bar).toHaveClass('bg-hp');
  },
};

export const ボス戦中: Story = {
  args: {
    state: stateOf('priest', {
      turn: 22,
      battle: { enemyId: 'valgrim', successes: 2, required: 4, fleeable: false, shielded: false },
      items: [
        { id: 'healingLeaf', count: 1 },
        { id: 'starKey', count: 1 },
      ],
    }),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText('魔王ヴァルグリム')).toBeVisible();
    await expect(canvas.getByText('●●○○')).toBeVisible();
    await expect(canvas.getByText('逃げられない')).toBeVisible();
  },
};
