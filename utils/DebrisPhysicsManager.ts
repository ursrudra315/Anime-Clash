import * as THREE from 'three';
import {getGroundHeight} from '../cityBuilder';
import {AssetCache} from './AssetCache';
import type {DestructionManager} from './DestructionManager';
import {gameAudio} from './helper';
import {REALISTIC_ROCK_PALETTE} from './realisticRocks';

const MAX_LARGE_SLABS = 30; // Strict 30-slab cap: 31st demotes oldest distant slab to lightweight static visual rubble!
const MAX_SMALL_FRAGMENTS = 220;

export interface SolidDebrisSlab {
  id: number;
  active: boolean;
  settled: boolean;
  isSleeping: boolean;
  spawnOrder: number;
  kind: 'wall' | 'floor' | 'girder';
  hp: number;
  maxHp: number;
  flashTimer: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  avx: number;
  avy: number;
  avz: number;
  sx: number;
  sy: number;
  sz: number;
  halfX: number;
  halfZ: number;
  topY: number;
  baseColor: string;
  matrixDirty: boolean;
}

interface SmallFragmentSlot {
  active: boolean;
  isSleeping: boolean;
  matrixSynced: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  avx: number;
  avy: number;
  avz: number;
  sx: number;
  sy: number;
  sz: number;
  color: string;
}

function createConcreteSlabTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#5c6675';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 1400; i++) {
    const x = (i * 73) % 256;
    const y = (i * 137) % 256;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(20,24,32,0.38)' : 'rgba(220,228,238,0.22)';
    ctx.fillRect(x, y, 2, 2);
  }
  ctx.strokeStyle = 'rgba(12, 16, 24, 0.72)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(18, 22);
  ctx.lineTo(96, 84);
  ctx.lineTo(148, 122);
  ctx.lineTo(234, 212);
  ctx.moveTo(96, 84);
  ctx.lineTo(64, 178);
  ctx.moveTo(148, 122);
  ctx.lineTo(214, 74);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Optimized Physical Debris Manager (Locked 60 FPS):
 * - Caps active walkable/re-breakable large building slabs at 30 simultaneous slabs
 *   (when a 31st spawns, demotes the oldest distant slab into lightweight static visual rubble
 *   in DestructionManager and removes its collision box!)
 * - Sleeping Physics: once velocitySq < 0.01 on ground, sets isSleeping = true and skips gravity/collision math
 * - Squared-distance pre-checks before detailed AABB platform or radial shatter math
 * - Shared AssetCache geometries & zero shadow casting on small fragments
 */
export class DebrisPhysicsManager {
  public readonly rootGroup: THREE.Group;

  private readonly slabTex: THREE.CanvasTexture;
  private readonly slabs: SolidDebrisSlab[] = [];
  private spawnCounter = 1;
  private readonly slabMesh: THREE.InstancedMesh;

  private readonly fragments: SmallFragmentSlot[] = [];
  private fragCursor = 0;
  private readonly fragMesh: THREE.InstancedMesh;

  constructor() {
    this.rootGroup = new THREE.Group();
    this.slabTex = createConcreteSlabTexture();

    const dummy = AssetCache.dummy;
    const color = AssetCache.color;
    dummy.position.set(0, -999, 0);
    dummy.scale.set(0, 0, 0);
    dummy.updateMatrix();

    // 30 Large Walkable & Re-Breakable Chipped Fractured Concrete Slabs (shared fracturedSlabGeo + PBR rock maps!)
    const slabMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: this.slabTex,
      bumpMap: AssetCache.rockTextures.bump,
      bumpScale: 0.22,
      roughnessMap: AssetCache.rockTextures.roughness,
      roughness: 0.88,
      metalness: 0.14,
      flatShading: true,
    });
    this.slabMesh = new THREE.InstancedMesh(AssetCache.fracturedSlabGeo, slabMat, MAX_LARGE_SLABS);
    this.slabMesh.castShadow = false;
    this.slabMesh.receiveShadow = true;
    this.slabMesh.frustumCulled = false;
    this.rootGroup.add(this.slabMesh);

    for (let i = 0; i < MAX_LARGE_SLABS; i++) {
      this.slabs.push({
        id: i,
        active: false,
        settled: false,
        isSleeping: true,
        spawnOrder: 0,
        kind: 'wall',
        hp: 45,
        maxHp: 45,
        flashTimer: 0,
        x: 0,
        y: -999,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        rx: 0,
        ry: 0,
        rz: 0,
        avx: 0,
        avy: 0,
        avz: 0,
        sx: 3,
        sy: 1,
        sz: 3,
        halfX: 1.5,
        halfZ: 1.5,
        topY: 1,
        baseColor: '#6c727c',
        matrixDirty: false,
      });
      this.slabMesh.setMatrixAt(i, dummy.matrix);
      this.slabMesh.setColorAt(i, color.set('#6c727c'));
    }
    this.slabMesh.instanceMatrix.needsUpdate = true;

    // 220 GPU-Instanced Secondary Shatter Chiseled Concrete Boulders (no shadows!)
    const fragMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: AssetCache.rockTextures.albedo,
      bumpMap: AssetCache.rockTextures.bump,
      bumpScale: 0.24,
      roughnessMap: AssetCache.rockTextures.roughness,
      roughness: 0.94,
      metalness: 0.08,
      flatShading: true,
    });
    this.fragMesh = new THREE.InstancedMesh(AssetCache.chiseledRockGeo, fragMat, MAX_SMALL_FRAGMENTS);
    this.fragMesh.castShadow = false;
    this.fragMesh.receiveShadow = false;
    this.fragMesh.frustumCulled = false;
    this.rootGroup.add(this.fragMesh);

    for (let i = 0; i < MAX_SMALL_FRAGMENTS; i++) {
      this.fragments.push({
        active: false,
        isSleeping: true,
        matrixSynced: true,
        x: 0,
        y: -999,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        rx: 0,
        ry: 0,
        rz: 0,
        avx: 0,
        avy: 0,
        avz: 0,
        sx: 1,
        sy: 1,
        sz: 1,
        color: '#475569',
      });
      this.fragMesh.setMatrixAt(i, dummy.matrix);
      this.fragMesh.setColorAt(i, color.set('#475569'));
    }
    this.fragMesh.instanceMatrix.needsUpdate = true;
  }

  private allocSlab(
    destruction?: DestructionManager,
    refX = 0,
    refZ = 0,
  ): SolidDebrisSlab {
    // 1. Prefer an inactive slot first
    for (let i = 0; i < MAX_LARGE_SLABS; i++) {
      if (!this.slabs[i].active) {
        return this.slabs[i];
      }
    }
    // 2. Cap reached (30 active slabs): pick the oldest distant slab and demote it to lightweight static visual rubble!
    let evictIdx = 0;
    let bestScore = -1e9;
    for (let i = 0; i < MAX_LARGE_SLABS; i++) {
      const sl = this.slabs[i];
      const dx = sl.x - refX;
      const dz = sl.z - refZ;
      const d2 = dx * dx + dz * dz;
      const age = this.spawnCounter - sl.spawnOrder;
      const score = d2 * 0.25 + age * 40;
      if (score > bestScore) {
        bestScore = score;
        evictIdx = i;
      }
    }
    const old = this.slabs[evictIdx];
    if (destruction && old.active) {
      destruction.spawnStaticRubbleBlock(
        old.x,
        old.y,
        old.z,
        old.rx,
        old.ry,
        old.rz,
        old.sx,
        old.sy,
        old.sz,
        old.baseColor,
      );
    }
    return old;
  }

  /** Spawns large jumpable, standable, re-breakable 3D concrete wall slabs, tilted floor chunks & steel girders! */
  public spawnSolidSlabs(
    cx: number,
    cy: number,
    cz: number,
    count: number,
    dirX: number,
    dirZ: number,
    spread = 9.0,
    facadeColor = '#64748b',
    destruction?: DestructionManager,
  ): void {
    const dLen = Math.hypot(dirX, dirZ) || 1;
    const dx = dirX / dLen;
    const dz = dirZ / dLen;

    for (let i = 0; i < count; i++) {
      const sl = this.allocSlab(destruction, cx, cz);
      const ang = (i / Math.max(1, count)) * Math.PI * 2 + (Math.random() - 0.5) * 0.4;
      const isGirder = i % 5 === 4;
      const isFloor = i % 3 === 0 && !isGirder;

      sl.active = true;
      sl.settled = false;
      sl.isSleeping = false;
      sl.spawnOrder = this.spawnCounter++;
      sl.kind = isGirder ? 'girder' : isFloor ? 'floor' : 'wall';
      sl.hp = 45;
      sl.maxHp = 45;
      sl.flashTimer = 0;
      sl.x = cx + Math.cos(ang) * (1.2 + Math.random() * 2.5);
      sl.y = Math.max(1.8, cy + (Math.random() - 0.3) * 3.5);
      sl.z = cz + Math.sin(ang) * (1.2 + Math.random() * 2.5);

      const spd = 6 + Math.random() * spread;
      sl.vx = dx * (8 + Math.random() * 10) + Math.cos(ang) * spd;
      sl.vy = 4.5 + Math.random() * 9.5;
      sl.vz = dz * (8 + Math.random() * 10) + Math.sin(ang) * spd;

      sl.rx = (Math.random() - 0.5) * 0.6;
      sl.ry = Math.random() * Math.PI * 2;
      sl.rz = (Math.random() - 0.5) * 0.6;
      sl.avx = (Math.random() - 0.5) * 5.2;
      sl.avy = (Math.random() - 0.5) * 4.2;
      sl.avz = (Math.random() - 0.5) * 5.2;

      if (isGirder) {
        sl.sx = 5.4 + Math.random() * 2.4;
        sl.sy = 0.72;
        sl.sz = 0.82;
        sl.baseColor = '#1e2533';
      } else if (isFloor) {
        sl.sx = 3.8 + Math.random() * 2.4;
        sl.sy = 0.95 + Math.random() * 0.65;
        sl.sz = 3.2 + Math.random() * 2.0;
        sl.baseColor = '#475569';
      } else {
        sl.sx = 3.2 + Math.random() * 2.2;
        sl.sy = 1.15 + Math.random() * 0.85;
        sl.sz = 2.6 + Math.random() * 1.8;
        sl.baseColor = i % 2 === 0 ? facadeColor : '#64748b';
      }
      sl.halfX = Math.max(sl.sx, sl.sz) * 0.46;
      sl.halfZ = Math.max(sl.sx, sl.sz) * 0.46;
      sl.topY = sl.sy;
      sl.matrixDirty = true;
    }
  }

  /**
   * Walkable & Jumpable Debris Platform Support with fast squared-distance culling:
   */
  public resolvePlatformHeight(
    x: number,
    z: number,
    prevY: number,
    curY: number,
    vy: number,
    radius = 0.7,
  ): {supported: boolean; surfaceY: number} {
    let bestY = -1;
    for (let i = 0; i < MAX_LARGE_SLABS; i++) {
      const sl = this.slabs[i];
      if (!sl.active || !sl.settled) continue;
      const dx = x - sl.x;
      const dz = z - sl.z;
      const maxR = Math.max(sl.halfX, sl.halfZ) + radius;
      if (dx * dx + dz * dz > maxR * maxR * 1.45) continue;
      if (
        Math.abs(dx) <= sl.halfX + radius &&
        Math.abs(dz) <= sl.halfZ + radius
      ) {
        const top = sl.topY;
        if (prevY >= top - 1.35 && curY <= top + 0.22 && vy <= 1.2) {
          if (top > bestY) bestY = top;
        }
      }
    }
    return bestY >= 0
      ? {supported: true, surfaceY: bestY}
      : {supported: false, surfaceY: 0};
  }

  /**
   * Secondary Shattering (Re-Breakable Debris) using fast squared-distance culling:
   */
  public damageSlabsInRadius(
    cx: number,
    cy: number,
    cz: number,
    radius: number,
    damage: number,
    destruction: DestructionManager,
  ): number {
    let shatteredCount = 0;
    for (let i = 0; i < MAX_LARGE_SLABS; i++) {
      const sl = this.slabs[i];
      if (!sl.active) continue;
      const dx = sl.x - cx;
      const dy = sl.y - cy;
      const dz = sl.z - cz;
      const hitR = radius + Math.max(sl.halfX, sl.halfZ);
      if (dx * dx + dy * dy + dz * dz > hitR * hitR) continue;

      sl.hp -= damage;
      sl.flashTimer = 0.16;
      sl.matrixDirty = true;

      if (sl.hp <= 0) {
        shatteredCount++;
        const sx = sl.x;
        const sy = sl.y;
        const sz = sl.z;
        const col = sl.baseColor;
        sl.active = false;
        sl.settled = false;
        sl.isSleeping = true;
        sl.hp = 0;
        sl.matrixDirty = true;

        const fragCount = 7 + (i % 4);
        for (let f = 0; f < fragCount; f++) {
          const fr = this.fragments[this.fragCursor];
          this.fragCursor = (this.fragCursor + 1) % MAX_SMALL_FRAGMENTS;
          const ang = (f / fragCount) * Math.PI * 2 + Math.random() * 0.5;
          const outSpd = 6 + Math.random() * 12;
          fr.active = true;
          fr.isSleeping = false;
          fr.matrixSynced = false;
          fr.x = sx + Math.cos(ang) * 0.8;
          fr.y = Math.max(0.4, sy + Math.random() * 0.7);
          fr.z = sz + Math.sin(ang) * 0.8;
          fr.vx = Math.cos(ang) * outSpd;
          fr.vy = 5 + Math.random() * 9;
          fr.vz = Math.sin(ang) * outSpd;
          fr.rx = Math.random() * 6;
          fr.ry = Math.random() * 6;
          fr.rz = Math.random() * 6;
          fr.avx = (Math.random() - 0.5) * 14;
          fr.avy = (Math.random() - 0.5) * 14;
          fr.avz = (Math.random() - 0.5) * 14;
          fr.sx = 0.72 + Math.random() * 0.82;
          fr.sy = 0.52 + Math.random() * 0.68;
          fr.sz = 0.72 + Math.random() * 0.82;
          fr.color = f % 3 === 0 ? col : REALISTIC_ROCK_PALETTE[(f + i) % REALISTIC_ROCK_PALETTE.length];
        }

        destruction.spawnDustCloud(sx, Math.max(0.5, sy), sz, 6, 1.85, '#94a3b8');
        gameAudio.playRockCrack();
      }
    }
    return shatteredCount;
  }

  public update(dt: number, destruction: DestructionManager): void {
    const dummy = AssetCache.dummy;
    const color = AssetCache.color;

    // 1. Update up to 30 Large Solid Slabs (Sleeping Physics skips settled slabs!)
    let slabsDirty = false;
    for (let i = 0; i < MAX_LARGE_SLABS; i++) {
      const sl = this.slabs[i];
      if (!sl.active) {
        if (sl.matrixDirty) {
          sl.matrixDirty = false;
          dummy.position.set(0, -999, 0);
          dummy.scale.set(0, 0, 0);
          dummy.updateMatrix();
          this.slabMesh.setMatrixAt(i, dummy.matrix);
          slabsDirty = true;
        }
        continue;
      }

      if (sl.flashTimer > 0) {
        sl.flashTimer = Math.max(0, sl.flashTimer - dt);
        sl.matrixDirty = true;
      }

      if (!sl.isSleeping) {
        sl.vy -= 34 * dt;
        sl.x += sl.vx * dt;
        sl.y += sl.vy * dt;
        sl.z += sl.vz * dt;
        sl.rx += sl.avx * dt;
        sl.ry += sl.avy * dt;
        sl.rz += sl.avz * dt;

        const floorBase = getGroundHeight(sl.x, sl.z);
        const halfH = sl.sy * 0.48;
        if (sl.y <= floorBase + halfH) {
          sl.y = floorBase + halfH;
          if (Math.abs(sl.vy) > 5.2) {
            if (Math.abs(sl.vy) > 11) {
              destruction.spawnDustCloud(sl.x, floorBase + 0.5, sl.z, 3, 1.9, '#94a3b8');
            }
            sl.vy = -sl.vy * 0.22;
            sl.vx *= 0.56;
            sl.vz *= 0.56;
            sl.avx *= 0.42;
            sl.avy *= 0.42;
            sl.avz *= 0.42;
          } else {
            sl.vy = 0;
            sl.vx *= 0.65;
            sl.vz *= 0.65;
            sl.rx = THREE.MathUtils.lerp(sl.rx, THREE.MathUtils.clamp(sl.rx, -0.24, 0.24), 0.28);
            sl.rz = THREE.MathUtils.lerp(sl.rz, THREE.MathUtils.clamp(sl.rz, -0.24, 0.24), 0.28);
            if (sl.vx * sl.vx + sl.vy * sl.vy + sl.vz * sl.vz < 0.01) {
              sl.settled = true;
              sl.isSleeping = true;
              sl.vx = sl.vy = sl.vz = 0;
              sl.avx = sl.avy = sl.avz = 0;
              const cosY = Math.abs(Math.cos(sl.ry));
              const sinY = Math.abs(Math.sin(sl.ry));
              sl.halfX = (sl.sx * cosY + sl.sz * sinY) * 0.48;
              sl.halfZ = (sl.sx * sinY + sl.sz * cosY) * 0.48;
              sl.topY = sl.y + sl.sy * 0.48;
            }
          }
        }
        sl.matrixDirty = true;
      }

      if (sl.matrixDirty) {
        if (sl.isSleeping && sl.flashTimer <= 0) sl.matrixDirty = false;
        dummy.position.set(sl.x, sl.y, sl.z);
        dummy.rotation.set(sl.rx, sl.ry, sl.rz);
        dummy.scale.set(sl.sx, sl.sy, sl.sz);
        dummy.updateMatrix();
        this.slabMesh.setMatrixAt(i, dummy.matrix);

        if (sl.flashTimer > 0) {
          color.set('#fef08a');
        } else if (sl.hp < sl.maxHp * 0.55) {
          color.set('#94a3b8');
        } else {
          color.set(sl.baseColor);
        }
        this.slabMesh.setColorAt(i, color);
        slabsDirty = true;
      }
    }
    if (slabsDirty) {
      this.slabMesh.instanceMatrix.needsUpdate = true;
      if (this.slabMesh.instanceColor) this.slabMesh.instanceColor.needsUpdate = true;
    }

    // 2. Update Secondary Shatter Concrete Fragments (Sleeping Physics!)
    let fragDirty = false;
    for (let i = 0; i < MAX_SMALL_FRAGMENTS; i++) {
      const fr = this.fragments[i];
      if (!fr.active || (fr.isSleeping && fr.matrixSynced)) continue;
      if (!fr.isSleeping) {
        fr.vy -= 30 * dt;
        fr.x += fr.vx * dt;
        fr.y += fr.vy * dt;
        fr.z += fr.vz * dt;
        fr.rx += fr.avx * dt;
        fr.ry += fr.avy * dt;
        fr.rz += fr.avz * dt;
        const floorY = getGroundHeight(fr.x, fr.z) + fr.sy * 0.35;
        if (fr.y <= floorY) {
          fr.y = floorY;
          if (Math.abs(fr.vy) > 3.5) {
            fr.vy = -fr.vy * 0.28;
            fr.vx *= 0.6;
            fr.vz *= 0.6;
          } else {
            fr.vy = 0;
            fr.vx *= 0.7;
            fr.vz *= 0.7;
            if (fr.vx * fr.vx + fr.vy * fr.vy + fr.vz * fr.vz < 0.01) {
              fr.isSleeping = true;
              fr.vx = fr.vy = fr.vz = 0;
            }
          }
        }
      }
      dummy.position.set(fr.x, fr.y, fr.z);
      dummy.rotation.set(fr.rx, fr.ry, fr.rz);
      dummy.scale.set(fr.sx, fr.sy, fr.sz);
      dummy.updateMatrix();
      this.fragMesh.setMatrixAt(i, dummy.matrix);
      color.set(fr.color);
      this.fragMesh.setColorAt(i, color);
      if (fr.isSleeping) fr.matrixSynced = true;
      fragDirty = true;
    }
    if (fragDirty) {
      this.fragMesh.instanceMatrix.needsUpdate = true;
      if (this.fragMesh.instanceColor) this.fragMesh.instanceColor.needsUpdate = true;
    }
  }

  public reset(): void {
    const dummy = AssetCache.dummy;
    dummy.position.set(0, -999, 0);
    dummy.scale.set(0, 0, 0);
    dummy.updateMatrix();
    this.fragCursor = 0;
    for (let i = 0; i < MAX_LARGE_SLABS; i++) {
      const sl = this.slabs[i];
      sl.active = false;
      sl.settled = false;
      sl.isSleeping = true;
      sl.matrixDirty = false;
      this.slabMesh.setMatrixAt(i, dummy.matrix);
    }
    this.slabMesh.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < MAX_SMALL_FRAGMENTS; i++) {
      const fr = this.fragments[i];
      fr.active = false;
      fr.isSleeping = true;
      fr.matrixSynced = true;
      this.fragMesh.setMatrixAt(i, dummy.matrix);
    }
    this.fragMesh.instanceMatrix.needsUpdate = true;
  }

  public dispose(): void {
    this.slabTex.dispose();
    (this.slabMesh.material as THREE.Material).dispose();
    (this.fragMesh.material as THREE.Material).dispose();
  }
}
