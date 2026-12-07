import { Hono } from 'hono';
import type { Context as HonoContext } from 'hono';
import { context, reddit } from '@devvit/web/server';
import type { BetRequest, ChipRequest, ErrorResponse } from '../../shared/api.ts';
import {
  armoryDetail,
  chipIn,
  claim,
  dismissPayout,
  GameError,
  getHistory,
  getSplash,
  getState,
  placeBet,
  setChampion,
  watch
} from '../../shared/service.ts';
import { isWeaponId, weapon } from '../../shared/engine/weapons.ts';
import { currentEnv } from '../env.ts';

export const api = new Hono();

// Betting unlocks as soon as /watch records the user. Explicitly prevent
// intermediaries or the WebView from caching pre-watch state responses.
api.use('*', async (c, next) => {
  await next();
  c.header('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  c.header('Pragma', 'no-cache');
  c.header('Expires', '0');
});

/** The date the client asked for, else the post's own date. */
function requestedDate(c: HonoContext): string | undefined {
  const q = c.req.query('date');
  if (q) return q;
  const fromPost = context.postData?.date;
  return typeof fromPost === 'string' ? fromPost : undefined;
}

function fail(c: HonoContext, err: unknown) {
  const known = err instanceof GameError;
  if (!known) console.log(`ball-battles api error: ${String(err)}`);
  return c.json<ErrorResponse>(
    { status: 'error', message: known ? err.message : 'Something went wrong on our end. Try again in a moment.' },
    known ? 400 : 500
  );
}

const route =
  <T>(handler: (c: HonoContext) => Promise<T>) =>
  async (c: HonoContext) => {
    try {
      return c.json(await handler(c));
    } catch (err) {
      return fail(c, err);
    }
  };

api.get(
  '/state',
  route(async (c) => getState(await currentEnv(), requestedDate(c)))
);

api.get(
  '/splash',
  route(async (c) => getSplash(await currentEnv(), requestedDate(c)))
);

api.post(
  '/bet',
  route(async (c) => placeBet(await currentEnv(), await c.req.json<BetRequest>()))
);

api.post(
  '/watch',
  route(async (c) => watch(await currentEnv(), requestedDate(c)))
);

api.post(
  '/claim',
  route(async () => claim(await currentEnv()))
);

api.post(
  '/chip',
  route(async (c) => chipIn(await currentEnv(), await c.req.json<ChipRequest>()))
);

api.get(
  '/armory/:weapon',
  route(async (c) => armoryDetail(await currentEnv(), c.req.param('weapon') ?? ''))
);

api.post(
  '/champion',
  route(async (c) => {
    const env = await currentEnv();
    const { weapon: id } = await c.req.json<{ weapon: string }>();
    if (!env.user.name) throw new GameError('Log in to set your main weapon.');
    if (!isWeaponId(id)) throw new GameError('Unknown weapon.');

    const flairText = `${weapon(id).name} Main`;
    try {
      await reddit.setUserFlair({
        subredditName: context.subredditName,
        username: env.user.name,
        text: flairText
      });
    } catch (err) {
      console.log(`ball-battles: could not set user flair for ${env.user.name}: ${String(err)}`);
      throw new GameError('Could not update your Reddit flair. Make sure user flair is enabled and Ball Battles has flair permission in this subreddit.');
    }

    await setChampion(env, id);
    return { ok: true as const, flairText };
  })
);

api.post(
  '/payout-seen',
  route(async () => dismissPayout(await currentEnv()))
);

api.get(
  '/history',
  route(async () => getHistory(await currentEnv()))
);
