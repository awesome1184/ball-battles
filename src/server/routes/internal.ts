import { Hono } from 'hono';
import type { TaskResponse } from '@devvit/web/server';
import type { TriggerResponse, UiResponse } from '@devvit/web/shared';
import { todayKey } from '../../shared/engine/date.ts';
import { prepareFight } from '../../shared/service.ts';
import { systemEnv } from '../env.ts';
import { ensureDailyPost } from '../posts.ts';

export const internal = new Hono();

const postToday = async (why: string): Promise<void> => {
  try {
    const post = await ensureDailyPost(systemEnv());
    console.log(`ball-battles: ${why}: post ${post.created ? 'created' : 'already there'}: ${post.postId}`);
  } catch (err) {
    console.log(`ball-battles: ${why}: posting failed: ${String(err)}`);
  }
};

internal.post('/menu/post-today', async (c) => {
  try {
    const post = await ensureDailyPost(systemEnv());
    return c.json<UiResponse>({ navigateTo: post.url }, 200);
  } catch (err) {
    console.log(`ball-battles: menu post failed: ${String(err)}`);
    return c.json<UiResponse>({ showToast: 'Couldn’t make today’s post. The app logs say why.' }, 400);
  }
});

internal.post('/triggers/on-app-install', async (c) => {
  await postToday('install');
  return c.json<TriggerResponse>({}, 200);
});

internal.post('/triggers/on-app-upgrade', async (c) => {
  await postToday('upgrade');
  return c.json<TriggerResponse>({}, 200);
});

internal.post('/scheduler/daily-post', async (c) => {
  await postToday('daily job');
  return c.json<TaskResponse>({}, 200);
});

/** Belt and braces: keeps nudging today's fight search until it's done. */
internal.post('/scheduler/prepare', async (c) => {
  try {
    const env = systemEnv();
    await prepareFight(env, todayKey(env.now()), 20_000);
  } catch (err) {
    console.log(`ball-battles: prepare failed: ${String(err)}`);
  }
  return c.json<TaskResponse>({}, 200);
});
