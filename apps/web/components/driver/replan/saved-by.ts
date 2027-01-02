import { STOP_MINUTES } from '@drms/shared';
import type { Answer } from './use-replan';

/** What not visiting some stops saves: the drive, and the time spent at each of them. */
export const savedBy = ({ now, next }: Pick<Answer, 'now' | 'next'>, stops: number) => ({
  minutes: Math.max(0, now.minutes - next.minutes + stops * STOP_MINUTES),
  km: Math.max(0, now.km - next.km),
});
