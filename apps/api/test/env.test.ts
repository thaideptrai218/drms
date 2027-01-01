import { expect, it } from 'vitest';
import { readEnv } from '../src/env.ts';

it('runs without any configuration on a developer machine', () => {
  expect(readEnv({ DATABASE_URL: '' })).toMatchObject({ PORT: 4000, DATABASE_URL: undefined });
});

it('refuses to start in production without a database', () => {
  expect(() => readEnv({ NODE_ENV: 'production' })).toThrow(/DATABASE_URL/);
});

it('names a bad variable without printing its value', () => {
  expect(() => readEnv({ PORT: 'hunter2' })).toThrow(/^(?!.*hunter2).*PORT/);
});
