import type {
  BoosterId,
  EconomyState,
  EconomyTransaction,
  EconomyTransactionSource,
} from '../types/economy';
import type { GameMode } from '../types/game';
import type { PlayerProfile } from '../types/profile';
import {
  createInitialEconomyState,
  MAX_PROCESSED_REWARD_KEYS,
  MAX_TRANSACTION_HISTORY,
} from './economyConfig';

export interface EconomyOperationResult {
  ok: boolean;
  profile: PlayerProfile;
  transaction?: EconomyTransaction;
  error?: string;
  duplicate?: boolean;
}

export interface AwardCoinsParams {
  amount: number;
  source: EconomyTransactionSource;
  idempotencyKey?: string;
  relatedLevel?: {
    mode: GameMode;
    levelNumber: number;
  };
  rewardId?: string;
  boosterId?: BoosterId;
  nowIso?: string;
}

export interface SpendCoinsParams {
  amount: number;
  source: EconomyTransactionSource;
  boosterId?: BoosterId;
  rewardId?: string;
  nowIso?: string;
}

let transactionSequenceCounter = 0;

export function createEconomyTransactionId(timestampIso: string): string {
  transactionSequenceCounter = (transactionSequenceCounter + 1) % 100000;
  const compactTime = timestampIso.replace(/[-:.TZ]/g, '').slice(0, 14) || '0';
  if (
    typeof globalThis.crypto !== 'undefined' &&
    typeof globalThis.crypto.randomUUID === 'function'
  ) {
    const suffix = globalThis.crypto.randomUUID().replace(/-/g, '').slice(0, 8).toUpperCase();
    return `TXN-${compactTime}-${suffix}`;
  }
  const seq = String(transactionSequenceCounter).padStart(5, '0');
  return `TXN-${compactTime}-${seq}`;
}

export function getCoinBalance(profile: PlayerProfile): number {
  const raw = profile.coinBalance;
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return 0;
  return Math.max(0, Math.floor(raw));
}

export function validateEconomyAmount(amount: number): {
  valid: boolean;
  reason?: string;
} {
  if (typeof amount !== 'number' || !Number.isFinite(amount)) {
    return { valid: false, reason: 'Amount must be a finite number.' };
  }
  if (!Number.isInteger(amount)) {
    return { valid: false, reason: 'Amount must be a whole integer.' };
  }
  if (amount <= 0) {
    return { valid: false, reason: 'Amount must be greater than zero.' };
  }
  return { valid: true };
}

function getSafeEconomyState(profile: PlayerProfile): EconomyState {
  if (!profile.economy) {
    return createInitialEconomyState();
  }
  return {
    transactions: Array.isArray(profile.economy.transactions)
      ? profile.economy.transactions
      : [],
    processedRewardKeys: Array.isArray(profile.economy.processedRewardKeys)
      ? profile.economy.processedRewardKeys
      : [],
  };
}

export function hasProcessedRewardKey(
  profile: PlayerProfile,
  idempotencyKey: string,
): boolean {
  const economy = getSafeEconomyState(profile);
  return economy.processedRewardKeys.includes(idempotencyKey);
}

export function awardCoins(
  profile: PlayerProfile,
  params: AwardCoinsParams,
): EconomyOperationResult {
  const check = validateEconomyAmount(params.amount);
  if (!check.valid) {
    return {
      ok: false,
      profile,
      error: check.reason ?? 'Invalid coin award amount.',
    };
  }

  const safeEconomy = getSafeEconomyState(profile);
  if (
    params.idempotencyKey &&
    safeEconomy.processedRewardKeys.includes(params.idempotencyKey)
  ) {
    return {
      ok: false,
      duplicate: true,
      profile,
      error: `Duplicate reward prevented for key "${params.idempotencyKey}".`,
    };
  }

  const nowIso = params.nowIso ?? new Date().toISOString();
  const transaction: EconomyTransaction = {
    id: createEconomyTransactionId(nowIso),
    amount: params.amount,
    type: 'earning',
    source: params.source,
    timestampIso: nowIso,
    relatedLevel: params.relatedLevel,
    rewardId: params.rewardId,
    boosterId: params.boosterId,
    idempotencyKey: params.idempotencyKey,
  };

  const nextKeys = params.idempotencyKey
    ? [...safeEconomy.processedRewardKeys, params.idempotencyKey].slice(
        -MAX_PROCESSED_REWARD_KEYS,
      )
    : safeEconomy.processedRewardKeys;

  const nextTransactions = [transaction, ...safeEconomy.transactions].slice(
    0,
    MAX_TRANSACTION_HISTORY,
  );

  const currentBalance = getCoinBalance(profile);

  return {
    ok: true,
    transaction,
    profile: {
      ...profile,
      lastActiveIso: nowIso,
      coinBalance: currentBalance + params.amount,
      economy: {
        transactions: nextTransactions,
        processedRewardKeys: nextKeys,
      },
    },
  };
}

export function spendCoins(
  profile: PlayerProfile,
  params: SpendCoinsParams,
): EconomyOperationResult {
  const check = validateEconomyAmount(params.amount);
  if (!check.valid) {
    return {
      ok: false,
      profile,
      error: check.reason ?? 'Invalid coin spend amount.',
    };
  }

  const currentBalance = getCoinBalance(profile);
  if (currentBalance < params.amount) {
    return {
      ok: false,
      profile,
      error: `Insufficient coins: need ${params.amount}, have ${currentBalance}.`,
    };
  }

  const nowIso = params.nowIso ?? new Date().toISOString();
  const safeEconomy = getSafeEconomyState(profile);
  const transaction: EconomyTransaction = {
    id: createEconomyTransactionId(nowIso),
    amount: params.amount,
    type: 'spending',
    source: params.source,
    timestampIso: nowIso,
    rewardId: params.rewardId,
    boosterId: params.boosterId,
  };

  const nextTransactions = [transaction, ...safeEconomy.transactions].slice(
    0,
    MAX_TRANSACTION_HISTORY,
  );

  return {
    ok: true,
    transaction,
    profile: {
      ...profile,
      lastActiveIso: nowIso,
      coinBalance: currentBalance - params.amount,
      economy: {
        ...safeEconomy,
        transactions: nextTransactions,
      },
    },
  };
}

export function markRewardKeysProcessed(
  profile: PlayerProfile,
  keys: string[],
): PlayerProfile {
  if (keys.length === 0) return profile;
  const safeEconomy = getSafeEconomyState(profile);
  const existing = new Set(safeEconomy.processedRewardKeys);
  let changed = false;
  for (const key of keys) {
    if (!existing.has(key)) {
      existing.add(key);
      changed = true;
    }
  }
  if (!changed) return profile;

  return {
    ...profile,
    economy: {
      ...safeEconomy,
      processedRewardKeys: Array.from(existing).slice(-MAX_PROCESSED_REWARD_KEYS),
    },
  };
}
