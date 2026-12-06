import * as THREE from 'three';

const MAX_BOLTS = 8;
const MAIN_SEGMENTS = 10; // 11 displaced vertices per jagged lightning path
const FORK_BRANCHES = 4; // 4 thinner forked offshoot branches splitting downward off the main bolt
const FORK_SEGMENTS = 4;
const CORE_QUADS_PER_BOLT = MAIN_SEGMENTS * 2; // Crossed ribbon quads so bolts have true volume from any camera angle
const HALO_QUADS_PER_BOLT = MAIN_SEGMENTS * 2;
const FORK_QUADS_PER_BOLT = FORK_BRANCHES * FORK_SEGMENTS * 2;

interface BoltSlot {
  active: boolean;
  startX: number;
  startY: number;
  startZ: number;
  endX: number;
  endY: number;
  endZ: number;
  life: number;
  maxLife: number;
  thickness: number;
  jitterAmp: number;
  seed: number;
  frameTick: number;
  color: THREE.Color;
  coreMesh: THREE.Mesh;
  haloMesh: THREE.Mesh;
  forkMesh: THREE.Mesh;
  corePosAttr: THREE.BufferAttribute;
  haloPosAttr: THREE.BufferAttribute;
  forkPosAttr: THREE.BufferAttribute;
  coreMat: THREE.MeshBasicMaterial;
  haloMat: THREE.MeshBasicMaterial;
  forkMat: THREE.MeshBasicMaterial;
}

function createRibbonGeometry(quadCount: number): {
  geo: THREE.BufferGeometry;
  posAttr: THREE.BufferAttribute;
} {
  const vertCount = quadCount * 6;
  const positions = new Float32Array(vertCount * 3);
  const geo = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(positions, 3);
  posAttr.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', posAttr);
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 260);
  return {geo, posAttr};
}

function writeCrossedSegmentQuads(
  arr: Float32Array,
  quadOffset: number,
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  halfWidth: number,
): void {
  const dx = bx - ax;
  const dy = by - ay;
  const dz = bz - az;
  const len = Math.hypot(dx, dy, dz) || 1;
  const nx = dx / len;
  const ny = dy / len;
  const nz = dz / len;

  // Pick a stable perpendicular basis (u, v) orthogonal to segment direction (n)
  let rx = 0;
  let ry = 1;
  let rz = 0;
  if (Math.abs(ny) > 0.92) {
    rx = 1;
    ry = 0;
    rz = 0;
  }
  // u = normalize(cross(n, r))
  let ux = ny * rz - nz * ry;
  let uy = nz * rx - nx * rz;
  let uz = nx * ry - ny * rx;
  const ul = Math.hypot(ux, uy, uz) || 1;
  ux = (ux / ul) * halfWidth;
  uy = (uy / ul) * halfWidth;
  uz = (uz / ul) * halfWidth;

  // v = cross(n, u_unit) * halfWidth
  const uux = ux / halfWidth;
  const uuy = uy / halfWidth;
  const uuz = uz / halfWidth;
  const vx = (ny * uuz - nz * uuy) * halfWidth;
  const vy = (nz * uux - nx * uuz) * halfWidth;
  const vz = (nx * uuy - ny * uux) * halfWidth;

  // Quad 1 along u
  let idx = quadOffset * 18;
  arr[idx++] = ax - ux;
  arr[idx++] = ay - uy;
  arr[idx++] = az - uz;
  arr[idx++] = ax + ux;
  arr[idx++] = ay + uy;
  arr[idx++] = az + uz;
  arr[idx++] = bx + ux;
  arr[idx++] = by + uy;
  arr[idx++] = bz + uz;

  arr[idx++] = ax - ux;
  arr[idx++] = ay - uy;
  arr[idx++] = az - uz;
  arr[idx++] = bx + ux;
  arr[idx++] = by + uy;
  arr[idx++] = bz + uz;
  arr[idx++] = bx - ux;
  arr[idx++] = by - uy;
  arr[idx++] = bz - uz;

  // Quad 2 along v (crossed 90 degrees so visible from every view angle!)
  arr[idx++] = ax - vx;
  arr[idx++] = ay - vy;
  arr[idx++] = az - vz;
  arr[idx++] = ax + vx;
  arr[idx++] = ay + vy;
  arr[idx++] = az + vz;
  arr[idx++] = bx + vx;
  arr[idx++] = by + vy;
  arr[idx++] = bz + vz;

  arr[idx++] = ax - vx;
  arr[idx++] = ay - vy;
  arr[idx++] = az - vz;
  arr[idx++] = bx + vx;
  arr[idx++] = by + vy;
  arr[idx++] = bz + vz;
  arr[idx++] = bx - vx;
  arr[idx++] = by - vy;
  arr[idx++] = bz - vz;
}

/**
 * Pooled Real-Time Forked & Flickering Lightning System (`LightningBoltPool`):
 * - Pre-allocates 8 layered lightning bolt rigs at startup (ZERO runtime geometry/material allocations!)
 * - Every bolt layers:
 *   1. Blinding pure-white incandescent core bolt (`AdditiveBlending`)
 *   2. Wider coloured outer plasma halo (electric violet, gold, crimson, cyan)
 *   3. 4 thinner forked offshoot branches splitting downward off the main bolt
 * - Re-jitters its 11 jagged path vertices every 2 frames so bolts crackle organically in real time
 * - Rapidly strobes electrical intensity over 140ms+ for realistic photography-grade thunderbolts!
 */
export class LightningBoltPool {
  public readonly rootGroup = new THREE.Group();
  private readonly slots: BoltSlot[] = [];
  private cursor = 0;

  // Pre-allocated scratch buffers for main path vertices (no GC!)
  private readonly mainPtsX = new Float32Array(MAIN_SEGMENTS + 1);
  private readonly mainPtsY = new Float32Array(MAIN_SEGMENTS + 1);
  private readonly mainPtsZ = new Float32Array(MAIN_SEGMENTS + 1);

  constructor() {
    this.rootGroup.name = 'LightningBoltPoolRoot';

    for (let i = 0; i < MAX_BOLTS; i++) {
      const core = createRibbonGeometry(CORE_QUADS_PER_BOLT);
      const halo = createRibbonGeometry(HALO_QUADS_PER_BOLT);
      const fork = createRibbonGeometry(FORK_QUADS_PER_BOLT);

      const coreMat = new THREE.MeshBasicMaterial({
        color: '#ffffff',
        transparent: true,
        opacity: 1,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      });
      const haloMat = new THREE.MeshBasicMaterial({
        color: '#c084fc',
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      });
      const forkMat = new THREE.MeshBasicMaterial({
        color: '#e879f9',
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      });

      const coreMesh = new THREE.Mesh(core.geo, coreMat);
      const haloMesh = new THREE.Mesh(halo.geo, haloMat);
      const forkMesh = new THREE.Mesh(fork.geo, forkMat);
      coreMesh.frustumCulled = false;
      haloMesh.frustumCulled = false;
      forkMesh.frustumCulled = false;
      coreMesh.visible = false;
      haloMesh.visible = false;
      forkMesh.visible = false;
      coreMesh.renderOrder = 8;
      haloMesh.renderOrder = 7;
      forkMesh.renderOrder = 7;

      this.rootGroup.add(haloMesh, forkMesh, coreMesh);

      this.slots.push({
        active: false,
        startX: 0,
        startY: 0,
        startZ: 0,
        endX: 0,
        endY: 0,
        endZ: 0,
        life: 0,
        maxLife: 0.16,
        thickness: 0.32,
        jitterAmp: 2.2,
        seed: i * 19.31,
        frameTick: 0,
        color: new THREE.Color('#c084fc'),
        coreMesh,
        haloMesh,
        forkMesh,
        corePosAttr: core.posAttr,
        haloPosAttr: halo.posAttr,
        forkPosAttr: fork.posAttr,
        coreMat,
        haloMat,
        forkMat,
      });
    }
  }

  /** Spawns a pooled jagged forked lightning bolt from (sx,sy,sz) to (ex,ey,ez). */
  public spawnBolt(
    sx: number,
    sy: number,
    sz: number,
    ex: number,
    ey: number,
    ez: number,
    colorHex = '#b026ff',
    duration = 0.18,
    thickness = 0.28,
    jitterAmp = 2.4,
  ): void {
    const slot = this.slots[this.cursor];
    this.cursor = (this.cursor + 1) % MAX_BOLTS;

    slot.active = true;
    slot.startX = sx;
    slot.startY = sy;
    slot.startZ = sz;
    slot.endX = ex;
    slot.endY = ey;
    slot.endZ = ez;
    slot.life = duration;
    slot.maxLife = duration;
    slot.thickness = thickness;
    slot.jitterAmp = jitterAmp;
    slot.frameTick = 0;
    slot.seed = Math.random() * 1000;
    slot.color.set(colorHex);

    slot.haloMat.color.copy(slot.color);
    slot.forkMat.color.copy(slot.color).lerp(new THREE.Color('#ffffff'), 0.35);
    slot.coreMesh.visible = true;
    slot.haloMesh.visible = true;
    slot.forkMesh.visible = true;

    this.rebuildBoltGeometry(slot);
  }

  private rebuildBoltGeometry(slot: BoltSlot): void {
    const sx = slot.startX;
    const sy = slot.startY;
    const sz = slot.startZ;
    const ex = slot.endX;
    const ey = slot.endY;
    const ez = slot.endZ;
    const amp = slot.jitterAmp;

    // 1. Build 11 displaced vertices along the jagged main bolt path
    for (let i = 0; i <= MAIN_SEGMENTS; i++) {
      const f = i / MAIN_SEGMENTS;
      const env = Math.sin(f * Math.PI); // Pin start & end points cleanly
      const jx = (Math.random() - 0.5) * 2 * amp * env;
      const jy = (Math.random() - 0.5) * amp * 0.45 * env;
      const jz = (Math.random() - 0.5) * 2 * amp * env;
      this.mainPtsX[i] = sx + (ex - sx) * f + jx;
      this.mainPtsY[i] = sy + (ey - sy) * f + jy;
      this.mainPtsZ[i] = sz + (ez - sz) * f + jz;
    }

    const coreArr = slot.corePosAttr.array as Float32Array;
    const haloArr = slot.haloPosAttr.array as Float32Array;
    const coreW = slot.thickness * 0.45;
    const haloW = slot.thickness * 1.65;

    for (let s = 0; s < MAIN_SEGMENTS; s++) {
      const ax = this.mainPtsX[s];
      const ay = this.mainPtsY[s];
      const az = this.mainPtsZ[s];
      const bx = this.mainPtsX[s + 1];
      const by = this.mainPtsY[s + 1];
      const bz = this.mainPtsZ[s + 1];
      writeCrossedSegmentQuads(coreArr, s * 2, ax, ay, az, bx, by, bz, coreW);
      writeCrossedSegmentQuads(haloArr, s * 2, ax, ay, az, bx, by, bz, haloW);
    }

    // 2. Build 4 thinner forked offshoot branches splitting downward/outward off the main bolt
    const forkArr = slot.forkPosAttr.array as Float32Array;
    const totalLen = Math.hypot(ex - sx, ey - sy, ez - sz);
    const branchSpan = Math.max(2.2, totalLen * 0.24);
    const dxDir = (ex - sx) / (totalLen || 1);
    const dyDir = (ey - sy) / (totalLen || 1);
    const dzDir = (ez - sz) / (totalLen || 1);

    let quadCursor = 0;
    for (let b = 0; b < FORK_BRANCHES; b++) {
      const anchorIdx = 2 + b * 2; // Spread along upper & middle main bolt segments
      let px = this.mainPtsX[anchorIdx];
      let py = this.mainPtsY[anchorIdx];
      let pz = this.mainPtsZ[anchorIdx];
      const bAng = (b / FORK_BRANCHES) * Math.PI * 2 + Math.random() * 1.1;
      const sideX = Math.cos(bAng) * branchSpan * 0.42;
      const sideZ = Math.sin(bAng) * branchSpan * 0.42;
      const stepDrop = branchSpan / FORK_SEGMENTS;

      for (let fs = 0; fs < FORK_SEGMENTS; fs++) {
        const taper = 1 - fs / (FORK_SEGMENTS + 0.5);
        const nx = px + (dxDir * stepDrop + sideX * 0.35 + (Math.random() - 0.5) * amp * 0.65);
        const ny = py + (dyDir * stepDrop - stepDrop * 0.22 + (Math.random() - 0.5) * amp * 0.28);
        const nz = pz + (dzDir * stepDrop + sideZ * 0.35 + (Math.random() - 0.5) * amp * 0.65);
        writeCrossedSegmentQuads(
          forkArr,
          quadCursor,
          px,
          py,
          pz,
          nx,
          ny,
          nz,
          slot.thickness * 0.46 * taper,
        );
        quadCursor += 2;
        px = nx;
        py = ny;
        pz = nz;
      }
    }

    slot.corePosAttr.needsUpdate = true;
    slot.haloPosAttr.needsUpdate = true;
    slot.forkPosAttr.needsUpdate = true;
  }

  public update(dt: number): void {
    for (let i = 0; i < MAX_BOLTS; i++) {
      const slot = this.slots[i];
      if (!slot.active) continue;
      slot.life -= dt;
      if (slot.life <= 0) {
        slot.active = false;
        slot.coreMesh.visible = false;
        slot.haloMesh.visible = false;
        slot.forkMesh.visible = false;
        continue;
      }

      // Re-jitter every 2 frames so bolts crackle organically in real time!
      slot.frameTick++;
      if (slot.frameTick % 2 === 0) {
        this.rebuildBoltGeometry(slot);
      }

      // High-frequency electrical strobe envelope over 140ms+ lifetime
      const ratio = slot.life / Math.max(0.05, slot.maxLife);
      const elapsed = slot.maxLife - slot.life;
      const strobe =
        elapsed < 0.14
          ? 0.55 + 0.45 * Math.abs(Math.sin(elapsed * 95 + slot.seed))
          : 1.0;
      const alpha = Math.min(1, ratio * 1.4) * strobe;
      slot.coreMat.opacity = alpha;
      slot.haloMat.opacity = alpha * 0.72;
      slot.forkMat.opacity = alpha * 0.85;
    }
  }

  public reset(): void {
    for (let i = 0; i < MAX_BOLTS; i++) {
      const s = this.slots[i];
      s.active = false;
      s.coreMesh.visible = false;
      s.haloMesh.visible = false;
      s.forkMesh.visible = false;
    }
  }

  public dispose(): void {
    for (let i = 0; i < MAX_BOLTS; i++) {
      const s = this.slots[i];
      s.coreMesh.geometry.dispose();
      s.haloMesh.geometry.dispose();
      s.forkMesh.geometry.dispose();
      s.coreMat.dispose();
      s.haloMat.dispose();
      s.forkMat.dispose();
    }
  }
}
