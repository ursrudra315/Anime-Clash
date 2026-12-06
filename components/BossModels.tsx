import {useFrame} from '@react-three/fiber';
import React, {useEffect, useMemo, useRef} from 'react';
import * as THREE from 'three';
import type {BossKind} from '../types';
import {createSeededRandom} from '../utils';
import {buildKairoRig} from './KairoRigBuilder';
import {buildIgnisRig, buildKryosRig, buildVoltusRig} from './NewVillainRigs';
import {buildRyujinRig} from './RyujinRigBuilder';
import {buildTitanXRig} from './TitanXRigBuilder';
import {buildVexusRig} from './VexusRigBuilder';

export interface BossAnimState {
  speed: number;
  attackKind:
    | 'idle'
    | 'swing1'
    | 'swing2'
    | 'swing3'
    | 'slam'
    | 'dash'
    | 'laser'
    | 'lightning'
    | 'boomerangCharge'
    | 'crescentCharge'
    | 'kick'
    | 'stompCharge'
    | 'throw'
    | 'voidBarrage'
    | 'meteorSnap'
    | 'palmSpike';
  attackTimer: number;
  hitFlash: number;
  phase2: boolean;
  stunned: boolean;
  whiffStumble?: boolean;
  thrusterLunge?: boolean;
  heavyRecoil?: boolean;
  superArmor?: boolean;
  kairoTelegraphCrouch?: boolean;
  kairoBatonInFlight?: boolean;
  kairoSwaggerTimer?: number;
  ryujinMistFade?: boolean;
  ryujinGuardHoldTimer?: number;
  ryujinTelegraphGlint?: boolean;
  titanCannonPitch?: number;
  titanCannonRecoil?: number;
  titanLockOnGlow?: boolean;
  titanStompCharge?: boolean;
  titanTelegraphCrouch?: boolean;
  titanBoostSlide?: boolean;
  titanSkyGrabHold?: boolean;
  vexusBarrageCharge?: boolean;
  vexusMeteorSnap?: boolean;
  vexusCaptureHold?: boolean;
  vexusBlinkFade?: boolean;
  royalIntroMode?: 'none' | 'lead' | 'flank';
  royalIntroTime?: number;
}

/** Procedural brushed steel / galaxy armor PBR texture for bosses. */
function createBossArmorTexture(kind: BossKind): {
  map: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
} {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d')!;
  const cb = document.createElement('canvas');
  cb.width = cb.height = 256;
  const bCtx = cb.getContext('2d')!;

  const rng = createSeededRandom(5050 + kind.length * 37);

  if (kind === 'voidOverlord') {
    const gr = ctx.createLinearGradient(0, 0, 256, 256);
    gr.addColorStop(0, '#070412');
    gr.addColorStop(0.5, '#1e0b3a');
    gr.addColorStop(1, '#05020d');
    ctx.fillStyle = gr;
    ctx.fillRect(0, 0, 256, 256);
    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 200; i++) {
      ctx.fillStyle =
        i % 4 === 0 ? '#e879f9' : i % 3 === 0 ? '#7dd3fc' : '#ffffff';
      ctx.beginPath();
      ctx.arc(rng() * 256, rng() * 256, 0.8 + rng() * 1.9, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    const base =
      kind === 'cyberBruiser'
        ? '#1f2937'
        : kind === 'cyberSamurai'
          ? '#7f1d1d'
          : '#475569';
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, 256, 256);
    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, 256, 256);

    // Brushed metallic grain & riveted armor seams
    for (let i = 0; i < 1800; i++) {
      ctx.fillStyle = rng() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.09)';
      ctx.fillRect(rng() * 256, rng() * 256, 8, 1.5);
    }
    ctx.strokeStyle = 'rgba(0,0,0,0.55)';
    ctx.lineWidth = 4;
    ctx.strokeRect(12, 12, 232, 110);
    ctx.strokeRect(12, 134, 232, 110);
    bCtx.strokeStyle = '#282828';
    bCtx.lineWidth = 5;
    bCtx.strokeRect(12, 12, 232, 110);
    bCtx.strokeRect(12, 134, 232, 110);
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const bump = new THREE.CanvasTexture(cb);
  return {map, bump};
}

/**
 * Realistic Sculpted PBR Articulated Boss Rush Villains with anatomical/armored limbs,
 * knee & elbow joints, hydraulic pistons, forged glowing weapons, and flinch recoil!
 * Authored facing -Z with feet grounded strictly at local y = 0.
 */
/** Dedicated Animated Wrapper for KAIRO ("Cyber Enforcer") using `buildKairoRig()`. */
const KairoBossModel = React.memo(function KairoBossModel({
  animRef,
}: {
  animRef: React.MutableRefObject<BossAnimState>;
}) {
  const rig = useMemo(() => buildKairoRig(), []);
  const enrageAuraRef = useRef<THREE.Group>(null);
  const superArmorAuraRef = useRef<THREE.Group>(null);

  useEffect(() => () => rig.dispose(), [rig]);

  useFrame(({clock}) => {
    const t = clock.getElapsedTime();
    const a = animRef.current;
    const baseHipY = 0.96;
    const moving = a.speed > 1.5;
    const freq = 9.8;
    const amp = moving ? 0.72 : 0;

    // Default KAIRO Aggressive Stalking / Idle Brawler Poise (Strictly +X forward toward -Z!)
    let hipY = moving
      ? baseHipY - 0.04 + Math.abs(Math.sin(t * freq)) * 0.1
      : baseHipY - 0.08 + Math.sin(t * 2.8) * 0.02;
    let hipZ = 0;
    // Fast Sprint / Flank Rush: Heavy aggressive 26° (-0.454 rad) forward lean!
    let hipRotX = moving ? -0.454 : -0.14;
    let hipRotZ = 0;
    let squashX = 1;
    let squashY = 1;
    let squashZ = 1;
    let torsoRotX = a.stunned
      ? 0.48 + Math.sin(t * 26) * 0.14
      : a.hitFlash > 0
        ? 0.34
        : moving
          ? -0.08
          : -0.12;
    let torsoRotY = moving ? Math.sin(t * freq) * 0.18 : -0.22;
    let headRotX = a.stunned ? -0.28 : 0;
    let headRotY = moving ? 0 : 0.2;
    let headRotZ = a.stunned ? Math.sin(t * 22) * 0.2 : 0;

    let lHipX = moving ? Math.sin(t * freq) * amp : 0.34;
    let lKneeX = moving ? -Math.max(0.1, Math.sin(t * freq) * amp * 1.1 + 0.3) : -0.58;
    let rHipX = moving ? -Math.sin(t * freq) * amp : -0.26;
    let rKneeX = moving ? -Math.max(0.1, -Math.sin(t * freq) * amp * 1.1 + 0.3) : -0.46;

    // Idle: Left armored fist clenched low, right arm resting plasma baton lazily across right shoulder!
    // Sprint: Baton angled low behind him (-X) scraping sparks across wet asphalt!
    let lX = moving ? -Math.sin(t * freq) * amp * 0.85 : 0.36;
    let lZ = 0.24;
    let lEX = moving ? 0.72 : 0.88;
    let rX = moving ? -0.92 : 2.15;
    let rZ = moving ? -0.32 : -0.24;
    let rEX = moving ? 0.22 : 1.32;
    let batonSpin = Math.PI / 2 + (moving ? -0.32 : 0.35);
    let rArmStretch = 1;

    // Brief 0.25s shoulder-rest swagger after finishing 2-hit Plasma Baton Flurry cleanly
    if ((a.kairoSwaggerTimer ?? 0) > 0 && a.attackTimer <= 0) {
      torsoRotY = -0.34;
      headRotY = 0.28;
      headRotZ = 0.14;
      rX = 2.18;
      rZ = -0.26;
      rEX = 1.34;
      batonSpin = Math.PI / 2 + 0.38;
    }

    if (a.attackTimer > 0) {
      if (a.attackKind === 'swing1') {
        // Hit 1: Fast horizontal crimson baton sweep (+X forward!)
        hipY = baseHipY - 0.14;
        hipZ = -0.46;
        hipRotX = -0.32;
        hipRotZ = 0.2;
        torsoRotY = 1.24;
        headRotY = -0.95;
        squashZ = 1.18;
        rX = 1.62;
        rZ = 0.88;
        rEX = 0.08;
        rArmStretch = 1.28;
        lX = -0.82;
        lZ = 0.4;
      } else if (a.attackKind === 'swing2') {
        // Hit 2: Twisting diagonal downward strike!
        hipY = baseHipY - 0.16;
        hipZ = -0.52;
        hipRotX = -0.36;
        hipRotZ = -0.22;
        torsoRotY = -1.2;
        headRotY = 0.92;
        squashZ = 1.18;
        rX = 1.18;
        rZ = -1.04;
        rEX = 0.08;
        rArmStretch = 1.3;
        lX = 0.96;
        lZ = 0.52;
      } else if (a.attackKind === 'slam') {
        // Heavy Seismic Baton Slam (0.55s gold Super-Armor telegraph raising baton high -> asphalt slam!)
        const slamWind = a.attackTimer > 0.36;
        if (slamWind) {
          hipY = baseHipY + 0.22;
          hipRotX = 0.24;
          torsoRotX = 0.22;
          squashY = 1.18;
          lX = 2.75;
          rX = 2.75;
          lZ = 0.32;
          rZ = -0.32;
          lEX = 0.2;
          rEX = 0.2;
        } else {
          hipY = 0.56;
          hipZ = -0.56;
          hipRotX = -0.56;
          torsoRotX = -0.36;
          squashX = 1.28;
          squashY = 0.72;
          squashZ = 1.28;
          lX = 1.18;
          rX = 1.18;
          lEX = 0.08;
          rEX = 0.08;
          rArmStretch = 1.24;
        }
      } else if (a.attackKind === 'boomerangCharge') {
        // Anti-Air Overcharged Baton Boomerang: Plants boots wide aiming skyward charging baton bright red!
        hipY = baseHipY - 0.14;
        torsoRotY = -0.78;
        headRotY = 0.65;
        headRotX = -0.24;
        lHipX = 0.45;
        lKneeX = -0.75;
        rHipX = -0.38;
        rKneeX = -0.68;
        rX = 2.48;
        rZ = -0.42;
        rEX = 0.35;
        lX = 1.15;
        lEX = 0.45;
      }
    }

    // Riot Wall-Breaker 0.75s Low Crouch Telegraph scraping baton along wet asphalt!
    if (a.kairoTelegraphCrouch) {
      hipY = 0.56;
      hipRotX = -0.44;
      torsoRotX = -0.22;
      torsoRotY = -0.38;
      headRotY = 0.34;
      headRotX = 0;
      lHipX = 1.02;
      lKneeX = -1.52;
      rHipX = -0.54;
      rKneeX = -1.24;
      lX = 0.92;
      lEX = 0.52;
      rX = -0.96;
      rZ = -0.28;
      rEX = 0.14;
      batonSpin = Math.PI / 2 - 0.55;
    }

    // Heavy Bent-Back Recoil / Dedicated 0.9s Whiff Stumble Forward Skid & Knee-Brace Recovery!
    if (a.heavyRecoil) {
      hipY = baseHipY - 0.14;
      hipZ = 0.24;
      hipRotX = 0.34;
      torsoRotX = 0.68 + Math.sin(t * 32) * 0.08;
      headRotX = -0.38;
      lX = -1.15;
      lZ = 0.85;
      rX = -1.05;
      rZ = -0.85;
    } else if (a.whiffStumble) {
      const wob = Math.sin(t * 18);
      hipY = 0.58;
      hipZ = -0.24;
      hipRotX = -0.46;
      hipRotZ = wob * 0.14;
      torsoRotX = -0.36;
      torsoRotY = wob * 0.28;
      headRotX = 0.18;
      headRotZ = -wob * 0.18;
      // Knee-brace recovery stance!
      lHipX = 1.08;
      lKneeX = -1.56;
      rHipX = -0.58;
      rKneeX = -1.32;
      lX = 1.12;
      lZ = 0.35;
      lEX = 0.42;
      rX = -0.88 - wob * 0.35;
      rZ = -0.58;
      rEX = 0.22;
    }

    // 3.2-SECOND ROYAL DROP-POD ENTRY CHOREOGRAPHY!
    const rMode = a.royalIntroMode ?? 'none';
    const rt = a.royalIntroTime ?? 0;
    if (rMode === 'flank') {
      hipY = baseHipY - 0.08;
      torsoRotX = -0.1;
      torsoRotY = -0.26;
      headRotY = 0.22;
      headRotX = 0;
      lHipX = 0.24;
      lKneeX = -0.44;
      rHipX = -0.2;
      rKneeX = -0.38;
      lX = 0.48;
      lZ = 0.24;
      lEX = 0.85;
      rX = 2.12;
      rZ = -0.24;
      rEX = 1.3;
    } else if (rMode === 'lead') {
      // Shot 2 (1.0–2.3s): Stalks through red steam -> spins plasma baton once -> locks casually across right shoulder + 12° head tilt!
      // Shot 3 (2.3–3.2s): Drops baton downward with sharp electric crackle!
      const walkPh = rt >= 1.0 && rt < 1.65 ? Math.sin((rt - 1.0) * 11) : 0;
      hipY = baseHipY - 0.04 + Math.abs(walkPh) * 0.045;
      hipRotX = -0.06;
      torsoRotX = 0;
      torsoRotY = -0.28;
      headRotX = 0;
      headRotY = 0.24;
      headRotZ = rt >= 1.55 && rt < 2.55 ? 0.21 : 0; // Exact 12-degree sideways menacing head tilt!
      lHipX = walkPh * 0.38;
      rHipX = -walkPh * 0.38;
      lKneeX = -0.18;
      rKneeX = -0.18;
      lX = 0.22;
      lZ = 0.22;
      lEX = 0.48;
      if (rt < 1.65) {
        // Spins glowing red plasma baton once cleanly in front!
        rX = 1.15;
        rZ = -0.28;
        rEX = 0.62;
        batonSpin = Math.PI / 2 + Math.max(0, (rt - 1.05) / 0.58) * Math.PI * 2;
      } else if (rt < 2.3) {
        // Locks plasma baton casually across his right shoulder!
        rX = 2.18;
        rZ = -0.24;
        rEX = 1.34;
        batonSpin = Math.PI / 2 + 0.36;
      } else {
        // Drops baton swiftly downward with sharp electric crackle!
        const dropT = Math.min(1, (rt - 2.3) / 0.32);
        rX = THREE.MathUtils.lerp(2.18, 0.36, dropT);
        rZ = -0.32;
        rEX = THREE.MathUtils.lerp(1.34, 0.22, dropT);
        batonSpin = Math.PI / 2 - 0.15;
      }
    }

    const lerpRate = rMode !== 'none' ? 0.24 : a.attackTimer > 0 ? 0.58 : 0.34;
    rig.hips.position.y = THREE.MathUtils.lerp(rig.hips.position.y, hipY, lerpRate);
    rig.hips.position.z = THREE.MathUtils.lerp(rig.hips.position.z, hipZ, lerpRate);
    rig.hips.rotation.x = THREE.MathUtils.lerp(rig.hips.rotation.x, hipRotX, lerpRate);
    rig.hips.rotation.z = THREE.MathUtils.lerp(rig.hips.rotation.z, hipRotZ, lerpRate);
    rig.hips.scale.set(
      THREE.MathUtils.lerp(rig.hips.scale.x, squashX, 0.42),
      THREE.MathUtils.lerp(rig.hips.scale.y, squashY, 0.42),
      THREE.MathUtils.lerp(rig.hips.scale.z, squashZ, 0.42),
    );
    rig.lHip.rotation.x = THREE.MathUtils.lerp(rig.lHip.rotation.x, lHipX, lerpRate);
    rig.lKnee.rotation.x = THREE.MathUtils.lerp(rig.lKnee.rotation.x, lKneeX, lerpRate);
    rig.rHip.rotation.x = THREE.MathUtils.lerp(rig.rHip.rotation.x, rHipX, lerpRate);
    rig.rKnee.rotation.x = THREE.MathUtils.lerp(rig.rKnee.rotation.x, rKneeX, lerpRate);
    rig.lShoulder.rotation.x = THREE.MathUtils.lerp(rig.lShoulder.rotation.x, lX, lerpRate);
    rig.lShoulder.rotation.z = THREE.MathUtils.lerp(rig.lShoulder.rotation.z, lZ, lerpRate);
    rig.rShoulder.rotation.x = THREE.MathUtils.lerp(rig.rShoulder.rotation.x, rX, lerpRate);
    rig.rShoulder.rotation.z = THREE.MathUtils.lerp(rig.rShoulder.rotation.z, rZ, lerpRate);
    rig.lElbow.rotation.x = THREE.MathUtils.lerp(rig.lElbow.rotation.x, lEX, lerpRate);
    rig.rElbow.rotation.x = THREE.MathUtils.lerp(rig.rElbow.rotation.x, rEX, lerpRate);
    rig.rElbow.scale.y = THREE.MathUtils.lerp(rig.rElbow.scale.y, rArmStretch, 0.55);
    rig.torso.rotation.x = THREE.MathUtils.lerp(rig.torso.rotation.x, torsoRotX, lerpRate);
    rig.torso.rotation.y = THREE.MathUtils.lerp(rig.torso.rotation.y, torsoRotY, lerpRate);
    rig.head.rotation.x = THREE.MathUtils.lerp(rig.head.rotation.x, headRotX, lerpRate);
    rig.head.rotation.y = THREE.MathUtils.lerp(rig.head.rotation.y, headRotY, lerpRate);
    rig.head.rotation.z = THREE.MathUtils.lerp(rig.head.rotation.z, headRotZ, lerpRate);

    // Baton Visibility (hides cleanly while Overcharged Baton Boomerang is in mid-air flight!) & Spin
    rig.setBatonVisible(!a.kairoBatonInFlight);
    rig.batonMesh.rotation.x = batonSpin;
    const batonHot =
      a.attackKind === 'boomerangCharge' || Boolean(a.kairoTelegraphCrouch) || Boolean(a.superArmor);
    rig.batonShaftMat.color.set(batonHot ? '#ff5570' : '#ff1e3c');

    // Animated Horizontal Crimson Visor Scanner Bar (sweeps continuously & flares brightly on Super-Armor, Telegraph & Royal Entry!)
    const visorFlare =
      Boolean(a.superArmor) ||
      Boolean(a.kairoTelegraphCrouch) ||
      a.attackKind === 'boomerangCharge' ||
      (rMode === 'lead' && rt >= 1.2 && rt <= 2.9);
    const scanFreq = visorFlare ? 13 : 5.2;
    rig.scannerBar.position.x = Math.sin(t * scanFreq) * 0.14;
    const scX = visorFlare ? 1.85 + Math.sin(t * 36) * 0.35 : 0.9;
    const scY = visorFlare ? 1.35 : 0.72;
    rig.scannerBar.scale.set(scX, scY, 1);
    rig.scannerBarMat.color.set(visorFlare ? '#ffffff' : '#ff5570');
    rig.visorMat.emissiveIntensity = visorFlare ? 1.85 : 0.75;
    rig.coreStripMat.emissiveIntensity = visorFlare || a.phase2 ? 3.8 : 2.1;

    // Super-Armor & Phase 2 Aura + Hit-Flash / Whiff Stumble Emissive Feedback
    if (enrageAuraRef.current) {
      enrageAuraRef.current.visible = a.phase2;
      if (a.phase2) {
        const pulse = 1.0 + Math.sin(t * 14) * 0.1;
        enrageAuraRef.current.scale.set(pulse, pulse * 1.15, pulse);
        enrageAuraRef.current.rotation.y = t * 4.5;
      }
    }
    if (superArmorAuraRef.current) {
      const sa = Boolean(a.superArmor);
      superArmorAuraRef.current.visible = sa;
      if (sa) {
        const sp = 1.0 + Math.sin(t * 22) * 0.06;
        superArmorAuraRef.current.scale.set(sp, sp, sp);
        superArmorAuraRef.current.rotation.y = -t * 4.2;
      }
    }
    const emTarget =
      a.hitFlash > 0.09
        ? {c: '#ffffff', i: 2.5}
        : a.whiffStumble
          ? {c: '#fb923c', i: 0.7 + Math.sin(t * 20) * 0.22}
          : a.superArmor
            ? {c: '#fbbf24', i: 0.95 + Math.sin(t * 24) * 0.3}
            : {c: '#000000', i: 0};
    rig.torsoFrontMat.emissive.set(emTarget.c);
    rig.torsoFrontMat.emissiveIntensity = emTarget.i;
    rig.torsoBackMat.emissive.set(emTarget.c);
    rig.torsoBackMat.emissiveIntensity = emTarget.i;
  });

  return (
    <group scale={[1.5, 1.5, 1.5]}>
      <primitive object={rig.root} />
      {/* Gold Super-Armor Telegraph Shell */}
      <group ref={superArmorAuraRef} position={[0, 1.35, 0]} visible={false}>
        <mesh>
          <cylinderGeometry args={[0.92, 0.96, 1.9, 10, 1, true]} />
          <meshBasicMaterial
            color="#fbbf24"
            transparent
            opacity={0.28}
            side={THREE.DoubleSide}
            toneMapped={false}
          />
        </mesh>
        <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, -0.35, 0]}>
          <torusGeometry args={[1.05, 0.06, 6, 20]} />
          <meshBasicMaterial color="#fde047" toneMapped={false} />
        </mesh>
      </group>
      {/* Phase 2 Enrage Crimson Aura */}
      <group ref={enrageAuraRef} position={[0, 1.25, 0]} visible={false}>
        <mesh>
          <coneGeometry args={[1.22, 2.7, 10, 1, true]} />
          <meshBasicMaterial
            color="#ff2442"
            transparent
            opacity={0.34}
            side={THREE.DoubleSide}
            toneMapped={false}
          />
        </mesh>
        <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, -0.25, 0]}>
          <torusGeometry args={[1.25, 0.08, 6, 22]} />
          <meshBasicMaterial color="#ff2442" toneMapped={false} />
        </mesh>
      </group>
    </group>
  );
});

/** Dedicated Animated Wrapper for RYUJIN ("Crimson Blade") using `buildRyujinRig()`. */
const RyujinBossModel = React.memo(function RyujinBossModel({
  animRef,
}: {
  animRef: React.MutableRefObject<BossAnimState>;
}) {
  const rig = useMemo(() => buildRyujinRig(), []);
  const enrageAuraRef = useRef<THREE.Group>(null);
  const superArmorAuraRef = useRef<THREE.Group>(null);

  useEffect(() => () => rig.dispose(), [rig]);

  useFrame(({clock}) => {
    const t = clock.getElapsedTime();
    const a = animRef.current;
    const baseHipY = 0.95;
    const moving = a.speed > 1.5;
    const freq = 11.5;
    const amp = moving ? 0.68 : 0;

    // Cold upright samurai guard stance (left hand near left-hip scabbard, right katana angled low at side; +X forward toward -Z!)
    let hipY = moving
      ? baseHipY - 0.04 + Math.abs(Math.sin(t * freq)) * 0.08
      : baseHipY - 0.04 + Math.sin(t * 2.4) * 0.015;
    let hipZ = 0;
    let hipRotX = moving ? -0.34 : -0.04;
    let hipRotZ = 0;
    let squashX = 1;
    let squashY = 1;
    let squashZ = 1;
    let torsoRotX = a.stunned
      ? 0.45 + Math.sin(t * 26) * 0.14
      : a.hitFlash > 0
        ? 0.32
        : 0;
    let torsoRotY = moving ? Math.sin(t * freq) * 0.14 : 0.32;
    let headRotX = a.stunned ? -0.25 : 0;
    let headRotY = moving ? 0 : -0.28;
    let headRotZ = a.stunned ? Math.sin(t * 22) * 0.18 : 0;

    let lHipX = moving ? Math.sin(t * freq) * amp : 0.22;
    let lKneeX = moving ? -Math.max(0.08, Math.sin(t * freq) * amp * 1.1 + 0.26) : -0.38;
    let rHipX = moving ? -Math.sin(t * freq) * amp : -0.2;
    let rKneeX = moving ? -Math.max(0.08, -Math.sin(t * freq) * amp * 1.1 + 0.26) : -0.34;

    // Left hand resting near left-hip scabbard; right hand holding glowing katana angled low at side (swept back when dashing!)
    let lX = moving ? -0.68 : -0.18;
    let lZ = moving ? 0.28 : 0.22;
    let lEX = moving ? 0.38 : 1.05;
    let rX = moving ? -1.08 : -0.36;
    let rZ = moving ? -0.36 : -0.44;
    let rEX = moving ? 0.18 : 0.34;
    let rArmStretch = 1;
    let scarfBoost = 0;

    // Cold 0.25s samurai guard hold right after finishing 3-hit Flash Katana Rush!
    if ((a.ryujinGuardHoldTimer ?? 0) > 0 && a.attackTimer <= 0) {
      torsoRotY = 0.48;
      headRotY = -0.42;
      lX = -0.16;
      lEX = 1.15;
      rX = 0.68;
      rZ = -0.24;
      rEX = 0.72;
    }

    if (a.attackTimer > 0) {
      if (a.attackKind === 'swing1') {
        // Hit 1: Quick rising diagonal crimson sweep (+X forward!)
        hipY = baseHipY - 0.12;
        hipZ = -0.48;
        hipRotX = -0.3;
        hipRotZ = 0.18;
        torsoRotY = 1.24;
        headRotY = -0.96;
        rX = 1.95;
        rZ = 0.85;
        rEX = 0.06;
        rArmStretch = 1.28;
        lX = -0.78;
        scarfBoost = 1.6;
      } else if (a.attackKind === 'swing2') {
        // Hit 2: Spinning horizontal cross-step slash!
        hipY = baseHipY - 0.14;
        hipZ = -0.52;
        hipRotX = -0.34;
        hipRotZ = -0.22;
        torsoRotY = -1.26;
        headRotY = 1.0;
        rX = 1.48;
        rZ = -1.12;
        rEX = 0.06;
        rArmStretch = 1.32;
        lX = 0.75;
        scarfBoost = 1.9;
      } else if (a.attackKind === 'swing3' || a.attackKind === 'slam') {
        // Hit 3: Crisp overhead downward arc leaving cooling orange-red scorch line!
        const wind = a.attackTimer > 0.26;
        if (wind) {
          hipY = baseHipY + 0.16;
          hipRotX = 0.18;
          rX = 2.86;
          rZ = -0.18;
          rEX = 0.14;
          lX = 1.25;
        } else {
          hipY = 0.66;
          hipZ = -0.62;
          hipRotX = -0.52;
          torsoRotX = -0.28;
          rX = 0.92;
          rZ = 0.12;
          rEX = 0.06;
          rArmStretch = 1.34;
          lX = -0.88;
        }
        scarfBoost = 2.2;
      } else if (a.attackKind === 'crescentCharge') {
        // Ranged / Anti-Air Crimson Crescent Fan Telegraph (0.4s): Draws katana low across left hip!
        hipY = baseHipY - 0.16;
        hipRotX = -0.24;
        torsoRotY = -1.05;
        headRotY = 0.9;
        lHipX = 0.52;
        lKneeX = -0.92;
        rHipX = -0.44;
        rKneeX = -0.78;
        lX = -0.14;
        lEX = 1.15;
        rX = 0.62;
        rZ = 0.88;
        rEX = 0.68;
        scarfBoost = 1.3;
      } else if (a.attackKind === 'kick') {
        // Upper-Floor Building Breach Diagonal Kick!
        hipY = baseHipY + 0.14;
        hipRotX = 0.42;
        torsoRotY = -0.65;
        rHipX = 1.72;
        rKneeX = -0.05;
        lHipX = -0.58;
        lKneeX = -0.78;
        rX = -0.95;
        lX = 0.95;
        scarfBoost = 2.4;
      }
    }

    // Crimson Tower Cleave 0.75s Dodgeable Telegraph: Katana angled diagonally across glowing oni mask!
    if (a.ryujinTelegraphGlint) {
      hipY = baseHipY - 0.12;
      hipRotX = -0.22;
      torsoRotY = 0.45;
      headRotY = -0.38;
      headRotX = 0;
      lX = -0.18;
      lEX = 1.12;
      rX = 1.34;
      rZ = 0.68;
      rEX = 0.64;
      scarfBoost = 1.9;
    }

    // Heavy Bent-Back Recoil / Dedicated 0.9s Over-Extended Blade-Recovery Whiff Stumble!
    if (a.heavyRecoil) {
      hipY = baseHipY - 0.14;
      hipZ = 0.24;
      hipRotX = 0.34;
      torsoRotX = 0.68 + Math.sin(t * 32) * 0.08;
      headRotX = -0.38;
      lX = -1.15;
      lZ = 0.85;
      rX = -1.05;
      rZ = -0.85;
    } else if (a.whiffStumble) {
      // Dedicated 0.9s Over-Extended Blade-Recovery Skid!
      const wob = Math.sin(t * 18);
      hipY = 0.64;
      hipZ = -0.28;
      hipRotX = -0.46;
      hipRotZ = wob * 0.14;
      torsoRotX = -0.34;
      torsoRotY = 0.92 + wob * 0.24;
      headRotX = 0.12;
      headRotY = -0.68;
      lHipX = 1.04;
      lKneeX = -1.48;
      rHipX = -0.64;
      rKneeX = -1.24;
      // Right blade arm over-extended past centerline!
      rX = 1.62;
      rZ = 0.96;
      rEX = 0.08;
      lX = -0.86;
      lZ = 0.56;
      scarfBoost = 1.5;
    }

    // 3.2-SECOND CRIMSON LIGHTNING ROYAL ENTRY CHOREOGRAPHY!
    const rMode = a.royalIntroMode ?? 'none';
    const rt = a.royalIntroTime ?? 0;
    if (rMode === 'flank') {
      hipY = baseHipY - 0.05;
      torsoRotY = 0.38;
      headRotY = -0.32;
      headRotX = 0;
      lX = -0.18;
      lEX = 1.1;
      rX = -0.34;
      rZ = -0.44;
      rEX = 0.32;
    } else if (rMode === 'lead') {
      // Shot 1 (0.0–1.0s): Crouched on one knee inside smoking lightning mark!
      // Shot 2 (1.0–2.3s): Slowly rises drawing glowing crimson katana diagonally across glowing oni mask!
      // Shot 3 (2.3–3.2s): Flicks katana cleanly to his side sending horizontal wave of red embers!
      if (rt < 1.05) {
        hipY = 0.52;
        hipRotX = -0.34;
        torsoRotY = 0.42;
        headRotY = -0.36;
        headRotX = 0;
        lHipX = 1.15;
        lKneeX = -1.62;
        rHipX = -0.58;
        rKneeX = -1.36;
        lX = -0.16;
        lEX = 1.12;
        rX = 0.25;
        rZ = 0.42;
        rEX = 1.12;
      } else if (rt < 2.3) {
        const riseT = THREE.MathUtils.clamp((rt - 1.05) / 0.85, 0, 1);
        const drawT = THREE.MathUtils.clamp((rt - 1.2) / 0.72, 0, 1);
        hipY = THREE.MathUtils.lerp(0.52, baseHipY - 0.04, riseT);
        hipRotX = THREE.MathUtils.lerp(-0.34, -0.04, riseT);
        torsoRotY = THREE.MathUtils.lerp(0.42, 0.36, riseT);
        headRotY = THREE.MathUtils.lerp(-0.36, -0.32, riseT);
        headRotX = 0;
        lHipX = THREE.MathUtils.lerp(1.15, 0.2, riseT);
        lKneeX = THREE.MathUtils.lerp(-1.62, -0.34, riseT);
        rHipX = THREE.MathUtils.lerp(-0.58, -0.18, riseT);
        rKneeX = THREE.MathUtils.lerp(-1.36, -0.3, riseT);
        lX = -0.18;
        lEX = 1.14;
        // Draws glowing crimson katana diagonally across glowing oni mask (+X forward!)
        rX = THREE.MathUtils.lerp(0.25, 1.38, drawT);
        rZ = THREE.MathUtils.lerp(0.42, 0.66, drawT);
        rEX = THREE.MathUtils.lerp(1.12, 0.62, drawT);
        scarfBoost = 1.4;
      } else {
        // Shot 3: Flicks katana cleanly down/outward to his right side!
        const flickT = Math.min(1, (rt - 2.3) / 0.32);
        hipY = baseHipY - 0.04;
        torsoRotY = THREE.MathUtils.lerp(0.36, 0.22, flickT);
        headRotY = THREE.MathUtils.lerp(-0.32, -0.18, flickT);
        headRotX = 0;
        lHipX = 0.2;
        lKneeX = -0.34;
        rHipX = -0.18;
        rKneeX = -0.3;
        lX = -0.18;
        lEX = 1.1;
        rX = THREE.MathUtils.lerp(1.38, -0.32, flickT);
        rZ = THREE.MathUtils.lerp(0.66, -0.58, flickT);
        rEX = THREE.MathUtils.lerp(0.62, 0.26, flickT);
        scarfBoost = 2.1;
      }
    }

    const lerpRate = rMode !== 'none' ? 0.26 : a.attackTimer > 0 ? 0.58 : 0.34;
    rig.hips.position.y = THREE.MathUtils.lerp(rig.hips.position.y, hipY, lerpRate);
    rig.hips.position.z = THREE.MathUtils.lerp(rig.hips.position.z, hipZ, lerpRate);
    rig.hips.rotation.x = THREE.MathUtils.lerp(rig.hips.rotation.x, hipRotX, lerpRate);
    rig.hips.rotation.z = THREE.MathUtils.lerp(rig.hips.rotation.z, hipRotZ, lerpRate);
    rig.hips.scale.set(
      THREE.MathUtils.lerp(rig.hips.scale.x, squashX, 0.42),
      THREE.MathUtils.lerp(rig.hips.scale.y, squashY, 0.42),
      THREE.MathUtils.lerp(rig.hips.scale.z, squashZ, 0.42),
    );
    rig.lHip.rotation.x = THREE.MathUtils.lerp(rig.lHip.rotation.x, lHipX, lerpRate);
    rig.lKnee.rotation.x = THREE.MathUtils.lerp(rig.lKnee.rotation.x, lKneeX, lerpRate);
    rig.rHip.rotation.x = THREE.MathUtils.lerp(rig.rHip.rotation.x, rHipX, lerpRate);
    rig.rKnee.rotation.x = THREE.MathUtils.lerp(rig.rKnee.rotation.x, rKneeX, lerpRate);
    rig.lShoulder.rotation.x = THREE.MathUtils.lerp(rig.lShoulder.rotation.x, lX, lerpRate);
    rig.lShoulder.rotation.z = THREE.MathUtils.lerp(rig.lShoulder.rotation.z, lZ, lerpRate);
    rig.rShoulder.rotation.x = THREE.MathUtils.lerp(rig.rShoulder.rotation.x, rX, lerpRate);
    rig.rShoulder.rotation.z = THREE.MathUtils.lerp(rig.rShoulder.rotation.z, rZ, lerpRate);
    rig.lElbow.rotation.x = THREE.MathUtils.lerp(rig.lElbow.rotation.x, lEX, lerpRate);
    rig.rElbow.rotation.x = THREE.MathUtils.lerp(rig.rElbow.rotation.x, rEX, lerpRate);
    rig.rElbow.scale.y = THREE.MathUtils.lerp(rig.rElbow.scale.y, rArmStretch, 0.55);
    rig.torso.rotation.x = THREE.MathUtils.lerp(rig.torso.rotation.x, torsoRotX, lerpRate);
    rig.torso.rotation.y = THREE.MathUtils.lerp(rig.torso.rotation.y, torsoRotY, lerpRate);
    rig.head.rotation.x = THREE.MathUtils.lerp(rig.head.rotation.x, headRotX, lerpRate);
    rig.head.rotation.y = THREE.MathUtils.lerp(rig.head.rotation.y, headRotY, lerpRate);
    rig.head.rotation.z = THREE.MathUtils.lerp(rig.head.rotation.z, headRotZ, lerpRate);

    // Articulated 3-Segment Crimson Scarf & Split Haori Coat-Tails (negative X rotation streams cleanly backward +Z!)
    const wind = Math.min(1.4, a.speed * 0.055) + 0.16 + scarfBoost;
    rig.scarfSeg1.rotation.x = THREE.MathUtils.lerp(
      rig.scarfSeg1.rotation.x,
      -(Math.min(1.38, wind * 0.52) + Math.sin(t * 15) * 0.08),
      0.3,
    );
    rig.scarfSeg2.rotation.x = THREE.MathUtils.lerp(
      rig.scarfSeg2.rotation.x,
      -(Math.min(0.38, wind * 0.12) + Math.sin(t * 15 - 1.1) * 0.11),
      0.3,
    );
    rig.scarfSeg3.rotation.x = THREE.MathUtils.lerp(
      rig.scarfSeg3.rotation.x,
      -(Math.min(0.28, wind * 0.08) + Math.sin(t * 15 - 2.2) * 0.14),
      0.3,
    );
    rig.haoriBack.rotation.x = THREE.MathUtils.lerp(
      rig.haoriBack.rotation.x,
      -(Math.min(0.92, wind * 0.34) + Math.sin(t * 12) * 0.07),
      0.28,
    );
    rig.haoriL.rotation.x = THREE.MathUtils.lerp(rig.haoriL.rotation.x, -Math.min(0.45, wind * 0.16), 0.26);
    rig.haoriR.rotation.x = THREE.MathUtils.lerp(rig.haoriR.rotation.x, -Math.min(0.45, wind * 0.16), 0.26);

    // Partial Crimson Mist Dissolve (opacity 0.35 during flash-dash flanking!)
    rig.setMistOpacity(a.ryujinMistFade ? 0.35 : 1.0);

    // Blazing Crimson Eye Trails & Katana Flare during dashes, telegraphs & Crimson Lightning Entry!
    const eyeFlare =
      Boolean(a.ryujinMistFade) ||
      Boolean(a.ryujinTelegraphGlint) ||
      a.attackKind === 'crescentCharge' ||
      (rMode === 'lead' && rt >= 1.15 && rt <= 2.9);
    rig.eyeTrailGroup.visible = eyeFlare;
    if (eyeFlare) {
      const es = 1.0 + Math.sin(t * 42) * 0.28;
      rig.eyeTrailGroup.scale.set(es * 1.35, es * 0.85, 1);
    }
    rig.maskMat.emissiveIntensity = eyeFlare ? 1.35 : 0.48;
    rig.katanaEdgeMat.color.set(eyeFlare || a.attackTimer > 0 ? '#ff4d6d' : '#ff1e4d');

    // Phase 2 & Super-Armor Aura + Emissive Hit/Whiff Feedback
    if (enrageAuraRef.current) {
      enrageAuraRef.current.visible = a.phase2;
      if (a.phase2) {
        const pulse = 1.0 + Math.sin(t * 14) * 0.1;
        enrageAuraRef.current.scale.set(pulse, pulse * 1.15, pulse);
        enrageAuraRef.current.rotation.y = t * 4.5;
      }
    }
    if (superArmorAuraRef.current) {
      const sa = Boolean(a.superArmor);
      superArmorAuraRef.current.visible = sa;
      if (sa) {
        const sp = 1.0 + Math.sin(t * 22) * 0.06;
        superArmorAuraRef.current.scale.set(sp, sp, sp);
        superArmorAuraRef.current.rotation.y = -t * 4.2;
      }
    }
    const emTarget =
      a.hitFlash > 0.09
        ? {c: '#ffffff', i: 2.5}
        : a.whiffStumble
          ? {c: '#fb923c', i: 0.72 + Math.sin(t * 20) * 0.22}
          : a.superArmor
            ? {c: '#fbbf24', i: 0.95 + Math.sin(t * 24) * 0.3}
            : {c: '#000000', i: 0};
    rig.torsoFrontMat.emissive.set(emTarget.c);
    rig.torsoFrontMat.emissiveIntensity = emTarget.i;
    rig.torsoBackMat.emissive.set(emTarget.c);
    rig.torsoBackMat.emissiveIntensity = emTarget.i;
  });

  return (
    <group scale={[1.55, 1.55, 1.55]}>
      <primitive object={rig.root} />
      <group ref={superArmorAuraRef} position={[0, 1.35, 0]} visible={false}>
        <mesh>
          <cylinderGeometry args={[0.9, 0.94, 1.9, 10, 1, true]} />
          <meshBasicMaterial color="#fbbf24" transparent opacity={0.28} side={THREE.DoubleSide} toneMapped={false} />
        </mesh>
        <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, -0.35, 0]}>
          <torusGeometry args={[1.02, 0.06, 6, 20]} />
          <meshBasicMaterial color="#fde047" toneMapped={false} />
        </mesh>
      </group>
      <group ref={enrageAuraRef} position={[0, 1.25, 0]} visible={false}>
        <mesh>
          <coneGeometry args={[1.2, 2.7, 10, 1, true]} />
          <meshBasicMaterial color="#e11d48" transparent opacity={0.34} side={THREE.DoubleSide} toneMapped={false} />
        </mesh>
        <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, -0.25, 0]}>
          <torusGeometry args={[1.22, 0.08, 6, 22]} />
          <meshBasicMaterial color="#ff1e4d" toneMapped={false} />
        </mesh>
      </group>
    </group>
  );
});

/** Dedicated Animated Wrapper for TITAN-X ("Heavy Juggernaut") using `buildTitanXRig()`. */
const TitanXBossModel = React.memo(function TitanXBossModel({
  animRef,
}: {
  animRef: React.MutableRefObject<BossAnimState>;
}) {
  const rig = useMemo(() => buildTitanXRig(), []);
  const enrageAuraRef = useRef<THREE.Group>(null);
  const superArmorAuraRef = useRef<THREE.Group>(null);

  useEffect(() => () => rig.dispose(), [rig]);

  useFrame(({clock}) => {
    const t = clock.getElapsedTime();
    const a = animRef.current;
    const baseHipY = 1.0;
    const moving = a.speed > 1.2;
    const freq = 5.4;
    const amp = moving ? 0.44 : 0;

    // Default TITAN-X Heavy Hydraulic Juggernaut Idle & Ground-Shaking Strides (+X forward toward -Z!)
    let hipY = moving
      ? baseHipY - 0.05 + Math.abs(Math.sin(t * freq)) * 0.085
      : baseHipY - 0.03 + Math.sin(t * 2.1) * 0.022;
    let hipZ = 0;
    let hipRotX = moving ? -0.14 : -0.04;
    let hipRotZ = moving ? Math.sin(t * freq) * 0.065 : 0;
    let squashX = 1;
    let squashY = 1;
    let squashZ = 1;
    let torsoRotX = a.stunned
      ? 0.42 + Math.sin(t * 24) * 0.12
      : a.hitFlash > 0
        ? 0.24
        : moving
          ? -0.06
          : Math.sin(t * 2.1) * 0.025;
    let torsoRotY = moving ? Math.sin(t * freq) * 0.12 : 0;
    let headRotX = a.stunned ? -0.22 : 0;
    let headRotY = 0;
    let headRotZ = a.stunned ? Math.sin(t * 20) * 0.16 : 0;

    // Wide-legged mech base stance & deliberate stomping stride
    let lHipX = moving ? Math.sin(t * freq) * amp : 0.14;
    let lKneeX = moving
      ? -Math.max(0.1, Math.sin(t * freq) * amp * 1.15 + 0.24)
      : -0.24;
    let rHipX = moving ? -Math.sin(t * freq) * amp : -0.1;
    let rKneeX = moving
      ? -Math.max(0.1, -Math.sin(t * freq) * amp * 1.15 + 0.24)
      : -0.22;

    // Heavy armored arms hanging poised at sides
    let lX = moving ? -Math.sin(t * freq) * amp * 0.65 : 0.14;
    let lZ = 0.22;
    let lEX = 0.42;
    let rX = moving ? Math.sin(t * freq) * amp * 0.65 : 0.14;
    let rZ = -0.22;
    let rEX = 0.42;

    // Positive +X pitch aims forward (-Z) twin shoulder cannons UPWARD toward flying heroes!
    let cannonPitch = a.titanCannonPitch ?? 0.04;
    let cannonRecoilZ = (a.titanCannonRecoil ?? 0) * 0.34;
    let coreIntensity = a.phase2 ? 3.4 : 2.1;
    let thrustersOn = false;
    let gauntletGlow = false;

    // Distant Chase Thruster Booster Slide across wet asphalt!
    if (a.titanBoostSlide) {
      hipY = baseHipY - 0.22;
      hipRotX = -0.34;
      torsoRotX = -0.14;
      lHipX = 0.56;
      lKneeX = -0.78;
      rHipX = -0.38;
      rKneeX = -0.66;
      lX = -0.58;
      lZ = 0.38;
      lEX = 0.28;
      rX = -0.58;
      rZ = -0.38;
      rEX = 0.28;
      thrustersOn = true;
      coreIntensity = 3.8;
    }

    // Active Combat Attacks & Telegraphs
    if (a.titanStompCharge || a.attackKind === 'stompCharge') {
      // HYDRAULIC EARTH STOMP 0.6s Super-Armor Telegraph: Raises heavy right boot high with glowing chest core!
      hipY = baseHipY + 0.08;
      hipRotX = 0.12;
      hipRotZ = -0.12;
      torsoRotX = 0.14;
      lHipX = -0.08;
      lKneeX = -0.24;
      rHipX = 1.26;
      rKneeX = -1.16;
      lX = 0.62;
      lZ = 0.58;
      lEX = 0.54;
      rX = 0.62;
      rZ = -0.58;
      rEX = 0.54;
      coreIntensity = 4.8;
    } else if (a.titanLockOnGlow) {
      // TWIN SHOULDER LOCK-ON: Plants armored boots wide bracing chassis while cannons track pitch smoothly!
      hipY = baseHipY - 0.14;
      hipRotX = 0.08;
      torsoRotX = 0.1;
      lHipX = 0.34;
      lKneeX = -0.54;
      rHipX = -0.28;
      rKneeX = -0.46;
      lX = 0.44;
      lZ = 0.42;
      lEX = 0.72;
      rX = 0.44;
      rZ = -0.42;
      rEX = 0.72;
      coreIntensity = 4.6 + Math.sin(t * 28) * 0.5;
    } else if (a.attackTimer > 0) {
      if (a.attackKind === 'slam') {
        // Heavy Hydraulic Stomp Impact Slam!
        hipY = 0.7;
        hipRotX = -0.28;
        torsoRotX = -0.22;
        squashX = 1.18;
        squashY = 0.84;
        squashZ = 1.18;
        lHipX = -0.18;
        lKneeX = -0.42;
        rHipX = 0.34;
        rKneeX = -0.38;
        lX = 0.85;
        lZ = 0.46;
        lEX = 0.35;
        rX = 0.85;
        rZ = -0.46;
        rEX = 0.35;
        coreIntensity = 4.8;
      } else if (a.attackKind === 'laser') {
        // Twin Shoulder Plasma Cannon Fire: Braced hydraulic shudder + sharp backward barrel kick!
        const rec = Math.sin(t * 72) * 0.05;
        hipY = baseHipY - 0.18;
        hipZ = 0.18 + rec;
        hipRotX = 0.18;
        torsoRotX = 0.2 + rec;
        squashX = 1.1;
        squashY = 0.9;
        lHipX = 0.36;
        lKneeX = -0.56;
        rHipX = -0.32;
        rKneeX = -0.52;
        lX = 0.52 + rec;
        lZ = 0.5;
        rX = 0.52 - rec;
        rZ = -0.5;
        cannonRecoilZ = Math.max(cannonRecoilZ, 0.22 + Math.abs(rec) * 1.4);
        coreIntensity = 5.2;
      } else if (a.attackKind === 'throw') {
        // SKY-GRAB METEOR THROW Cut 2: Mid-air pivot hurling hero straight downward like a meteor!
        hipY = baseHipY + 0.08;
        hipRotX = -0.38;
        torsoRotX = -0.42;
        torsoRotY = 0.68;
        lHipX = -0.26;
        lKneeX = -0.46;
        rHipX = 0.34;
        rKneeX = -0.54;
        rX = 1.18;
        rZ = -0.36;
        rEX = 0.1;
        lX = -0.68;
        lZ = 0.58;
        lEX = 0.32;
        thrustersOn = true;
        gauntletGlow = true;
        coreIntensity = 5.0;
      }
    }

    // SKY-GRAB METEOR THROW Step A Crouch Telegraph -> 3D Thruster Lunge -> Cut 1 Skyward Rocket Hold
    if (a.titanTelegraphCrouch) {
      hipY = 0.62;
      hipRotX = -0.42;
      torsoRotX = -0.18;
      torsoRotY = -0.32;
      headRotY = 0.28;
      lHipX = 1.04;
      lKneeX = -1.52;
      rHipX = -0.52;
      rKneeX = -1.24;
      lX = -0.56;
      lZ = 0.42;
      lEX = 0.42;
      rX = 0.95;
      rZ = -0.36;
      rEX = 0.88;
      thrustersOn = true;
      gauntletGlow = true;
      coreIntensity = 5.0;
    } else if (a.titanSkyGrabHold) {
      // Cut 1: Rocketing 50u skyward clamping hero inside massive outstretched right fist!
      hipY = baseHipY + 0.14;
      hipRotX = -0.24;
      torsoRotX = -0.14;
      lHipX = -0.32;
      lKneeX = -0.38;
      rHipX = -0.16;
      rKneeX = -0.46;
      rX = 2.68;
      rZ = -0.18;
      rEX = 0.16;
      lX = -0.58;
      lZ = 0.44;
      thrustersOn = true;
      gauntletGlow = true;
      coreIntensity = 5.2;
    } else if (a.thrusterLunge) {
      // 3D Thruster Lunge: Fires blazing purple rear jet-thrusters flying straight at target with outstretched grabbing fist!
      hipY = baseHipY + 0.12;
      hipRotX = -0.48;
      torsoRotX = -0.22;
      torsoRotY = 0.34;
      headRotX = 0.26;
      lHipX = -0.44;
      lKneeX = -0.36;
      rHipX = -0.22;
      rKneeX = -0.5;
      rX = 2.38;
      rZ = -0.16;
      rEX = 0.1;
      lX = -0.68;
      lZ = 0.46;
      thrustersOn = true;
      gauntletGlow = true;
      coreIntensity = 5.0;
    }

    // Heavy Bent-Back Recoil / Dedicated 1.0s Heavy Momentum-Skid & Steam-Vent Whiff Stumble!
    if (a.heavyRecoil) {
      hipY = baseHipY - 0.14;
      hipZ = 0.24;
      hipRotX = 0.3;
      torsoRotX = 0.56 + Math.sin(t * 28) * 0.08;
      headRotX = -0.32;
      lX = -0.92;
      lZ = 0.78;
      rX = -0.88;
      rZ = -0.78;
    } else if (a.whiffStumble) {
      // Dedicated 1.0s Heavy Momentum-Skid Stumble trying to arrest multi-ton momentum!
      const wob = Math.sin(t * 15);
      hipY = 0.68;
      hipZ = -0.26;
      hipRotX = -0.42;
      hipRotZ = wob * 0.15;
      torsoRotX = -0.32;
      torsoRotY = wob * 0.3;
      headRotX = 0.18;
      headRotZ = -wob * 0.18;
      lHipX = 0.96;
      lKneeX = -1.42;
      rHipX = -0.56;
      rKneeX = -1.16;
      lX = 1.05 + wob * 0.28;
      lZ = 0.72;
      lEX = 0.24;
      rX = 0.92 - wob * 0.28;
      rZ = -0.72;
      rEX = 0.24;
    }

    // 3.4-SECOND SKY-KNEE CRATER ROYAL ENTRY CHOREOGRAPHY!
    const rMode = a.royalIntroMode ?? 'none';
    const rt = a.royalIntroTime ?? 0;
    if (rMode === 'flank') {
      hipY = baseHipY - 0.06;
      torsoRotY = -0.14;
      headRotY = 0.12;
      headRotX = 0;
      lHipX = 0.18;
      lKneeX = -0.32;
      rHipX = -0.14;
      rKneeX = -0.28;
      lX = 0.2;
      lZ = 0.26;
      lEX = 0.45;
      rX = 0.2;
      rZ = -0.26;
      rEX = 0.45;
      cannonPitch = 0.06;
    } else if (rMode === 'lead') {
      // Shot 1 (0.0–1.0s): Heavy three-point armored knee-and-fist crater impact landing (cannons folded back)!
      // Shot 2 (1.0–2.4s): Slowly rises to full towering height while twin shoulder cannons smoothly fold forward & core/visor surge electric-purple!
      // Shot 3 (2.4–3.4s): Raises right boot briefly -> slams it down cracking asphalt beneath heel while locking visor onto hero!
      if (rt < 1.0) {
        hipY = 0.56;
        hipRotX = -0.34;
        torsoRotX = -0.2;
        headRotX = 0;
        headRotY = 0;
        lHipX = 1.18;
        lKneeX = -1.62;
        rHipX = -0.58;
        rKneeX = -1.38;
        rX = 1.24;
        rZ = -0.22;
        rEX = 0.16;
        lX = -0.56;
        lZ = 0.36;
        lEX = 0.48;
        cannonPitch = -0.95; // Folded cleanly back on upper mounts during crater drop
        coreIntensity = 0.55 + Math.min(1, rt / 1.0) * 1.1;
        thrustersOn = rt < 0.52;
      } else if (rt < 2.4) {
        const riseT = THREE.MathUtils.clamp((rt - 1.0) / 1.1, 0, 1);
        const foldT = THREE.MathUtils.clamp((rt - 1.35) / 0.72, 0, 1);
        const easeR = 1 - Math.pow(1 - riseT, 2);
        hipY = THREE.MathUtils.lerp(0.56, baseHipY - 0.02, easeR);
        hipRotX = THREE.MathUtils.lerp(-0.34, -0.02, easeR);
        torsoRotX = THREE.MathUtils.lerp(-0.2, 0, easeR);
        headRotX = 0;
        headRotY = 0;
        lHipX = THREE.MathUtils.lerp(1.18, 0.14, easeR);
        lKneeX = THREE.MathUtils.lerp(-1.62, -0.24, easeR);
        rHipX = THREE.MathUtils.lerp(-0.58, -0.1, easeR);
        rKneeX = THREE.MathUtils.lerp(-1.38, -0.22, easeR);
        rX = THREE.MathUtils.lerp(1.24, 0.16, easeR);
        rZ = -0.28;
        rEX = THREE.MathUtils.lerp(0.16, 0.42, easeR);
        lX = THREE.MathUtils.lerp(-0.56, 0.16, easeR);
        lZ = 0.28;
        lEX = 0.42;
        // Fold twin shoulder cannons smoothly forward into firing alignment!
        cannonPitch = THREE.MathUtils.lerp(-0.95, 0.06, 1 - Math.pow(1 - foldT, 3));
        coreIntensity = THREE.MathUtils.lerp(1.65, 5.2, easeR);
      } else {
        // Shot 3 (2.4–3.4s): Quick right-boot stomp crack at t=2.58s locking glowing purple visor onto hero!
        const lifting = rt < 2.58;
        hipY = lifting ? baseHipY + 0.04 : baseHipY - 0.06;
        hipRotX = lifting ? 0.06 : -0.08;
        torsoRotX = 0;
        headRotX = 0;
        headRotY = 0;
        lHipX = 0.14;
        lKneeX = -0.26;
        rHipX = lifting ? 0.92 : 0.22;
        rKneeX = lifting ? -0.96 : -0.28;
        lX = 0.26;
        lZ = 0.34;
        lEX = 0.46;
        rX = 0.26;
        rZ = -0.34;
        rEX = 0.46;
        cannonPitch = 0.06;
        coreIntensity = 4.6;
      }
    }

    const lerpRate = rMode !== 'none' ? 0.24 : a.attackTimer > 0 ? 0.52 : 0.3;
    rig.hips.position.y = THREE.MathUtils.lerp(rig.hips.position.y, hipY, lerpRate);
    rig.hips.position.z = THREE.MathUtils.lerp(rig.hips.position.z, hipZ, lerpRate);
    rig.hips.rotation.x = THREE.MathUtils.lerp(rig.hips.rotation.x, hipRotX, lerpRate);
    rig.hips.rotation.z = THREE.MathUtils.lerp(rig.hips.rotation.z, hipRotZ, lerpRate);
    rig.hips.scale.set(
      THREE.MathUtils.lerp(rig.hips.scale.x, squashX, 0.4),
      THREE.MathUtils.lerp(rig.hips.scale.y, squashY, 0.4),
      THREE.MathUtils.lerp(rig.hips.scale.z, squashZ, 0.4),
    );
    rig.lHip.rotation.x = THREE.MathUtils.lerp(rig.lHip.rotation.x, lHipX, lerpRate);
    rig.lKnee.rotation.x = THREE.MathUtils.lerp(rig.lKnee.rotation.x, lKneeX, lerpRate);
    rig.rHip.rotation.x = THREE.MathUtils.lerp(rig.rHip.rotation.x, rHipX, lerpRate);
    rig.rKnee.rotation.x = THREE.MathUtils.lerp(rig.rKnee.rotation.x, rKneeX, lerpRate);
    rig.lShoulder.rotation.x = THREE.MathUtils.lerp(rig.lShoulder.rotation.x, lX, lerpRate);
    rig.lShoulder.rotation.z = THREE.MathUtils.lerp(rig.lShoulder.rotation.z, lZ, lerpRate);
    rig.rShoulder.rotation.x = THREE.MathUtils.lerp(rig.rShoulder.rotation.x, rX, lerpRate);
    rig.rShoulder.rotation.z = THREE.MathUtils.lerp(rig.rShoulder.rotation.z, rZ, lerpRate);
    rig.lElbow.rotation.x = THREE.MathUtils.lerp(rig.lElbow.rotation.x, lEX, lerpRate);
    rig.rElbow.rotation.x = THREE.MathUtils.lerp(rig.rElbow.rotation.x, rEX, lerpRate);
    rig.torso.rotation.x = THREE.MathUtils.lerp(rig.torso.rotation.x, torsoRotX, lerpRate);
    rig.torso.rotation.y = THREE.MathUtils.lerp(rig.torso.rotation.y, torsoRotY, lerpRate);
    rig.head.rotation.x = THREE.MathUtils.lerp(rig.head.rotation.x, headRotX, lerpRate);
    rig.head.rotation.y = THREE.MathUtils.lerp(rig.head.rotation.y, headRotY, lerpRate);
    rig.head.rotation.z = THREE.MathUtils.lerp(rig.head.rotation.z, headRotZ, lerpRate);

    // Articulated Twin Shoulder Cannons Pitch Tracking & Backward Barrel Recoil!
    rig.leftCannonPivot.rotation.x = THREE.MathUtils.lerp(
      rig.leftCannonPivot.rotation.x,
      cannonPitch,
      0.26,
    );
    rig.rightCannonPivot.rotation.x = THREE.MathUtils.lerp(
      rig.rightCannonPivot.rotation.x,
      cannonPitch,
      0.26,
    );
    rig.leftCannonBarrel.position.z = THREE.MathUtils.lerp(
      rig.leftCannonBarrel.position.z,
      cannonRecoilZ,
      0.48,
    );
    rig.rightCannonBarrel.position.z = THREE.MathUtils.lerp(
      rig.rightCannonBarrel.position.z,
      cannonRecoilZ,
      0.48,
    );
    const cannonHot =
      Boolean(a.titanLockOnGlow) ||
      a.attackKind === 'laser' ||
      (rMode === 'lead' && rt >= 1.6);
    rig.cannonTipMat.color.set(
      a.titanLockOnGlow ? '#ff3366' : cannonHot ? '#f5d0fe' : '#c084fc',
    );

    // Rear Jet-Thruster Pack Bright Purple Flame Cones
    for (let fi = 0; fi < rig.thrusterFlameMeshes.length; fi++) {
      const flm = rig.thrusterFlameMeshes[fi];
      flm.visible = thrustersOn;
      if (thrustersOn) {
        const flick = 0.85 + Math.sin(t * 64 + fi * 1.9) * 0.28;
        flm.scale.set(1.0, 1.0, flick);
      }
    }

    // Glowing Electric-Purple Visor Glare, Chest Core Reactor & Right-Gauntlet Sky-Grab Shell
    const visorFlare =
      Boolean(a.titanLockOnGlow) ||
      Boolean(a.titanStompCharge) ||
      Boolean(a.titanTelegraphCrouch) ||
      Boolean(a.thrusterLunge) ||
      Boolean(a.titanSkyGrabHold) ||
      (rMode === 'lead' && rt >= 1.35);
    rig.visorGlareBar.visible = visorFlare;
    if (visorFlare) {
      const vs = 1.0 + Math.sin(t * 34) * 0.22;
      rig.visorGlareBar.scale.set(vs * 1.3, 1.1, 1);
    }
    rig.visorMat.emissiveIntensity = visorFlare ? 1.85 : 0.72;
    rig.coreMat.emissiveIntensity = THREE.MathUtils.lerp(
      rig.coreMat.emissiveIntensity,
      coreIntensity,
      0.22,
    );
    rig.coreInnerMat.color.set(visorFlare ? '#ffffff' : '#f5d0fe');
    rig.rGauntletGlow.visible = gauntletGlow;
    if (gauntletGlow) {
      const gp = 1.0 + Math.sin(t * 32) * 0.12;
      rig.rGauntletGlow.scale.set(gp, gp, gp);
    }

    // Super-Armor & Phase 2 Enrage Aura + Hit-Flash / Whiff Emissive Feedback
    if (enrageAuraRef.current) {
      enrageAuraRef.current.visible = a.phase2;
      if (a.phase2) {
        const pulse = 1.0 + Math.sin(t * 14) * 0.08;
        enrageAuraRef.current.scale.set(pulse, pulse * 1.12, pulse);
        enrageAuraRef.current.rotation.y = t * 4.0;
      }
    }
    if (superArmorAuraRef.current) {
      const sa = Boolean(a.superArmor);
      superArmorAuraRef.current.visible = sa;
      if (sa) {
        const sp = 1.0 + Math.sin(t * 22) * 0.05;
        superArmorAuraRef.current.scale.set(sp, sp, sp);
        superArmorAuraRef.current.rotation.y = -t * 3.8;
      }
    }
    const emTarget =
      a.hitFlash > 0.09
        ? {c: '#ffffff', i: 2.5}
        : a.whiffStumble
          ? {c: '#fb923c', i: 0.72 + Math.sin(t * 18) * 0.22}
          : a.superArmor
            ? {c: '#fbbf24', i: 0.85 + Math.sin(t * 22) * 0.25}
            : {c: '#000000', i: 0};
    rig.torsoFrontMat.emissive.set(emTarget.c);
    rig.torsoFrontMat.emissiveIntensity = emTarget.i;
    rig.torsoBackMat.emissive.set(emTarget.c);
    rig.torsoBackMat.emissiveIntensity = emTarget.i;
  });

  return (
    <group scale={[2.22, 2.22, 2.22]}>
      <primitive object={rig.root} />
      {/* Gold Super-Armor Telegraph Shell */}
      <group ref={superArmorAuraRef} position={[0, 1.38, 0]} visible={false}>
        <mesh>
          <cylinderGeometry args={[1.08, 1.14, 2.05, 10, 1, true]} />
          <meshBasicMaterial
            color="#fbbf24"
            transparent
            opacity={0.26}
            side={THREE.DoubleSide}
            toneMapped={false}
          />
        </mesh>
        <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, -0.4, 0]}>
          <torusGeometry args={[1.18, 0.06, 6, 20]} />
          <meshBasicMaterial color="#fde047" toneMapped={false} />
        </mesh>
      </group>
      {/* Phase 2 Enrage Electric-Purple Aura */}
      <group ref={enrageAuraRef} position={[0, 1.32, 0]} visible={false}>
        <mesh>
          <coneGeometry args={[1.38, 2.85, 10, 1, true]} />
          <meshBasicMaterial
            color="#a855f7"
            transparent
            opacity={0.32}
            side={THREE.DoubleSide}
            toneMapped={false}
          />
        </mesh>
        <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, -0.32, 0]}>
          <torusGeometry args={[1.38, 0.08, 6, 22]} />
          <meshBasicMaterial color="#d946ef" toneMapped={false} />
        </mesh>
      </group>
    </group>
  );
});

/** Dedicated Animated Wrapper for VEXUS ("Cosmic Overlord") using `buildVexusRig()`. */
const VexusBossModel = React.memo(function VexusBossModel({
  animRef,
}: {
  animRef: React.MutableRefObject<BossAnimState>;
}) {
  const rig = useMemo(() => buildVexusRig(), []);
  const enrageAuraRef = useRef<THREE.Group>(null);
  const superArmorAuraRef = useRef<THREE.Group>(null);

  useEffect(() => () => rig.dispose(), [rig]);

  useFrame(({clock}) => {
    const t = clock.getElapsedTime();
    const a = animRef.current;
    const baseHipY = 1.0;
    const moving = a.speed > 2.2;

    // REGAL ZERO-GRAVITY UPRIGHT LEVITATION:
    // Torso stays strictly upright and composed during idle, hover, and cosmic spell casts!
    let hipY = baseHipY + 0.08 + Math.sin(t * 2.4) * 0.095;
    let hipZ = 0;
    let hipRotX = 0;
    let hipRotZ = 0;
    let torsoRotX = a.stunned
      ? 0.34 + Math.sin(t * 24) * 0.1
      : a.hitFlash > 0
        ? 0.16
        : 0;
    let torsoRotY = 0;
    let headRotX = 0;
    let headRotY = 0;
    let headRotZ = a.stunned ? Math.sin(t * 20) * 0.14 : 0;

    // Regal relaxed hovering leg posture (one knee subtly bent in zero-gravity)
    let lHipX = 0.08 + Math.sin(t * 2.0) * 0.04;
    let lKneeX = -0.18;
    let rHipX = -0.1 + Math.cos(t * 2.0) * 0.04;
    let rKneeX = -0.44;

    // Default Idle / Hover: Arms calmly folded across chest when still, or hovering loosely at sides while gliding!
    let lX = moving ? 0.06 : 0.72;
    let lZ = moving ? -0.18 : 0.56;
    let lEX = moving ? 0.24 : 1.24;
    let rX = moving ? 0.06 : 0.78;
    let rZ = moving ? 0.18 : -0.56;
    let rEX = moving ? 0.24 : 1.28;

    let capeLift = 0.82; // Continuous gentle UPWARD & backward (-X) zero-gravity updraft!
    let eyeFlare = false;
    let showBarrageOrbs = false;
    let haloFlicker = false;

    // REGAL MINIMAL-MOTION SPELL CHOREOGRAPHY (Single-palm lifts, wrist flicks & finger snaps!)
    if (a.vexusBarrageCharge) {
      // Void Barrage Orbs Phase A (0.35s): Casually raises right open palm as 4 orbs materialize beside shoulders!
      rX = 1.62;
      rZ = 0.24;
      rEX = 0.22;
      lX = 0.52;
      lZ = 0.44;
      lEX = 1.05;
      showBarrageOrbs = true;
      eyeFlare = true;
      capeLift = 1.05;
    } else if (a.vexusMeteorSnap) {
      // Cosmic Meteor Volley Phase A (0.55s): Effortlessly raises right hand overhead snapping fingers!
      rX = 2.68;
      rZ = 0.18;
      rEX = 0.36;
      lX = 0.58;
      lZ = 0.48;
      lEX = 1.12;
      eyeFlare = true;
      capeLift = 1.12;
    } else if (a.vexusCaptureHold) {
      // Void Gravity Pinball Step A (0.85s): Upright levitation lifting one open palm forward!
      rX = 1.72;
      rZ = 0.12;
      rEX = 0.14;
      lX = 0.12;
      lZ = -0.22;
      lEX = 0.28;
      eyeFlare = true;
      capeLift = 1.14;
    } else if (a.attackTimer > 0) {
      if (a.attackKind === 'voidBarrage') {
        // Phase B Wrist Flick launching curving 3D void orbs!
        rX = 1.38;
        rZ = 0.58;
        rEX = 0.12;
        lX = 0.36;
        lZ = 0.24;
        lEX = 0.72;
        eyeFlare = true;
        capeLift = 1.08;
      } else if (a.attackKind === 'meteorSnap') {
        // Overhead snap release dropping 3 violet meteors!
        rX = 2.18;
        rZ = 0.36;
        rEX = 0.12;
        eyeFlare = true;
        capeLift = 1.16;
      } else if (a.attackKind === 'lightning') {
        // Storm Lightning / Aerial Storm Spheres: Regal single-palm lift & wrist command!
        rX = 1.85;
        rZ = 0.32;
        rEX = 0.22;
        lX = 0.42;
        lZ = -0.34;
        lEX = 0.45;
        eyeFlare = true;
        capeLift = 1.18;
      } else if (a.attackKind === 'palmSpike') {
        // VOID GRAVITY PINBALL Cut 2: Cold upright open-palm pressed downward spiking hero into deep violet pit!
        rX = 1.12;
        rZ = 0.14;
        rEX = 0.08;
        lX = 0.12;
        lZ = -0.28;
        lEX = 0.24;
        eyeFlare = true;
        capeLift = 1.28;
      } else if (a.attackKind === 'slam') {
        // Cut 1 Telekinetic Lift: Calm upright float holding one palm lifted!
        rX = 1.76;
        rZ = 0.22;
        rEX = 0.18;
        lX = 0.64;
        lZ = 0.5;
        lEX = 1.18;
        eyeFlare = true;
        capeLift = 1.24;
      }
    }

    // Heavy Bent-Back Recoil OR Dedicated 0.9s Brief Spell-Feedback Whiff Pause!
    if (a.heavyRecoil) {
      hipZ = 0.22;
      hipRotX = 0.24;
      torsoRotX = 0.44 + Math.sin(t * 28) * 0.08;
      headRotX = -0.22;
      lX = -0.68;
      lZ = -0.62;
      rX = -0.68;
      rZ = 0.62;
    } else if (a.whiffStumble) {
      // Dedicated 0.9s Spell-Feedback Recovery Pause: Arms pushed slightly wide as orbiting halo flickers!
      const wob = Math.sin(t * 16);
      hipRotX = 0.08;
      torsoRotX = 0.12;
      headRotZ = wob * 0.08;
      lX = 0.34;
      lZ = -0.78 - wob * 0.08;
      lEX = 0.22;
      rX = 0.34;
      rZ = 0.78 + wob * 0.08;
      rEX = 0.22;
      haloFlicker = true;
      capeLift = 0.56;
    }

    // 3.4-SECOND DARK GALAXY SKY PORTAL ENTRY CHOREOGRAPHY!
    const rMode = a.royalIntroMode ?? 'none';
    const rt = a.royalIntroTime ?? 0;
    if (rMode === 'flank') {
      hipY = baseHipY + 0.1 + Math.sin(t * 2.4) * 0.08;
      headRotX = 0;
      headRotZ = 0;
      lX = 0.72;
      lZ = 0.56;
      lEX = 1.24;
      rX = 0.78;
      rZ = -0.56;
      rEX = 1.28;
      capeLift = 0.96;
    } else if (rMode === 'lead') {
      // Shot 1 & 2 (0.0–2.4s): Descends effortlessly upright out of swirling starfield rift with arms folded & galaxy cape billowing upward; eyes flare bright in Shot 2!
      // Shot 3 (2.4–3.4s): Uncrosses right hand & snaps fingers downward at t=2.55s sending dark-violet rings across puddles!
      headRotX = 0;
      headRotY = 0;
      headRotZ = 0;
      torsoRotX = 0;
      torsoRotY = 0;
      if (rt < 2.4) {
        lX = 0.72;
        lZ = 0.56;
        lEX = 1.24;
        rX = 0.78;
        rZ = -0.56;
        rEX = 1.28;
        capeLift = 1.18;
        eyeFlare = rt >= 1.25;
      } else {
        const snapT = THREE.MathUtils.clamp((rt - 2.4) / 0.28, 0, 1);
        lX = 0.52;
        lZ = 0.42;
        lEX = 1.02;
        // Effortlessly uncrosses right hand and snaps downward!
        rX = THREE.MathUtils.lerp(0.78, 1.18, snapT);
        rZ = THREE.MathUtils.lerp(-0.56, 0.28, snapT);
        rEX = THREE.MathUtils.lerp(1.28, 0.12, snapT);
        capeLift = 1.28;
        eyeFlare = true;
      }
    }

    const lerpRate = rMode !== 'none' ? 0.22 : 0.28;
    rig.hips.position.y = THREE.MathUtils.lerp(rig.hips.position.y, hipY, lerpRate);
    rig.hips.position.z = THREE.MathUtils.lerp(rig.hips.position.z, hipZ, lerpRate);
    rig.hips.rotation.x = THREE.MathUtils.lerp(rig.hips.rotation.x, hipRotX, lerpRate);
    rig.hips.rotation.z = THREE.MathUtils.lerp(rig.hips.rotation.z, hipRotZ, lerpRate);
    rig.lHip.rotation.x = THREE.MathUtils.lerp(rig.lHip.rotation.x, lHipX, lerpRate);
    rig.lKnee.rotation.x = THREE.MathUtils.lerp(rig.lKnee.rotation.x, lKneeX, lerpRate);
    rig.rHip.rotation.x = THREE.MathUtils.lerp(rig.rHip.rotation.x, rHipX, lerpRate);
    rig.rKnee.rotation.x = THREE.MathUtils.lerp(rig.rKnee.rotation.x, rKneeX, lerpRate);
    rig.lShoulder.rotation.x = THREE.MathUtils.lerp(rig.lShoulder.rotation.x, lX, lerpRate);
    rig.lShoulder.rotation.z = THREE.MathUtils.lerp(rig.lShoulder.rotation.z, lZ, lerpRate);
    rig.rShoulder.rotation.x = THREE.MathUtils.lerp(rig.rShoulder.rotation.x, rX, lerpRate);
    rig.rShoulder.rotation.z = THREE.MathUtils.lerp(rig.rShoulder.rotation.z, rZ, lerpRate);
    rig.lElbow.rotation.x = THREE.MathUtils.lerp(rig.lElbow.rotation.x, lEX, lerpRate);
    rig.rElbow.rotation.x = THREE.MathUtils.lerp(rig.rElbow.rotation.x, rEX, lerpRate);
    rig.torso.rotation.x = THREE.MathUtils.lerp(rig.torso.rotation.x, torsoRotX, lerpRate);
    rig.torso.rotation.y = THREE.MathUtils.lerp(rig.torso.rotation.y, torsoRotY, lerpRate);
    rig.head.rotation.x = THREE.MathUtils.lerp(rig.head.rotation.x, headRotX, lerpRate);
    rig.head.rotation.y = THREE.MathUtils.lerp(rig.head.rotation.y, headRotY, lerpRate);
    rig.head.rotation.z = THREE.MathUtils.lerp(rig.head.rotation.z, headRotZ, lerpRate);

    // 4-Segment Tattered Zero-Gravity Galaxy Cape (negative X lifts cleanly backward +Z & UPWARD!)
    rig.capeSeg1.rotation.x = THREE.MathUtils.lerp(
      rig.capeSeg1.rotation.x,
      -(capeLift * 0.62 + Math.sin(t * 4.2) * 0.08),
      0.18,
    );
    rig.capeSeg2.rotation.x = THREE.MathUtils.lerp(
      rig.capeSeg2.rotation.x,
      -(capeLift * 0.28 + Math.sin(t * 4.2 - 0.9) * 0.11),
      0.18,
    );
    rig.capeSeg3.rotation.x = THREE.MathUtils.lerp(
      rig.capeSeg3.rotation.x,
      -(capeLift * 0.22 + Math.sin(t * 4.2 - 1.8) * 0.13),
      0.18,
    );
    rig.capeSeg4.rotation.x = THREE.MathUtils.lerp(
      rig.capeSeg4.rotation.x,
      -(capeLift * 0.18 + Math.sin(t * 4.2 - 2.7) * 0.15),
      0.18,
    );

    // Floating Crown Halo Rotation & Whiff Flicker + Floating Shoulder Bob + Spinning Wrist Rings!
    rig.haloGroup.rotation.z = t * (a.phase2 ? 1.65 : 0.85);
    if (haloFlicker) {
      const flk = Math.sin(t * 44) > -0.25;
      rig.haloGroup.visible = flk;
      rig.haloOuterMat.color.set('#fb923c');
    } else {
      rig.haloGroup.visible = true;
      rig.haloOuterMat.color.set(eyeFlare ? '#f0abfc' : '#c084fc');
    }
    rig.lFloatShoulder.position.y = 0.78 + Math.sin(t * 3.1) * 0.04;
    rig.rFloatShoulder.position.y = 0.78 + Math.cos(t * 3.1) * 0.04;
    rig.lWristRing.rotation.z = t * 5.2;
    rig.lWristRing.rotation.x = Math.PI / 2 + Math.sin(t * 3.4) * 0.22;
    rig.rWristRing.rotation.z = -t * 5.2;
    rig.rWristRing.rotation.x = Math.PI / 2 + Math.cos(t * 3.4) * 0.22;

    rig.levitationRingGroup.rotation.y = -t * 2.4;
    const lvSc = 1.0 + Math.sin(t * 4.6) * 0.07;
    rig.levitationRingGroup.scale.set(lvSc, 1, lvSc);

    // Void Barrage 4 Shoulder Orbs (Phase A 0.35s summon)
    rig.barrageOrbGroup.visible = showBarrageOrbs;
    if (showBarrageOrbs) {
      for (let oi = 0; oi < rig.barrageOrbs.length; oi++) {
        const ob = rig.barrageOrbs[oi];
        const osc = 0.88 + Math.sin(t * 26 + oi * 1.4) * 0.18;
        ob.scale.set(osc, osc, osc);
        ob.rotation.y = t * 8 + oi;
      }
    }

    // Piercing Violet Eye Glare & Void Blink Opacity
    rig.eyeGlareGroup.visible = eyeFlare;
    if (eyeFlare) {
      const es = 1.0 + Math.sin(t * 32) * 0.24;
      rig.eyeGlareGroup.scale.set(es * 1.25, es * 0.85, 1);
    }
    rig.faceMat.emissiveIntensity = eyeFlare ? 1.5 : 0.42;
    rig.setBlinkOpacity(a.vexusBlinkFade ? 0.28 : 1.0);

    // Super-Armor & Phase 2 Aura + Hit-Flash / Whiff Emissive Feedback
    if (enrageAuraRef.current) {
      enrageAuraRef.current.visible = a.phase2;
      if (a.phase2) {
        const pulse = 1.0 + Math.sin(t * 12) * 0.08;
        enrageAuraRef.current.scale.set(pulse, pulse * 1.12, pulse);
        enrageAuraRef.current.rotation.y = t * 3.8;
      }
    }
    if (superArmorAuraRef.current) {
      const sa = Boolean(a.superArmor);
      superArmorAuraRef.current.visible = sa;
      if (sa) {
        const sp = 1.0 + Math.sin(t * 22) * 0.05;
        superArmorAuraRef.current.scale.set(sp, sp, sp);
        superArmorAuraRef.current.rotation.y = -t * 3.8;
      }
    }
    const emTarget =
      a.hitFlash > 0.09
        ? {c: '#ffffff', i: 2.5}
        : a.whiffStumble
          ? {c: '#fb923c', i: 0.65 + Math.sin(t * 18) * 0.2}
          : a.superArmor
            ? {c: '#fbbf24', i: 0.85 + Math.sin(t * 22) * 0.24}
            : {c: '#581c87', i: 0.35};
    rig.torsoFrontMat.emissive.set(emTarget.c);
    rig.torsoFrontMat.emissiveIntensity = emTarget.i;
    rig.torsoBackMat.emissive.set(emTarget.c);
    rig.torsoBackMat.emissiveIntensity = emTarget.i;
  });

  return (
    <group scale={[1.65, 1.65, 1.65]}>
      <primitive object={rig.root} />
      {/* Gold Super-Armor Telegraph Shell */}
      <group ref={superArmorAuraRef} position={[0, 1.35, 0]} visible={false}>
        <mesh>
          <cylinderGeometry args={[0.88, 0.92, 1.92, 10, 1, true]} />
          <meshBasicMaterial
            color="#fbbf24"
            transparent
            opacity={0.25}
            side={THREE.DoubleSide}
            toneMapped={false}
          />
        </mesh>
        <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, -0.35, 0]}>
          <torusGeometry args={[0.98, 0.05, 6, 20]} />
          <meshBasicMaterial color="#fde047" toneMapped={false} />
        </mesh>
      </group>
      {/* Phase 2 Enrage Cosmic Violet Aura */}
      <group ref={enrageAuraRef} position={[0, 1.3, 0]} visible={false}>
        <mesh>
          <coneGeometry args={[1.18, 2.75, 10, 1, true]} />
          <meshBasicMaterial
            color="#a855f7"
            transparent
            opacity={0.3}
            side={THREE.DoubleSide}
            toneMapped={false}
          />
        </mesh>
        <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, -0.25, 0]}>
          <torusGeometry args={[1.2, 0.07, 6, 22]} />
          <meshBasicMaterial color="#d946ef" toneMapped={false} />
        </mesh>
      </group>
    </group>
  );
});

/** VOLTUS — Storm Phantom animated boss model. */
const VoltusBossModel = React.memo(function VoltusBossModel({
  animRef,
}: {
  animRef: React.MutableRefObject<BossAnimState>;
}) {
  const rig = useMemo(() => buildVoltusRig(), []);
  useEffect(() => () => rig.dispose(), [rig]);

  const enrageAuraRef = useRef<THREE.Group>(null);
  const superArmorAuraRef = useRef<THREE.Group>(null);

  useFrame((state) => {
    const a = animRef.current;
    const t = state.clock.elapsedTime;
    const isMoving = a.speed > 0.8;
    const walkPhase = t * 10.5;

    let hipY = 0.96 + Math.sin(t * 4.5) * 0.03;
    let torsoRotX = isMoving ? 0.24 : 0.08;
    let torsoRotY = 0;
    let lX = 0.25;
    let lZ = 0.22;
    let lEX = 0.52;
    let rX = 0.25;
    let rZ = -0.22;
    let rEX = 0.52;
    let lHipX = isMoving ? Math.sin(walkPhase) * 0.72 : 0.06;
    let rHipX = isMoving ? -Math.sin(walkPhase) * 0.72 : -0.06;
    let lKneeX = isMoving ? Math.max(0, -Math.cos(walkPhase) * 0.85) : 0.12;
    let rKneeX = isMoving ? Math.max(0, Math.cos(walkPhase) * 0.85) : 0.12;

    if (a.stunned) {
      torsoRotX = -0.25;
      lX = -0.4;
      rX = -0.4;
    } else if (a.attackTimer > 0) {
      if (a.attackKind === 'dash') {
        hipY = 0.82;
        torsoRotX = 0.55;
        lX = -0.8;
        rX = -0.8;
        lZ = 0.45;
        rZ = -0.45;
      } else if (a.attackKind === 'lightning' || a.attackKind === 'slam') {
        hipY = 1.08;
        torsoRotX = -0.18;
        lX = -2.45;
        rX = -2.45;
        lZ = 0.4;
        rZ = -0.4;
        lEX = 0.15;
        rEX = 0.15;
      } else if (a.attackKind === 'swing1') {
        torsoRotY = 0.65;
        rX = -1.65;
        rZ = -0.5;
        rEX = 0.2;
      } else if (a.attackKind === 'swing2') {
        torsoRotY = -0.65;
        lX = -1.65;
        lZ = 0.5;
        lEX = 0.2;
      } else {
        // Twin X-claw cross slash
        torsoRotX = 0.3;
        lX = -1.55;
        rX = -1.55;
        lZ = -0.35;
        rZ = 0.35;
      }
    } else if (a.royalIntroMode && a.royalIntroMode !== 'none') {
      hipY = 0.84;
      torsoRotX = 0.28;
      lX = -0.6;
      rX = -0.6;
      lZ = 0.55;
      rZ = -0.55;
    }

    const lr = 0.26;
    rig.hips.position.y = THREE.MathUtils.lerp(rig.hips.position.y, hipY, lr);
    rig.torso.rotation.x = THREE.MathUtils.lerp(rig.torso.rotation.x, torsoRotX, lr);
    rig.torso.rotation.y = THREE.MathUtils.lerp(rig.torso.rotation.y, torsoRotY, lr);
    rig.lShoulder.rotation.x = THREE.MathUtils.lerp(rig.lShoulder.rotation.x, lX, lr);
    rig.lShoulder.rotation.z = THREE.MathUtils.lerp(rig.lShoulder.rotation.z, lZ, lr);
    rig.lElbow.rotation.x = THREE.MathUtils.lerp(rig.lElbow.rotation.x, lEX, lr);
    rig.rShoulder.rotation.x = THREE.MathUtils.lerp(rig.rShoulder.rotation.x, rX, lr);
    rig.rShoulder.rotation.z = THREE.MathUtils.lerp(rig.rShoulder.rotation.z, rZ, lr);
    rig.rElbow.rotation.x = THREE.MathUtils.lerp(rig.rElbow.rotation.x, rEX, lr);
    rig.lHip.rotation.x = THREE.MathUtils.lerp(rig.lHip.rotation.x, lHipX, lr);
    rig.rHip.rotation.x = THREE.MathUtils.lerp(rig.rHip.rotation.x, rHipX, lr);
    rig.lKnee.rotation.x = THREE.MathUtils.lerp(rig.lKnee.rotation.x, lKneeX, lr);
    rig.rKnee.rotation.x = THREE.MathUtils.lerp(rig.rKnee.rotation.x, rKneeX, lr);

    // Tesla coil wing-pylon hover & spin
    rig.teslaWingsGroup.position.y = 0.62 + Math.sin(t * 7.5) * 0.04;
    rig.lCoilRing.rotation.z = t * (a.phase2 ? 9.5 : 4.5);
    rig.rCoilRing.rotation.z = -t * (a.phase2 ? 9.5 : 4.5);
    const clawScale = a.attackTimer > 0 ? 1.28 : 1.0 + Math.sin(t * 14) * 0.06;
    rig.lClawGroup.scale.set(1, clawScale, 1);
    rig.rClawGroup.scale.set(1, clawScale, 1);

    rig.emissiveMat.emissiveIntensity =
      a.hitFlash > 0.09 ? 4.0 : a.phase2 ? 2.9 + Math.sin(t * 20) * 0.5 : 2.1;
    rig.armorMat.emissive.set(
      a.hitFlash > 0.09 ? '#ffffff' : a.superArmor ? '#fbbf24' : '#083344',
    );
    rig.armorMat.emissiveIntensity = a.hitFlash > 0.09 ? 2.2 : a.superArmor ? 0.9 : 0.32;

    if (enrageAuraRef.current) {
      enrageAuraRef.current.visible = a.phase2;
      if (a.phase2) enrageAuraRef.current.rotation.y = t * 5.2;
    }
    if (superArmorAuraRef.current) {
      superArmorAuraRef.current.visible = Boolean(a.superArmor);
      if (a.superArmor) superArmorAuraRef.current.rotation.y = -t * 4.0;
    }
  });

  return (
    <group scale={[1.45, 1.45, 1.45]}>
      <primitive object={rig.root} />
      <group ref={superArmorAuraRef} position={[0, 1.25, 0]} visible={false}>
        <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, -0.3, 0]}>
          <torusGeometry args={[0.92, 0.05, 6, 20]} />
          <meshBasicMaterial color="#fde047" toneMapped={false} />
        </mesh>
      </group>
      <group ref={enrageAuraRef} position={[0, 1.25, 0]} visible={false}>
        <mesh>
          <coneGeometry args={[1.05, 2.5, 8, 1, true]} />
          <meshBasicMaterial
            color="#06b6d4"
            transparent
            opacity={0.28}
            side={THREE.DoubleSide}
            toneMapped={false}
          />
        </mesh>
      </group>
    </group>
  );
});

/** IGNIS — Magma Berserker animated boss model. */
const IgnisBossModel = React.memo(function IgnisBossModel({
  animRef,
}: {
  animRef: React.MutableRefObject<BossAnimState>;
}) {
  const rig = useMemo(() => buildIgnisRig(), []);
  useEffect(() => () => rig.dispose(), [rig]);

  const enrageAuraRef = useRef<THREE.Group>(null);
  const superArmorAuraRef = useRef<THREE.Group>(null);

  useFrame((state) => {
    const a = animRef.current;
    const t = state.clock.elapsedTime;
    const isMoving = a.speed > 0.6;
    const walkPhase = t * 6.8;

    let hipY = 1.0 + Math.abs(Math.sin(t * 2.4)) * 0.03;
    let torsoRotX = isMoving ? 0.16 : 0.05;
    let torsoRotY = 0;
    let lX = 0.15;
    let lZ = 0.25;
    let lEX = 0.35;
    let rX = -0.35;
    let rZ = -0.25;
    let rEX = 0.45;
    let lHipX = isMoving ? Math.sin(walkPhase) * 0.56 : 0.04;
    let rHipX = isMoving ? -Math.sin(walkPhase) * 0.56 : -0.04;
    let lKneeX = isMoving ? Math.max(0, -Math.cos(walkPhase) * 0.6) : 0.08;
    let rKneeX = isMoving ? Math.max(0, Math.cos(walkPhase) * 0.6) : 0.08;

    if (a.stunned) {
      torsoRotX = -0.22;
      lX = -0.5;
      rX = -0.5;
    } else if (a.attackTimer > 0) {
      if (a.attackKind === 'slam' || a.attackKind === 'stompCharge') {
        const slamming = a.attackTimer < 0.24;
        hipY = slamming ? 0.78 : 1.14;
        torsoRotX = slamming ? 0.52 : -0.28;
        rX = slamming ? 0.95 : -2.65;
        lX = slamming ? 0.65 : -2.25;
        rEX = 0.15;
        lEX = 0.2;
      } else if (a.attackKind === 'dash') {
        torsoRotX = 0.38;
        torsoRotY = -0.45;
        rX = -1.1;
        rZ = -0.85;
        lX = -0.4;
      } else {
        // Colossal Molten Great-Hammer cleave
        torsoRotY = a.attackKind === 'swing2' ? -0.85 : 0.85;
        rX = -1.35;
        rZ = -0.55;
        rEX = 0.15;
        lX = -0.7;
      }
    } else if (a.royalIntroMode && a.royalIntroMode !== 'none') {
      torsoRotX = -0.1;
      rX = -2.1;
      lX = 0.3;
    }

    const lr = 0.22;
    rig.hips.position.y = THREE.MathUtils.lerp(rig.hips.position.y, hipY, lr);
    rig.torso.rotation.x = THREE.MathUtils.lerp(rig.torso.rotation.x, torsoRotX, lr);
    rig.torso.rotation.y = THREE.MathUtils.lerp(rig.torso.rotation.y, torsoRotY, lr);
    rig.lShoulder.rotation.x = THREE.MathUtils.lerp(rig.lShoulder.rotation.x, lX, lr);
    rig.lShoulder.rotation.z = THREE.MathUtils.lerp(rig.lShoulder.rotation.z, lZ, lr);
    rig.lElbow.rotation.x = THREE.MathUtils.lerp(rig.lElbow.rotation.x, lEX, lr);
    rig.rShoulder.rotation.x = THREE.MathUtils.lerp(rig.rShoulder.rotation.x, rX, lr);
    rig.rShoulder.rotation.z = THREE.MathUtils.lerp(rig.rShoulder.rotation.z, rZ, lr);
    rig.rElbow.rotation.x = THREE.MathUtils.lerp(rig.rElbow.rotation.x, rEX, lr);
    rig.lHip.rotation.x = THREE.MathUtils.lerp(rig.lHip.rotation.x, lHipX, lr);
    rig.rHip.rotation.x = THREE.MathUtils.lerp(rig.rHip.rotation.x, rHipX, lr);
    rig.lKnee.rotation.x = THREE.MathUtils.lerp(rig.lKnee.rotation.x, lKneeX, lr);
    rig.rKnee.rotation.x = THREE.MathUtils.lerp(rig.rKnee.rotation.x, rKneeX, lr);

    // Furnace heart & exhaust vent magma pulse
    const furnacePulse = 1.0 + Math.sin(t * (a.phase2 ? 14 : 6.5)) * 0.14;
    rig.chestFurnace.scale.set(1.3 * furnacePulse, furnacePulse, 0.55);
    rig.ventGlowL.scale.set(1, 1 + Math.sin(t * 10) * 0.25, 1);
    rig.ventGlowR.scale.set(1, 1 + Math.cos(t * 10) * 0.25, 1);

    rig.magmaMat.emissiveIntensity =
      a.hitFlash > 0.09 ? 4.2 : a.phase2 ? 3.1 + Math.sin(t * 16) * 0.5 : 2.3;
    rig.armorMat.emissive.set(
      a.hitFlash > 0.09 ? '#ffffff' : a.superArmor ? '#fbbf24' : '#7c2d12',
    );
    rig.armorMat.emissiveIntensity = a.hitFlash > 0.09 ? 2.1 : a.superArmor ? 1.05 : 0.45;

    if (enrageAuraRef.current) {
      enrageAuraRef.current.visible = a.phase2;
      if (a.phase2) enrageAuraRef.current.rotation.y = t * 3.4;
    }
    if (superArmorAuraRef.current) {
      superArmorAuraRef.current.visible = Boolean(a.superArmor);
      if (a.superArmor) superArmorAuraRef.current.rotation.y = -t * 3.2;
    }
  });

  return (
    <group scale={[1.76, 1.76, 1.76]}>
      <primitive object={rig.root} />
      <group ref={superArmorAuraRef} position={[0, 1.35, 0]} visible={false}>
        <mesh>
          <cylinderGeometry args={[0.98, 1.04, 2.0, 10, 1, true]} />
          <meshBasicMaterial
            color="#fbbf24"
            transparent
            opacity={0.24}
            side={THREE.DoubleSide}
            toneMapped={false}
          />
        </mesh>
      </group>
      <group ref={enrageAuraRef} position={[0, 1.35, 0]} visible={false}>
        <mesh>
          <coneGeometry args={[1.25, 2.85, 10, 1, true]} />
          <meshBasicMaterial
            color="#f97316"
            transparent
            opacity={0.3}
            side={THREE.DoubleSide}
            toneMapped={false}
          />
        </mesh>
      </group>
    </group>
  );
});

/** KRYOS — Frost Sovereign animated levitating boss model. */
const KryosBossModel = React.memo(function KryosBossModel({
  animRef,
}: {
  animRef: React.MutableRefObject<BossAnimState>;
}) {
  const rig = useMemo(() => buildKryosRig(), []);
  useEffect(() => () => rig.dispose(), [rig]);

  const enrageAuraRef = useRef<THREE.Group>(null);
  const superArmorAuraRef = useRef<THREE.Group>(null);

  useFrame((state) => {
    const a = animRef.current;
    const t = state.clock.elapsedTime;
    const isMoving = a.speed > 0.8;

    let hipY = 1.06 + Math.sin(t * 2.8) * 0.08;
    let torsoRotX = isMoving ? 0.16 : 0.02;
    let torsoRotY = 0;
    let lX = 0.22;
    let lZ = 0.32;
    let lEX = 0.42;
    let rX = -0.45;
    let rZ = -0.25;
    let rEX = 0.35;
    let capeLift = isMoving ? 0.85 : 0.42;

    if (a.stunned) {
      torsoRotX = -0.28;
      lX = -0.5;
      rX = -0.5;
    } else if (a.attackTimer > 0) {
      if (a.attackKind === 'voidBarrage' || a.attackKind === 'laser') {
        hipY = 1.18;
        torsoRotX = -0.14;
        lX = -1.65;
        lZ = 0.55;
        rX = -1.95;
        rZ = -0.3;
        rEX = 0.1;
        capeLift = 1.15;
      } else if (a.attackKind === 'slam') {
        hipY = 1.24;
        rX = -2.5;
        lX = -2.2;
        capeLift = 1.25;
      } else {
        torsoRotY = 0.6;
        rX = -1.4;
        rZ = -0.4;
        rEX = 0.15;
        capeLift = 0.95;
      }
    } else if (a.royalIntroMode && a.royalIntroMode !== 'none') {
      hipY = 1.16;
      lX = 0.55;
      lZ = 0.45;
      rX = -1.35;
      capeLift = 1.1;
    }

    const lr = 0.22;
    rig.hips.position.y = THREE.MathUtils.lerp(rig.hips.position.y, hipY, lr);
    rig.torso.rotation.x = THREE.MathUtils.lerp(rig.torso.rotation.x, torsoRotX, lr);
    rig.torso.rotation.y = THREE.MathUtils.lerp(rig.torso.rotation.y, torsoRotY, lr);
    rig.lShoulder.rotation.x = THREE.MathUtils.lerp(rig.lShoulder.rotation.x, lX, lr);
    rig.lShoulder.rotation.z = THREE.MathUtils.lerp(rig.lShoulder.rotation.z, lZ, lr);
    rig.lElbow.rotation.x = THREE.MathUtils.lerp(rig.lElbow.rotation.x, lEX, lr);
    rig.rShoulder.rotation.x = THREE.MathUtils.lerp(rig.rShoulder.rotation.x, rX, lr);
    rig.rShoulder.rotation.z = THREE.MathUtils.lerp(rig.rShoulder.rotation.z, rZ, lr);
    rig.rElbow.rotation.x = THREE.MathUtils.lerp(rig.rElbow.rotation.x, rEX, lr);

    // Floating serene legs
    rig.lHip.rotation.x = THREE.MathUtils.lerp(rig.lHip.rotation.x, 0.16 + Math.sin(t * 2.4) * 0.06, lr);
    rig.rHip.rotation.x = THREE.MathUtils.lerp(rig.rHip.rotation.x, 0.06 - Math.sin(t * 2.4) * 0.06, lr);
    rig.lKnee.rotation.x = THREE.MathUtils.lerp(rig.lKnee.rotation.x, 0.22, lr);
    rig.rKnee.rotation.x = THREE.MathUtils.lerp(rig.rKnee.rotation.x, 0.12, lr);

    // Floating Ice-Crystal Crown, 6-Spear Halo, Scepter Crystal, Frost Cloak & Levitation Ring
    rig.crownGroup.position.y = 0.38 + Math.sin(t * 3.6) * 0.04;
    rig.crownGroup.rotation.y = t * 0.85;
    rig.spearHaloGroup.rotation.z =
      t * (a.attackTimer > 0 ? 4.8 : a.phase2 ? 2.4 : 1.05);
    rig.scepterCore.rotation.y = t * 3.5;
    rig.scepterCore.rotation.x = t * 2.1;
    rig.levitationRingGroup.rotation.y = -t * 1.85;

    rig.capeSeg1.rotation.x = -(capeLift * 0.52 + Math.sin(t * 3.8) * 0.08);
    rig.capeSeg2.rotation.x = -(capeLift * 0.26 + Math.sin(t * 3.8 - 0.8) * 0.1);
    rig.capeSeg3.rotation.x = -(capeLift * 0.18 + Math.sin(t * 3.8 - 1.6) * 0.12);

    rig.iceMat.emissiveIntensity =
      a.hitFlash > 0.09 ? 3.8 : a.phase2 ? 2.7 + Math.sin(t * 14) * 0.45 : 1.95;
    rig.armorMat.emissive.set(
      a.hitFlash > 0.09 ? '#ffffff' : a.superArmor ? '#fbbf24' : '#0c4a6e',
    );
    rig.armorMat.emissiveIntensity = a.hitFlash > 0.09 ? 2.2 : a.superArmor ? 0.9 : 0.38;

    if (enrageAuraRef.current) {
      enrageAuraRef.current.visible = a.phase2;
      if (a.phase2) enrageAuraRef.current.rotation.y = t * 3.6;
    }
    if (superArmorAuraRef.current) {
      superArmorAuraRef.current.visible = Boolean(a.superArmor);
      if (a.superArmor) superArmorAuraRef.current.rotation.y = -t * 3.5;
    }
  });

  return (
    <group scale={[1.62, 1.62, 1.62]}>
      <primitive object={rig.root} />
      <group ref={superArmorAuraRef} position={[0, 1.32, 0]} visible={false}>
        <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, -0.25, 0]}>
          <torusGeometry args={[0.96, 0.05, 6, 20]} />
          <meshBasicMaterial color="#fde047" toneMapped={false} />
        </mesh>
      </group>
      <group ref={enrageAuraRef} position={[0, 1.32, 0]} visible={false}>
        <mesh>
          <coneGeometry args={[1.18, 2.7, 8, 1, true]} />
          <meshBasicMaterial
            color="#38bdf8"
            transparent
            opacity={0.28}
            side={THREE.DoubleSide}
            toneMapped={false}
          />
        </mesh>
      </group>
    </group>
  );
});

export const BossModel = React.memo(function BossModel({
  kind,
  animRef,
}: {
  kind: BossKind;
  animRef: React.MutableRefObject<BossAnimState>;
}) {
  if (kind === 'cyberBruiser') {
    return <KairoBossModel animRef={animRef} />;
  }
  if (kind === 'cyberSamurai') {
    return <RyujinBossModel animRef={animRef} />;
  }
  if (kind === 'titanMech') {
    return <TitanXBossModel animRef={animRef} />;
  }
  if (kind === 'voidOverlord') {
    return <VexusBossModel animRef={animRef} />;
  }
  if (kind === 'stormPhantom') {
    return <VoltusBossModel animRef={animRef} />;
  }
  if (kind === 'magmaBerserker') {
    return <IgnisBossModel animRef={animRef} />;
  }
  if (kind === 'frostSovereign') {
    return <KryosBossModel animRef={animRef} />;
  }
  return <LegacyBossModel kind={kind} animRef={animRef} />;
});

const LegacyBossModel = React.memo(function LegacyBossModel({
  kind,
  animRef,
}: {
  kind: BossKind;
  animRef: React.MutableRefObject<BossAnimState>;
}) {
  const armorTex = useMemo(() => createBossArmorTexture(kind), [kind]);

  const hipsRef = useRef<THREE.Group>(null);
  const torsoRef = useRef<THREE.Group>(null);
  const headRef = useRef<THREE.Group>(null);
  const lShoulderRef = useRef<THREE.Group>(null);
  const lElbowRef = useRef<THREE.Group>(null);
  const rShoulderRef = useRef<THREE.Group>(null);
  const rElbowRef = useRef<THREE.Group>(null);
  const lHipRef = useRef<THREE.Group>(null);
  const lKneeRef = useRef<THREE.Group>(null);
  const rHipRef = useRef<THREE.Group>(null);
  const rKneeRef = useRef<THREE.Group>(null);
  const capeRef = useRef<THREE.Group>(null);
  const orbitRocksRef = useRef<THREE.Group>(null);
  const levitationRingRef = useRef<THREE.Group>(null);
  const enrageAuraRef = useRef<THREE.Group>(null);
  const superArmorAuraRef = useRef<THREE.Group>(null);
  const bossTorsoMatRef = useRef<any>(null);
  const coreMatRef = useRef<any>(null);
  const kairoScannerRef = useRef<THREE.Mesh>(null);
  const kairoBatonRef = useRef<THREE.Group>(null);
  const titanCannonLRef = useRef<THREE.Group>(null);
  const titanCannonRRef = useRef<THREE.Group>(null);
  const titanThrustersRef = useRef<THREE.Group>(null);
  const vexusEyeGlareRef = useRef<THREE.Group>(null);

  const baseHipY = kind === 'titanMech' ? 0.99 : 0.97;

  useFrame(({clock}) => {
    const t = clock.getElapsedTime();
    const a = animRef.current;

    const moving = a.speed > 1.5;
    const freq = kind === 'cyberSamurai' ? 12 : kind === 'titanMech' ? 5.5 : 8.5;
    const amp = moving ? (kind === 'titanMech' ? 0.42 : 0.65) : 0;

    // Default combat/idle joint targets (+ Extreme Squash-Stretch, Lunges & Weapon Smears!)
    let hipY =
      kind === 'voidOverlord'
        ? baseHipY + 0.08 + Math.sin(t * 3.0) * 0.16
        : baseHipY + (moving ? Math.abs(Math.sin(t * freq)) * 0.095 : 0);
    let hipZ = 0;
    let hipRotX = moving && kind !== 'voidOverlord' ? -Math.min(0.26, a.speed * 0.015) : 0;
    let hipRotZ = 0;
    let squashX = 1;
    let squashY = 1;
    let squashZ = 1;
    let torsoRotX =
      a.stunned
        ? 0.56 + Math.sin(t * 28) * 0.14
        : a.hitFlash > 0
          ? 0.42
          : kind === 'voidOverlord'
            ? -Math.min(0.32, a.speed * 0.018)
            : 0;
    let torsoRotY = 0;
    let headRotX = a.stunned ? -0.35 : 0;
    let headRotY = 0;
    let headRotZ = a.stunned ? Math.sin(t * 24) * 0.22 : 0;

    let lHipX =
      kind === 'voidOverlord'
        ? 0.24 + Math.min(0.28, a.speed * 0.015) + Math.sin(t * 2.8) * 0.09
        : Math.sin(t * freq) * amp;
    let lKneeX =
      kind === 'voidOverlord'
        ? 0.38
        : moving
          ? Math.max(0.08, -Math.sin(t * freq) * amp * 1.1 + 0.26)
          : 0.12;
    let rHipX =
      kind === 'voidOverlord'
        ? -0.16 + Math.min(0.28, a.speed * 0.015) + Math.cos(t * 2.8) * 0.09
        : -Math.sin(t * freq) * amp;
    let rKneeX =
      kind === 'voidOverlord'
        ? 0.56
        : moving
          ? Math.max(0.08, Math.sin(t * freq) * amp * 1.1 + 0.26)
          : 0.12;

    let lX = -Math.sin(t * freq) * amp * 0.75;
    let lZ = 0.14;
    let rX = Math.sin(t * freq) * amp * 0.75;
    let rZ = -0.14;
    let lEX = -0.48;
    let rEX = -0.45;
    let capeAngle = 0.32 + (kind === 'voidOverlord' ? Math.min(0.55, a.speed * 0.025) : 0) + Math.sin(t * 8.5) * 0.14;
    let cannonTiltX = 0;
    let coreIntensity = 2.2;
    let batonSpin = Math.PI / 2;

    let rArmStretch = 1;
    if (a.attackTimer > 0) {
      if (a.attackKind === 'swing1') {
        // Extreme Overhead-to-Cross Lunge Cleave!
        hipY = baseHipY - 0.16;
        hipZ = -0.52;
        hipRotX = -0.36;
        hipRotZ = 0.22;
        torsoRotY = 1.24;
        torsoRotX = -0.26;
        headRotY = -0.95;
        squashZ = 1.2;
        rX = -2.05;
        rZ = 0.95;
        rEX = -0.04;
        rArmStretch = 1.38;
        lX = 1.15;
        lZ = 0.45;
      } else if (a.attackKind === 'swing2') {
        // Extreme Reverse Spinning Cross-Backhand!
        hipY = baseHipY - 0.14;
        hipZ = -0.48;
        hipRotX = -0.3;
        hipRotZ = -0.24;
        torsoRotY = -1.26;
        torsoRotX = -0.22;
        headRotY = 0.95;
        squashZ = 1.18;
        rX = -0.68;
        rZ = -1.18;
        rEX = -0.04;
        rArmStretch = 1.38;
        lX = -1.25;
        lZ = 0.62;
      } else if (a.attackKind === 'slam') {
        // Extreme Two-Handed Seismic Sky-to-Earth Slam!
        const slamWind = a.attackTimer > 0.35;
        if (slamWind) {
          hipY = baseHipY + 0.28;
          hipRotX = 0.34;
          torsoRotX = 0.38;
          squashY = 1.22;
          squashX = 0.88;
          lX = -2.95;
          rX = -2.95;
          lZ = 0.42;
          rZ = -0.42;
          lEX = -0.15;
          rEX = -0.15;
        } else {
          hipY = 0.54;
          hipZ = -0.58;
          hipRotX = -0.64;
          torsoRotX = -0.42;
          squashX = 1.32;
          squashY = 0.68;
          squashZ = 1.32;
          lX = -1.15;
          rX = -1.15;
          lEX = -0.08;
          rEX = -0.08;
          rArmStretch = 1.28;
        }
      } else if (a.attackKind === 'laser') {
        // Extreme Braced Hydraulic Cannon Recoil Tremble!
        const rec = Math.sin(t * 78) * 0.08;
        hipY = baseHipY - 0.22;
        hipZ = 0.24 + rec;
        hipRotX = 0.22;
        torsoRotX = 0.24 + rec;
        squashX = 1.16;
        squashY = 0.86;
        lX = -1.48 + rec;
        rX = -1.48 - rec;
        lZ = 0.55;
        rZ = -0.55;
        cannonTiltX = 0.22 + rec * 0.8;
        coreIntensity = 4.6;
      } else if (a.attackKind === 'lightning') {
        // Extreme Regal Arms-Flung-Wide Cosmic Command!
        hipY = baseHipY + 0.38 + Math.sin(t * 14) * 0.1;
        torsoRotX = 0.26;
        headRotX = -0.22;
        squashY = 1.16;
        lX = -2.35;
        rX = -2.35;
        lZ = 0.98;
        rZ = -0.98;
        lEX = -0.12;
        rEX = -0.12;
        capeAngle = 1.35 + Math.sin(t * 18) * 0.2;
      }
    }

    // HEAVY BENT-BACK KNOCKBACK RECOIL POSE (Snaps sharply backward when blasted by TITAN-ZERO heavy strikes!)
    if (a.heavyRecoil) {
      hipY = baseHipY - 0.14;
      hipZ = 0.24;
      hipRotX = 0.34;
      torsoRotX = 0.72 + Math.sin(t * 32) * 0.08;
      headRotX = -0.44;
      lHipX = 0.42;
      lKneeX = -0.35;
      rHipX = 0.26;
      rKneeX = -0.25;
      lX = 1.25;
      lZ = 0.92;
      lEX = -0.18;
      rX = 1.15;
      rZ = -0.92;
      rEX = -0.18;
    } else if (a.whiffStumble) {
      const wob = Math.sin(t * 20);
      hipY = baseHipY - 0.16;
      hipZ = -0.22;
      hipRotX = -0.36;
      hipRotZ = wob * 0.16;
      torsoRotX = -0.44 + Math.sin(t * 15) * 0.12;
      torsoRotY = wob * 0.34;
      headRotX = 0.28;
      headRotZ = -wob * 0.26;
      lHipX = -0.35 + wob * 0.25;
      lKneeX = 0.52;
      rHipX = 0.38 - wob * 0.25;
      rKneeX = 0.48;
      lX = -1.2 + wob * 0.45;
      lZ = 0.72;
      lEX = -0.25;
      rX = -0.85 - wob * 0.45;
      rZ = -0.72;
      rEX = -0.25;
    } else if (a.thrusterLunge && kind === 'titanMech') {
      // TITAN-X 3D THRUSTER LUNGE: Fires purple back-thrusters flying forward with outstretched grabbing fist!
      hipY = baseHipY + 0.12;
      hipRotX = -0.44;
      torsoRotX = -0.24;
      torsoRotY = 0.35;
      headRotX = 0.32;
      lHipX = 0.48;
      lKneeX = 0.42;
      rHipX = 0.22;
      rKneeX = 0.56;
      rX = -2.35;
      rZ = 0.18;
      rEX = -0.12;
      rArmStretch = 1.24;
      lX = 0.68;
      lZ = 0.45;
      coreIntensity = 4.6;
    }

    // 3.2-SECOND ROYAL CINEMATIC VILLAIN ENTRANCE POSES (Explicit Joint Lerp!)
    const rMode = a.royalIntroMode ?? 'none';
    const rt = a.royalIntroTime ?? 0;
    let showKairoScanner = false;
    let showVexusGlare = false;

    if (rMode === 'flank') {
      // Flanking Squadmates: Menacing ready stance 6-8 units behind Lead Villain!
      hipY = kind === 'voidOverlord' ? baseHipY + 0.12 + Math.sin(t * 3) * 0.1 : baseHipY - 0.07;
      torsoRotX = -0.1;
      torsoRotY = -0.26;
      headRotY = 0.22;
      lHipX = -0.22;
      lKneeX = 0.42;
      rHipX = 0.22;
      rKneeX = 0.38;
      lX = -0.58;
      lZ = 0.28;
      lEX = -0.95;
      rX = -0.75;
      rZ = -0.32;
      rEX = -0.82;
    } else if (rMode === 'lead') {
      if (kind === 'cyberBruiser') {
        // KAIRO: Steps forward with angled shoulders -> spins glowing red plasma baton once -> rests baton casually across right shoulder + tilts head 12 deg sideways!
        const walkPh = rt < 0.75 ? Math.sin(rt * 11) : 0;
        hipY = baseHipY + Math.abs(walkPh) * 0.04;
        torsoRotY = -0.36;
        headRotY = 0.32;
        headRotZ = rt >= 1.1 ? 0.21 : 0; // 12-degree sideways menacing head tilt
        lHipX = walkPh * 0.42;
        rHipX = -walkPh * 0.42;
        lKneeX = 0.18;
        rKneeX = 0.18;
        lX = 0.18;
        lZ = 0.24;
        lEX = -0.45;
        if (rt < 1.25) {
          // Smoothly spin glowing red plasma baton once!
          rX = -1.05;
          rZ = -0.35;
          rEX = -0.65;
          batonSpin = Math.PI / 2 + Math.max(0, (rt - 0.35) / 0.85) * Math.PI * 2;
        } else {
          // Rest baton casually across right shoulder!
          rX = -2.18;
          rZ = -0.26;
          rEX = -1.32;
          batonSpin = Math.PI / 2 + 0.35;
        }
        showKairoScanner = rt > 0.65 && rt < 2.6;
      } else if (kind === 'cyberSamurai') {
        // RYUJIN: Dead-still turned 40 deg sideways, bowed oni head, left hand gripping waist scabbard -> right arm smoothly draws blazing katana diagonally across front!
        const drawT = THREE.MathUtils.clamp((rt - 0.65) / 0.62, 0, 1);
        hipY = baseHipY - 0.05;
        torsoRotY = 0.7; // 40 degrees sideways
        headRotY = -0.62;
        headRotX = 0.24; // Bowed slightly so glowing red eyes burn from shadow
        lHipX = -0.16;
        lKneeX = 0.28;
        rHipX = 0.18;
        rKneeX = 0.26;
        // Left hand gripping waist scabbard
        lX = 0.22;
        lZ = 0.22;
        lEX = -1.24;
        // Right arm draws katana outward and locks diagonally across front
        rX = THREE.MathUtils.lerp(-0.25, -1.28, drawT);
        rZ = THREE.MathUtils.lerp(-0.24, 0.62, drawT);
        rEX = THREE.MathUtils.lerp(-1.25, -0.52, drawT);
      } else if (kind === 'titanMech') {
        // TITAN-X: Heavy one-knee impact landing -> rises slowly to full towering 1.8x height with fists clenched downward + surging purple chest core + twin shoulder cannons tilting forward!
        if (rt < 1.15) {
          hipY = 0.56;
          hipRotX = -0.38;
          torsoRotX = -0.18;
          headRotX = 0.28;
          lHipX = -1.16;
          lKneeX = 1.56;
          rHipX = 0.62;
          rKneeX = 1.38;
          rX = -1.25;
          rEX = -0.22;
          lX = 0.65;
          lZ = 0.32;
          lEX = -0.45;
          coreIntensity = 0.35 + (rt / 1.15) * 0.9;
          cannonTiltX = -0.22;
        } else {
          const riseT = THREE.MathUtils.clamp((rt - 1.15) / 0.85, 0, 1);
          hipY = THREE.MathUtils.lerp(0.56, baseHipY, riseT);
          hipRotX = THREE.MathUtils.lerp(-0.38, 0, riseT);
          torsoRotX = THREE.MathUtils.lerp(-0.18, 0, riseT);
          headRotX = THREE.MathUtils.lerp(0.28, 0.08, riseT);
          lHipX = THREE.MathUtils.lerp(-1.16, -0.06, riseT);
          lKneeX = THREE.MathUtils.lerp(1.56, 0.14, riseT);
          rHipX = THREE.MathUtils.lerp(0.62, 0.06, riseT);
          rKneeX = THREE.MathUtils.lerp(1.38, 0.14, riseT);
          // Heavy armored fists clenched downward at sides
          lX = 0.08;
          lZ = 0.24;
          lEX = -0.26;
          rX = 0.08;
          rZ = -0.24;
          rEX = -0.26;
          // Surge purple chest core from dim to blinding intensity & tilt cannons forward!
          coreIntensity = THREE.MathUtils.lerp(1.25, 4.4, riseT);
          cannonTiltX = THREE.MathUtils.lerp(-0.22, 0.18, riseT);
        }
      } else {
        // VEXUS: Regal motionless levitation — torso upright, arms spread open 35 deg to sides with palms angled down, head tilted down, galaxy cape billowing upward!
        hipY = baseHipY + 0.12 + Math.sin(t * 2.6) * 0.1;
        torsoRotX = 0;
        torsoRotY = 0;
        headRotX = 0.24;
        lHipX = 0.14;
        lKneeX = 0.26;
        rHipX = -0.08;
        rKneeX = 0.44;
        lX = -0.24;
        lZ = 0.62; // ~35 degrees spread outward
        lEX = -0.28;
        rX = -0.24;
        rZ = -0.62;
        rEX = -0.28;
        capeAngle = 0.96 + Math.sin(t * 9) * 0.12; // Billows dramatically upward!
        showVexusGlare = rt > 0.7 && rt < 2.7;
      }
    }

    const lerpRate = rMode !== 'none' ? 0.22 : a.attackTimer > 0 ? 0.56 : 0.34;
    if (hipsRef.current) {
      hipsRef.current.position.y = THREE.MathUtils.lerp(hipsRef.current.position.y, hipY, lerpRate);
      hipsRef.current.position.z = THREE.MathUtils.lerp(hipsRef.current.position.z, hipZ, lerpRate);
      hipsRef.current.rotation.x = THREE.MathUtils.lerp(hipsRef.current.rotation.x, hipRotX, lerpRate);
      hipsRef.current.rotation.z = THREE.MathUtils.lerp(hipsRef.current.rotation.z, hipRotZ, lerpRate);
      hipsRef.current.scale.set(
        THREE.MathUtils.lerp(hipsRef.current.scale.x, squashX, 0.42),
        THREE.MathUtils.lerp(hipsRef.current.scale.y, squashY, 0.42),
        THREE.MathUtils.lerp(hipsRef.current.scale.z, squashZ, 0.42),
      );
    }
    if (lHipRef.current && lKneeRef.current && rHipRef.current && rKneeRef.current) {
      lHipRef.current.rotation.x = THREE.MathUtils.lerp(lHipRef.current.rotation.x, lHipX, lerpRate);
      lKneeRef.current.rotation.x = THREE.MathUtils.lerp(lKneeRef.current.rotation.x, lKneeX, lerpRate);
      rHipRef.current.rotation.x = THREE.MathUtils.lerp(rHipRef.current.rotation.x, rHipX, lerpRate);
      rKneeRef.current.rotation.x = THREE.MathUtils.lerp(rKneeRef.current.rotation.x, rKneeX, lerpRate);
    }
    if (lShoulderRef.current && rShoulderRef.current && lElbowRef.current && rElbowRef.current) {
      lShoulderRef.current.rotation.x = THREE.MathUtils.lerp(lShoulderRef.current.rotation.x, lX, lerpRate);
      lShoulderRef.current.rotation.z = THREE.MathUtils.lerp(lShoulderRef.current.rotation.z, lZ, lerpRate);
      rShoulderRef.current.rotation.x = THREE.MathUtils.lerp(rShoulderRef.current.rotation.x, rX, lerpRate);
      rShoulderRef.current.rotation.z = THREE.MathUtils.lerp(rShoulderRef.current.rotation.z, rZ, lerpRate);
      lElbowRef.current.rotation.x = THREE.MathUtils.lerp(lElbowRef.current.rotation.x, lEX, lerpRate);
      rElbowRef.current.rotation.x = THREE.MathUtils.lerp(rElbowRef.current.rotation.x, rEX, lerpRate);
      rElbowRef.current.scale.y = THREE.MathUtils.lerp(rElbowRef.current.scale.y, rArmStretch, 0.55);
    }
    if (torsoRef.current) {
      torsoRef.current.rotation.x = THREE.MathUtils.lerp(torsoRef.current.rotation.x, torsoRotX, lerpRate);
      torsoRef.current.rotation.y = THREE.MathUtils.lerp(torsoRef.current.rotation.y, torsoRotY, lerpRate);
    }
    if (headRef.current) {
      headRef.current.rotation.x = THREE.MathUtils.lerp(headRef.current.rotation.x, headRotX, lerpRate);
      headRef.current.rotation.y = THREE.MathUtils.lerp(headRef.current.rotation.y, headRotY, lerpRate);
      headRef.current.rotation.z = THREE.MathUtils.lerp(headRef.current.rotation.z, headRotZ, lerpRate);
    }
    if (kairoBatonRef.current) {
      kairoBatonRef.current.rotation.x = batonSpin;
    }
    if (kairoScannerRef.current) {
      kairoScannerRef.current.visible = showKairoScanner;
      if (showKairoScanner) {
        kairoScannerRef.current.position.x = Math.sin(t * 8.5) * 0.16;
      }
    }
    if (titanCannonLRef.current && titanCannonRRef.current) {
      titanCannonLRef.current.rotation.x = THREE.MathUtils.lerp(titanCannonLRef.current.rotation.x, cannonTiltX, 0.22);
      titanCannonRRef.current.rotation.x = THREE.MathUtils.lerp(titanCannonRRef.current.rotation.x, cannonTiltX, 0.22);
    }
    if (titanThrustersRef.current) {
      const thrustOn = Boolean(a.thrusterLunge);
      titanThrustersRef.current.visible = thrustOn;
      if (thrustOn) {
        const fl = 0.9 + Math.sin(t * 62) * 0.28;
        titanThrustersRef.current.scale.set(1, 1, fl);
      }
    }
    if (coreMatRef.current) {
      coreMatRef.current.emissiveIntensity = THREE.MathUtils.lerp(coreMatRef.current.emissiveIntensity, coreIntensity, 0.2);
    }
    if (vexusEyeGlareRef.current) {
      vexusEyeGlareRef.current.visible = showVexusGlare;
      if (showVexusGlare) {
        const gs = 1.0 + Math.sin(t * 28) * 0.32;
        vexusEyeGlareRef.current.scale.set(gs * 1.4, gs * 0.75, 1);
      }
    }
    if (capeRef.current) {
      capeRef.current.rotation.x = THREE.MathUtils.lerp(capeRef.current.rotation.x, capeAngle, 0.22);
    }
    if (orbitRocksRef.current) orbitRocksRef.current.rotation.y = t * (rMode === 'lead' ? 0.75 : 1.45);
    if (levitationRingRef.current) {
      levitationRingRef.current.rotation.y = -t * 3.2;
      const lp = 1 + Math.sin(t * 6.5) * 0.08;
      levitationRingRef.current.scale.set(lp, 1, lp);
    }
    if (enrageAuraRef.current) {
      enrageAuraRef.current.visible = a.phase2;
      if (a.phase2) {
        const pulse = 1.0 + Math.sin(t * 14) * 0.1;
        enrageAuraRef.current.scale.set(pulse, pulse * 1.15, pulse);
        enrageAuraRef.current.rotation.y = t * 4.5;
      }
    }
    if (superArmorAuraRef.current) {
      const sa = Boolean(a.superArmor);
      superArmorAuraRef.current.visible = sa;
      if (sa) {
        const sp = 1.0 + Math.sin(t * 22) * 0.06;
        superArmorAuraRef.current.scale.set(sp, sp, sp);
        superArmorAuraRef.current.rotation.y = -t * 4.2;
      }
    }
    // 70ms Bright White Mesh Hit-Flash + Golden Super-Armor Windup Rim!
    if (bossTorsoMatRef.current) {
      if (a.hitFlash > 0.09) {
        bossTorsoMatRef.current.emissive.set('#ffffff');
        bossTorsoMatRef.current.emissiveIntensity = 2.6;
      } else if (a.whiffStumble) {
        bossTorsoMatRef.current.emissive.set('#fb923c');
        bossTorsoMatRef.current.emissiveIntensity = 0.75 + Math.sin(t * 20) * 0.25;
      } else if (a.superArmor) {
        bossTorsoMatRef.current.emissive.set('#fbbf24');
        bossTorsoMatRef.current.emissiveIntensity = 1.1 + Math.sin(t * 24) * 0.35;
      } else {
        bossTorsoMatRef.current.emissive.set(
          kind === 'voidOverlord' ? '#581c87' : '#000000',
        );
        bossTorsoMatRef.current.emissiveIntensity =
          kind === 'voidOverlord' ? 0.55 : 0;
      }
    }
  });

  const scale =
    kind === 'titanMech'
      ? 2.25
      : kind === 'voidOverlord'
        ? 1.95
        : kind === 'cyberSamurai'
          ? 1.55
          : 1.5;

  const colors =
    kind === 'cyberBruiser'
      ? {torso: '#1f2937', trim: '#ef4444', limbs: '#111827', glow: '#ff2442'}
      : kind === 'cyberSamurai'
        ? {torso: '#991b1b', trim: '#fbbf24', limbs: '#18181b', glow: '#ff2a55'}
        : kind === 'titanMech'
          ? {torso: '#475569', trim: '#9333ea', limbs: '#334155', glow: '#d946ef'}
          : {torso: '#0c061c', trim: '#7e22ce', limbs: '#090414', glow: '#c084fc'};

  return (
    <group scale={[scale, scale, scale]}>
      <group ref={hipsRef} position={[0, baseHipY, 0]}>
        {/* Wave 4 Void Overlord Levitation Energy Ring beneath boots */}
        {kind === 'voidOverlord' && (
          <group ref={levitationRingRef} position={[0, -0.88, 0]}>
            <mesh rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[0.52, 0.72, 24]} />
              <meshBasicMaterial
                color="#c084fc"
                transparent
                opacity={0.78}
                side={THREE.DoubleSide}
                toneMapped={false}
              />
            </mesh>
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.14, 0]}>
              <ringGeometry args={[0.26, 0.4, 18]} />
              <meshBasicMaterial
                color="#e879f9"
                transparent
                opacity={0.62}
                side={THREE.DoubleSide}
                toneMapped={false}
              />
            </mesh>
          </group>
        )}
        {/* Golden Super-Armor Shield Shell (Active during heavy uninterruptible windups!) */}
        <group ref={superArmorAuraRef} position={[0, 0.55, 0]} visible={false}>
          <mesh>
            <cylinderGeometry args={[0.92, 0.96, 1.9, 10, 1, true]} />
            <meshBasicMaterial
              color="#fbbf24"
              transparent
              opacity={0.28}
              side={THREE.DoubleSide}
              toneMapped={false}
            />
          </mesh>
          <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, -0.35, 0]}>
            <torusGeometry args={[1.05, 0.06, 6, 20]} />
            <meshBasicMaterial color="#fde047" toneMapped={false} />
          </mesh>
        </group>
        {/* Permanent Phase 2 Enrage Glowing Boss Aura */}
        <group ref={enrageAuraRef} position={[0, 0.45, 0]} visible={false}>
          <mesh>
            <coneGeometry args={[1.25, 2.8, 10, 1, true]} />
            <meshBasicMaterial
              color={colors.glow}
              transparent
              opacity={0.34}
              side={THREE.DoubleSide}
              toneMapped={false}
            />
          </mesh>
          <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, -0.25, 0]}>
            <torusGeometry args={[1.28, 0.08, 6, 22]} />
            <meshBasicMaterial color={colors.glow} toneMapped={false} />
          </mesh>
        </group>
        {/* Sculpted Armored Pelvis */}
        <mesh position={[0, 0.02, 0]} castShadow>
          <cylinderGeometry args={[0.32, 0.35, 0.24, 10]} />
          <meshStandardMaterial
            color={colors.trim}
            metalness={0.75}
            roughness={0.28}
          />
        </mesh>

        {/* SCULPTED ARMORED TORSO */}
        <group ref={torsoRef} position={[0, 0.14, 0]}>
          <mesh position={[0, 0.38, 0]} castShadow receiveShadow>
            {kind === 'titanMech' ? (
              <boxGeometry args={[1.18, 0.84, 0.74]} />
            ) : (
              <cylinderGeometry args={[0.42, 0.3, 0.74, 12]} />
            )}
            <meshStandardMaterial
              ref={bossTorsoMatRef}
              map={armorTex.map}
              bumpMap={armorTex.bump}
              bumpScale={0.05}
              emissive={kind === 'voidOverlord' ? '#581c87' : '#000000'}
              emissiveIntensity={kind === 'voidOverlord' ? 0.55 : 0}
              metalness={0.74}
              roughness={0.28}
            />
          </mesh>

          {/* Sculpted Heavy Shoulder Armor Pauldrons */}
          <mesh
            position={[kind === 'titanMech' ? -0.78 : -0.52, 0.68, 0]}
            castShadow>
            <sphereGeometry args={[kind === 'titanMech' ? 0.3 : 0.22, 12, 10]} />
            <meshStandardMaterial
              color={colors.trim}
              metalness={0.78}
              roughness={0.24}
            />
          </mesh>
          <mesh
            position={[kind === 'titanMech' ? 0.78 : 0.52, 0.68, 0]}
            castShadow>
            <sphereGeometry args={[kind === 'titanMech' ? 0.3 : 0.22, 12, 10]} />
            <meshStandardMaterial
              color={colors.trim}
              metalness={0.78}
              roughness={0.24}
            />
          </mesh>

          {/* Glowing Reactor Core */}
          <mesh position={[0, 0.44, kind === 'titanMech' ? -0.39 : -0.36]}>
            <octahedronGeometry args={[kind === 'titanMech' ? 0.22 : 0.14, 0]} />
            <meshStandardMaterial
              ref={coreMatRef}
              color={colors.glow}
              emissive={colors.glow}
              emissiveIntensity={2.2}
              toneMapped={false}
            />
          </mesh>

          {/* WAVE 3 TITAN MECH: Twin Multi-Barrel Shoulder Laser Cannons + Purple Back-Thrusters */}
          {kind === 'titanMech' && (
            <>
              {[-0.78, 0.78].map((cx, i) => (
                <group
                  key={i}
                  ref={i === 0 ? titanCannonLRef : titanCannonRRef}
                  position={[cx, 0.96, -0.18]}>
                  <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
                    <cylinderGeometry args={[0.16, 0.22, 1.15, 12]} />
                    <meshStandardMaterial
                      color="#1e293b"
                      metalness={0.88}
                      roughness={0.2}
                    />
                  </mesh>
                  <mesh position={[0, 0, -0.6]}>
                    <sphereGeometry args={[0.15, 10, 10]} />
                    <meshBasicMaterial color="#e879f9" toneMapped={false} />
                  </mesh>
                </group>
              ))}
              {/* Twin Armored Back-Thruster Nozzles (+Z back) */}
              {[-0.34, 0.34].map((tx, ti) => (
                <mesh
                  key={`noz-${ti}`}
                  position={[tx, 0.44, 0.44]}
                  rotation={[Math.PI / 2, 0, 0]}>
                  <cylinderGeometry args={[0.16, 0.22, 0.32, 10]} />
                  <meshStandardMaterial color="#1e293b" metalness={0.85} roughness={0.25} />
                </mesh>
              ))}
              {/* Bright Purple Jet-Thruster Flame Cones (visible during 3D Sky-Grab Thruster Lunge!) */}
              <group ref={titanThrustersRef} position={[0, 0.44, 0.56]} visible={false}>
                {[-0.34, 0.34].map((tx, ti) => (
                  <group key={`tflm-${ti}`} position={[tx, 0, 0]}>
                    <mesh position={[0, 0, 0.72]} rotation={[Math.PI / 2, 0, 0]}>
                      <coneGeometry args={[0.26, 1.45, 10]} />
                      <meshBasicMaterial
                        color="#c084fc"
                        transparent
                        opacity={0.88}
                        toneMapped={false}
                      />
                    </mesh>
                    <mesh position={[0, 0, 0.48]} rotation={[Math.PI / 2, 0, 0]}>
                      <coneGeometry args={[0.13, 0.92, 8]} />
                      <meshBasicMaterial color="#ffffff" toneMapped={false} />
                    </mesh>
                  </group>
                ))}
              </group>
            </>
          )}

          {/* WAVE 4 VOID OVERLORD: Tattered Cosmic Cape + Orbiting Obsidian Rocks */}
          {kind === 'voidOverlord' && (
            <>
              <group ref={capeRef} position={[0, 0.68, 0.28]}>
                <mesh position={[0, -0.58, 0.06]} castShadow>
                  <boxGeometry args={[1.05, 1.25, 0.04]} />
                  <meshStandardMaterial
                    map={armorTex.map}
                    emissive="#581c87"
                    emissiveIntensity={0.45}
                    roughness={0.75}
                    side={THREE.DoubleSide}
                  />
                </mesh>
              </group>
              <group ref={orbitRocksRef} position={[0, 0.4, 0]}>
                {[0, 1, 2, 3, 4].map((idx) => {
                  const ang = (idx / 5) * Math.PI * 2;
                  return (
                    <mesh
                      key={`rock-${idx}`}
                      position={[
                        Math.cos(ang) * 1.65,
                        Math.sin(idx * 1.7) * 0.4,
                        Math.sin(ang) * 1.65,
                      ]}
                      castShadow>
                      <dodecahedronGeometry args={[0.25, 0]} />
                      <meshStandardMaterial
                        color="#1e1b4b"
                        emissive="#9333ea"
                        emissiveIntensity={0.8}
                        roughness={0.45}
                        metalness={0.5}
                      />
                    </mesh>
                  );
                })}
              </group>
            </>
          )}

          {/* SCULPTED BOSS HELMET HEAD */}
          <group ref={headRef} position={[0, kind === 'titanMech' ? 1.06 : 0.96, 0]}>
            <mesh scale={[0.95, 1.06, 1.0]} castShadow>
              <sphereGeometry args={[0.27, 16, 14]} />
              <meshStandardMaterial
                map={armorTex.map}
                bumpMap={armorTex.bump}
                bumpScale={0.04}
                metalness={0.82}
                roughness={0.22}
              />
            </mesh>
            {kind === 'voidOverlord' ? (
              <>
                <mesh position={[-0.1, 0.03, -0.25]}>
                  <boxGeometry args={[0.12, 0.065, 0.04]} />
                  <meshBasicMaterial color="#ffffff" toneMapped={false} />
                </mesh>
                <mesh position={[0.1, 0.03, -0.25]}>
                  <boxGeometry args={[0.12, 0.065, 0.04]} />
                  <meshBasicMaterial color="#ffffff" toneMapped={false} />
                </mesh>
                {/* VEXUS Bright Violet-White Eye Glare Flare (Royal Entrance!) */}
                <group ref={vexusEyeGlareRef} position={[0, 0.03, -0.29]} visible={false}>
                  <mesh>
                    <boxGeometry args={[0.92, 0.045, 0.02]} />
                    <meshBasicMaterial color="#e879f9" toneMapped={false} />
                  </mesh>
                  <mesh>
                    <boxGeometry args={[0.42, 0.08, 0.025]} />
                    <meshBasicMaterial color="#ffffff" toneMapped={false} />
                  </mesh>
                </group>
                <mesh position={[-0.28, 0.34, -0.04]} rotation={[0, 0, 0.5]}>
                  <coneGeometry args={[0.09, 0.56, 7]} />
                  <meshStandardMaterial
                    color="#c084fc"
                    emissive="#a855f7"
                    emissiveIntensity={1.5}
                    metalness={0.7}
                    toneMapped={false}
                  />
                </mesh>
                <mesh position={[0.28, 0.34, -0.04]} rotation={[0, 0, -0.5]}>
                  <coneGeometry args={[0.09, 0.56, 7]} />
                  <meshStandardMaterial
                    color="#c084fc"
                    emissive="#a855f7"
                    emissiveIntensity={1.5}
                    metalness={0.7}
                    toneMapped={false}
                  />
                </mesh>
              </>
            ) : (
              <>
                <mesh position={[0, 0.04, -0.25]}>
                  <boxGeometry args={[0.38, 0.11, 0.07]} />
                  <meshBasicMaterial color={colors.glow} toneMapped={false} />
                </mesh>
                {kind === 'cyberBruiser' && (
                  <mesh ref={kairoScannerRef} position={[0, 0.04, -0.295]} visible={false}>
                    <boxGeometry args={[0.14, 0.13, 0.04]} />
                    <meshBasicMaterial color="#ffffff" toneMapped={false} />
                  </mesh>
                )}
              </>
            )}

            {kind === 'cyberSamurai' && (
              <>
                <mesh position={[-0.22, 0.32, -0.1]} rotation={[0.2, 0, 0.42]}>
                  <coneGeometry args={[0.075, 0.42, 7]} />
                  <meshBasicMaterial color="#ff2a55" toneMapped={false} />
                </mesh>
                <mesh position={[0.22, 0.32, -0.1]} rotation={[0.2, 0, -0.42]}>
                  <coneGeometry args={[0.075, 0.42, 7]} />
                  <meshBasicMaterial color="#ff2a55" toneMapped={false} />
                </mesh>
              </>
            )}
          </group>

          {/* ARTICULATED LEFT ARM */}
          <group
            ref={lShoulderRef}
            position={[kind === 'titanMech' ? -0.78 : -0.54, 0.58, 0]}>
            <mesh position={[0, -0.18, 0]} castShadow>
              <capsuleGeometry
                args={[kind === 'titanMech' ? 0.16 : 0.11, 0.2, 6, 10]}
              />
              <meshStandardMaterial color={colors.limbs} metalness={0.72} roughness={0.3} />
            </mesh>
            <group ref={lElbowRef} position={[0, -0.34, 0]}>
              <mesh position={[0, -0.18, 0]} castShadow>
                <capsuleGeometry
                  args={[kind === 'titanMech' ? 0.15 : 0.095, 0.2, 6, 10]}
                />
                <meshStandardMaterial color={colors.limbs} metalness={0.75} roughness={0.28} />
              </mesh>
            </group>
          </group>

          {/* ARTICULATED RIGHT ARM + FORGED GLOWING BOSS WEAPON */}
          <group
            ref={rShoulderRef}
            position={[kind === 'titanMech' ? 0.78 : 0.54, 0.58, 0]}>
            <mesh position={[0, -0.18, 0]} castShadow>
              <capsuleGeometry
                args={[kind === 'titanMech' ? 0.16 : 0.11, 0.2, 6, 10]}
              />
              <meshStandardMaterial color={colors.limbs} metalness={0.72} roughness={0.3} />
            </mesh>
            <group ref={rElbowRef} position={[0, -0.34, 0]}>
              <mesh position={[0, -0.18, 0]} castShadow>
                <capsuleGeometry
                  args={[kind === 'titanMech' ? 0.15 : 0.095, 0.2, 6, 10]}
                />
                <meshStandardMaterial color={colors.limbs} metalness={0.75} roughness={0.28} />
              </mesh>
              {/* Wave 1: Tactical Plasma Baton with Steel Grip & Emitter */}
              {kind === 'cyberBruiser' && (
                <group
                  ref={kairoBatonRef}
                  position={[0, -0.34, -0.45]}
                  rotation={[Math.PI / 2, 0, 0]}>
                  <mesh position={[0, -0.36, 0]}>
                    <cylinderGeometry args={[0.05, 0.055, 0.35, 8]} />
                    <meshStandardMaterial color="#1e293b" metalness={0.85} roughness={0.25} />
                  </mesh>
                  <mesh position={[0, 0.22, 0]}>
                    <cylinderGeometry args={[0.055, 0.055, 0.95, 8]} />
                    <meshBasicMaterial color="#ff2442" toneMapped={false} />
                  </mesh>
                </group>
              )}
              {/* Wave 2: Forged Plasma Odachi Katana with Tsuba Handguard */}
              {kind === 'cyberSamurai' && (
                <group position={[0, -0.34, -0.95]} rotation={[Math.PI / 2, 0, 0]}>
                  <mesh position={[0, -0.82, 0]}>
                    <cylinderGeometry args={[0.04, 0.045, 0.45, 8]} />
                    <meshStandardMaterial color="#18181b" roughness={0.7} />
                  </mesh>
                  <mesh position={[0, -0.58, 0]}>
                    <cylinderGeometry args={[0.14, 0.14, 0.05, 10]} />
                    <meshStandardMaterial color="#fbbf24" metalness={0.9} roughness={0.2} />
                  </mesh>
                  <mesh position={[0, 0.55, 0]}>
                    <boxGeometry args={[0.05, 2.25, 0.12]} />
                    <meshBasicMaterial color="#ff2a55" toneMapped={false} />
                  </mesh>
                </group>
              )}
            </group>
          </group>
        </group>

        {/* SCULPTED ARTICULATED LEGS WITH KNEE GUARDS & BOOTS (bottom at y = 0) */}
        <group
          ref={lHipRef}
          position={[kind === 'titanMech' ? -0.34 : -0.22, -0.05, 0]}>
          <mesh position={[0, -0.21, 0]} castShadow>
            <capsuleGeometry
              args={[kind === 'titanMech' ? 0.18 : 0.12, 0.24, 6, 10]}
            />
            <meshStandardMaterial color={colors.limbs} metalness={0.7} roughness={0.32} />
          </mesh>
          <group ref={lKneeRef} position={[0, -0.43, 0]}>
            <mesh position={[0, -0.18, 0]} castShadow>
              <capsuleGeometry
                args={[kind === 'titanMech' ? 0.16 : 0.1, 0.2, 6, 10]}
              />
              <meshStandardMaterial color={colors.limbs} metalness={0.72} roughness={0.3} />
            </mesh>
            <mesh position={[0, -0.36, -0.05]} castShadow>
              <boxGeometry
                args={kind === 'titanMech' ? [0.42, 0.18, 0.52] : [0.24, 0.16, 0.38]}
              />
              <meshStandardMaterial color={colors.trim} metalness={0.78} roughness={0.26} />
            </mesh>
          </group>
        </group>
        <group
          ref={rHipRef}
          position={[kind === 'titanMech' ? 0.34 : 0.22, -0.05, 0]}>
          <mesh position={[0, -0.21, 0]} castShadow>
            <capsuleGeometry
              args={[kind === 'titanMech' ? 0.18 : 0.12, 0.24, 6, 10]}
            />
            <meshStandardMaterial color={colors.limbs} metalness={0.7} roughness={0.32} />
          </mesh>
          <group ref={rKneeRef} position={[0, -0.43, 0]}>
            <mesh position={[0, -0.18, 0]} castShadow>
              <capsuleGeometry
                args={[kind === 'titanMech' ? 0.16 : 0.1, 0.2, 6, 10]}
              />
              <meshStandardMaterial color={colors.limbs} metalness={0.72} roughness={0.3} />
            </mesh>
            <mesh position={[0, -0.36, -0.05]} castShadow>
              <boxGeometry
                args={kind === 'titanMech' ? [0.42, 0.18, 0.52] : [0.24, 0.16, 0.38]}
              />
              <meshStandardMaterial color={colors.trim} metalness={0.78} roughness={0.26} />
            </mesh>
          </group>
        </group>
      </group>
    </group>
  );
});
