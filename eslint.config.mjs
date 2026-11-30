import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';
import prettier from 'eslint-config-prettier/flat';

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // 書式は Prettier に任せ、ESLint の書式ルールと衝突させない
  prettier,
  globalIgnores([
    '.next/**',
    'out/**',
    'build/**',
    'next-env.d.ts',
    // テスト・ビルドの生成物（.gitignore 対象）は lint しない
    'coverage/**',
    'test-results/**',
    'storybook-static/**',
  ]),
]);

export default eslintConfig;
