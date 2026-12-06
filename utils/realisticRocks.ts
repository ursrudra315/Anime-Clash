import * as THREE from 'three';

/** Natural fractured concrete, weathered basalt, and dusty granite tint palette for per-instance variation. */
export const REALISTIC_ROCK_PALETTE = [
  '#6c727c', // weathered structural concrete
  '#525864', // dark shattered asphalt-concrete
  '#7e7971', // warm dusty limestone mortar
  '#3c424c', // charred basalt core
  '#8c929c', // pale sun-bleached aggregate
  '#5b564f', // exposed rebar-stained cement
] as const;

function hash3(x: number, y: number, z: number, seed: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + seed * 19.19) * 43758.5453123;
  return n - Math.floor(n);
}

/**
 * Generates a realistic, jagged, chiseled concrete/granite boulder BufferGeometry.
 * Shared vertices at identical spatial coordinates deform identically so the mesh stays
 * completely watertight, then converts to non-indexed flat-faceted normals so broken stone
 * edges catch crisp directional sunlight and metallic rim highlights.
 */
export function createChiseledRockGeometry(
  seed = 17,
  radius = 0.56,
  detail = 1,
): THREE.BufferGeometry {
  const base = new THREE.IcosahedronGeometry(radius, detail);
  const pos = base.getAttribute('position') as THREE.BufferAttribute;

  // Three deterministic geological cleavage planes that slice sharp flat stone facets
  const planes = [
    new THREE.Vector3(0.72, 0.58, -0.38).normalize(),
    new THREE.Vector3(-0.64, 0.44, 0.63).normalize(),
    new THREE.Vector3(0.24, -0.82, -0.52).normalize(),
  ];

  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.set(pos.getX(i), pos.getY(i), pos.getZ(i));
    // Quantize spatial key so coincident seam vertices move identically (watertight)
    const qx = Math.round(v.x * 1000);
    const qy = Math.round(v.y * 1000);
    const qz = Math.round(v.z * 1000);

    const n1 = hash3(qx, qy, qz, seed) * 2 - 1;
    const n2 = hash3(qz, qx, qy, seed + 53) * 2 - 1;
    const n3 = hash3(qy, qz, qx, seed + 109) * 2 - 1;

    // Asymmetric fractured boulder proportions + angular crag displacement
    let scale = 1.0 + n1 * 0.24 + n2 * 0.12;
    v.multiplyScalar(scale);
    v.x *= 1.16 + n3 * 0.08;
    v.y *= 0.8 + n1 * 0.09;
    v.z *= 0.96 - n2 * 0.08;

    // Slice sharp cleavage facets along fracture planes
    for (let p = 0; p < planes.length; p++) {
      const d = v.dot(planes[p]);
      const cut = radius * (0.64 + p * 0.05);
      if (d > cut) {
        v.addScaledVector(planes[p], -(d - cut) * 0.68);
      }
    }

    pos.setXYZ(i, v.x, v.y, v.z);
  }

  const faceted = base.index ? base.toNonIndexed() : base;
  if (faceted !== base) base.dispose();

  // Triplanar-style projected UVs so rock grain & crack textures never stretch
  const fPos = faceted.getAttribute('position') as THREE.BufferAttribute;
  const uvs = new Float32Array(fPos.count * 2);
  for (let i = 0; i < fPos.count; i++) {
    const x = fPos.getX(i);
    const y = fPos.getY(i);
    const z = fPos.getZ(i);
    uvs[i * 2] = (x + z) * 0.85 + 0.5;
    uvs[i * 2 + 1] = (y + x * 0.35) * 0.85 + 0.5;
  }
  faceted.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  faceted.computeVertexNormals();
  faceted.computeBoundingSphere();
  return faceted;
}

/**
 * Generates a chipped, fractured broken-concrete slab BufferGeometry (replaces plain cube slabs).
 * Unit-scaled (~1x1x1) so existing slab sx/sy/sz transforms remain exact for physics & platform collisions.
 */
export function createFracturedSlabGeometry(seed = 41): THREE.BufferGeometry {
  const base = new THREE.BoxGeometry(1, 1, 1, 3, 2, 3);
  const pos = base.getAttribute('position') as THREE.BufferAttribute;
  const v = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    v.set(pos.getX(i), pos.getY(i), pos.getZ(i));
    const qx = Math.round(v.x * 1000);
    const qy = Math.round(v.y * 1000);
    const qz = Math.round(v.z * 1000);

    const n1 = hash3(qx, qy, qz, seed) * 2 - 1;
    const n2 = hash3(qy, qz, qx, seed + 29) * 2 - 1;

    const edgeFactor = Math.max(Math.abs(v.x), Math.abs(v.z)) * 2; // 0 center .. 1 outer edge
    const cornerMask = Math.abs(v.x) > 0.35 && Math.abs(v.z) > 0.35 ? 1.0 : 0.45;

    // Chip corners inward and roughen sheared concrete edges while preserving top walkable height
    v.x += n1 * 0.085 * edgeFactor * cornerMask;
    v.z += n2 * 0.085 * edgeFactor * cornerMask;
    if (Math.abs(v.x) > 0.42 && Math.abs(v.z) > 0.42 && n1 > 0.15) {
      v.x *= 0.84;
      v.z *= 0.84;
    }
    v.y += n1 * 0.065 * edgeFactor;
    pos.setXYZ(i, v.x, v.y, v.z);
  }

  const faceted = base.index ? base.toNonIndexed() : base;
  if (faceted !== base) base.dispose();
  faceted.computeVertexNormals();
  faceted.computeBoundingSphere();
  return faceted;
}

/**
 * Generates a craggy, stratified 3D demolished-building rubble mound BufferGeometry
 * (replaces the smooth cylinder base in ProceduralCity). Grounded flush at y = -0.46.
 */
export function createJaggedRubbleMoundGeometry(seed = 73): THREE.BufferGeometry {
  const base = new THREE.CylinderGeometry(0.28, 0.62, 0.96, 12, 4, false);
  const pos = base.getAttribute('position') as THREE.BufferAttribute;
  const v = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    v.set(pos.getX(i), pos.getY(i), pos.getZ(i));
    const qx = Math.round(v.x * 1000);
    const qy = Math.round(v.y * 1000);
    const qz = Math.round(v.z * 1000);

    const n1 = hash3(qx, qy, qz, seed) * 2 - 1;
    const n2 = hash3(qz, qx, qy, seed + 61) * 2 - 1;

    // Keep base ring flat on the street so nothing floats, sculpt upper & mid strata into jagged debris crags
    const hNorm = THREE.MathUtils.clamp((v.y + 0.48) / 0.96, 0, 1);
    if (hNorm > 0.08) {
      const radial = Math.hypot(v.x, v.z);
      const ridge = Math.sin(Math.atan2(v.z, v.x) * 5 + seed) * 0.12 + n1 * 0.16;
      if (radial > 0.02) {
        const nextR = Math.max(0.06, radial * (1 + ridge * (0.45 + hNorm * 0.55)));
        v.x = (v.x / radial) * nextR;
        v.z = (v.z / radial) * nextR;
      }
      v.y += (n2 * 0.16 + Math.abs(n1) * 0.11) * hNorm;
    } else {
      // Irregular ground footprint skirt
      const radial = Math.hypot(v.x, v.z);
      if (radial > 0.05) {
        const skirt = 1 + n1 * 0.14;
        v.x *= skirt;
        v.z *= skirt;
      }
      v.y = -0.48;
    }
    pos.setXYZ(i, v.x, v.y, v.z);
  }

  const faceted = base.index ? base.toNonIndexed() : base;
  if (faceted !== base) base.dispose();
  faceted.computeVertexNormals();
  faceted.computeBoundingSphere();
  return faceted;
}

export interface RealisticRockTexturePack {
  albedo: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
  dispose: () => void;
}

/**
 * Generates a shared procedural PBR fractured-concrete / granite rock texture triplet
 * (SRGB albedo + linear grayscale micro-relief bump + linear roughness map).
 */
export function createRealisticRockTexturePack(): RealisticRockTexturePack {
  const size = 256;
  const cAlb = document.createElement('canvas');
  cAlb.width = cAlb.height = size;
  const aCtx = cAlb.getContext('2d')!;

  const cBmp = document.createElement('canvas');
  cBmp.width = cBmp.height = size;
  const bCtx = cBmp.getContext('2d')!;

  const cRgh = document.createElement('canvas');
  cRgh.width = cRgh.height = size;
  const rCtx = cRgh.getContext('2d')!;

  // Neutral pale-stone concrete base (tinted cleanly per instance via setColorAt)
  aCtx.fillStyle = '#c4c8ce';
  aCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#dadada';
  rCtx.fillRect(0, 0, size, size);

  // Mineral aggregate blotches & stratified concrete mottling
  for (let i = 0; i < 160; i++) {
    const x = hash3(i, 1, 2, 11) * size;
    const y = hash3(i, 3, 4, 23) * size;
    const rad = 6 + hash3(i, 5, 6, 37) * 20;
    const light = i % 2 === 0;
    const gr = aCtx.createRadialGradient(x, y, 1, x, y, rad);
    gr.addColorStop(0, light ? 'rgba(232, 236, 242, 0.24)' : 'rgba(42, 48, 58, 0.26)');
    gr.addColorStop(1, 'rgba(128, 128, 128, 0)');
    aCtx.fillStyle = gr;
    aCtx.beginPath();
    aCtx.arc(x, y, rad, 0, Math.PI * 2);
    aCtx.fill();

    const bGr = bCtx.createRadialGradient(x, y, 1, x, y, rad);
    bGr.addColorStop(0, light ? 'rgba(215, 215, 215, 0.32)' : 'rgba(45, 45, 45, 0.34)');
    bGr.addColorStop(1, 'rgba(128, 128, 128, 0)');
    bCtx.fillStyle = bGr;
    bCtx.beginPath();
    bCtx.arc(x, y, rad, 0, Math.PI * 2);
    bCtx.fill();
  }

  // Sharp granite grit & crushed aggregate micro-specks
  for (let i = 0; i < 2400; i++) {
    const x = hash3(i, 7, 13, 91) * size;
    const y = hash3(i, 17, 19, 43) * size;
    const v = hash3(i, 29, 31, 67);
    aCtx.fillStyle =
      v > 0.72
        ? 'rgba(244, 246, 250, 0.35)'
        : v > 0.32
          ? 'rgba(30, 35, 44, 0.42)'
          : 'rgba(110, 102, 92, 0.3)';
    aCtx.fillRect(x, y, 2, 2);
    bCtx.fillStyle = v > 0.5 ? '#c6c6c6' : '#3a3a3a';
    bCtx.fillRect(x, y, 2, 2);
    if (v > 0.8) {
      rCtx.fillStyle = '#b4b4b4';
      rCtx.fillRect(x, y, 2, 2);
    }
  }

  // Deep fractured concrete cleavage cracks + light dust rims
  for (let c = 0; c < 14; c++) {
    let cx = hash3(c, 2, 9, 101) * size;
    let cy = hash3(c, 4, 11, 211) * size;
    aCtx.beginPath();
    bCtx.beginPath();
    aCtx.moveTo(cx, cy);
    bCtx.moveTo(cx, cy);
    for (let s = 0; s < 5; s++) {
      cx += (hash3(c, s, 1, 307) - 0.5) * 48;
      cy += (hash3(c, s, 2, 409) - 0.5) * 48;
      aCtx.lineTo(cx, cy);
      bCtx.lineTo(cx, cy);
    }
    aCtx.strokeStyle = 'rgba(18, 22, 28, 0.78)';
    aCtx.lineWidth = c % 3 === 0 ? 2.6 : 1.5;
    aCtx.stroke();

    aCtx.strokeStyle = 'rgba(235, 240, 248, 0.28)';
    aCtx.lineWidth = 0.9;
    aCtx.stroke();

    bCtx.strokeStyle = '#141414';
    bCtx.lineWidth = c % 3 === 0 ? 3.2 : 1.8;
    bCtx.stroke();
  }

  const albedo = new THREE.CanvasTexture(cAlb);
  albedo.wrapS = albedo.wrapT = THREE.RepeatWrapping;
  albedo.colorSpace = THREE.SRGBColorSpace;
  albedo.needsUpdate = true;

  const bump = new THREE.CanvasTexture(cBmp);
  bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
  bump.needsUpdate = true;

  const roughness = new THREE.CanvasTexture(cRgh);
  roughness.wrapS = roughness.wrapT = THREE.RepeatWrapping;
  roughness.needsUpdate = true;

  return {
    albedo,
    bump,
    roughness,
    dispose: () => {
      albedo.dispose();
      bump.dispose();
      roughness.dispose();
    },
  };
}
