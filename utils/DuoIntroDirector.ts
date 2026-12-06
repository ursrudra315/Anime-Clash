import * as THREE from 'three';
import type {HeroAnimState} from '../components/HeroModels';
import {HERO_MAP} from '../constants';
import type {HeroId} from '../types';
import type {DestructionManager} from './DestructionManager';
import {gameAudio} from './helper';
import type {LightningBoltPool} from './LightningBoltPool';

export interface DuoIntroState {
  p1Pos: THREE.Vector3;
  p1RotY: number;
  p2Pos: THREE.Vector3;
  p2RotY: number;
  p2Visible: boolean;
  p2ActiveAfter: boolean;
  shotFiredMask: number;
}

export interface DuoIntroCallbacks {
  getGroundHeight: (x: number, z: number) => number;
  spawnRing: (
    x: number,
    y: number,
    z: number,
    maxRadius: number,
    color: string,
    duration?: number,
    rotX?: number,
    rotY?: number,
  ) => void;
  spawnSparks: (
    x: number,
    y: number,
    z: number,
    count: number,
    color: string,
    speed: number,
    length?: number,
  ) => void;
  setRimLight: (
    slotIdx: 0 | 1,
    x: number,
    y: number,
    z: number,
    color: string,
    intensity: number,
  ) => void;
  setFrozenRainVisible: (
    visible: boolean,
    cx: number,
    cy: number,
    cz: number,
    releasing: boolean,
    relT: number,
  ) => void;
  setOrbitPebblesVisible: (
    visible: boolean,
    cx: number,
    cy: number,
    cz: number,
    rotY: number,
  ) => void;
  setCometVisible: (
    visible: boolean,
    x: number,
    y: number,
    z: number,
    color: string,
    rotY: number,
  ) => void;
  destruction: DestructionManager;
  lightningPool: LightningBoltPool;
}

const _camDesired = new THREE.Vector3();
const _camLook = new THREE.Vector3();
const _gameplayCamPos = new THREE.Vector3();
const _gameplayLook = new THREE.Vector3();

function triggerFocusBeatVisual(
  heroId: HeroId,
  x: number,
  y: number,
  z: number,
  cb: DuoIntroCallbacks,
): void {
  const accent = HERO_MAP[heroId].accentColor;
  if (heroId === 'titan') {
    cb.spawnRing(x, y + 0.25, z, 9.5, '#ffffff', 0.45);
    cb.destruction.spawnGroundCouplingSpray(x, z, 7.0, 12);
    gameAudio.playJumpLandingThud();
  } else if (heroId === 'solaris') {
    cb.spawnRing(x, y + 1.2, z, 7.5, '#fde047', 0.42);
    cb.spawnSparks(x, y + 1.6, z, 14, '#fef08a', 24, 2.2);
    cb.lightningPool.spawnBolt(x, y + 5.5, z, x, y + 1.2, z, '#fde047', 0.2, 0.16, 0.9);
    gameAudio.playAwakeningHum();
  } else if (heroId === 'kaze') {
    cb.spawnRing(x, y + 0.35, z, 8.2, '#22d3ee', 0.42);
    cb.destruction.spawnDustCloud(x, y + 0.6, z, 5, 1.35, '#f8fafc');
    gameAudio.playWindWhooshChime();
  } else if (heroId === 'vector') {
    cb.spawnRing(x, y + 0.3, z, 7.8, '#fb7185', 0.42);
    cb.destruction.spawnRainSteam(x, y + 0.9, z, 5, 1.5);
    cb.lightningPool.spawnBolt(x - 0.8, y + 2.4, z, x + 0.8, y + 1.0, z, '#ff2e4c', 0.2, 0.14, 0.7);
    gameAudio.playSizzleSteam();
  } else if (heroId === 'aether') {
    cb.spawnRing(x, y + 1.4, z, 8.6, '#7dd3fc', 0.45);
    cb.spawnSparks(x, y + 1.6, z, 12, '#bae6fd', 20, 2.0);
    gameAudio.playCosmicDomeExpand();
  } else if (heroId === 'kensai') {
    cb.spawnRing(x, y + 0.5, z, 8.4, '#10b981', 0.44);
    cb.spawnSparks(x, y + 1.4, z, 14, '#34d399', 24, 2.2);
    cb.lightningPool.spawnBolt(x - 1.0, y + 2.2, z, x + 1.0, y + 0.8, z, '#10b981', 0.18, 0.14, 0.75);
    gameAudio.playBladeDrawChime();
  } else {
    cb.spawnRing(x, y + 0.4, z, 7.5, accent, 0.4);
  }
}

function setHeroFocusFlags(anim: HeroAnimState, heroId: HeroId, active: boolean): void {
  anim.titanShadowForce = heroId === 'titan' && active;
  anim.solarisGoldForce = heroId === 'solaris' && active;
  anim.kazeTailsForce = heroId === 'kaze' && active;
  anim.vectorFlexForce = heroId === 'vector' && active;
  anim.aetherFlexForce = heroId === 'aether' && active;
  anim.kensaiFlexForce = heroId === 'kensai' && active;
  if (heroId === 'kensai' && active) {
    anim.eyeGlintTimer = Math.max(anim.eyeGlintTimer, 0.35);
  }
}

/**
 * 6.0-Second, 4-Shot Tag-Team Duo Hero Intro Cutscene Director:
 * - Shot 1 (0.0–1.7s): Main Hero (P1) Signature Origin Arrival at x = -1.6
 * - Shot 2 (1.7–3.3s): Smooth whip-pan right as Partner Hero (P2) arrives dynamically at x = +1.6
 * - Shot 3 (3.3–5.0s): Dramatic wide front-quarter orbital push-in (FOV 46) framing BOTH Heroes side-by-side + simultaneous focus beats + Dual Title Card (`[P1] × [P2] / TAG-TEAM VANGUARD`)
 * - Shot 4 (5.0–6.0s): P2 ready nod + aura-trailed upward/backward launch to rooftop standby -> seamless camera glide behind P1 -> Wave 1 begins!
 */
export function updateDuoIntroCutscene(
  el: number,
  rawDt: number,
  nowSec: number,
  p1Id: HeroId,
  p2Id: HeroId,
  p1Anim: HeroAnimState,
  p2Anim: HeroAnimState,
  state: DuoIntroState,
  camera: THREE.PerspectiveCamera,
  cb: DuoIntroCallbacks,
  p2StaysOnField = true,
): {
  letterboxPct: number;
  ambientDim: number;
  titleVisible: boolean;
  finished: boolean;
} {
  camera.up.set(0, 1, 0);

  const p1Def = HERO_MAP[p1Id];
  const p2Def = HERO_MAP[p2Id];
  const ix = 0;
  const iz = 26;
  const p1HomeX = ix - 1.6;
  const p1HomeZ = iz;
  const p2HomeX = ix + 1.6;
  const p2HomeZ = iz + 0.4;
  const groundY = cb.getGroundHeight(ix, iz);

  // Reset per-frame transient flags on both hero anim states
  p1Anim.speed = 0;
  p1Anim.grounded = true;
  p1Anim.flying = false;
  p1Anim.dashing = false;
  p1Anim.landingTimer = 0;
  p1Anim.attackAnimId = 'none';
  p1Anim.attackPhase = 'none';
  p1Anim.introShot = 0;
  p1Anim.introTime = 0;
  setHeroFocusFlags(p1Anim, p1Id, false);

  p2Anim.speed = 0;
  p2Anim.grounded = true;
  p2Anim.flying = false;
  p2Anim.dashing = false;
  p2Anim.landingTimer = 0;
  p2Anim.attackAnimId = 'none';
  p2Anim.attackPhase = 'none';
  p2Anim.introShot = 0;
  p2Anim.introTime = 0;
  setHeroFocusFlags(p2Anim, p2Id, false);

  cb.setFrozenRainVisible(false, ix, groundY, iz, false, 0);
  cb.setOrbitPebblesVisible(false, ix, groundY, iz, nowSec);
  cb.setCometVisible(false, ix, groundY, iz, '#fde047', nowSec);

  // Place TWO pooled coloured rim PointLights behind the duo (Slot 0 = P1 aura, Slot 1 = P2 aura!)
  const rimFade = el > 5.0 ? Math.max(0, 1 - (el - 5.0) / 0.85) : 1.0;
  cb.setRimLight(0, p1HomeX - 1.5, groundY + 2.8, p1HomeZ + 3.2, p1Def.accentColor, 48 * rimFade);
  cb.setRimLight(
    1,
    p2HomeX + 1.5,
    groundY + 2.8,
    p2HomeZ + 3.2,
    p2Def.accentColor,
    el >= 1.7 ? 48 * rimFade : 0,
  );

  // --- MAIN HERO (P1) CHOREOGRAPHY (Arrives in Shot 1, holds combat stance in Shots 2–4!) ---
  state.p1Pos.set(p1HomeX, groundY, p1HomeZ);
  state.p1RotY = 0; // Strictly facing -Z forward toward open intersection!

  if (el < 1.7) {
    // Shot 1 (0.0–1.7s): P1's signature origin entrance mapped cleanly onto existing intro pose beats!
    const p1Norm = el / 1.7;
    p1Anim.introShot = el < 0.85 ? 1 : 2;
    p1Anim.introTime = p1Norm * 3.2;

    if (p1Id === 'solaris') {
      const dropT = Math.min(1, el / 0.78);
      const sy = THREE.MathUtils.lerp(groundY + 28, groundY + 1.2, 1 - Math.pow(1 - dropT, 2));
      state.p1Pos.set(p1HomeX, el < 0.78 ? sy : groundY + (el < 1.55 ? 0.55 : 0), p1HomeZ);
      p1Anim.flying = el < 1.55;
      p1Anim.grounded = el >= 1.55;
      if (el < 0.78) {
        cb.setCometVisible(true, p1HomeX, sy + 1.4, p1HomeZ, '#fde047', nowSec * 14);
      } else {
        cb.setOrbitPebblesVisible(true, p1HomeX, groundY + 0.9, p1HomeZ, nowSec * 1.4);
      }
      if (el >= 0.78 && (state.shotFiredMask & 1) === 0) {
        state.shotFiredMask |= 1;
        gameAudio.playTeleportChirp();
        cb.spawnRing(p1HomeX, groundY + 0.25, p1HomeZ, 8.5, '#fde047', 0.45);
        cb.destruction.spawnRainSteam(p1HomeX, groundY + 0.4, p1HomeZ, 5, 1.5);
      }
    } else if (p1Id === 'kaze') {
      const flipT = Math.min(1, el / 0.78);
      const fy = el < 0.78 ? groundY + Math.sin(flipT * Math.PI) * 7.5 + (1 - flipT) * 9 : groundY;
      const fz = THREE.MathUtils.lerp(p1HomeZ + 11, p1HomeZ, flipT);
      state.p1Pos.set(p1HomeX, fy, fz);
      p1Anim.grounded = el >= 0.78;
      if (el >= 0.78 && (state.shotFiredMask & 1) === 0) {
        state.shotFiredMask |= 1;
        gameAudio.playJumpLandingThud();
        gameAudio.playWindWhooshChime();
        cb.destruction.spawnDustCloud(p1HomeX, groundY + 0.7, p1HomeZ, 7, 1.7, '#f8fafc');
        cb.spawnRing(p1HomeX, groundY + 0.2, p1HomeZ, 7.5, '#22d3ee', 0.42);
      }
    } else if (p1Id === 'vector') {
      const swT = Math.min(1, el / 0.8);
      const vx = THREE.MathUtils.lerp(p1HomeX - 11, p1HomeX, swT);
      const vy = el < 0.8 ? groundY + Math.pow(1 - swT, 1.6) * 10 : groundY;
      state.p1Pos.set(vx, vy, p1HomeZ);
      p1Anim.grounded = el >= 0.8;
      if (el >= 0.8 && (state.shotFiredMask & 1) === 0) {
        state.shotFiredMask |= 1;
        gameAudio.playJumpLandingThud();
        gameAudio.playSizzleSteam();
        cb.destruction.spawnRoadCrater(p1HomeX, p1HomeZ, 3.2, 'crater', 6);
        cb.destruction.spawnRainSteam(p1HomeX, groundY + 0.6, p1HomeZ, 6, 1.6);
        cb.spawnSparks(p1HomeX, groundY + 0.5, p1HomeZ, 12, '#ff2e4c', 22, 2.0);
      }
    } else if (p1Id === 'aether') {
      const walkT = Math.min(1, el / 0.95);
      state.p1Pos.set(p1HomeX, groundY, THREE.MathUtils.lerp(p1HomeZ + 4.5, p1HomeZ, walkT));
      cb.setFrozenRainVisible(true, p1HomeX, groundY, p1HomeZ, false, 0);
      if (el >= 0.2 && (state.shotFiredMask & 1) === 0) {
        state.shotFiredMask |= 1;
        gameAudio.playCosmicDomeExpand();
        cb.spawnRing(p1HomeX, groundY + 0.3, p1HomeZ, 6.5, '#7dd3fc', 0.5);
      }
    } else if (p1Id === 'kensai') {
      const glT = Math.min(1, el / 0.82);
      state.p1Pos.set(THREE.MathUtils.lerp(p1HomeX - 8, p1HomeX, glT), groundY, p1HomeZ);
      if (Math.random() < 0.55) {
        cb.destruction.spawnDustCloud(state.p1Pos.x, groundY + 0.5, p1HomeZ, 1, 1.2, '#10b981');
      }
      if (el >= 0.82 && (state.shotFiredMask & 1) === 0) {
        state.shotFiredMask |= 1;
        gameAudio.playBladeDrawChime();
        cb.spawnRing(p1HomeX, groundY + 0.25, p1HomeZ, 7.2, '#10b981', 0.42);
      }
    } else {
      // TITAN-ZERO: Billowing crimson-white cape wind + glove adjust
      if (el >= 0.2 && (state.shotFiredMask & 1) === 0) {
        state.shotFiredMask |= 1;
        gameAudio.playWindWhooshChime();
        cb.spawnRing(p1HomeX, groundY + 0.2, p1HomeZ, 6.2, '#ffffff', 0.45);
      }
    }
  } else {
    // Shots 2–4: P1 stands confidently at center-left ready for combat!
    state.p1Pos.set(p1HomeX, groundY, p1HomeZ);
    state.p1RotY = 0.08; // Subtle front-quarter heroic angle
    if (el >= 3.3 && el < 5.0) {
      setHeroFocusFlags(p1Anim, p1Id, el >= 3.55);
    }
  }

  // --- PARTNER HERO (P2) CHOREOGRAPHY (Hidden in Shot 1 -> Dynamic Arrival in Shot 2 -> Line-Up Shot 3 -> Launch in Shot 4!) ---
  if (el < 1.7) {
    state.p2Visible = false;
    state.p2Pos.set(p2HomeX, groundY + 26, p2HomeZ);
    state.p2RotY = -0.14;
  } else if (el < 3.3) {
    // Shot 2 (1.7–3.3s): P2's own signature landing / warp beat!
    state.p2Visible = true;
    state.p2RotY = -0.14;
    const t2 = el - 1.7; // 0..1.6s

    if (p2Id === 'titan') {
      // TITAN-ZERO drops from above with booming asphalt dust ring & snapping white cape!
      const dropT = Math.min(1, t2 / 0.55);
      const py = THREE.MathUtils.lerp(groundY + 28, groundY, dropT * dropT);
      state.p2Pos.set(p2HomeX, py, p2HomeZ);
      p2Anim.grounded = dropT >= 1;
      if (dropT >= 1 && t2 < 1.05) {
        p2Anim.landingTimer = 0.35;
      }
      if (dropT >= 1 && (state.shotFiredMask & 2) === 0) {
        state.shotFiredMask |= 2;
        gameAudio.playCraterRumble(0.95);
        gameAudio.playJumpLandingThud();
        cb.destruction.spawnRoadCrater(p2HomeX, p2HomeZ, 4.2, 'crater', 8);
        cb.destruction.spawnGroundCouplingSpray(p2HomeX, p2HomeZ, 8.5, 14);
        cb.spawnRing(p2HomeX, groundY + 0.25, p2HomeZ, 10.5, '#ffffff', 0.48);
      }
    } else if (p2Id === 'solaris') {
      // SOLARIS teleports in with sharp golden flash hovering briefly before touching down!
      const hoverY = t2 < 0.95 ? groundY + 2.8 : THREE.MathUtils.lerp(groundY + 2.8, groundY, Math.min(1, (t2 - 0.95) / 0.45));
      state.p2Pos.set(p2HomeX, hoverY, p2HomeZ);
      p2Anim.flying = t2 < 1.35;
      p2Anim.grounded = t2 >= 1.35;
      p2Anim.solarisGoldForce = t2 < 1.1;
      if (t2 >= 0.08 && (state.shotFiredMask & 2) === 0) {
        state.shotFiredMask |= 2;
        gameAudio.playTeleportChirp();
        cb.spawnRing(p2HomeX, groundY + 3.2, p2HomeZ, 8.2, '#fde047', 0.45);
        cb.spawnSparks(p2HomeX, groundY + 3.2, p2HomeZ, 16, '#fef08a', 26, 2.4);
        cb.lightningPool.spawnBolt(p2HomeX, groundY + 12, p2HomeZ, p2HomeX, groundY + 2.8, p2HomeZ, '#fde047', 0.2, 0.2, 1.2);
      }
    } else if (p2Id === 'kaze') {
      // KAZE lands out of swirling white smoke burst with fluttering headband ribbons!
      const dropT = Math.min(1, t2 / 0.48);
      const py = THREE.MathUtils.lerp(groundY + 10, groundY, dropT * dropT);
      state.p2Pos.set(p2HomeX, py, p2HomeZ);
      p2Anim.grounded = dropT >= 1;
      p2Anim.kazeDoubleJumpFlip = dropT < 1 ? (1 - dropT) * 0.42 : 0;
      if (dropT >= 1 && t2 < 0.95) p2Anim.landingTimer = 0.28;
      if (dropT >= 1 && (state.shotFiredMask & 2) === 0) {
        state.shotFiredMask |= 2;
        gameAudio.playWindWhooshChime();
        gameAudio.playJumpLandingThud();
        cb.destruction.spawnDustCloud(p2HomeX, groundY + 0.8, p2HomeZ, 9, 1.9, '#f8fafc');
        cb.spawnRing(p2HomeX, groundY + 0.25, p2HomeZ, 8.5, '#22d3ee', 0.42);
      }
    } else if (p2Id === 'vector') {
      // VECTOR slings in on a stretched elastic arm into a crouched steam landing!
      const slingT = Math.min(1, t2 / 0.52);
      const vx = THREE.MathUtils.lerp(p2HomeX + 12.5, p2HomeX, slingT);
      const vy = THREE.MathUtils.lerp(groundY + 9.5, groundY, slingT * slingT);
      state.p2Pos.set(vx, vy, p2HomeZ);
      p2Anim.grounded = slingT >= 1;
      p2Anim.vectorGrappling = slingT < 1;
      if (slingT >= 1 && t2 < 1.05) p2Anim.landingTimer = 0.36;
      if (slingT >= 1 && (state.shotFiredMask & 2) === 0) {
        state.shotFiredMask |= 2;
        gameAudio.playJumpLandingThud();
        gameAudio.playSizzleSteam();
        cb.destruction.spawnRoadCrater(p2HomeX, p2HomeZ, 3.6, 'crater', 6);
        cb.destruction.spawnRainSteam(p2HomeX, groundY + 0.7, p2HomeZ, 7, 1.7);
        cb.spawnSparks(p2HomeX, groundY + 0.5, p2HomeZ, 14, '#fb7185', 24, 2.2);
      }
    } else if (p2Id === 'aether') {
      // AETHER-SIX warps in smoothly inside a pale-blue spatial ripple freezing raindrops around him!
      const warpT = Math.min(1, t2 / 0.55);
      state.p2Pos.set(p2HomeX, groundY + (1 - warpT) * 1.4, p2HomeZ);
      p2Anim.grounded = warpT >= 1;
      p2Anim.stasisDomeTimer = warpT < 1 ? 0.35 : 0;
      cb.setFrozenRainVisible(true, p2HomeX, groundY, p2HomeZ, t2 > 1.25, Math.max(0, t2 - 1.25));
      if (t2 >= 0.08 && (state.shotFiredMask & 2) === 0) {
        state.shotFiredMask |= 2;
        gameAudio.playCosmicDomeExpand();
        gameAudio.playTeleportChirp();
        cb.spawnRing(p2HomeX, groundY + 1.4, p2HomeZ, 7.8, '#7dd3fc', 0.48);
        cb.spawnSparks(p2HomeX, groundY + 1.4, p2HomeZ, 12, '#bae6fd', 20, 2.0);
      }
    } else {
      // KENSAI dashes in through emerald mist drawing twin blades with crisp metallic chime!
      const dashT = Math.min(1, t2 / 0.48);
      const kx = THREE.MathUtils.lerp(p2HomeX + 13.5, p2HomeX, 1 - Math.pow(1 - dashT, 2));
      state.p2Pos.set(kx, groundY, p2HomeZ);
      p2Anim.dashing = dashT < 1;
      p2Anim.speed = dashT < 1 ? 24 : 0;
      if (dashT < 1 && Math.random() < 0.75) {
        cb.destruction.spawnDustCloud(kx, groundY + 0.65, p2HomeZ, 2, 1.35, '#10b981');
      }
      if (dashT >= 1 && (state.shotFiredMask & 2) === 0) {
        state.shotFiredMask |= 2;
        gameAudio.playBladeDrawChime();
        cb.spawnRing(p2HomeX, groundY + 0.3, p2HomeZ, 8.2, '#10b981', 0.44);
        cb.spawnSparks(p2HomeX, groundY + 1.3, p2HomeZ, 14, '#34d399', 26, 2.2);
      }
    }
  } else if (el < 5.0) {
    // Shot 3 (3.3–5.0s): HEROIC DUO LINE-UP SHOT! Both side-by-side + simultaneous focus beats!
    state.p2Visible = true;
    state.p2Pos.set(p2HomeX, groundY, p2HomeZ);
    state.p2RotY = -0.14;
    setHeroFocusFlags(p2Anim, p2Id, el >= 3.55);

    if (el >= 3.55 && (state.shotFiredMask & 4) === 0) {
      state.shotFiredMask |= 4;
      triggerFocusBeatVisual(p1Id, p1HomeX, groundY, p1HomeZ, cb);
      triggerFocusBeatVisual(p2Id, p2HomeX, groundY, p2HomeZ, cb);
    }
  } else {
    // Shot 4 (5.0–6.0s): SEAMLESS MATCH HANDOFF
    const t4 = THREE.MathUtils.clamp(el - 5.0, 0, 1); // 0..1.0s
    const easeS = t4 * t4 * (3 - 2 * t4);
    state.p1RotY = THREE.MathUtils.lerp(0.08, 0, easeS);

    if (p2StaysOnField) {
      // ALWAYS ACTIVE TAG-TEAM MODE: P2 stays grounded right beside P1 (never jumps away and re-pops in!)
      // Smoothly settles into their flank combat-ready spot facing straight ahead toward Wave 1!
      const p2ReadyX = ix + 2.4;
      const p2ReadyZ = iz - 0.6;
      const p2CurX = THREE.MathUtils.lerp(p2HomeX, p2ReadyX, easeS);
      const p2CurZ = THREE.MathUtils.lerp(p2HomeZ, p2ReadyZ, easeS);
      state.p2Visible = true;
      state.p2Pos.set(p2CurX, cb.getGroundHeight(p2CurX, p2CurZ), p2CurZ);
      state.p2RotY = THREE.MathUtils.lerp(-0.14, 0, easeS);
      p2Anim.grounded = true;
      p2Anim.speed = t4 > 0.05 && t4 < 0.72 ? 6.5 : 0;
      if ((state.shotFiredMask & 8) === 0) {
        state.shotFiredMask |= 8;
        gameAudio.playWindWhooshChime();
        cb.spawnRing(p2HomeX, groundY + 0.25, p2HomeZ, 6.2, p2Def.accentColor, 0.36);
      }
    } else {
      // SUMMON-ONLY MODE: P2 leaps cleanly away to standby and remains off-field until player presses [G]!
      if (t4 < 0.16) {
        state.p2Visible = true;
        state.p2Pos.set(p2HomeX, groundY, p2HomeZ);
        state.p2RotY = -0.18;
      } else if (t4 < 0.76) {
        const lp = (t4 - 0.16) / 0.6;
        const easeL = lp * lp;
        state.p2Visible = true;
        state.p2Pos.set(
          p2HomeX + easeL * 8.5,
          groundY + easeL * 26.0,
          p2HomeZ + easeL * 11.5,
        );
        state.p2RotY = Math.PI + 0.45;
        p2Anim.grounded = false;
        p2Anim.flying = p2Id === 'solaris' || p2Id === 'aether';
        p2Anim.dashing = true;
        if ((state.shotFiredMask & 8) === 0) {
          state.shotFiredMask |= 8;
          gameAudio.playWindWhooshChime();
          cb.spawnRing(p2HomeX, groundY + 0.35, p2HomeZ, 7.5, p2Def.accentColor, 0.38);
          cb.spawnSparks(p2HomeX, groundY + 1.2, p2HomeZ, 12, p2Def.accentColor, 24, 2.2);
        }
        if (Math.random() < 0.75) {
          cb.spawnSparks(state.p2Pos.x, state.p2Pos.y + 1.0, state.p2Pos.z, 2, p2Def.accentColor, 16, 2.0);
        }
      } else {
        state.p2Visible = false;
        state.p2Pos.set(p1HomeX + 7.5, groundY, p1HomeZ + 4.5);
      }
    }
  }

  // --- CAMERA CHOREOGRAPHY ACROSS ALL 4 SHOTS (Strictly upright camera.up.set(0, 1, 0)!) ---
  const handoffT = THREE.MathUtils.clamp((el - 5.0) / 1.0, 0, 1);
  const letterboxPct =
    el < 0.25
      ? THREE.MathUtils.lerp(0, 12, el / 0.25)
      : el > 5.0
        ? THREE.MathUtils.lerp(12, 0, handoffT)
        : 12;
  const ambientDim = el > 5.0 ? THREE.MathUtils.lerp(0.58, 0, handoffT) : 0.58;

  let targetFov = 48;
  if (el < 1.7) {
    // Shot 1 (0.0–1.7s): Low dramatic front-quarter shot on P1 (center-left)
    const p1t = el / 1.7;
    targetFov = 48;
    _camDesired.set(
      p1HomeX - THREE.MathUtils.lerp(2.4, 1.3, p1t),
      groundY + THREE.MathUtils.lerp(1.35, 1.9, p1t),
      p1HomeZ - THREE.MathUtils.lerp(7.6, 5.4, p1t),
    );
    _camLook.set(state.p1Pos.x, Math.max(groundY + 1.3, state.p1Pos.y + 1.35), state.p1Pos.z);
    camera.position.lerp(_camDesired, Math.min(1, rawDt * 10));
    camera.lookAt(_camLook);
  } else if (el < 3.3) {
    // Shot 2 (1.7–3.3s): Smooth whip-pan right framing P2's dynamic arrival beside P1!
    const p2t = (el - 1.7) / 1.6;
    targetFov = 50;
    _camDesired.set(
      THREE.MathUtils.lerp(p1HomeX + 1.2, p2HomeX + 2.2, p2t),
      groundY + THREE.MathUtils.lerp(1.5, 2.0, p2t),
      p2HomeZ - THREE.MathUtils.lerp(6.8, 5.8, p2t),
    );
    _camLook.set(
      THREE.MathUtils.lerp(ix + 0.4, state.p2Pos.x, Math.min(1, p2t * 1.4)),
      Math.max(groundY + 1.35, Math.min(groundY + 4.8, state.p2Pos.y + 1.35)),
      state.p2Pos.z,
    );
    camera.position.lerp(_camDesired, Math.min(1, rawDt * 11));
    camera.lookAt(_camLook);
  } else if (el < 5.0) {
    // Shot 3 (3.3–5.0s): Low, dramatic wide front-quarter orbital push-in (FOV 46) framing BOTH P1 & P2 side-by-side!
    const p3t = (el - 3.3) / 1.7;
    targetFov = 46;
    const orbAngle = THREE.MathUtils.lerp(0.28, -0.24, p3t);
    const orbDist = THREE.MathUtils.lerp(8.6, 6.6, p3t);
    _camDesired.set(
      ix + Math.sin(orbAngle) * orbDist,
      groundY + THREE.MathUtils.lerp(1.15, 1.55, p3t),
      iz - Math.cos(orbAngle) * orbDist,
    );
    _camLook.set(ix, groundY + 1.55, iz + 0.15);
    camera.position.lerp(_camDesired, Math.min(1, rawDt * 9));
    camera.lookAt(_camLook);
  } else {
    // Shot 4 (5.0–6.0s): Smooth glide close behind P1's back (framing P2 right beside P1!) as FOV restores 46 -> 62!
    const easeH = handoffT * handoffT * (3 - 2 * handoffT);
    targetFov = THREE.MathUtils.lerp(46, 62, easeH);
    _gameplayCamPos.set(
      p1HomeX + 0.85,
      groundY + 1.85 + Math.sin(0.22) * 6.2 + 0.95,
      p1HomeZ + Math.cos(0.22) * 6.2,
    );
    _gameplayLook.set(p1HomeX, groundY + 1.85, p1HomeZ - 10.0);
    camera.position.lerp(_gameplayCamPos, Math.min(1, rawDt * (5 + easeH * 8)));
    _camLook.set(
      THREE.MathUtils.lerp(ix, _gameplayLook.x, easeH),
      THREE.MathUtils.lerp(groundY + 1.6, _gameplayLook.y, easeH),
      THREE.MathUtils.lerp(iz, _gameplayLook.z, easeH),
    );
    camera.lookAt(_camLook);
  }

  camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, Math.min(1, rawDt * 8));
  camera.updateProjectionMatrix();

  return {
    letterboxPct,
    ambientDim,
    titleVisible: el >= 3.3 && el <= 5.1,
    finished: el >= 6.0,
  };
}
