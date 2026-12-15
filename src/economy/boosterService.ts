import type { BoosterId, BoosterInventory, EconomyTransaction } from '../types/economy';
import type { PlayerProfile } from '../types/profile';
import {
  BOOSTER_DEFINITIONS,
  BOOSTER_PRICES,
  createInitialBoosterInventory,
} from './economyConfig';
import { getCoinBalance, spendCoins } from './economyService';

export interface BoosterPurchaseValidation {
  canPurchase: boolean;
  price: number;
  balance: number;
  shortfall: number;
  reason?: string;
}

export interface BoosterPurchaseResult {
  ok: boolean;
  boosterId: BoosterId;
  price: number;
  newCount: number;
  profile: PlayerProfile;
  transaction?: EconomyTransaction;
  error?: string;
}

export interface BoosterConsumeResult {
  ok: boolean;
  boosterId: BoosterId;
  remainingCount: number;
  profile: PlayerProfile;
  error?: string;
}

export function getSafeBoosterInventory(profile: PlayerProfile): BoosterInventory {
  const base = createInitialBoosterInventory();
  if (!profile.boosters) {
    return base;
  }
  return {
    undo:
      typeof profile.boosters.undo === 'number' && Number.isFinite(profile.boosters.undo)
        ? Math.max(0, Math.floor(profile.boosters.undo))
        : base.undo,
    hint:
      typeof profile.boosters.hint === 'number' && Number.isFinite(profile.boosters.hint)
        ? Math.max(0, Math.floor(profile.boosters.hint))
        : base.hint,
    extra_bottle:
      typeof profile.boosters.extra_bottle === 'number' &&
      Number.isFinite(profile.boosters.extra_bottle)
        ? Math.max(0, Math.floor(profile.boosters.extra_bottle))
        : base.extra_bottle,
    extra_tube:
      typeof profile.boosters.extra_tube === 'number' &&
      Number.isFinite(profile.boosters.extra_tube)
        ? Math.max(0, Math.floor(profile.boosters.extra_tube))
        : base.extra_tube,
  };
}

export function getBoosterCount(profile: PlayerProfile, boosterId: BoosterId): number {
  return getSafeBoosterInventory(profile)[boosterId];
}

export function getBoosterPrice(boosterId: BoosterId): number {
  return BOOSTER_PRICES[boosterId];
}

export function canPurchaseBooster(
  profile: PlayerProfile,
  boosterId: BoosterId,
): BoosterPurchaseValidation {
  const price = getBoosterPrice(boosterId);
  const balance = getCoinBalance(profile);
  const shortfall = Math.max(0, price - balance);

  if (balance < price) {
    return {
      canPurchase: false,
      price,
      balance,
      shortfall,
      reason: `Need ${shortfall} more coin${shortfall === 1 ? '' : 's'} to buy ${BOOSTER_DEFINITIONS[boosterId].name}.`,
    };
  }

  return {
    canPurchase: true,
    price,
    balance,
    shortfall: 0,
  };
}

export function grantBoosters(
  profile: PlayerProfile,
  grants: Partial<BoosterInventory>,
  nowIso: string = new Date().toISOString(),
): PlayerProfile {
  const current = getSafeBoosterInventory(profile);
  const next: BoosterInventory = { ...current };

  let changed = false;
  (Object.keys(grants) as BoosterId[]).forEach((id) => {
    const qty = grants[id];
    if (typeof qty === 'number' && Number.isInteger(qty) && qty > 0) {
      next[id] += qty;
      changed = true;
    }
  });

  if (!changed) return profile;

  return {
    ...profile,
    lastActiveIso: nowIso,
    boosters: next,
  };
}

export function purchaseBooster(
  profile: PlayerProfile,
  boosterId: BoosterId,
  nowIso: string = new Date().toISOString(),
): BoosterPurchaseResult {
  const price = getBoosterPrice(boosterId);
  const validation = canPurchaseBooster(profile, boosterId);

  if (!validation.canPurchase) {
    return {
      ok: false,
      boosterId,
      price,
      newCount: getBoosterCount(profile, boosterId),
      profile,
      error: validation.reason,
    };
  }

  const spendResult = spendCoins(profile, {
    amount: price,
    source: 'booster_purchase',
    boosterId,
    nowIso,
  });

  if (!spendResult.ok) {
    return {
      ok: false,
      boosterId,
      price,
      newCount: getBoosterCount(profile, boosterId),
      profile,
      error: spendResult.error,
    };
  }

  const updatedProfile = grantBoosters(spendResult.profile, { [boosterId]: 1 }, nowIso);

  return {
    ok: true,
    boosterId,
    price,
    newCount: getBoosterCount(updatedProfile, boosterId),
    profile: updatedProfile,
    transaction: spendResult.transaction,
  };
}

export function consumeBooster(
  profile: PlayerProfile,
  boosterId: BoosterId,
  nowIso: string = new Date().toISOString(),
): BoosterConsumeResult {
  const inventory = getSafeBoosterInventory(profile);
  const currentCount = inventory[boosterId];

  if (currentCount <= 0) {
    return {
      ok: false,
      boosterId,
      remainingCount: 0,
      profile,
      error: `No ${BOOSTER_DEFINITIONS[boosterId].name} boosters remaining.`,
    };
  }

  const remainingCount = currentCount - 1;
  return {
    ok: true,
    boosterId,
    remainingCount,
    profile: {
      ...profile,
      lastActiveIso: nowIso,
      boosters: {
        ...inventory,
        [boosterId]: remainingCount,
      },
    },
  };
}
