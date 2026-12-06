import {createPortal, useFrame} from '@react-three/fiber';
import React, {useEffect, useMemo, useRef} from 'react';
import * as THREE from 'three';
import type {HeroId} from '../types';
import {createAnimeAuraShaderMaterial, HERO_EPIC_PROFILES} from '../utils/epicVfx';
import {buildHeroRig} from './HeroRigBuilders';

export type AttackAnimId =
  | 'none'
  | 'titan_lmb'
  | 'titan_e'
  | 'titan_g'
  | 'titan_q'
  | 'solaris_lmb'
  | 'solaris_e'
  | 'solaris_g'
  | 'solaris_q'
  | 'kaze_lmb'
  | 'kaze_e'
  | 'kaze_g'
  | 'kaze_q'
  | 'vector_lmb'
  | 'vector_e'
  | 'vector_g'
  | 'vector_q'
  | 'aether_lmb'
  | 'aether_e'
  | 'aether_rmb'
  | 'aether_g'
  | 'aether_q'
  | 'kensai_lmb'
  | 'kensai_e'
  | 'kensai_rmb'
  | 'kensai_g'
  | 'kensai_q'
  | 'uppercut'
  | 'airSlam'
  | 'dropkick';

export type AttackPhase = 'none' | 'windup' | 'active' | 'recovery';

export interface HeroAnimState {
  speed: number;
  grounded: boolean;
  flying: boolean;
  isBlocking: boolean;
  awakening: boolean;
  isPowerCharging: boolean;
  dashing: boolean;
  hurtTimer: number;
  whiteFlashTimer: number;
  volleySpread: number;
  attackAnimId: AttackAnimId;
  attackPhase: AttackPhase;
  attackProgress: number;
  attackWindupFrac: number;
  comboStep: number;
  shotHand: number;
  colossusStage: number;
  landingTimer: number;
  ultimateGlow: number;
  leapCharge: number;
  cometActive: boolean;
  stasisDomeTimer: number;
  eyeGlintTimer: number;
  downed?: boolean;
  introShot?: 0 | 1 | 2 | 3;
  introProgress?: number;
  introTime?: number;
  dramaticBeat: 0 | 1 | 2 | 3;
  dramaticProgress: number;
  dramaticVariant?: 1 | 2 | 3;
  velY?: number;
  titanShadowForce?: boolean;
  solarisGoldForce?: boolean;
  kazeTailsForce?: boolean;
  kazeDoubleJumpFlip?: number;
  vectorFlexForce?: boolean;
  vectorGrappling?: boolean;
  aetherFlexForce?: boolean;
  kensaiFlexForce?: boolean;
  kensaiDoubleJumpSpin?: number;
  kensaiBackTurned?: boolean;
  victoryPoseActive?: boolean;
  victoryPoseElapsed?: number;
}

interface HeroAvatarProps {
  heroId: HeroId;
  animRef: React.MutableRefObject<HeroAnimState>;
}

const TITAN_FLURRY_OFFSETS: readonly [number, number, number][] = [
  [-0.55, 0.38, -0.95],
  [0.55, 0.38, -1.05],
  [-0.36, 0.14, -1.38],
  [0.36, 0.14, -1.28],
  [-0.64, 0.58, -1.18],
  [0.64, 0.58, -1.12],
  [-0.18, 0.46, -1.52],
  [0.18, 0.46, -1.48],
  [-0.82, 0.28, -1.26],
  [0.82, 0.28, -1.22],
  [-0.44, 0.68, -1.34],
  [0.44, 0.68, -1.3],
  [0.0, 0.22, -1.62],
  [0.0, 0.6, -1.56],
];

const VECTOR_VOLLEY_CONES: readonly [number, number, number, number][] = [
  [-0.64, 0.54, -0.2, 0.15],
  [0.64, 0.54, 0.2, 0.15],
  [-0.32, 0.36, -0.09, 0.08],
  [0.32, 0.36, 0.09, 0.08],
  [0.0, 0.62, 0.0, 0.2],
  [-0.74, 0.16, -0.24, -0.05],
  [0.74, 0.16, 0.24, -0.05],
  [-0.22, 0.08, -0.07, -0.1],
  [0.22, 0.08, 0.07, -0.1],
  [0.0, 0.26, 0.0, 0.0],
  [-0.48, 0.68, -0.15, 0.22],
  [0.48, 0.68, 0.15, 0.22],
  [-0.86, 0.42, -0.28, 0.08],
  [0.86, 0.42, 0.28, 0.08],
];

export {
  buildTitanZeroRig,
  buildSolarisRig,
  buildKazeRig,
  buildVectorRig,
  buildAetherSixRig,
  buildKensaiRig,
  buildHeroRig,
} from './HeroRigBuilders';

/**
 * Articulated Chunky Block-Rig Hero Avatar:
 * Delegates 3D mesh, sculpted hair, accessories, and 512x512 forward-facing CanvasTextures
 * to 6 separate dedicated builder functions (buildTitanZeroRig..buildKensaiRig), while
 * driving the full top-joint skeletal animation state machine and combat VFX seamlessly
 * on both the 3D Character Select stage and in gameplay.
 */
export const HeroAvatar = React.memo(function HeroAvatar({
  heroId,
  animRef,
}: HeroAvatarProps) {
  const rig = useMemo(() => buildHeroRig(heroId), [heroId]);
  const epicProfile = HERO_EPIC_PROFILES[heroId];
  const auraShaderMat = useMemo(
    () => createAnimeAuraShaderMaterial(epicProfile.auraCore, epicProfile.auraEdge, 0.55),
    [epicProfile.auraCore, epicProfile.auraEdge],
  );
  const lastExprRef = useRef<'normal' | 'attack' | 'hurt' | 'awakened'>('normal');

  useEffect(() => {
    lastExprRef.current = 'normal';
    return () => {
      rig.dispose();
    };
  }, [rig]);

  useEffect(() => {
    return () => {
      auraShaderMat.dispose();
    };
  }, [auraShaderMat]);

  // Attack-Attached VFX Refs
  const titanFlurryFistsRef = useRef<Array<THREE.Mesh | null>>([]);
  const vectorVolleyArmsRef = useRef<Array<THREE.Group | null>>([]);
  const hipOrbRef = useRef<THREE.Mesh>(null);
  const overheadVortexRef = useRef<THREE.Group>(null);
  const leftHandVortexRef = useRef<THREE.Group>(null);
  const vectorFlameFistRef = useRef<THREE.Mesh>(null);
  const vectorCrimsonFistRef = useRef<THREE.Group>(null);
  const auraGroupRef = useRef<THREE.Group>(null);
  const auraInnerRef = useRef<THREE.Mesh>(null);
  const auraRingRef = useRef<THREE.Group>(null);
  const chargeDustRef = useRef<THREE.Mesh>(null);
  const cometConeRef = useRef<THREE.Group>(null);
  const blockBarrierRef = useRef<THREE.Group>(null);
  const solarisArcsRef = useRef<THREE.Group>(null);
  const kazeCloakGroupRef = useRef<THREE.Group>(null);
  const kazeTailRefs = useRef<Array<THREE.Mesh | null>>([]);
  const vectorCloudRingRef = useRef<THREE.Group>(null);
  const solarisWispsRef = useRef<THREE.Group>(null);
  const solarisFlightRibbonRef = useRef<THREE.Group>(null);
  const powerChargeCylRef = useRef<THREE.Group>(null);
  const lHandTrailRef = useRef<THREE.Mesh>(null);
  const rHandTrailRef = useRef<THREE.Mesh>(null);
  const rFootTrailRef = useRef<THREE.Mesh>(null);

  // Aether-Six VFX Refs
  const aetherStasisDomeRef = useRef<THREE.Group>(null);
  const aetherShoeRingRef = useRef<THREE.Mesh>(null);
  const aetherRedOrbRef = useRef<THREE.Mesh>(null);
  const aetherRightRedBeadRef = useRef<THREE.Mesh>(null);
  const aetherBlueOrbRef = useRef<THREE.Mesh>(null);
  const aetherVioletCoreRef = useRef<THREE.Group>(null);
  const aetherCrossedFingersRef = useRef<THREE.Group>(null);
  const aetherEyeFlareRef = useRef<THREE.Group>(null);
  const aetherAwakeOrbitRef = useRef<THREE.Group>(null);
  const vectorFistArcsRef = useRef<THREE.Group>(null);

  // Kensai VFX Refs
  const kensaiEyeGlintRef = useRef<THREE.Group>(null);
  const kensaiBladeFlameLRef = useRef<THREE.Mesh>(null);
  const kensaiBladeFlameRRef = useRef<THREE.Mesh>(null);
  const kensaiBladeFlameMRef = useRef<THREE.Mesh>(null);
  const kensaiPhantomArmsRef = useRef<THREE.Group>(null);

  useFrame(({clock}) => {
    const t = clock.getElapsedTime();
    const anim = animRef.current;

    const hips = rig.hips;
    const torso = rig.torso;
    const head = rig.head;
    const lUA = rig.lShoulder;
    const lLA = rig.lElbow;
    const rUA = rig.rShoulder;
    const rLA = rig.rElbow;
    const lUL = rig.lHip;
    const lLL = rig.lKnee;
    const rUL = rig.rHip;
    const rLL = rig.rKnee;

    const isLanding = anim.landingTimer > 0 && anim.grounded;
    const isCharging =
      anim.leapCharge > 0.05 ||
      (anim.attackPhase === 'windup' &&
        (anim.attackAnimId === 'titan_q' ||
          anim.attackAnimId === 'solaris_q' ||
          anim.attackAnimId === 'kaze_q'));
    const moving = anim.speed > 1.2 && anim.grounded;
    const freq = anim.speed > 14 ? 16 : 10.5;
    const amp = moving ? Math.min(1.02, anim.speed * 0.052) : 0;

    // Natural Grounded Locomotion Joint Targets (+ Extreme Squash-Stretch, Roll & Limb Smear!)
    let hipY = 0.92;
    let hipZ = 0;
    let hipRotX = 0;
    let hipRotY = 0;
    let hipRotZ = 0;
    let squashX = 1;
    let squashY = 1;
    let squashZ = 1;
    let torsoRotX = 0;
    let torsoRotY = 0;
    let torsoRotZ = 0;
    let headRotX = 0;
    let headRotY = 0;

    let lUAX = -0.18;
    let lUAY = 0;
    let lUAZ = 0.14;
    let lLAX = -0.62;
    let lLAY = 0;
    let lLAScaleY = 1;

    let rUAX = -0.12;
    let rUAY = 0;
    let rUAZ = -0.14;
    let rLAX = -0.58;
    let rLAY = 0;
    let rLAScaleY = 1;

    let lULX = -0.06;
    let lULZ = 0;
    let lLLX = 0.12;
    let lLLScaleY = 1;
    let rULX = 0.06;
    let rULZ = 0;
    let rLLX = 0.12;
    let rLLScaleY = 1;
    let directSpin = false;
    let directFlip = false;

    let capeBoost = 0;
    let blendRate = 0.24;

    if (isLanding) {
      hipY = 0.5;
      hipRotX = -0.56;
      squashX = 1.24;
      squashY = 0.74;
      squashZ = 1.24;
      lULX = -1.32;
      lLLX = 1.75;
      rULX = 0.72;
      rLLX = 1.48;
      rUAX = -1.48;
      rLAX = -0.2;
      lUAX = 1.12;
      lUAZ = -0.45;
      capeBoost = 1.35;
      blendRate = 0.42;
    } else if (anim.leapCharge > 0.05) {
      // Deep crouched spring stance (hipY drops sharply as white pressure rings pulse beneath boots!)
      const c = anim.leapCharge;
      const vib = Math.sin(t * 74) * 0.045 * c;
      hipY = 0.92 - c * 0.56;
      hipRotX = -0.44 * c;
      squashX = 1 + c * 0.26;
      squashY = 1 - c * 0.28;
      squashZ = 1 + c * 0.26;
      torsoRotX = -0.26 * c + vib;
      lULX = -1.24 * c;
      lLLX = 1.82 * c;
      rULX = -1.16 * c;
      rLLX = 1.78 * c;
      lUAX = 0.92 * c;
      rUAX = 0.92 * c;
      lLAX = -0.55 * c;
      rLAX = -0.55 * c;
      capeBoost = 0.5 + c * 0.9;
    } else if (anim.flying || anim.cometActive) {
      const fastFly = anim.speed > 4 || anim.cometActive;
      if (heroId === 'solaris') {
        if (fastFly) {
          // Supersonic aerodynamic horizontal flight pose: right fist spearheading forward, left arm swept back, legs trailing!
          hipRotX = -1.24;
          squashY = 1.12;
          headRotX = 0.92;
          lULX = -0.22 + Math.sin(t * 7) * 0.06;
          lLLX = -0.25;
          rULX = -0.08 + Math.cos(t * 7) * 0.06;
          rLLX = -0.45;
          rUAX = 2.68;
          rUAZ = -0.12;
          rLAX = 0.08;
          lUAX = -0.68;
          lUAZ = 0.28;
          lLAX = 0.22;
          blendRate = 0.28;
        } else {
          // Instant crisp braking back into upright mid-air hover with arms confidently crossed!
          hipY = 0.96 + Math.sin(t * 3.8) * 0.08;
          hipRotX = -0.05;
          headRotX = 0;
          lULX = 0.22;
          lLLX = -0.58;
          rULX = -0.14;
          rLLX = -0.22;
          lUAX = 1.02;
          lUAZ = 0.48;
          lLAX = 1.44;
          lLAY = -0.72;
          rUAX = 1.02;
          rUAZ = -0.48;
          rLAX = 1.44;
          rLAY = 0.72;
          blendRate = 0.34;
        }
      } else {
        hipRotX = fastFly ? -1.18 : -0.22;
        squashY = fastFly ? 1.12 : 1.0;
        lULX = 0.32 + Math.sin(t * 6) * 0.1;
        lLLX = 0.42;
        rULX = -0.38 + Math.cos(t * 6) * 0.1;
        rLLX = 0.95;
        lUAX = fastFly ? 0.92 : 0.65;
        lUAZ = -0.24;
        rUAX = fastFly ? 0.92 : 0.65;
        rUAZ = 0.24;
        lLAX = -0.18;
        rLAX = -0.18;
      }
    } else if (!anim.grounded) {
      if (heroId === 'kaze' && (anim.kazeDoubleJumpFlip ?? 0) > 0) {
        // High Double-Jump: Crisp 360-degree tucked forward somersault!
        const flipProg = 1 - Math.min(1, (anim.kazeDoubleJumpFlip ?? 0) / 0.42);
        directFlip = true;
        hipRotX = -flipProg * Math.PI * 2;
        lULX = 1.15;
        lLLX = -1.75;
        rULX = 1.05;
        rLLX = -1.7;
        lUAX = 0.85;
        rUAX = 0.85;
        lLAX = 1.15;
        rLAX = 1.15;
        capeBoost = 1.6;
      } else if (heroId === 'kaze') {
        hipRotX = -0.2;
        lULX = 0.58;
        lLLX = -0.98;
        rULX = -0.34;
        rLLX = -0.48;
        lUAX = -0.58;
        rUAX = -0.48;
        lLAX = 0.25;
        rLAX = 0.25;
      } else if (heroId === 'vector') {
        if (anim.vectorGrappling) {
          // Coil Grapple Zip: Both elastic arms stretched cleanly forward toward skyscraper/rooftop!
          hipRotX = -0.52;
          lUAX = 2.45;
          rUAX = 2.45;
          lLAX = 0.04;
          rLAX = 0.04;
          lLAScaleY = 2.6;
          rLAScaleY = 2.6;
          lULX = -0.35;
          rULX = 0.28;
          lLLX = -0.68;
          rLLX = -0.92;
        } else {
          // Lively elastic squash-and-stretch airborne bounce pose!
          const rising = (anim.velY ?? 0) > 2;
          hipRotX = rising ? -0.12 : -0.24;
          squashX = rising ? 0.88 : 1.04;
          squashY = rising ? 1.18 : 0.96;
          lULX = 0.68;
          lLLX = -1.18;
          rULX = -0.34;
          rLLX = -0.58;
          lUAX = rising ? 1.45 : -0.45;
          rUAX = rising ? 1.45 : -0.45;
          lLAX = 0.45;
          rLAX = 0.45;
        }
      } else if (heroId === 'aether') {
        // Smooth unbothered spatial air-hop: left hand calmly tucked at hip!
        hipRotX = -0.12;
        lULX = 0.28;
        lLLX = -0.62;
        rULX = -0.14;
        rLLX = -0.22;
        lUAX = -0.14;
        lUAZ = 0.24;
        lLAX = 0.78;
        rUAX = -0.18;
        rUAZ = -0.16;
        rLAX = 0.32;
      } else if (heroId === 'kensai') {
        if ((anim.kensaiDoubleJumpSpin ?? 0) > 0) {
          // Double-Jump: Tight mid-air spinning twist with blades drawn cleanly!
          const spProg = 1 - Math.min(1, (anim.kensaiDoubleJumpSpin ?? 0) / 0.42);
          directSpin = true;
          hipRotY = spProg * Math.PI * 2;
          hipRotX = -0.16;
          lULX = 0.65;
          lLLX = -1.25;
          rULX = -0.25;
          rLLX = -0.78;
          lUAX = 0.92;
          lUAZ = 0.85;
          rUAX = 0.92;
          rUAZ = -0.85;
          lLAX = 0.24;
          rLAX = 0.24;
        } else {
          hipRotX = -0.16;
          lULX = 0.52;
          lLLX = -0.92;
          rULX = -0.28;
          rLLX = -0.45;
          lUAX = -0.52;
          lUAZ = 0.36;
          rUAX = -0.52;
          rUAZ = -0.36;
          lLAX = 0.28;
          rLAX = 0.28;
        }
      } else {
        hipRotX = -0.18;
        lULX = -0.62;
        lLLX = 1.05;
        rULX = 0.38;
        rLLX = 0.52;
        lUAX = -0.55;
        rUAX = 0.45;
      }
    } else if (moving) {
      const sprinting = anim.speed > 14;
      hipY = 0.92 + Math.abs(Math.sin(t * freq)) * (sprinting ? 0.13 : 0.08);
      // TITAN-ZERO Fast Sprint: 22° (-0.384 rad) | KAZE: 32° (-0.558 rad) | KENSAI: 24° (-0.419 rad) lean!
      hipRotX =
        heroId === 'kaze' && sprinting
          ? -0.558
          : heroId === 'kensai' && sprinting
            ? -0.419
            : heroId === 'titan' && sprinting
              ? -0.384
              : -Math.min(0.48, anim.speed * 0.02);
      if ((heroId === 'titan' || heroId === 'kaze') && sprinting) capeBoost = 1.55;
      torsoRotY = Math.sin(t * freq) * (sprinting ? 0.24 : 0.16);
      hipRotZ = Math.sin(t * freq) * (sprinting ? 0.09 : 0.04);
      const phL = Math.sin(t * freq);
      const phR = -phL;
      if (heroId === 'aether') {
        // CALM "UNBOTHERED" WALK & HOVERING SPATIAL GLIDE (0.45u off wet asphalt when sprinting!)
        if (sprinting) {
          hipY = 1.37 + Math.sin(t * 4.5) * 0.05;
          hipRotX = -0.22;
          torsoRotY = 0.14;
          headRotY = -0.12;
          headRotX = 0.08;
          lULX = 0.18;
          lLLX = -0.42;
          rULX = -0.12;
          rLLX = -0.22;
          lUAX = -0.14;
          lUAZ = 0.24;
          lLAX = 0.78;
          rUAX = -0.22;
          rUAZ = -0.18;
          rLAX = 0.26;
        } else {
          hipY = 0.93 + Math.abs(phL) * 0.04;
          hipRotX = -0.06;
          torsoRotY = phL * 0.08;
          headRotX = 0;
          lULX = phL * amp * 0.58;
          lLLX = -Math.max(0.06, phL * amp * 0.62 + 0.16);
          rULX = phR * amp * 0.58;
          rLLX = -Math.max(0.06, phR * amp * 0.62 + 0.16);
          lUAX = -0.14;
          lUAZ = 0.24;
          lLAX = 0.78;
          rUAX = -phL * amp * 0.35;
          rUAZ = -0.14;
          rLAX = 0.32;
        }
      } else if (heroId === 'kaze') {
        lULX = phL * amp * 1.12;
        lLLX = -Math.max(0.08, phL * amp * 1.25 + 0.34);
        rULX = phR * amp * 1.12;
        rLLX = -Math.max(0.08, phR * amp * 1.25 + 0.34);
        headRotX = sprinting ? 0.34 : 0.12;
        if (sprinting) {
          // Iconic Shinobi Sprint: BOTH arms swept cleanly straight back behind hips (-X = +Z back!)
          lUAX = -1.24;
          rUAX = -1.24;
          lUAZ = 0.26;
          rUAZ = -0.26;
          lLAX = 0.14;
          rLAX = 0.14;
        } else {
          const swing = phL * amp * 1.05;
          lUAX = -swing;
          lUAZ = 0.12;
          rUAX = swing;
          rUAZ = -0.12;
          lLAX = 0.96;
          rLAX = 0.96;
        }
      } else {
        lULX = phL * amp * 1.12;
        lLLX = Math.max(0.08, -phL * amp * 1.28 + 0.34);
        rULX = phR * amp * 1.12;
        rLLX = Math.max(0.08, -phR * amp * 1.28 + 0.34);
        const swing = phL * amp * 1.1;
        if (heroId === 'kensai') {
          // KENSAI Sprint & Run (strictly +X forward, -X arms swept cleanly backward behind hips!)
          lULX = phL * amp * 1.1;
          lLLX = -Math.max(0.08, phL * amp * 1.2 + 0.32);
          rULX = phR * amp * 1.1;
          rLLX = -Math.max(0.08, phR * amp * 1.2 + 0.32);
          headRotX = sprinting ? 0.24 : 0.06;
          if (sprinting) {
            lUAX = -1.16;
            rUAX = -1.16;
            lUAZ = 0.32;
            rUAZ = -0.32;
            lLAX = 0.16;
            rLAX = 0.16;
          } else {
            lUAX = -0.42 - swing * 0.45;
            lUAZ = 0.36;
            rUAX = -0.42 + swing * 0.45;
            rUAZ = -0.36;
            lLAX = 0.42;
            rLAX = 0.42;
          }
        } else {
          lUAX = -swing;
          lUAZ = 0.1;
          rUAX = swing;
          rUAZ = -0.1;
          lLAX = -1.08;
          rLAX = -1.08;
        }
      }
      blendRate = 0.44;
    } else {
      // DISTINCT HERO IDLE PERSONALITIES!
      if (heroId === 'titan') {
        const breath = Math.sin(t * 2.1) * 0.025;
        hipY = 0.92 + breath * 0.25;
        lUAX = 0.04 + breath;
        rUAX = 0.04 - breath;
        lUAZ = 0.1;
        rUAZ = -0.1;
        lLAX = -0.18;
        rLAX = -0.18;
        capeBoost = 0.14 + Math.sin(t * 2.6) * 0.08;
      } else if (heroId === 'solaris') {
        // Balanced martial-arts poise hovering subtly ~0.4u off wet puddles with faint golden-white static sparks!
        // Left arm extended forward (+X), right fist chambered near ribs!
        const bob = Math.sin(t * 3.6);
        hipY = 1.28 + bob * 0.065;
        torsoRotY = 0.3;
        headRotY = -0.26;
        headRotX = 0;
        lULX = 0.28;
        lLLX = -0.52;
        rULX = -0.18;
        rLLX = -0.38;
        lUAX = 1.18 + bob * 0.06;
        lLAX = 0.42;
        lUAZ = 0.16;
        rUAX = 0.46 - bob * 0.05;
        rLAX = 1.38;
        rUAZ = -0.2;
      } else if (heroId === 'kaze') {
        // Low, springy shinobi ready stance with subtle knees-bent bounce & upright head!
        const pulse = Math.sin(t * 4.4) * 0.04;
        hipY = 0.81 + pulse;
        hipRotX = -0.16;
        torsoRotY = -0.24;
        headRotY = 0.22;
        headRotX = 0;
        lULX = 0.42;
        lLLX = -0.74;
        rULX = -0.24;
        rLLX = -0.48;
        lUAX = 0.88 + pulse * 0.8;
        lUAZ = 0.18;
        lLAX = 0.96;
        rUAX = -0.32 - pulse * 0.6;
        rUAZ = -0.22;
        rLAX = 0.92;
      } else if (heroId === 'aether') {
        // CALM UNBOTHERED IDLE: Effortless upright posture, left hand tucked casually at hip/pocket, right arm relaxed!
        const sway = Math.sin(t * 2.2) * 0.025;
        hipY = 0.93 + Math.sin(t * 2.0) * 0.02;
        torsoRotY = -0.14 + sway;
        headRotY = 0.12;
        headRotX = 0;
        lULX = 0.06;
        rULX = -0.06;
        lLLX = -0.1;
        rLLX = -0.1;
        lUAX = -0.14;
        lUAZ = 0.24;
        lLAX = 0.78;
        rUAX = -0.08 + sway;
        rUAZ = -0.14;
        rLAX = 0.24;
      } else if (heroId === 'kensai') {
        // KENSAI IDLE: Calm grounded sideways-angled ronin poise with both arm blades held low & angled back!
        const breath = Math.sin(t * 2.5) * 0.028;
        hipY = 0.87 + breath * 0.3;
        torsoRotY = -0.26;
        headRotY = 0.24;
        headRotX = 0;
        lULX = 0.24;
        lLLX = -0.4;
        rULX = -0.18;
        rLLX = -0.32;
        lUAX = -0.34 + breath;
        lUAZ = 0.42;
        lLAX = 0.38;
        rUAX = -0.32 - breath;
        rUAZ = -0.42;
        rLAX = 0.38;
      } else {
        // VECTOR IDLE: Energetic wide-legged brawler stance with springy bounce & periodic quick cap-brim touch!
        const shift = Math.sin(t * 4.6);
        const brimWave = Math.max(0, (Math.sin(t * 1.05) - 0.76) / 0.24);
        hipY = 0.86 + Math.abs(shift) * 0.055;
        torsoRotY = shift * 0.12;
        headRotY = -brimWave * 0.14;
        headRotX = 0;
        lULX = 0.22 + shift * 0.12;
        lULZ = 0.22;
        lLLX = -0.38 - Math.max(0, shift) * 0.18;
        rULX = 0.22 - shift * 0.12;
        rULZ = -0.22;
        rLLX = -0.38 - Math.max(0, -shift) * 0.18;
        lUAX = THREE.MathUtils.lerp(0.28, 2.15, brimWave);
        lUAZ = THREE.MathUtils.lerp(0.22, 0.34, brimWave);
        lLAX = THREE.MathUtils.lerp(0.62, 1.46, brimWave);
        rUAX = 0.28 - shift * 0.14;
        rUAZ = -0.22;
        rLAX = 0.68;
      }
    }

    // HOLD V — MANUAL POWER CHARGE STANCE
    if (anim.isPowerCharging && anim.grounded) {
      const vib = Math.sin(t * 62) * 0.045;
      hipY = 0.72 + vib * 0.3;
      hipRotX = -0.15;
      torsoRotX = -0.18 + vib;
      headRotX = -0.18;
      lULX = -0.58;
      lULZ = 0.32;
      lLLX = 1.05;
      rULX = -0.58;
      rULZ = -0.32;
      rLLX = 1.05;
      lUAX = -0.75 + vib * 2;
      lUAZ = 0.42;
      lLAX = -1.45;
      rUAX = -0.75 - vib * 2;
      rUAZ = -0.42;
      rLAX = -1.45;
      capeBoost = 1.15;
      blendRate = 0.52;
    }

    // DOWNED / KNEELING STUNNED POSE
    if (anim.downed) {
      const pant = Math.sin(t * 5.2) * 0.04;
      hipY = 0.46 + pant * 0.4;
      hipRotX = -0.32;
      torsoRotX = -0.34 + pant;
      headRotX = 0.46;
      lULX = -1.22;
      lLLX = 1.62;
      rULX = 0.56;
      rLLX = 1.52;
      lUAX = -0.92;
      lLAX = -0.38;
      rUAX = -0.82;
      rLAX = -0.42;
      blendRate = 0.34;
    }

    // HIT RECOIL TORSO TILT BACKWARD ON DAMAGE!
    if (anim.hurtTimer > 0.12 && !anim.downed) {
      torsoRotX = 0.42;
      headRotX = -0.25;
      blendRate = 0.55;
    }

    // BLOCK & PERFECT PARRY GUARD POSE
    if (anim.isBlocking) {
      hipY = 0.84;
      torsoRotX = -0.12;
      lUAX = -1.35;
      lUAZ = -0.35;
      lLAX = -1.42;
      lLAY = 0.35;
      rUAX = -1.35;
      rUAZ = 0.35;
      rLAX = -1.42;
      rLAY = -0.35;
      blendRate = 0.55;
    }

    // 3-PHASE PROCEDURAL ATTACK ANIMATION STATE MACHINE
    const aid = anim.attackAnimId;
    const phase = anim.attackPhase;
    const prog = anim.attackProgress;
    const wf = Math.max(0.08, Math.min(0.6, anim.attackWindupFrac || 0.25));
    const phaseT =
      phase === 'windup'
        ? THREE.MathUtils.clamp(prog / wf, 0, 1)
        : phase === 'active'
          ? THREE.MathUtils.clamp((prog - wf) / Math.max(0.05, 0.7 - wf), 0, 1)
          : phase === 'recovery'
            ? THREE.MathUtils.clamp((prog - 0.7) / 0.3, 0, 1)
            : 0;

    let showTitanFlurry = false;
    let showVectorVolley = false;
    let showHipOrb = false;
    let hipOrbScale = 0.5;
    let showOverheadVortex = false;
    let overheadVortexScale = 0.5;
    let showLeftHandVortex = false;
    let leftHandVortexScale = 0.5;
    let showVectorFlame = false;
    let showVectorCrimsonFist = false;
    let fistScaleOverride = 1;
    let showAetherRed = false;
    let showAetherRightRedBead = false;
    let showAetherBlue = false;
    let showAetherViolet = false;
    let aetherOrbScale = 0.5;
    let showAetherCrossedFingers = false;
    let showAetherEyeFlare = false;
    let tiltAetherVisor = false;
    let showVectorFistArcs = false;
    let showIntroSolarisArcs = false;
    let showIntroKazeTails = false;
    let showIntroTitanShadow = false;
    let showIntroKensaiBand = false;
    let showKensaiFlames = false;
    let showKensaiPhantoms = false;

    if (aid !== 'none' && phase !== 'none') {
      const recWeight = phase === 'recovery' ? 1 - phaseT : 1;
      const mix = (b: number, a: number) => THREE.MathUtils.lerp(b, a, recWeight);
      const snapBurst = phase === 'active' ? Math.sin(Math.min(1, phaseT * 1.6) * Math.PI) : 0;
      blendRate = phase === 'active' ? 0.76 : phase === 'windup' ? 0.56 : 0.28;

      if (aid === 'uppercut') {
        if (phase === 'windup') {
          hipY = 0.44;
          hipRotX = -0.32;
          torsoRotY = -1.28;
          headRotY = 1.1;
          squashX = 1.28;
          squashY = 0.68;
          squashZ = 1.28;
          lULX = -1.15;
          lLLX = 1.7;
          rULX = 0.65;
          rLLX = 1.45;
          rUAX = 1.25;
          rLAX = -1.55;
        } else {
          directSpin = phase === 'active';
          hipY = mix(hipY, 1.56);
          hipZ = mix(0, -0.58);
          hipRotY = phase === 'active' ? phaseT * Math.PI * 2 : 0;
          hipRotX = mix(hipRotX, 0.24);
          torsoRotY = mix(torsoRotY, 1.18);
          torsoRotX = mix(torsoRotX, 0.36);
          headRotY = mix(0, -0.85);
          squashX = mix(1, 0.8);
          squashY = mix(1, 1.32);
          squashZ = mix(1, 0.84);
          rUAX = mix(rUAX, -3.05);
          rLAX = mix(rLAX, -0.02);
          rLAScaleY = 1 + snapBurst * 1.15;
          lUAX = mix(lUAX, 1.32);
          lULX = mix(lULX, -1.22);
          lLLX = mix(lLLX, 1.68);
          rULX = mix(rULX, 0.65);
          capeBoost = 2.2;
        }
      } else if (aid === 'airSlam') {
        if (phase === 'windup') {
          hipY = 1.35;
          hipRotX = 0.72;
          squashY = 1.22;
          lUAX = -3.0;
          rUAX = -3.0;
          lULX = -1.1;
          rULX = -1.1;
          lLLX = 1.75;
          rLLX = 1.75;
        } else {
          directFlip = phase === 'active';
          hipRotX = phase === 'active' ? -phaseT * Math.PI * 2 - 0.85 : mix(hipRotX, -0.92);
          hipY = mix(hipY, 0.56);
          hipZ = mix(0, -0.68);
          squashX = mix(1, 1.26);
          squashY = mix(1, 0.72);
          squashZ = mix(1, 1.26);
          lUAX = mix(lUAX, -1.15);
          rUAX = mix(rUAX, -1.15);
          lLAX = mix(lLAX, -0.04);
          rLAX = mix(rLAX, -0.04);
          lLAScaleY = 1 + snapBurst * 0.85;
          rLAScaleY = 1 + snapBurst * 0.85;
          capeBoost = 2.4;
        }
      } else if (aid === 'dropkick') {
        // High-speed feet-first flying double dropkick (+X legs forward toward -Z target!)
        hipY = mix(hipY, 1.18);
        hipZ = mix(0, -0.82);
        hipRotX = mix(hipRotX, 1.18);
        squashX = mix(1, 0.84);
        squashY = mix(1, 1.24);
        lULX = mix(lULX, 1.62);
        rULX = mix(rULX, 1.62);
        lLLX = mix(lLLX, -0.02);
        rLLX = mix(rLLX, -0.02);
        lLLScaleY = 1 + snapBurst * 1.45;
        rLLScaleY = 1 + snapBurst * 1.45;
        lUAX = mix(lUAX, 1.85);
        rUAX = mix(rUAX, 1.85);
        lUAZ = mix(lUAZ, 0.32);
        rUAZ = mix(rUAZ, -0.32);
      } else if (aid === 'titan_lmb') {
        // TITAN-ZERO 4-Hit Shockwave Combo (strictly +X arm rotation = forward -Z punch, -X = windup back +Z!):
        // Hit 1: Casual straight LEFT jab (right arm stays relaxed at his side!)
        // Hit 2: Quick twisting RIGHT cross
        // Hit 3: Stepping forward strike shoving villain back across wet asphalt
        // Hit 4: Heavy horizontal right straight with full shoulder torque & backward cape snap!
        capeBoost = phase === 'active' ? 2.5 : 1.0 * recWeight;
        if (anim.comboStep === 1) {
          if (phase === 'windup') {
            hipY = 0.88;
            torsoRotY = 0.48;
            headRotY = -0.42;
            lUAX = -0.58;
            lLAX = 1.28;
            // Right arm stays relaxed at his side!
            rUAX = -0.04;
            rUAZ = -0.1;
            rLAX = 0.16;
          } else {
            hipY = mix(hipY, 0.88);
            hipZ = mix(0, -0.44);
            torsoRotY = mix(torsoRotY, -0.82);
            headRotY = mix(0, 0.72);
            lUAX = mix(lUAX, 1.64);
            lLAX = mix(lLAX, 0.04);
            lLAScaleY = 1 + snapBurst * 0.82;
            // Right arm stays effortlessly relaxed!
            rUAX = -0.04;
            rUAZ = -0.12;
            rLAX = 0.18;
          }
        } else if (anim.comboStep === 2) {
          if (phase === 'windup') {
            hipY = 0.76;
            hipZ = 0.2;
            torsoRotY = -1.16;
            headRotY = 0.98;
            rUAX = -0.92;
            rLAX = 1.48;
            lUAX = 0.82;
            lLAX = 0.65;
          } else {
            hipY = mix(hipY, 0.8);
            hipZ = mix(0, -0.58);
            hipRotX = mix(hipRotX, -0.32);
            hipRotZ = mix(0, 0.22);
            torsoRotY = mix(torsoRotY, 1.24);
            headRotY = mix(0, -1.04);
            rUAX = mix(rUAX, 1.68);
            rLAX = mix(rLAX, 0.04);
            rLAScaleY = 1 + snapBurst * 0.95;
            lUAX = mix(lUAX, -0.82);
          }
        } else if (anim.comboStep === 3) {
          if (phase === 'windup') {
            hipY = 0.68;
            hipZ = 0.34;
            torsoRotY = 0.88;
            headRotY = -0.78;
            squashX = 1.18;
            squashY = 0.82;
            lUAX = -0.95;
            lLAX = 1.45;
            rUAX = -0.42;
          } else {
            hipY = mix(hipY, 0.74);
            hipZ = mix(0, -0.84);
            hipRotX = mix(hipRotX, -0.44);
            torsoRotY = mix(torsoRotY, -0.94);
            headRotY = mix(0, 0.82);
            lULX = mix(lULX, 0.92);
            rULX = mix(rULX, -0.85);
            lLLX = mix(lLLX, -0.55);
            rLLX = mix(rLLX, -0.45);
            lUAX = mix(lUAX, 1.68);
            lLAX = mix(lLAX, 0.04);
            lLAScaleY = 1 + snapBurst * 1.15;
            rUAX = mix(rUAX, -0.85);
          }
        } else {
          // Hit 4 (Grounded): Heavy horizontal right straight with full shoulder torque!
          if (phase === 'windup') {
            hipY = 0.58;
            hipZ = 0.34;
            torsoRotY = -1.34;
            headRotY = 1.15;
            torsoRotX = 0.16;
            squashX = 1.24;
            squashY = 0.76;
            squashZ = 1.24;
            rUAX = -1.18;
            rLAX = 1.56;
            lUAX = 0.95;
            lLAX = 0.55;
          } else {
            hipY = mix(hipY, 0.68);
            hipZ = mix(0, -1.04);
            hipRotX = mix(hipRotX, -0.56);
            hipRotZ = mix(0, 0.26);
            torsoRotY = mix(torsoRotY, 1.32);
            headRotY = mix(0, -1.12);
            torsoRotX = mix(torsoRotX, -0.34);
            squashX = mix(1, 0.84);
            squashY = mix(1, 1.1);
            squashZ = mix(1, 1.28);
            lULX = mix(lULX, 0.95);
            rULX = mix(rULX, -0.95);
            lLLX = mix(lLLX, -0.62);
            rLLX = mix(rLLX, -0.52);
            rUAX = mix(rUAX, 1.72);
            rLAX = mix(rLAX, 0.02);
            rLAScaleY = 1 + snapBurst * 1.55;
            lUAX = mix(lUAX, -1.12);
          }
        }
      } else if (aid === 'titan_e') {
        // E — FLURRY BARRAGE: Forward lean + rapid alternating forward punches -> final heavy palm thrust!
        hipY = mix(hipY, 0.68);
        hipZ = mix(0, -0.44);
        torsoRotX = mix(torsoRotX, -0.46);
        lULX = mix(lULX, 0.76);
        lLLX = mix(lLLX, -1.15);
        rULX = mix(rULX, -0.52);
        rLLX = mix(rLLX, -0.92);
        capeBoost = 2.6;
        if (phase === 'windup') {
          squashX = 1.2;
          squashY = 0.78;
          lUAX = -0.82;
          rUAX = -0.82;
          lLAX = 1.48;
          rLAX = 1.48;
        } else if (phase === 'recovery' && phaseT < 0.55) {
          // Sudden heavy twin palm-thrust burst!
          hipZ = -0.88;
          torsoRotX = -0.38;
          lUAX = 1.66;
          rUAX = 1.66;
          lLAX = 0.04;
          rLAX = 0.04;
          lLAScaleY = 1.35;
          rLAScaleY = 1.35;
        } else {
          const osc = Math.sin(t * 96);
          torsoRotY = mix(torsoRotY, osc * 0.65);
          hipRotZ = osc * 0.14;
          lUAX = mix(lUAX, 1.58 + osc * 0.75);
          rUAX = mix(rUAX, 1.58 - osc * 0.75);
          lLAX = mix(lLAX, 0.08 + Math.max(0, -osc) * 1.25);
          rLAX = mix(rLAX, 0.08 + Math.max(0, osc) * 1.25);
          lLAScaleY = 1 + Math.max(0, osc) * 0.9;
          rLAScaleY = 1 + Math.max(0, -osc) * 0.9;
          showTitanFlurry = phase === 'active';
          blendRate = 0.86;
        }
      } else if (aid === 'titan_g') {
        // G — AURA FLEX: Activates Shadow Veil & taps right crimson fist firmly into open left palm IN FRONT of chest (-Z)!
        const tapWave = phase === 'active' ? Math.sin(Math.min(1, phaseT * 1.4) * Math.PI) : 0;
        hipY = 0.9;
        torsoRotY = 0.14;
        headRotY = -0.12;
        headRotX = -0.04;
        lUAX = 1.02;
        lUAZ = 0.36;
        lLAX = 1.22;
        lLAY = -0.48;
        rUAX = 1.08 + tapWave * 0.22;
        rUAZ = -0.36;
        rLAX = 1.18;
        rLAY = 0.48;
        capeBoost = phase === 'active' ? 2.6 : 1.1;
      } else if (aid === 'titan_q') {
        // Q — APEX SHATTER:
        // Windup (0.45s): Left arm hangs relaxed, right arm draws straight back behind shoulder (-X)!
        // Active Strike -> Cold Hold (0.4s): Lunges straight forward right punch (+X) & holds extended fist steady as cape snaps straight back!
        if (phase === 'windup') {
          const vib = Math.sin(t * 78) * 0.04;
          hipY = 0.66;
          hipZ = 0.36;
          hipRotX = -0.22;
          torsoRotY = -1.36 + vib;
          headRotY = 1.22;
          headRotX = -0.04;
          lULX = 0.76;
          lULZ = 0.24;
          lLLX = -1.18;
          rULX = -0.48;
          rULZ = -0.24;
          rLLX = -0.86;
          // Left arm hangs relaxed at his side while right fist coils straight back!
          lUAX = -0.06;
          lUAZ = 0.12;
          lLAX = 0.16;
          rUAX = -1.24;
          rLAX = 1.54;
          capeBoost = 1.45;
        } else if (phase === 'active') {
          hipY = 0.64;
          hipZ = -1.18;
          hipRotX = -0.56;
          hipRotZ = 0.24;
          torsoRotY = 1.3;
          headRotY = -1.14;
          squashX = 0.84;
          squashY = 1.08;
          squashZ = 1.32;
          lULX = 1.05;
          rULX = -1.08;
          lLLX = -0.68;
          rLLX = -0.55;
          rUAX = 1.72;
          rLAX = 0.02;
          rLAScaleY = 1 + snapBurst * 1.55;
          lUAX = -1.05;
          capeBoost = 3.0;
        } else {
          // 0.4s Cold Hold (holds straight right fist rock-steady for first 65%, then casually lowers arm!)
          const lowerT = THREE.MathUtils.clamp((phaseT - 0.65) / 0.35, 0, 1);
          const holdMix = 1 - lowerT;
          hipY = THREE.MathUtils.lerp(0.92, 0.72, holdMix);
          hipZ = THREE.MathUtils.lerp(0, -0.78, holdMix);
          hipRotX = THREE.MathUtils.lerp(0, -0.3, holdMix);
          torsoRotY = THREE.MathUtils.lerp(0, 1.12, holdMix);
          headRotY = THREE.MathUtils.lerp(0, -0.96, holdMix);
          rUAX = THREE.MathUtils.lerp(-0.04, 1.66, holdMix);
          rLAX = THREE.MathUtils.lerp(0.16, 0.02, holdMix);
          lUAX = THREE.MathUtils.lerp(-0.04, -0.75, holdMix);
          capeBoost = 2.8 * holdMix + 0.3;
        }
      } else if (aid === 'solaris_lmb') {
        // SOLARIS 4-Hit Plasma Bolts & Martial Combo (+X = forward -Z!):
        // Hit 1–2: Fast alternating open-palm forward strikes firing cyan-gold energy bolts
        // Hit 3: Spinning roundhouse kick launching curved golden-white crescent wave
        // Hit 4: Heavy two-palm forward energy thrust with recoil!
        if (anim.comboStep === 3) {
          if (phase === 'windup') {
            hipY = 0.72;
            torsoRotY = -1.12;
            squashX = 1.18;
            squashY = 0.82;
          } else {
            directSpin = phase === 'active';
            hipY = mix(hipY, 1.46);
            hipRotY = phase === 'active' ? phaseT * Math.PI * 2 : 0;
            hipRotX = mix(hipRotX, 0.44);
            rULX = mix(rULX, 1.66);
            rLLX = mix(rLLX, -0.04);
            rLLScaleY = 1 + snapBurst * 1.05;
            lULX = mix(lULX, -0.58);
            lUAX = mix(lUAX, -0.75);
            rUAX = mix(rUAX, 0.65);
            blendRate = 0.86;
          }
        } else if (anim.comboStep === 4) {
          // Hit 4: Heavy Two-Palm Forward Energy Thrust!
          if (phase === 'windup') {
            hipY = 0.66;
            hipZ = 0.36;
            torsoRotX = 0.22;
            squashX = 1.22;
            squashY = 0.78;
            lUAX = -0.82;
            rUAX = -0.82;
            lLAX = 1.48;
            rLAX = 1.48;
          } else {
            hipY = mix(hipY, 0.8);
            hipZ = mix(0, -0.82);
            hipRotX = mix(hipRotX, -0.36);
            torsoRotX = mix(torsoRotX, -0.26);
            squashZ = mix(1, 1.26);
            lUAX = mix(lUAX, 1.66);
            lUAZ = mix(lUAZ, 0.2);
            lLAX = mix(lLAX, 0.02);
            lLAScaleY = 1 + snapBurst * 1.15;
            rUAX = mix(rUAX, 1.66);
            rUAZ = mix(rUAZ, -0.2);
            rLAX = mix(rLAX, 0.02);
            rLAScaleY = 1 + snapBurst * 1.15;
          }
        } else {
          const useLeft = anim.shotHand % 2 === 0;
          const recoil = phase === 'active' ? Math.sin(phaseT * Math.PI) * 0.34 : 0;
          if (phase === 'windup') {
            hipY = 0.84;
            torsoRotY = useLeft ? 0.78 : -0.78;
            if (useLeft) {
              lUAX = -0.78;
              lLAX = 1.42;
            } else {
              rUAX = -0.78;
              rLAX = 1.42;
            }
          } else {
            hipZ = mix(0, -0.44);
            hipRotZ = mix(0, useLeft ? -0.2 : 0.2);
            torsoRotY = mix(torsoRotY, useLeft ? -0.92 : 0.92);
            headRotY = mix(0, useLeft ? 0.8 : -0.8);
            torsoRotX = mix(torsoRotX, -0.2);
            if (useLeft) {
              lUAX = mix(lUAX, 1.66 - recoil);
              lLAX = mix(lLAX, 0.02);
              lLAScaleY = 1 + snapBurst * 0.88;
              rUAX = mix(rUAX, -0.72);
            } else {
              rUAX = mix(rUAX, 1.66 - recoil);
              rLAX = mix(rLAX, 0.02);
              rLAScaleY = 1 + snapBurst * 0.88;
              lUAX = mix(lUAX, -0.72);
            }
          }
        }
      } else if (aid === 'solaris_e') {
        // E — COMET SURGE: Coils low -> horizontal supersonic torpedo dash inside golden-white cone!
        if (phase === 'windup') {
          hipY = 0.56;
          hipZ = 0.38;
          squashX = 1.24;
          squashY = 0.74;
          torsoRotX = -0.58;
          lUAX = -1.15;
          rUAX = -1.15;
          lLAX = 1.2;
          rLAX = 1.2;
        } else {
          hipRotX = mix(hipRotX, -1.42);
          hipRotZ = phase === 'active' ? phaseT * Math.PI * 4 : 0;
          hipZ = mix(0, -0.78);
          squashY = mix(1, 1.24);
          headRotX = mix(headRotX, 1.05);
          rUAX = mix(rUAX, 2.85);
          lUAX = mix(lUAX, -0.85);
          lLAX = mix(lLAX, 0.06);
          rLAX = mix(rLAX, 0.04);
        }
      } else if (aid === 'solaris_g') {
        // G — AURA FLEX: Drops slightly into power-up stance, clenches both fists at his sides, flares hair bright gold!
        const vib = Math.sin(t * 68) * 0.045;
        hipY = 0.74 + vib * 0.3;
        hipRotX = -0.14;
        torsoRotX = -0.14 + vib;
        headRotX = -0.12;
        lULX = 0.45;
        lULZ = 0.28;
        lLLX = -0.82;
        rULX = 0.45;
        rULZ = -0.28;
        rLLX = -0.82;
        lUAX = 0.52 + vib * 2;
        lUAZ = 0.38;
        lLAX = 1.38;
        rUAX = 0.52 - vib * 2;
        rUAZ = -0.38;
        rLAX = 1.38;
        blendRate = 0.56;
      } else if (aid === 'solaris_q') {
        // Q — STARLIGHT CANNON:
        // Phase A Windup (0.55s): Wide stance pulling both cupped hands to right hip as blinding cyan-white orb swells!
        // Phase B Active Beam: Snaps both palms straight forward (+X) firing colossal plasma beam!
        // Phase C Cold Hold (0.4s): Holds outstretched palms rock-steady then lowers smoothly!
        hipY = mix(hipY, anim.flying ? 0.96 : 0.66);
        lULX = mix(lULX, 0.65);
        lULZ = mix(lULZ, 0.46);
        lLLX = mix(lLLX, -1.12);
        rULX = mix(rULX, 0.65);
        rULZ = mix(rULZ, -0.46);
        rLLX = mix(rLLX, -1.12);
        if (phase === 'windup') {
          const vib = Math.sin(t * 95) * 0.07;
          hipZ = 0.3;
          torsoRotY = -1.28 + vib;
          torsoRotX = 0.16;
          headRotY = 1.18;
          headRotX = 0;
          squashX = 1.16 + vib;
          squashY = 0.84 - vib;
          rUAX = -0.78;
          rLAX = 1.48;
          lUAX = 0.78;
          lUAY = 0.85;
          lUAZ = 0.48;
          lLAX = 1.24;
          showHipOrb = true;
          hipOrbScale = 0.48 + phaseT * 1.3;
        } else if (phase === 'active') {
          const vibe = Math.sin(t * 96) * 0.085;
          hipZ = -0.58 + vibe * 1.8;
          torsoRotY = 0;
          torsoRotX = -0.28 + vibe;
          headRotX = 0;
          squashZ = 1.22;
          lUAX = 1.62 + vibe;
          lUAZ = 0.24;
          lLAX = 0.04;
          lLAScaleY = 1.22;
          rUAX = 1.62 - vibe;
          rUAZ = -0.24;
          rLAX = 0.04;
          rLAScaleY = 1.22;
          blendRate = 0.82;
        } else {
          // Phase C Cold Hold (0.4s): Hold palms steady for first 65%, then lower smoothly!
          const lowerT = THREE.MathUtils.clamp((phaseT - 0.65) / 0.35, 0, 1);
          const holdMix = 1 - lowerT;
          hipZ = THREE.MathUtils.lerp(0, -0.48, holdMix);
          torsoRotX = THREE.MathUtils.lerp(0, -0.2, holdMix);
          lUAX = THREE.MathUtils.lerp(0.25, 1.56, holdMix);
          lUAZ = THREE.MathUtils.lerp(0.14, 0.22, holdMix);
          lLAX = THREE.MathUtils.lerp(0.35, 0.06, holdMix);
          rUAX = THREE.MathUtils.lerp(0.25, 1.56, holdMix);
          rUAZ = THREE.MathUtils.lerp(-0.14, -0.22, holdMix);
          rLAX = THREE.MathUtils.lerp(0.35, 0.06, holdMix);
        }
      } else if (aid === 'kaze_lmb') {
        // KAZE 4-HIT SHARD FAN COMBO (Strictly aligned with -Z forward: +X arm/leg forward, -X back!):
        // Hit 1: Agile forward shinobi palm strike
        // Hit 2: Spinning heel kick
        // Hit 3: Quick acrobatic hop fanning 3 cyan plasma shards forward
        // Hit 4: Lunging forward thrust driving a condensed spinning cyan energy sphere into villain!
        const step = anim.comboStep;
        capeBoost = 2.0;
        if (step === 1) {
          if (phase === 'windup') {
            hipY = 0.74;
            torsoRotY = -1.05;
            headRotY = 0.92;
            rUAX = -0.85;
            rLAX = 1.45;
            lUAX = 0.78;
          } else {
            hipZ = mix(0, -0.56);
            hipRotX = mix(hipRotX, -0.34);
            torsoRotY = mix(torsoRotY, 1.18);
            headRotY = mix(0, -1.0);
            rUAX = mix(rUAX, 1.66);
            rLAX = mix(rLAX, 0.04);
            rLAScaleY = 1 + snapBurst * 0.95;
            lUAX = mix(lUAX, -0.88);
          }
        } else if (step === 2) {
          // Spinning heel kick!
          if (phase === 'windup') {
            hipY = 0.66;
            torsoRotY = -1.1;
            squashX = 1.18;
            squashY = 0.8;
          } else {
            directSpin = phase === 'active';
            hipY = mix(hipY, 1.38);
            hipRotY = phase === 'active' ? phaseT * Math.PI * 2 : 0;
            hipRotX = mix(hipRotX, 0.42);
            rULX = mix(rULX, 1.68);
            rLLX = mix(rLLX, -0.04);
            rLLScaleY = 1 + snapBurst * 1.0;
            lULX = mix(lULX, -0.58);
            lUAX = mix(lUAX, -0.78);
            rUAX = mix(rUAX, -0.78);
            blendRate = 0.86;
          }
        } else if (step === 3) {
          // Quick acrobatic hop fanning 3 glowing cyan shards forward!
          if (phase === 'windup') {
            hipY = 0.62;
            squashX = 1.22;
            squashY = 0.76;
            lUAX = -0.72;
            rUAX = -0.72;
            lLAX = 1.32;
            rLAX = 1.32;
          } else {
            hipY = mix(hipY, 1.44);
            hipZ = mix(0, -0.42);
            hipRotX = mix(hipRotX, -0.26);
            lUAX = mix(lUAX, 1.56);
            lUAZ = mix(lUAZ, 0.72);
            lLAX = mix(lLAX, 0.06);
            rUAX = mix(rUAX, 1.56);
            rUAZ = mix(rUAZ, -0.72);
            rLAX = mix(rLAX, 0.06);
            lULX = mix(lULX, 0.68);
            lLLX = mix(lLLX, -1.25);
            rULX = mix(rULX, -0.32);
            rLLX = mix(rLLX, -0.72);
          }
        } else {
          // Hit 4: Lunging forward thrust driving a condensed spinning cyan energy sphere directly into villain!
          if (phase === 'windup') {
            hipY = 0.66;
            hipZ = 0.34;
            torsoRotY = -1.28;
            headRotY = 1.1;
            rUAX = -1.05;
            rLAX = 1.48;
            lUAX = 0.86;
            lLAX = 0.55;
            showOverheadVortex = true;
            overheadVortexScale = 0.52 + phaseT * 0.42;
          } else {
            hipY = mix(hipY, 0.72);
            hipZ = mix(0, -0.96);
            hipRotX = mix(hipRotX, -0.48);
            torsoRotY = mix(torsoRotY, 1.24);
            headRotY = mix(0, -1.05);
            rUAX = mix(rUAX, 1.72);
            rLAX = mix(rLAX, 0.02);
            rLAScaleY = 1 + snapBurst * 1.4;
            lUAX = mix(lUAX, -1.02);
            lULX = mix(lULX, 0.88);
            rULX = mix(rULX, -0.88);
            showOverheadVortex = phase === 'active' && phaseT < 0.75;
            overheadVortexScale = 0.92;
          }
        }
      } else if (aid === 'kaze_e') {
        // E — HOLO-DECOYS: 0.18s crisp cross-forearm shinobi seal IN FRONT of chest (+X)!
        if (phase === 'windup') {
          hipY = 0.74;
          squashX = 1.16;
          squashY = 0.84;
          lULX = 0.46;
          lLLX = -0.85;
          rULX = -0.26;
          rLLX = -0.52;
          lUAX = 1.18;
          lUAZ = 0.54;
          lLAX = 1.44;
          lLAY = -0.72;
          rUAX = 1.18;
          rUAZ = -0.54;
          rLAX = 1.44;
          rLAY = 0.72;
        } else {
          hipY = mix(hipY, 0.98);
          squashY = mix(1, 1.12);
          torsoRotX = mix(torsoRotX, -0.12);
          lUAX = mix(lUAX, 0.65);
          lUAZ = mix(lUAZ, 1.18);
          lLAX = mix(lLAX, 0.25);
          rUAX = mix(rUAX, 0.65);
          rUAZ = mix(rUAZ, -1.18);
          rLAX = mix(rLAX, 0.25);
        }
      } else if (aid === 'kaze_g') {
        // G — AURA FLEX: Focused shinobi seal stance flaring 3 glowing amber energy tails wide!
        const vib = Math.sin(t * 70) * 0.04;
        hipY = 0.74 + vib * 0.3;
        hipRotX = -0.14;
        torsoRotX = -0.14 + vib;
        headRotX = 0;
        lULX = 0.48;
        lULZ = 0.26;
        lLLX = -0.86;
        rULX = 0.48;
        rULZ = -0.26;
        rLLX = -0.86;
        lUAX = 1.16;
        lUAZ = 0.5;
        lLAX = 1.42;
        lLAY = -0.68;
        rUAX = 1.16;
        rUAZ = -0.5;
        rLAX = 1.42;
        rLAY = 0.68;
        capeBoost = 2.4;
      } else if (aid === 'kaze_q') {
        // Q — TEMPEST VORTEX:
        // Phase A Windup (0.45s): Rises arching right arm high overhead (+X = 2.95) holding giant 4-blade cyan vortex!
        // Phase B Active Throw: Drives right arm forward hurling the 4-blade vortex!
        // Phase C Cold Hold (0.4s): Slides smoothly backward on one boot!
        if (phase === 'windup') {
          hipY = 1.18;
          hipRotX = -0.12;
          torsoRotY = -0.92;
          headRotY = 0.82;
          headRotX = 0;
          squashY = 1.14;
          rUAX = 2.98;
          rLAX = 0.08;
          lUAX = 1.65;
          lUAZ = 0.42;
          lLAX = 0.62;
          showOverheadVortex = true;
          overheadVortexScale = 0.56 + phaseT * 1.45;
        } else if (phase === 'active') {
          hipY = 0.72;
          hipZ = -0.82;
          hipRotX = -0.52;
          torsoRotY = 1.28;
          headRotY = -1.1;
          torsoRotX = -0.34;
          rUAX = 1.54;
          rLAX = 0.04;
          rLAScaleY = 1 + snapBurst * 1.15;
          lUAX = -0.95;
          capeBoost = 2.6;
        } else {
          // Phase C Cold Hold (0.4s): Smooth backward slide on one boot!
          const holdMix = 1 - THREE.MathUtils.clamp((phaseT - 0.65) / 0.35, 0, 1);
          hipY = THREE.MathUtils.lerp(0.84, 0.68, holdMix);
          hipRotX = THREE.MathUtils.lerp(0, -0.34, holdMix);
          torsoRotY = THREE.MathUtils.lerp(0, 0.78, holdMix);
          lULX = THREE.MathUtils.lerp(0, 0.85, holdMix);
          lLLX = THREE.MathUtils.lerp(0, -0.92, holdMix);
          rULX = THREE.MathUtils.lerp(0, -0.58, holdMix);
          rLLX = THREE.MathUtils.lerp(0, -0.38, holdMix);
          rUAX = THREE.MathUtils.lerp(0.15, 1.38, holdMix);
          lUAX = THREE.MathUtils.lerp(-0.15, -0.78, holdMix);
          capeBoost = 2.0 * holdMix;
        }
      } else if (aid === 'vector_lmb') {
        // VECTOR 4-HIT ELASTIC RECOIL STRIKE (Pure scale.y stretching on pre-allocated limbs — ZERO GC! +X = forward -Z!):
        // Hit 1: Pulls right shoulder far back (-X) before snapping forearm 6x forward (+X) like a coiled piston!
        // Hit 2: Wide sweeping left elastic hook whipping across broad arc!
        // Hit 3: Elastic stretched straight forward kick!
        // Hit 4: Heavy dual-arm coiled bazooka palm thrust!
        const step = anim.comboStep;
        if (anim.awakening) {
          fistScaleOverride = 1.5;
          showVectorFistArcs = phase === 'active';
        }
        if (step === 2) {
          // Hit 2: Wide sweeping left elastic hook!
          if (phase === 'windup') {
            hipY = 0.74;
            torsoRotY = 1.16;
            headRotY = -0.96;
            lUAX = -1.15;
            lUAZ = 0.88;
            lLAX = 0.05;
            lLAScaleY = 1 + phaseT * 2.4;
          } else if (phase === 'active') {
            hipY = 0.8;
            hipZ = -0.52;
            torsoRotY = -1.18;
            headRotY = 0.96;
            lUAX = 1.54;
            lUAZ = -0.78;
            lLAX = 0.02;
            lLAScaleY = 1 + snapBurst * 4.4;
            rUAX = -0.82;
            blendRate = 0.86;
          } else {
            const damp = Math.exp(-phaseT * 4.2);
            lLAScaleY = Math.max(0.75, 1 + damp * 3.2 * Math.cos(phaseT * Math.PI * 2.8));
            lUAX = mix(lUAX, 1.25);
          }
        } else if (step === 3) {
          // Hit 3: Elastic stretched straight forward kick!
          if (phase === 'windup') {
            hipY = 0.68;
            hipRotX = 0.24;
            rULX = -0.85;
            rLLX = -1.25;
            lUAX = -0.65;
            rUAX = -0.65;
          } else if (phase === 'active') {
            hipY = 0.94;
            hipZ = -0.58;
            hipRotX = 0.48;
            rULX = 1.66;
            rLLX = -0.02;
            rLLScaleY = 1 + snapBurst * 4.2;
            lULX = -0.35;
            lUAX = -0.92;
            rUAX = -0.92;
            blendRate = 0.86;
          } else {
            const damp = Math.exp(-phaseT * 4.2);
            rLLScaleY = Math.max(0.8, 1 + damp * 2.8 * Math.cos(phaseT * Math.PI * 2.6));
            rULX = mix(rULX, 1.1);
          }
        } else if (step === 4) {
          // Hit 4: Heavy dual-arm coiled bazooka palm thrust!
          if (phase === 'windup') {
            hipY = 0.62;
            hipZ = 0.42;
            torsoRotX = 0.28;
            squashX = 1.24;
            squashY = 0.76;
            lUAX = -1.46;
            rUAX = -1.46;
            lLAX = 0.08;
            rLAX = 0.08;
            lLAScaleY = 1 + phaseT * 2.8;
            rLAScaleY = 1 + phaseT * 2.8;
          } else if (phase === 'active') {
            hipY = 0.74;
            hipZ = -0.96;
            hipRotX = -0.46;
            torsoRotX = -0.32;
            squashZ = 1.3;
            lUAX = 1.68;
            rUAX = 1.68;
            lLAX = 0.02;
            rLAX = 0.02;
            const ext = Math.sin(Math.min(1, phaseT * 1.45) * (Math.PI / 2));
            lLAScaleY = 1 + ext * 5.2;
            rLAScaleY = 1 + ext * 5.2;
            showVectorFistArcs = true;
            blendRate = 0.88;
          } else {
            const damp = Math.exp(-phaseT * 4.2);
            const rec = Math.max(0.7, 1 + damp * 3.8 * Math.cos(phaseT * Math.PI * 3.0));
            lLAScaleY = rec;
            rLAScaleY = rec;
            lUAX = mix(lUAX, 1.35);
            rUAX = mix(rUAX, 1.35);
          }
        } else {
          // Hit 1: Pulls right shoulder far back (-X) before snapping forearm 6x forward (+X) like a coiled piston!
          if (phase === 'windup') {
            hipY = 0.7;
            hipZ = 0.32;
            torsoRotY = -1.24;
            headRotY = 1.05;
            squashX = 1.2;
            squashY = 0.8;
            rUAX = -1.48;
            rLAX = 0.04;
            rLAScaleY = 1 + phaseT * 3.4;
            lUAX = 0.92;
            lLAX = 0.65;
          } else if (phase === 'active') {
            hipY = 0.78;
            hipZ = -0.62;
            hipRotX = -0.34;
            torsoRotY = 1.12;
            headRotY = -0.96;
            squashZ = 1.24;
            rUAX = 1.66;
            rLAX = 0.02;
            const ext = Math.sin(Math.min(1, phaseT * 1.45) * (Math.PI / 2));
            rLAScaleY = 1 + ext * 5.4; // 6x total forward forearm stretch!
            lUAX = -0.88;
            blendRate = 0.86;
          } else {
            const damp = Math.exp(-phaseT * 4.2);
            rLAScaleY = Math.max(0.68, 1 + damp * 4.6 * Math.cos(phaseT * Math.PI * 3.0));
            torsoRotY = mix(torsoRotY, 0.55);
            rUAX = mix(rUAX, 1.4);
          }
        }
      } else if (aid === 'vector_e') {
        // E — PISTON VOLLEY: Wide-planted forward lean blurring both stretched arms forward (+X)!
        const vib = phase === 'active' ? Math.sin(t * 96) * 0.24 : 0;
        hipY = mix(hipY, 0.72);
        hipRotX = mix(hipRotX, -0.26);
        torsoRotX = mix(torsoRotX, -0.22);
        lULX = mix(lULX, 0.56);
        lULZ = 0.28;
        lLLX = mix(lLLX, -0.96);
        rULX = mix(rULX, 0.56);
        rULZ = -0.28;
        rLLX = mix(rLLX, -0.96);
        if (phase === 'windup') {
          squashX = 1.24;
          squashY = 0.74;
          lUAX = -1.15;
          rUAX = -1.15;
          lLAX = 1.35;
          rLAX = 1.35;
        } else {
          torsoRotY = mix(torsoRotY, vib * 2.2);
          hipRotZ = vib * 0.45;
          lUAX = mix(lUAX, 1.56 + vib * 2.6);
          rUAX = mix(rUAX, 1.56 - vib * 2.6);
          lLAX = 0.05;
          rLAX = 0.05;
          lLAScaleY = 1.5 + Math.abs(vib) * 2.4;
          rLAScaleY = 1.5 + Math.abs(vib) * 2.4;
          showVectorVolley = phase === 'active';
          showVectorFistArcs = phase === 'active' && anim.volleySpread > 1.25;
          blendRate = 0.85;
        }
      } else if (aid === 'vector_g') {
        // G — AURA FLEX: Drops left hand onto cap brim while right fist ignites with crimson-black lightning arcs!
        hipY = 0.84;
        hipRotX = -0.06;
        torsoRotY = -0.16;
        headRotY = 0.14;
        headRotX = 0;
        lULX = 0.28;
        lULZ = 0.26;
        lLLX = -0.48;
        rULX = 0.28;
        rULZ = -0.26;
        rLLX = -0.48;
        lUAX = 2.18;
        lUAZ = 0.34;
        lLAX = 1.48;
        rUAX = 0.65;
        rUAZ = -0.24;
        rLAX = 1.24;
        showVectorFistArcs = true;
        showVectorFlame = phase === 'active';
      } else if (aid === 'aether_lmb') {
        // AETHER-SIX 4-HIT PRISM MARTIAL ARTS (Strictly +X forward toward -Z!):
        // Hits 1–2: Left arm stays casually tucked at his hip for effortless style!
        // Hit 1: Crisp right open-palm spatial push
        // Hit 2: Smooth spinning heel kick
        // Hit 3: Effortless point-blank warp-step palm tap
        // Hit 4: Clean two-finger forward spatial thrust!
        const step = anim.comboStep;
        if (step === 1) {
          lUAX = -0.14;
          lUAZ = 0.24;
          lLAX = 0.78;
          if (phase === 'windup') {
            hipY = 0.9;
            torsoRotY = -0.62;
            headRotY = 0.52;
            rUAX = -0.42;
            rLAX = 1.28;
          } else {
            hipZ = mix(0, -0.42);
            torsoRotY = mix(torsoRotY, 0.85);
            headRotY = mix(0, -0.72);
            rUAX = mix(rUAX, 1.66);
            rLAX = mix(rLAX, 0.04);
            rLAScaleY = 1 + snapBurst * 0.88;
          }
        } else if (step === 2) {
          // Smooth spinning heel kick with left hand calmly tucked at hip!
          lUAX = -0.14;
          lUAZ = 0.24;
          lLAX = 0.78;
          if (phase === 'windup') {
            hipY = 0.82;
            torsoRotY = -0.95;
          } else {
            directSpin = phase === 'active';
            hipY = mix(hipY, 1.36);
            hipRotY = phase === 'active' ? phaseT * Math.PI * 2 : 0;
            hipRotX = mix(hipRotX, 0.42);
            rULX = mix(rULX, 1.68);
            rLLX = mix(rLLX, -0.02);
            rLLScaleY = 1 + snapBurst * 1.05;
            rUAX = mix(rUAX, -0.52);
            blendRate = 0.86;
          }
        } else if (step === 3) {
          // Effortless point-blank warp-step palm tap!
          lUAX = -0.14;
          lUAZ = 0.24;
          lLAX = 0.78;
          if (phase === 'windup') {
            hipY = 0.92;
            torsoRotY = -0.45;
            rUAX = 0.85;
            rLAX = 0.92;
          } else {
            hipZ = mix(0, -0.36);
            torsoRotY = mix(torsoRotY, 0.65);
            headRotY = mix(0, -0.55);
            rUAX = mix(rUAX, 1.58);
            rLAX = mix(rLAX, 0.04);
            rLAScaleY = 1 + snapBurst * 0.72;
          }
        } else {
          // Hit 4: Clean two-finger forward spatial thrust!
          if (phase === 'windup') {
            hipY = 0.88;
            hipZ = 0.22;
            torsoRotY = -0.78;
            headRotY = 0.65;
            lUAX = -0.14;
            lUAZ = 0.24;
            lLAX = 0.78;
            rUAX = -0.55;
            rLAX = 1.35;
          } else {
            hipZ = mix(0, -0.68);
            hipRotX = mix(hipRotX, -0.2);
            torsoRotY = mix(torsoRotY, 0.92);
            headRotY = mix(0, -0.78);
            lUAX = -0.14;
            lUAZ = 0.24;
            lLAX = 0.78;
            rUAX = mix(rUAX, 1.68);
            rLAX = mix(rLAX, 0.02);
            rLAScaleY = 1 + snapBurst * 1.05;
            showAetherCrossedFingers = phase === 'active';
          }
        }
      } else if (aid === 'aether_e') {
        // E — AZURE SINGULARITY: Calmly extends right hand forward (+X) with spinning cyan orb/sparks!
        lUAX = -0.14;
        lUAZ = 0.24;
        lLAX = 0.78;
        if (phase === 'windup') {
          hipY = 0.92;
          torsoRotY = -0.35;
          rUAX = 1.56;
          rLAX = 0.12;
        } else {
          hipY = mix(hipY, 1.08);
          hipZ = mix(0, -0.3);
          torsoRotY = mix(torsoRotY, 0.38);
          rUAX = mix(rUAX, 1.68);
          rLAX = mix(rLAX, 0.04);
          rLAScaleY = 1 + snapBurst * 0.7;
        }
        showAetherBlue = phase === 'windup' || phase === 'active';
        aetherOrbScale = 0.75 + phaseT * 0.8;
      } else if (aid === 'aether_rmb') {
        // RMB — CRIMSON REPULSE: Points right index finger calmly forward (+X) condensing dense crimson bead!
        lUAX = -0.14;
        lUAZ = 0.24;
        lLAX = 0.78;
        if (phase === 'windup') {
          hipY = 0.92;
          torsoRotY = -0.32;
          headRotY = 0.26;
          rUAX = 1.56;
          rLAX = 0.06;
        } else {
          hipZ = mix(0, -0.42);
          torsoRotY = mix(torsoRotY, 0.56);
          headRotY = mix(0, -0.45);
          rUAX = mix(rUAX, 1.68);
          rLAX = mix(rLAX, 0.02);
          rLAScaleY = 1 + snapBurst * 0.9;
        }
        showAetherRightRedBead = phase === 'windup';
        aetherOrbScale = 0.55 + phaseT * 0.95;
      } else if (aid === 'aether_g') {
        // G — AURA FLEX: Calm upright stance flashing uncovered cyan eyes + Zero-Point spatial pressure!
        hipY = 0.95;
        torsoRotY = 0.14;
        headRotY = -0.12;
        headRotX = 0;
        lUAX = -0.14;
        lUAZ = 0.24;
        lLAX = 0.78;
        rUAX = 1.48;
        rUAZ = -0.2;
        rLAX = 1.18;
        showAetherEyeFlare = true;
        showAetherCrossedFingers = true;
      } else if (aid === 'aether_q') {
        // Q — PRISM CONVERGENCE:
        // Phase A Windup (0.55s): Extends left arm out (crimson) & right arm out (azure), smoothly merging at chest height (+X)!
        // Phase B Active Launch: Calmly flicks two fingers forward (+X) releasing colossal 6-unit violet sphere!
        // Phase C Cold Hold (0.4s, dash-cancelable): Totally upright & unbothered!
        if (phase === 'windup') {
          hipY = 1.24 + Math.sin(t * 28) * 0.04;
          hipRotX = 0.06;
          headRotX = 0;
          lULX = 0.18;
          lLLX = -0.38;
          rULX = -0.16;
          rLLX = -0.58;
          if (phaseT < 0.6) {
            const openT = phaseT / 0.6;
            lUAX = 1.32;
            lUAZ = 1.32 - openT * 0.28;
            lLAX = 0.12;
            rUAX = 1.32;
            rUAZ = -1.32 + openT * 0.28;
            rLAX = 0.12;
            showAetherRed = true;
            showAetherBlue = true;
            aetherOrbScale = 0.75 + openT * 0.95;
          } else {
            const mergeT = (phaseT - 0.6) / 0.4;
            lUAX = 1.54;
            lUAZ = THREE.MathUtils.lerp(1.02, -0.34, mergeT);
            lLAX = 0.45 * mergeT;
            rUAX = 1.54;
            rUAZ = THREE.MathUtils.lerp(-1.02, 0.34, mergeT);
            rLAX = 0.45 * mergeT;
            showAetherRed = mergeT < 0.52;
            showAetherBlue = mergeT < 0.52;
            showAetherViolet = mergeT >= 0.32;
            aetherOrbScale = 1.25 + mergeT * 1.9;
          }
        } else if (phase === 'active') {
          // Calm effortless two-finger forward flick (+X)!
          hipY = 1.08;
          hipZ = -0.32;
          torsoRotY = 0.24;
          headRotY = -0.2;
          headRotX = 0;
          lUAX = -0.14;
          lUAZ = 0.24;
          lLAX = 0.78;
          rUAX = 1.66;
          rUAZ = -0.08;
          rLAX = 0.04;
          rLAScaleY = 1.12;
          showAetherCrossedFingers = true;
          showAetherViolet = phaseT < 0.26;
          aetherOrbScale = 2.9;
        } else {
          // Phase C Cold Hold (0.4s): Completely upright & unbothered!
          hipY = 0.95;
          torsoRotY = 0.12;
          headRotY = -0.1;
          headRotX = 0;
          lUAX = -0.14;
          lUAZ = 0.24;
          lLAX = 0.78;
          rUAX = THREE.MathUtils.lerp(1.42, -0.08, phaseT);
          rLAX = THREE.MathUtils.lerp(0.14, 0.24, phaseT);
        }
      } else if (aid === 'kensai_lmb') {
        // KENSAI 4-HIT TRI-BLADE STORM (Strictly aligned with -Z forward: +X arms/legs forward!):
        // Hit 1: Crisp diagonal right-hand emerald sweep
        // Hit 2: Counter-swinging left-hand amethyst strike
        // Hit 3: Rapid 360-degree three-blade surround spin!
        // Hit 4: Heavy crossed twin-blade forward lunge!
        const step = anim.comboStep;
        if (step === 1) {
          if (phase === 'windup') {
            hipY = 0.72;
            torsoRotY = -1.18;
            headRotY = 0.98;
            rUAX = 2.52;
            rUAZ = -0.88;
            rLAX = 0.22;
            lUAX = -0.65;
          } else {
            hipZ = mix(0, -0.58);
            hipRotZ = mix(0, 0.24);
            torsoRotY = mix(torsoRotY, 1.24);
            headRotY = mix(0, -1.02);
            rUAX = mix(rUAX, 0.82);
            rUAZ = mix(rUAZ, 1.05);
            rLAX = mix(rLAX, 0.04);
            rLAScaleY = 1 + snapBurst * 0.88;
            lUAX = mix(lUAX, -0.85);
          }
        } else if (step === 2) {
          if (phase === 'windup') {
            hipY = 0.72;
            torsoRotY = 1.18;
            headRotY = -0.98;
            lUAX = 2.52;
            lUAZ = 0.88;
            lLAX = 0.22;
            rUAX = -0.65;
          } else {
            hipZ = mix(0, -0.58);
            hipRotZ = mix(0, -0.24);
            torsoRotY = mix(torsoRotY, -1.26);
            headRotY = mix(0, 1.04);
            lUAX = mix(lUAX, 0.82);
            lUAZ = mix(lUAZ, -1.05);
            lLAX = mix(lLAX, 0.04);
            lLAScaleY = 1 + snapBurst * 0.88;
            rUAX = mix(rUAX, -0.85);
          }
        } else if (step === 3) {
          // Rapid 360-degree three-blade spin surround-hit!
          if (phase === 'windup') {
            hipY = 0.62;
            squashX = 1.2;
            squashY = 0.78;
            torsoRotY = -1.1;
            lUAX = 1.15;
            rUAX = 1.15;
          } else {
            directSpin = phase === 'active';
            hipY = mix(hipY, 1.12);
            hipRotY = phase === 'active' ? phaseT * Math.PI * 2 : 0;
            hipRotX = mix(hipRotX, -0.22);
            lUAX = mix(lUAX, 1.52);
            lUAZ = mix(lUAZ, 1.38);
            lLAX = mix(lLAX, 0.04);
            rUAX = mix(rUAX, 1.52);
            rUAZ = mix(rUAZ, -1.38);
            rLAX = mix(rLAX, 0.04);
            blendRate = 0.88;
          }
        } else {
          // Hit 4: Heavy crossed twin-blade forward lunge!
          if (phase === 'windup') {
            hipY = 0.64;
            hipZ = 0.34;
            squashX = 1.22;
            squashY = 0.76;
            lUAX = 1.25;
            rUAX = 1.25;
            lUAZ = -0.65;
            rUAZ = 0.65;
            lLAX = 1.15;
            rLAX = 1.15;
          } else {
            hipY = mix(hipY, 0.66);
            hipZ = mix(0, -0.94);
            hipRotX = mix(hipRotX, -0.52);
            torsoRotX = mix(torsoRotX, -0.34);
            squashZ = mix(1, 1.28);
            lULX = mix(lULX, 0.92);
            rULX = mix(rULX, -0.85);
            lUAX = mix(lUAX, 1.48);
            rUAX = mix(rUAX, 1.48);
            lUAZ = mix(lUAZ, 1.24);
            rUAZ = mix(rUAZ, -1.24);
            lLAX = mix(lLAX, 0.04);
            rLAX = mix(rLAX, 0.04);
            lLAScaleY = 1 + snapBurst * 1.15;
            rLAScaleY = 1 + snapBurst * 1.15;
          }
        }
      } else if (aid === 'kensai_e') {
        // E — CROSS-SLASH DASH:
        // Windup (0.25s): Deep crouch crossing both arm blades tightly IN FRONT of chest (+X)!
        // Active/Recovery: Stops motionless with back turned -> snaps blades cleanly to sides on detonation!
        if (phase === 'windup') {
          hipY = 0.5;
          hipZ = 0.36;
          hipRotX = -0.48;
          torsoRotX = -0.24;
          headRotX = 0;
          squashX = 1.24;
          squashY = 0.72;
          lULX = 1.08;
          lLLX = -1.62;
          rULX = -0.65;
          rLLX = -1.32;
          lUAX = 1.24;
          lUAZ = 0.65;
          lLAX = 1.36;
          lLAY = -0.68;
          rUAX = 1.24;
          rUAZ = -0.65;
          rLAX = 1.36;
          rLAY = 0.68;
        } else if (anim.kensaiBackTurned) {
          // Motionless cool back-turned stance awaiting the 0.3s delayed X-arc detonation!
          hipY = 0.88;
          hipRotX = -0.06;
          torsoRotY = -0.18;
          headRotY = 0.14;
          headRotX = 0;
          lUAX = -0.28;
          lUAZ = 0.38;
          lLAX = 0.32;
          rUAX = -0.28;
          rUAZ = -0.38;
          rLAX = 0.32;
        } else {
          hipY = mix(hipY, 0.72);
          hipZ = mix(0, -0.96);
          hipRotX = mix(hipRotX, -0.58);
          lUAX = mix(lUAX, 1.32);
          lUAZ = mix(lUAZ, 1.48);
          lLAX = mix(lLAX, 0.04);
          rUAX = mix(rUAX, 1.32);
          rUAZ = mix(rUAZ, -1.48);
          rLAX = mix(rLAX, 0.04);
          blendRate = 0.88;
        }
      } else if (aid === 'kensai_rmb') {
        // RMB — GALE CRESCENTS: Crisp 360-degree spinning sweep launching 3 curved neon-green wind-blade waves!
        if (phase === 'windup') {
          hipY = 0.66;
          torsoRotY = -1.24;
          lUAX = 1.45;
          rUAX = 1.45;
        } else {
          directSpin = phase === 'active';
          hipY = mix(hipY, 1.18);
          hipRotY = phase === 'active' ? phaseT * Math.PI * 2 : 0;
          hipRotZ = mix(0, 0.2);
          lUAX = mix(lUAX, 1.54);
          lUAZ = mix(lUAZ, 1.42);
          lLAX = mix(lLAX, 0.04);
          rUAX = mix(rUAX, 1.54);
          rUAZ = mix(rUAZ, -1.42);
          rLAX = mix(rLAX, 0.04);
          blendRate = 0.88;
        }
      } else if (aid === 'kensai_g') {
        // G — AURA FLEX: Cold lowered-blade stance with bright emerald eye-glint & flaring blades!
        hipY = 0.82;
        hipRotX = -0.1;
        torsoRotY = -0.22;
        headRotY = 0.2;
        headRotX = 0;
        lULX = 0.34;
        lLLX = -0.58;
        rULX = -0.24;
        rLLX = -0.44;
        lUAX = -0.38;
        lUAZ = 0.62;
        lLAX = 0.28;
        rUAX = -0.38;
        rUAZ = -0.62;
        rLAX = 0.28;
        showKensaiFlames = true;
      } else if (aid === 'kensai_q') {
        // Q — EMERALD WYRM SURGE:
        // Windup (0.45s): Deep triple-blade lunge coil with all 3 blades blazing green!
        // Active: Forward leaping spinning emerald dragon slash!
        // Cold Hold (0.4s): Lands angled sideways & flicks right blade cleanly downward shaking off green embers!
        showKensaiFlames = true;
        if (phase === 'windup') {
          hipY = 0.54;
          hipZ = 0.34;
          hipRotX = -0.36;
          torsoRotY = -1.32;
          headRotY = 1.12;
          headRotX = 0;
          squashX = 1.24;
          squashY = 0.72;
          lULX = 1.02;
          lLLX = -1.56;
          rULX = -0.58;
          rLLX = -1.22;
          lUAX = 1.95;
          lUAZ = 0.95;
          rUAX = 1.95;
          rUAZ = -0.95;
        } else if (phase === 'active') {
          directSpin = true;
          hipY = 1.38;
          hipZ = -0.84;
          hipRotY = phaseT * Math.PI * 2;
          hipRotX = -0.54;
          lUAX = 1.54;
          lUAZ = 1.38;
          lLAX = 0.04;
          rUAX = 1.54;
          rUAZ = -1.38;
          rLAX = 0.04;
          blendRate = 0.88;
        } else {
          // Phase C Cold Hold (0.4s): Angled back + crisp downward flick of right blade shaking off green embers!
          const flickWave = Math.sin(Math.min(1, phaseT * 1.8) * Math.PI);
          hipY = 0.88;
          hipRotX = -0.06;
          torsoRotY = -0.32;
          headRotY = 0.28;
          headRotX = 0;
          lUAX = -0.32;
          lUAZ = 0.4;
          lLAX = 0.32;
          rUAX = 0.42 - flickWave * 0.88;
          rUAZ = -0.45 - flickWave * 0.25;
          rLAX = 0.24;
        }
      } else if (aid === 'vector_q') {
        // Q — GIANT MAGMA SLAM (+X forward/overhead!):
        // Stage 1–2 (0.45s Windup): Leaps skyward inflating right fist 4x glowing fiery dark-crimson with red-black arcs!
        // Stage 3 (Active Slam): Rockets straight downward driving giant flaming fist into asphalt!
        // Stage 4 (0.4s Cold Hold): Snaps fist back to 1.0x, rises upright out of steam & briefly taps cap brim!
        const stg = anim.colossusStage;
        if (stg === 1 || stg === 2) {
          hipY = 1.24;
          hipRotX = 0.24;
          torsoRotY = -0.58;
          headRotY = 0.48;
          squashY = 1.18;
          lULX = 1.15;
          lLLX = -1.68;
          rULX = 1.08;
          rLLX = -1.62;
          rUAX = 2.95;
          rLAX = 0.16;
          lUAX = -0.45;
          fistScaleOverride = 4.2;
          showVectorFlame = true;
          showVectorCrimsonFist = true;
          showVectorFistArcs = true;
        } else if (stg === 3) {
          hipRotX = -0.74;
          squashY = 1.24;
          rUAX = 1.82;
          rLAX = 0.02;
          lUAX = -0.92;
          fistScaleOverride = 4.4;
          showVectorFlame = true;
          showVectorCrimsonFist = true;
          showVectorFistArcs = true;
        } else {
          // Phase C Cold Hold (0.4s): Snaps fist cleanly to 1.0x, rises out of steam & taps cap brim!
          const tapPhase = phaseT > 0.35;
          hipY = tapPhase ? 0.9 : 0.48;
          hipRotX = tapPhase ? -0.04 : -0.58;
          torsoRotY = tapPhase ? -0.14 : 0.65;
          headRotX = 0;
          lULX = tapPhase ? 0.18 : 1.18;
          lLLX = tapPhase ? -0.32 : -1.62;
          rULX = tapPhase ? -0.14 : -0.72;
          rLLX = tapPhase ? -0.28 : -1.35;
          lUAX = tapPhase ? 2.18 : -0.92;
          lUAZ = tapPhase ? 0.34 : 0.25;
          lLAX = tapPhase ? 1.48 : 0.35;
          rUAX = tapPhase ? 0.14 : 1.24;
          rLAX = tapPhase ? 0.35 : 0.05;
          fistScaleOverride = 1.0;
        }
      }
    }

    // 2.8s DRAMATIC KO CINEMATIC POSE OVERRIDES
    if (anim.dramaticBeat > 0) {
      const db = anim.dramaticBeat;
      const dp = anim.dramaticProgress;
      blendRate = 0.52;
      if (heroId === 'titan') {
        const tVar = anim.dramaticVariant ?? 1;
        if (tVar === 2) {
          // FINISHER 2 — TECTONIC ROAD FLIP (aligned strictly with -Z forward!):
          if (db === 1) {
            hipY = 0.44;
            hipRotX = -0.54;
            torsoRotX = -0.22;
            headRotX = 0;
            lULX = 1.15;
            lLLX = -1.65;
            rULX = 1.08;
            rLLX = -1.62;
            lUAX = 1.25;
            lLAX = 0.08;
            rUAX = 1.25;
            rLAX = 0.08;
            capeBoost = 1.6;
          } else if (db === 2) {
            hipY = 1.05;
            hipRotX = 0.18;
            lULX = 0.58;
            lLLX = -1.05;
            rULX = -0.36;
            rLLX = -0.58;
            lUAX = 2.78;
            rUAX = 2.78;
            lLAX = 0.16;
            rLAX = 0.16;
            capeBoost = 2.5;
          } else {
            hipY = 0.62;
            hipRotX = -0.64;
            lUAX = 1.32;
            rUAX = 1.32;
            lLAX = 0.04;
            rLAX = 0.04;
            capeBoost = 2.8;
          }
        } else if (tVar === 3) {
          // FINISHER 3 — OMNI-DIRECTIONAL BLITZ:
          if (db === 1) {
            hipY = 0.84;
            hipRotX = -0.24;
            lUAX = -0.22;
            rUAX = -0.22;
            capeBoost = 1.5;
          } else if (db === 2) {
            hipY = 0.82;
            hipRotX = -0.38;
            torsoRotY = Math.sin(t * 36) * 0.9;
            rUAX = 1.64;
            lUAX = -0.95;
            capeBoost = 2.3;
          } else {
            hipY = 0.64;
            hipRotX = -0.54;
            torsoRotY = 0.85;
            rUAX = 1.56;
            rLAX = 0.02;
            lUAX = -0.95;
            capeBoost = 2.8;
          }
        } else {
          // FINISHER 1 — APEX STRAIGHT STRIKE:
          if (db === 1) {
            hipY = 0.68;
            hipRotX = -0.16;
            torsoRotY = -1.16;
            headRotY = 1.08;
            headRotX = 0;
            lULX = 0.72;
            lLLX = -1.18;
            rULX = -0.48;
            rLLX = -0.88;
            rUAX = -1.18;
            rLAX = 1.52;
            lUAX = -0.06;
            lLAX = 0.16;
            capeBoost = 1.4 + dp * 0.6;
          } else if (db === 2) {
            hipY = 0.72;
            hipZ = -0.38;
            hipRotX = -0.26;
            torsoRotY = 0.78;
            headRotY = -0.68;
            rUAX = 1.66;
            rLAX = 0.02;
            lUAX = -0.88;
            capeBoost = 2.4;
          } else {
            hipY = 0.76;
            hipZ = -0.65;
            hipRotX = -0.36;
            torsoRotY = 0.96;
            headRotY = -0.82;
            rUAX = 1.7;
            rLAX = 0.02;
            lUAX = -1.05;
            capeBoost = 2.8;
          }
        }
      } else if (heroId === 'solaris') {
        const sVar = anim.dramaticVariant ?? 1;
        if (sVar === 2) {
          // FINISHER 2 — GOLDEN WYRM FIST:
          // Beat 1: Coils right fist back -> Beat 2: Rockets forward right fist spearheading ahead -> Beat 3: Hovers calmly right fist raised skyward!
          if (db === 1) {
            hipY = 0.88;
            torsoRotY = -1.18;
            headRotY = 1.05;
            rUAX = -1.15;
            rLAX = 1.5;
            lUAX = 0.92;
            lLAX = 0.65;
          } else if (db === 2) {
            hipRotX = -1.18;
            headRotX = 0.88;
            rUAX = 2.86;
            rLAX = 0.04;
            rLAScaleY = 1.25;
            lUAX = -0.75;
            lULX = -0.25;
            rULX = -0.15;
          } else {
            hipY = 0.98;
            hipRotX = -0.04;
            torsoRotY = 0.22;
            headRotY = -0.18;
            rUAX = 2.98;
            rLAX = 0.05;
            lUAX = -0.12;
            lUAZ = 0.18;
          }
        } else if (sVar === 3) {
          // FINISHER 3 — GIANT SKY STAR ORB:
          // Beat 1–2: Raises both open palms straight toward sky charging giant 12-unit azure orb -> Beat 3: Presses both palms downward!
          if (db === 1 || db === 2) {
            hipY = 0.98;
            hipRotX = 0.06;
            headRotX = -0.24;
            lULX = 0.22;
            lLLX = -0.45;
            rULX = -0.14;
            rLLX = -0.28;
            lUAX = 2.92;
            lUAZ = 0.28;
            lLAX = 0.1;
            rUAX = 2.92;
            rUAZ = -0.28;
            rLAX = 0.1;
          } else {
            hipY = 0.92;
            hipRotX = -0.32;
            headRotX = 0.24;
            lUAX = 0.95;
            lUAZ = 0.18;
            lLAX = 0.05;
            rUAX = 0.95;
            rUAZ = -0.18;
            rLAX = 0.05;
          }
        } else {
          // FINISHER 1 — SOLAR HYPERBEAM:
          if (db === 1) {
            hipY = 0.96;
            hipRotX = -0.12;
            headRotX = 0.35;
            lULX = 0.24;
            lLLX = -0.58;
            rULX = -0.12;
            rLLX = -0.22;
            lUAX = 1.02;
            lUAZ = 0.48;
            lLAX = 1.44;
            lLAY = -0.72;
            rUAX = 1.02;
            rUAZ = -0.48;
            rLAX = 1.44;
            rLAY = 0.72;
          } else if (db === 2) {
            const vib = Math.sin(t * 58) * 0.04;
            hipY = 0.94;
            hipRotX = -0.2;
            torsoRotX = -0.14 + vib;
            headRotX = 0.32;
            lUAX = 1.18 + vib;
            lUAZ = 0.34;
            lLAX = 1.12;
            rUAX = 1.18 - vib;
            rUAZ = -0.34;
            rLAX = 1.12;
          } else {
            const vib = Math.sin(t * 74) * 0.05;
            hipY = 0.96;
            hipRotX = -0.38;
            torsoRotX = -0.32 + vib;
            headRotX = 0.34;
            lUAX = 0.92 + vib;
            lUAZ = 0.22;
            lLAX = 0.04;
            rUAX = 0.92 - vib;
            rUAZ = -0.22;
            rLAX = 0.04;
          }
        }
      } else if (heroId === 'kaze') {
        const kVar = anim.dramaticVariant ?? 1;
        if (kVar === 2) {
          // FINISHER 2 — BLAZING TAIL BEAM:
          // Beat 1–2: Crouches low compressing dense dark-crimson & orange orb between both hands (+X forward) -> Beat 3: Fires beam!
          if (db === 1 || db === 2) {
            const vib = Math.sin(t * 72) * 0.04;
            hipY = 0.62 + vib * 0.3;
            hipRotX = -0.26;
            torsoRotX = -0.16 + vib;
            headRotX = 0;
            lULX = 0.78;
            lLLX = -1.32;
            rULX = 0.78;
            rLLX = -1.32;
            lUAX = 1.26 + vib;
            lUAZ = 0.34;
            lLAX = 0.72;
            rUAX = 1.26 - vib;
            rUAZ = -0.34;
            rLAX = 0.72;
            capeBoost = 2.4;
          } else {
            hipY = 0.72;
            hipRotX = -0.34;
            lUAX = 1.58;
            lUAZ = 0.24;
            lLAX = 0.04;
            rUAX = 1.58;
            rUAZ = -0.24;
            rLAX = 0.04;
            capeBoost = 2.8;
          }
        } else if (kVar === 3) {
          // FINISHER 3 — GRAND DECOY BARRAGE:
          // Beat 1–2: Encircle slow-mo -> Beat 3: Drops overhead holding TWIN oversized spinning cyan spheres in BOTH hands!
          if (db === 1 || db === 2) {
            hipY = 0.8;
            hipRotX = -0.28;
            lUAX = -0.95;
            rUAX = -0.95;
            capeBoost = 1.8;
          } else {
            hipY = dp < 0.28 ? 0.96 : 0.62;
            hipRotX = dp < 0.28 ? -0.68 : -0.44;
            lUAX = dp < 0.28 ? 1.52 : 1.18;
            lUAZ = 0.28;
            lLAX = 0.08;
            rUAX = dp < 0.28 ? 1.52 : 1.18;
            rUAZ = -0.28;
            rLAX = 0.08;
            showOverheadVortex = dp < 0.35;
            overheadVortexScale = 1.85;
            showLeftHandVortex = dp < 0.35;
            leftHandVortexScale = 1.85;
            capeBoost = 2.6;
          }
        } else {
          // FINISHER 1 — CLONE JUGGLE & MEGA VORTEX:
          if (db === 1) {
            hipY = 0.78;
            hipRotX = -0.24;
            lULX = 0.62;
            lLLX = -1.08;
            rULX = -0.42;
            rLLX = -0.78;
            lUAX = 0.78;
            rUAX = -0.72;
            capeBoost = 1.4;
          } else if (db === 2) {
            // Dives straight down holding 4x oversized spinning 4-blade cyan vortex!
            hipY = 1.05;
            hipRotX = -0.76;
            headRotX = 0.45;
            lULX = -0.35;
            lLLX = -0.68;
            rULX = 0.32;
            rLLX = -0.78;
            rUAX = 2.86;
            rLAX = 0.08;
            lUAX = 2.24;
            lUAZ = 0.36;
            lLAX = 0.56;
            showOverheadVortex = true;
            overheadVortexScale = 3.6 + dp * 1.1;
            capeBoost = 2.2;
          } else {
            hipY = 0.64;
            hipRotX = -0.44;
            torsoRotY = 0.76;
            rUAX = 1.44;
            rLAX = 0.06;
            lUAX = -0.92;
            capeBoost = 2.4;
          }
        }
      } else if (heroId === 'aether') {
        const aVar = anim.dramaticVariant ?? 1;
        if (aVar === 2) {
          // FINISHER 2 — DUAL PRISM CONVERGENCE:
          // Beat 1: Levitates spreading both arms wide with twin crimson/azure orbs -> Beat 2: Merges -> Beat 3: Fires both downward!
          if (db === 1) {
            hipY = 1.08;
            headRotX = 0;
            lUAX = 1.38;
            lUAZ = 1.15;
            lLAX = 0.12;
            rUAX = 1.38;
            rUAZ = -1.15;
            rLAX = 0.12;
            showAetherRed = true;
            showAetherBlue = true;
            aetherOrbScale = 1.0 + dp * 0.9;
          } else if (db === 2) {
            hipY = 1.12;
            lUAX = 1.54;
            lUAZ = 0.32;
            lLAX = 0.12;
            rUAX = 1.54;
            rUAZ = -0.32;
            rLAX = 0.12;
            showAetherViolet = true;
            aetherOrbScale = 1.8 + dp * 1.4;
          } else {
            hipY = 1.04;
            hipRotX = -0.22;
            lUAX = 1.12;
            rUAX = 1.12;
            lLAX = 0.04;
            rLAX = 0.04;
            showAetherViolet = dp < 0.3;
            aetherOrbScale = 2.6;
          }
        } else if (aVar === 3) {
          // FINISHER 3 — ZERO-POINT COLLAPSE:
          // Beat 1–2: Raises right palm calmly toward sky lifting villain, cars & 14 slabs -> Beat 3: Casual downward finger snap!
          lUAX = -0.14;
          lUAZ = 0.24;
          lLAX = 0.78;
          if (db === 1 || db === 2) {
            hipY = 0.98;
            headRotX = -0.14;
            rUAX = 2.86;
            rLAX = 0.12;
            showAetherBlue = true;
            aetherOrbScale = 0.9 + dp * 0.8;
          } else {
            hipY = 0.94;
            headRotX = 0.08;
            rUAX = 1.08;
            rLAX = 0.14;
            showAetherCrossedFingers = true;
          }
        } else {
          // FINISHER 1 — STARFIELD SANCTUM:
          // Beat 1: Crosses two fingers calmly in front of glowing cyan eyes -> Beat 2: 5 rapid strikes -> Beat 3: Point-blank violet flick!
          if (db === 1) {
            hipY = 0.94;
            torsoRotY = 0.22;
            headRotY = -0.18;
            headRotX = 0;
            rUAX = 1.48;
            rUAZ = -0.24;
            rLAX = 1.38;
            lUAX = -0.14;
            lUAZ = 0.24;
            lLAX = 0.78;
            showAetherCrossedFingers = true;
            showAetherEyeFlare = true;
          } else if (db === 2) {
            hipY = 0.96;
            hipRotX = -0.22;
            torsoRotY = Math.sin(t * 24) * 0.72;
            rUAX = 1.62;
            rLAX = 0.06;
            lUAX = -0.14;
            lUAZ = 0.24;
            lLAX = 0.78;
          } else {
            hipY = 0.94;
            torsoRotX = -0.1;
            rUAX = 1.64;
            rLAX = 0.04;
            lUAX = -0.14;
            lUAZ = 0.24;
            lLAX = 0.78;
            showAetherCrossedFingers = true;
            showAetherViolet = dp < 0.35;
            aetherOrbScale = 1.6 + dp * 3.0;
          }
        }
      } else if (heroId === 'kensai') {
        const kVar = anim.dramaticVariant ?? 1;
        showKensaiFlames = true;
        showKensaiPhantoms = kVar === 1;
        if (kVar === 2) {
          // FINISHER 2 — EMERALD TORNADO SLASH:
          if (db === 1) {
            hipY = 0.82;
            lUAX = 1.52;
            lUAZ = 1.36;
            rUAX = 1.52;
            rUAZ = -1.36;
            lLAX = 0.05;
            rLAX = 0.05;
          } else if (db === 2) {
            hipY = 1.05;
            hipRotX = -0.22;
            lUAX = 2.65;
            lUAZ = 0.65;
            rUAX = 2.65;
            rUAZ = -0.65;
          } else {
            hipY = 0.68;
            hipRotX = -0.58;
            lUAX = 1.48;
            lUAZ = 1.38;
            rUAX = 1.48;
            rUAZ = -1.38;
          }
        } else if (kVar === 3) {
          // FINISHER 3 — TRI-BLADE CROSS CLEAVE:
          if (db === 1) {
            hipY = 0.78;
            hipRotX = -0.38;
            lUAX = -0.95;
            rUAX = -0.95;
          } else if (db === 2) {
            hipY = 0.56;
            hipRotX = -0.44;
            headRotX = 0;
            lULX = 1.04;
            lLLX = -1.56;
            rULX = -0.62;
            rLLX = -1.26;
            lUAX = 1.24;
            lUAZ = 0.62;
            lLAX = 1.32;
            rUAX = 1.24;
            rUAZ = -0.62;
            rLAX = 1.32;
          } else {
            hipY = 0.76;
            hipZ = -0.78;
            hipRotX = -0.42;
            lUAX = 1.56;
            lUAZ = 1.42;
            lLAX = 0.04;
            rUAX = 1.56;
            rUAZ = -1.42;
            rLAX = 0.04;
          }
        } else {
          // FINISHER 1 — NINE-BLADE PHANTOM:
          if (db === 1) {
            hipY = 0.78;
            hipRotX = -0.16;
            torsoRotY = -0.28;
            headRotY = 0.24;
            headRotX = 0;
            lULX = 0.44;
            lLLX = -0.82;
            rULX = -0.32;
            rLLX = -0.68;
            lUAX = 1.32;
            lUAZ = 1.08;
            lLAX = 0.24;
            rUAX = 1.32;
            rUAZ = -1.08;
            rLAX = 0.24;
          } else if (db === 2) {
            hipY = 0.7;
            hipRotX = -0.48;
            lUAX = 1.44;
            lUAZ = 1.36;
            lLAX = 0.04;
            rUAX = 1.44;
            rUAZ = -1.36;
            rLAX = 0.04;
          } else {
            hipY = 0.88;
            hipRotX = -0.05;
            torsoRotY = 0.22;
            headRotY = -0.18;
            headRotX = 0;
            lUAX = -0.3;
            lUAZ = 0.42;
            lLAX = 0.34;
            rUAX = -0.3;
            rUAZ = -0.42;
            rLAX = 0.34;
          }
        }
      } else {
        const vVar = anim.dramaticVariant ?? 1;
        if (vVar === 2) {
          // FINISHER 2 — FLAME METEOR GATLING:
          if (db === 1) {
            hipY = 0.78;
            hipRotX = -0.14;
            lUAX = 1.24;
            rUAX = 1.24;
            lLAX = 1.18;
            rLAX = 1.18;
            showVectorFlame = true;
            showVectorFistArcs = true;
          } else if (db === 2) {
            const vib = Math.sin(t * 96) * 0.28;
            hipY = 0.72;
            hipRotX = -0.28;
            torsoRotY = vib * 2.2;
            lUAX = 1.56 + vib * 2.4;
            rUAX = 1.56 - vib * 2.4;
            lLAX = 0.04;
            rLAX = 0.04;
            lLAScaleY = 1.8 + Math.abs(vib) * 2.5;
            rLAScaleY = 1.8 + Math.abs(vib) * 2.5;
            showVectorVolley = true;
            showVectorFlame = true;
            showVectorFistArcs = true;
          } else {
            hipY = 0.7;
            hipZ = -0.82;
            hipRotX = -0.42;
            lUAX = 1.66;
            rUAX = 1.66;
            lLAX = 0.02;
            rLAX = 0.02;
            lLAScaleY = 2.6;
            rLAScaleY = 2.6;
            showVectorFlame = true;
          }
        } else if (vVar === 3) {
          // FINISHER 3 — WHITE STORM LIGHTNING STAMP:
          if (db === 1) {
            hipY = 1.05 + Math.sin(t * 14) * 0.14;
            hipRotX = -0.12;
            lULX = 0.85;
            lLLX = -1.35;
            rULX = -0.35;
            rLLX = -0.65;
            lUAX = 2.25;
            rUAX = 2.25;
          } else if (db === 2) {
            hipY = 1.04;
            hipRotX = 0.14;
            rUAX = 2.95;
            rLAX = 0.08;
            lUAX = 1.45;
            showVectorFistArcs = true;
          } else {
            hipY = dp < 0.28 ? 0.98 : 0.62;
            hipRotX = dp < 0.28 ? -0.72 : -0.38;
            rUAX = 1.42;
            rLAX = 0.04;
            lUAX = -0.85;
          }
        } else {
          // FINISHER 1 — GIANT SKY FIST (8x dark-crimson/black glowing giant fist with red lightning arcs!):
          if (db === 1) {
            hipY = 1.08;
            hipRotX = 0.12;
            lULX = 0.95;
            lLLX = -1.45;
            rULX = -0.32;
            rLLX = -0.62;
            rUAX = 2.75;
            rLAX = 0.18;
            lUAX = -0.45;
            fistScaleOverride = 1.4 + dp * 1.6;
          } else if (db === 2) {
            hipY = 1.05;
            hipRotX = 0.18;
            torsoRotY = -0.45;
            lULX = 1.15;
            lLLX = -1.65;
            rULX = 1.05;
            rLLX = -1.55;
            rUAX = 2.88;
            rLAX = 0.15;
            lUAX = 0.72;
            lUAZ = 0.45;
            fistScaleOverride = THREE.MathUtils.lerp(3.0, 8.0, dp);
            showVectorCrimsonFist = true;
            showVectorFlame = true;
            showVectorFistArcs = true;
          } else {
            hipY = dp < 0.28 ? 0.95 : 0.52;
            hipRotX = dp < 0.28 ? -0.62 : -0.48;
            torsoRotY = 0.58;
            rUAX = dp < 0.28 ? 1.85 : 1.25;
            rLAX = 0.04;
            lUAX = -0.95;
            fistScaleOverride = dp < 0.55 ? 8.0 : THREE.MathUtils.lerp(8.0, 2.5, (dp - 0.55) / 0.45);
            showVectorCrimsonFist = dp < 0.85;
            showVectorFlame = dp < 0.65;
            showVectorFistArcs = dp < 0.7;
          }
        }
      }
    }

    // 5.0-SECOND 3-SHOT CINEMATIC HERO INTRO ENTRY POSES
    let hideAetherVisorInIntro = false;
    if (anim.introShot && anim.introShot > 0) {
      const it = anim.introTime ?? 0;
      blendRate = 0.24;
      if (heroId === 'titan') {
        // Shot 1 (0–1.6s): Stands calmly in rainy intersection while wide cape billows briskly behind his back (+Z)
        // Shot 2 (1.6–3.4s): Upright centered front close-up; Shadow Veil lowers across upper forehead as he adjusts his right crimson glove in front of chest!
        // Shot 3 (3.4–5.0s): Drops arms relaxed & clenches right fist at his side releasing white air-pressure ring!
        hipY = 0.93;
        hipRotX = 0;
        lULX = 0.04;
        rULX = -0.05;
        lLLX = -0.06;
        rLLX = -0.06;
        capeBoost = it < 1.6 ? 2.1 : it < 3.4 ? 1.4 : 2.5;
        showIntroTitanShadow = it >= 1.6;
        if (it < 1.6) {
          torsoRotY = 0;
          headRotY = 0;
          headRotX = 0;
          lUAX = -0.04;
          lUAZ = 0.1;
          lLAX = 0.12;
          rUAX = -0.04;
          rUAZ = -0.1;
          rLAX = 0.12;
        } else if (it < 3.4) {
          // Adjusts right crimson gauntlet IN FRONT of chest (-Z) with left hand while head stays upright!
          const adjPull = Math.sin(THREE.MathUtils.clamp((it - 1.9) / 1.1, 0, 1) * Math.PI);
          torsoRotY = 0.16;
          headRotY = -0.12;
          headRotX = 0;
          rUAX = 0.78;
          rUAZ = -0.24;
          rLAX = 1.14;
          rLAY = 0.34;
          lUAX = 0.88 + adjPull * 0.18;
          lUAZ = 0.38;
          lLAX = 1.24;
          lLAY = -0.48;
        } else {
          // Drops arms relaxed & clenches right fist firmly at his side!
          const clench = Math.sin(Math.min(1, (it - 3.4) / 0.35) * Math.PI);
          torsoRotY = -0.1;
          headRotY = 0.08;
          headRotX = 0;
          lUAX = -0.04;
          lUAZ = 0.12;
          lLAX = 0.16;
          rUAX = -0.18 - clench * 0.16;
          rUAZ = -0.18;
          rLAX = 0.36 + clench * 0.24;
        }
      } else if (heroId === 'solaris') {
        // Shot 1 (0–1.5s): Golden streak descending from clouds
        // Shot 2 (1.5–3.4s): Hovers 2.2u above wet street with arms crossed tightly IN FRONT of chest (+X), one knee bent, upright head!
        // Shot 3 (3.4–5.0s): Touches down lightly into iconic martial-arts guard stance (left arm extended forward, right fist chambered near ribs)!
        if (it < 1.5) {
          hipY = 0.96;
          hipRotX = -0.28;
          headRotX = 0;
          lUAX = -0.55;
          rUAX = -0.55;
          lLAX = 0.18;
          rLAX = 0.18;
          showIntroSolarisArcs = true;
        } else if (it < 3.4) {
          hipY = 0.96;
          hipRotX = -0.04;
          torsoRotY = 0.08;
          headRotX = 0;
          headRotY = -0.06;
          lULX = 0.34;
          lLLX = -0.72;
          rULX = -0.14;
          rLLX = -0.22;
          lUAX = 1.08;
          lUAZ = 0.52;
          lLAX = 1.48;
          lLAY = -0.76;
          rUAX = 1.08;
          rUAZ = -0.52;
          rLAX = 1.48;
          rLAY = 0.76;
          showIntroSolarisArcs = true;
        } else {
          hipY = 0.86;
          torsoRotY = 0.34;
          headRotY = -0.3;
          headRotX = 0;
          lULX = 0.34;
          lLLX = -0.58;
          rULX = -0.24;
          rLLX = -0.44;
          lUAX = 1.28;
          lUAZ = 0.18;
          lLAX = 0.42;
          rUAX = 0.48;
          rUAZ = -0.22;
          rLAX = 1.42;
          showIntroSolarisArcs = it < 3.95;
        }
      } else if (heroId === 'kaze') {
        // Shot 1 (0–1.5s): Agile mid-air rooftop somersault with back headband ribbons trailing
        // Shot 2 (1.5–3.4s): Deep one-knee crouch inside white smoke cloud -> rises holding blinding spinning cyan vortex in raised right palm (+X forward, upright head!)
        // Shot 3 (3.4–5.0s): Low forward-leaning shinobi stance after twin decoys vanish in smoke puffs!
        capeBoost = 1.75;
        if (it < 1.5) {
          const flipT = it / 1.5;
          directFlip = true;
          hipY = 0.92;
          hipRotX = -flipT * Math.PI * 2;
          lULX = 1.05;
          lLLX = -1.68;
          rULX = 0.95;
          rLLX = -1.62;
          lUAX = 0.85;
          rUAX = 0.85;
          lLAX = 0.85;
          rLAX = 0.85;
        } else if (it < 2.1) {
          // Deep one-knee landing crouch inside white smoke cloud
          hipY = 0.52;
          hipRotX = -0.34;
          torsoRotY = -0.18;
          headRotX = 0;
          lULX = 1.18;
          lLLX = -1.65;
          rULX = -0.55;
          rLLX = -1.42;
          rUAX = 1.24;
          rLAX = 0.24;
          lUAX = -0.78;
          lUAZ = 0.3;
          lLAX = 0.34;
        } else if (it < 3.4) {
          // Rises holding a blinding spinning cyan energy vortex sphere in his raised right palm IN FRONT (-Z)!
          hipY = 0.9;
          hipRotX = -0.04;
          torsoRotY = 0.22;
          headRotY = -0.18;
          headRotX = 0;
          lULX = 0.16;
          lLLX = -0.3;
          rULX = -0.14;
          rLLX = -0.24;
          lUAX = -0.18;
          lUAZ = 0.22;
          lLAX = 0.32;
          rUAX = 1.48;
          rUAZ = -0.1;
          rLAX = 0.36;
          showOverheadVortex = true;
          overheadVortexScale = 0.82 + Math.sin(t * 28) * 0.09;
        } else {
          // Low forward-leaning shinobi ready stance!
          hipY = 0.76;
          hipRotX = -0.26;
          torsoRotY = -0.18;
          headRotY = 0.16;
          headRotX = 0;
          lULX = 0.6;
          lLLX = -1.04;
          rULX = -0.44;
          rLLX = -0.82;
          lUAX = -0.88;
          lUAZ = 0.24;
          lLAX = 0.28;
          rUAX = 0.62;
          rUAZ = -0.18;
          rLAX = 0.92;
        }
      } else if (heroId === 'vector') {
        // Shot 1 (0–1.5s): Swinging cleanly on stretched elastic right arm anchored to glowing streetlamp (+X forward!)
        // Shot 2 (1.5–3.4s): Wide crouched landing with right fist pressed onto cracking wet asphalt, upright head, shoulder steam & crimson-black boot sparks!
        // Shot 3 (3.4–5.0s): Stands upright, presses left hand onto front cap brim over wide grin, then bumps both fists together in fiery orange-red sparks!
        if (it < 1.5) {
          hipY = 0.94;
          hipRotX = -0.42;
          headRotX = 0;
          lULX = 0.62;
          lLLX = -1.1;
          rULX = -0.36;
          rLLX = -0.68;
          rUAX = 2.82;
          rUAZ = -0.2;
          rLAX = 0.05;
          lUAX = -0.52;
          lUAZ = 0.42;
          lLAX = 0.32;
        } else if (it < 3.4) {
          // Wide grounded one-fist crouch pressing right fist firmly onto cracking wet asphalt (upright head!)
          hipY = 0.54;
          hipRotX = -0.42;
          torsoRotX = -0.18;
          torsoRotY = 0.2;
          headRotX = 0;
          headRotY = -0.16;
          lULX = 1.06;
          lULZ = 0.36;
          lLLX = -1.54;
          rULX = 0.94;
          rULZ = -0.36;
          rLLX = -1.46;
          rUAX = 1.38;
          rUAZ = -0.1;
          rLAX = 0.12;
          lUAX = -0.78;
          lUAZ = 0.4;
          lLAX = 0.62;
          showVectorFistArcs = true;
        } else if (it < 4.05) {
          // Stands upright & presses left hand confidently onto the front brim of his aviator cap!
          hipY = 0.9;
          hipRotX = -0.04;
          torsoRotY = -0.14;
          headRotX = 0;
          headRotY = 0.12;
          lULX = 0.16;
          lULZ = 0.18;
          lLLX = -0.3;
          rULX = 0.16;
          rULZ = -0.18;
          rLLX = -0.3;
          lUAX = 2.22;
          lUAZ = 0.34;
          lLAX = 1.54;
          rUAX = -0.12;
          rUAZ = -0.2;
          rLAX = 0.32;
        } else {
          // Bumps both fists together IN FRONT (-Z) in a burst of fiery orange-red sparks!
          const bumpWave = Math.sin(Math.min(1, (it - 4.05) / 0.38) * Math.PI);
          hipY = 0.86;
          hipRotX = -0.06;
          torsoRotX = -0.08;
          torsoRotY = 0;
          headRotX = 0;
          lULX = 0.24;
          lULZ = 0.24;
          lLLX = -0.44;
          rULX = 0.24;
          rULZ = -0.24;
          rLLX = -0.44;
          lUAX = 1.24;
          lUAZ = 0.46 + bumpWave * 0.16;
          lLAX = 1.22;
          rUAX = 1.24;
          rUAZ = -0.46 - bumpWave * 0.16;
          rLAX = 1.22;
          showVectorFistArcs = it < 4.65;
          showVectorFlame = it < 4.6;
        }
      } else if (heroId === 'aether') {
        // Shot 1 (0–1.7s): Calm slow walk down rainy avenue, left hand at hip while 64 raindrops freeze mid-air!
        // Shot 2 (1.7–3.5s): Lifts right hand (+X forward!) triggering setVisor(false) revealing blazing neon-cyan eyes + horizontal flare!
        // Shot 3 (3.5–5.0s): Restores visor & calmly raises two crossed fingers forward (+X) releasing all 64 frozen raindrops!
        hipY = 0.93;
        headRotX = 0;
        lUAX = -0.14;
        lUAZ = 0.24;
        lLAX = 0.78;
        if (it < 1.7) {
          const wCycle = Math.sin(it * 4.4);
          torsoRotY = wCycle * 0.08;
          lULX = wCycle * 0.34;
          rULX = -wCycle * 0.34;
          lLLX = -Math.max(0.06, wCycle * 0.32 + 0.14);
          rLLX = -Math.max(0.06, -wCycle * 0.32 + 0.14);
          rUAX = -wCycle * 0.18;
          rUAZ = -0.14;
          rLAX = 0.26;
        } else if (it < 3.5) {
          torsoRotY = 0.14;
          headRotY = -0.12;
          lULX = 0.06;
          rULX = -0.06;
          lLLX = -0.1;
          rLLX = -0.1;
          rUAX = 2.04;
          rUAZ = -0.28;
          rLAX = 1.48;
          tiltAetherVisor = true;
          hideAetherVisorInIntro = it >= 2.0;
          showAetherEyeFlare = it >= 2.0;
        } else {
          torsoRotY = 0.18;
          headRotY = -0.15;
          lULX = 0.06;
          rULX = -0.06;
          lLLX = -0.1;
          rLLX = -0.1;
          rUAX = 1.48;
          rUAZ = -0.22;
          rLAX = 1.24;
          showAetherCrossedFingers = true;
        }
      } else if (heroId === 'kensai') {
        // Shot 1 (0–1.6s): Rim-lit silhouette beneath streetlamp, calm hand near right-hip scabbards, upright head!
        // Shot 2 (1.6–3.5s): Dark headband locks on, pearl-hilted third sword locks horizontally, both hands draw curved twin swords forward (+X) + green eye glint!
        // Shot 3 (3.5–5.0s): Snaps both curved arm swords wide outward igniting bright emerald flames along all 3 blades!
        hipY = 0.87;
        headRotX = 0;
        lULX = 0.22;
        lLLX = -0.36;
        rULX = -0.18;
        rLLX = -0.32;
        if (it < 1.6) {
          torsoRotY = -0.48;
          headRotY = 0.42;
          lUAX = -0.16;
          lUAZ = 0.22;
          lLAX = 0.42;
          rUAX = 0.26;
          rUAZ = -0.26;
          rLAX = 0.95;
        } else if (it < 3.5) {
          const drawT = THREE.MathUtils.clamp((it - 1.85) / 1.15, 0, 1);
          torsoRotY = THREE.MathUtils.lerp(-0.46, -0.16, drawT);
          headRotY = THREE.MathUtils.lerp(0.4, 0.14, drawT);
          lUAX = THREE.MathUtils.lerp(-0.18, 1.16, drawT);
          lUAZ = THREE.MathUtils.lerp(0.24, 0.64, drawT);
          lLAX = THREE.MathUtils.lerp(0.95, 0.26, drawT);
          rUAX = THREE.MathUtils.lerp(0.28, 1.22, drawT);
          rUAZ = THREE.MathUtils.lerp(-0.28, -0.64, drawT);
          rLAX = THREE.MathUtils.lerp(1.05, 0.24, drawT);
          showIntroKensaiBand = true;
          showKensaiFlames = it >= 2.85;
        } else {
          // Snaps both arm blades wide outward igniting emerald flame trails along all 3 curved blades!
          torsoRotY = -0.12;
          headRotY = 0.1;
          lUAX = 1.32;
          lUAZ = 1.24;
          lLAX = 0.12;
          rUAX = 1.32;
          rUAZ = -1.24;
          rLAX = 0.12;
          showIntroKensaiBand = true;
          showKensaiFlames = true;
        }
      }
    }

    // =========================================================================
    // 3D VICTORY POSE CHOREOGRAPHY (All 6 Heroes — Unique Animated Signature Poses!)
    // =========================================================================
    if (anim.victoryPoseActive) {
      const vt = Math.max(0, anim.victoryPoseElapsed ?? 0);
      const settle = THREE.MathUtils.clamp((vt - 0.85) / 0.45, 0, 1);
      const smoothSettle = settle * settle * (3 - 2 * settle);
      const breathe = Math.sin(t * 2.8) * 0.025;
      blendRate = 0.22;
      capeBoost = 1.85;
      hipZ = 0;

      if (heroId === 'titan') {
        // SAITAMA: Calmly dusts off left shoulder with right red glove -> settles into nonchalant heroic hand-on-hip cape-billow stance!
        hipY = 0.93 + breathe * 0.6;
        hipRotX = 0;
        hipRotY = THREE.MathUtils.lerp(0.18, -0.22, smoothSettle);
        torsoRotX = -0.04;
        torsoRotY = THREE.MathUtils.lerp(-0.18, 0.22, smoothSettle);
        headRotY = THREE.MathUtils.lerp(0.08, -0.08, smoothSettle);
        headRotX = vt > 1.5 && vt < 2.2 ? Math.sin((vt - 1.5) * Math.PI * 2) * 0.14 : -0.04;
        lULX = 0.08;
        lULZ = 0.14;
        lLLX = -0.08;
        rULX = -0.08;
        rULZ = -0.14;
        rLLX = -0.04;
        // Left hand proudly on hip
        lUAX = -0.18;
        lUAZ = 0.56;
        lLAX = 1.18;
        lLAY = -0.58;
        if (vt < 1.1) {
          // Brushing shoulder off casually twice
          const brush = Math.sin(vt * 12.5) * 0.28;
          rUAX = 1.25 + brush * 0.4;
          rUAZ = 0.52 + brush * 0.35;
          rLAX = 1.52;
          rLAY = 0.45;
        } else {
          // Relaxed heroic right arm / clenched glove resting confidently
          rUAX = -0.08;
          rUAZ = -0.26;
          rLAX = 0.42 + breathe;
          rLAY = 0;
        }
        capeBoost = 2.4;
      } else if (heroId === 'solaris') {
        // GOKU: Golden Super Saiyan flare -> triumphant jump-pump -> iconic right fist raised high skyward!
        const flareHop = vt < 0.85 ? Math.sin((vt / 0.85) * Math.PI) * 0.42 : 0;
        hipY = 0.94 + flareHop + breathe;
        hipRotY = THREE.MathUtils.lerp(0, -0.26, smoothSettle);
        torsoRotX = THREE.MathUtils.lerp(-0.16, 0.08, smoothSettle);
        torsoRotY = THREE.MathUtils.lerp(0, 0.18, smoothSettle);
        headRotX = THREE.MathUtils.lerp(0.12, -0.12, smoothSettle);
        headRotY = THREE.MathUtils.lerp(0, -0.1, smoothSettle);
        lULX = 0.18;
        lULZ = 0.22;
        lLLX = -0.22;
        rULX = -0.14;
        rULZ = -0.22;
        rLLX = -0.14;
        if (vt < 0.75) {
          // Power-up flex crunch!
          lUAX = 0.82;
          lUAZ = 0.65;
          lLAX = 1.38;
          rUAX = 0.82;
          rUAZ = -0.65;
          rLAX = 1.38;
        } else {
          // Right fist raised high skyward, left hand resting proudly on hip!
          rUAX = 2.86 + breathe * 1.4;
          rUAZ = -0.24;
          rLAX = 0.18;
          lUAX = -0.14;
          lUAZ = 0.58;
          lLAX = 1.24;
          lLAY = -0.58;
        }
        showIntroSolarisArcs = true;
      } else if (heroId === 'kaze') {
        // NARUTO: Agile shinobi leap landing -> holds spinning glowing cyan Rasengan high in right palm!
        const hop = vt < 0.7 ? Math.sin((vt / 0.7) * Math.PI) * 0.55 : 0;
        hipY = 0.84 + hop + breathe;
        hipRotX = THREE.MathUtils.lerp(-0.18, -0.06, smoothSettle);
        hipRotY = THREE.MathUtils.lerp(0.55, -0.28, smoothSettle);
        torsoRotY = THREE.MathUtils.lerp(-0.35, 0.24, smoothSettle);
        headRotY = THREE.MathUtils.lerp(0.15, -0.06, smoothSettle);
        headRotX = -0.06;
        lULX = 0.34;
        lULZ = 0.28;
        lLLX = -0.52;
        rULX = -0.24;
        rULZ = -0.26;
        rLLX = -0.34;
        // Left hand planted firmly on hip
        lUAX = -0.18;
        lUAZ = 0.56;
        lLAX = 1.18;
        lLAY = -0.52;
        // Right arm raised triumphantly holding spinning Rasengan sphere!
        rUAX = THREE.MathUtils.lerp(1.35, 2.74, smoothSettle) + breathe;
        rUAZ = -0.22;
        rLAX = THREE.MathUtils.lerp(0.95, 0.22, smoothSettle);
        showOverheadVortex = vt >= 0.45;
        overheadVortexScale = 0.48 + smoothSettle * 0.44;
        showIntroKazeTails = true;
        capeBoost = 2.2;
      } else if (heroId === 'vector') {
        // LUFFY: Adjusts straw hat brim -> flings BOTH fists wide skyward in a joyful Pirate King victory roar!
        const bounce = vt > 0.95 ? Math.abs(Math.sin((vt - 0.95) * 4.2)) * 0.1 : 0;
        hipY = 0.9 + bounce;
        hipRotX = vt < 0.9 ? -0.06 : 0.1;
        torsoRotX = vt < 0.9 ? -0.08 : 0.14;
        headRotX = vt < 0.9 ? 0.08 : -0.18;
        lULX = 0.16;
        lULZ = 0.22;
        lLLX = -0.2;
        rULX = -0.12;
        rULZ = -0.22;
        rLLX = -0.16;
        if (vt < 0.92) {
          // Left hand reaches up to adjust straw hat brim
          lUAX = 2.18;
          lUAZ = 0.26;
          lLAX = 1.38;
          lLAY = -0.45;
          rUAX = -0.25;
          rUAZ = -0.42;
          rLAX = 0.95;
        } else {
          // Both fists flung triumphantly skyward!
          lUAX = 2.72 + Math.sin(t * 5.2) * 0.08;
          lUAZ = 0.52;
          lLAX = 0.22;
          rUAX = 2.72 + Math.cos(t * 5.2) * 0.08;
          rUAZ = -0.52;
          rLAX = 0.22;
        }
      } else if (heroId === 'aether') {
        // GOJO: Serene levitating hover -> lifts blindfold revealing luminous Six Eyes -> Domain hand-sign!
        hipY = 1.28 + Math.sin(t * 2.8) * 0.075;
        hipRotX = 0.06;
        hipRotY = -0.18 + Math.sin(t * 1.4) * 0.08;
        torsoRotY = 0.16;
        headRotY = -0.1;
        headRotX = -0.08;
        // Relaxed floating legs
        lULX = 0.26;
        lULZ = 0.12;
        lLLX = -0.56;
        rULX = -0.1;
        rULZ = -0.1;
        rLLX = -0.26;
        // Left hand casually tucked by hip
        lUAX = -0.12;
        lUAZ = 0.28;
        lLAX = 0.85;
        // Right hand raised in iconic Unlimited Void / Honored One gesture
        if (vt < 0.85) {
          rUAX = 2.05;
          rUAZ = -0.18;
          rLAX = 1.35;
          rLAY = 0.35;
          tiltAetherVisor = true;
        } else {
          rUAX = 2.25 + breathe;
          rUAZ = -0.34;
          rLAX = 0.72;
          rLAY = 0.28;
          hideAetherVisorInIntro = true;
          showAetherEyeFlare = true;
        }
      } else if (heroId === 'kensai') {
        // ZORO: Blistering 360-degree dual-blade flourish -> snaps into stoic crossed-arms / blade-poised swordsman victory stance!
        hipY = 0.92 + breathe * 0.5;
        lULX = 0.18;
        lULZ = 0.22;
        lLLX = -0.22;
        rULX = -0.14;
        rULZ = -0.22;
        rLLX = -0.14;
        showIntroKensaiBand = true;
        if (vt < 0.85) {
          const sp = vt / 0.85;
          directSpin = true;
          hipRotY = sp * Math.PI * 2;
          lUAX = 1.36;
          lUAZ = 1.18;
          lLAX = 0.14;
          rUAX = 1.36;
          rUAZ = -1.18;
          rLAX = 0.14;
          showKensaiFlames = true;
        } else {
          hipRotY = -0.34;
          torsoRotY = 0.28;
          headRotY = -0.22;
          headRotX = -0.04;
          // Iconic crossed-forearm stoic swordsman stance
          lUAX = 0.86;
          lUAZ = 0.44;
          lLAX = 1.46;
          lLAY = -0.78;
          rUAX = 0.86;
          rUAZ = -0.44;
          rLAX = 1.46;
          rLAY = 0.78;
          showKensaiFlames = vt < 1.6;
        }
        capeBoost = 2.1;
      }
    }

    // Apply Joint Interpolation respecting each hero's base hip height & build scale!
    const heightScale = rig.baseHipsScale[1];
    const targetHipY = hipY * heightScale;
    hips.position.y = THREE.MathUtils.lerp(hips.position.y, targetHipY, blendRate);
    hips.position.z = THREE.MathUtils.lerp(hips.position.z, hipZ, blendRate);
    if (directFlip) {
      hips.rotation.x = hipRotX;
    } else {
      hips.rotation.x = THREE.MathUtils.lerp(hips.rotation.x, hipRotX, blendRate);
    }
    if (directSpin) {
      hips.rotation.y = hipRotY;
    } else {
      hips.rotation.y = THREE.MathUtils.lerp(hips.rotation.y, hipRotY, blendRate);
    }
    hips.rotation.z = THREE.MathUtils.lerp(hips.rotation.z, hipRotZ, blendRate);
    hips.scale.set(
      THREE.MathUtils.lerp(hips.scale.x, squashX * rig.baseHipsScale[0], 0.42),
      THREE.MathUtils.lerp(hips.scale.y, squashY * rig.baseHipsScale[1], 0.42),
      THREE.MathUtils.lerp(hips.scale.z, squashZ * rig.baseHipsScale[2], 0.42),
    );

    torso.rotation.x = THREE.MathUtils.lerp(torso.rotation.x, torsoRotX, blendRate);
    torso.rotation.y = THREE.MathUtils.lerp(torso.rotation.y, torsoRotY, blendRate);
    torso.rotation.z = THREE.MathUtils.lerp(torso.rotation.z, torsoRotZ, blendRate);

    head.rotation.x = THREE.MathUtils.lerp(head.rotation.x, headRotX, blendRate);
    head.rotation.y = THREE.MathUtils.lerp(head.rotation.y, headRotY, blendRate);
    head.rotation.z = 0; // Guarantee face is NEVER rolled or upside-down!

    if (
      heroId === 'titan' ||
      heroId === 'solaris' ||
      heroId === 'kaze' ||
      heroId === 'vector' ||
      heroId === 'aether' ||
      heroId === 'kensai'
    ) {
      rig.hairPivot.rotation.set(0, 0, 0);
    } else {
      rig.hairPivot.rotation.x = THREE.MathUtils.lerp(
        rig.hairPivot.rotation.x,
        Math.min(0.28, anim.speed * 0.008) + capeBoost * 0.1,
        0.26,
      );
    }

    lUA.rotation.x = THREE.MathUtils.lerp(lUA.rotation.x, lUAX, blendRate);
    lUA.rotation.y = THREE.MathUtils.lerp(lUA.rotation.y, lUAY, blendRate);
    lUA.rotation.z = THREE.MathUtils.lerp(lUA.rotation.z, lUAZ, blendRate);
    lLA.rotation.x = THREE.MathUtils.lerp(lLA.rotation.x, lLAX, blendRate);
    lLA.rotation.y = THREE.MathUtils.lerp(lLA.rotation.y, lLAY, blendRate);
    lLA.scale.y = THREE.MathUtils.lerp(lLA.scale.y, lLAScaleY, 0.65);

    rUA.rotation.x = THREE.MathUtils.lerp(rUA.rotation.x, rUAX, blendRate);
    rUA.rotation.y = THREE.MathUtils.lerp(rUA.rotation.y, rUAY, blendRate);
    rUA.rotation.z = THREE.MathUtils.lerp(rUA.rotation.z, rUAZ, blendRate);
    rLA.rotation.x = THREE.MathUtils.lerp(rLA.rotation.x, rLAX, blendRate);
    rLA.rotation.y = THREE.MathUtils.lerp(rLA.rotation.y, rLAY, blendRate);
    rLA.scale.y = THREE.MathUtils.lerp(rLA.scale.y, rLAScaleY, 0.65);

    const fistScale = THREE.MathUtils.lerp(
      rig.rFistGroup.scale.x,
      heroId === 'vector' ? fistScaleOverride : 1,
      0.38,
    );
    rig.rFistGroup.scale.set(
      fistScale,
      fistScale / Math.max(1, rLA.scale.y * 0.72),
      fistScale,
    );

    lUL.rotation.x = THREE.MathUtils.lerp(lUL.rotation.x, lULX, blendRate);
    lUL.rotation.z = THREE.MathUtils.lerp(lUL.rotation.z, lULZ, blendRate);
    lLL.rotation.x = THREE.MathUtils.lerp(lLL.rotation.x, lLLX, blendRate);
    lLL.scale.y = THREE.MathUtils.lerp(lLL.scale.y, lLLScaleY, 0.6);

    rUL.rotation.x = THREE.MathUtils.lerp(rUL.rotation.x, rULX, blendRate);
    rUL.rotation.z = THREE.MathUtils.lerp(rUL.rotation.z, rULZ, blendRate);
    rLL.rotation.x = THREE.MathUtils.lerp(rLL.rotation.x, rLLX, blendRate);
    rLL.scale.y = THREE.MathUtils.lerp(rLL.scale.y, rLLScaleY, 0.6);

    // Velocity-Waving 4-Segment Articulated Cape / Scarf:
    // CRITICAL THREE.JS RIGHT-HAND RULE FIX FOR TITAN-ZERO:
    // Hanging segments point along -Y. Rotating around +X by a NEGATIVE angle moves -Y toward +Z (BACKWARD behind shoulders!).
    // Positive rotation.x would swing the cape forward (-Z) through the chest & face!
    const vyAir = anim.grounded ? 0 : anim.velY ?? 0;
    const leapBillow = !anim.grounded
      ? vyAir < -4
        ? 1.55 // Falling fast -> cape billows straight upward behind shoulders!
        : vyAir > 4
          ? 0.72 // Rising super-leap -> cape streams tautly behind!
          : 0.78
      : 0;
    const wind =
      Math.min(1.35, anim.speed * 0.05) + (anim.grounded ? 0.14 : leapBillow) + capeBoost;
    const waveFreq = anim.speed > 14 ? 18 : 13;
    if (heroId === 'titan' || heroId === 'kaze') {
      const seg1Target = -(Math.min(1.36, 0.16 + wind * 0.46) + Math.sin(t * waveFreq) * 0.06);
      const seg2Target = -(Math.min(0.32, 0.05 + wind * 0.09) + Math.sin(t * waveFreq - 1.0) * 0.09);
      const seg3Target = -(Math.min(0.24, 0.03 + wind * 0.06) + Math.sin(t * waveFreq - 2.0) * 0.11);
      const seg4Target = -(Math.min(0.18, 0.02 + wind * 0.04) + Math.sin(t * waveFreq - 3.0) * 0.13);
      if (rig.capeSeg1) {
        rig.capeSeg1.rotation.x = THREE.MathUtils.lerp(rig.capeSeg1.rotation.x, Math.min(-0.08, seg1Target), 0.3);
      }
      if (rig.capeSeg2) {
        rig.capeSeg2.rotation.x = THREE.MathUtils.lerp(rig.capeSeg2.rotation.x, THREE.MathUtils.clamp(seg2Target, -0.45, 0.12), 0.3);
      }
      if (rig.capeSeg3) {
        rig.capeSeg3.rotation.x = THREE.MathUtils.lerp(rig.capeSeg3.rotation.x, THREE.MathUtils.clamp(seg3Target, -0.38, 0.14), 0.3);
      }
      if (rig.capeSeg4) {
        rig.capeSeg4.rotation.x = THREE.MathUtils.lerp(rig.capeSeg4.rotation.x, THREE.MathUtils.clamp(seg4Target, -0.34, 0.16), 0.3);
      }
    } else {
      if (rig.capeSeg1) {
        rig.capeSeg1.rotation.x = THREE.MathUtils.lerp(
          rig.capeSeg1.rotation.x,
          Math.min(1.68, wind * 0.7) + Math.sin(t * waveFreq) * 0.08,
          0.28,
        );
      }
      if (rig.capeSeg2) {
        rig.capeSeg2.rotation.x = THREE.MathUtils.lerp(
          rig.capeSeg2.rotation.x,
          Math.min(0.95, wind * 0.34) + Math.sin(t * waveFreq - 1.0) * 0.12,
          0.28,
        );
      }
      if (rig.capeSeg3) {
        rig.capeSeg3.rotation.x = THREE.MathUtils.lerp(
          rig.capeSeg3.rotation.x,
          Math.min(0.72, wind * 0.25) + Math.sin(t * waveFreq - 2.0) * 0.15,
          0.28,
        );
      }
      if (rig.capeSeg4) {
        rig.capeSeg4.rotation.x = THREE.MathUtils.lerp(
          rig.capeSeg4.rotation.x,
          Math.min(0.62, wind * 0.22) + Math.sin(t * waveFreq - 3.0) * 0.18,
          0.28,
        );
      }
    }
    if (rig.halo) {
      rig.halo.rotation.z = t * (anim.flying || anim.ultimateGlow > 0.1 ? 5.5 : 1.8);
    }
    // Articulated dangling waist sash ribbons flutter smoothly backward (+Z) during movement & supersonic flight!
    if (rig.solarisSash1 && rig.solarisSash2) {
      const sashWind = Math.min(1.15, anim.speed * 0.045) + (anim.flying ? 0.55 : 0.12);
      rig.solarisSash1.rotation.x = THREE.MathUtils.lerp(
        rig.solarisSash1.rotation.x,
        -(sashWind * 0.72) + Math.sin(t * 15) * 0.14,
        0.26,
      );
      rig.solarisSash2.rotation.x = THREE.MathUtils.lerp(
        rig.solarisSash2.rotation.x,
        -(sashWind * 0.62) + Math.cos(t * 15) * 0.14,
        0.26,
      );
    }
    // KAZE Back Headband Ribbons: Negative X rotation streams hanging ribbons horizontally BACKWARD (+Z)!
    if (rig.kazeRibbon1 && rig.kazeRibbon2) {
      const spdDrag = Math.min(1.38, anim.speed * 0.065) + 0.26;
      rig.kazeRibbon1.rotation.x = THREE.MathUtils.lerp(
        rig.kazeRibbon1.rotation.x,
        -spdDrag + Math.sin(t * 17) * 0.16,
        0.32,
      );
      rig.kazeRibbon2.rotation.x = THREE.MathUtils.lerp(
        rig.kazeRibbon2.rotation.x,
        -(spdDrag * 0.94) + Math.cos(t * 17) * 0.16,
        0.32,
      );
    }

    // Hero-Specific Toggle States (Shadow Veil, Golden Hair, Prism Visor Reveal, Headband, Awakening Suit)
    if (heroId === 'titan') {
      const titanQShadow = aid === 'titan_q' || aid === 'titan_g' || Boolean(anim.titanShadowForce);
      const titanIntense =
        anim.awakening || anim.dramaticBeat > 0 || showIntroTitanShadow || titanQShadow;
      const flashEye = showIntroTitanShadow && (anim.introTime ?? 0) >= 2.15;
      rig.setSeriousShadow?.(
        titanIntense,
        flashEye,
        anim.awakening || anim.dramaticBeat > 0 || titanQShadow,
      );
    } else if (heroId === 'solaris') {
      const golden =
        anim.ultimateGlow > 0.05 ||
        anim.awakening ||
        anim.dramaticBeat > 0 ||
        Boolean(anim.solarisGoldForce) ||
        Boolean(anim.victoryPoseActive) ||
        aid === 'solaris_g' ||
        aid === 'solaris_q';
      (rig.setGoldenHair ?? rig.setHairAwakened)?.(golden);
      if (solarisArcsRef.current) {
        // Show crisp crackling golden electric arcs during Awakening, Intro, Aura Flex, AND faint idle shoulder sparks!
        const arcsOn =
          anim.awakening ||
          showIntroSolarisArcs ||
          Boolean(anim.solarisGoldForce) ||
          aid === 'solaris_g' ||
          (anim.grounded && !moving && !anim.flying && Math.sin(t * 18) > 0.35);
        solarisArcsRef.current.visible = arcsOn;
        if (arcsOn) {
          solarisArcsRef.current.rotation.y = t * (anim.awakening ? 11 : 7);
          solarisArcsRef.current.rotation.x = Math.sin(t * 14) * 0.45;
          const sc = anim.awakening || showIntroSolarisArcs || aid === 'solaris_g' ? 1.05 : 0.72;
          solarisArcsRef.current.scale.set(sc, sc, sc);
        }
      }
      if (solarisFlightRibbonRef.current) {
        const fastFlyRibbon = (anim.flying && anim.speed > 4) || anim.cometActive;
        solarisFlightRibbonRef.current.visible = fastFlyRibbon;
        if (fastFlyRibbon) {
          const rScale = 1.0 + Math.sin(t * 36) * 0.22;
          solarisFlightRibbonRef.current.scale.set(1, 1, rScale);
        }
      }
    } else if (heroId === 'kaze') {
      const kazeTailsActive =
        anim.awakening ||
        Boolean(anim.kazeTailsForce) ||
        aid === 'kaze_g' ||
        showIntroKazeTails ||
        (anim.dramaticBeat > 0 && anim.dramaticVariant === 2);
      if (rig.kazeEnergyTailsGroup && rig.kazeEnergyTailPivots) {
        rig.kazeEnergyTailsGroup.visible = kazeTailsActive;
        if (kazeTailsActive) {
          const tailScale = anim.dramaticBeat > 0 && anim.dramaticVariant === 2 ? 1.55 : 1.08;
          rig.kazeEnergyTailsGroup.scale.set(tailScale, tailScale, tailScale);
          for (let i = 0; i < rig.kazeEnergyTailPivots.length; i++) {
            const pv = rig.kazeEnergyTailPivots[i];
            pv.rotation.y = (i - 1) * 0.48 + Math.sin(t * 8.5 + i * 1.6) * 0.28;
            pv.rotation.x = Math.cos(t * 7.2 + i * 1.2) * 0.18;
          }
        }
      }
      if (kazeCloakGroupRef.current) {
        // Translucent glowing amber-gold aura cloak over KAZE's torso/limbs during R Awakening & Finisher 2!
        const cloakOn = anim.awakening || (anim.dramaticBeat > 0 && anim.dramaticVariant === 2);
        kazeCloakGroupRef.current.visible = cloakOn;
        if (cloakOn) {
          kazeCloakGroupRef.current.rotation.y = Math.sin(t * 4) * 0.15;
          for (let i = 0; i < kazeTailRefs.current.length; i++) {
            const tm = kazeTailRefs.current[i];
            if (tm) tm.visible = false; // Handled cleanly by rig.kazeEnergyTailsGroup!
          }
        }
      }
    } else if (heroId === 'vector') {
      const radiantOn =
        anim.awakening ||
        (anim.dramaticBeat > 0 && anim.dramaticVariant === 3) ||
        Boolean(anim.victoryPoseActive && (anim.victoryPoseElapsed ?? 0) >= 0.92);
      (rig.setRadiantForm ?? rig.setSuitAwakened)?.(radiantOn);
      if (rig.vectorCloudRing && radiantOn) {
        rig.vectorCloudRing.rotation.y = t * 3.2;
      }
      if (vectorFistArcsRef.current) {
        const arcsOn =
          showVectorFistArcs ||
          Boolean(anim.vectorFlexForce) ||
          aid === 'vector_g' ||
          (radiantOn && aid === 'vector_lmb' && phase === 'active');
        vectorFistArcsRef.current.visible = arcsOn;
        if (arcsOn) {
          vectorFistArcsRef.current.rotation.z = t * 24;
          vectorFistArcsRef.current.rotation.y = t * 18;
        }
      }
      if (vectorCloudRingRef.current) {
        vectorCloudRingRef.current.visible = false; // Rendered natively by rig.vectorCloudRing via setRadiantForm!
      }
    } else if (heroId === 'aether') {
      const qKeepVisorOpen =
        aid === 'aether_q' && (phase !== 'recovery' || phaseT < 0.72);
      const revealEyes =
        hideAetherVisorInIntro ||
        qKeepVisorOpen ||
        aid === 'aether_g' ||
        Boolean(anim.aetherFlexForce) ||
        anim.awakening ||
        anim.dramaticBeat > 0 ||
        anim.ultimateGlow > 0.1;
      (rig.setVisor ?? rig.setBlindfold)?.(!revealEyes);
      rig.tiltVisor?.(tiltAetherVisor);

      if (rig.prismOrbsGroup) {
        const fullOrbs = anim.awakening || Boolean(anim.victoryPoseActive);
        const subtleOrbs = anim.ultimateGlow > 0.14 || anim.attackAnimId === 'aether_q' || anim.attackAnimId === 'aether_e';
        const orbsOn = fullOrbs || subtleOrbs;
        rig.prismOrbsGroup.visible = orbsOn;
        if (orbsOn) {
          rig.prismOrbsGroup.rotation.y = t * (fullOrbs ? 4.2 : 1.85);
          rig.prismOrbsGroup.rotation.z = Math.sin(t * 2.1) * 0.18;
          const orbSc = fullOrbs ? 1.18 : 0.72;
          rig.prismOrbsGroup.scale.setScalar(orbSc);
        }
      }
      if (aetherShoeRingRef.current) {
        const showShoeRing = anim.grounded && anim.speed < 14;
        aetherShoeRingRef.current.visible = showShoeRing;
        if (showShoeRing) {
          const rs = 1.0 + Math.sin(t * 4.2) * 0.08;
          aetherShoeRingRef.current.scale.set(rs, rs, 1);
        }
      }
      if (aetherEyeFlareRef.current) {
        const flareOn =
          showAetherEyeFlare || Boolean(anim.aetherFlexForce) || aid === 'aether_g';
        aetherEyeFlareRef.current.visible = flareOn;
        if (flareOn) {
          const fs = 1.0 + Math.sin(t * 42) * 0.28;
          aetherEyeFlareRef.current.scale.set(fs * 1.4, fs * 0.7, 1);
        }
      }
      if (aetherStasisDomeRef.current) {
        const showStasis =
          anim.isBlocking || anim.dashing || anim.stasisDomeTimer > 0;
        aetherStasisDomeRef.current.visible = showStasis;
        if (showStasis) {
          aetherStasisDomeRef.current.rotation.y = t * 2.4;
          const sp = 1 + Math.sin(t * 16) * 0.035;
          aetherStasisDomeRef.current.scale.set(sp, sp, sp);
        }
      }
      if (aetherRedOrbRef.current) {
        aetherRedOrbRef.current.visible = showAetherRed;
        if (showAetherRed) {
          const s = aetherOrbScale + Math.sin(t * 36) * 0.06;
          aetherRedOrbRef.current.scale.set(s, s, s);
          aetherRedOrbRef.current.rotation.y = t * 12;
        }
      }
      if (aetherRightRedBeadRef.current) {
        aetherRightRedBeadRef.current.visible = showAetherRightRedBead;
        if (showAetherRightRedBead) {
          const s = aetherOrbScale + Math.sin(t * 44) * 0.08;
          aetherRightRedBeadRef.current.scale.set(s, s, s);
        }
      }
      if (aetherBlueOrbRef.current) {
        aetherBlueOrbRef.current.visible = showAetherBlue;
        if (showAetherBlue) {
          const s = aetherOrbScale + Math.cos(t * 36) * 0.06;
          aetherBlueOrbRef.current.scale.set(s, s, s);
          aetherBlueOrbRef.current.rotation.y = -t * 12;
        }
      }
      if (aetherVioletCoreRef.current) {
        aetherVioletCoreRef.current.visible = showAetherViolet;
        if (showAetherViolet) {
          const s = aetherOrbScale + Math.sin(t * 48) * 0.12;
          aetherVioletCoreRef.current.scale.set(s, s, s);
          aetherVioletCoreRef.current.rotation.y = t * 16;
        }
      }
      if (aetherCrossedFingersRef.current) {
        aetherCrossedFingersRef.current.visible = showAetherCrossedFingers;
      }
      if (aetherAwakeOrbitRef.current) {
        aetherAwakeOrbitRef.current.visible = false; // Handled natively by rig.prismOrbsGroup!
      }
    } else if (heroId === 'kensai') {
      const bandOn =
        showIntroKensaiBand ||
        aid === 'kensai_q' ||
        anim.awakening ||
        anim.dramaticBeat > 0 ||
        anim.ultimateGlow > 0.1;
      rig.setHeadband?.(bandOn);

      // Third pearl-hilted sword (`mouthBlade`) activates cleanly during combat stances, E, G, Q, R, Intro Shot 2+, and Finishers!
      const introMouthActive = Boolean(anim.introShot && (anim.introTime ?? 0) >= 1.65);
      const mouthActive =
        !anim.introShot || introMouthActive
          ? anim.introShot
            ? introMouthActive
            : aid !== 'none' ||
              anim.awakening ||
              anim.dramaticBeat > 0 ||
              anim.isBlocking ||
              anim.dashing ||
              anim.speed > 4 ||
              Boolean(anim.kensaiFlexForce)
          : false;
      rig.setMouthBlade?.(mouthActive);

      // Articulated coat-tails & headband ribbon ties sway smoothly backward (+Z) during dashes, sprints & spins!
      const coatWind = Math.min(1.2, anim.speed * 0.05) + (anim.dashing ? 0.65 : 0.14);
      if (rig.kensaiCoatBack) {
        rig.kensaiCoatBack.rotation.x = THREE.MathUtils.lerp(
          rig.kensaiCoatBack.rotation.x,
          -(coatWind * 0.62) + Math.sin(t * 13) * 0.08,
          0.26,
        );
      }
      if (rig.kensaiCoatL && rig.kensaiCoatR) {
        const sideSway = coatWind * 0.35 + Math.sin(t * 11) * 0.06;
        rig.kensaiCoatL.rotation.x = THREE.MathUtils.lerp(rig.kensaiCoatL.rotation.x, -sideSway, 0.25);
        rig.kensaiCoatR.rotation.x = THREE.MathUtils.lerp(rig.kensaiCoatR.rotation.x, -sideSway, 0.25);
      }
      if (rig.kensaiBandTie1 && rig.kensaiBandTie2) {
        const tieDrag = Math.min(1.25, anim.speed * 0.06) + 0.32;
        rig.kensaiBandTie1.rotation.x = THREE.MathUtils.lerp(
          rig.kensaiBandTie1.rotation.x,
          -tieDrag + Math.sin(t * 16) * 0.14,
          0.28,
        );
        rig.kensaiBandTie2.rotation.x = THREE.MathUtils.lerp(
          rig.kensaiBandTie2.rotation.x,
          -(tieDrag * 0.94) + Math.cos(t * 16) * 0.14,
          0.28,
        );
      }

      if (kensaiEyeGlintRef.current) {
        const showGlint =
          anim.eyeGlintTimer > 0 ||
          (aid === 'kensai_e' && phase === 'windup') ||
          aid === 'kensai_g' ||
          Boolean(anim.kensaiFlexForce) ||
          (anim.dramaticBeat === 2 && anim.dramaticVariant === 3);
        kensaiEyeGlintRef.current.visible = showGlint;
        if (showGlint) {
          const gs = 1.0 + Math.sin(t * 48) * 0.32;
          kensaiEyeGlintRef.current.scale.set(gs * 1.45, gs * 0.85, 1);
          kensaiEyeGlintRef.current.rotation.z = 0;
        }
      }
      const flameOn = showKensaiFlames || anim.awakening || Boolean(anim.kensaiFlexForce);
      for (const fm of [
        kensaiBladeFlameLRef.current,
        kensaiBladeFlameRRef.current,
        kensaiBladeFlameMRef.current,
      ]) {
        if (!fm) continue;
        fm.visible = flameOn && (fm !== kensaiBladeFlameMRef.current || mouthActive);
        if (fm.visible) {
          const fs = 1.0 + Math.sin(t * 40) * 0.18;
          fm.scale.set(fs, 1.05 + Math.cos(t * 32) * 0.1, fs);
        }
      }
      // Pre-built phantomBladesGroup (9 glowing blades total!) swings in sync with KENSAI's LMB strikes during R Awakening!
      const phOn = showKensaiPhantoms || anim.awakening;
      if (rig.phantomBladesGroup) {
        rig.phantomBladesGroup.visible = phOn;
        if (phOn) {
          const ps = anim.dramaticBeat > 0 && anim.dramaticVariant === 1 ? 1.26 : 1.02 + Math.sin(t * 14) * 0.04;
          rig.phantomBladesGroup.scale.set(ps, ps, ps);
          if (rig.phantomSwingArms) {
            const syncSwing =
              aid === 'kensai_lmb' && phase === 'active'
                ? Math.sin(phaseT * Math.PI) * 1.15
                : Math.sin(t * 4.5) * 0.14;
            for (let pi = 0; pi < rig.phantomSwingArms.length; pi++) {
              const pa = rig.phantomSwingArms[pi];
              pa.rotation.x = 1.18 + (pi % 2 === 0 ? syncSwing : -syncSwing * 0.65);
            }
          }
        }
      }
      if (kensaiPhantomArmsRef.current) {
        kensaiPhantomArmsRef.current.visible = false; // Handled natively by rig.phantomBladesGroup!
      }
    }

    // LIVE FACIAL EXPRESSION SWAP (NORMAL / FOCUSED / REACTION) on Forward -Z Face Material!
    const titanFocused =
      heroId === 'titan' &&
      (anim.awakening ||
        aid === 'titan_e' ||
        aid === 'titan_g' ||
        aid === 'titan_q' ||
        aid === 'uppercut' ||
        aid === 'airSlam' ||
        (aid === 'titan_lmb' && anim.comboStep >= 3) ||
        Boolean(anim.titanShadowForce) ||
        (anim.introShot === 2 && (anim.introTime ?? 0) >= 1.6));
    const solarisFocused =
      heroId === 'solaris' &&
      (anim.awakening ||
        aid === 'solaris_e' ||
        aid === 'solaris_g' ||
        aid === 'solaris_q' ||
        (aid === 'solaris_lmb' && anim.comboStep >= 3) ||
        Boolean(anim.solarisGoldForce) ||
        (anim.introShot === 2 && (anim.introTime ?? 0) >= 1.5));
    const kazeFocused =
      heroId === 'kaze' &&
      (aid === 'kaze_e' ||
        aid === 'kaze_g' ||
        aid === 'kaze_q' ||
        (aid === 'kaze_lmb' && anim.comboStep >= 3) ||
        Boolean(anim.kazeTailsForce) ||
        (anim.introShot === 2 && (anim.introTime ?? 0) >= 1.5));
    const kazeAmberAwake =
      heroId === 'kaze' &&
      (anim.awakening ||
        Boolean(anim.kazeTailsForce) ||
        aid === 'kaze_g' ||
        (anim.dramaticBeat > 0 && anim.dramaticVariant === 2));
    const vectorFocused =
      heroId === 'vector' &&
      (aid === 'vector_e' ||
        aid === 'vector_g' ||
        aid === 'vector_q' ||
        aid === 'dropkick' ||
        (aid === 'vector_lmb' && anim.comboStep >= 3) ||
        Boolean(anim.vectorFlexForce) ||
        (anim.introShot === 2 && (anim.introTime ?? 0) >= 1.5));
    const vectorRadiantAwake =
      heroId === 'vector' &&
      (anim.awakening || (anim.dramaticBeat > 0 && anim.dramaticVariant === 3));
    const aetherFocused =
      heroId === 'aether' &&
      (anim.awakening ||
        aid === 'aether_q' ||
        aid === 'aether_g' ||
        Boolean(anim.aetherFlexForce) ||
        anim.dramaticBeat > 0 ||
        (anim.introShot === 2 && (anim.introTime ?? 0) >= 1.7));
    const kensaiFocused =
      heroId === 'kensai' &&
      (anim.awakening ||
        aid === 'kensai_e' ||
        aid === 'kensai_g' ||
        aid === 'kensai_q' ||
        aid === 'kensai_rmb' ||
        (aid === 'kensai_lmb' && anim.comboStep >= 3) ||
        Boolean(anim.kensaiFlexForce) ||
        anim.eyeGlintTimer > 0 ||
        anim.dramaticBeat > 0 ||
        (anim.introShot === 2 && (anim.introTime ?? 0) >= 1.6));

    const desiredExpr: 'normal' | 'attack' | 'hurt' | 'awakened' =
      anim.hurtTimer > 0 || anim.downed
        ? 'hurt'
        : (kazeAmberAwake || vectorRadiantAwake) && rig.facePack.awakened
          ? 'awakened'
          : heroId === 'titan'
            ? titanFocused || anim.dramaticBeat > 0 || anim.leapCharge > 0.35
              ? 'attack'
              : 'normal'
            : heroId === 'solaris'
              ? solarisFocused || anim.dramaticBeat > 0 || anim.isPowerCharging
                ? 'attack'
                : 'normal'
              : heroId === 'kaze'
                ? kazeFocused || anim.dramaticBeat > 0 || anim.isPowerCharging
                  ? 'attack'
                  : 'normal'
                : heroId === 'vector'
                  ? vectorFocused || anim.dramaticBeat > 0 || anim.isPowerCharging
                    ? 'attack'
                    : 'normal'
                  : heroId === 'aether'
                    ? aetherFocused
                      ? 'attack'
                      : 'normal'
                    : heroId === 'kensai'
                      ? kensaiFocused || anim.isPowerCharging
                        ? 'attack'
                        : 'normal'
                      : aid !== 'none' ||
                          anim.dashing ||
                          anim.isPowerCharging ||
                          anim.leapCharge > 0.05 ||
                          anim.dramaticBeat > 0
                        ? 'attack'
                        : 'normal';
    if (lastExprRef.current !== desiredExpr) {
      lastExprRef.current = desiredExpr;
      rig.faceMat.map =
        desiredExpr === 'awakened' && rig.facePack.awakened
          ? rig.facePack.awakened
          : rig.facePack[desiredExpr === 'awakened' ? 'attack' : desiredExpr];
      rig.faceMat.needsUpdate = true;
    }

    // 70ms Bright White Hit-Recoil Flash on Torso
    rig.setWhiteFlash?.(anim.whiteFlashTimer > 0);

    // Attached Combat VFX Updates
    for (let i = 0; i < titanFlurryFistsRef.current.length; i++) {
      const m = titanFlurryFistsRef.current[i];
      if (!m) continue;
      if (!showTitanFlurry) {
        m.visible = false;
        continue;
      }
      const wave = Math.sin(t * 68 + i * 1.45);
      m.visible = wave > -0.25;
      const base = TITAN_FLURRY_OFFSETS[i];
      m.position.set(base[0], base[1], base[2] - Math.max(0, wave) * 1.25);
      const sc = 0.85 + Math.max(0, wave) * 0.65;
      m.scale.set(sc, sc, sc * 1.35);
    }
    for (let i = 0; i < vectorVolleyArmsRef.current.length; i++) {
      const grp = vectorVolleyArmsRef.current[i];
      if (!grp) continue;
      if (!showVectorVolley) {
        grp.visible = false;
        continue;
      }
      const pulse = 0.5 + 0.5 * Math.sin(t * 58 + i * 1.1);
      grp.visible = true;
      const cfg = VECTOR_VOLLEY_CONES[i];
      const sp = Math.max(1, anim.volleySpread || 1);
      grp.position.set(cfg[0] * sp, cfg[1], -0.45);
      grp.rotation.set(cfg[3] * sp, cfg[2] * sp, 0);
      grp.scale.set(1, 1, (1.4 + pulse * 5.8) * (0.9 + sp * 0.2));
    }
    if (hipOrbRef.current) {
      hipOrbRef.current.visible = showHipOrb;
      if (showHipOrb) {
        const s = hipOrbScale + Math.sin(t * 42) * 0.08;
        hipOrbRef.current.scale.set(s, s, s);
        hipOrbRef.current.rotation.y = t * 14;
      }
    }
    if (overheadVortexRef.current) {
      overheadVortexRef.current.visible = showOverheadVortex;
      if (showOverheadVortex) {
        const s = overheadVortexScale + Math.sin(t * 36) * 0.08;
        overheadVortexRef.current.scale.set(s, s, s);
        overheadVortexRef.current.rotation.y = t * 22;
      }
    }
    if (leftHandVortexRef.current) {
      leftHandVortexRef.current.visible = showLeftHandVortex;
      if (showLeftHandVortex) {
        const s = leftHandVortexScale + Math.cos(t * 36) * 0.08;
        leftHandVortexRef.current.scale.set(s, s, s);
        leftHandVortexRef.current.rotation.y = -t * 22;
      }
    }
    if (vectorFlameFistRef.current) {
      vectorFlameFistRef.current.visible = showVectorFlame;
      if (showVectorFlame) {
        const s = 1.05 + Math.sin(t * 32) * 0.16;
        vectorFlameFistRef.current.scale.set(s, s, s);
        vectorFlameFistRef.current.rotation.y = t * 14;
      }
    }
    if (vectorCrimsonFistRef.current) {
      vectorCrimsonFistRef.current.visible = showVectorCrimsonFist;
      if (showVectorCrimsonFist) {
        const pulse = 1.0 + Math.sin(t * 38) * 0.05;
        vectorCrimsonFistRef.current.scale.set(pulse, pulse, pulse);
      }
    }
    if (blockBarrierRef.current) {
      blockBarrierRef.current.visible = anim.isBlocking && heroId !== 'aether';
      if (blockBarrierRef.current.visible) {
        blockBarrierRef.current.rotation.z = t * 1.6;
        const p = 1 + Math.sin(t * 22) * 0.04;
        blockBarrierRef.current.scale.set(p, p, 1);
      }
    }
    if (cometConeRef.current) {
      const showComet =
        anim.cometActive || (aid === 'solaris_e' && phase === 'active');
      cometConeRef.current.visible = showComet;
      if (showComet) cometConeRef.current.rotation.z = t * 18;
    }
    if (chargeDustRef.current) {
      chargeDustRef.current.visible = isCharging;
      if (isCharging) {
        const pulse = 1.2 + Math.sin(t * 16) * 0.3 + anim.leapCharge * 1.1;
        chargeDustRef.current.scale.set(pulse, pulse, 1);
      }
    }
    if (solarisWispsRef.current) {
      solarisWispsRef.current.visible = anim.grounded && !moving && !anim.flying;
      if (solarisWispsRef.current.visible) {
        solarisWispsRef.current.rotation.y = t * 2.4;
        solarisWispsRef.current.position.y = 0.25 + ((t * 0.8) % 0.65);
      }
    }
    if (powerChargeCylRef.current) {
      powerChargeCylRef.current.visible = anim.isPowerCharging;
      if (anim.isPowerCharging) {
        powerChargeCylRef.current.rotation.y = t * 9.5;
        const p = 1.0 + Math.sin(t * 28) * 0.12;
        powerChargeCylRef.current.scale.set(p, 1.05 + Math.cos(t * 20) * 0.1, p);
      }
    }

    const showAttackTrail = (aid !== 'none' && phase === 'active') || anim.dashing;
    const heavyTrailBoost =
      aid.endsWith('_q') || aid === 'uppercut' || aid === 'airSlam' || anim.comboStep >= 3
        ? 1.95
        : 1.35;
    if (lHandTrailRef.current) {
      lHandTrailRef.current.visible = showAttackTrail;
      if (showAttackTrail) {
        lHandTrailRef.current.scale.set(
          heavyTrailBoost * 0.9,
          heavyTrailBoost * (1.1 + Math.sin(t * 52) * 0.42),
          heavyTrailBoost * 0.9,
        );
      }
    }
    if (rHandTrailRef.current) {
      rHandTrailRef.current.visible = showAttackTrail;
      if (showAttackTrail) {
        rHandTrailRef.current.scale.set(
          heavyTrailBoost,
          heavyTrailBoost * (1.25 + Math.cos(t * 52) * 0.42),
          heavyTrailBoost,
        );
      }
    }
    if (rFootTrailRef.current) {
      const showKickTrail =
        anim.dashing ||
        aid === 'dropkick' ||
        ((aid === 'kaze_lmb' ||
          aid === 'titan_lmb' ||
          aid === 'solaris_lmb' ||
          aid === 'vector_lmb' ||
          aid === 'aether_lmb') &&
          anim.comboStep >= 3 &&
          phase === 'active');
      rFootTrailRef.current.visible = showKickTrail;
      if (showKickTrail) {
        rFootTrailRef.current.scale.set(1.45, 2.0 + Math.sin(t * 48) * 0.4, 1.45);
      }
    }
    if (auraGroupRef.current) {
      const isEpicSkill =
        anim.attackAnimId.endsWith('_q') ||
        anim.attackAnimId.endsWith('_e') ||
        anim.attackAnimId.endsWith('_g');
      const auraAmt = Math.max(
        anim.leapCharge,
        anim.ultimateGlow,
        anim.awakening ? 1.0 : 0,
        anim.victoryPoseActive ? 0.88 : 0,
        anim.isPowerCharging ? 0.96 : 0,
        isCharging ? 0.78 : 0,
        isEpicSkill ? 0.76 : 0,
        anim.flying ? 0.6 : 0,
        anim.cometActive ? 1.0 : 0,
      );
      auraGroupRef.current.visible = auraAmt > 0.06;
      if (auraAmt > 0.06) {
        const s = 0.84 + auraAmt * 0.44 + Math.sin(t * 18) * 0.04;
        auraGroupRef.current.scale.set(s, s * (0.94 + auraAmt * 0.28), s);
        auraShaderMat.uniforms.uTime.value = t;
        auraShaderMat.uniforms.uIntensity.value = Math.min(0.85, auraAmt * 0.78);
        if (auraInnerRef.current) auraInnerRef.current.rotation.y = t * (1.8 + auraAmt * 3.2);
        if (auraRingRef.current) auraRingRef.current.rotation.z = t * (3.2 + auraAmt * 4.0);
      }
    }
  });

  const auraPalette =
    heroId === 'titan'
      ? {aura: '#fbbf24', auraHot: '#fef08a', lTrail: '#ffffff', rTrail: '#ff3b5c', fTrail: '#ffffff'}
      : heroId === 'solaris'
        ? {aura: '#34d399', auraHot: '#fde047', lTrail: '#fde047', rTrail: '#22d3ee', fTrail: '#fde047'}
        : heroId === 'kaze'
          ? {aura: '#22d3ee', auraHot: '#cffafe', lTrail: '#f97316', rTrail: '#fb923c', fTrail: '#f97316'}
          : heroId === 'vector'
            ? {aura: '#fb7185', auraHot: '#fef08a', lTrail: '#fb7185', rTrail: '#f97316', fTrail: '#fb7185'}
            : heroId === 'aether'
              ? {aura: '#a855f7', auraHot: '#7dd3fc', lTrail: '#38bdf8', rTrail: '#38bdf8', fTrail: '#38bdf8'}
              : {aura: '#10b981', auraHot: '#a855f7', lTrail: '#a855f7', rTrail: '#34d399', fTrail: '#34d399'};

  return (
    <group>
      {/* Dedicated Sculpted Chunky Block-Rig Hero Mesh Hierarchy */}
      <primitive object={rig.root} />

      {/* Ground-Level & Root VFX */}
      <mesh
        ref={chargeDustRef}
        position={[0, 0.08, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        visible={false}>
        <ringGeometry args={[0.7, 1.2, 24]} />
        <meshBasicMaterial
          color={auraPalette.auraHot}
          transparent
          opacity={0.75}
          side={THREE.DoubleSide}
          toneMapped={false}
        />
      </mesh>

      <group ref={powerChargeCylRef} position={[0, 1.35, 0]} visible={false}>
        <mesh>
          <cylinderGeometry args={[0.92, 1.38, 2.8, 14, 1, true]} />
          <meshBasicMaterial
            color={auraPalette.aura}
            transparent
            opacity={0.38}
            side={THREE.DoubleSide}
            toneMapped={false}
          />
        </mesh>
        <mesh rotation={[0, 0.6, 0]}>
          <cylinderGeometry args={[0.62, 1.05, 2.4, 10, 1, true]} />
          <meshBasicMaterial
            color={auraPalette.auraHot}
            transparent
            opacity={0.48}
            side={THREE.DoubleSide}
            toneMapped={false}
          />
        </mesh>
      </group>

      {heroId === 'solaris' && (
        <group ref={solarisWispsRef} position={[0, 0.3, 0]} visible={false}>
          {[0, 1, 2, 3].map((wi) => {
            const a = (wi / 4) * Math.PI * 2;
            return (
              <mesh key={wi} position={[Math.cos(a) * 0.48, 0, Math.sin(a) * 0.48]}>
                <coneGeometry args={[0.045, 0.24, 5]} />
                <meshBasicMaterial
                  color="#fde047"
                  transparent
                  opacity={0.55}
                  toneMapped={false}
                />
              </mesh>
            );
          })}
        </group>
      )}

      {heroId === 'aether' && (
        <>
          {/* Subtle pale-blue shimmering spatial distortion ring around Aether-Six's shoes during idle/walk */}
          <mesh
            ref={aetherShoeRingRef}
            position={[0, 0.07, 0]}
            rotation={[-Math.PI / 2, 0, 0]}
            visible={false}>
            <ringGeometry args={[0.72, 0.96, 28]} />
            <meshBasicMaterial
              color="#bae6fd"
              transparent
              opacity={0.42}
              side={THREE.DoubleSide}
              depthWrite={false}
              toneMapped={false}
            />
          </mesh>
          {/* Zero-Point Barrier: Shimmering translucent pale-blue geodesic dome (radius 3.2!) */}
          <group ref={aetherStasisDomeRef} position={[0, 1.35, 0]} visible={false}>
            <mesh>
              <sphereGeometry args={[3.15, 20, 16]} />
              <meshBasicMaterial
                color="#7dd3fc"
                transparent
                opacity={0.18}
                side={THREE.DoubleSide}
                depthWrite={false}
                toneMapped={false}
              />
            </mesh>
            <mesh>
              <icosahedronGeometry args={[3.2, 1]} />
              <meshBasicMaterial
                color="#bae6fd"
                transparent
                opacity={0.44}
                wireframe
                toneMapped={false}
              />
            </mesh>
          </group>
        </>
      )}

      <group ref={blockBarrierRef} position={[0, 1.38, -0.78]} visible={false}>
        <mesh>
          <circleGeometry args={[0.98, 6]} />
          <meshBasicMaterial
            color="#38bdf8"
            transparent
            opacity={0.34}
            side={THREE.DoubleSide}
            toneMapped={false}
          />
        </mesh>
        <mesh>
          <ringGeometry args={[0.88, 1.02, 6]} />
          <meshBasicMaterial
            color="#fef08a"
            transparent
            opacity={0.9}
            side={THREE.DoubleSide}
            toneMapped={false}
          />
        </mesh>
      </group>

      {/* HIPS-ATTACHED VFX PORTAL */}
      {createPortal(
        <>
          {heroId === 'solaris' && (
            <>
              <group ref={solarisArcsRef} position={[0, 0.35, 0]} visible={false}>
                <mesh rotation={[0.4, 0, 0.3]}>
                  <torusGeometry args={[0.95, 0.035, 5, 16]} />
                  <meshBasicMaterial color="#fef08a" toneMapped={false} />
                </mesh>
                <mesh rotation={[-0.6, 0.8, -0.4]}>
                  <torusGeometry args={[0.82, 0.03, 5, 14]} />
                  <meshBasicMaterial color="#fde047" toneMapped={false} />
                </mesh>
              </group>
              {/* Supersonic Golden-White Flight Aura Trail Ribbon streaming behind Solaris! */}
              <group ref={solarisFlightRibbonRef} position={[0, 0.25, 0.55]} visible={false}>
                <mesh position={[0, 0, 1.85]} rotation={[Math.PI / 2, 0, 0]}>
                  <coneGeometry args={[0.62, 3.8, 10, 1, true]} />
                  <meshBasicMaterial
                    color="#fde047"
                    transparent
                    opacity={0.48}
                    side={THREE.DoubleSide}
                    blending={THREE.AdditiveBlending}
                    depthWrite={false}
                    toneMapped={false}
                  />
                </mesh>
                <mesh position={[0, 0, 1.55]} rotation={[Math.PI / 2, 0, 0]}>
                  <coneGeometry args={[0.28, 3.1, 8, 1, true]} />
                  <meshBasicMaterial
                    color="#ffffff"
                    transparent
                    opacity={0.76}
                    side={THREE.DoubleSide}
                    blending={THREE.AdditiveBlending}
                    depthWrite={false}
                    toneMapped={false}
                  />
                </mesh>
              </group>
            </>
          )}
          {heroId === 'kaze' && (
            <group ref={kazeCloakGroupRef} position={[0, 0.25, 0]} visible={false}>
              <mesh>
                <dodecahedronGeometry args={[1.02, 1]} />
                <meshBasicMaterial
                  color="#f97316"
                  transparent
                  opacity={0.28}
                  wireframe
                  toneMapped={false}
                />
              </mesh>
              {[0, 1, 2].map((ti) => (
                <mesh
                  key={`ktail-${ti}`}
                  ref={(el) => {
                    kazeTailRefs.current[ti] = el;
                  }}
                  position={[(ti - 1) * 0.26, -0.05, 0.32]}
                  rotation={[0.65, (ti - 1) * 0.4, 0]}>
                  <coneGeometry args={[0.16, 1.75, 6]} />
                  <meshBasicMaterial
                    color={ti === 1 ? '#fef08a' : '#fb923c'}
                    transparent
                    opacity={0.78}
                    toneMapped={false}
                  />
                </mesh>
              ))}
            </group>
          )}
          <group ref={auraGroupRef} position={[0, 0.22, 0]} visible={false}>
            {/* Custom GLSL Animated Rising-Flame Fresnel Anime Ki Aura */}
            <mesh ref={auraInnerRef} position={[0, 0.22, 0]} material={auraShaderMat}>
              <cylinderGeometry args={[0.62, 0.96, 2.35, 20, 6, true]} />
            </mesh>
            {/* Spinning Dual-Ring Additive Ground Ki Halo */}
            <group ref={auraRingRef} position={[0, -0.78, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <mesh>
                <torusGeometry args={[1.02, 0.03, 6, 26]} />
                <meshBasicMaterial
                  color={auraPalette.auraHot}
                  transparent
                  opacity={0.54}
                  blending={THREE.AdditiveBlending}
                  depthWrite={false}
                  toneMapped={false}
                />
              </mesh>
              <mesh rotation={[0, 0, 0.6]}>
                <torusGeometry args={[0.78, 0.02, 6, 20]} />
                <meshBasicMaterial
                  color={auraPalette.aura}
                  transparent
                  opacity={0.42}
                  blending={THREE.AdditiveBlending}
                  depthWrite={false}
                  toneMapped={false}
                />
              </mesh>
            </group>
          </group>
          <group
            ref={cometConeRef}
            position={[0, 0.35, -1.6]}
            rotation={[-Math.PI / 2, 0, 0]}
            visible={false}>
            <mesh>
              <coneGeometry args={[1.42, 4.2, 14, 1, true]} />
              <meshBasicMaterial
                color="#fde047"
                transparent
                opacity={0.56}
                side={THREE.DoubleSide}
                blending={THREE.AdditiveBlending}
                depthWrite={false}
                toneMapped={false}
              />
            </mesh>
            <mesh position={[0, -0.2, 0]}>
              <coneGeometry args={[0.85, 3.6, 12, 1, true]} />
              <meshBasicMaterial
                color="#ffffff"
                transparent
                opacity={0.78}
                side={THREE.DoubleSide}
                blending={THREE.AdditiveBlending}
                depthWrite={false}
                toneMapped={false}
              />
            </mesh>
            <mesh position={[0, 0.4, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[1.15, 0.08, 6, 18]} />
              <meshBasicMaterial color="#fef08a" toneMapped={false} />
            </mesh>
          </group>
        </>,
        rig.hips,
      )}

      {/* TORSO-ATTACHED VFX PORTAL */}
      {createPortal(
        <>
          {heroId === 'titan' &&
            TITAN_FLURRY_OFFSETS.map((pos, idx) => (
              <mesh
                key={`tflurry-${idx}`}
                ref={(el) => {
                  titanFlurryFistsRef.current[idx] = el;
                }}
                position={[pos[0], pos[1], pos[2]]}
                visible={false}>
                <sphereGeometry args={[0.19, 10, 10]} />
                <meshBasicMaterial
                  color={idx % 2 === 0 ? '#ffffff' : '#ef4444'}
                  transparent
                  opacity={0.68}
                  blending={THREE.AdditiveBlending}
                  depthWrite={false}
                  toneMapped={false}
                />
              </mesh>
            ))}

          {heroId === 'vector' && (
            <>
              {VECTOR_VOLLEY_CONES.map((_, idx) => (
                <group
                  key={`vvolley-${idx}`}
                  ref={(el) => {
                    vectorVolleyArmsRef.current[idx] = el;
                  }}
                  visible={false}>
                  <mesh position={[0, 0, -0.5]} rotation={[Math.PI / 2, 0, 0]}>
                    <cylinderGeometry args={[0.085, 0.085, 1, 8]} />
                    <meshBasicMaterial
                      color="#fb923c"
                      transparent
                      opacity={0.75}
                      toneMapped={false}
                    />
                  </mesh>
                  <mesh position={[0, 0, -1.04]}>
                    <sphereGeometry args={[0.19, 10, 10]} />
                    <meshBasicMaterial
                      color={idx % 2 === 0 ? '#fef08a' : '#fb7185'}
                      transparent
                      opacity={0.88}
                      toneMapped={false}
                    />
                  </mesh>
                </group>
              ))}
              <group ref={vectorCloudRingRef} position={[0, 0.66, 0.06]} visible={false}>
                {[0, 1, 2, 3, 4, 5, 6, 7].map((ci) => {
                  const a = (ci / 8) * Math.PI * 2;
                  return (
                    <mesh
                      key={`cld-${ci}`}
                      position={[Math.cos(a) * 0.64, Math.sin(a * 2) * 0.1, Math.sin(a) * 0.52]}>
                      <sphereGeometry args={[0.17, 10, 10]} />
                      <meshBasicMaterial
                        color="#f8fafc"
                        transparent
                        opacity={0.88}
                        toneMapped={false}
                      />
                    </mesh>
                  );
                })}
              </group>
            </>
          )}

          {heroId === 'solaris' && (
            <mesh ref={hipOrbRef} position={[0.42, 0.14, 0.08]} visible={false}>
              <icosahedronGeometry args={[0.44, 1]} />
              <meshBasicMaterial color="#38bdf8" toneMapped={false} />
            </mesh>
          )}

          {heroId === 'aether' && (
            <>
              <group ref={aetherVioletCoreRef} position={[0, 0.42, -0.78]} visible={false}>
                <mesh>
                  <sphereGeometry args={[0.38, 14, 14]} />
                  <meshBasicMaterial color="#ffffff" toneMapped={false} />
                </mesh>
                <mesh>
                  <icosahedronGeometry args={[0.58, 1]} />
                  <meshBasicMaterial color="#c084fc" transparent opacity={0.78} toneMapped={false} />
                </mesh>
                <mesh rotation={[0.5, 0.4, 0.8]}>
                  <torusGeometry args={[0.74, 0.045, 5, 14]} />
                  <meshBasicMaterial color="#1e0638" toneMapped={false} />
                </mesh>
                <mesh rotation={[-0.7, 0.9, -0.4]}>
                  <torusGeometry args={[0.68, 0.04, 5, 14]} />
                  <meshBasicMaterial color="#e879f9" toneMapped={false} />
                </mesh>
              </group>
              <group ref={aetherAwakeOrbitRef} position={[0, 0.45, 0]} visible={false}>
                <mesh position={[-0.95, 0.12, 0]}>
                  <sphereGeometry args={[0.16, 10, 10]} />
                  <meshBasicMaterial color="#f43f5e" toneMapped={false} />
                </mesh>
                <mesh position={[0.95, -0.1, 0]}>
                  <sphereGeometry args={[0.16, 10, 10]} />
                  <meshBasicMaterial color="#38bdf8" toneMapped={false} />
                </mesh>
              </group>
            </>
          )}

          {heroId === 'kensai' && (
            <group ref={kensaiPhantomArmsRef} position={[0, 0.36, 0.14]} visible={false}>
              {[-1, 1].map((side) => (
                <group
                  key={`ph-${side}`}
                  position={[side * 0.78, 0.12, 0.08]}
                  rotation={[0, side * -0.26, side * -0.1]}>
                  <mesh>
                    <cylinderGeometry args={[0.22, 0.16, 0.56, 8]} />
                    <meshBasicMaterial
                      color={side < 0 ? '#10b981' : '#a855f7'}
                      transparent
                      opacity={0.34}
                      toneMapped={false}
                    />
                  </mesh>
                  <mesh position={[0, 0.44, 0]}>
                    <sphereGeometry args={[0.17, 10, 10]} />
                    <meshBasicMaterial
                      color={side < 0 ? '#34d399' : '#c084fc'}
                      transparent
                      opacity={0.42}
                      toneMapped={false}
                    />
                  </mesh>
                  <mesh position={[0, 0.34, -0.16]} rotation={[0, 0, Math.PI / 2]}>
                    <boxGeometry args={[0.045, 1.38, 0.03]} />
                    <meshBasicMaterial color="#6ee7b7" transparent opacity={0.78} toneMapped={false} />
                  </mesh>
                  {[-1, 1].map((armIdx) => (
                    <group
                      key={`pharm-${armIdx}`}
                      position={[side * 0.26, armIdx * 0.14, -0.15]}
                      rotation={[-1.32, side * 0.22, side * armIdx * 0.42]}>
                      <mesh position={[0, -0.24, 0]}>
                        <capsuleGeometry args={[0.06, 0.32, 4, 8]} />
                        <meshBasicMaterial
                          color={armIdx > 0 ? '#10b981' : '#a855f7'}
                          transparent
                          opacity={0.4}
                          toneMapped={false}
                        />
                      </mesh>
                      <mesh position={[0, -0.96, -0.14]} rotation={[0.18, 0, 0]}>
                        <boxGeometry args={[0.045, 1.38, 0.075]} />
                        <meshBasicMaterial
                          color={armIdx > 0 ? '#34d399' : '#c084fc'}
                          transparent
                          opacity={0.85}
                          toneMapped={false}
                        />
                      </mesh>
                    </group>
                  ))}
                </group>
              ))}
            </group>
          )}
        </>,
        rig.torso,
      )}

      {/* HEAD-ATTACHED VFX PORTAL */}
      {createPortal(
        <>
          {heroId === 'aether' && (
            <group ref={aetherEyeFlareRef} position={[-0.08, 0.02, -0.25]} visible={false}>
              <mesh>
                <boxGeometry args={[0.62, 0.028, 0.018]} />
                <meshBasicMaterial color="#38bdf8" toneMapped={false} />
              </mesh>
              <mesh>
                <boxGeometry args={[0.24, 0.048, 0.022]} />
                <meshBasicMaterial color="#ffffff" toneMapped={false} />
              </mesh>
            </group>
          )}
          {heroId === 'kensai' && (
            <>
              <group ref={kensaiEyeGlintRef} position={[-0.08, 0.02, -0.245]} visible={false}>
                <mesh>
                  <boxGeometry args={[0.36, 0.032, 0.02]} />
                  <meshBasicMaterial color="#6ee7b7" toneMapped={false} />
                </mesh>
                <mesh>
                  <boxGeometry args={[0.032, 0.36, 0.02]} />
                  <meshBasicMaterial color="#ffffff" toneMapped={false} />
                </mesh>
              </group>
              <mesh
                ref={kensaiBladeFlameMRef}
                position={[-0.64, -0.11, -0.25]}
                rotation={[0, 0, Math.PI / 2]}
                visible={false}>
                <boxGeometry args={[0.1, 1.48, 0.15]} />
                <meshBasicMaterial color="#10b981" transparent opacity={0.55} toneMapped={false} />
              </mesh>
            </>
          )}
        </>,
        rig.head,
      )}

      {/* LEFT ELBOW VFX PORTAL */}
      {createPortal(
        <>
          {heroId === 'kaze' && (
            <group ref={leftHandVortexRef} position={[0, -0.52, 0]} visible={false}>
              <mesh>
                <icosahedronGeometry args={[0.34, 1]} />
                <meshBasicMaterial color="#ffffff" toneMapped={false} />
              </mesh>
              <mesh rotation={[Math.PI / 2, 0, 0]}>
                <torusGeometry args={[0.72, 0.08, 6, 18]} />
                <meshBasicMaterial color="#22d3ee" toneMapped={false} />
              </mesh>
            </group>
          )}
          {heroId === 'aether' && (
            <mesh ref={aetherRedOrbRef} position={[0, -0.46, -0.14]} visible={false}>
              <icosahedronGeometry args={[0.28, 1]} />
              <meshBasicMaterial color="#f43f5e" toneMapped={false} />
            </mesh>
          )}
          {heroId === 'kensai' && (
            <mesh
              ref={kensaiBladeFlameLRef}
              position={[0, -0.34, -0.82]}
              rotation={[Math.PI / 2 + 0.14, 0, 0]}
              visible={false}>
              <boxGeometry args={[0.11, 1.56, 0.17]} />
              <meshBasicMaterial color="#34d399" transparent opacity={0.56} toneMapped={false} />
            </mesh>
          )}
          <mesh
            ref={lHandTrailRef}
            position={[0, -0.36, 0.48]}
            rotation={[Math.PI / 2, 0, 0]}
            visible={false}>
            <coneGeometry args={[0.17, 1.38, 6, 1, true]} />
            <meshBasicMaterial
              color={auraPalette.lTrail}
              transparent
              opacity={0.85}
              side={THREE.DoubleSide}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              toneMapped={false}
            />
            <mesh>
              <coneGeometry args={[0.075, 1.25, 6, 1, true]} />
              <meshBasicMaterial
                color="#ffffff"
                transparent
                opacity={0.9}
                blending={THREE.AdditiveBlending}
                depthWrite={false}
                toneMapped={false}
              />
            </mesh>
          </mesh>
        </>,
        rig.lElbow,
      )}

      {/* RIGHT ELBOW VFX PORTAL */}
      {createPortal(
        <>
          {heroId === 'kaze' && (
            <group ref={overheadVortexRef} position={[0, -0.62, 0]} visible={false}>
              <mesh>
                <icosahedronGeometry args={[0.34, 1]} />
                <meshBasicMaterial color="#ffffff" toneMapped={false} />
              </mesh>
              {[0, 1, 2, 3].map((bi) => (
                <mesh key={`ovb-${bi}`} rotation={[0, (bi * Math.PI) / 2, 0]}>
                  <boxGeometry args={[1.65, 0.07, 0.28]} />
                  <meshBasicMaterial
                    color={bi % 2 === 0 ? '#22d3ee' : '#a5f3fc'}
                    transparent
                    opacity={0.9}
                    blending={THREE.AdditiveBlending}
                    depthWrite={false}
                    toneMapped={false}
                  />
                </mesh>
              ))}
              <mesh rotation={[Math.PI / 2, 0, 0]}>
                <torusGeometry args={[0.8, 0.085, 6, 18]} />
                <meshBasicMaterial color="#cffafe" toneMapped={false} />
              </mesh>
            </group>
          )}
        </>,
        rig.rElbow,
      )}

      {/* RIGHT FIST VFX PORTAL */}
      {createPortal(
        <>
          {heroId === 'vector' && (
            <>
              <mesh ref={vectorFlameFistRef} visible={false}>
                <dodecahedronGeometry args={[0.28, 1]} />
                <meshBasicMaterial color="#f97316" transparent opacity={0.78} toneMapped={false} />
              </mesh>
              <group ref={vectorCrimsonFistRef} visible={false}>
                <mesh castShadow>
                  <boxGeometry args={[0.26, 0.28, 0.27]} />
                  <meshStandardMaterial
                    color="#18080c"
                    emissive="#dc2626"
                    emissiveIntensity={1.65}
                    roughness={0.22}
                    metalness={0.78}
                    toneMapped={false}
                  />
                </mesh>
                <mesh position={[0, -0.02, -0.14]}>
                  <boxGeometry args={[0.23, 0.14, 0.06]} />
                  <meshBasicMaterial color="#ff2a4a" toneMapped={false} />
                </mesh>
                <mesh>
                  <icosahedronGeometry args={[0.22, 1]} />
                  <meshBasicMaterial color="#ef4444" transparent opacity={0.45} wireframe toneMapped={false} />
                </mesh>
              </group>
              <group ref={vectorFistArcsRef} visible={false}>
                <mesh rotation={[0.4, 0, 0.7]}>
                  <torusGeometry args={[0.26, 0.024, 5, 10]} />
                  <meshBasicMaterial color="#dc2626" toneMapped={false} />
                </mesh>
                <mesh rotation={[-0.6, 0.5, -0.4]}>
                  <torusGeometry args={[0.22, 0.022, 5, 8]} />
                  <meshBasicMaterial color="#18080c" toneMapped={false} />
                </mesh>
                <mesh position={[0.12, -0.06, -0.14]} rotation={[0.5, 0.2, 0.9]}>
                  <boxGeometry args={[0.38, 0.028, 0.028]} />
                  <meshBasicMaterial color="#ff2a4a" toneMapped={false} />
                </mesh>
              </group>
            </>
          )}
          {heroId === 'aether' && (
            <>
              <mesh ref={aetherBlueOrbRef} position={[0, -0.16, -0.14]} visible={false}>
                <icosahedronGeometry args={[0.28, 1]} />
                <meshBasicMaterial color="#00bfff" toneMapped={false} />
              </mesh>
              <mesh ref={aetherRightRedBeadRef} position={[0, -0.16, -0.16]} visible={false}>
                <icosahedronGeometry args={[0.22, 1]} />
                <meshBasicMaterial color="#ff2a4b" toneMapped={false} />
              </mesh>
              <group ref={aetherCrossedFingersRef} position={[0, -0.16, -0.04]} visible={false}>
                <mesh position={[-0.03, -0.1, 0]} rotation={[0, 0, -0.22]}>
                  <boxGeometry args={[0.042, 0.24, 0.042]} />
                  <meshBasicMaterial color="#e0f2fe" toneMapped={false} />
                </mesh>
                <mesh position={[0.03, -0.1, -0.03]} rotation={[0, 0, 0.26]}>
                  <boxGeometry args={[0.042, 0.24, 0.042]} />
                  <meshBasicMaterial color="#7dd3fc" toneMapped={false} />
                </mesh>
              </group>
            </>
          )}
          {heroId === 'kensai' && (
            <mesh
              ref={kensaiBladeFlameRRef}
              position={[0, -0.02, -0.82]}
              rotation={[Math.PI / 2 + 0.14, 0, 0]}
              visible={false}>
              <boxGeometry args={[0.11, 1.56, 0.17]} />
              <meshBasicMaterial color="#10b981" transparent opacity={0.58} toneMapped={false} />
            </mesh>
          )}
          <mesh
            ref={rHandTrailRef}
            position={[0, -0.02, 0.54]}
            rotation={[Math.PI / 2, 0, 0]}
            visible={false}>
            <coneGeometry args={[0.19, 1.55, 6, 1, true]} />
            <meshBasicMaterial
              color={auraPalette.rTrail}
              transparent
              opacity={0.88}
              side={THREE.DoubleSide}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              toneMapped={false}
            />
            <mesh>
              <coneGeometry args={[0.085, 1.4, 6, 1, true]} />
              <meshBasicMaterial
                color="#ffffff"
                transparent
                opacity={0.92}
                blending={THREE.AdditiveBlending}
                depthWrite={false}
                toneMapped={false}
              />
            </mesh>
          </mesh>
        </>,
        rig.rFistGroup,
      )}

      {/* RIGHT KNEE VFX PORTAL */}
      {createPortal(
        <mesh
          ref={rFootTrailRef}
          position={[0, -0.36, 0.56]}
          rotation={[Math.PI / 2, 0, 0]}
          visible={false}>
          <coneGeometry args={[0.18, 1.48, 6, 1, true]} />
          <meshBasicMaterial
            color={auraPalette.fTrail}
            transparent
            opacity={0.88}
            side={THREE.DoubleSide}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            toneMapped={false}
          />
          <mesh>
            <coneGeometry args={[0.08, 1.32, 6, 1, true]} />
            <meshBasicMaterial
              color="#ffffff"
              transparent
              opacity={0.9}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              toneMapped={false}
            />
          </mesh>
        </mesh>,
        rig.rKnee,
      )}
    </group>
  );
});
