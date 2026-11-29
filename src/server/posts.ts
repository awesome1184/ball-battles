import { context, reddit } from '@devvit/web/server';
import { addDays, todayKey } from '../shared/engine/date.ts';
import { dailyMatchup } from '../shared/engine/daily.ts';
import { weapon } from '../shared/engine/weapons.ts';
import { postFor, postTitle, prepareFight, recapText, recordPost, type Env } from '../shared/service.ts';

export type DailyPost = { postId: string; url: string; created: boolean };

function postUrl(postId: string): string {
  return `https://www.reddit.com/r/${context.subredditName}/comments/${postId.replace(/^t3_/, '')}`;
}

/** Creates the day's post once, pins it, and comments on how yesterday went. */
export async function ensureDailyPost(env: Env, date = todayKey(env.now())): Promise<DailyPost> {
  const existing = await postFor(env.kv, date);
  if (existing) return { postId: existing, url: postUrl(existing), created: false };

  // Get the fight picked before anyone opens the post.
  await prepareFight(env, date, 20_000);

  const raced = await postFor(env.kv, date);
  if (raced) return { postId: raced, url: postUrl(raced), created: false };

  const m = dailyMatchup(date);
  const post = await reddit.submitCustomPost({
    subredditName: context.subredditName,
    title: postTitle(date),
    entry: 'default',
    postData: { date },
    textFallback: {
      text: `Today's fight is ${weapon(m.left).name} against ${weapon(m.right).name}. Bet on one before you watch. Open this post in the Reddit app or on new Reddit to play.`
    }
  });
  await recordPost(env.kv, date, post.id);

  try {
    const yesterday = await postFor(env.kv, addDays(date, -1));
    if (yesterday) await (await reddit.getPostById(yesterday as `t3_${string}`)).unsticky();
    await post.sticky(1);
  } catch (err) {
    console.log(`ball-battles: could not pin: ${String(err)}`);
  }

  try {
    const recap = await recapText(env, addDays(date, -1));
    if (recap) await reddit.submitComment({ id: post.id, text: recap });
  } catch (err) {
    console.log(`ball-battles: could not post recap: ${String(err)}`);
  }

  return { postId: post.id, url: postUrl(post.id), created: true };
}
