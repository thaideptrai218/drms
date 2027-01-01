import next from 'eslint-config-next';
import { defineConfig, globalIgnores } from 'eslint/config';
import tseslint from 'typescript-eslint';

export default defineConfig([
  globalIgnores(['**/.next/**', '**/dist/**', '**/next-env.d.ts', 'docs/**', '**/test-results/**', '**/playwright-report/**', 'apps/api/drizzle/**']),
  { files: ['apps/web/**/*.{ts,tsx}'], extends: [next], settings: { next: { rootDir: 'apps/web' }, react: { version: '19' } } },
  { files: ['apps/api/**/*.ts', 'packages/**/*.ts'], extends: [tseslint.configs.recommended],
    // `const { secret: _secret, ...rest }` is how a field is left out.
    rules: { '@typescript-eslint/no-unused-vars': ['error', { ignoreRestSiblings: true }] } },
]);
