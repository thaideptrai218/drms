import { expect, it } from 'vitest';
import { type AskRedirect, createLinkOpener, isPublicAddress } from '../src/links/open-maps-link.ts';

const START = 'https://maps.app.goo.gl/start';
/** Answers from a list of redirects and records what was asked. */
function opener(redirects: Record<string, string | null | Error>) {
  const asked: string[] = [];
  const ask: AskRedirect = async (url) => {
    asked.push(url.href);
    const answer = redirects[url.href] ?? null;
    if (answer instanceof Error) throw answer;
    return answer;
  };
  return { open: createLinkOpener(ask), asked };
}

it('stops as soon as an address states the point', async () => {
  const { open, asked } = opener({ [START]: 'https://maps.google.com?q=20.8257,105.3518&entry=gps' });
  expect(await open(START)).toEqual({ kind: 'found', location: { lat: 20.8257, lng: 105.3518 } });
  expect(asked).toEqual([START]);
});

it('needs no network for a link with coordinates', async () => {
  const { open, asked } = opener({});
  expect((await open('https://www.google.com/maps?q=20.8,105.3')).kind).toBe('found');
  expect(asked).toEqual([]);
});

it.each([
  'https://evil.example/maps?q=20.8,105.3',
  'http://127.0.0.1/admin',
  'https://169.254.169.254/latest/meta-data',
  'https://google.com.evil.example/maps',
  'http://maps.google.com:22/',
  'file:///etc/passwd',
])('never follows a redirect to %s', async (target) => {
  const { open, asked } = opener({ [START]: target });
  expect(await open(START)).toEqual({ kind: 'unclear' });
  expect(asked).toEqual([START]);
});

it('gives up on loops and tells a broken connection from a useless link', async () => {
  const loop = opener({ [START]: START });
  expect(await loop.open(START)).toEqual({ kind: 'unclear' });
  expect(loop.asked.length).toBeLessThanOrEqual(6);
  expect(await opener({ [START]: new Error('reset') }).open(START)).toEqual({ kind: 'unavailable' });
  expect(await opener({ [START]: 'https://www.google.com/sorry/index?continue=x' }).open(START)).toEqual({ kind: 'unavailable' });
  expect(await opener({}).open('https://example.com/')).toEqual({ kind: 'unclear' });
});

it.each([
  ['142.250.1.1', true], ['2404:6800:4005::1', true], ['127.0.0.1', false], ['10.1.2.3', false], ['172.20.0.1', false],
  ['192.168.1.1', false], ['169.254.169.254', false], ['100.64.0.1', false], ['0.0.0.0', false],
  ['::1', false], ['fd00::1', false], ['fe80::1', false], ['::ffff:10.0.0.1', false],
])('knows whether %s is public', (address, expected) => {
  expect(isPublicAddress(address)).toBe(expected);
});
