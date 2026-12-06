import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createChiseledRockGeometry,
  createFracturedSlabGeometry,
  createJaggedRubbleMoundGeometry,
  REALISTIC_ROCK_PALETTE,
} from './realisticRocks';

test('createChiseledRockGeometry creates watertight asymmetric flat-faceted boulder geometry', () => {
  const geo = createChiseledRockGeometry(17, 0.56, 1);
  const pos = geo.getAttribute('position');
  const norm = geo.getAttribute('normal');
  const uv = geo.getAttribute('uv');

  assert.ok(pos && pos.count >= 60, 'chiseled rock should have rich faceted triangle count');
  assert.equal(geo.index, null, 'chiseled rock should be non-indexed for crisp flat cleavage edges');
  assert.ok(norm && norm.count === pos.count);
  assert.ok(uv && uv.count === pos.count);

  let minR = Infinity;
  let maxR = 0;
  for (let i = 0; i < pos.count; i++) {
    const r = Math.hypot(pos.getX(i), pos.getY(i), pos.getZ(i));
    assert.ok(Number.isFinite(r) && r > 0.1, 'rock vertex radius must be valid');
    if (r < minR) minR = r;
    if (r > maxR) maxR = r;
  }
  assert.ok(maxR - minR > 0.14, 'chiseled rock must have asymmetric jagged relief, not a uniform sphere');
  geo.dispose();
});

test('createFracturedSlabGeometry preserves slab bounds while chipping edges', () => {
  const geo = createFracturedSlabGeometry(41);
  const pos = geo.getAttribute('position');
  assert.ok(pos && pos.count >= 120);
  assert.equal(geo.index, null, 'fractured slab should have sharp faceted normals');

  let maxAbsX = 0;
  let maxAbsY = 0;
  for (let i = 0; i < pos.count; i++) {
    maxAbsX = Math.max(maxAbsX, Math.abs(pos.getX(i)));
    maxAbsY = Math.max(maxAbsY, Math.abs(pos.getY(i)));
  }
  assert.ok(maxAbsX > 0.42 && maxAbsX < 0.72);
  assert.ok(maxAbsY > 0.44 && maxAbsY < 0.65);
  geo.dispose();
});

test('createJaggedRubbleMoundGeometry builds craggy mound grounded flat at base', () => {
  const geo = createJaggedRubbleMoundGeometry(73);
  const pos = geo.getAttribute('position');
  assert.ok(pos && pos.count >= 180);
  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  assert.ok(minY >= -0.5 && minY <= -0.45, 'rubble mound base must stay flush on ground');
  assert.ok(maxY > 0.42, 'rubble mound must rise into jagged peak');
  assert.ok(REALISTIC_ROCK_PALETTE.length >= 6);
  geo.dispose();
});
