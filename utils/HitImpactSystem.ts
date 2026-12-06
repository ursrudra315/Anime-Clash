import * as THREE from 'three';
import {
  createChiseledRockGeometry,
  createRealisticRockTexturePack,
  type RealisticRockTexturePack,
} from './realisticRocks';

export type HitImpactTier = 'light' | 'medium' | 'heavy';

export interface ContactPointResult {
  x: number;
  y: number;
  z: number;
  nx: number;
  ny: number;
  nz: number;
}

export interface HitImpactPalette {
  sparkPrimary: string;
  sparkSecondary: string;
  sparkHot: string;
  rippleTint: string;
  debrisTint: string;
}

const MAX_HIT_SPARKS = 140;
const MAX_HIT_DEBRIS = 96;
const MAX_AIR_RIPPLES = 16;

interface HitSparkSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  len: number;
  width: number;
  life: number;
  maxLife: number;
  color: THREE.Color;
}

interface HitDebrisSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  vrx: number;
  vry: number;
  vrz: number;
  scale: number;
  bounced: boolean;
  life: number;
  maxLife: number;
  color: THREE.Color;
}

interface AirRippleSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  nx: number;
  ny: number;
  nz: number;
  startRadius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  distortion: number;
  color: THREE.Color;
}

const _dummy = new THREE.Object3D();
const _velDir = new THREE.Vector3();
const _upVec = new THREE.Vector3(0, 1, 0);
const _quat = new THREE.Quaternion();
const _camQuat = new THREE.Quaternion();
const _tmpCol = new THREE.Color();

/**
 * Pure deterministic calculation of the 3D point of contact on a struck target's hitbox surface,
 * plus the outward contact normal pointing back toward the attacker so sparks & debris spray naturally.
 */
export function computeContactPoint(
  originX: number,
  originY: number,
  originZ: number,
  targetX: number,
  targetY: number,
  targetZ: number,
  targetRadius: number,
): ContactPointResult {
  const dx = originX - targetX;
  const dy = originY - targetY;
  const dz = originZ - targetZ;
  const len = Math.hypot(dx, dy, dz);
  if (len < 0.001) {
    return {
      x: targetX,
      y: targetY,
      z: targetZ + targetRadius * 0.65,
      nx: 0,
      ny: 0.25,
      nz: 1,
    };
  }
  const nx = dx / len;
  const ny = dy / len;
  const nz = dz / len;
  const offset = Math.min(len * 0.5, Math.max(0.25, targetRadius * 0.72));
  return {
    x: targetX + nx * offset,
    y: targetY + ny * offset,
    z: targetZ + nz * offset,
    nx,
    ny,
    nz,
  };
}

/**
 * Resolves a vivid multi-tone impact palette from the strike accent color
 * so every melee contact produces colorful sparks, hot core glints, tinted debris, and refracted air ripples.
 */
export function resolveHitImpactPalette(accentHex: string): HitImpactPalette {
  const key = accentHex.toLowerCase();
  if (key.includes('00ff88') || key.includes('10b981') || key.includes('16a34a') || key.includes('34d399')) {
    return {
      sparkPrimary: '#00ff88',
      sparkSecondary: '#a855f7',
      sparkHot: '#ecfdf5',
      rippleTint: '#34d399',
      debrisTint: '#475569',
    };
  }
  if (key.includes('38f6ff') || key.includes('38bdf8') || key.includes('22d3ee') || key.includes('00bfff')) {
    return {
      sparkPrimary: '#38bdf8',
      sparkSecondary: '#fde047',
      sparkHot: '#f0f9ff',
      rippleTint: '#7dd3fc',
      debrisTint: '#64748b',
    };
  }
  if (key.includes('a855f7') || key.includes('c084fc') || key.includes('7c3aed')) {
    return {
      sparkPrimary: '#c084fc',
      sparkSecondary: '#38bdf8',
      sparkHot: '#faf5ff',
      rippleTint: '#d8b4fe',
      debrisTint: '#4c1d95',
    };
  }
  if (key.includes('ff2') || key.includes('ef4444') || key.includes('fb7185') || key.includes('f97316')) {
    return {
      sparkPrimary: '#ff3b5c',
      sparkSecondary: '#fbbf24',
      sparkHot: '#fff7ed',
      rippleTint: '#fb923c',
      debrisTint: '#57534e',
    };
  }
  return {
    sparkPrimary: '#fef08a',
    sparkSecondary: '#f97316',
    sparkHot: '#ffffff',
    rippleTint: '#fde047',
    debrisTint: '#52525b',
  };
}

/**
 * Classifies hit weight from damage & knockback for reactive particle counts and air-ripple scale.
 */
export function classifyHitImpactTier(
  damage: number,
  knockback: number,
  heavyKineticSkid: boolean,
): HitImpactTier {
  if (heavyKineticSkid || damage >= 85 || knockback >= 55) return 'heavy';
  if (damage >= 48 || knockback >= 28) return 'medium';
  return 'light';
}

const AIR_RIPPLE_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const AIR_RIPPLE_FRAGMENT = /* glsl */ `
  varying vec2 vUv;

  uniform vec3 uColor;
  uniform float uProgress;
  uniform float uOpacity;
  uniform float uDistortion;

  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    if (r > 1.0) discard;

    float ang = atan(p.y, p.x);

    // Organic supersonic air-warp wobble distorting the circular pressure ring
    float warp =
      sin(ang * 7.0 + uProgress * 12.0) * 0.042 +
      cos(ang * 13.0 - uProgress * 16.0) * 0.024;
    float rd = r + warp * uDistortion;

    // Leading refracted compression ring + trailing secondary shock ripple
    float ringPos1 = mix(0.24, 0.88, uProgress);
    float ringPos2 = mix(0.10, 0.62, uProgress);
    float width1 = mix(0.14, 0.055, uProgress);
    float width2 = mix(0.12, 0.05, uProgress);

    float wave1 = exp(-pow((rd - ringPos1) / max(0.02, width1), 2.0));
    float wave2 = exp(-pow((rd - ringPos2) / max(0.02, width2), 2.0)) * 0.68;

    // Chromatic refractive fringe split (cyan outer edge, warm/accent inner edge)
    float chromaOuter = exp(-pow((rd - (ringPos1 + 0.035)) / max(0.02, width1 * 0.85), 2.0));
    float chromaInner = exp(-pow((rd - (ringPos1 - 0.035)) / max(0.02, width1 * 0.85), 2.0));

    // Crisp radial Mach pressure spikes radiating from impact center
    float rays = pow(abs(sin(ang * 14.0 + uProgress * 5.0)), 6.0) * smoothstep(0.15, 0.85, r) * (1.0 - smoothstep(0.75, 1.0, r));
    float centerPop = (1.0 - smoothstep(0.0, 0.28, uProgress)) * exp(-r * r * 14.0) * 0.72;

    vec3 fringeCol =
      vec3(0.45, 0.92, 1.0) * chromaOuter * 0.55 +
      uColor * chromaInner * 0.72 +
      vec3(1.0, 1.0, 1.0) * (wave1 * 0.88 + centerPop);

    vec3 col = mix(uColor, fringeCol, 0.76) + uColor * (wave2 * 0.65 + rays * 0.42);
    float energy = (wave1 * 1.15 + wave2 * 0.62 + rays * 0.34 + centerPop) * (1.0 - smoothstep(0.86, 1.0, r));
    float alpha = clamp(energy * uOpacity, 0.0, 0.92);
    if (alpha < 0.015) discard;

    gl_FragColor = vec4(col * 1.12, alpha);
  }
`;

/**
 * Single-draw-call GLSL distorted air-ripple shock lens shader.
 * Produces refractive chromatic shockwave rings & air-warp shimmer at every melee contact point.
 */
export function createAirRippleShaderMaterial(
  initialColor = '#7dd3fc',
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: {value: new THREE.Color(initialColor)},
      uProgress: {value: 0},
      uOpacity: {value: 0.9},
      uDistortion: {value: 1.0},
    },
    vertexShader: AIR_RIPPLE_VERTEX,
    fragmentShader: AIR_RIPPLE_FRAGMENT,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
}

/**
 * Pooled GPU-Instanced Melee Hit Impact Particle System:
 * - Colorful directional high-velocity sparks (InstancedMesh)
 * - Ballistic chiseled debris shards with ground bounce (InstancedMesh)
 * - Camera-facing distorted air-ripple shock lenses (GLSL ShaderMaterial pool)
 * Zero per-frame heap allocations; safe disposal on unmount.
 */
function createHitSparkTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  const g = ctx.createRadialGradient(32, 64, 2, 32, 64, 30);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.92)');
  g.addColorStop(0.75, 'rgba(255,220,160,0.38)');
  g.addColorStop(1, 'rgba(255,200,120,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class HitImpactSystem {
  public readonly group = new THREE.Group();
  public readonly rootGroup: THREE.Group;

  private readonly unitPlaneGeo: THREE.PlaneGeometry;
  private readonly debrisGeo: THREE.BufferGeometry;
  private readonly sparkTex: THREE.CanvasTexture | null;
  private readonly rockPack: RealisticRockTexturePack | null;

  private readonly sparkMesh: THREE.InstancedMesh;
  private readonly sparkMat: THREE.MeshBasicMaterial;
  private readonly sparks: HitSparkSlot[] = [];
  private sparkCursor = 0;

  private readonly debrisMesh: THREE.InstancedMesh;
  private readonly debrisMat: THREE.MeshStandardMaterial;
  private readonly debris: HitDebrisSlot[] = [];
  private debrisCursor = 0;

  private readonly rippleMeshes: THREE.Mesh[] = [];
  private readonly rippleMats: THREE.ShaderMaterial[] = [];
  private readonly ripples: AirRippleSlot[] = [];
  private rippleCursor = 0;

  private activeSparksCount = 0;
  private activeDebrisCount = 0;

  constructor() {
    this.rootGroup = this.group;
    this.group.name = 'HitImpactSystem';

    this.unitPlaneGeo = new THREE.PlaneGeometry(1, 1);
    this.debrisGeo = createChiseledRockGeometry(0.55, 707);
    this.sparkTex = createHitSparkTexture();
    this.rockPack =
      typeof document !== 'undefined' ? createRealisticRockTexturePack() : null;

    // 1. Colorful Directional Sparks Pool (1 draw call)
    this.sparkMat = new THREE.MeshBasicMaterial({
      map: this.sparkTex ?? undefined,
      color: '#ffffff',
      transparent: true,
      opacity: 0.98,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    this.sparkMesh = new THREE.InstancedMesh(
      this.unitPlaneGeo,
      this.sparkMat,
      MAX_HIT_SPARKS,
    );
    this.sparkMesh.frustumCulled = false;
    this.sparkMesh.castShadow = false;
    this.sparkMesh.receiveShadow = false;
    this.group.add(this.sparkMesh);

    // 2. Chiseled Contact Debris Pool (1 draw call, faceted rock geometry + PBR rock maps)
    this.debrisMat = new THREE.MeshStandardMaterial({
      color: '#d4d4d8',
      map: this.rockPack?.albedo ?? undefined,
      bumpMap: this.rockPack?.bump ?? undefined,
      bumpScale: 0.22,
      roughnessMap: this.rockPack?.roughness ?? undefined,
      roughness: 0.86,
      metalness: 0.14,
    });
    this.debrisMesh = new THREE.InstancedMesh(
      this.debrisGeo,
      this.debrisMat,
      MAX_HIT_DEBRIS,
    );
    this.debrisMesh.frustumCulled = false;
    this.debrisMesh.castShadow = false;
    this.debrisMesh.receiveShadow = false;
    this.group.add(this.debrisMesh);

    _dummy.position.set(0, -999, 0);
    _dummy.scale.set(0.001, 0.001, 0.001);
    _dummy.updateMatrix();
    _tmpCol.set('#ffffff');

    for (let i = 0; i < MAX_HIT_SPARKS; i++) {
      this.sparks.push({
        active: false,
        x: 0,
        y: -999,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        len: 1,
        width: 0.2,
        life: 0,
        maxLife: 0.25,
        color: new THREE.Color('#ffffff'),
      });
      this.sparkMesh.setMatrixAt(i, _dummy.matrix);
      this.sparkMesh.setColorAt(i, _tmpCol);
    }
    this.sparkMesh.instanceMatrix.needsUpdate = true;
    if (this.sparkMesh.instanceColor) this.sparkMesh.instanceColor.needsUpdate = true;

    for (let i = 0; i < MAX_HIT_DEBRIS; i++) {
      this.debris.push({
        active: false,
        x: 0,
        y: -999,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        rx: 0,
        ry: 0,
        rz: 0,
        vrx: 0,
        vry: 0,
        vrz: 0,
        scale: 0.16,
        bounced: false,
        life: 0,
        maxLife: 0.55,
        color: new THREE.Color('#94a3b8'),
      });
      this.debrisMesh.setMatrixAt(i, _dummy.matrix);
      this.debrisMesh.setColorAt(i, _tmpCol);
    }
    this.debrisMesh.instanceMatrix.needsUpdate = true;
    if (this.debrisMesh.instanceColor) this.debrisMesh.instanceColor.needsUpdate = true;

    // 3. Distorted Air-Ripple Shock Lenses Pool
    for (let i = 0; i < MAX_AIR_RIPPLES; i++) {
      const mat = createAirRippleShaderMaterial('#7dd3fc');
      const mesh = new THREE.Mesh(this.unitPlaneGeo, mat);
      mesh.visible = false;
      mesh.frustumCulled = false;
      mesh.renderOrder = 14;
      this.group.add(mesh);
      this.rippleMeshes.push(mesh);
      this.rippleMats.push(mat);
      this.ripples.push({
        active: false,
        x: 0,
        y: -999,
        z: 0,
        nx: 0,
        ny: 0,
        nz: 1,
        startRadius: 0.6,
        maxRadius: 3.8,
        life: 0,
        maxLife: 0.24,
        distortion: 1.0,
        color: new THREE.Color('#7dd3fc'),
      });
    }
  }

  /**
   * Emits a synchronized reactive melee hit impact burst at the exact contact point:
   * - Colorful directional sparks (primary, secondary & white-hot core streaks)
   * - Tumbling chiseled rock/armor debris shards
   * - Distorted optical air-ripple shock lens (double concentric ripple on heavy hits!)
   */
  public spawnHitImpact(
    x: number,
    y: number,
    z: number,
    nx: number,
    ny: number,
    nz: number,
    accentHex: string,
    tier: HitImpactTier = 'medium',
  ): void {
    const palette = resolveHitImpactPalette(accentHex);

    const sparkCount = tier === 'heavy' ? 22 : tier === 'medium' ? 14 : 9;
    const debrisCount = tier === 'heavy' ? 12 : tier === 'medium' ? 7 : 4;
    const speedBase = tier === 'heavy' ? 26 : tier === 'medium' ? 19 : 14;

    // A. Directional Colorful Sparks
    for (let i = 0; i < sparkCount; i++) {
      const slot = this.sparks[this.sparkCursor];
      this.sparkCursor = (this.sparkCursor + 1) % MAX_HIT_SPARKS;
      if (!slot.active) this.activeSparksCount++;
      slot.active = true;

      // Cone spray biased along outward contact normal + radial burst perpendicular to contact
      const spreadX = (Math.random() - 0.5) * 1.9;
      const spreadY = (Math.random() - 0.35) * 1.7;
      const spreadZ = (Math.random() - 0.5) * 1.9;
      let vx = nx * 1.15 + spreadX;
      let vy = ny * 0.85 + spreadY + 0.32;
      let vz = nz * 1.15 + spreadZ;
      const vLen = Math.hypot(vx, vy, vz) || 1;
      const spd = speedBase * (0.55 + Math.random() * 0.95);
      vx = (vx / vLen) * spd;
      vy = (vy / vLen) * spd;
      vz = (vz / vLen) * spd;

      slot.x = x + (Math.random() - 0.5) * 0.28;
      slot.y = y + (Math.random() - 0.5) * 0.28;
      slot.z = z + (Math.random() - 0.5) * 0.28;
      slot.vx = vx;
      slot.vy = vy;
      slot.vz = vz;
      slot.len = (tier === 'heavy' ? 2.4 : tier === 'medium' ? 1.85 : 1.35) * (0.7 + Math.random() * 0.65);
      slot.width = tier === 'heavy' ? 0.34 : 0.24;
      slot.maxLife = (tier === 'heavy' ? 0.34 : 0.25) * (0.75 + Math.random() * 0.45);
      slot.life = slot.maxLife;

      const pick = i % 5;
      if (pick === 0) slot.color.set(palette.sparkHot);
      else if (pick === 1 || pick === 2) slot.color.set(palette.sparkPrimary);
      else slot.color.set(palette.sparkSecondary);
    }

    // B. Chiseled Contact Debris Shards
    for (let i = 0; i < debrisCount; i++) {
      const slot = this.debris[this.debrisCursor];
      this.debrisCursor = (this.debrisCursor + 1) % MAX_HIT_DEBRIS;
      if (!slot.active) this.activeDebrisCount++;
      slot.active = true;

      const spreadX = (Math.random() - 0.5) * 2.1;
      const spreadZ = (Math.random() - 0.5) * 2.1;
      const spd = (tier === 'heavy' ? 16 : tier === 'medium' ? 11.5 : 8.5) * (0.55 + Math.random() * 0.85);
      slot.x = x + (Math.random() - 0.5) * 0.42;
      slot.y = Math.max(0.25, y + (Math.random() - 0.4) * 0.4);
      slot.z = z + (Math.random() - 0.5) * 0.42;
      slot.vx = (nx * 0.75 + spreadX) * spd * 0.55;
      slot.vy = (0.45 + Math.random() * 0.95) * spd * 0.72;
      slot.vz = (nz * 0.75 + spreadZ) * spd * 0.55;
      slot.rx = Math.random() * Math.PI * 2;
      slot.ry = Math.random() * Math.PI * 2;
      slot.rz = Math.random() * Math.PI * 2;
      slot.vrx = (Math.random() - 0.5) * 16;
      slot.vry = (Math.random() - 0.5) * 16;
      slot.vrz = (Math.random() - 0.5) * 16;
      slot.scale = (tier === 'heavy' ? 0.28 : tier === 'medium' ? 0.21 : 0.16) * (0.7 + Math.random() * 0.7);
      slot.bounced = false;
      slot.maxLife = (tier === 'heavy' ? 0.78 : 0.58) * (0.8 + Math.random() * 0.4);
      slot.life = slot.maxLife;
      // Blend natural stone/armor debris with occasional hot glowing chipped fragment
      if (i % 4 === 0) slot.color.set(palette.sparkSecondary);
      else if (i % 2 === 0) slot.color.set(palette.debrisTint);
      else slot.color.set('#94a3b8');
    }

    // C. Distorted Air-Ripple Shock Lenses
    const rippleCount = tier === 'heavy' ? 2 : 1;
    for (let r = 0; r < rippleCount; r++) {
      const slot = this.ripples[this.rippleCursor];
      this.rippleCursor = (this.rippleCursor + 1) % MAX_AIR_RIPPLES;
      slot.active = true;
      slot.x = x + nx * (0.18 + r * 0.25);
      slot.y = y + ny * 0.12;
      slot.z = z + nz * (0.18 + r * 0.25);
      slot.nx = nx;
      slot.ny = ny;
      slot.nz = nz;
      slot.startRadius = tier === 'heavy' ? 1.15 : tier === 'medium' ? 0.85 : 0.65;
      slot.maxRadius =
        (tier === 'heavy' ? 7.2 : tier === 'medium' ? 4.8 : 3.4) * (r === 1 ? 1.32 : 1.0);
      slot.maxLife = (tier === 'heavy' ? 0.34 : tier === 'medium' ? 0.26 : 0.21) * (r === 1 ? 1.18 : 1.0);
      slot.life = slot.maxLife;
      slot.distortion = tier === 'heavy' ? 1.45 : tier === 'medium' ? 1.1 : 0.85;
      slot.color.set(r === 1 ? palette.sparkSecondary : palette.rippleTint);
    }
  }

  public update(dt: number, camera: THREE.Camera): void {
    const safeDt = Math.min(0.05, Math.max(0, dt));

    // 1. Update Sparks (only touch GPU buffer if any active or just expired)
    if (this.activeSparksCount > 0) {
      let remaining = 0;
      for (let i = 0; i < MAX_HIT_SPARKS; i++) {
        const sp = this.sparks[i];
        if (!sp.active) continue;
        sp.life -= safeDt;
        if (sp.life <= 0) {
          sp.active = false;
          _dummy.position.set(0, -999, 0);
          _dummy.scale.set(0.001, 0.001, 0.001);
          _dummy.updateMatrix();
          this.sparkMesh.setMatrixAt(i, _dummy.matrix);
          continue;
        }
        remaining++;
        // Crisp ballistic drag + slight gravity arc + micro asphalt bounce
        const drag = Math.max(0.75, 1 - safeDt * 3.8);
        sp.vx *= drag;
        sp.vy = sp.vy * drag - 18 * safeDt;
        sp.vz *= drag;
        sp.x += sp.vx * safeDt;
        sp.y += sp.vy * safeDt;
        sp.z += sp.vz * safeDt;
        if (sp.y < 0.08) {
          sp.y = 0.08;
          sp.vy = Math.abs(sp.vy) * 0.42;
        }

        const ratio = sp.life / sp.maxLife;
        _dummy.position.set(sp.x, sp.y, sp.z);
        _velDir.set(sp.vx, sp.vy, sp.vz);
        if (_velDir.lengthSq() > 0.001) {
          _velDir.normalize();
          _quat.setFromUnitVectors(_upVec, _velDir);
          _dummy.quaternion.copy(_quat);
        }
        _dummy.scale.set(sp.width * (0.45 + ratio * 0.75), sp.len * Math.pow(ratio, 0.65), 1);
        _dummy.updateMatrix();
        this.sparkMesh.setMatrixAt(i, _dummy.matrix);
        this.sparkMesh.setColorAt(i, sp.color);
      }
      this.activeSparksCount = remaining;
      this.sparkMesh.instanceMatrix.needsUpdate = true;
      if (this.sparkMesh.instanceColor) this.sparkMesh.instanceColor.needsUpdate = true;
    }

    // 2. Update Chiseled Debris Shards
    if (this.activeDebrisCount > 0) {
      let remaining = 0;
      for (let i = 0; i < MAX_HIT_DEBRIS; i++) {
        const db = this.debris[i];
        if (!db.active) continue;
        db.life -= safeDt;
        if (db.life <= 0) {
          db.active = false;
          _dummy.position.set(0, -999, 0);
          _dummy.scale.set(0.001, 0.001, 0.001);
          _dummy.updateMatrix();
          this.debrisMesh.setMatrixAt(i, _dummy.matrix);
          continue;
        }
        remaining++;
        db.vy -= 30 * safeDt;
        db.x += db.vx * safeDt;
        db.y += db.vy * safeDt;
        db.z += db.vz * safeDt;
        if (db.y < 0.1) {
          db.y = 0.1;
          if (!db.bounced) {
            db.bounced = true;
            db.vy = Math.abs(db.vy) * 0.34;
            db.vx *= 0.62;
            db.vz *= 0.62;
          } else {
            db.vy = 0;
            db.vx *= 0.82;
            db.vz *= 0.82;
          }
        }
        db.rx += db.vrx * safeDt;
        db.ry += db.vry * safeDt;
        db.rz += db.vrz * safeDt;
        const fade = Math.min(1, (db.life / db.maxLife) * 2.4);
        const sc = db.scale * fade;
        _dummy.position.set(db.x, db.y, db.z);
        _dummy.rotation.set(db.rx, db.ry, db.rz);
        _dummy.scale.set(sc * 1.15, sc * 0.85, sc);
        _dummy.updateMatrix();
        this.debrisMesh.setMatrixAt(i, _dummy.matrix);
        this.debrisMesh.setColorAt(i, db.color);
      }
      this.activeDebrisCount = remaining;
      this.debrisMesh.instanceMatrix.needsUpdate = true;
      if (this.debrisMesh.instanceColor) this.debrisMesh.instanceColor.needsUpdate = true;
    }

    // 3. Update Camera-Facing Distorted Air-Ripple Lenses
    _camQuat.copy(camera.quaternion);
    for (let i = 0; i < MAX_AIR_RIPPLES; i++) {
      const rp = this.ripples[i];
      const mesh = this.rippleMeshes[i];
      if (!rp.active) {
        mesh.visible = false;
        continue;
      }
      rp.life -= safeDt;
      if (rp.life <= 0) {
        rp.active = false;
        mesh.visible = false;
        continue;
      }
      const prog = 1 - rp.life / rp.maxLife;
      const eased = 1 - Math.pow(1 - prog, 2.6);
      const diam = THREE.MathUtils.lerp(rp.startRadius, rp.maxRadius, eased);
      mesh.visible = true;
      mesh.position.set(rp.x, rp.y, rp.z);
      mesh.quaternion.copy(_camQuat);
      mesh.scale.set(diam, diam, 1);

      const mat = this.rippleMats[i];
      mat.uniforms.uColor.value.copy(rp.color);
      mat.uniforms.uProgress.value = prog;
      mat.uniforms.uOpacity.value = Math.pow(1 - prog, 0.85) * 0.94;
      mat.uniforms.uDistortion.value = rp.distortion;
    }
  }

  public getActiveCounts(): {sparks: number; debris: number; ripples: number} {
    let ripples = 0;
    for (let i = 0; i < MAX_AIR_RIPPLES; i++) {
      if (this.ripples[i].active) ripples++;
    }
    return {
      sparks: this.activeSparksCount,
      debris: this.activeDebrisCount,
      ripples,
    };
  }

  public clear(): void {
    _dummy.position.set(0, -999, 0);
    _dummy.scale.set(0.001, 0.001, 0.001);
    _dummy.updateMatrix();
    for (let i = 0; i < MAX_HIT_SPARKS; i++) {
      this.sparks[i].active = false;
      this.sparkMesh.setMatrixAt(i, _dummy.matrix);
    }
    for (let i = 0; i < MAX_HIT_DEBRIS; i++) {
      this.debris[i].active = false;
      this.debrisMesh.setMatrixAt(i, _dummy.matrix);
    }
    for (let i = 0; i < MAX_AIR_RIPPLES; i++) {
      this.ripples[i].active = false;
      this.rippleMeshes[i].visible = false;
    }
    this.activeSparksCount = 0;
    this.activeDebrisCount = 0;
    this.sparkMesh.instanceMatrix.needsUpdate = true;
    this.debrisMesh.instanceMatrix.needsUpdate = true;
  }

  public dispose(): void {
    this.unitPlaneGeo.dispose();
    this.debrisGeo.dispose();
    this.sparkTex?.dispose();
    this.rockPack?.albedo.dispose();
    this.rockPack?.bump.dispose();
    this.rockPack?.roughness.dispose();
    this.sparkMat.dispose();
    this.debrisMat.dispose();
    for (let i = 0; i < this.rippleMats.length; i++) {
      this.rippleMats[i].dispose();
    }
  }
}
