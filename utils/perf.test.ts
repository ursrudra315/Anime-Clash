import test from 'node:test';
import assert from 'node:assert/strict';
import {HERO_FINISHERS, HERO_LIST, HERO_MAP} from '../constants';
import {resolveGraphicsBudget} from './perf';
import {
  canSkipVictoryPose,
  computeVictoryCameraFrame,
  isVictoryPoseComplete,
  VICTORY_POSE_DURATION,
  VICTORY_POSE_PROFILES,
} from './victoryPose';

test('all 6 playable heroes have corrected iconic anime names and unique palettes', () => {
  assert.equal(HERO_LIST.length, 6);
  assert.equal(HERO_MAP.titan.name, 'SAITAMA');
  assert.equal(HERO_MAP.solaris.name, 'GOKU');
  assert.equal(HERO_MAP.kaze.name, 'NARUTO');
  assert.equal(HERO_MAP.vector.name, 'LUFFY');
  assert.equal(HERO_MAP.aether.name, 'GOJO');
  assert.equal(HERO_MAP.kensai.name, 'ZORO');

  for (const hero of HERO_LIST) {
    assert.ok(hero.codename.length > 0);
    assert.equal(HERO_FINISHERS[hero.id].length, 3);
  }
});

test('graphics budget optimizes MEDIUM for 60 FPS and disables heavy bloom/shadows on FAST and software WebGL', () => {
  const swHigh = resolveGraphicsBudget('high', true);
  assert.equal(swHigh.shadowsEnabled, false);
  assert.equal(swHigh.bloomEnabled, false);
  assert.equal(swHigh.antialias, false);
  assert.equal(swHigh.maxDpr, 1.0);
  assert.equal(swHigh.shadowFrameInterval, 0);

  const gpuMed = resolveGraphicsBudget('medium', false);
  assert.equal(gpuMed.maxDpr, 1.0);
  assert.equal(gpuMed.shadowsEnabled, true);
  assert.equal(gpuMed.shadowFrameInterval, 2);
  assert.equal(gpuMed.bloomEnabled, false);

  const gpuHigh = resolveGraphicsBudget('high', false);
  assert.equal(gpuHigh.shadowsEnabled, true);
  assert.equal(gpuHigh.bloomEnabled, true);
  assert.equal(gpuHigh.antialias, true);
  assert.equal(gpuHigh.shadowMapSize, 1024);
  assert.equal(gpuHigh.shadowFrameInterval, 1);

  const gpuFast = resolveGraphicsBudget('fast', false);
  assert.equal(gpuFast.shadowsEnabled, false);
  assert.equal(gpuFast.bloomEnabled, false);
  assert.ok(gpuFast.rainCap < gpuHigh.rainCap);
});

test('3D victory pose profiles and camera framing cover all 6 heroes cleanly', () => {
  for (const hero of HERO_LIST) {
    const profile = VICTORY_POSE_PROFILES[hero.id];
    assert.ok(profile, `missing victory pose profile for ${hero.id}`);
    assert.equal(profile.heroName, hero.name);
    assert.ok(profile.poseTitle.length > 4);
    assert.ok(profile.quote.length > 10);

    const fStart = computeVictoryCameraFrame(hero.id, 0, 10, 0, 20, 0);
    const fMid = computeVictoryCameraFrame(hero.id, VICTORY_POSE_DURATION * 0.5, 10, 0, 20, 0);
    const fEnd = computeVictoryCameraFrame(hero.id, VICTORY_POSE_DURATION, 10, 0, 20, 0);

    // Camera stands in front of hero (-Z at yaw=0) so camZ < anchorZ
    assert.ok(fStart.camZ < 20, `camera should frame front of ${hero.id}`);
    assert.ok(fEnd.camZ < 20, `settled camera should frame front of ${hero.id}`);
    // Camera sweeps across azimuth and rises smoothly from dramatic low angle
    assert.notEqual(fStart.camX, fEnd.camX);
    assert.ok(fEnd.camY > fStart.camY);
    assert.ok(fMid.fov > fStart.fov && fEnd.fov >= fMid.fov);
  }

  assert.equal(canSkipVictoryPose(0.2), false);
  assert.equal(canSkipVictoryPose(0.6), true);
  assert.equal(isVictoryPoseComplete(VICTORY_POSE_DURATION - 0.1), false);
  assert.equal(isVictoryPoseComplete(VICTORY_POSE_DURATION), true);
});
