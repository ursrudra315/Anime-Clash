import * as THREE from 'three';
import {AssetCache} from './AssetCache';

const MAX_FIRE_CLUSTERS = 20;
const FLAME_LAYERS_PER_FIRE = 4;
const TOTAL_FLAME_QUADS = MAX_FIRE_CLUSTERS * FLAME_LAYERS_PER_FIRE;
const MAX_SMOKE_PUFFS = 72;
const MAX_FIRE_EMBERS = 84;

export interface FireClusterSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  scale: number;
  phase: number;
  smokeCd: number;
  emberCd: number;
}

interface FireSmokeSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  startSize: number;
  endSize: number;
}

interface FireEmberSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

/**
 * Persistent Fire, Smoke & Ember Manager (Zero Extra Scene PointLights!):
 * - Reuses pre-generated 256x256 organic CanvasTextures from AssetCache (flameWispTex, cloudPuffTex, emberSparkTex)
 * - Camera-facing GPU InstancedMesh sprites with realistic white-yellow core -> orange-red mid -> rising dark curling smoke -> flickering embers
 * - Exposes getClosestActiveFire() so the scene's fixed 3-PointLight pool illuminates nearby fires with zero shader overhead!
 */
export class FireManager {
  public readonly rootGroup: THREE.Group;

  private readonly fires: FireClusterSlot[] = [];
  private fireCursor = 0;

  private readonly flameMesh: THREE.InstancedMesh;
  private readonly smokeMesh: THREE.InstancedMesh;
  private readonly emberMesh: THREE.InstancedMesh;

  private readonly smokes: FireSmokeSlot[] = [];
  private smokeCursor = 0;
  private readonly embers: FireEmberSlot[] = [];
  private emberCursor = 0;

  private hadActiveFlames = false;
  private hadActiveSmoke = false;
  private hadActiveEmbers = false;
  private elapsed = 0;

  constructor() {
    this.rootGroup = new THREE.Group();

    const dummy = AssetCache.dummy;
    const color = AssetCache.color;
    dummy.position.set(0, -999, 0);
    dummy.scale.set(0, 0, 0);
    dummy.updateMatrix();

    for (let i = 0; i < MAX_FIRE_CLUSTERS; i++) {
      this.fires.push({
        active: false,
        x: 0,
        y: 0,
        z: 0,
        scale: 1,
        phase: i * 1.37,
        smokeCd: 0,
        emberCd: 0,
      });
    }

    const flameGeo = new THREE.PlaneGeometry(1.5, 2.25);
    flameGeo.translate(0, 1.0, 0);
    const flameMat = new THREE.MeshBasicMaterial({
      map: AssetCache.flameWispTex,
      transparent: true,
      opacity: 0.94,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    this.flameMesh = new THREE.InstancedMesh(flameGeo, flameMat, TOTAL_FLAME_QUADS);
    this.flameMesh.castShadow = false;
    this.flameMesh.receiveShadow = false;
    this.flameMesh.frustumCulled = false;
    this.rootGroup.add(this.flameMesh);
    for (let i = 0; i < TOTAL_FLAME_QUADS; i++) {
      this.flameMesh.setMatrixAt(i, dummy.matrix);
      this.flameMesh.setColorAt(i, color.set('#ffffff'));
    }
    this.flameMesh.instanceMatrix.needsUpdate = true;

    const smokeMat = new THREE.MeshBasicMaterial({
      map: AssetCache.cloudPuffTex,
      color: '#1f2430',
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.smokeMesh = new THREE.InstancedMesh(AssetCache.unitPlane, smokeMat, MAX_SMOKE_PUFFS);
    this.smokeMesh.castShadow = false;
    this.smokeMesh.receiveShadow = false;
    this.smokeMesh.frustumCulled = false;
    this.rootGroup.add(this.smokeMesh);
    for (let i = 0; i < MAX_SMOKE_PUFFS; i++) {
      this.smokes.push({
        active: false,
        x: 0,
        y: -999,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 2,
        startSize: 0.8,
        endSize: 2.8,
      });
      this.smokeMesh.setMatrixAt(i, dummy.matrix);
    }
    this.smokeMesh.instanceMatrix.needsUpdate = true;

    const emberMat = new THREE.MeshBasicMaterial({
      map: AssetCache.emberSparkTex,
      color: '#ffffff',
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    this.emberMesh = new THREE.InstancedMesh(AssetCache.unitPlane, emberMat, MAX_FIRE_EMBERS);
    this.emberMesh.castShadow = false;
    this.emberMesh.receiveShadow = false;
    this.emberMesh.frustumCulled = false;
    this.rootGroup.add(this.emberMesh);
    for (let i = 0; i < MAX_FIRE_EMBERS; i++) {
      this.embers.push({
        active: false,
        x: 0,
        y: -999,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1.5,
      });
      this.emberMesh.setMatrixAt(i, dummy.matrix);
      this.emberMesh.setColorAt(i, color.set('#fb923c'));
    }
    this.emberMesh.instanceMatrix.needsUpdate = true;
  }

  public spawnFire(x: number, y: number, z: number, scale = 1.4): void {
    const mergeSq = 3.6 * 3.6;
    for (let i = 0; i < MAX_FIRE_CLUSTERS; i++) {
      const f = this.fires[i];
      if (f.active) {
        const dx = f.x - x;
        const dz = f.z - z;
        if (dx * dx + dz * dz < mergeSq) {
          f.scale = Math.min(3.4, Math.max(f.scale, scale));
          f.y = Math.max(f.y, y);
          return;
        }
      }
    }
    const slot = this.fires[this.fireCursor];
    this.fireCursor = (this.fireCursor + 1) % MAX_FIRE_CLUSTERS;
    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.z = z;
    slot.scale = Math.max(0.85, Math.min(3.4, scale));
    slot.smokeCd = Math.random() * 0.25;
    slot.emberCd = Math.random() * 0.15;
  }

  /** Returns the closest active fire within 65 units of (refX, refZ) so the fixed 3-PointLight pool can illuminate it! */
  public getClosestActiveFire(
    refX: number,
    refZ: number,
  ): {x: number; y: number; z: number; scale: number; flicker: number} | null {
    let best: FireClusterSlot | null = null;
    let bestD2 = 65 * 65;
    for (let i = 0; i < MAX_FIRE_CLUSTERS; i++) {
      const f = this.fires[i];
      if (!f.active) continue;
      const dx = f.x - refX;
      const dz = f.z - refZ;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestD2) {
        bestD2 = d2;
        best = f;
      }
    }
    if (!best) return null;
    const t = this.elapsed;
    const flicker =
      0.82 + Math.sin(t * 19 + best.phase) * 0.2 + Math.cos(t * 31 + best.phase) * 0.1;
    return {
      x: best.x,
      y: best.y + best.scale * 1.35,
      z: best.z,
      scale: best.scale,
      flicker,
    };
  }

  public update(dt: number, camX: number, camZ: number): void {
    this.elapsed += dt;
    const t = this.elapsed;
    const dummy = AssetCache.dummy;
    const color = AssetCache.color;

    let anyFlame = false;
    for (let i = 0; i < MAX_FIRE_CLUSTERS; i++) {
      if (this.fires[i].active) {
        anyFlame = true;
        break;
      }
    }

    if (anyFlame || this.hadActiveFlames) {
      for (let i = 0; i < MAX_FIRE_CLUSTERS; i++) {
        const f = this.fires[i];
        const baseIdx = i * FLAME_LAYERS_PER_FIRE;
        if (!f.active) {
          dummy.position.set(0, -999, 0);
          dummy.scale.set(0, 0, 0);
          dummy.updateMatrix();
          for (let k = 0; k < FLAME_LAYERS_PER_FIRE; k++) {
            this.flameMesh.setMatrixAt(baseIdx + k, dummy.matrix);
          }
          continue;
        }

        const flick1 =
          0.88 + Math.sin(t * 14 + f.phase) * 0.14 + Math.cos(t * 23 + f.phase * 2) * 0.08;
        const flick2 = 0.85 + Math.cos(t * 16.5 + f.phase) * 0.15;
        const lean = Math.sin(t * 8.5 + f.phase) * 0.12;

        for (let k = 0; k < FLAME_LAYERS_PER_FIRE; k++) {
          const isCore = k >= 2;
          const angle =
            (k % 2) * (Math.PI * 0.5) + (isCore ? Math.PI * 0.25 : 0) + f.phase * 0.3;
          const wScale = f.scale * (isCore ? 0.62 : 1.08) * (k % 2 === 0 ? flick1 : flick2);
          const hScale = f.scale * (isCore ? 0.72 : 1.18) * (k % 2 === 0 ? flick2 : flick1);
          dummy.position.set(f.x, f.y, f.z);
          dummy.rotation.set(lean, angle, -lean * 0.5);
          dummy.scale.set(wScale, hScale, 1);
          dummy.updateMatrix();
          this.flameMesh.setMatrixAt(baseIdx + k, dummy.matrix);
          color.set(isCore ? '#fef08a' : '#ff8c24');
          this.flameMesh.setColorAt(baseIdx + k, color);
        }

        f.smokeCd -= dt;
        if (f.smokeCd <= 0) {
          f.smokeCd = 0.42 + Math.random() * 0.32;
          const sm = this.smokes[this.smokeCursor];
          this.smokeCursor = (this.smokeCursor + 1) % MAX_SMOKE_PUFFS;
          sm.active = true;
          sm.x = f.x + (Math.random() - 0.5) * f.scale * 0.8;
          sm.y = f.y + f.scale * 1.4;
          sm.z = f.z + (Math.random() - 0.5) * f.scale * 0.8;
          sm.vx = 0.9 + (Math.random() - 0.5) * 0.8;
          sm.vy = 2.6 + Math.random() * 1.6;
          sm.vz = 0.4 + (Math.random() - 0.5) * 0.8;
          sm.maxLife = 2.1 + Math.random() * 1.2;
          sm.life = sm.maxLife;
          sm.startSize = f.scale * 1.3;
          sm.endSize = f.scale * 4.8;
        }

        f.emberCd -= dt;
        if (f.emberCd <= 0) {
          f.emberCd = 0.2 + Math.random() * 0.2;
          const em = this.embers[this.emberCursor];
          this.emberCursor = (this.emberCursor + 1) % MAX_FIRE_EMBERS;
          em.active = true;
          em.x = f.x + (Math.random() - 0.5) * f.scale;
          em.y = f.y + 0.4 + Math.random() * f.scale;
          em.z = f.z + (Math.random() - 0.5) * f.scale;
          em.vx = (Math.random() - 0.5) * 3.2;
          em.vy = 4.2 + Math.random() * 4.5;
          em.vz = (Math.random() - 0.5) * 3.2;
          em.maxLife = 1.1 + Math.random() * 0.8;
          em.life = em.maxLife;
        }
      }
      this.flameMesh.instanceMatrix.needsUpdate = true;
      if (this.flameMesh.instanceColor) this.flameMesh.instanceColor.needsUpdate = true;
      this.hadActiveFlames = anyFlame;
    }

    let anySmoke = false;
    for (let i = 0; i < MAX_SMOKE_PUFFS; i++) {
      if (this.smokes[i].active) {
        anySmoke = true;
        break;
      }
    }
    if (anySmoke || this.hadActiveSmoke) {
      let stillSmoke = false;
      for (let i = 0; i < MAX_SMOKE_PUFFS; i++) {
        const sm = this.smokes[i];
        if (!sm.active) {
          dummy.position.set(0, -999, 0);
          dummy.scale.set(0, 0, 0);
          dummy.updateMatrix();
          this.smokeMesh.setMatrixAt(i, dummy.matrix);
          continue;
        }
        sm.life -= dt;
        if (sm.life <= 0) {
          sm.active = false;
          dummy.position.set(0, -999, 0);
          dummy.scale.set(0, 0, 0);
          dummy.updateMatrix();
          this.smokeMesh.setMatrixAt(i, dummy.matrix);
          continue;
        }
        stillSmoke = true;
        sm.x += sm.vx * dt;
        sm.y += sm.vy * dt;
        sm.z += sm.vz * dt;
        const prog = 1 - sm.life / sm.maxLife;
        const sz = THREE.MathUtils.lerp(sm.startSize, sm.endSize, prog) * (1 - prog * 0.35);
        const faceYaw = Math.atan2(camX - sm.x, camZ - sm.z);
        dummy.position.set(sm.x, sm.y, sm.z);
        dummy.rotation.set(0, faceYaw, prog * 1.4);
        dummy.scale.set(sz, sz, 1);
        dummy.updateMatrix();
        this.smokeMesh.setMatrixAt(i, dummy.matrix);
      }
      this.smokeMesh.instanceMatrix.needsUpdate = true;
      this.hadActiveSmoke = stillSmoke;
    }

    let anyEmber = false;
    for (let i = 0; i < MAX_FIRE_EMBERS; i++) {
      if (this.embers[i].active) {
        anyEmber = true;
        break;
      }
    }
    if (anyEmber || this.hadActiveEmbers) {
      let stillEmber = false;
      for (let i = 0; i < MAX_FIRE_EMBERS; i++) {
        const em = this.embers[i];
        if (!em.active) {
          dummy.position.set(0, -999, 0);
          dummy.scale.set(0, 0, 0);
          dummy.updateMatrix();
          this.emberMesh.setMatrixAt(i, dummy.matrix);
          continue;
        }
        em.life -= dt;
        if (em.life <= 0) {
          em.active = false;
          dummy.position.set(0, -999, 0);
          dummy.scale.set(0, 0, 0);
          dummy.updateMatrix();
          this.emberMesh.setMatrixAt(i, dummy.matrix);
          continue;
        }
        stillEmber = true;
        em.x += (em.vx + Math.sin(t * 7 + i) * 1.5) * dt;
        em.y += em.vy * dt;
        em.z += (em.vz + Math.cos(t * 6 + i) * 1.5) * dt;
        const ratio = em.life / em.maxLife;
        const faceYaw = Math.atan2(camX - em.x, camZ - em.z);
        dummy.position.set(em.x, em.y, em.z);
        dummy.rotation.set(0, faceYaw, Math.sin(t * 14 + i) * 0.35);
        dummy.scale.set(0.32 * ratio, 0.48 * ratio, 1);
        dummy.updateMatrix();
        this.emberMesh.setMatrixAt(i, dummy.matrix);
        color.set(ratio > 0.6 ? '#fef08a' : ratio > 0.28 ? '#f97316' : '#dc2626');
        this.emberMesh.setColorAt(i, color);
      }
      this.emberMesh.instanceMatrix.needsUpdate = true;
      if (this.emberMesh.instanceColor) this.emberMesh.instanceColor.needsUpdate = true;
      this.hadActiveEmbers = stillEmber;
    }
  }

  public reset(): void {
    const dummy = AssetCache.dummy;
    dummy.position.set(0, -999, 0);
    dummy.scale.set(0, 0, 0);
    dummy.updateMatrix();
    this.fireCursor = 0;
    this.hadActiveFlames = false;
    this.hadActiveSmoke = false;
    this.hadActiveEmbers = false;
    for (let i = 0; i < MAX_FIRE_CLUSTERS; i++) {
      this.fires[i].active = false;
    }
    for (let i = 0; i < TOTAL_FLAME_QUADS; i++) {
      this.flameMesh.setMatrixAt(i, dummy.matrix);
    }
    this.flameMesh.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < MAX_SMOKE_PUFFS; i++) {
      this.smokes[i].active = false;
      this.smokeMesh.setMatrixAt(i, dummy.matrix);
    }
    this.smokeMesh.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < MAX_FIRE_EMBERS; i++) {
      this.embers[i].active = false;
      this.emberMesh.setMatrixAt(i, dummy.matrix);
    }
    this.emberMesh.instanceMatrix.needsUpdate = true;
  }

  public dispose(): void {
    this.flameMesh.geometry.dispose();
    (this.flameMesh.material as THREE.Material).dispose();
    (this.smokeMesh.material as THREE.Material).dispose();
    (this.emberMesh.material as THREE.Material).dispose();
  }
}
