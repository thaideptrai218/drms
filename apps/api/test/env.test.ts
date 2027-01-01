import { expect, it } from 'vitest';
import { readEnv } from '../src/env.ts';

it('runs without any configuration on a developer machine', () => {
  expect(readEnv({ DATABASE_URL: '' })).toMatchObject({ PORT: 4000, DATABASE_URL: undefined });
});

it('refuses to start in production without a database', () => {
  expect(() => readEnv({ NODE_ENV: 'production' })).toThrow(/DATABASE_URL/);
});

it('refuses to start in production with the development secret or address', () => {
  const production = { NODE_ENV: 'production', DATABASE_URL: 'postgres://db' };
  expect(() => readEnv({ ...production, WEB_ORIGIN: 'https://drms.example' })).toThrow(/BETTER_AUTH_SECRET/);
  expect(() => readEnv({ ...production, BETTER_AUTH_SECRET: 's'.repeat(32) })).toThrow(/WEB_ORIGIN/);
});

it('reads several web addresses and ignores a trailing slash', () => {
  expect(readEnv({ WEB_ORIGIN: 'https://a.example/, https://b.example' }).WEB_ORIGIN).toEqual([
    'https://a.example',
    'https://b.example',
  ]);
});

it('names a bad variable without printing its value', () => {
  expect(() => readEnv({ PORT: 'hunter2' })).toThrow(/^(?!.*hunter2).*PORT/);
});
