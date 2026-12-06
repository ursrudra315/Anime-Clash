import assert from 'node:assert/strict';
import test from 'node:test';
import {HERO_LIST} from '../constants';
import {
  computeEpicMoveChoreography,
  createAnimeAuraShaderMaterial,
  createAnimeSlashShaderMaterial,
  createShockwaveDomeShaderMaterial,
  createTaperedCrescentGeometry,
  HERO_EPIC_PROFILES,
} from './epicVfx';

test('all 6 heroes have distinct epic VFX profiles and iconic move callouts', () => {
  assert.equal(HERO_LIST.length, 6);
  const qCallouts = new Set<string>();
  const eCallouts = new Set<string>();
  for (const h of HERO_LIST) {
    const p = HERO_EPIC_PROFILES[h.id];
    assert.ok(p, `Missing epic profile for ${h.id}`);
    assert.ok(p.auraCore.startsWith('#'));
    assert.ok(p.auraEdge.startsWith('#'));
    assert.ok(p.idleAuraFloor > 0 && p.idleAuraFloor <= 0.5);
    assert.ok(p.skillECallout.length >= 6);
    assert.ok(p.specialQCallout.length >= 6);
    qCallouts.add(p.specialQCallout);
    eCallouts.add(p.skillECallout);
  }
  assert.equal(qCallouts.size, 6);
  assert.equal(eCallouts.size, 6);
});

test('epic move choreography escalates cleanly from finisher to skillE to specialQ and awakens stronger', () => {
  for (const h of HERO_LIST) {
    const fin = computeEpicMoveChoreography(h.id, 'finisher', false);
    const skill = computeEpicMoveChoreography(h.id, 'skillE', false);
    const specBase = computeEpicMoveChoreography(h.id, 'specialQ', false);
    const specAwake = computeEpicMoveChoreography(h.id, 'specialQ', true);

    assert.ok(specBase.ringCount >= skill.ringCount);
    assert.ok(specBase.fovKick > fin.fovKick);
    assert.ok(specAwake.domeRadius > specBase.domeRadius);
    assert.ok(specAwake.lightningForks > specBase.lightningForks);
    assert.ok(specBase.impactWord.length > 0);
  }
});

test('GLSL anime flame aura shader material initializes uniforms cleanly and disposes safely', () => {
  const mat = createAnimeAuraShaderMaterial('#fff7d6', '#f59e0b', 0.72);
  assert.equal(mat.transparent, true);
  assert.equal(mat.depthWrite, false);
  assert.equal(mat.uniforms.uIntensity.value, 0.72);
  assert.equal(mat.uniforms.uTime.value, 0);
  assert.ok(mat.vertexShader.includes('uTime'));
  assert.ok(mat.fragmentShader.includes('fresnel'));
  mat.dispose();
});

test('tapered crescent blade geometry narrows to sharp tips and has finite UVs', () => {
  const geo = createTaperedCrescentGeometry(1.06, 0.46, Math.PI * 0.96, 24);
  const pos = geo.getAttribute('position');
  const uv = geo.getAttribute('uv');
  assert.ok(pos && pos.count === (24 + 1) * 2);
  assert.ok(uv && uv.count === pos.count);
  assert.ok(geo.index && geo.index.count === 24 * 6);

  // Tip vertices at i=0 should converge tightly (inner & outer almost coincident)
  const tipInnerR = Math.hypot(pos.getX(0), pos.getY(0));
  const tipOuterR = Math.hypot(pos.getX(1), pos.getY(1));
  assert.ok(Math.abs(tipOuterR - tipInnerR) < 0.001, 'crescent start tip must taper to a razor point');

  // Center vertices at i=12 should swell to full blade width
  const midInnerR = Math.hypot(pos.getX(24), pos.getY(24));
  const midOuterR = Math.hypot(pos.getX(25), pos.getY(25));
  assert.ok(midOuterR - midInnerR > 0.4, 'crescent belly must swell to full width');
  geo.dispose();
});

test('GLSL anime slash and Fresnel shockwave dome shaders expose zero-allocation uniforms', () => {
  const slashMat = createAnimeSlashShaderMaterial('#00ff88');
  assert.equal(slashMat.transparent, true);
  assert.equal(slashMat.depthWrite, false);
  assert.equal(slashMat.uniforms.uProgress.value, 0);
  assert.ok(slashMat.fragmentShader.includes('cuttingEdge'));
  slashMat.dispose();

  const domeMat = createShockwaveDomeShaderMaterial('#fef08a');
  assert.equal(domeMat.transparent, true);
  assert.equal(domeMat.depthWrite, false);
  assert.equal(domeMat.uniforms.uProgress.value, 0);
  assert.equal(domeMat.uniforms.uTime.value, 0);
  assert.ok(domeMat.fragmentShader.includes('fresnelRim'));
  domeMat.dispose();
});
