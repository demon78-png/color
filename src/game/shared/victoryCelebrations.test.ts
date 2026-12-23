import test from 'node:test';
import assert from 'node:assert/strict';
import type { AchievementDefinition } from '../../achievements/achievementDefinitions';
import {
  MODAL_EXIT_DURATION_MS,
  buildVictoryRevealSchedule,
  computeCountUpValue,
  resolveDailyVictoryCelebration,
  resolveVictoryCelebration,
} from './victoryCelebrations';

const SAMPLE_ACHIEVEMENT: AchievementDefinition = {
  id: 'first_pour',
  title: 'First Ripple',
  description: 'Complete your first Water Sort puzzle.',
  category: 'water',
  target: 1,
  rewardCoins: 50,
};

test('M16 Phase 6: standard victory uses mode-tinted baseline celebration without premium banners', () => {
  const water = resolveVictoryCelebration({
    mode: 'water',
    starsEarned: 2,
    isFirstRecord: true,
    isNewBestMoves: true,
    isNewBestTime: true,
  });

  assert.equal(water.tier, 'standard');
  assert.equal(water.hasPremiumCelebration, false);
  assert.equal(water.showRecordBanner, false);
  assert.equal(water.showPerfectBanner, false);
  assert.equal(water.showAchievementBanner, false);
  assert.equal(water.headlineBadge, null);
  assert.equal(water.enableAnimations, true);
  assert.equal(water.confettiCount, 8);
  assert.equal(water.particles.length, 8);
  assert.match(water.ariaSummary, /2 out of 3 stars/);

  const ball3Star = resolveVictoryCelebration({
    mode: 'ball',
    starsEarned: 3,
  });
  assert.equal(ball3Star.tier, 'standard');
  assert.equal(ball3Star.confettiCount, 12);
});

test('M16 Phase 6: personal best records trigger record celebration when not a first clear', () => {
  const movesOnly = resolveVictoryCelebration({
    mode: 'water',
    starsEarned: 3,
    isFirstRecord: false,
    isNewBestMoves: true,
    isNewBestTime: false,
  });
  assert.equal(movesOnly.tier, 'record');
  assert.equal(movesOnly.hasPremiumCelebration, true);
  assert.equal(movesOnly.showRecordBanner, true);
  assert.equal(movesOnly.recordBannerText, 'New Personal Best: Fewest Moves');
  assert.equal(movesOnly.headlineBadge, 'New Personal Best');
  assert.equal(movesOnly.confettiCount, 18);

  const timeOnly = resolveVictoryCelebration({
    mode: 'ball',
    starsEarned: 3,
    isFirstRecord: false,
    isNewBestMoves: false,
    isNewBestTime: true,
  });
  assert.equal(timeOnly.recordBannerText, 'New Personal Best: Fastest Time');

  const both = resolveVictoryCelebration({
    mode: 'water',
    starsEarned: 3,
    isFirstRecord: false,
    isNewBestMoves: true,
    isNewBestTime: true,
  });
  assert.equal(both.recordBannerText, 'New Personal Best: Fewest Moves & Fastest Time');
});

test('M16 Phase 6: perfect clear takes top tier priority while preserving achievement, record, and level-up highlights', () => {
  const combined = resolveVictoryCelebration({
    mode: 'water',
    starsEarned: 3,
    isFirstRecord: false,
    isNewBestMoves: true,
    isNewBestTime: true,
    perfectEarnedThisRun: true,
    isNewlyPerfect: true,
    newlyUnlockedAchievements: [SAMPLE_ACHIEVEMENT],
    leveledUp: true,
    currentLevel: 4,
  });

  assert.equal(combined.tier, 'perfect');
  assert.equal(combined.hasPremiumCelebration, true);
  assert.equal(combined.headlineBadge, 'Flawless Badge Earned');
  assert.equal(combined.perfectHeadline, 'Perfect Level Badge Earned!');
  assert.equal(combined.showRecordBanner, true);
  assert.equal(combined.showAchievementBanner, true);
  assert.equal(combined.confettiCount, 24);
  assert.deepEqual(
    combined.highlights.map((h) => h.id),
    ['perfect', 'record', 'achievement', 'level_up'],
  );
  assert.match(combined.ariaSummary, /Perfect Level Badge Earned!/);
  assert.match(combined.ariaSummary, /New Personal Best/);
  assert.match(combined.ariaSummary, /First Ripple/);
  assert.match(combined.ariaSummary, /Player Level 4/);

  const repeatPerfect = resolveVictoryCelebration({
    mode: 'ball',
    starsEarned: 3,
    perfectEarnedThisRun: true,
    isNewlyPerfect: false,
  });
  assert.equal(repeatPerfect.perfectHeadline, 'Perfect Clear!');
  assert.equal(repeatPerfect.headlineBadge, 'Flawless Clear');
});

test('M16 Phase 6: achievement unlock triggers achievement tier when run is not perfect', () => {
  const plan = resolveVictoryCelebration({
    mode: 'ball',
    starsEarned: 2,
    isFirstRecord: false,
    isNewBestMoves: true,
    newlyUnlockedAchievements: [SAMPLE_ACHIEVEMENT],
  });

  assert.equal(plan.tier, 'achievement');
  assert.equal(plan.headlineBadge, 'Achievement Unlocked');
  assert.equal(plan.showAchievementBanner, true);
  assert.equal(plan.showRecordBanner, true);
  assert.equal(plan.confettiCount, 20);
});

test('M16 Phase 6: reduced motion disables particles and animations while preserving celebration copy and ARIA summary', () => {
  const plan = resolveVictoryCelebration({
    mode: 'water',
    starsEarned: 3,
    isFirstRecord: false,
    isNewBestMoves: true,
    perfectEarnedThisRun: true,
    isNewlyPerfect: true,
    newlyUnlockedAchievements: [SAMPLE_ACHIEVEMENT],
    reducedMotion: true,
  });

  assert.equal(plan.enableAnimations, false);
  assert.equal(plan.confettiCount, 0);
  assert.equal(plan.particles.length, 0);
  assert.equal(plan.hasPremiumCelebration, true);
  assert.equal(plan.showPerfectBanner, true);
  assert.equal(plan.showRecordBanner, true);
  assert.equal(plan.showAchievementBanner, true);
  assert.match(plan.ariaSummary, /Perfect Level Badge Earned!/);
});

test('M16 Phase 6: particles are deterministic and strictly bounded', () => {
  const a = resolveVictoryCelebration({
    mode: 'water',
    starsEarned: 3,
    perfectEarnedThisRun: true,
    isNewlyPerfect: true,
  });
  const b = resolveVictoryCelebration({
    mode: 'water',
    starsEarned: 3,
    perfectEarnedThisRun: true,
    isNewlyPerfect: true,
  });

  assert.deepEqual(a.particles, b.particles);
  for (const p of a.particles) {
    assert.ok(Number.isFinite(p.leftPercent) && p.leftPercent >= 0 && p.leftPercent <= 100);
    assert.ok(Number.isFinite(p.driftPx));
    assert.ok(Number.isFinite(p.rotationDeg));
    assert.ok(Number.isFinite(p.delayMs) && p.delayMs >= 0);
    assert.ok(Number.isFinite(p.durationMs) && p.durationMs > 0);
    assert.ok(Number.isFinite(p.sizePx) && p.sizePx > 0);
  }
});

test('M16.1 Phase 4: confetti particles are container-relative and remain bounded inside celebration area', () => {
  const tiers = [
    resolveVictoryCelebration({ mode: 'water', starsEarned: 1 }),
    resolveVictoryCelebration({ mode: 'ball', starsEarned: 3 }),
    resolveVictoryCelebration({
      mode: 'water',
      starsEarned: 3,
      isFirstRecord: false,
      isNewBestMoves: true,
    }),
    resolveVictoryCelebration({
      mode: 'ball',
      starsEarned: 3,
      newlyUnlockedAchievements: [SAMPLE_ACHIEVEMENT],
    }),
    resolveVictoryCelebration({
      mode: 'water',
      starsEarned: 3,
      perfectEarnedThisRun: true,
      isNewlyPerfect: true,
    }),
  ];

  for (const plan of tiers) {
    assert.ok(plan.confettiCount <= 24, `expected density cap <= 24, got ${plan.confettiCount}`);
    assert.ok(plan.maxParticleEndMs > 0);
    for (const p of plan.particles) {
      const endLeft = p.leftPercent + p.driftPercent;
      assert.ok(
        endLeft >= 4 && endLeft <= 96,
        `particle left+drift ${endLeft} escaped [4%, 96%]`,
      );
      assert.ok(p.fallRatio >= 0.86 && p.fallRatio <= 1.02);
      assert.ok(p.delayMs + p.durationMs <= plan.maxParticleEndMs);
    }
  }

  const reduced = resolveVictoryCelebration({
    mode: 'water',
    starsEarned: 3,
    perfectEarnedThisRun: true,
    isNewlyPerfect: true,
    reducedMotion: true,
  });
  assert.equal(reduced.maxParticleEndMs, 0);
  assert.equal(reduced.particles.length, 0);
});

test('M16.1 Phase 4: Daily Challenge celebration parity handles fresh, repeat, sync-error, and reduced motion cleanly', () => {
  const fresh = resolveDailyVictoryCelebration({
    mode: 'water',
    ok: true,
    alreadyClaimedToday: false,
    starsEarned: 3,
    streakCount: 5,
    coinsAwarded: 120,
    xpAwarded: 75,
    leveledUp: true,
    currentLevel: 3,
    newlyUnlockedAchievements: [SAMPLE_ACHIEVEMENT],
  });
  assert.equal(fresh.enableAnimations, true);
  assert.equal(fresh.tier, 'achievement');
  assert.ok(fresh.confettiCount > 0 && fresh.confettiCount <= 24);
  assert.match(fresh.ariaSummary, /Daily Challenge complete/);
  assert.match(fresh.ariaSummary, /3 out of 3 stars/);
  assert.match(fresh.ariaSummary, /120 coins/);
  assert.match(fresh.ariaSummary, /75 XP/);
  assert.match(fresh.ariaSummary, /Daily streak: 5 days/);
  assert.match(fresh.ariaSummary, /First Ripple/);
  assert.match(fresh.ariaSummary, /Player Level 3/);

  const repeat = resolveDailyVictoryCelebration({
    mode: 'ball',
    ok: true,
    alreadyClaimedToday: true,
    starsEarned: 2,
    streakCount: 5,
    coinsAwarded: 0,
    xpAwarded: 0,
  });
  assert.equal(repeat.enableAnimations, false);
  assert.equal(repeat.confettiCount, 0);
  assert.equal(repeat.headlineBadge, 'Practice Clear');
  assert.match(repeat.ariaSummary, /already claimed/i);

  const syncError = resolveDailyVictoryCelebration({
    mode: 'water',
    ok: false,
    alreadyClaimedToday: false,
    starsEarned: 3,
    streakCount: 2,
    coinsAwarded: 0,
    xpAwarded: 0,
  });
  assert.equal(syncError.enableAnimations, false);
  assert.equal(syncError.confettiCount, 0);
  assert.equal(syncError.headlineBadge, 'Sync Needed');
  assert.match(syncError.ariaSummary, /sync/i);

  const reduced = resolveDailyVictoryCelebration({
    mode: 'water',
    ok: true,
    alreadyClaimedToday: false,
    starsEarned: 3,
    streakCount: 3,
    coinsAwarded: 120,
    xpAwarded: 75,
    reducedMotion: true,
  });
  assert.equal(reduced.enableAnimations, false);
  assert.equal(reduced.confettiCount, 0);
  assert.equal(reduced.maxParticleEndMs, 0);
  assert.match(reduced.ariaSummary, /120 coins/);
});

test('M16.1 Phase 4: reward reveal schedule is strictly staggered, concise, and zeroed for reduced motion', () => {
  const animated = resolveVictoryCelebration({
    mode: 'water',
    starsEarned: 3,
    isFirstRecord: false,
    isNewBestMoves: true,
    perfectEarnedThisRun: true,
    isNewlyPerfect: true,
    newlyUnlockedAchievements: [SAMPLE_ACHIEVEMENT],
  });
  const s = buildVictoryRevealSchedule(animated);

  assert.ok(s.trophyMs <= s.headlineMs);
  assert.ok(s.headlineMs <= s.starBaseMs);
  assert.ok(s.starBaseMs < s.coinsMs);
  assert.ok(s.coinsMs <= s.xpMs);
  assert.ok(s.xpMs < s.perfectMs);
  assert.ok(s.perfectMs < s.recordMs);
  assert.ok(s.recordMs < s.achievementMs);
  assert.ok(s.totalSettleMs <= 1100, `settle time too slow: ${s.totalSettleMs}ms`);
  assert.ok(s.coinCountUpDurationMs > 0);
  assert.ok(s.xpCountUpDurationMs > 0);

  const reduced = resolveVictoryCelebration({
    mode: 'water',
    starsEarned: 3,
    perfectEarnedThisRun: true,
    isNewlyPerfect: true,
    reducedMotion: true,
  });
  const sr = buildVictoryRevealSchedule(reduced);
  assert.equal(sr.trophyMs, 0);
  assert.equal(sr.headlineMs, 0);
  assert.equal(sr.starBaseMs, 0);
  assert.equal(sr.starStepMs, 0);
  assert.equal(sr.coinsMs, 0);
  assert.equal(sr.xpMs, 0);
  assert.equal(sr.coinCountUpDurationMs, 0);
  assert.equal(sr.xpCountUpDurationMs, 0);
  assert.equal(sr.totalSettleMs, 0);
});

test('M16.1 Phase 4: coin and XP count-up values are monotonic, safe, and settle on exact targets', () => {
  assert.equal(computeCountUpValue(120, -0.5), 0);
  assert.equal(computeCountUpValue(120, 0), 0);
  assert.equal(computeCountUpValue(120, 1), 120);
  assert.equal(computeCountUpValue(120, 2), 120);
  assert.equal(computeCountUpValue(0, 0.5), 0);
  assert.equal(computeCountUpValue(-10, 0.5), 0);
  assert.equal(computeCountUpValue(Number.NaN, 0.5), 0);
  assert.equal(computeCountUpValue(75, Number.NaN), 75);

  let prev = 0;
  for (let i = 0; i <= 20; i++) {
    const val = computeCountUpValue(137, i / 20);
    assert.ok(Number.isInteger(val));
    assert.ok(val >= prev && val <= 137);
    prev = val;
  }
  assert.equal(prev, 137);
});

test('M16.1 Phase 4: celebration resolution is pure and idempotent across repeated reopenings', () => {
  const input = {
    mode: 'water' as const,
    starsEarned: 3 as const,
    isFirstRecord: false,
    isNewBestMoves: true,
    perfectEarnedThisRun: true,
    isNewlyPerfect: true,
    newlyUnlockedAchievements: [SAMPLE_ACHIEVEMENT],
    leveledUp: true,
    currentLevel: 5,
  };
  const first = resolveVictoryCelebration(input);
  const second = resolveVictoryCelebration(input);
  assert.deepEqual(first, second);
  assert.ok(MODAL_EXIT_DURATION_MS >= 120 && MODAL_EXIT_DURATION_MS <= 260);
});
