import { defineConfig } from 'vitest/config';
import path from 'node:path';

export default defineConfig({
  resolve: {
    alias: { '@': path.resolve(import.meta.dirname, 'src') },
  },
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
    // フェーズ1でテストを追加するまでは、テストが0件でも失敗にしない
    passWithNoTests: true,
  },
});
