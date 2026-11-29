import { randomBytes } from 'node:crypto';
import { context, reddit } from '@devvit/web/server';
import type { Env } from '../shared/service.ts';
import { redisKv } from './kv.ts';

const secret = (): string => randomBytes(18).toString('base64url');

export async function currentEnv(): Promise<Env> {
  let name = context.username ?? null;
  if (!name && context.userId) {
    try {
      name = (await reddit.getCurrentUsername()) ?? null;
    } catch {
      name = null;
    }
  }
  return { kv: redisKv, now: () => Date.now(), user: { name }, secret };
}

/** For jobs and triggers that don't act for a particular player. */
export function systemEnv(): Env {
  return { kv: redisKv, now: () => Date.now(), user: { name: null }, secret };
}
