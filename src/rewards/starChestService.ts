import type { EconomyTransaction, StarChestDefinition } from '../types/economy';
import type { PlayerProfile } from '../types/profile';
import { grantBoosters } from '../economy/boosterService';
import { createInitialStarChestsState } from '../economy/economyConfig';
import { awardCoins } from '../economy/economyService';
import { STAR_CHEST_DEFINITIONS } from './rewardDefinitions';

export type StarChestStatusKind = 'locked' | 'claimable' | 'claimed';

export interface StarChestStatusItem {
  definition: StarChestDefinition;
  status: StarChestStatusKind;
  currentStars: number;
  remainingStars: number;
  progressPercent: number;
}

export interface StarChestsOverview {
  totalStarsEarned: number;
  claimableCount: number;
  nextChest: StarChestStatusItem | null;
  items: StarChestStatusItem[];
}

export interface StarChestClaimResult {
  ok: boolean;
  chestId: string;
  coinsAwarded: number;
  boostersAwarded: Partial<Record<'undo' | 'hint' | 'extra_bottle' | 'extra_tube', number>>;
  profile: PlayerProfile;
  transaction?: EconomyTransaction;
  error?: string;
}

export function getSafeStarChestsState(profile: PlayerProfile): string[] {
  if (!profile.starChests || !Array.isArray(profile.starChests.claimedChestIds)) {
    return createInitialStarChestsState().claimedChestIds;
  }
  return Array.from(
    new Set(
      profile.starChests.claimedChestIds.filter(
        (id): id is string => typeof id === 'string' && id.length > 0,
      ),
    ),
  );
}

export function getStarChestsOverview(profile: PlayerProfile): StarChestsOverview {
  const totalStarsEarned = Math.max(0, Math.floor(profile.statistics.totalStarsEarned ?? 0));
  const claimedIds = new Set(getSafeStarChestsState(profile));

  const items: StarChestStatusItem[] = STAR_CHEST_DEFINITIONS.map((definition) => {
    const isClaimed = claimedIds.has(definition.id);
    const isUnlocked = totalStarsEarned >= definition.requiredStars;
    const status: StarChestStatusKind = isClaimed
      ? 'claimed'
      : isUnlocked
        ? 'claimable'
        : 'locked';
    const remainingStars = Math.max(0, definition.requiredStars - totalStarsEarned);
    const progressPercent = Math.min(
      100,
      Math.round((totalStarsEarned / definition.requiredStars) * 100),
    );

    return {
      definition,
      status,
      currentStars: totalStarsEarned,
      remainingStars,
      progressPercent,
    };
  });

  const claimableCount = items.filter((item) => item.status === 'claimable').length;
  const nextChest =
    items.find((item) => item.status === 'claimable') ??
    items.find((item) => item.status === 'locked') ??
    null;

  return {
    totalStarsEarned,
    claimableCount,
    nextChest,
    items,
  };
}

export function claimStarChest(
  profile: PlayerProfile,
  chestId: string,
  nowIso: string = new Date().toISOString(),
): StarChestClaimResult {
  const definition = STAR_CHEST_DEFINITIONS.find((chest) => chest.id === chestId);
  if (!definition) {
    return {
      ok: false,
      chestId,
      coinsAwarded: 0,
      boostersAwarded: {},
      profile,
      error: `Unknown star chest "${chestId}".`,
    };
  }

  const claimedIds = getSafeStarChestsState(profile);
  if (claimedIds.includes(chestId)) {
    return {
      ok: false,
      chestId,
      coinsAwarded: 0,
      boostersAwarded: {},
      profile,
      error: `${definition.title} has already been claimed.`,
    };
  }

  const totalStarsEarned = Math.max(0, Math.floor(profile.statistics.totalStarsEarned ?? 0));
  if (totalStarsEarned < definition.requiredStars) {
    const needed = definition.requiredStars - totalStarsEarned;
    return {
      ok: false,
      chestId,
      coinsAwarded: 0,
      boostersAwarded: {},
      profile,
      error: `Earn ${needed} more star${needed === 1 ? '' : 's'} to unlock ${definition.title}.`,
    };
  }

  const coinResult = awardCoins(profile, {
    amount: definition.coins,
    source: 'star_chest',
    rewardId: chestId,
    idempotencyKey: `star_chest:${chestId}`,
    nowIso,
  });

  if (!coinResult.ok) {
    return {
      ok: false,
      chestId,
      coinsAwarded: 0,
      boostersAwarded: {},
      profile,
      error: coinResult.error ?? 'Star chest reward already processed.',
    };
  }

  const withBoosters = grantBoosters(coinResult.profile, definition.boosters, nowIso);
  const nextClaimedIds = Array.from(new Set([...claimedIds, chestId]));

  return {
    ok: true,
    chestId,
    coinsAwarded: definition.coins,
    boostersAwarded: { ...definition.boosters },
    profile: {
      ...withBoosters,
      starChests: {
        claimedChestIds: nextClaimedIds,
      },
    },
    transaction: coinResult.transaction,
  };
}
