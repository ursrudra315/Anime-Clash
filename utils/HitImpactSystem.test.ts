import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import {
  classifyHitImpactTier,
  computeContactPoint,
  createAirRippleShaderMaterial,
  HitImpactSystem,
  resolveHitImpactPalette,
} from './HitImpactSystem';

test('computeContactPoint places contact on target surface facing attacker with unit normal', () => {
  const pt = computeContactPoint(10, 2, 0, 0, 2, 0, 2.0);
  assert.ok(pt.x > 0 && pt.x <= 2.0, 'contact X should lie on attacker-facing side of target');
  assert.equal(pt.y, 2);
  assert.equal(pt.z, 0);
  const nLen = Math.hypot(pt.nx, pt.ny, pt.nz);
  assert.ok(Math.abs(nLen - 1) < 0.001, 'contact normal must be normalized');
  assert.ok(pt.nx > 0.99);
});

test('resolveHitImpactPalette and classifyHitImpactTier handle all hero accents and weights', () => {
  const green = resolveHitImpactPalette('#00ff88');
  assert.equal(green.sparkPrimary, '#00ff88');
  assert.equal(green.sparkSecondary, '#a855f7');

  const cyan = resolveHitImpactPalette('#38bdf8');
  assert.equal(cyan.sparkPrimary, '#38bdf8');

  const crimson = resolveHitImpactPalette('#ff2e4c');
  assert.equal(crimson.sparkPrimary, '#ff3b5c');

  assert.equal(classifyHitImpactTier(30, 18, false), 'light');
  assert.equal(classifyHitImpactTier(56, 32, false), 'medium');
  assert.equal(classifyHitImpactTier(95, 65, false), 'heavy');
  assert.equal(classifyHitImpactTier(40, 20, true), 'heavy');
});

test('createAirRippleShaderMaterial builds distorted chromatic shockwave shader cleanly', () => {
  const mat = createAirRippleShaderMaterial('#7dd3fc');
  assert.equal(mat.transparent, true);
  assert.equal(mat.depthWrite, false);
  assert.equal(mat.uniforms.uProgress.value, 0);
  assert.equal(mat.uniforms.uDistortion.value, 1.0);
  assert.ok(mat.fragmentShader.includes('chromaOuter'));
  mat.dispose();
});

test('HitImpactSystem spawns sparks, debris, and air ripples and cleans them up over time', () => {
  const sys = new HitImpactSystem();
  const cam = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 500);
  cam.position.set(0, 5, 12);
  cam.lookAt(0, 2, 0);

  sys.spawnHitImpact(1, 2, 0, 1, 0, 0, '#00ff88', 'heavy');
  const active = sys.getActiveCounts();
  assert.equal(active.sparks, 22);
  assert.equal(active.debris, 12);
  assert.equal(active.ripples, 2);

  // Advance 1.5s in 30ms ticks -> all short-lived sparks, debris, and ripples expire cleanly
  for (let i = 0; i < 50; i++) {
    sys.update(0.03, cam);
  }
  const after = sys.getActiveCounts();
  assert.equal(after.sparks, 0);
  assert.equal(after.debris, 0);
  assert.equal(after.ripples, 0);

  sys.dispose();
});
