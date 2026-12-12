import type {
  RewardedAdAvailability,
  RewardedAdPlacement,
  RewardedAdResult,
  RewardedAdService,
} from '../types/ads';

/**
 * M1 Disabled Rewarded Ad Service.
 * Establishes the clean integration boundary for optional rewarded ads in future
 * milestones without bundling an advertising SDK, showing ads, or blocking gameplay.
 */
class DisabledRewardedAdService implements RewardedAdService {
  readonly isMonetizationEnabled = false;
  readonly providerName = 'None (Disabled in M1)';

  getAvailability(_placement: RewardedAdPlacement): RewardedAdAvailability {
    return {
      enabled: false,
      available: false,
      reason: 'Optional rewarded ads are disabled in Milestone 1.',
    };
  }

  async requestRewardedAd(placement: RewardedAdPlacement): Promise<RewardedAdResult> {
    return {
      granted: false,
      placement,
      rewardAmount: 0,
      message: 'Rewarded advertisements are not active in Milestone 1.',
    };
  }
}

export const rewardedAdService: RewardedAdService = new DisabledRewardedAdService();
