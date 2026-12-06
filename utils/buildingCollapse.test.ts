import assert from 'node:assert/strict';
import test from 'node:test';
import {
  COLLAPSE_DURATION,
  computeCollapseEventStep,
  computeFallImpactPoint,
  evaluateTowerFallPose,
} from './buildingCollapse';

test('evaluateTowerFallPose progresses smoothly through all 4 fall stages with monotonic lean', () => {
  const pBuckle = evaluateTowerFallPose(0.3, 42, 6, 2, 1, 0);
  const pTopple = evaluateTowerFallPose(1.3, 42, 6, 2, 1, 0);
  const pSlam = evaluateTowerFallPose(2.15, 42, 6, 2, 1, 0);
  const pSettle = evaluateTowerFallPose(2.75, 42, 6, 2, 1, 0);
  const pDone = evaluateTowerFallPose(COLLAPSE_DURATION + 0.1, 42, 6, 2, 1, 0);

  assert.equal(pBuckle.phase, 'buckling');
  assert.equal(pTopple.phase, 'toppling');
  assert.equal(pSlam.phase, 'slamming');
  assert.equal(pSettle.phase, 'settling');
  assert.equal(pDone.phase, 'done');

  // Tilt angle grows monotonically from buckle -> topple -> ground slam (~84° / ~1.46 rad)
  assert.ok(pBuckle.tiltAngleRad > 0.02 && pBuckle.tiltAngleRad < 0.2);
  assert.ok(pTopple.tiltAngleRad > pBuckle.tiltAngleRad + 0.15);
  assert.ok(pSlam.tiltAngleRad > pTopple.tiltAngleRad + 0.35);
  assert.ok(pSlam.tiltAngleRad <= 1.55, 'never tilts past flat ground');

  // Hinge rotation axis: tilting along +X rotates negatively around Z and zero around X
  assert.equal(pTopple.rotX, 0);
  assert.ok(pTopple.rotZ < -0.2);

  // Rubble mound stays hidden during early fall, emerges during ground slam, reaches full height at finish
  assert.equal(pBuckle.rubbleVisible, false);
  assert.equal(pSlam.rubbleVisible, true);
  assert.ok(pSlam.rubbleScaleY > 0.25 && pSlam.rubbleScaleY <= 1);
  assert.equal(pDone.rubbleScaleY, 1);
  assert.equal(pDone.towerVisible, false);
});

test('upper tiers shear further along fall direction than crushed lower tiers', () => {
  const pose = evaluateTowerFallPose(1.45, 48, 7, 2, 0, 1);
  assert.equal(pose.tiers.length, 7);

  const lowerTier = pose.tiers[1];
  const topTier = pose.tiers[6];

  // Lower tier pancakes downward while top tier whips further along +Z
  assert.ok(lowerTier.yOffset < 0, 'lower tier should compress downward');
  assert.ok(lowerTier.scaleY < 0.9, 'lower tier should visibly crush');
  assert.ok(topTier.slideZ > lowerTier.slideZ + 2.5, 'upper tiers should shear further along fall vector');
  assert.ok(Math.abs(topTier.rotY) > 0.01, 'upper tiers should twist subtly mid-air');
});

test('computeCollapseEventStep fires each milestone exactly once at both 60Hz and 15Hz', () => {
  for (const dt of [1 / 60, 1 / 15]) {
    const counts = {
      faultBurst: 0,
      implosionFlash: 0,
      midShear: 0,
      secondaryCollapse: 0,
      lateCrush: 0,
      groundSlam: 0,
      finished: 0,
    };
    let prev = 0;
    while (prev < COLLAPSE_DURATION + 0.2) {
      const next = prev + dt;
      const ev = computeCollapseEventStep(prev, next);
      if (ev.faultBurst) counts.faultBurst++;
      if (ev.implosionFlash) counts.implosionFlash++;
      if (ev.midShear) counts.midShear++;
      if (ev.secondaryCollapse) counts.secondaryCollapse++;
      if (ev.lateCrush) counts.lateCrush++;
      if (ev.groundSlam) counts.groundSlam++;
      if (ev.finished) counts.finished++;
      prev = next;
    }
    assert.deepEqual(counts, {
      faultBurst: 1,
      implosionFlash: 1,
      midShear: 1,
      secondaryCollapse: 1,
      lateCrush: 1,
      groundSlam: 1,
      finished: 1,
    });
  }
});

test('computeFallImpactPoint projects impact coordinates along normalized tilt vector', () => {
  const pt = computeFallImpactPoint(10, -20, 40, 3, 4); // normalized (0.6, 0.8)
  assert.ok(pt.reach >= 10 && pt.reach <= 44);
  assert.ok(Math.abs(pt.x - (10 + 0.6 * pt.reach)) < 0.001);
  assert.ok(Math.abs(pt.z - (-20 + 0.8 * pt.reach)) < 0.001);
  assert.ok(Math.abs(pt.midX - (10 + 0.3 * pt.reach)) < 0.001);
  assert.ok(Math.abs(pt.midZ - (-20 + 0.4 * pt.reach)) < 0.001);
});
