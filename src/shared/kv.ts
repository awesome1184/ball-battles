// The slice of Redis the game uses. Devvit Redis on Reddit, a plain object in
// the standalone build and the tests.

export type Kv = {
  get(key: string): Promise<string | undefined | null>;
  set(key: string, value: string, opts?: { nx?: boolean }): Promise<unknown>;
  del(key: string): Promise<unknown>;
  hGet(key: string, field: string): Promise<string | undefined | null>;
  hSet(key: string, values: Record<string, string>): Promise<unknown>;
  hSetNX(key: string, field: string, value: string): Promise<number>;
  hGetAll(key: string): Promise<Record<string, string>>;
  hIncrBy(key: string, field: string, by: number): Promise<number>;
  zAdd(key: string, member: string, score: number): Promise<unknown>;
  zIncrBy(key: string, member: string, by: number): Promise<number>;
  zRem(key: string, member: string): Promise<unknown>;
  zCard(key: string): Promise<number>;
  /** Members ordered by ascending score (or descending when reverse). */
  zRange(key: string, start: number, stop: number, reverse?: boolean): Promise<{ member: string; score: number }[]>;
  zRank(key: string, member: string): Promise<number | undefined | null>;
  zScore(key: string, member: string): Promise<number | undefined | null>;
};
