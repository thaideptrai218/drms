import { configDefaults, defineConfig } from 'vitest/config';

// Browser tests have a runner of their own.
export default defineConfig({ test: { exclude: [...configDefaults.exclude, 'browser-test/**'] } });
