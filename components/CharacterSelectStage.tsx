import {useFrame, useThree} from '@react-three/fiber';
import React, {MutableRefObject, useEffect, useMemo, useRef} from 'react';
import * as THREE from 'three';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import type {HeroId} from '../types';
import {HERO_EPIC_PROFILES} from '../utils/epicVfx';
import {detectSoftwareWebGL} from '../utils/perf';
import {HeroAvatar, type HeroAnimState} from './HeroModels';

export interface ShowcaseStageControl {
  p1Hero: HeroId;
  p2Hero: HeroId;
  showP2: boolean;
  focusedSlot: 1 | 2;
  p1LockNonce: number;
  p2LockNonce: number;
  orbitYaw: number;
  parallaxX: number;
  parallaxY: number;
}

const STAGE_AURA_COLORS: Record<HeroId, {primary: string; secondary: string}> = {
  titan: {primary: '#facc15', secondary: '#ef4444'},
  solaris: {primary: '#f97316', secondary: '#38bdf8'},
  kaze: {primary: '#fb923c', secondary: '#22d3ee'},
  vector: {primary: '#ef4444', secondary: '#facc15'},
  aether: {primary: '#38bdf8', secondary: '#a855f7'},
  kensai: {primary: '#22c55e', secondary: '#a855f7'},
};

const _stDummy = new THREE.Object3D();
const _stColorA = new THREE.Color();
const _stColorB = new THREE.Color();
const _stCamTarget = new THREE.Vector3();
const _stLookTarget = new THREE.Vector3();

function createWetRooftopTextures(): {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const ctx = c.getContext('2d')!;
  const cr = document.createElement('canvas');
  cr.width = cr.height = 512;
  const rCtx = cr.getContext('2d')!;

  ctx.fillStyle = '#0c1220';
  ctx.fillRect(0, 0, 512, 512);
  rCtx.fillStyle = '#484848'; // Rain-slicked wet base
  rCtx.fillRect(0, 0, 512, 512);

  // Rooftop plaza tile seams
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.14)';
  ctx.lineWidth = 2;
  rCtx.strokeStyle = '#909090';
  rCtx.lineWidth = 3;
  for (let i = 0; i <= 512; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 512);
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
    ctx.stroke();

    rCtx.beginPath();
    rCtx.moveTo(i, 0);
    rCtx.lineTo(i, 512);
    rCtx.moveTo(0, i);
    rCtx.lineTo(512, i);
    rCtx.stroke();
  }

  // Glossy rain puddles reflecting rim lights & spotlights
  for (let p = 0; p < 16; p++) {
    const px = ((p * 173 + 47) % 440) + 36;
    const py = ((p * 251 + 71) % 440) + 36;
    const rad = 32 + (p % 5) * 18;
    const g = ctx.createRadialGradient(px, py, 4, px, py, rad);
    g.addColorStop(0, 'rgba(4, 8, 18, 0.65)');
    g.addColorStop(1, 'rgba(4, 8, 18, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(px, py, rad, 0, Math.PI * 2);
    ctx.fill();

    const rg = rCtx.createRadialGradient(px, py, 4, px, py, rad);
    rg.addColorStop(0, 'rgba(12, 12, 12, 0.98)');
    rg.addColorStop(1, 'rgba(72, 72, 72, 0)');
    rCtx.fillStyle = rg;
    rCtx.beginPath();
    rCtx.arc(px, py, rad, 0, Math.PI * 2);
    rCtx.fill();
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(4, 4);

  const roughnessMap = new THREE.CanvasTexture(cr);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(4, 4);

  return {map, roughnessMap};
}

function createInitialAnim(): HeroAnimState {
  return {
    speed: 0,
    grounded: true,
    flying: false,
    isBlocking: false,
    awakening: false,
    isPowerCharging: false,
    dashing: false,
    hurtTimer: 0,
    whiteFlashTimer: 0,
    volleySpread: 1.0,
    attackAnimId: 'none',
    attackPhase: 'none',
    attackProgress: 0,
    attackWindupFrac: 0.25,
    comboStep: 1,
    shotHand: 0,
    colossusStage: 0,
    landingTimer: 0,
    ultimateGlow: 0,
    leapCharge: 0,
    cometActive: false,
    stasisDomeTimer: 0,
    eyeGlintTimer: 0,
    downed: false,
    introShot: 0,
    introProgress: 0,
    introTime: 0,
    dramaticBeat: 0,
    dramaticProgress: 0,
  };
}

/** Applies each hero's crisp 0.9s signature "Ready Flex" animation upon Lock-In. */
function applyReadyFlex(
  anim: HeroAnimState,
  heroId: HeroId,
  flexElapsed: number,
  group: THREE.Group | null,
  baseY: number,
): void {
  const active = flexElapsed >= 0 && flexElapsed < 0.92;
  if (!active) {
    anim.introShot = 0;
    anim.introTime = 0;
    anim.ultimateGlow = 0;
    anim.eyeGlintTimer = 0;
    anim.awakening = false;
    if (group) {
      group.position.y = THREE.MathUtils.lerp(group.position.y, baseY, 0.16);
    }
    return;
  }

  const prog = flexElapsed / 0.92;
  anim.introShot = 2;
  anim.introProgress = prog;
  if (heroId === 'titan') {
    // Taps fists snapping his white cape outward!
    anim.introTime = 2.4 + prog * 0.45;
  } else if (heroId === 'solaris') {
    // Flares emissive golden hair and hovers gracefully upward!
    anim.introTime = 1.6 + prog * 0.6;
    anim.ultimateGlow = 1.0;
    if (group) {
      const lift = Math.sin(prog * Math.PI) * 0.65;
      group.position.y = THREE.MathUtils.lerp(group.position.y, baseY + lift, 0.24);
    }
  } else if (heroId === 'kaze') {
    // Spins bright glowing cyan vortex in raised palm with 3 energy tails!
    anim.introTime = 1.6 + prog * 0.9;
  } else if (heroId === 'vector') {
    // Pulls hat brim down then sparks crimson fist smash!
    anim.introTime = prog < 0.45 ? 1.8 : 2.65 + (prog - 0.45) * 0.5;
  } else if (heroId === 'aether') {
    // Lifts visor flashing neon-cyan eye + crosses two fingers!
    anim.introTime = 1.6 + prog * 1.25;
  } else {
    // Kensai snaps emerald blade forward with sharp horizontal emerald eye glint!
    anim.introTime = 1.3 + prog * 1.05;
    anim.eyeGlintTimer = 0.35;
  }
}

/**
 * Full-Screen Live 3D Fighting-Game Character Select Showcase Stage.
 * Renders on a dark rain-slicked rooftop pedestal overlooking a neon city skyline,
 * with live P1 + P2 3D HeroAvatar models, dynamic aura lighting, swap bursts,
 * 0.9s Ready Flex lock-in animations, and horizontal drag / parallax camera orbit.
 */
export const CharacterSelectStage = React.memo(function CharacterSelectStage({
  p1Hero,
  p2Hero,
  showP2,
  controlRef,
}: {
  p1Hero: HeroId;
  p2Hero: HeroId;
  showP2: boolean;
  controlRef: MutableRefObject<ShowcaseStageControl>;
}) {
  const {camera, size} = useThree();
  const isSoftwareGl = useMemo(() => detectSoftwareWebGL(), []);
  const rooftopTex = useMemo(() => createWetRooftopTextures(), []);

  useEffect(() => () => {
    rooftopTex.map.dispose();
    rooftopTex.roughnessMap.dispose();
  }, [rooftopTex]);

  const p1GroupRef = useRef<THREE.Group>(null);
  const p2GroupRef = useRef<THREE.Group>(null);
  const p1AnimRef = useRef<HeroAnimState>(createInitialAnim());
  const p2AnimRef = useRef<HeroAnimState>(createInitialAnim());

  const rimLeftRef = useRef<THREE.PointLight>(null);
  const rimRightRef = useRef<THREE.PointLight>(null);
  const spotConeMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const p1RingMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const p2RingMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const p1SwapFlashRef = useRef<THREE.Mesh>(null);
  const p2SwapFlashRef = useRef<THREE.Mesh>(null);
  const auraMotesRef = useRef<THREE.InstancedMesh>(null);
  const rainMotesRef = useRef<THREE.InstancedMesh>(null);
  const skylineBodyRef = useRef<THREE.InstancedMesh>(null);
  const skylineNeonRef = useRef<THREE.InstancedMesh>(null);
  const skylineBeaconRef = useRef<THREE.InstancedMesh>(null);

  const stageAnim = useRef({
    lastP1Hero: p1Hero,
    lastP2Hero: p2Hero,
    lastShowP2: showP2,
    lastP1LockNonce: controlRef.current.p1LockNonce,
    lastP2LockNonce: controlRef.current.p2LockNonce,
    p1SwapTimer: 0.45,
    p2SwapTimer: 0,
    p1FlexTimer: -1,
    p2FlexTimer: -1,
    camPunchTimer: 0,
    camRoll: 0,
  });

  // Distant glowing neon skyline ring overlooking the wet rooftop pedestal
  const skylineBuildings = useMemo(() => {
    const arr: Array<{
      x: number;
      z: number;
      w: number;
      h: number;
      d: number;
      neonColor: string;
      hasBeacon: boolean;
    }> = [];
    const neonPalette = ['#38bdf8', '#f43f5e', '#fbbf24', '#a855f7', '#10b981', '#22d3ee'];
    for (let i = 0; i < 34; i++) {
      const ang = -Math.PI * 0.92 + (i / 33) * Math.PI * 1.84;
      const dist = 26 + (i % 4) * 7.5;
      arr.push({
        x: Math.sin(ang) * dist,
        z: -Math.cos(ang) * dist - 6,
        w: 3.4 + (i % 5) * 1.25,
        h: 12 + ((i * 19) % 28),
        d: 3.4 + ((i + 2) % 4) * 1.1,
        neonColor: neonPalette[i % neonPalette.length],
        hasBeacon: i % 4 === 0,
      });
    }
    return arr;
  }, []);

  const auraSeeds = useMemo(
    () =>
      Array.from({length: 44}, (_, i) => ({
        ang: (i * 2.39996) % (Math.PI * 2),
        r: 0.78 + ((i * 17) % 100) / 100 * 1.35,
        y: ((i * 29) % 100) / 100 * 3.4,
        speed: 0.75 + (i % 5) * 0.28,
        size: 0.026 + (i % 4) * 0.012,
        isP2: i >= 26,
      })),
    [],
  );

  const rainSeeds = useMemo(
    () =>
      Array.from({length: 90}, (_, i) => ({
        x: ((i * 37.3) % 24) - 12,
        y: ((i * 13.7) % 14),
        z: ((i * 23.1) % 18) - 11,
        speed: 14 + (i % 5) * 2.5,
      })),
    [],
  );

  const beaconIndices = useMemo(
    () => skylineBuildings.filter((b) => b.hasBeacon),
    [skylineBuildings],
  );

  // Populate instanced skyline bodies, neon accent strips, and beacons once (77 draw calls -> 3)
  useEffect(() => {
    if (skylineBodyRef.current) {
      skylineBuildings.forEach((b, i) => {
        _stDummy.position.set(b.x, b.h * 0.5 - 6, b.z);
        _stDummy.rotation.set(0, 0, 0);
        _stDummy.scale.set(b.w, b.h, b.d);
        _stDummy.updateMatrix();
        skylineBodyRef.current!.setMatrixAt(i, _stDummy.matrix);
      });
      skylineBodyRef.current.instanceMatrix.needsUpdate = true;
    }
    if (skylineNeonRef.current) {
      skylineBuildings.forEach((b, i) => {
        _stDummy.position.set(b.x + b.w * 0.48, b.h * 0.5 - 6, b.z + b.d * 0.48);
        _stDummy.rotation.set(0, 0, 0);
        _stDummy.scale.set(0.14, b.h * 0.85, 0.14);
        _stDummy.updateMatrix();
        skylineNeonRef.current!.setMatrixAt(i, _stDummy.matrix);
        skylineNeonRef.current!.setColorAt(i, _stColorA.set(b.neonColor));
      });
      skylineNeonRef.current.instanceMatrix.needsUpdate = true;
      if (skylineNeonRef.current.instanceColor) {
        skylineNeonRef.current.instanceColor.needsUpdate = true;
      }
    }
    if (skylineBeaconRef.current) {
      beaconIndices.forEach((b, i) => {
        _stDummy.position.set(b.x, b.h - 5.4, b.z);
        _stDummy.rotation.set(0, 0, 0);
        _stDummy.scale.set(1, 1, 1);
        _stDummy.updateMatrix();
        skylineBeaconRef.current!.setMatrixAt(i, _stDummy.matrix);
      });
      skylineBeaconRef.current.instanceMatrix.needsUpdate = true;
    }
  }, [beaconIndices, skylineBuildings]);

  const {gl, scene} = useThree();
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const roomEnv = new RoomEnvironment();
    const envRT = pmrem.fromScene(roomEnv, 0.04);
    const prevEnv = scene.environment;
    scene.environment = envRT.texture;
    roomEnv.dispose();
    pmrem.dispose();
    return () => {
      scene.environment = prevEnv;
      envRT.dispose();
    };
  }, [gl, scene]);

  useFrame(({clock}, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = clock.getElapsedTime();
    const ctrl = controlRef.current;
    const st = stageAnim.current;

    // Detect Hero Swap on P1 or P2 -> trigger crisp energy flash/smoke burst!
    if (st.lastP1Hero !== p1Hero) {
      st.lastP1Hero = p1Hero;
      st.p1SwapTimer = 0.42;
      p1AnimRef.current = createInitialAnim();
    }
    if (st.lastP2Hero !== p2Hero || (!st.lastShowP2 && showP2)) {
      st.lastP2Hero = p2Hero;
      st.lastShowP2 = showP2;
      if (showP2) {
        st.p2SwapTimer = 0.42;
        p2AnimRef.current = createInitialAnim();
      }
    } else {
      st.lastShowP2 = showP2;
    }

    // Detect Lock-In Events -> trigger 0.9s Ready Flex + 4° Dutch-tilt camera punch-in!
    if (st.lastP1LockNonce !== ctrl.p1LockNonce) {
      st.lastP1LockNonce = ctrl.p1LockNonce;
      st.p1FlexTimer = 0;
      st.camPunchTimer = 0.9;
      st.p1SwapTimer = 0.48;
    }
    if (st.lastP2LockNonce !== ctrl.p2LockNonce) {
      st.lastP2LockNonce = ctrl.p2LockNonce;
      st.p2FlexTimer = 0;
      st.camPunchTimer = 0.9;
      st.p2SwapTimer = 0.48;
    }

    if (st.p1FlexTimer >= 0) {
      st.p1FlexTimer += dt;
      if (st.p1FlexTimer >= 0.95) st.p1FlexTimer = -1;
    }
    if (st.p2FlexTimer >= 0) {
      st.p2FlexTimer += dt;
      if (st.p2FlexTimer >= 0.95) st.p2FlexTimer = -1;
    }
    st.camPunchTimer = Math.max(0, st.camPunchTimer - dt);
    st.p1SwapTimer = Math.max(0, st.p1SwapTimer - dt);
    st.p2SwapTimer = Math.max(0, st.p2SwapTimer - dt);

    // Apply Ready Flex poses to P1 & P2 HeroAvatars
    applyReadyFlex(p1AnimRef.current, p1Hero, st.p1FlexTimer, p1GroupRef.current, 0.28);
    if (showP2) {
      applyReadyFlex(p2AnimRef.current, p2Hero, st.p2FlexTimer, p2GroupRef.current, 0.28);
    }

    // Apply living rim-focused anime Ki aura on showcase pedestals (subtle idle pulse, dramatic lock-in flare)
    const p1Profile = HERO_EPIC_PROFILES[p1Hero];
    const p2Profile = HERO_EPIC_PROFILES[p2Hero];
    p1AnimRef.current.ultimateGlow =
      st.p1FlexTimer >= 0
        ? 0.62
        : p1Profile.idleAuraFloor + Math.sin(t * 3.2) * 0.05;
    if (showP2) {
      p2AnimRef.current.ultimateGlow =
        st.p2FlexTimer >= 0
          ? 0.62
          : p2Profile.idleAuraFloor + Math.cos(t * 2.9) * 0.05;
    }

    // Smoothly shift Rim Lights & Volumetric Overhead Spotlight Cone to the currently focused Hero's signature aura!
    const focusHero = ctrl.focusedSlot === 2 && showP2 ? p2Hero : p1Hero;
    const focusColors = STAGE_AURA_COLORS[focusHero];
    _stColorA.set(focusColors.primary);
    _stColorB.set(focusColors.secondary);

    if (rimLeftRef.current) {
      rimLeftRef.current.color.lerp(_stColorA, Math.min(1, dt * 6));
      rimLeftRef.current.intensity = 16 + (st.camPunchTimer > 0 ? 12 : 0) + Math.sin(t * 4) * 2;
    }
    if (rimRightRef.current) {
      rimRightRef.current.color.lerp(_stColorB, Math.min(1, dt * 6));
      rimRightRef.current.intensity = 14 + (st.camPunchTimer > 0 ? 10 : 0) + Math.cos(t * 3.6) * 2;
    }
    if (spotConeMatRef.current) {
      spotConeMatRef.current.color.lerp(_stColorA, Math.min(1, dt * 6));
      spotConeMatRef.current.opacity = 0.08 + (st.camPunchTimer > 0 ? 0.08 : 0);
    }
    if (p1RingMatRef.current) {
      p1RingMatRef.current.color.set(STAGE_AURA_COLORS[p1Hero].primary);
    }
    if (p2RingMatRef.current) {
      p2RingMatRef.current.color.set(STAGE_AURA_COLORS[p2Hero].primary);
    }

    // Animate Swap Energy Flash Rings
    if (p1SwapFlashRef.current) {
      if (st.p1SwapTimer > 0) {
        p1SwapFlashRef.current.visible = true;
        const p = 1 - st.p1SwapTimer / 0.45;
        const sc = 0.6 + p * 3.4;
        p1SwapFlashRef.current.scale.set(sc, sc, 1);
        const mat = p1SwapFlashRef.current.material as THREE.MeshBasicMaterial;
        mat.color.set(STAGE_AURA_COLORS[p1Hero].primary);
        mat.opacity = (1 - p) * 0.92;
      } else {
        p1SwapFlashRef.current.visible = false;
      }
    }
    if (p2SwapFlashRef.current) {
      if (st.p2SwapTimer > 0 && showP2) {
        p2SwapFlashRef.current.visible = true;
        const p = 1 - st.p2SwapTimer / 0.45;
        const sc = 0.6 + p * 3.4;
        p2SwapFlashRef.current.scale.set(sc, sc, 1);
        const mat = p2SwapFlashRef.current.material as THREE.MeshBasicMaterial;
        mat.color.set(STAGE_AURA_COLORS[p2Hero].primary);
        mat.opacity = (1 - p) * 0.92;
      } else {
        p2SwapFlashRef.current.visible = false;
      }
    }

    // Animate Passive Rising Aura Particles around P1 & P2 Podiums
    if (auraMotesRef.current) {
      for (let i = 0; i < auraSeeds.length; i++) {
        const a = auraSeeds[i];
        if (a.isP2 && !showP2) {
          _stDummy.position.set(0, -999, 0);
          _stDummy.scale.set(0.001, 0.001, 0.001);
          _stDummy.updateMatrix();
          auraMotesRef.current.setMatrixAt(i, _stDummy.matrix);
          continue;
        }
        const cx = a.isP2 ? 1.55 : showP2 ? -1.15 : -0.15;
        const cz = a.isP2 ? -0.55 : 0.45;
        const y = 0.35 + ((a.y + t * a.speed) % 3.4);
        const ang = a.ang + t * (a.isP2 ? -0.85 : 0.95);
        _stDummy.position.set(cx + Math.cos(ang) * a.r, y, cz + Math.sin(ang) * a.r);
        _stDummy.rotation.set(t * 2, t * 3, 0);
        const fade = Math.sin(((y - 0.35) / 3.4) * Math.PI);
        const sc = Math.max(0.001, a.size * fade * 1.4);
        _stDummy.scale.set(sc, sc * 2.2, sc);
        _stDummy.updateMatrix();
        auraMotesRef.current.setMatrixAt(i, _stDummy.matrix);
        const col = a.isP2
          ? STAGE_AURA_COLORS[p2Hero].primary
          : STAGE_AURA_COLORS[p1Hero].primary;
        auraMotesRef.current.setColorAt(i, _stColorA.set(col));
      }
      auraMotesRef.current.instanceMatrix.needsUpdate = true;
      if (auraMotesRef.current.instanceColor) {
        auraMotesRef.current.instanceColor.needsUpdate = true;
      }
    }

    // Subtle Showcase Rooftop Drizzle Streaks
    if (rainMotesRef.current) {
      for (let i = 0; i < rainSeeds.length; i++) {
        const r = rainSeeds[i];
        const y = 14 - ((r.y + t * r.speed) % 14);
        _stDummy.position.set(r.x, y, r.z);
        _stDummy.rotation.set(0, 0, 0.08);
        _stDummy.scale.set(0.015, 0.45, 0.015);
        _stDummy.updateMatrix();
        rainMotesRef.current.setMatrixAt(i, _stDummy.matrix);
      }
      rainMotesRef.current.instanceMatrix.needsUpdate = true;
    }

    // Smoothly center P1 on left-foreground when P2 joins, or center-stage during Step 1
    if (p1GroupRef.current) {
      const targetP1X = showP2 ? -1.15 : -0.15;
      p1GroupRef.current.position.x = THREE.MathUtils.lerp(
        p1GroupRef.current.position.x,
        targetP1X,
        Math.min(1, dt * 6),
      );
    }

    // Dramatic Breathing Showcase Camera + Drag/Parallax Orbit + Lock-In 4° Dutch Tilt Punch-In!
    const aspect = size.width / Math.max(1, size.height);
    const portraitPull = aspect < 1 ? 1.38 : 1.0;
    const punchPhase = st.camPunchTimer > 0 ? Math.sin((st.camPunchTimer / 0.9) * Math.PI) : 0;
    const yaw = ctrl.orbitYaw + ctrl.parallaxX * 0.24 + Math.sin(t * 0.42) * 0.06;
    const baseDist = (showP2 ? 6.4 : 5.35) * portraitPull - punchPhase * 1.15;
    const focusX =
      ctrl.focusedSlot === 2 && showP2
        ? 0.55
        : showP2
          ? -0.25
          : -0.15;
    const camY = 1.92 + Math.sin(t * 0.7) * 0.08 - ctrl.parallaxY * 0.22 - punchPhase * 0.22;

    _stCamTarget.set(
      focusX + Math.sin(yaw) * baseDist,
      camY,
      0.1 + Math.cos(yaw) * baseDist,
    );
    _stLookTarget.set(
      focusX,
      1.32 + punchPhase * 0.14,
      showP2 ? 0.0 : 0.35,
    );

    camera.position.lerp(_stCamTarget, Math.min(1, dt * 8));
    if (camera instanceof THREE.PerspectiveCamera) {
      const targetFov = (aspect < 1 ? 52 : 44) - punchPhase * 4.5;
      if (Math.abs(camera.fov - targetFov) > 0.08) {
        camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, Math.min(1, dt * 10));
        camera.updateProjectionMatrix();
      }
    }
    camera.lookAt(_stLookTarget);

    // 4-degree Dutch tilt during Lock-In Punch!
    const targetRoll = punchPhase > 0.02 ? (ctrl.focusedSlot === 2 ? -0.07 : 0.07) * punchPhase : 0;
    st.camRoll = THREE.MathUtils.lerp(st.camRoll, targetRoll, Math.min(1, dt * 12));
    if (Math.abs(st.camRoll) > 0.0005) {
      camera.rotateZ(st.camRoll);
    }
  });

  const p1BaseX = showP2 ? -1.15 : -0.15;

  return (
    <group>
      {/* Deep Neon Night Rooftop Backdrop & Atmospheric Depth Fog */}
      <color attach="background" args={['#050918']} />
      <fogExp2 attach="fog" args={['#070d24', 0.022]} />

      {/* Balanced Studio + Neon Rooftop Lighting Rig calibrated for RoomEnvironment IBL contrast */}
      <ambientLight intensity={0.48} color="#dce8ff" />
      <hemisphereLight args={['#a5c4f5', '#182236', 0.48]} />
      <directionalLight
        position={[4.5, 11, 8.5]}
        intensity={1.45}
        color="#fff7eb"
        castShadow={!isSoftwareGl}
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-camera-left={-4.8}
        shadow-camera-right={4.8}
        shadow-camera-top={4.8}
        shadow-camera-bottom={-4.8}
        shadow-bias={-0.0005}
        shadow-normalBias={0.025}
      />

      {/* 2 Crisp Colored Rim PointLights Shifting Dynamically to Focused Hero's Signature Aura */}
      <pointLight
        ref={rimLeftRef}
        position={[-3.2, 3.0, -2.0]}
        color={STAGE_AURA_COLORS[p1Hero].primary}
        intensity={16}
        distance={12}
        decay={1.8}
      />
      <pointLight
        ref={rimRightRef}
        position={[3.4, 2.6, -1.8]}
        color={STAGE_AURA_COLORS[p1Hero].secondary}
        intensity={14}
        distance={12}
        decay={1.8}
      />

      {/* Overhead Volumetric-Style Translucent Spotlight Cone */}
      <mesh position={[showP2 ? 0.1 : -0.15, 4.9, 0.2]}>
        <coneGeometry args={[4.4, 9.6, 28, 1, true]} />
        <meshBasicMaterial
          ref={spotConeMatRef}
          color={STAGE_AURA_COLORS[p1Hero].primary}
          transparent
          opacity={0.14}
          side={THREE.DoubleSide}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>

      {/* Dark Rain-Slicked Reflective Rooftop/Plaza Stage Floor */}
      <mesh position={[0, -0.25, 0]} receiveShadow>
        <boxGeometry args={[36, 0.5, 36]} />
        <meshStandardMaterial
          map={rooftopTex.map}
          roughnessMap={rooftopTex.roughnessMap}
          roughness={0.22}
          metalness={0.62}
        />
      </mesh>

      {/* Rooftop Safety Parapet Wall Framing the Skyline Behind the Stage */}
      <mesh position={[0, 0.35, -7.2]}>
        <boxGeometry args={[28, 0.7, 0.6]} />
        <meshStandardMaterial color="#151d30" roughness={0.6} metalness={0.4} />
      </mesh>
      <mesh position={[0, 0.72, -7.2]}>
        <boxGeometry args={[28, 0.06, 0.68]} />
        <meshBasicMaterial color="#38bdf8" toneMapped={false} />
      </mesh>

      {/* P1 Left-Center Foreground Illuminated Pedestal */}
      <group position={[p1BaseX, 0.14, 0.45]}>
        <mesh receiveShadow castShadow>
          <cylinderGeometry args={[1.42, 1.68, 0.28, 28]} />
          <meshStandardMaterial color="#10182a" roughness={0.25} metalness={0.75} />
        </mesh>
        <mesh position={[0, 0.148, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[1.22, 1.38, 32]} />
          <meshBasicMaterial
            ref={p1RingMatRef}
            color={STAGE_AURA_COLORS[p1Hero].primary}
            side={THREE.DoubleSide}
            toneMapped={false}
          />
        </mesh>
      </group>

      {/* P1 Live 3D Articulated Hero Model */}
      <group
        ref={p1GroupRef}
        position={[p1BaseX, 0.28, 0.45]}
        rotation={[0, Math.PI + (showP2 ? 0.22 : 0.1), 0]}>
        <HeroAvatar key={`p1-${p1Hero}`} heroId={p1Hero} animRef={p1AnimRef} />
      </group>
      <mesh
        ref={p1SwapFlashRef}
        position={[p1BaseX, 0.42, 0.45]}
        rotation={[-Math.PI / 2, 0, 0]}
        visible={false}>
        <ringGeometry args={[0.6, 1.0, 28]} />
        <meshBasicMaterial
          color="#fbbf24"
          transparent
          opacity={0.85}
          side={THREE.DoubleSide}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>

      {/* P2 Right-Center Midground Partner Pedestal & Live 3D Hero (Visible once Step 1 locked / Step 2!) */}
      <group position={[1.55, 0.14, -0.55]} visible={showP2}>
        <mesh receiveShadow castShadow>
          <cylinderGeometry args={[1.32, 1.56, 0.28, 28]} />
          <meshStandardMaterial color="#10182a" roughness={0.28} metalness={0.75} />
        </mesh>
        <mesh position={[0, 0.148, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[1.12, 1.28, 32]} />
          <meshBasicMaterial
            ref={p2RingMatRef}
            color={STAGE_AURA_COLORS[p2Hero].primary}
            side={THREE.DoubleSide}
            toneMapped={false}
          />
        </mesh>
      </group>
      <group
        ref={p2GroupRef}
        position={[1.55, 0.28, -0.55]}
        rotation={[0, Math.PI - 0.34, 0]}
        visible={showP2}>
        {showP2 && (
          <HeroAvatar key={`p2-${p2Hero}`} heroId={p2Hero} animRef={p2AnimRef} />
        )}
      </group>
      <mesh
        ref={p2SwapFlashRef}
        position={[1.55, 0.42, -0.55]}
        rotation={[-Math.PI / 2, 0, 0]}
        visible={false}>
        <ringGeometry args={[0.6, 1.0, 28]} />
        <meshBasicMaterial
          color="#22d3ee"
          transparent
          opacity={0.85}
          side={THREE.DoubleSide}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>

      {/* Rising Aura Motes & Light Rooftop Rain Streaks */}
      <instancedMesh
        ref={auraMotesRef}
        args={[undefined, undefined, auraSeeds.length]}
        frustumCulled={false}>
        <octahedronGeometry args={[1, 0]} />
        <meshBasicMaterial
          color="#ffffff"
          transparent
          opacity={0.82}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </instancedMesh>
      <instancedMesh
        ref={rainMotesRef}
        args={[undefined, undefined, rainSeeds.length]}
        frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshBasicMaterial
          color="#bae6fd"
          transparent
          opacity={0.28}
          depthWrite={false}
        />
      </instancedMesh>

      {/* Instanced Distant Glowing Neon City Skyline Silhouettes (3 draw calls total) */}
      <instancedMesh
        ref={skylineBodyRef}
        args={[undefined, undefined, skylineBuildings.length]}
        frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#0b1124" roughness={0.85} metalness={0.35} />
      </instancedMesh>
      <instancedMesh
        ref={skylineNeonRef}
        args={[undefined, undefined, skylineBuildings.length]}
        frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshBasicMaterial color="#ffffff" toneMapped={false} />
      </instancedMesh>
      <instancedMesh
        ref={skylineBeaconRef}
        args={[undefined, undefined, Math.max(1, beaconIndices.length)]}
        frustumCulled={false}>
        <sphereGeometry args={[0.28, 6, 6]} />
        <meshBasicMaterial color="#ff2e4c" toneMapped={false} />
      </instancedMesh>
    </group>
  );
});
