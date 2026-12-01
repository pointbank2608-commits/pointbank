import type { SaveOrGiveReward } from './types';

export const DEFAULT_REWARD_POOL: SaveOrGiveReward[] = [
  { kind: 'points', value: 100 },
  { kind: 'points', value: -50 },
  { kind: 'swap' },
  { kind: 'points', value: 0 },
];

export function formatRewardPool(pool = DEFAULT_REWARD_POOL) {
  return pool.map(reward => reward.kind === 'swap' ? 'swap' : String(reward.value ?? 0)).join('\n');
}

export function parseRewardPool(text: string): { pool: SaveOrGiveReward[] } | { invalidLine: number } {
  const pool: SaveOrGiveReward[] = [];
  for (const [index, line] of text.split('\n').entries()) {
    const entry = line.trim();
    if (!entry) continue;
    if (entry === 'swap') {
      pool.push({ kind: 'swap' });
      continue;
    }
    const value = Number(entry);
    if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(entry) || !Number.isFinite(value)) {
      return { invalidLine: index + 1 };
    }
    pool.push({ kind: 'points', value });
  }
  return pool.length ? { pool } : { invalidLine: 1 };
}
