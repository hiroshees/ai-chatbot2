import type { StorybookConfig } from '@storybook/nextjs-vite';

const config: StorybookConfig = {
  stories: ['../src/**/*.stories.@(ts|tsx)'],
  addons: ['@storybook/addon-vitest'],
  framework: { name: '@storybook/nextjs-vite', options: {} },
  // 匿名の利用統計を外部へ送らない
  core: { disableTelemetry: true },
};

export default config;
