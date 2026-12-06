import * as THREE from 'three';
import {enqueueRoadCarve, resetRoadCarves} from '../cityBuilder';
import {AssetCache} from './AssetCache';
import {REALISTIC_ROCK_PALETTE} from './realisticRocks';

const MAX_DECALS = 260;
const MAX_DEBRIS = 2000;
const MAX_DUST_PUFFS = 128;
const MAX_EMBERS = 128;
const MAX_WATER_DROPS = 72;
const MAX_GLASS_SHARDS = 320;
const MAX_REBARS = 260;
const MAX_CONDUITS = 40;
const MAX_BUILDING_SLABS = 420;
const MAX_GRAVITY_PEBBLES = 12;

interface ConduitPitSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  radius: number;
  depth: number;
  sparkCd: number;
  smokeTimer: number;
}

interface BuildingSlabSlot {
  active: boolean;
  settled: boolean;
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

export type DecalKind =
  | 'crater'
  | 'fieryCrater'
  | 'voidCrater'
  | 'scorchTrench'
  | 'samuraiCut'
  | 'windGouge'
  | 'violetTrail'
  | 'emeraldTrail'
  | 'skidMark'
  | 'wallCrack';

interface DecalSlot {
  active: boolean;
  kind: DecalKind;
  x: number;
  y: number;
  z: number;
  coolTimer: number; // 6s cooling glow for molten/fiery/samurai/void marks
  maxCool: number;
  smokeTimer: number;
  isVoid: boolean;
  baseMesh: THREE.Mesh;
  glowMesh: THREE.Mesh;
  baseMat: THREE.MeshBasicMaterial;
  glowMat: THREE.MeshBasicMaterial;
}

interface DebrisSlot {
  active: boolean;
  settled: boolean;
  matrixSynced: boolean;
  isRimSlab: boolean;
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

interface DustPuffSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  startSize: number;
  endSize: number;
  life: number;
  maxLife: number;
  color: string;
}

interface EmberSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  len: number;
  life: number;
  maxLife: number;
  color: string;
}

interface WaterDropSlot {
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

interface GlassShardSlot {
  active: boolean;
  settled: boolean;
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
}

interface GravityPebbleSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  orbitAng: number;
  orbitRad: number;
  riseSpeed: number;
  size: number;
  life: number;
  maxLife: number;
}

const _dmDummy = new THREE.Object3D();
const _dmColor = new THREE.Color();
const _dmVec = new THREE.Vector3();
const _dmUp = new THREE.Vector3(0, 1, 0);
const _dmQuat = new THREE.Quaternion();

/** Procedural CanvasTextures for jagged asphalt craters, molten trenches, fissures, sword cuts & wall cracks. */
function buildCloudyDustTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d')!;
  const puffs: Array<[number, number, number, number]> = [
    [64, 64, 52, 0.65],
    [46, 54, 34, 0.55],
    [82, 58, 32, 0.52],
    [56, 80, 32, 0.5],
    [78, 78, 28, 0.45],
  ];
  for (const [px, py, r, a] of puffs) {
    const gr = ctx.createRadialGradient(px, py, 2, px, py, r);
    gr.addColorStop(0, `rgba(255,255,255,${a})`);
    gr.addColorStop(0.55, `rgba(235,240,248,${a * 0.55})`);
    gr.addColorStop(1, 'rgba(220,228,240,0)');
    ctx.fillStyle = gr;
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildDecalTextures(): Record<
  | 'craterBase'
  | 'craterGlow'
  | 'trenchBase'
  | 'trenchGlow'
  | 'wallBase'
  | 'wallGlow'
  | 'skidBase'
  | 'dustCloud',
  THREE.CanvasTexture
> {
  const mk = (draw: (ctx: CanvasRenderingContext2D) => void) => {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    draw(c.getContext('2d')!);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };

  // 1. High-contrast jagged radial asphalt crater with dark sunken center (PERMANENT)
  const craterBase = mk((ctx) => {
    const gr = ctx.createRadialGradient(128, 128, 6, 128, 128, 118);
    gr.addColorStop(0, 'rgba(5, 5, 8, 0.98)');
    gr.addColorStop(0.38, 'rgba(14, 15, 20, 0.94)');
    gr.addColorStop(0.7, 'rgba(30, 33, 42, 0.72)');
    gr.addColorStop(1, 'rgba(30, 33, 42, 0)');
    ctx.fillStyle = gr;
    ctx.beginPath();
    ctx.arc(128, 128, 118, 0, Math.PI * 2);
    ctx.fill();

    // Jagged outer fracture rim cracks (dark black fissures + pale broken concrete edges)
    for (let i = 0; i < 16; i++) {
      const a0 = (i / 16) * Math.PI * 2 + (i % 3) * 0.11;
      ctx.strokeStyle = 'rgba(4, 4, 7, 0.95)';
      ctx.lineWidth = i % 2 === 0 ? 5.5 : 3.2;
      ctx.beginPath();
      ctx.moveTo(128, 128);
      let r = 16;
      let a = a0;
      for (let s = 0; s < 5; s++) {
        r += 21;
        a += s % 2 === 0 ? 0.14 : -0.16;
        ctx.lineTo(128 + Math.cos(a) * r, 128 + Math.sin(a) * r);
      }
      ctx.stroke();

      // Crushed grey concrete highlight alongside major cracks
      if (i % 2 === 0) {
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.42)';
        ctx.lineWidth = 1.8;
        ctx.stroke();
      }
    }
    // Concentric stress fracture rings
    ctx.strokeStyle = 'rgba(8, 8, 12, 0.72)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(128, 128, 52, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(128, 128, 82, 0, Math.PI * 2);
    ctx.stroke();
  });

  // 2. Cooling glowing fissure core overlay for craters (fades over 6s)
  const craterGlow = mk((ctx) => {
    const gr = ctx.createRadialGradient(128, 128, 4, 128, 128, 72);
    gr.addColorStop(0, 'rgba(255, 250, 210, 0.95)');
    gr.addColorStop(0.42, 'rgba(255, 130, 35, 0.78)');
    gr.addColorStop(1, 'rgba(255, 80, 10, 0)');
    ctx.fillStyle = gr;
    ctx.beginPath();
    ctx.arc(128, 128, 72, 0, Math.PI * 2);
    ctx.fill();

    for (let i = 0; i < 12; i++) {
      const a0 = (i / 12) * Math.PI * 2 + (i % 3) * 0.13;
      ctx.strokeStyle = 'rgba(255, 215, 110, 0.95)';
      ctx.lineWidth = 3.6;
      ctx.beginPath();
      ctx.moveTo(128, 128);
      let r = 14;
      let a = a0;
      for (let s = 0; s < 4; s++) {
        r += 24;
        a += s % 2 === 0 ? 0.14 : -0.15;
        ctx.lineTo(128 + Math.cos(a) * r, 128 + Math.sin(a) * r);
      }
      ctx.stroke();
    }
  });

  // 3. Charred dark scorch trench / slash gouge base (PERMANENT)
  const trenchBase = mk((ctx) => {
    const gr = ctx.createLinearGradient(0, 128, 256, 128);
    gr.addColorStop(0, 'rgba(10, 10, 14, 0)');
    gr.addColorStop(0.28, 'rgba(10, 10, 14, 0.92)');
    gr.addColorStop(0.5, 'rgba(4, 4, 6, 0.98)');
    gr.addColorStop(0.72, 'rgba(10, 10, 14, 0.92)');
    gr.addColorStop(1, 'rgba(10, 10, 14, 0)');
    ctx.fillStyle = gr;
    ctx.fillRect(0, 10, 256, 236);

    // Jagged vertical scrape marks
    ctx.strokeStyle = 'rgba(120, 130, 148, 0.35)';
    ctx.lineWidth = 2;
    for (let x = 76; x <= 180; x += 20) {
      ctx.beginPath();
      ctx.moveTo(x, 18);
      ctx.lineTo(x + (x % 40 === 0 ? 8 : -8), 128);
      ctx.lineTo(x, 238);
      ctx.stroke();
    }
  });

  // 4. Glowing molten trench / blade cut core (cools over 6s)
  const trenchGlow = mk((ctx) => {
    const gr = ctx.createLinearGradient(64, 128, 192, 128);
    gr.addColorStop(0, 'rgba(255, 80, 10, 0)');
    gr.addColorStop(0.35, 'rgba(255, 130, 25, 0.85)');
    gr.addColorStop(0.5, 'rgba(255, 245, 200, 1)');
    gr.addColorStop(0.65, 'rgba(255, 130, 25, 0.85)');
    gr.addColorStop(1, 'rgba(255, 80, 10, 0)');
    ctx.fillStyle = gr;
    ctx.fillRect(64, 16, 128, 224);
  });

  // 5. Building wall concrete crack + shattered spiderweb glass decal (PERMANENT)
  const wallBase = mk((ctx) => {
    const gr = ctx.createRadialGradient(128, 128, 6, 128, 128, 114);
    gr.addColorStop(0, 'rgba(8, 10, 16, 0.94)');
    gr.addColorStop(0.45, 'rgba(20, 26, 38, 0.72)');
    gr.addColorStop(1, 'rgba(20, 26, 38, 0)');
    ctx.fillStyle = gr;
    ctx.beginPath();
    ctx.arc(128, 128, 114, 0, Math.PI * 2);
    ctx.fill();

    // Spiderweb shattered glass lines
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(186, 230, 253, 0.85)' : 'rgba(10, 12, 18, 0.95)';
      ctx.lineWidth = i % 2 === 0 ? 2.2 : 3.8;
      ctx.beginPath();
      ctx.moveTo(128, 128);
      ctx.lineTo(128 + Math.cos(a) * 110, 128 + Math.sin(a) * 110);
      ctx.stroke();
    }
    for (const r of [30, 58, 86]) {
      ctx.strokeStyle = 'rgba(224, 242, 254, 0.55)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(128, 128, r, 0, Math.PI * 2);
      ctx.stroke();
    }
  });

  const wallGlow = mk((ctx) => {
    const gr = ctx.createRadialGradient(128, 128, 4, 128, 128, 54);
    gr.addColorStop(0, 'rgba(255, 220, 150, 0.85)');
    gr.addColorStop(1, 'rgba(255, 120, 40, 0)');
    ctx.fillStyle = gr;
    ctx.beginPath();
    ctx.arc(128, 128, 54, 0, Math.PI * 2);
    ctx.fill();
  });

  // 6. Dark double boot-skid / tire-scuff trail on asphalt when villains are blasted backward
  const skidBase = mk((ctx) => {
    for (const bx of [82, 174]) {
      const gr = ctx.createLinearGradient(0, 12, 0, 244);
      gr.addColorStop(0, 'rgba(8, 10, 15, 0)');
      gr.addColorStop(0.2, 'rgba(8, 10, 15, 0.82)');
      gr.addColorStop(0.8, 'rgba(12, 15, 22, 0.72)');
      gr.addColorStop(1, 'rgba(12, 15, 22, 0)');
      ctx.fillStyle = gr;
      ctx.fillRect(bx - 16, 12, 32, 232);
    }
  });

  const dustCloud = buildCloudyDustTexture();
  return {
    craterBase,
    craterGlow,
    trenchBase,
    trenchGlow,
    wallBase,
    wallGlow,
    skidBase,
    dustCloud,
  };
}

/**
 * Dedicated Persistent Environmental Destruction & Elemental VFX Manager.
 * Uses strict ring-buffers (max 60 persistent decals, max 160 3D debris slabs/chunks)
 * and InstancedMeshes so 60 FPS is locked even after dozens of craters and explosions.
 */
export class DestructionManager {
  public readonly rootGroup = new THREE.Group();

  private readonly textures = buildDecalTextures();
  private readonly decals: DecalSlot[] = [];
  private decalCursor = 0;

  private readonly debris: DebrisSlot[] = [];
  private debrisCursor = 0;
  private readonly debrisMesh: THREE.InstancedMesh;

  private readonly dustPuffs: DustPuffSlot[] = [];
  private readonly dustMesh: THREE.InstancedMesh;

  private readonly embers: EmberSlot[] = [];
  private readonly emberMesh: THREE.InstancedMesh;

  private readonly waterDrops: WaterDropSlot[] = [];
  private readonly waterMesh: THREE.InstancedMesh;

  private readonly glassShards: GlassShardSlot[] = [];
  private glassCursor = 0;
  private readonly glassMesh: THREE.InstancedMesh;

  private readonly rebarMesh: THREE.InstancedMesh;
  private rebarCursor = 0;

  private readonly conduitPits: ConduitPitSlot[] = [];
  private conduitCursor = 0;
  private readonly pitWallMesh: THREE.InstancedMesh;
  private readonly conduitPipeMesh: THREE.InstancedMesh;

  private readonly buildingSlabs: BuildingSlabSlot[] = [];
  private buildingSlabCursor = 0;
  private readonly buildingSlabMesh: THREE.InstancedMesh;

  private readonly gravityPebbles: GravityPebbleSlot[] = [];
  private readonly pebbleMesh: THREE.InstancedMesh;

  private readonly sharedPlaneGeo = new THREE.PlaneGeometry(1, 1);

  constructor() {
    this.rootGroup.name = 'DestructionManagerRoot';

    // 1. Allocate 60 Persistent Decal Ring-Buffer Slots (with polygonOffset: -2 anti-Z-fight!)
    for (let i = 0; i < MAX_DECALS; i++) {
      const baseMat = new THREE.MeshBasicMaterial({
        map: this.textures.craterBase,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      const glowMat = new THREE.MeshBasicMaterial({
        map: this.textures.craterGlow,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -3,
        toneMapped: false,
      });
      const baseMesh = new THREE.Mesh(this.sharedPlaneGeo, baseMat);
      const glowMesh = new THREE.Mesh(this.sharedPlaneGeo, glowMat);
      baseMesh.visible = false;
      glowMesh.visible = false;
      baseMesh.renderOrder = 2;
      glowMesh.renderOrder = 3;
      this.rootGroup.add(baseMesh);
      this.rootGroup.add(glowMesh);

      this.decals.push({
        active: false,
        kind: 'crater',
        x: 0,
        y: 0,
        z: 0,
        coolTimer: 0,
        maxCool: 6,
        smokeTimer: 0,
        isVoid: false,
        baseMesh,
        glowMesh,
        baseMat,
        glowMat,
      });
    }

    // 2. Allocate Persistent Chiseled 3D Fractured Concrete & Granite Boulders (InstancedMesh, shadows OFF for 60 FPS!)
    const debrisMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: AssetCache.rockTextures.albedo,
      bumpMap: AssetCache.rockTextures.bump,
      bumpScale: 0.24,
      roughnessMap: AssetCache.rockTextures.roughness,
      roughness: 0.92,
      metalness: 0.08,
      flatShading: true,
    });
    this.debrisMesh = new THREE.InstancedMesh(AssetCache.chiseledRockGeo, debrisMat, MAX_DEBRIS);
    this.debrisMesh.castShadow = false;
    this.debrisMesh.receiveShadow = false;
    this.debrisMesh.frustumCulled = false;
    this.rootGroup.add(this.debrisMesh);

    for (let i = 0; i < MAX_DEBRIS; i++) {
      this.debris.push({
        active: false,
        settled: false,
        matrixSynced: true,
        isRimSlab: false,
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
        color: '#334155',
      });
      _dmDummy.position.set(0, -999, 0);
      _dmDummy.scale.set(0, 0, 0);
      _dmDummy.updateMatrix();
      this.debrisMesh.setMatrixAt(i, _dmDummy.matrix);
    }
    this.debrisMesh.instanceMatrix.needsUpdate = true;

    // 3. Soft Organic Camera-Facing Billowing Smoke, Concrete Dust & Rain-to-Steam Clouds (256x256 AssetCache.cloudPuffTex!)
    const dustMat = new THREE.MeshBasicMaterial({
      map: AssetCache.cloudPuffTex,
      transparent: true,
      opacity: 0.6,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.dustMesh = new THREE.InstancedMesh(AssetCache.unitPlane, dustMat, MAX_DUST_PUFFS);
    this.dustMesh.castShadow = false;
    this.dustMesh.receiveShadow = false;
    this.dustMesh.frustumCulled = false;
    this.rootGroup.add(this.dustMesh);
    for (let i = 0; i < MAX_DUST_PUFFS; i++) {
      this.dustPuffs.push({
        active: false,
        x: 0,
        y: -999,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        startSize: 1,
        endSize: 3,
        life: 0,
        maxLife: 1,
        color: '#94a3b8',
      });
      this.dustMesh.setMatrixAt(i, _dmDummy.matrix);
    }
    this.dustMesh.instanceMatrix.needsUpdate = true;

    // 4. Bouncing Hot Sparks & Embers (Camera-facing soft Additive Sprite Pool via AssetCache.emberSparkTex!)
    const emberMat = new THREE.MeshBasicMaterial({
      map: AssetCache.emberSparkTex,
      transparent: true,
      opacity: 0.96,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    this.emberMesh = new THREE.InstancedMesh(AssetCache.unitPlane, emberMat, MAX_EMBERS);
    this.emberMesh.castShadow = false;
    this.emberMesh.receiveShadow = false;
    this.emberMesh.frustumCulled = false;
    this.rootGroup.add(this.emberMesh);
    for (let i = 0; i < MAX_EMBERS; i++) {
      this.embers.push({
        active: false,
        x: 0,
        y: -999,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        len: 1.5,
        life: 0,
        maxLife: 0.5,
        color: '#fbbf24',
      });
      this.emberMesh.setMatrixAt(i, _dmDummy.matrix);
    }
    this.emberMesh.instanceMatrix.needsUpdate = true;

    // 5. Pressurized Fire Hydrant Water Spray Particles (InstancedMesh)
    const waterGeo = new THREE.SphereGeometry(0.24, 6, 6);
    const waterMat = new THREE.MeshBasicMaterial({
      color: '#e0f2fe',
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
    });
    this.waterMesh = new THREE.InstancedMesh(waterGeo, waterMat, MAX_WATER_DROPS);
    this.waterMesh.castShadow = false;
    this.waterMesh.receiveShadow = false;
    this.waterMesh.frustumCulled = false;
    this.rootGroup.add(this.waterMesh);
    for (let i = 0; i < MAX_WATER_DROPS; i++) {
      this.waterDrops.push({
        active: false,
        x: 0,
        y: -999,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
      });
      this.waterMesh.setMatrixAt(i, _dmDummy.matrix);
    }
    this.waterMesh.instanceMatrix.needsUpdate = true;

    // 6. Permanent Shattered Skyscraper Reflective Glass Shards (320-capacity InstancedMesh)
    const glassGeo = new THREE.BoxGeometry(0.44, 0.56, 0.055);
    const glassMat = new THREE.MeshStandardMaterial({
      color: '#bae6fd',
      emissive: '#38bdf8',
      emissiveIntensity: 0.4,
      metalness: 0.9,
      roughness: 0.08,
      transparent: true,
      opacity: 0.88,
    });
    this.glassMesh = new THREE.InstancedMesh(glassGeo, glassMat, MAX_GLASS_SHARDS);
    this.glassMesh.castShadow = false;
    this.glassMesh.receiveShadow = false;
    this.glassMesh.frustumCulled = false;
    this.rootGroup.add(this.glassMesh);
    for (let i = 0; i < MAX_GLASS_SHARDS; i++) {
      this.glassShards.push({
        active: false,
        settled: false,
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
      });
      this.glassMesh.setMatrixAt(i, _dmDummy.matrix);
    }
    this.glassMesh.instanceMatrix.needsUpdate = true;

    // 6b. Permanent Exposed Dark Steel Rebar & Broken Concrete Ledges on Breached Skyscrapers
    const rebarGeo = new THREE.BoxGeometry(0.14, 0.14, 1.85);
    const rebarMat = new THREE.MeshStandardMaterial({
      color: '#1e2430',
      roughness: 0.52,
      metalness: 0.82,
    });
    this.rebarMesh = new THREE.InstancedMesh(rebarGeo, rebarMat, MAX_REBARS);
    this.rebarMesh.frustumCulled = false;
    this.rootGroup.add(this.rebarMesh);
    for (let i = 0; i < MAX_REBARS; i++) {
      this.rebarMesh.setMatrixAt(i, _dmDummy.matrix);
    }
    this.rebarMesh.instanceMatrix.needsUpdate = true;

    // 6c. Recessed 3D Road Pit Broken-Concrete Wall Ring & Sparking Severed Conduits
    const pitWallGeo = new THREE.CylinderGeometry(1.0, 0.72, 1.0, 14, 1, true);
    const pitWallMat = new THREE.MeshStandardMaterial({
      color: '#1b2029',
      roughness: 0.96,
      metalness: 0.08,
      side: THREE.DoubleSide,
    });
    this.pitWallMesh = new THREE.InstancedMesh(pitWallGeo, pitWallMat, MAX_CONDUITS);
    this.pitWallMesh.frustumCulled = false;
    this.rootGroup.add(this.pitWallMesh);

    const conduitGeo = new THREE.CylinderGeometry(0.11, 0.11, 1.6, 7);
    const conduitMat = new THREE.MeshStandardMaterial({
      color: '#475569',
      emissive: '#38bdf8',
      emissiveIntensity: 0.65,
      metalness: 0.85,
      roughness: 0.28,
    });
    this.conduitPipeMesh = new THREE.InstancedMesh(
      conduitGeo,
      conduitMat,
      MAX_CONDUITS * 2,
    );
    this.conduitPipeMesh.frustumCulled = false;
    this.rootGroup.add(this.conduitPipeMesh);
    for (let i = 0; i < MAX_CONDUITS; i++) {
      this.conduitPits.push({
        active: false,
        x: 0,
        y: -1,
        z: 0,
        radius: 4,
        depth: 1.8,
        sparkCd: 0.2,
        smokeTimer: 0,
      });
      this.pitWallMesh.setMatrixAt(i, _dmDummy.matrix);
      this.conduitPipeMesh.setMatrixAt(i * 2, _dmDummy.matrix);
      this.conduitPipeMesh.setMatrixAt(i * 2 + 1, _dmDummy.matrix);
    }
    this.pitWallMesh.instanceMatrix.needsUpdate = true;
    this.conduitPipeMesh.instanceMatrix.needsUpdate = true;

    // 6d. Solid Independent Chipped & Fractured 3D Building Slabs, Broken Floor Chunks & Girder Beams
    const slabMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: AssetCache.rockTextures.albedo,
      bumpMap: AssetCache.rockTextures.bump,
      bumpScale: 0.22,
      roughnessMap: AssetCache.rockTextures.roughness,
      roughness: 0.88,
      metalness: 0.16,
      flatShading: true,
    });
    this.buildingSlabMesh = new THREE.InstancedMesh(
      AssetCache.fracturedSlabGeo,
      slabMat,
      MAX_BUILDING_SLABS,
    );
    this.buildingSlabMesh.castShadow = false;
    this.buildingSlabMesh.receiveShadow = false;
    this.buildingSlabMesh.frustumCulled = false;
    this.rootGroup.add(this.buildingSlabMesh);
    for (let i = 0; i < MAX_BUILDING_SLABS; i++) {
      this.buildingSlabs.push({
        active: false,
        settled: false,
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
        sx: 2,
        sy: 1,
        sz: 2,
        color: '#525864',
      });
      this.buildingSlabMesh.setMatrixAt(i, _dmDummy.matrix);
    }
    this.buildingSlabMesh.instanceMatrix.needsUpdate = true;

    // 7. Gravity-Lift Chiseled Stone Pebbles (focused only on Ultimate charge windups!)
    const pebbleMat = new THREE.MeshStandardMaterial({
      color: '#7c8490',
      map: AssetCache.rockTextures.albedo,
      bumpMap: AssetCache.rockTextures.bump,
      bumpScale: 0.18,
      roughness: 0.92,
      flatShading: true,
    });
    this.pebbleMesh = new THREE.InstancedMesh(
      AssetCache.chiseledRockGeo,
      pebbleMat,
      MAX_GRAVITY_PEBBLES,
    );
    this.pebbleMesh.frustumCulled = false;
    this.rootGroup.add(this.pebbleMesh);
    for (let i = 0; i < MAX_GRAVITY_PEBBLES; i++) {
      this.gravityPebbles.push({
        active: false,
        x: 0,
        y: -999,
        z: 0,
        orbitAng: 0,
        orbitRad: 2,
        riseSpeed: 3,
        size: 1,
        life: 0,
        maxLife: 0.7,
      });
      this.pebbleMesh.setMatrixAt(i, _dmDummy.matrix);
    }
    this.pebbleMesh.instanceMatrix.needsUpdate = true;
  }

  /** Allocates the next decal slot in the 60-item ring buffer. */
  private nextDecal(): DecalSlot {
    const slot = this.decals[this.decalCursor];
    this.decalCursor = (this.decalCursor + 1) % MAX_DECALS;
    return slot;
  }

  /** Allocates the next 3D rubble/slab slot in the 160-item ring buffer. */
  private nextDebris(): DebrisSlot {
    const slot = this.debris[this.debrisCursor];
    this.debrisCursor = (this.debrisCursor + 1) % MAX_DEBRIS;
    return slot;
  }

  /**
   * Spawns a PERMANENT Jagged 3D Road Crater:
   * (a) High-contrast jagged radial asphalt crack decal with dark sunken center
   * (b) Raised 3D rim of 8-12 tilted dark-asphalt & grey-concrete slabs jutting outward
   * (c) 10-18 flying ripped asphalt & rock chunks that bounce, tumble & settle permanently!
   * (d) Expanding volumetric grey concrete dust clouds & bouncing embers!
   */
  public spawnRoadCrater(
    x: number,
    z: number,
    baseRadius = 6.5,
    style: 'crater' | 'fieryCrater' | 'voidCrater' = 'crater',
    rubbleCount = 14,
    isMega = false,
  ): void {
    // 1.8x Giant Shockwave Crater Radius for Q Ultimates & Heavy Finishers!
    const radius = isMega ? baseRadius * 1.8 : baseRadius;
    const pitDepth = THREE.MathUtils.clamp(
      (isMega ? 2.6 : 1.35) + Math.min(0.65, radius * 0.045),
      1.2,
      3.0,
    );

    // 1. GENUINE SUNKEN 3D ROAD PIT: Carve vertices 1.2 to 3.0 units deep into the subdivided asphalt road grid!
    enqueueRoadCarve(x, z, radius * 0.95, pitDepth);

    const slot = this.nextDecal();
    slot.active = true;
    slot.kind = style;
    slot.x = x;
    slot.y = -pitDepth + 0.08;
    slot.z = z;
    slot.maxCool = 9.0;
    slot.coolTimer = style === 'crater' ? 5.5 : 9.0;
    slot.smokeTimer = 11.0;
    slot.isVoid = style === 'voidCrater';

    slot.baseMat.map = this.textures.craterBase;
    slot.baseMat.opacity = 0.96;
    slot.baseMat.color.set('#ffffff');
    slot.baseMat.needsUpdate = true;

    slot.glowMat.map = this.textures.craterGlow;
    slot.glowMat.color.set(
      style === 'voidCrater'
        ? '#c084fc'
        : style === 'fieryCrater'
          ? '#ff5514'
          : '#ffaa44',
    );
    slot.glowMat.opacity = style === 'crater' ? 0.52 : 0.95;
    slot.glowMat.needsUpdate = true;

    const rotZ = Math.random() * Math.PI * 2;
    const dSize = radius * 1.55;
    slot.baseMesh.visible = true;
    slot.baseMesh.position.set(x, -pitDepth + 0.08, z);
    slot.baseMesh.rotation.set(-Math.PI / 2, 0, rotZ);
    slot.baseMesh.scale.set(dSize, dSize, 1);

    slot.glowMesh.visible = true;
    slot.glowMesh.position.set(x, -pitDepth + 0.14, z);
    slot.glowMesh.rotation.set(-Math.PI / 2, 0, rotZ);
    slot.glowMesh.scale.set(dSize * 0.85, dSize * 0.85, 1);

    // 2. Jagged Broken-Concrete Inner Pit Wall Ring + Exposed Bent Metal Rebar + Sparking Severed Conduits!
    const pitIdx = this.conduitCursor;
    this.conduitCursor = (this.conduitCursor + 1) % MAX_CONDUITS;
    const pitSlot = this.conduitPits[pitIdx];
    pitSlot.active = true;
    pitSlot.x = x;
    pitSlot.y = -pitDepth * 0.52;
    pitSlot.z = z;
    pitSlot.radius = radius * 0.72;
    pitSlot.depth = pitDepth;
    pitSlot.sparkCd = 0.12;
    pitSlot.smokeTimer = 14.0;

    _dmDummy.position.set(x, -pitDepth * 0.5, z);
    _dmDummy.rotation.set(0, rotZ, 0);
    _dmDummy.scale.set(radius * 0.74, pitDepth, radius * 0.74);
    _dmDummy.updateMatrix();
    this.pitWallMesh.setMatrixAt(pitIdx, _dmDummy.matrix);
    this.pitWallMesh.instanceMatrix.needsUpdate = true;

    for (let c = 0; c < 2; c++) {
      const ca = rotZ + c * Math.PI + (Math.random() - 0.5) * 0.6;
      const cr = radius * 0.56;
      _dmDummy.position.set(
        x + Math.cos(ca) * cr,
        -pitDepth * 0.45,
        z + Math.sin(ca) * cr,
      );
      _dmDummy.rotation.set(Math.PI / 2 + (Math.random() - 0.5) * 0.35, -ca, 0);
      _dmDummy.scale.set(1.1, Math.min(2.2, radius * 0.32), 1.1);
      _dmDummy.updateMatrix();
      this.conduitPipeMesh.setMatrixAt(pitIdx * 2 + c, _dmDummy.matrix);
    }
    this.conduitPipeMesh.instanceMatrix.needsUpdate = true;

    for (let r = 0; r < 6; r++) {
      const rIdx = this.rebarCursor;
      this.rebarCursor = (this.rebarCursor + 1) % MAX_REBARS;
      const ra = (r / 6) * Math.PI * 2 + rotZ;
      const rr = radius * 0.66;
      _dmDummy.position.set(
        x + Math.cos(ra) * rr,
        -0.25 - Math.random() * 0.35,
        z + Math.sin(ra) * rr,
      );
      _dmDummy.rotation.set(
        Math.PI / 2 + (Math.random() - 0.5) * 0.45,
        -ra,
        (Math.random() - 0.5) * 0.3,
      );
      _dmDummy.scale.set(0.75, 0.75, 0.8 + Math.random() * 0.55);
      _dmDummy.updateMatrix();
      this.rebarMesh.setMatrixAt(rIdx, _dmDummy.matrix);
    }
    this.rebarMesh.instanceMatrix.needsUpdate = true;

    // 3. Ring the lip of the sunken hole with 10-14 tilted, jagged 3D upturned asphalt slabs jutting outward!
    const rimCount = Math.min(14, Math.max(10, Math.round(radius * 1.4)));
    for (let i = 0; i < rimCount; i++) {
      const ang = (i / rimCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.22;
      const dist = radius * (0.72 + Math.random() * 0.18);
      const slab = this.nextDebris();
      slab.active = true;
      slab.settled = true;
      slab.matrixSynced = false;
      slab.isRimSlab = true;
      slab.x = x + Math.cos(ang) * dist;
      slab.z = z + Math.sin(ang) * dist;
      slab.y = 0.24 + Math.random() * 0.26;
      slab.vx = slab.vy = slab.vz = 0;
      slab.avx = slab.avy = slab.avz = 0;
      slab.ry = -ang + Math.PI / 2;
      slab.rx = -0.52 - Math.random() * 0.32;
      slab.rz = (Math.random() - 0.5) * 0.28;
      const w = 1.05 + Math.random() * 0.9;
      slab.sx = w;
      slab.sy = 0.32 + Math.random() * 0.24;
      slab.sz = 0.95 + Math.random() * 0.75;
      slab.color = i % 2 === 0 ? '#181e29' : '#64748b';
    }

    // Tear physical flying jagged rocks/asphalt chunks out of the street that settle permanently!
    this.spawnFlyingRubble(x, 0.4, z, isMega ? Math.round(rubbleCount * 1.6) : rubbleCount, radius * 2.0);

    // Expanding volumetric concrete dust cloud + bouncing hot embers
    this.spawnDustCloud(
      x,
      0.5,
      z,
      10,
      Math.max(1.2, radius * 0.32),
      style === 'voidCrater' ? '#2e1065' : '#94a3b8',
    );
    if (style === 'fieryCrater') {
      this.spawnDustCloud(x, 0.8, z, 8, radius * 0.28, '#1e293b');
      this.spawnEmbers(x, 0.6, z, 22, '#ff6b1a', 26);
    } else if (style === 'voidCrater') {
      this.spawnEmbers(x, 0.8, z, 18, '#c084fc', 24);
    } else {
      this.spawnEmbers(x, 0.5, z, 14, '#fbbf24', 22);
    }
  }

  /**
   * Paints a PERMANENT Molten Scorch Trench, Cyber Samurai Sword Gouge, or Wind-Slice Gouge
   * onto the asphalt. Glowing molten core cools over 6 seconds while black scar remains forever!
   */
  public spawnScorchTrench(
    x: number,
    z: number,
    yaw: number,
    width: number,
    length: number,
    kind:
      | 'scorchTrench'
      | 'samuraiCut'
      | 'windGouge'
      | 'violetTrail'
      | 'emeraldTrail' = 'scorchTrench',
  ): void {
    const slot = this.nextDecal();
    slot.active = true;
    slot.kind = kind;
    slot.x = x;
    slot.y = 0.045;
    slot.z = z;
    slot.maxCool = 6.0;
    slot.coolTimer = kind === 'windGouge' ? 1.8 : 6.0;
    slot.smokeTimer = kind === 'windGouge' ? 2.5 : 7.0;
    slot.isVoid = kind === 'violetTrail' || kind === 'emeraldTrail';

    slot.baseMat.map = this.textures.trenchBase;
    slot.baseMat.opacity = kind === 'windGouge' ? 0.72 : 0.94;
    slot.baseMat.color.set(
      kind === 'windGouge'
        ? '#475569'
        : kind === 'violetTrail'
          ? '#2e1065'
          : kind === 'emeraldTrail'
            ? '#052e16'
            : '#ffffff',
    );
    slot.baseMat.needsUpdate = true;

    slot.glowMat.map = this.textures.trenchGlow;
    slot.glowMat.color.set(
      kind === 'samuraiCut'
        ? '#ff3322'
        : kind === 'windGouge'
          ? '#67e8f9'
          : kind === 'violetTrail'
            ? '#c084fc'
            : kind === 'emeraldTrail'
              ? '#34d399'
              : '#ff6a1a',
    );
    slot.glowMat.opacity = kind === 'windGouge' ? 0.55 : 0.96;
    slot.glowMat.needsUpdate = true;

    slot.baseMesh.visible = true;
    slot.baseMesh.position.set(x, 0.045, z);
    slot.baseMesh.rotation.set(-Math.PI / 2, 0, yaw);
    slot.baseMesh.scale.set(width, length, 1);

    slot.glowMesh.visible = true;
    slot.glowMesh.position.set(x, 0.06, z);
    slot.glowMesh.rotation.set(-Math.PI / 2, 0, yaw);
    slot.glowMesh.scale.set(width * 0.72, length * 0.94, 1);

    if (kind === 'windGouge') {
      this.spawnDustCloud(x, 0.5, z, 3, 1.4, '#cbd5e1');
    } else if (kind === 'violetTrail') {
      this.spawnDustCloud(x, 0.5, z, 3, 1.5, '#3b0764');
      this.spawnEmbers(x, 0.45, z, 6, '#c084fc', 18);
    } else if (kind === 'emeraldTrail') {
      this.spawnDustCloud(x, 0.5, z, 3, 1.5, '#064e3b');
      this.spawnEmbers(x, 0.45, z, 6, '#34d399', 18);
    } else {
      this.spawnDustCloud(x, 0.5, z, 3, 1.2, '#334155');
      this.spawnEmbers(x, 0.4, z, 5, '#ff7a1a', 16);
    }
  }

  /**
   * Places a PERMANENT cracked-concrete & shattered-glass decal flush on a skyscraper face
   * and drops shimmering falling glass shards!
   */
  public spawnWallCrack(
    x: number,
    y: number,
    z: number,
    normalX: number,
    normalZ: number,
    radius = 5.4,
  ): void {
    const slot = this.nextDecal();
    slot.active = true;
    slot.kind = 'wallCrack';
    slot.x = x + normalX * 0.14;
    slot.y = Math.max(2.6, y);
    slot.z = z + normalZ * 0.14;
    slot.maxCool = 5.0;
    slot.coolTimer = 5.0;
    slot.smokeTimer = 6.5;
    slot.isVoid = false;

    slot.baseMat.map = this.textures.wallBase;
    slot.baseMat.opacity = 0.98;
    slot.baseMat.color.set('#ffffff');
    slot.baseMat.needsUpdate = true;

    slot.glowMat.map = this.textures.wallGlow;
    slot.glowMat.color.set('#f97316');
    slot.glowMat.opacity = 0.82;
    slot.glowMat.needsUpdate = true;

    const ry = Math.atan2(normalX, normalZ);
    const sz = radius * 2.35;
    slot.baseMesh.visible = true;
    slot.baseMesh.position.set(slot.x, slot.y, slot.z);
    slot.baseMesh.rotation.set(0, ry, 0);
    slot.baseMesh.scale.set(sz, sz, 1);

    slot.glowMesh.visible = true;
    slot.glowMesh.position.set(
      slot.x + normalX * 0.03,
      slot.y,
      slot.z + normalZ * 0.03,
    );
    slot.glowMesh.rotation.set(0, ry, 0);
    slot.glowMesh.scale.set(sz * 0.72, sz * 0.72, 1);

    // Permanently attach exposed jagged dark steel rebar rods & broken concrete ledges onto breached facade!
    const tanX = -normalZ;
    const tanZ = normalX;
    for (let r = 0; r < 6; r++) {
      const idx = this.rebarCursor;
      this.rebarCursor = (this.rebarCursor + 1) % MAX_REBARS;
      const offT = (r - 2.5) * (radius * 0.34);
      const offY = ((r % 3) - 1) * (radius * 0.36);
      _dmDummy.position.set(
        slot.x + tanX * offT + normalX * 0.38,
        slot.y + offY,
        slot.z + tanZ * offT + normalZ * 0.38,
      );
      _dmDummy.rotation.set(
        (Math.random() - 0.5) * 0.45,
        ry + (Math.random() - 0.5) * 0.4,
        (Math.random() - 0.5) * 0.4,
      );
      _dmDummy.scale.set(
        r % 2 === 0 ? 1.0 : 2.6,
        r % 2 === 0 ? 1.0 : 1.4,
        0.9 + Math.random() * 0.7,
      );
      _dmDummy.updateMatrix();
      this.rebarMesh.setMatrixAt(idx, _dmDummy.matrix);
    }
    this.rebarMesh.instanceMatrix.needsUpdate = true;

    // Rain down 26+ shattering reflective glass shards + 14 falling concrete blocks piling permanently on the sidewalk!
    this.spawnGlassShards(slot.x, slot.y, slot.z, normalX, normalZ, 28);
    this.spawnFlyingRubble(
      slot.x + normalX * 1.2,
      slot.y,
      slot.z + normalZ * 1.2,
      14,
      11,
    );
    this.spawnDustCloud(slot.x, slot.y, slot.z, 9, 2.0, '#94a3b8');
  }

  private nextBuildingSlab(): BuildingSlabSlot {
    const s = this.buildingSlabs[this.buildingSlabCursor];
    this.buildingSlabCursor = (this.buildingSlabCursor + 1) % MAX_BUILDING_SLABS;
    return s;
  }

  /** Demotes an evicted distant walkable slab into lightweight static visual rubble (zero collision cost!). */
  public spawnStaticRubbleBlock(
    x: number,
    y: number,
    z: number,
    rx: number,
    ry: number,
    rz: number,
    sx: number,
    sy: number,
    sz: number,
    color: string,
  ): void {
    const sl = this.nextBuildingSlab();
    sl.active = true;
    sl.settled = true;
    sl.matrixSynced = false;
    sl.x = x;
    sl.y = y;
    sl.z = z;
    sl.vx = sl.vy = sl.vz = 0;
    sl.rx = rx;
    sl.ry = ry;
    sl.rz = rz;
    sl.avx = sl.avy = sl.avz = 0;
    sl.sx = sx;
    sl.sy = sy;
    sl.sz = sz;
    sl.color = color;
  }

  /**
   * PARTIAL FLOOR-TIER BREACH: Bursts 22+ tumbling 3D concrete wall chunks, flashing reflective glass panels,
   * and thick billowing concrete dust clouds from the shattered floor tier!
   */
  public spawnTierBreach(
    bx: number,
    tierY: number,
    bz: number,
    bw: number,
    tierH: number,
    bd: number,
    pushDirX: number,
    pushDirZ: number,
    facadeColor = '#334155',
  ): void {
    const dirLen = Math.hypot(pushDirX, pushDirZ) || 1;
    const dx = pushDirX / dirLen;
    const dz = pushDirZ / dirLen;

    for (let i = 0; i < 14; i++) {
      const sl = this.nextBuildingSlab();
      const ang = (i / 14) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
      const rx = Math.cos(ang) * bw * 0.42;
      const rz = Math.sin(ang) * bd * 0.42;
      sl.active = true;
      sl.settled = false;
      sl.matrixSynced = false;
      sl.x = bx + rx;
      sl.y = Math.max(1.5, tierY + (Math.random() - 0.5) * tierH * 0.6);
      sl.z = bz + rz;
      const blastSpd = 10 + Math.random() * 14;
      sl.vx = Math.cos(ang) * blastSpd + dx * 12;
      sl.vy = 4 + Math.random() * 10;
      sl.vz = Math.sin(ang) * blastSpd + dz * 12;
      sl.rx = Math.random() * 6;
      sl.ry = Math.random() * 6;
      sl.rz = Math.random() * 6;
      sl.avx = (Math.random() - 0.5) * 9;
      sl.avy = (Math.random() - 0.5) * 9;
      sl.avz = (Math.random() - 0.5) * 9;
      sl.sx = 1.6 + Math.random() * 2.4;
      sl.sy = 0.7 + Math.random() * 1.4;
      sl.sz = 1.2 + Math.random() * 2.0;
      sl.color = i % 3 === 0 ? '#1e293b' : i % 3 === 1 ? facadeColor : '#64748b';
    }

    this.spawnFlyingRubble(bx + dx * bw * 0.45, tierY, bz + dz * bd * 0.45, 16, 18);
    this.spawnGlassShards(bx + dx * bw * 0.5, tierY, bz + dz * bd * 0.5, dx, dz, 30);
    this.spawnDustCloud(bx + dx * bw * 0.42, tierY, bz + dz * bd * 0.42, 14, 3.2, '#94a3b8');
  }

  /**
   * FULL SHATTERING BUILDING COLLAPSE (ZERO SINKING INTO GROUND!):
   * Fractures the skyscraper along diagonal break planes into 32 independent solid 3D building slabs,
   * broken floor chunks, dark steel girder beams, and glass shards with real gravity, outward topple & bounce!
   */
  public spawnBuildingShatterCollapse(
    bx: number,
    bz: number,
    bw: number,
    bh: number,
    bd: number,
    tiltDirX: number,
    tiltDirZ: number,
    facadeColor = '#334155',
  ): void {
    const tLen = Math.hypot(tiltDirX, tiltDirZ) || 1;
    const tx = tiltDirX / tLen;
    const tz = tiltDirZ / tLen;
    const count = 32;

    for (let i = 0; i < count; i++) {
      const sl = this.nextBuildingSlab();
      const frac = i / count;
      const hPos = 2.5 + frac * (bh - 3.5);
      const isGirder = i % 5 === 0;
      const ang = (i * 2.39996) % (Math.PI * 2);
      const radX = Math.cos(ang) * bw * (0.28 + (i % 3) * 0.1);
      const radZ = Math.sin(ang) * bd * (0.28 + ((i + 1) % 3) * 0.1);

      sl.active = true;
      sl.settled = false;
      sl.matrixSynced = false;
      sl.x = bx + radX;
      sl.y = hPos;
      sl.z = bz + radZ;

      const topplePush = 7 + frac * 18 + Math.random() * 6;
      const radialSpread = 4 + Math.random() * 8;
      sl.vx = tx * topplePush + Math.cos(ang) * radialSpread;
      sl.vy = 2.5 + frac * 6.5 + Math.random() * 4;
      sl.vz = tz * topplePush + Math.sin(ang) * radialSpread;

      sl.rx = (Math.random() - 0.5) * 0.8;
      sl.ry = (Math.random() - 0.5) * 0.8;
      sl.rz = (Math.random() - 0.5) * 0.8;
      sl.avx = (Math.random() - 0.5) * 4.5 + tz * 2.2;
      sl.avy = (Math.random() - 0.5) * 3.8;
      sl.avz = (Math.random() - 0.5) * 4.5 - tx * 2.2;

      if (isGirder) {
        sl.sx = 0.65;
        sl.sy = 6.5 + Math.random() * 4.5;
        sl.sz = 0.65;
        sl.color = '#141821';
      } else {
        sl.sx = Math.min(9.5, bw * (0.22 + Math.random() * 0.2));
        sl.sy = 2.2 + Math.random() * 3.2;
        sl.sz = Math.min(9.5, bd * (0.22 + Math.random() * 0.2));
        sl.color = i % 3 === 0 ? facadeColor : i % 3 === 1 ? '#475569' : '#263142';
      }
    }

    for (let h = 6; h < bh; h += Math.max(10, bh / 4)) {
      this.spawnGlassShards(bx, h, bz, tx, tz, 14);
      this.spawnDustCloud(bx + tx * 4, h * 0.45, bz + tz * 4, 6, 4.4, '#94a3b8');
    }
    this.spawnFlyingRubble(bx + tx * 6, 4.5, bz + tz * 6, 36, 24);
  }

  /**
   * MID-AIR STRUCTURAL SHEAR BURST: Erupts tumbling concrete slabs, flashing electrical sparks,
   * reflective glass curtains, and pressurized dust jets along a skyscraper's diagonal fracture seam.
   */
  public spawnCollapseSeamBurst(
    bx: number,
    seamY: number,
    bz: number,
    bw: number,
    bd: number,
    dirX: number,
    dirZ: number,
    facadeColor = '#334155',
  ): void {
    const len = Math.hypot(dirX, dirZ) || 1;
    const dx = dirX / len;
    const dz = dirZ / len;
    for (let i = 0; i < 12; i++) {
      const sl = this.nextBuildingSlab();
      const ang = (i / 12) * Math.PI * 2 + (Math.random() - 0.5) * 0.4;
      sl.active = true;
      sl.settled = false;
      sl.matrixSynced = false;
      sl.x = bx + Math.cos(ang) * bw * 0.42;
      sl.y = Math.max(2.2, seamY + (Math.random() - 0.5) * 3.8);
      sl.z = bz + Math.sin(ang) * bd * 0.42;
      const spd = 8 + Math.random() * 14;
      sl.vx = Math.cos(ang) * spd + dx * 10;
      sl.vy = 2 + Math.random() * 9;
      sl.vz = Math.sin(ang) * spd + dz * 10;
      sl.rx = Math.random() * 6;
      sl.ry = Math.random() * 6;
      sl.rz = Math.random() * 6;
      sl.avx = (Math.random() - 0.5) * 7.5;
      sl.avy = (Math.random() - 0.5) * 7.5;
      sl.avz = (Math.random() - 0.5) * 7.5;
      const isBeam = i % 4 === 0;
      sl.sx = isBeam ? 0.55 : 1.8 + Math.random() * 2.6;
      sl.sy = isBeam ? 5.2 + Math.random() * 3.4 : 0.8 + Math.random() * 1.5;
      sl.sz = isBeam ? 0.55 : 1.4 + Math.random() * 2.2;
      sl.color = isBeam ? '#141821' : i % 2 === 0 ? facadeColor : '#64748b';
    }
    this.spawnGlassShards(bx + dx * bw * 0.45, seamY, bz + dz * bd * 0.45, dx, dz, 26);
    this.spawnEmbers(bx + dx * bw * 0.35, seamY, bz + dz * bd * 0.35, 18, '#fbbf24', 24);
    this.spawnDustCloud(bx, seamY, bz, 12, 3.8, '#cbd5e1', dx * 4.5, dz * 4.5);
  }

  /**
   * PYROCLASTIC GROUND DUST WAVE: Sweeping 360° ground-hugging concrete dust surge that rolls
   * outward across the street when a collapsing skyscraper slams into the asphalt!
   */
  public spawnPyroclasticDustWave(
    x: number,
    z: number,
    radius = 16,
    dirX = 1,
    dirZ = 0,
  ): void {
    const len = Math.hypot(dirX, dirZ) || 1;
    const dx = dirX / len;
    const dz = dirZ / len;
    const count = 26;
    let spawned = 0;
    for (let i = 0; i < this.dustPuffs.length && spawned < count; i++) {
      const p = this.dustPuffs[i];
      if (p.active) continue;
      const ang = (spawned / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
      const outX = Math.cos(ang);
      const outZ = Math.sin(ang);
      const forwardBoost = Math.max(0, outX * dx + outZ * dz) * 10;
      const spd = 11 + Math.random() * 9 + forwardBoost;
      p.active = true;
      p.x = x + outX * (radius * 0.28 + Math.random() * 2.8);
      p.y = 1.0 + Math.random() * 2.4;
      p.z = z + outZ * (radius * 0.28 + Math.random() * 2.8);
      p.vx = outX * spd + dx * 4.5;
      p.vy = 1.2 + Math.random() * 2.8;
      p.vz = outZ * spd + dz * 4.5;
      p.startSize = 3.2 + Math.random() * 2.2;
      p.endSize = 9.5 + Math.random() * 5.2;
      p.maxLife = 3.6 + Math.random() * 2.0;
      p.life = p.maxLife;
      p.color = spawned % 3 === 0 ? '#64748b' : spawned % 3 === 1 ? '#94a3b8' : '#cbd5e1';
      spawned++;
    }
  }

  /** Spawns physical jagged asphalt/concrete rubble chunks that fly, bounce, tumble & settle permanently. */
  public spawnFlyingRubble(
    x: number,
    y: number,
    z: number,
    count = 14,
    power = 16,
  ): void {
    for (let i = 0; i < count; i++) {
      const d = this.nextDebris();
      const ang = Math.random() * Math.PI * 2;
      const spd = (0.35 + Math.random() * 0.75) * power;
      d.active = true;
      d.settled = false;
      d.matrixSynced = false;
      d.isRimSlab = false;
      d.x = x + Math.cos(ang) * (0.4 + Math.random() * 1.4);
      d.y = Math.max(0.35, y + Math.random() * 0.6);
      d.z = z + Math.sin(ang) * (0.4 + Math.random() * 1.4);
      d.vx = Math.cos(ang) * spd;
      d.vy = 8 + Math.random() * (power * 0.75);
      d.vz = Math.sin(ang) * spd;
      d.rx = Math.random() * 6;
      d.ry = Math.random() * 6;
      d.rz = Math.random() * 6;
      d.avx = (Math.random() - 0.5) * 14;
      d.avy = (Math.random() - 0.5) * 14;
      d.avz = (Math.random() - 0.5) * 14;
      const s = 0.48 + Math.random() * 0.86;
      d.sx = s * (0.85 + Math.random() * 0.65);
      d.sy = s * (0.48 + Math.random() * 0.58);
      d.sz = s * (0.82 + Math.random() * 0.65);
      d.color = REALISTIC_ROCK_PALETTE[i % REALISTIC_ROCK_PALETTE.length];
    }
  }

  /** Pulls loose settled/flying rubble inward toward a swirling vortex (Kaze Q). */
  public pullRubbleInward(x: number, z: number, radius: number, dt: number): void {
    for (let i = 0; i < this.debris.length; i++) {
      const d = this.debris[i];
      if (!d.active || d.isRimSlab) continue;
      const dx = x - d.x;
      const dz = z - d.z;
      const dist = Math.hypot(dx, dz);
      if (dist < radius && dist > 1.0) {
        d.settled = false;
        d.matrixSynced = false;
        d.vx += ((dx / dist) * 42 - (dz / dist) * 18) * dt;
        d.vz += ((dz / dist) * 42 + (dx / dist) * 18) * dt;
        d.vy = Math.max(d.vy, 5 + (1 - dist / radius) * 8);
      }
    }
  }

  /** Physical Shockwave Pressure: kicks already-settled road rubble back into the air outward! */
  public pushRubbleOutward(x: number, z: number, radius: number, power = 18): void {
    for (let i = 0; i < this.debris.length; i++) {
      const d = this.debris[i];
      if (!d.active || d.isRimSlab) continue;
      const dx = d.x - x;
      const dz = d.z - z;
      const dist = Math.hypot(dx, dz);
      if (dist < radius && dist > 0.25) {
        const falloff = 1 - dist / radius;
        d.settled = false;
        d.matrixSynced = false;
        d.vx += (dx / dist) * power * falloff;
        d.vz += (dz / dist) * power * falloff;
        d.vy = Math.max(d.vy, 6 + power * 0.55 * falloff);
        d.avx = (Math.random() - 0.5) * 14;
        d.avy = (Math.random() - 0.5) * 14;
      }
    }
  }

  /** Paints dark boot-skid marks onto the asphalt when villains slide back from heavy hits! */
  public spawnSkidMark(x: number, z: number, yaw: number, length = 4.6): void {
    const slot = this.nextDecal();
    slot.active = true;
    slot.kind = 'skidMark';
    slot.x = x;
    slot.y = 0.036;
    slot.z = z;
    slot.maxCool = 0.1;
    slot.coolTimer = 0;
    slot.smokeTimer = 0;
    slot.isVoid = false;

    slot.baseMat.map = this.textures.skidBase;
    slot.baseMat.opacity = 0.78;
    slot.baseMat.color.set('#ffffff');
    slot.baseMat.needsUpdate = true;

    slot.baseMesh.visible = true;
    slot.baseMesh.position.set(x, 0.036, z);
    slot.baseMesh.rotation.set(-Math.PI / 2, 0, yaw);
    slot.baseMesh.scale.set(2.2, length, 1);
    slot.glowMesh.visible = false;
    this.spawnDustCloud(x, 0.25, z, 2, 0.85, '#94a3b8');
  }

  /** Expanding soft cloudy concrete dust plumes & blast smoke that drift & linger for 3-5 seconds! */
  public spawnDustCloud(
    x: number,
    y: number,
    z: number,
    count = 6,
    scale = 1.4,
    color = '#94a3b8',
    driftVx = 0.9,
    driftVz = 0.4,
  ): void {
    let spawned = 0;
    for (let i = 0; i < this.dustPuffs.length && spawned < count; i++) {
      const p = this.dustPuffs[i];
      if (p.active) continue;
      const ang = Math.random() * Math.PI * 2;
      const spread = (0.5 + Math.random() * 1.1) * scale;
      p.active = true;
      p.x = x + Math.cos(ang) * spread;
      p.y = Math.max(0.35, y + Math.random() * 0.6);
      p.z = z + Math.sin(ang) * spread;
      p.vx = driftVx + Math.cos(ang) * (2.6 + Math.random() * 4.2);
      p.vy = 1.4 + Math.random() * 2.2;
      p.vz = driftVz + Math.sin(ang) * (2.6 + Math.random() * 4.2);
      p.startSize = scale * (0.48 + Math.random() * 0.35);
      p.endSize = scale * (2.15 + Math.random() * 1.25);
      p.maxLife = 2.8 + Math.random() * 2.0; // Lingers realistically for ~3-5s!
      p.life = p.maxLife;
      p.color = color;
      spawned++;
    }
  }

  /** Bouncing hot spark/ember streaks that ricochet off the asphalt! */
  public spawnEmbers(
    x: number,
    y: number,
    z: number,
    count = 10,
    color = '#fbbf24',
    speed = 22,
  ): void {
    let spawned = 0;
    for (let i = 0; i < this.embers.length && spawned < count; i++) {
      const e = this.embers[i];
      if (e.active) continue;
      const ang = Math.random() * Math.PI * 2;
      const spd = speed * (0.4 + Math.random() * 0.8);
      e.active = true;
      e.x = x;
      e.y = Math.max(0.25, y);
      e.z = z;
      e.vx = Math.cos(ang) * spd;
      e.vy = 6 + Math.random() * (speed * 0.65);
      e.vz = Math.sin(ang) * spd;
      e.len = 0.65 + Math.random() * 1.1;
      e.maxLife = 0.45 + Math.random() * 0.55;
      e.life = e.maxLife;
      e.color = color;
      spawned++;
    }
  }

  /** Pressurized white-blue water geyser jet particles for smashed fire hydrants. */
  public spawnWaterJet(x: number, z: number, count = 4): void {
    let spawned = 0;
    for (let i = 0; i < this.waterDrops.length && spawned < count; i++) {
      const w = this.waterDrops[i];
      if (w.active) continue;
      const ang = Math.random() * Math.PI * 2;
      const spread = Math.random() * 1.9;
      w.active = true;
      w.x = x + (Math.random() - 0.5) * 0.25;
      w.y = 0.6;
      w.z = z + (Math.random() - 0.5) * 0.25;
      w.vx = Math.cos(ang) * spread;
      w.vy = 17 + Math.random() * 6;
      w.vz = Math.sin(ang) * spread;
      w.maxLife = 0.95 + Math.random() * 0.45;
      w.life = w.maxLife;
      spawned++;
    }
  }

  /** Falling reflective glass shards when a building facade is smashed. */
  public spawnGlassShards(
    x: number,
    y: number,
    z: number,
    normalX: number,
    normalZ: number,
    count = 26,
  ): void {
    for (let s = 0; s < count; s++) {
      const g = this.glassShards[this.glassCursor];
      this.glassCursor = (this.glassCursor + 1) % MAX_GLASS_SHARDS;
      g.active = true;
      g.settled = false;
      g.matrixSynced = false;
      g.x = x + (Math.random() - 0.5) * 4.0;
      g.y = y + (Math.random() - 0.5) * 3.6;
      g.z = z + (Math.random() - 0.5) * 4.0;
      g.vx = normalX * (4 + Math.random() * 9) + (Math.random() - 0.5) * 6;
      g.vy = 2 + Math.random() * 6.5;
      g.vz = normalZ * (4 + Math.random() * 9) + (Math.random() - 0.5) * 6;
      g.rx = Math.random() * 6;
      g.ry = Math.random() * 6;
      g.rz = Math.random() * 6;
    }
  }

  /** Gravity-lift effect: lifts 10-15 loose pebbles swirling upward around hero's feet! */
  public spawnGravityLiftPebbles(cx: number, cy: number, cz: number, count = 4): void {
    let spawned = 0;
    for (let i = 0; i < this.gravityPebbles.length && spawned < count; i++) {
      const p = this.gravityPebbles[i];
      if (p.active) continue;
      p.active = true;
      p.orbitAng = Math.random() * Math.PI * 2;
      p.orbitRad = 1.4 + Math.random() * 3.2;
      p.x = cx;
      p.y = Math.max(0.15, cy + Math.random() * 0.35);
      p.z = cz;
      p.riseSpeed = 3.2 + Math.random() * 3.5;
      p.size = 0.65 + Math.random() * 0.95;
      p.maxLife = 0.65 + Math.random() * 0.35;
      p.life = p.maxLife;
      spawned++;
    }
  }

  /** Soft rising translucent white rain-to-steam cloud when superheated moves or fires touch wet streets! */
  public spawnRainSteam(
    x: number,
    y: number,
    z: number,
    count = 5,
    scale = 1.6,
  ): void {
    this.spawnDustCloud(x, Math.max(0.25, y), z, count, scale, '#f1f5f9', 0.45, 0.2);
  }

  /** Synchronized low-altitude radial ring of wet puddle spray droplets + fine concrete dust skimming outward across wet asphalt! */
  public spawnGroundCouplingSpray(
    x: number,
    z: number,
    radius = 6.5,
    count = 14,
  ): void {
    let spawned = 0;
    for (let i = 0; i < this.waterDrops.length && spawned < count; i++) {
      const w = this.waterDrops[i];
      if (w.active) continue;
      const ang = (spawned / Math.max(1, count)) * Math.PI * 2 + (Math.random() - 0.5) * 0.22;
      const spd = Math.max(6, radius * 1.45) * (0.75 + Math.random() * 0.45);
      w.active = true;
      w.x = x + Math.cos(ang) * 1.2;
      w.y = 0.25 + Math.random() * 0.25;
      w.z = z + Math.sin(ang) * 1.2;
      w.vx = Math.cos(ang) * spd;
      w.vy = 2.6 + Math.random() * 3.8;
      w.vz = Math.sin(ang) * spd;
      w.maxLife = 0.52 + Math.random() * 0.28;
      w.life = w.maxLife;
      spawned++;
    }
    this.spawnDustCloud(x, 0.28, z, Math.min(6, Math.max(3, Math.round(radius * 0.5))), Math.min(2.2, radius * 0.22), '#cbd5e1', 0, 0);
  }

  /** Advances all cooling trenches, bouncing rubble, dust clouds, embers, water, glass & pebbles. */
  public update(dt: number, heroX: number, heroZ: number, camX = heroX, camZ = heroZ + 12): void {
    // 1. Update cooling glow & lingering steam/smoke/electric arcs on persistent decals
    for (let i = 0; i < this.decals.length; i++) {
      const d = this.decals[i];
      if (!d.active) continue;
      if (d.coolTimer > 0) {
        d.coolTimer = Math.max(0, d.coolTimer - dt);
        const ratio = d.coolTimer / Math.max(0.1, d.maxCool);
        d.glowMat.opacity = ratio * ratio * 0.94;
        // Smooth thermal cooling gradient: bright orange-white -> deep molten orange -> charred dark ember over 6s!
        if (!d.isVoid && (d.kind === 'scorchTrench' || d.kind === 'fieryCrater')) {
          if (ratio > 0.62) {
            d.glowMat.color.set('#fff3d1');
          } else if (ratio > 0.28) {
            d.glowMat.color.set('#ff6a1a');
          } else {
            d.glowMat.color.set('#991b1b');
          }
        }
        if (d.coolTimer <= 0) {
          d.glowMesh.visible = false;
        }
      }
      if (d.smokeTimer > 0) {
        d.smokeTimer -= dt;
        if (Math.random() < dt * 2.4) {
          if (d.isVoid) {
            this.spawnEmbers(d.x, 0.35, d.z, 2, '#c084fc', 12);
            this.spawnRainSteam(d.x, 0.3, d.z, 1, 0.9);
          } else {
            // Rain-to-steam interaction on hot craters & molten laser scorch decals!
            this.spawnDustCloud(
              d.x,
              0.34,
              d.z,
              1,
              0.92,
              d.coolTimer > 1.5 ? '#f1f5f9' : '#475569',
            );
            if (Math.random() < 0.55) {
              this.spawnEmbers(d.x, 0.25, d.z, 1, '#f97316', 9);
            }
          }
        }
      }
    }

    // 2. Update 2,000-Capacity Permanent 3D Rubble Chunks & Crater Rim Slabs (Zero CPU cost once settled!)
    let debrisDirty = false;
    for (let i = 0; i < this.debris.length; i++) {
      const d = this.debris[i];
      if (!d.active) continue;
      if (d.settled && d.matrixSynced) continue;
      if (!d.settled) {
        d.vy -= 30 * dt;
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        d.z += d.vz * dt;
        d.rx += d.avx * dt;
        d.ry += d.avy * dt;
        d.rz += d.avz * dt;
        const floorY = d.sy * 0.35;
        if (d.y <= floorY) {
          d.y = floorY;
          if (Math.abs(d.vy) > 3.5) {
            d.vy = -d.vy * 0.32;
            d.vx *= 0.62;
            d.vz *= 0.62;
            d.avx *= 0.55;
            d.avy *= 0.55;
            d.avz *= 0.55;
          } else {
            d.vy = 0;
            d.vx *= 0.72;
            d.vz *= 0.72;
            if (d.vx * d.vx + d.vy * d.vy + d.vz * d.vz < 0.01) {
              d.settled = true;
              d.vx = d.vy = d.vz = 0;
            }
          }
        }
      }
      _dmDummy.position.set(d.x, d.y, d.z);
      _dmDummy.rotation.set(d.rx, d.ry, d.rz);
      _dmDummy.scale.set(d.sx, d.sy, d.sz);
      _dmDummy.updateMatrix();
      this.debrisMesh.setMatrixAt(i, _dmDummy.matrix);
      _dmColor.set(d.color);
      this.debrisMesh.setColorAt(i, _dmColor);
      if (d.settled) d.matrixSynced = true;
      debrisDirty = true;
    }
    if (debrisDirty) {
      this.debrisMesh.instanceMatrix.needsUpdate = true;
      if (this.debrisMesh.instanceColor) {
        this.debrisMesh.instanceColor.needsUpdate = true;
      }
    }

    // 3. Update Expanding Volumetric Dust Clouds & Dark Smoke Plumes (only uploads GPU matrices when active!)
    let dustDirty = false;
    for (let i = 0; i < this.dustPuffs.length; i++) {
      const p = this.dustPuffs[i];
      if (!p.active) continue;
      dustDirty = true;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        _dmDummy.position.set(0, -999, 0);
        _dmDummy.scale.set(0, 0, 0);
        _dmDummy.updateMatrix();
        this.dustMesh.setMatrixAt(i, _dmDummy.matrix);
        continue;
      }
      const prog = 1 - p.life / p.maxLife;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.vx *= 0.96;
      p.vz *= 0.96;
      const sc =
        THREE.MathUtils.lerp(p.startSize, p.endSize, Math.sqrt(prog)) *
        (prog > 0.72 ? (1 - prog) / 0.28 : 1);
      const faceYaw = Math.atan2(camX - p.x, camZ - p.z);
      _dmDummy.position.set(p.x, p.y, p.z);
      _dmDummy.rotation.set(0, faceYaw, prog * 1.35 + i * 0.4);
      _dmDummy.scale.set(sc * 1.65, sc * 1.55, 1);
      _dmDummy.updateMatrix();
      this.dustMesh.setMatrixAt(i, _dmDummy.matrix);
      _dmColor.set(p.color);
      this.dustMesh.setColorAt(i, _dmColor);
    }
    if (dustDirty) {
      this.dustMesh.instanceMatrix.needsUpdate = true;
      if (this.dustMesh.instanceColor) this.dustMesh.instanceColor.needsUpdate = true;
    }

    // 4. Update Bouncing Hot Embers & Electric Sparks (only uploads GPU matrices when active!)
    let emberDirty = false;
    for (let i = 0; i < this.embers.length; i++) {
      const e = this.embers[i];
      if (!e.active) continue;
      emberDirty = true;
      e.life -= dt;
      if (e.life <= 0) {
        e.active = false;
        _dmDummy.position.set(0, -999, 0);
        _dmDummy.scale.set(0, 0, 0);
        _dmDummy.updateMatrix();
        this.emberMesh.setMatrixAt(i, _dmDummy.matrix);
        continue;
      }
      e.vy -= 28 * dt;
      e.x += e.vx * dt;
      e.y += e.vy * dt;
      e.z += e.vz * dt;
      if (e.y <= 0.12) {
        e.y = 0.12;
        e.vy = Math.abs(e.vy) * 0.48;
        e.vx *= 0.75;
        e.vz *= 0.75;
      }
      const ratio = e.life / e.maxLife;
      _dmDummy.position.set(e.x, e.y, e.z);
      _dmVec.set(e.vx, e.vy, e.vz);
      if (_dmVec.lengthSq() > 0.01) {
        _dmQuat.setFromUnitVectors(_dmUp, _dmVec.normalize());
        _dmDummy.quaternion.copy(_dmQuat);
      }
      _dmDummy.scale.set(0.32 * ratio, e.len * (0.65 + ratio * 0.9), 1);
      _dmDummy.updateMatrix();
      this.emberMesh.setMatrixAt(i, _dmDummy.matrix);
      if (ratio > 0.72) {
        _dmColor.set('#fffbeb');
      } else if (ratio > 0.35) {
        _dmColor.set(e.color);
      } else {
        _dmColor.set('#dc2626');
      }
      this.emberMesh.setColorAt(i, _dmColor);
    }
    if (emberDirty) {
      this.emberMesh.instanceMatrix.needsUpdate = true;
      if (this.emberMesh.instanceColor) {
        this.emberMesh.instanceColor.needsUpdate = true;
      }
    }

    // 5. Update Pressurized Fire Hydrant Water Drops (only uploads GPU matrices when active!)
    let waterDirty = false;
    for (let i = 0; i < this.waterDrops.length; i++) {
      const w = this.waterDrops[i];
      if (!w.active) continue;
      waterDirty = true;
      w.life -= dt;
      if (w.life <= 0 || w.y < 0.05) {
        w.active = false;
        _dmDummy.position.set(0, -999, 0);
        _dmDummy.scale.set(0, 0, 0);
        _dmDummy.updateMatrix();
        this.waterMesh.setMatrixAt(i, _dmDummy.matrix);
        continue;
      }
      w.vy -= 24 * dt;
      w.x += w.vx * dt;
      w.y += w.vy * dt;
      w.z += w.vz * dt;
      const sc = 0.65 + (1 - w.life / w.maxLife) * 1.1;
      _dmDummy.position.set(w.x, w.y, w.z);
      _dmDummy.rotation.set(0, 0, 0);
      _dmDummy.scale.set(sc, sc * 1.4, sc);
      _dmDummy.updateMatrix();
      this.waterMesh.setMatrixAt(i, _dmDummy.matrix);
    }
    if (waterDirty) {
      this.waterMesh.instanceMatrix.needsUpdate = true;
    }

    // 6. Update Permanent Shattered Skyscraper Glass Shards (pile up permanently on sidewalks!)
    let glassDirty = false;
    for (let i = 0; i < this.glassShards.length; i++) {
      const g = this.glassShards[i];
      if (!g.active) continue;
      if (g.settled && g.matrixSynced) continue;
      if (!g.settled) {
        g.vy -= 26 * dt;
        g.x += g.vx * dt;
        g.y += g.vy * dt;
        g.z += g.vz * dt;
        g.rx += 9 * dt;
        g.ry += 11 * dt;
        if (g.y <= 0.24) {
          g.y = 0.24;
          if (Math.abs(g.vy) > 4.0) {
            g.vy = -g.vy * 0.25;
            g.vx *= 0.55;
            g.vz *= 0.55;
          } else {
            g.vy = g.vx = g.vz = 0;
            g.rx = Math.PI / 2 + (Math.random() - 0.5) * 0.25;
            g.settled = true;
          }
        }
      }
      _dmDummy.position.set(g.x, g.y, g.z);
      _dmDummy.rotation.set(g.rx, g.ry, g.rz);
      _dmDummy.scale.set(1, 1, 1);
      _dmDummy.updateMatrix();
      this.glassMesh.setMatrixAt(i, _dmDummy.matrix);
      if (g.settled) g.matrixSynced = true;
      glassDirty = true;
    }
    if (glassDirty) {
      this.glassMesh.instanceMatrix.needsUpdate = true;
    }

    // 6c. Update Sparking Severed Conduits & Rising Pit Smoke inside Sunken 3D Road Holes!
    for (let i = 0; i < this.conduitPits.length; i++) {
      const cp = this.conduitPits[i];
      if (!cp.active) continue;
      cp.sparkCd -= dt;
      if (cp.sparkCd <= 0) {
        cp.sparkCd = 0.55 + Math.random() * 1.1;
        this.spawnEmbers(
          cp.x + (Math.random() - 0.5) * cp.radius * 0.9,
          0.12,
          cp.z + (Math.random() - 0.5) * cp.radius * 0.9,
          3,
          Math.random() > 0.45 ? '#38bdf8' : '#fb923c',
          12,
        );
      }
      if (cp.smokeTimer > 0) {
        cp.smokeTimer -= dt;
        if (Math.random() < dt * 1.4) {
          this.spawnDustCloud(cp.x, 0.2, cp.z, 1, Math.min(2.2, cp.radius * 0.35), '#64748b');
        }
      }
    }

    // 6d. Update Solid Independent 3D Building Slabs & Girder Beams (Real Gravity, Tumble & Street Bounce!)
    let slabDirty = false;
    for (let i = 0; i < this.buildingSlabs.length; i++) {
      const sl = this.buildingSlabs[i];
      if (!sl.active) continue;
      if (sl.settled && sl.matrixSynced) continue;
      if (!sl.settled) {
        sl.vy -= 34 * dt;
        sl.x += sl.vx * dt;
        sl.y += sl.vy * dt;
        sl.z += sl.vz * dt;
        sl.rx += sl.avx * dt;
        sl.ry += sl.avy * dt;
        sl.rz += sl.avz * dt;
        const floorY = Math.min(sl.sx, sl.sy, sl.sz) * 0.46;
        if (sl.y <= floorY) {
          sl.y = floorY;
          if (Math.abs(sl.vy) > 5.0) {
            if (Math.abs(sl.vy) > 12) {
              this.spawnDustCloud(sl.x, 0.6, sl.z, 2, 2.2, '#94a3b8');
            }
            sl.vy = -sl.vy * 0.24;
            sl.vx *= 0.58;
            sl.vz *= 0.58;
            sl.avx *= 0.45;
            sl.avy *= 0.45;
            sl.avz *= 0.45;
          } else {
            sl.vy = 0;
            sl.vx *= 0.68;
            sl.vz *= 0.68;
            sl.avx *= 0.6;
            sl.avy *= 0.6;
            sl.avz *= 0.6;
            if (sl.vx * sl.vx + sl.vy * sl.vy + sl.vz * sl.vz < 0.01) {
              sl.settled = true;
              sl.vx = sl.vy = sl.vz = 0;
              sl.avx = sl.avy = sl.avz = 0;
            }
          }
        }
      }
      _dmDummy.position.set(sl.x, sl.y, sl.z);
      _dmDummy.rotation.set(sl.rx, sl.ry, sl.rz);
      _dmDummy.scale.set(sl.sx, sl.sy, sl.sz);
      _dmDummy.updateMatrix();
      this.buildingSlabMesh.setMatrixAt(i, _dmDummy.matrix);
      _dmColor.set(sl.color);
      this.buildingSlabMesh.setColorAt(i, _dmColor);
      if (sl.settled) sl.matrixSynced = true;
      slabDirty = true;
    }
    if (slabDirty) {
      this.buildingSlabMesh.instanceMatrix.needsUpdate = true;
      if (this.buildingSlabMesh.instanceColor) {
        this.buildingSlabMesh.instanceColor.needsUpdate = true;
      }
    }

    // 7. Update Swirling Gravity-Lift Pebbles (only uploads GPU matrices when active!)
    let pebDirty = false;
    for (let i = 0; i < this.gravityPebbles.length; i++) {
      const p = this.gravityPebbles[i];
      if (!p.active) continue;
      pebDirty = true;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        _dmDummy.position.set(0, -999, 0);
        _dmDummy.scale.set(0, 0, 0);
        _dmDummy.updateMatrix();
        this.pebbleMesh.setMatrixAt(i, _dmDummy.matrix);
        continue;
      }
      p.orbitAng += 6.5 * dt;
      p.orbitRad = Math.max(0.8, p.orbitRad - 1.4 * dt);
      p.y += p.riseSpeed * dt;
      const px = heroX + Math.cos(p.orbitAng) * p.orbitRad;
      const pz = heroZ + Math.sin(p.orbitAng) * p.orbitRad;
      const sc = p.size * Math.min(1, (p.life / p.maxLife) * 2);
      _dmDummy.position.set(px, p.y, pz);
      _dmDummy.rotation.set(p.orbitAng * 2, p.orbitAng * 3, 0);
      _dmDummy.scale.set(sc, sc * 0.75, sc);
      _dmDummy.updateMatrix();
      this.pebbleMesh.setMatrixAt(i, _dmDummy.matrix);
    }
    if (pebDirty) {
      this.pebbleMesh.instanceMatrix.needsUpdate = true;
    }
  }

  /** Clears all persistent craters, scorch trenches, rubble slabs, and particles (Sandbox Reset). */
  public reset(): void {
    this.decalCursor = 0;
    this.debrisCursor = 0;
    this.glassCursor = 0;
    this.rebarCursor = 0;
    this.conduitCursor = 0;
    this.buildingSlabCursor = 0;
    resetRoadCarves();
    for (let i = 0; i < this.decals.length; i++) {
      const d = this.decals[i];
      d.active = false;
      d.coolTimer = 0;
      d.smokeTimer = 0;
      d.baseMesh.visible = false;
      d.glowMesh.visible = false;
    }
    _dmDummy.position.set(0, -999, 0);
    _dmDummy.scale.set(0.001, 0.001, 0.001);
    _dmDummy.updateMatrix();
    for (let i = 0; i < this.debris.length; i++) {
      this.debris[i].active = false;
      this.debris[i].settled = false;
      this.debris[i].matrixSynced = true;
      this.debrisMesh.setMatrixAt(i, _dmDummy.matrix);
    }
    this.debrisMesh.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < this.glassShards.length; i++) {
      this.glassShards[i].active = false;
      this.glassShards[i].settled = false;
      this.glassShards[i].matrixSynced = true;
      this.glassMesh.setMatrixAt(i, _dmDummy.matrix);
    }
    this.glassMesh.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < MAX_REBARS; i++) {
      this.rebarMesh.setMatrixAt(i, _dmDummy.matrix);
    }
    this.rebarMesh.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < MAX_CONDUITS; i++) {
      this.conduitPits[i].active = false;
      this.pitWallMesh.setMatrixAt(i, _dmDummy.matrix);
      this.conduitPipeMesh.setMatrixAt(i * 2, _dmDummy.matrix);
      this.conduitPipeMesh.setMatrixAt(i * 2 + 1, _dmDummy.matrix);
    }
    this.pitWallMesh.instanceMatrix.needsUpdate = true;
    this.conduitPipeMesh.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < MAX_BUILDING_SLABS; i++) {
      this.buildingSlabs[i].active = false;
      this.buildingSlabs[i].settled = false;
      this.buildingSlabs[i].matrixSynced = true;
      this.buildingSlabMesh.setMatrixAt(i, _dmDummy.matrix);
    }
    this.buildingSlabMesh.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < this.dustPuffs.length; i++) {
      this.dustPuffs[i].active = false;
      this.dustMesh.setMatrixAt(i, _dmDummy.matrix);
    }
    this.dustMesh.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < this.embers.length; i++) {
      this.embers[i].active = false;
      this.emberMesh.setMatrixAt(i, _dmDummy.matrix);
    }
    this.emberMesh.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < this.waterDrops.length; i++) {
      this.waterDrops[i].active = false;
      this.waterMesh.setMatrixAt(i, _dmDummy.matrix);
    }
    this.waterMesh.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < this.gravityPebbles.length; i++) {
      this.gravityPebbles[i].active = false;
      this.pebbleMesh.setMatrixAt(i, _dmDummy.matrix);
    }
    this.pebbleMesh.instanceMatrix.needsUpdate = true;
  }

  public dispose(): void {
    this.sharedPlaneGeo.dispose();
    Object.values(this.textures).forEach((t) => t.dispose());
    this.decals.forEach((d) => {
      d.baseMat.dispose();
      d.glowMat.dispose();
    });
    (this.debrisMesh.material as THREE.Material).dispose();
    (this.dustMesh.material as THREE.Material).dispose();
    (this.emberMesh.material as THREE.Material).dispose();
    this.waterMesh.geometry.dispose();
    (this.waterMesh.material as THREE.Material).dispose();
    this.glassMesh.geometry.dispose();
    (this.glassMesh.material as THREE.Material).dispose();
    this.rebarMesh.geometry.dispose();
    (this.rebarMesh.material as THREE.Material).dispose();
    this.pitWallMesh.geometry.dispose();
    (this.pitWallMesh.material as THREE.Material).dispose();
    this.conduitPipeMesh.geometry.dispose();
    (this.conduitPipeMesh.material as THREE.Material).dispose();
    (this.buildingSlabMesh.material as THREE.Material).dispose();
    (this.pebbleMesh.material as THREE.Material).dispose();
  }
}
