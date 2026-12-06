import * as THREE from 'three';
import {AssetCache} from './AssetCache';

const MAX_BEAMS = 5; // 0: Hero beam (Solaris/Kaze), 1-2: Titan-X Twin Lasers, 3-4: Titan-X Dual Sweep Beams
const RINGS_PER_BEAM = 9; // 9 pooled expanding energy rings racing forward along beam axis!
const RIBBON_TURNS = 4.5;
const RIBBON_SEGS = 28;

interface BeamSlot {
  activeThisFrame: boolean;
  group: THREE.Group;
  coreMesh: THREE.Mesh;
  sheathMesh: THREE.Mesh;
  sheathMat: THREE.ShaderMaterial;
  ribbon1: THREE.Mesh;
  ribbon2: THREE.Mesh;
  ribbonMat: THREE.MeshBasicMaterial;
  rings: THREE.Mesh[];
  ringMat: THREE.MeshBasicMaterial;
  muzzleFlare: THREE.Mesh;
  contactFlare: THREE.Mesh;
  muzzleMat: THREE.MeshBasicMaterial;
  contactMat: THREE.MeshBasicMaterial;
  color: THREE.Color;
}

function createCorkscrewRibbonGeometry(phaseOffset: number): THREE.TubeGeometry {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= RIBBON_SEGS; i++) {
    const f = i / RIBBON_SEGS;
    const ang = f * Math.PI * 2 * RIBBON_TURNS + phaseOffset;
    const rad = 1.28;
    // Unit-length beam along +Y from -0.5 to +0.5
    pts.push(new THREE.Vector3(Math.cos(ang) * rad, f - 0.5, Math.sin(ang) * rad));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  return new THREE.TubeGeometry(curve, RIBBON_SEGS * 2, 0.095, 5, false);
}

/**
 * Pooled 3-Layer Volumetric Laser & Energy Beam System (`VolumetricBeamPool`):
 * - Pre-allocates 5 complete beam rigs at startup (ZERO runtime allocations!)
 * - Layer 1 (Core): Intense pure-white incandescent inner cylinder (`AdditiveBlending`, subtle rapid radius pulse)
 * - Layer 2 (Animated Plasma Sheath): Outer transparent cylinder using UV-scrolling procedural noise ShaderMaterial
 * - Layer 3 (Kinetic Containment): 9 pooled bright expanding energy rings + twin spiraling corkscrew light ribbons racing forward
 * - Emitter & Contact Points: Camera-facing additive star-shaped lens-flare billboards at both muzzle & impact tip!
 */
export class VolumetricBeamPool {
  public readonly rootGroup = new THREE.Group();
  private readonly slots: BeamSlot[] = [];

  private readonly coreGeo = new THREE.CylinderGeometry(1, 1, 1, 12, 1, true);
  private readonly sheathGeo = new THREE.CylinderGeometry(1, 1, 1, 16, 1, true);
  private readonly ringGeo = new THREE.TorusGeometry(1.0, 0.11, 6, 20);
  private readonly ribbonGeo1 = createCorkscrewRibbonGeometry(0);
  private readonly ribbonGeo2 = createCorkscrewRibbonGeometry(Math.PI);

  private readonly _start = new THREE.Vector3();
  private readonly _end = new THREE.Vector3();
  private readonly _dir = new THREE.Vector3();
  private readonly _up = new THREE.Vector3(0, 1, 0);
  private readonly _quat = new THREE.Quaternion();

  constructor() {
    this.rootGroup.name = 'VolumetricBeamPoolRoot';

    for (let i = 0; i < MAX_BEAMS; i++) {
      const group = new THREE.Group();
      group.visible = false;

      // Layer 1: Blinding Pure-White Incandescent Core
      const coreMat = new THREE.MeshBasicMaterial({
        color: '#ffffff',
        transparent: true,
        opacity: 0.98,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      });
      const coreMesh = new THREE.Mesh(this.coreGeo, coreMat);
      coreMesh.frustumCulled = false;
      coreMesh.renderOrder = 9;
      group.add(coreMesh);

      // Layer 2: UV-Scrolling Procedural Noise Plasma Sheath (cloned uniform block sharing cached texture & shader!)
      const sheathMat = AssetCache.heroBeamSheathMat.clone();
      sheathMat.uniforms = {
        uTime: {value: 0},
        uColor: {value: new THREE.Color('#38bdf8')},
        uNoiseTex: {value: AssetCache.beamNoiseTex},
        uOpacity: {value: 0.85},
      };
      const sheathMesh = new THREE.Mesh(this.sheathGeo, sheathMat);
      sheathMesh.frustumCulled = false;
      sheathMesh.renderOrder = 8;
      group.add(sheathMesh);

      // Layer 3a: Twin Spiraling Corkscrew Light Ribbons
      const ribbonMat = new THREE.MeshBasicMaterial({
        color: '#e0f2fe',
        transparent: true,
        opacity: 0.78,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      });
      const ribbon1 = new THREE.Mesh(this.ribbonGeo1, ribbonMat);
      const ribbon2 = new THREE.Mesh(this.ribbonGeo2, ribbonMat);
      ribbon1.frustumCulled = false;
      ribbon2.frustumCulled = false;
      ribbon1.renderOrder = 9;
      ribbon2.renderOrder = 9;
      group.add(ribbon1, ribbon2);

      // Layer 3b: 9 Pooled Bright Expanding Kinetic Containment Rings racing forward along beam axis
      const ringMat = new THREE.MeshBasicMaterial({
        color: '#ffffff',
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      });
      const rings: THREE.Mesh[] = [];
      for (let r = 0; r < RINGS_PER_BEAM; r++) {
        const rm = new THREE.Mesh(this.ringGeo, ringMat);
        rm.rotation.x = Math.PI / 2;
        rm.frustumCulled = false;
        rm.renderOrder = 9;
        group.add(rm);
        rings.push(rm);
      }

      // Emitter & Contact Star Lens-Flare Billboards (placed directly in rootGroup so they face camera freely!)
      const muzzleMat = new THREE.MeshBasicMaterial({
        map: AssetCache.lensFlareTex,
        color: '#ffffff',
        transparent: true,
        opacity: 0.96,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      });
      const contactMat = new THREE.MeshBasicMaterial({
        map: AssetCache.lensFlareTex,
        color: '#ffffff',
        transparent: true,
        opacity: 0.98,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      });
      const muzzleFlare = new THREE.Mesh(AssetCache.unitPlane, muzzleMat);
      const contactFlare = new THREE.Mesh(AssetCache.unitPlane, contactMat);
      muzzleFlare.visible = false;
      contactFlare.visible = false;
      muzzleFlare.frustumCulled = false;
      contactFlare.frustumCulled = false;
      muzzleFlare.renderOrder = 10;
      contactFlare.renderOrder = 10;

      this.rootGroup.add(group, muzzleFlare, contactFlare);

      this.slots.push({
        activeThisFrame: false,
        group,
        coreMesh,
        sheathMesh,
        sheathMat,
        ribbon1,
        ribbon2,
        ribbonMat,
        rings,
        ringMat,
        muzzleFlare,
        contactFlare,
        muzzleMat,
        contactMat,
        color: new THREE.Color('#38bdf8'),
      });
    }
  }

  /** Call once at the start of each frame before setting active beams. */
  public beginFrame(): void {
    for (let i = 0; i < MAX_BEAMS; i++) {
      this.slots[i].activeThisFrame = false;
    }
  }

  /** Updates a pooled 3-layer volumetric beam from start to end with muzzle & contact lens flares. */
  public setBeam(
    slotIdx: number,
    sx: number,
    sy: number,
    sz: number,
    ex: number,
    ey: number,
    ez: number,
    radius: number,
    colorHex: string,
    nowSec: number,
    camX: number,
    camY: number,
    camZ: number,
    showContactFlare = true,
  ): void {
    if (slotIdx < 0 || slotIdx >= MAX_BEAMS) return;
    const slot = this.slots[slotIdx];
    slot.activeThisFrame = true;

    this._start.set(sx, sy, sz);
    this._end.set(ex, ey, ez);
    this._dir.subVectors(this._end, this._start);
    const len = Math.max(0.8, this._dir.length());
    this._dir.divideScalar(len);

    slot.group.visible = true;
    slot.group.position.copy(this._start).addScaledVector(this._dir, len * 0.5);
    this._quat.setFromUnitVectors(this._up, this._dir);
    slot.group.quaternion.copy(this._quat);

    slot.color.set(colorHex);
    slot.sheathMat.uniforms.uTime.value = nowSec;
    slot.sheathMat.uniforms.uColor.value.copy(slot.color);
    slot.ribbonMat.color.copy(slot.color).lerp(AssetCache.color.set('#ffffff'), 0.45);
    slot.ringMat.color.copy(slot.color).lerp(AssetCache.color.set('#ffffff'), 0.55);

    // Layer 1: Subtle rapid radius pulse on incandescent white core
    const pulse = 1.0 + Math.sin(nowSec * 68 + slotIdx * 2.1) * 0.12;
    slot.coreMesh.scale.set(radius * 0.46 * pulse, len, radius * 0.46 * pulse);

    // Layer 2: Volumetric plasma sheath wrapping the core
    slot.sheathMesh.scale.set(radius * 1.15, len, radius * 1.15);

    // Layer 3a: Twin corkscrew light ribbons spinning & racing along beam
    const spin = nowSec * 14 + slotIdx;
    slot.ribbon1.scale.set(radius * 0.92, len, radius * 0.92);
    slot.ribbon1.rotation.y = spin;
    slot.ribbon2.scale.set(radius * 0.92, len, radius * 0.92);
    slot.ribbon2.rotation.y = -spin * 0.85;

    // Layer 3b: 9 expanding kinetic energy rings racing forward from emitter (-0.5*len) to target (+0.5*len)
    for (let r = 0; r < RINGS_PER_BEAM; r++) {
      const rm = slot.rings[r];
      const frac = ((nowSec * 2.6 + r / RINGS_PER_BEAM) % 1);
      rm.position.set(0, (frac - 0.5) * len, 0);
      const rSc = radius * (1.2 + Math.sin(frac * Math.PI) * 0.85);
      rm.scale.set(rSc, rSc, rSc * 0.7);
    }

    // Emitter Star Lens-Flare Billboard (camera-facing)
    slot.muzzleFlare.visible = true;
    slot.muzzleFlare.position.set(sx, sy, sz);
    slot.muzzleFlare.lookAt(camX, camY, camZ);
    const mSc = radius * (3.6 + Math.sin(nowSec * 52) * 0.55);
    slot.muzzleFlare.scale.set(mSc, mSc, 1);
    slot.muzzleMat.color.copy(slot.color).lerp(AssetCache.color.set('#ffffff'), 0.55);

    // Impact Contact Star Lens-Flare Billboard (camera-facing)
    slot.contactFlare.visible = showContactFlare;
    if (showContactFlare) {
      slot.contactFlare.position.set(ex, ey, ez);
      slot.contactFlare.lookAt(camX, camY, camZ);
      const cSc = radius * (4.4 + Math.cos(nowSec * 62) * 0.75);
      slot.contactFlare.scale.set(cSc, cSc, 1);
      slot.contactMat.color.copy(slot.color).lerp(AssetCache.color.set('#ffffff'), 0.6);
    }
  }

  /** Call once after updating all beams each frame so inactive slots hide cleanly. */
  public endFrame(): void {
    for (let i = 0; i < MAX_BEAMS; i++) {
      const slot = this.slots[i];
      if (!slot.activeThisFrame) {
        slot.group.visible = false;
        slot.muzzleFlare.visible = false;
        slot.contactFlare.visible = false;
      }
    }
  }

  public reset(): void {
    for (let i = 0; i < MAX_BEAMS; i++) {
      const s = this.slots[i];
      s.activeThisFrame = false;
      s.group.visible = false;
      s.muzzleFlare.visible = false;
      s.contactFlare.visible = false;
    }
  }

  public dispose(): void {
    this.coreGeo.dispose();
    this.sheathGeo.dispose();
    this.ringGeo.dispose();
    this.ribbonGeo1.dispose();
    this.ribbonGeo2.dispose();
    for (let i = 0; i < MAX_BEAMS; i++) {
      const s = this.slots[i];
      (s.coreMesh.material as THREE.Material).dispose();
      s.sheathMat.dispose();
      s.ribbonMat.dispose();
      s.ringMat.dispose();
      s.muzzleMat.dispose();
      s.contactMat.dispose();
    }
  }
}
