import test from 'node:test';
import assert from 'node:assert/strict';
import type { AchievementDefinition } from '../../achievements/achievementDefinitions';
import { resolveVictoryCelebration } from './victoryCelebrations';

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
  assert.equal(movesOnly.confettiCount, 20);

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
  assert.equal(combined.confettiCount, 26);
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
  assert.equal(plan.confettiCount, 22);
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
