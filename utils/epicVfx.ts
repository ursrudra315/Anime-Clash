import * as THREE from 'three';
import type {HeroId} from '../types';
import type {ImpactWord} from './ImpactTextPool';

export type EpicMoveSlot = 'finisher' | 'skillE' | 'specialQ' | 'awakeningR';

export interface HeroEpicProfile {
  heroId: HeroId;
  auraCore: string;
  auraEdge: string;
  lightningPrimary: string;
  lightningSecondary: string;
  weaponGlow: string;
  idleAuraFloor: number; // Subtle always-on presence on showcase/high energy
  finisherCallout: string;
  skillECallout: string;
  specialQCallout: string;
  skillEImpactWord: ImpactWord;
  specialQImpactWord: ImpactWord;
}

export const HERO_EPIC_PROFILES: Record<HeroId, HeroEpicProfile> = {
  titan: {
    heroId: 'titan',
    auraCore: '#fff7d6',
    auraEdge: '#f59e0b',
    lightningPrimary: '#fef08a',
    lightningSecondary: '#ef4444',
    weaponGlow: '#ff2e4c',
    idleAuraFloor: 0.22,
    finisherCallout: 'NORMAL PUNCH IMPACT!',
    skillECallout: 'CONSECUTIVE NORMAL PUNCHES!',
    specialQCallout: 'SERIOUS SERIES: SERIOUS PUNCH!',
    skillEImpactWord: 'BARRAGE!',
    specialQImpactWord: 'SERIOUS!',
  },
  solaris: {
    heroId: 'solaris',
    auraCore: '#fff9c4',
    auraEdge: '#f59e0b',
    lightningPrimary: '#38bdf8',
    lightningSecondary: '#fde047',
    weaponGlow: '#38bdf8',
    idleAuraFloor: 0.34,
    finisherCallout: 'DRAGON STRIKE!',
    skillECallout: 'SUPER SAIYAN METEOR RUSH!',
    specialQCallout: 'SUPER KAMEHAMEHA!',
    skillEImpactWord: 'METEOR!',
    specialQImpactWord: 'KAMEHAMEHA!',
  },
  kaze: {
    heroId: 'kaze',
    auraCore: '#fff3c4',
    auraEdge: '#f97316',
    lightningPrimary: '#22d3ee',
    lightningSecondary: '#fb923c',
    weaponGlow: '#38bdf8',
    idleAuraFloor: 0.28,
    finisherCallout: 'RASENGAN IMPACT!',
    skillECallout: 'MULTI SHADOW CLONE BARRAGE!',
    specialQCallout: 'WIND STYLE: RASENSHURIKEN!',
    skillEImpactWord: 'CLONE RUSH!',
    specialQImpactWord: 'SHURIKEN!',
  },
  vector: {
    heroId: 'vector',
    auraCore: '#ffe4e6',
    auraEdge: '#ef4444',
    lightningPrimary: '#ff1e42',
    lightningSecondary: '#18181b',
    weaponGlow: '#f97316',
    idleAuraFloor: 0.26,
    finisherCallout: 'GUM-GUM BAZOOKA!',
    skillECallout: 'GUM-GUM RED HAWK GATLING!',
    specialQCallout: 'GUM-GUM RED ROC SLAM!',
    skillEImpactWord: 'GATLING!',
    specialQImpactWord: 'RED ROC!',
  },
  aether: {
    heroId: 'aether',
    auraCore: '#e0f2fe',
    auraEdge: '#a855f7',
    lightningPrimary: '#38bdf8',
    lightningSecondary: '#c084fc',
    weaponGlow: '#c084fc',
    idleAuraFloor: 0.36,
    finisherCallout: 'LIMITLESS SPATIAL THRUST!',
    skillECallout: 'CURSED TECHNIQUE LAPSE: BLUE!',
    specialQCallout: 'HOLLOW TECHNIQUE: PURPLE!',
    skillEImpactWord: 'LAPSE BLUE!',
    specialQImpactWord: 'PURPLE!',
  },
  kensai: {
    heroId: 'kensai',
    auraCore: '#d1fae5',
    auraEdge: '#10b981',
    lightningPrimary: '#00ff88',
    lightningSecondary: '#a855f7',
    weaponGlow: '#00ff88',
    idleAuraFloor: 0.3,
    finisherCallout: 'THREE-SWORD CROSS SLASH!',
    skillECallout: 'THREE-SWORD STYLE: ONI GIRI!',
    specialQCallout: 'KING OF HELL: DRAGON TWISTER!',
    skillEImpactWord: 'ONI GIRI!',
    specialQImpactWord: 'ENMA SLASH!',
  },
};

export interface EpicMoveChoreography {
  ringCount: number;
  lightningForks: number;
  slashCount: number;
  domeRadius: number;
  fovKick: number;
  hitstopSec: number;
  primaryColor: string;
  secondaryColor: string;
  impactWord: ImpactWord;
  calloutText: string;
}

/**
 * Pure deterministic choreographer that computes escalating visual punch, lightning forks,
 * shockwave rings, FOV kick, and hitstop timing for every hero move slot.
 */
export function computeEpicMoveChoreography(
  heroId: HeroId,
  slot: EpicMoveSlot,
  awakened: boolean,
): EpicMoveChoreography {
  const profile = HERO_EPIC_PROFILES[heroId];
  const mult = awakened ? 1.35 : 1.0;

  if (slot === 'specialQ') {
    return {
      ringCount: awakened ? 6 : 4,
      lightningForks: awakened ? 6 : 4,
      slashCount: heroId === 'kensai' ? (awakened ? 6 : 4) : 2,
      domeRadius: Math.round(11 * mult * 10) / 10,
      fovKick: awakened ? 17 : 14,
      hitstopSec: heroId === 'titan' ? 0.12 : 0.075,
      primaryColor: profile.lightningPrimary,
      secondaryColor: profile.lightningSecondary,
      impactWord: profile.specialQImpactWord,
      calloutText: profile.specialQCallout,
    };
  }

  if (slot === 'skillE') {
    return {
      ringCount: awakened ? 4 : 3,
      lightningForks: awakened ? 4 : 2,
      slashCount: heroId === 'kensai' ? 4 : 2,
      domeRadius: Math.round(7.5 * mult * 10) / 10,
      fovKick: awakened ? 12 : 9.5,
      hitstopSec: 0.055,
      primaryColor: profile.lightningPrimary,
      secondaryColor: profile.auraEdge,
      impactWord: profile.skillEImpactWord,
      calloutText: profile.skillECallout,
    };
  }

  if (slot === 'awakeningR') {
    return {
      ringCount: 6,
      lightningForks: 6,
      slashCount: 3,
      domeRadius: 16,
      fovKick: 18,
      hitstopSec: 0.09,
      primaryColor: profile.auraCore,
      secondaryColor: profile.auraEdge,
      impactWord: 'AWAKENED!',
      calloutText: 'LIMIT BREAKER AWAKENING!',
    };
  }

  return {
    ringCount: awakened ? 3 : 2,
    lightningForks: awakened ? 3 : 2,
    slashCount: heroId === 'kensai' ? 3 : 1,
    domeRadius: Math.round(6.2 * mult * 10) / 10,
    fovKick: awakened ? 10.5 : 8.5,
    hitstopSec: 0.065,
    primaryColor: profile.lightningPrimary,
    secondaryColor: profile.auraEdge,
    impactWord: profile.skillEImpactWord,
    calloutText: profile.finisherCallout,
  };
}

const ANIME_AURA_VERTEX = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewDir;

  uniform float uTime;
  uniform float uIntensity;

  void main() {
    vUv = uv;
    // Subtle upward flame-ripple vertex sway along the open aura cylinder/cone
    float ripple = sin(uv.y * 14.0 - uTime * 11.0 + position.x * 5.0) * 0.045 * uIntensity;
    float sway = cos(uv.y * 9.0 - uTime * 8.5 + position.z * 5.0) * 0.045 * uIntensity;
    vec3 displaced = position + normal * (ripple + sway) * smoothstep(0.0, 0.35, uv.y);

    vec4 mvPos = modelViewMatrix * vec4(displaced, 1.0);
    vNormalView = normalize(normalMatrix * normal);
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const ANIME_AURA_FRAGMENT = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewDir;

  uniform float uTime;
  uniform float uIntensity;
  uniform vec3 uColorCore;
  uniform vec3 uColorEdge;

  void main() {
    // Rising anime flame bands (zero texture fetches — fast on all GPUs & software WebGL)
    float angle = vUv.x * 6.2831853;
    float flame1 = sin(angle * 7.0 + sin(vUv.y * 8.0 - uTime * 7.5) * 1.4) * 0.5 + 0.5;
    float flame2 = sin(angle * 13.0 - uTime * 4.5 + vUv.y * 12.0) * 0.5 + 0.5;
    float tongues = mix(flame1, flame2, 0.45);

    // Taper smoothly at bottom and top into licking flame tips (zero hard bottom rim)
    float bottomFade = smoothstep(0.02, 0.30, vUv.y);
    float topCutoff = 0.54 + tongues * 0.44;
    float topFade = 1.0 - smoothstep(topCutoff - 0.30, topCutoff, vUv.y);

    // Sharp Fresnel silhouette pop so the hero inside stays 100% vivid and un-washed
    float ndv = abs(dot(normalize(vNormalView), normalize(vViewDir)));
    float fresnel = pow(1.0 - clamp(ndv, 0.0, 1.0), 2.25);

    float energy = (0.05 + 0.95 * fresnel) * (0.42 + 0.72 * tongues) * bottomFade * topFade;
    vec3 col = mix(uColorEdge, uColorCore, clamp(fresnel * 0.55, 0.0, 0.65));
    float alpha = clamp(energy * uIntensity, 0.0, 0.58);
    if (alpha < 0.015) discard;

    gl_FragColor = vec4(col * 0.95, alpha);
  }
`;

/**
 * Lightweight, zero-texture GLSL animated rising-flame Fresnel aura material.
 * Designed for 1 draw call per hero with additive blending and zero GPU stalls.
 */
export function createAnimeAuraShaderMaterial(
  coreColor: string,
  edgeColor: string,
  initialIntensity = 0.55,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: {value: 0},
      uIntensity: {value: initialIntensity},
      uColorCore: {value: new THREE.Color(coreColor)},
      uColorEdge: {value: new THREE.Color(edgeColor)},
    },
    vertexShader: ANIME_AURA_VERTEX,
    fragmentShader: ANIME_AURA_FRAGMENT,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
}

/**
 * Procedural woven straw-hat CanvasTexture for Luffy's signature Straw Hat.
 */
export function createStrawWeaveTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#eab308';
  ctx.fillRect(0, 0, 256, 256);

  // Horizontal woven straw bands with subtle golden-ochre highlight & shadow grooves
  for (let y = 0; y < 256; y += 8) {
    ctx.fillStyle = y % 16 === 0 ? '#facc15' : '#ca8a04';
    ctx.fillRect(0, y, 256, 4);
    ctx.fillStyle = 'rgba(120, 53, 15, 0.28)';
    ctx.fillRect(0, y + 6, 256, 2);
  }
  // Cross-stitch weave notches
  ctx.fillStyle = 'rgba(161, 98, 7, 0.34)';
  for (let y = 0; y < 256; y += 8) {
    const offset = (y / 8) % 2 === 0 ? 0 : 8;
    for (let x = offset; x < 256; x += 16) {
      ctx.fillRect(x, y, 3, 6);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Builds a razor-tapered crescent blade-wave ribbon in the XY plane.
 * Width swells smoothly across the arc center and narrows to needle-sharp tips at both ends.
 * U runs 0..1 along the blade arc; V runs 0 (trailing tail) -> 1 (white-hot cutting edge).
 */
export function createTaperedCrescentGeometry(
  radius = 1.06,
  maxWidth = 0.46,
  arcRad = Math.PI * 0.96,
  segments = 28,
): THREE.BufferGeometry {
  const segs = Math.max(8, Math.floor(segments));
  const vertCount = (segs + 1) * 2;
  const positions = new Float32Array(vertCount * 3);
  const normals = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const indices: number[] = [];

  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const ang = t * arcRad;
    const ca = Math.cos(ang);
    const sa = Math.sin(ang);

    // Smooth needle-sharp taper at both arc tips, full crescent belly in center
    const taper = Math.pow(Math.sin(t * Math.PI), 0.72);
    const width = maxWidth * taper;
    const rOuter = radius + width * 0.32;
    const rInner = Math.max(0.08, radius - width * 0.68);
    // Subtle 3D blade camber so the crescent catches dynamic camera angles cleanly
    const camberZ = Math.sin(t * Math.PI) * 0.08;

    const innerIdx = i * 2;
    const outerIdx = innerIdx + 1;

    positions[innerIdx * 3] = ca * rInner;
    positions[innerIdx * 3 + 1] = sa * rInner;
    positions[innerIdx * 3 + 2] = -camberZ * 0.45;
    normals[innerIdx * 3] = 0;
    normals[innerIdx * 3 + 1] = 0;
    normals[innerIdx * 3 + 2] = 1;
    uvs[innerIdx * 2] = t;
    uvs[innerIdx * 2 + 1] = 0;

    positions[outerIdx * 3] = ca * rOuter;
    positions[outerIdx * 3 + 1] = sa * rOuter;
    positions[outerIdx * 3 + 2] = camberZ;
    normals[outerIdx * 3] = 0;
    normals[outerIdx * 3 + 1] = 0;
    normals[outerIdx * 3 + 2] = 1;
    uvs[outerIdx * 2] = t;
    uvs[outerIdx * 2 + 1] = 1;

    if (i < segs) {
      const a = innerIdx;
      const b = outerIdx;
      const c = innerIdx + 2;
      const d = outerIdx + 2;
      indices.push(a, b, d, a, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeBoundingSphere();
  return geo;
}

const ANIME_SLASH_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const ANIME_SLASH_FRAGMENT = /* glsl */ `
  varying vec2 vUv;

  uniform vec3 uColor;
  uniform float uProgress;
  uniform float uOpacity;

  void main() {
    // Tip-to-tail arc envelope (razor tips at u=0 and u=1)
    float arcEnv = sin(clamp(vUv.x, 0.0, 1.0) * 3.14159265);
    float tipFade = smoothstep(0.0, 0.14, arcEnv);

    // Dynamic anime sweep wipe: leading head shoots across rapidly, trailing tail dissipates smoothly
    float headReveal = 1.0 - smoothstep(min(1.05, uProgress * 4.2 + 0.18), min(1.22, uProgress * 4.2 + 0.36), vUv.x);
    float tailWipe = smoothstep(max(-0.18, uProgress * 1.15 - 0.32), max(0.02, uProgress * 1.15 + 0.06), vUv.x);
    float sweepMask = headReveal * tailWipe;

    // Cross-blade profile: razor-sharp white-hot cutting edge (v -> 1), energetic speed-streaks across body, feathered tail (v -> 0)
    float streak1 = sin(vUv.x * 26.0 - uProgress * 16.0 + vUv.y * 5.0) * 0.5 + 0.5;
    float streak2 = sin(vUv.x * 48.0 - uProgress * 22.0 - vUv.y * 8.0) * 0.5 + 0.5;
    float energyStreaks = 0.62 + 0.38 * mix(streak1, streak2, 0.45);

    float cuttingEdge = smoothstep(0.68, 0.96, vUv.y);
    float bodyGrad = pow(clamp(vUv.y, 0.0, 1.0), 1.35) * energyStreaks;
    float edgeSoft = 1.0 - smoothstep(0.94, 1.0, vUv.y) * 0.35;

    vec3 hotCore = mix(uColor, vec3(1.0, 1.0, 1.0), clamp(cuttingEdge * 0.92 + bodyGrad * 0.22, 0.0, 1.0));
    float intensity = (bodyGrad * 0.9 + cuttingEdge * 1.15) * tipFade * sweepMask * edgeSoft;
    float alpha = clamp(intensity * uOpacity, 0.0, 0.98);
    if (alpha < 0.015) discard;

    gl_FragColor = vec4(hotCore * (1.05 + cuttingEdge * 0.45), alpha);
  }
`;

/**
 * Single-draw-call GLSL anime sword/shock crescent slash material.
 * Replaces double nested torus meshes with needle-tapered white-hot edges and animated sweep streaks.
 */
export function createAnimeSlashShaderMaterial(
  initialColor = '#00ff88',
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: {value: new THREE.Color(initialColor)},
      uProgress: {value: 0},
      uOpacity: {value: 0.96},
    },
    vertexShader: ANIME_SLASH_VERTEX,
    fragmentShader: ANIME_SLASH_FRAGMENT,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
}

const SHOCKWAVE_DOME_VERTEX = /* glsl */ `
  varying vec3 vNormalView;
  varying vec3 vViewDir;
  varying vec3 vLocalPos;

  void main() {
    vLocalPos = normalize(position);
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vNormalView = normalize(normalMatrix * normal);
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const SHOCKWAVE_DOME_FRAGMENT = /* glsl */ `
  varying vec3 vNormalView;
  varying vec3 vViewDir;
  varying vec3 vLocalPos;

  uniform vec3 uColor;
  uniform float uProgress;
  uniform float uOpacity;
  uniform float uTime;

  void main() {
    // Hollow crystal-clear center with blinding Fresnel plasma rim
    float ndv = abs(dot(normalize(vNormalView), normalize(vViewDir)));
    float fresnelRim = pow(1.0 - clamp(ndv, 0.0, 1.0), 2.35);
    float innerRim = pow(1.0 - clamp(ndv, 0.0, 1.0), 1.15);

    // Animated supersonic shock bands & plasma turbulence across the expanding shell
    float bandWave = sin(vLocalPos.y * 16.0 - uProgress * 14.0 + uTime * 8.0) * 0.5 + 0.5;
    float swirl = sin((vLocalPos.x * 11.0 + vLocalPos.z * 11.0) + uTime * 6.0) * 0.5 + 0.5;
    float plasma = 0.72 + 0.28 * mix(bandWave, swirl, 0.45);

    // Brief early-frame core ignition flash that quickly opens into a crisp hollow blast dome
    float ignitionCore = (1.0 - smoothstep(0.0, 0.24, uProgress)) * 0.24;

    float shell = (fresnelRim * 1.28 + innerRim * 0.16 * plasma + ignitionCore) * plasma;
    vec3 col = mix(uColor, vec3(1.0, 1.0, 1.0), clamp(fresnelRim * 0.68 + ignitionCore * 0.72, 0.0, 0.88));

    float alpha = clamp(shell * uOpacity, 0.0, 0.72);
    if (alpha < 0.015) discard;

    gl_FragColor = vec4(col * (0.95 + fresnelRim * 0.35), alpha);
  }
`;

/**
 * Single-draw-call GLSL hollow Fresnel energy shockwave dome material.
 * Cuts dome draw calls in half while replacing flat solid balls with crisp cinematic blast shells.
 */
export function createShockwaveDomeShaderMaterial(
  initialColor = '#fef08a',
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: {value: new THREE.Color(initialColor)},
      uProgress: {value: 0},
      uOpacity: {value: 0.78},
      uTime: {value: 0},
    },
    vertexShader: SHOCKWAVE_DOME_VERTEX,
    fragmentShader: SHOCKWAVE_DOME_FRAGMENT,
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
}
