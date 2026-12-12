export type RewardedAdPlacement =
  | 'extra_container'
  | 'hint_pack'
  | 'daily_bonus_coins'
  | 'double_level_reward';

export interface RewardedAdAvailability {
  enabled: boolean;
  available: boolean;
  reason: string;
}

export interface RewardedAdResult {
  granted: boolean;
  placement: RewardedAdPlacement;
  rewardAmount: number;
  message: string;
}

export interface RewardedAdService {
  readonly isMonetizationEnabled: boolean;
  readonly providerName: string;
  getAvailability(placement: RewardedAdPlacement): RewardedAdAvailability;
  requestRewardedAd(placement: RewardedAdPlacement): Promise<RewardedAdResult>;
}
