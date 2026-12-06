import {useFrame} from '@react-three/fiber';
import React, {useEffect, useMemo, useRef} from 'react';
import * as THREE from 'three';
import {
  BUILDING_STRUCTURES,
  CITY_LAYOUT,
  createSkyscraperTextures,
  disposeCityTexturePack,
  ROAD_CARVE_QUEUE,
  ROAD_CARVE_STATE,
} from '../cityBuilder';
import {CITY_HALF_EXTENT, STREET_WIDTH} from '../constants';
import type {GraphicsQuality, LightingPreset} from '../types';
import {AssetCache} from '../utils/AssetCache';
import {evaluateTowerFallPose} from '../utils/buildingCollapse';
import {detectSoftwareWebGL, resolveGraphicsBudget} from '../utils/perf';

const _mDummy = new THREE.Object3D();

/** Merges multiple positioned/sized boxes into one static BufferGeometry to slash draw calls. */
function buildMergedBoxesGeo(
  boxes: Array<{x: number; y: number; z: number; w: number; h: number; d: number; rotY?: number}>,
): THREE.BufferGeometry {
  const src = new THREE.BoxGeometry(1, 1, 1);
  const srcPos = src.getAttribute('position') as THREE.BufferAttribute;
  const srcNorm = src.getAttribute('normal') as THREE.BufferAttribute;
  const srcIdx = src.getIndex()!;
  const vCount = srcPos.count;
  const iCount = srcIdx.count;

  const positions = new Float32Array(boxes.length * vCount * 3);
  const normals = new Float32Array(boxes.length * vCount * 3);
  const indices = new Uint16Array(boxes.length * iCount);
  const v = new THREE.Vector3();
  const n = new THREE.Vector3();

  for (let bi = 0; bi < boxes.length; bi++) {
    const b = boxes[bi];
    const cosY = b.rotY ? Math.cos(b.rotY) : 1;
    const sinY = b.rotY ? Math.sin(b.rotY) : 0;
    const vOff = bi * vCount;
    for (let i = 0; i < vCount; i++) {
      const lx = srcPos.getX(i) * b.w;
      const ly = srcPos.getY(i) * b.h;
      const lz = srcPos.getZ(i) * b.d;
      v.set(lx * cosY + lz * sinY + b.x, ly + b.y, -lx * sinY + lz * cosY + b.z);
      const out = (vOff + i) * 3;
      positions[out] = v.x;
      positions[out + 1] = v.y;
      positions[out + 2] = v.z;

      const nx = srcNorm.getX(i);
      const ny = srcNorm.getY(i);
      const nz = srcNorm.getZ(i);
      n.set(nx * cosY + nz * sinY, ny, -nx * sinY + nz * cosY).normalize();
      normals[out] = n.x;
      normals[out + 1] = n.y;
      normals[out + 2] = n.z;
    }
    const iOff = bi * iCount;
    for (let i = 0; i < iCount; i++) {
      indices[iOff + i] = srcIdx.getX(i) + vOff;
    }
  }
  src.dispose();

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.setIndex(new THREE.BufferAttribute(indices, 1));
  return merged;
}

const SKY_VERTEX_SHADER = `
  varying vec3 vWorldDir;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldDir = normalize(position);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const SKY_FRAGMENT_SHADER = `
  uniform float uTime;
  uniform float uMode; // 0 = day, 1 = sunset, 2 = neon night
  uniform float uDarken; // 0..1 boss phase 2 / awakening dramatic dark tint
  uniform vec3 uSunDir;
  varying vec3 vWorldDir;

  float hash(vec3 p) {
    p = fract(p * 0.3183099 + 0.1);
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }

  void main() {
    vec3 dir = normalize(vWorldDir);
    float h = clamp(dir.y, 0.0, 1.0);

    vec3 dayHor = vec3(0.68, 0.88, 1.0);
    vec3 dayMid = vec3(0.28, 0.62, 0.96);
    vec3 dayZen = vec3(0.08, 0.28, 0.72);

    vec3 sunHor = vec3(0.96, 0.44, 0.20);
    vec3 sunMid = vec3(0.56, 0.22, 0.48);
    vec3 sunZen = vec3(0.08, 0.06, 0.24);

    vec3 ngtHor = vec3(0.16, 0.06, 0.30);
    vec3 ngtMid = vec3(0.06, 0.04, 0.18);
    vec3 ngtZen = vec3(0.02, 0.02, 0.07);

    float tSun = clamp(uMode, 0.0, 1.0);
    float tNgt = clamp(uMode - 1.0, 0.0, 1.0);

    vec3 cHor = mix(mix(dayHor, sunHor, tSun), ngtHor, tNgt);
    vec3 cMid = mix(mix(dayMid, sunMid, tSun), ngtMid, tNgt);
    vec3 cZen = mix(mix(dayZen, sunZen, tSun), ngtZen, tNgt);

    vec3 col = mix(cHor, cMid, smoothstep(0.0, 0.26, h));
    col = mix(col, cZen, smoothstep(0.20, 0.78, h));

    col = mix(col, col * vec3(0.45, 0.35, 0.62), clamp(uDarken, 0.0, 0.85));

    float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
    col += mix(vec3(1.0, 0.72, 0.38), vec3(0.65, 0.48, 1.0), tNgt) * pow(sunDot, 12.0) * 0.65;
    col = mix(col, vec3(1.35, 1.15, 0.85), smoothstep(0.9965, 0.9992, sunDot));

    float starVis = smoothstep(0.32, 0.82, h) * clamp(tSun * 0.55 + tNgt * 0.55 + uDarken * 0.4, 0.0, 1.0);
    if (starVis > 0.01) {
      vec3 cell = floor(dir * 210.0);
      float n = hash(cell);
      if (n > 0.992) {
        float twinkle = 0.6 + 0.4 * sin(uTime * 2.5 + n * 80.0);
        col += vec3(0.85, 0.9, 1.0) * starVis * twinkle;
      }
    }

    gl_FragColor = vec4(col, 1.0);
  }
`;

export const ProceduralCity = React.memo(function ProceduralCity({
  lightingPreset = 'sunset',
  darkMoodRef,
  playerPosRef,
  graphicsQuality = 'medium',
}: {
  lightingPreset?: LightingPreset;
  darkMoodRef?: React.MutableRefObject<number>;
  playerPosRef?: React.MutableRefObject<THREE.Vector3>;
  graphicsQuality?: GraphicsQuality;
}) {
  const textures = useMemo(() => createSkyscraperTextures(), []);
  const isSoftwareGl = useMemo(() => detectSoftwareWebGL(), []);

  // Subdivided 420x420 Vertex-Grid Road Mesh for REAL Sunken 3D Road Holes (96x96 = 3x fewer tris, crisp 4.3u crater grid)
  const roadGeo = useMemo(() => {
    const g = new THREE.PlaneGeometry(420, 420, 96, 96);
    g.rotateX(-Math.PI / 2);
    const posAttr = g.getAttribute('position') as THREE.BufferAttribute;
    const colors = new Float32Array(posAttr.count * 3);
    for (let i = 0; i < posAttr.count; i++) {
      colors[i * 3] = 1;
      colors[i * 3 + 1] = 1;
      colors[i * 3 + 2] = 1;
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return g;
  }, []);
  const lastRoadResetRef = useRef(ROAD_CARVE_STATE.resetNonce);

  // Shared pooled geometries & materials across all city buildings (eliminates ~2,000 duplicate GPU allocations!)
  const shared = useMemo(() => {
    const unitBoxGeo = new THREE.BoxGeometry(1, 1, 1);
    const unitSphereGeo = new THREE.SphereGeometry(1, 7, 7);
    const unitCylGeo = new THREE.CylinderGeometry(1, 1, 1, 8);
    const unitConeGeo = new THREE.ConeGeometry(1, 1, 10);
    const rubbleBaseGeo = AssetCache.jaggedRubbleMoundGeo;
    const fourPillarsStdGeo = buildMergedBoxesGeo([
      {x: -0.48, y: 0, z: -0.48, w: 0.08, h: 1, d: 0.08},
      {x: 0.48, y: 0, z: -0.48, w: 0.08, h: 1, d: 0.08},
      {x: -0.48, y: 0, z: 0.48, w: 0.08, h: 1, d: 0.08},
      {x: 0.48, y: 0, z: 0.48, w: 0.08, h: 1, d: 0.08},
    ]);
    const fourPillarsSpireGeo = buildMergedBoxesGeo([
      {x: -0.48, y: 0, z: -0.48, w: 0.11, h: 1, d: 0.11, rotY: Math.PI / 4},
      {x: 0.48, y: 0, z: -0.48, w: 0.11, h: 1, d: 0.11, rotY: Math.PI / 4},
      {x: -0.48, y: 0, z: 0.48, w: 0.11, h: 1, d: 0.11, rotY: Math.PI / 4},
      {x: 0.48, y: 0, z: 0.48, w: 0.11, h: 1, d: 0.11, rotY: Math.PI / 4},
    ]);
    const fourSpireNeonGeo = buildMergedBoxesGeo([
      {x: -0.51, y: 0, z: -0.51, w: 0.018, h: 0.92, d: 0.018},
      {x: 0.51, y: 0, z: -0.51, w: 0.018, h: 0.92, d: 0.018},
      {x: -0.51, y: 0, z: 0.51, w: 0.018, h: 0.92, d: 0.018},
      {x: 0.51, y: 0, z: 0.51, w: 0.018, h: 0.92, d: 0.018},
    ]);
    const parapetFrameGeo = buildMergedBoxesGeo([
      {x: 0, y: 0.55, z: 0.48, w: 1.02, h: 1.0, d: 0.036},
      {x: 0, y: 0.55, z: -0.48, w: 1.02, h: 1.0, d: 0.036},
      {x: 0.48, y: 0.55, z: 0, w: 0.036, h: 1.0, d: 1.02},
      {x: -0.48, y: 0.55, z: 0, w: 0.036, h: 1.0, d: 1.02},
    ]);

    const outerGroundMat = new THREE.MeshStandardMaterial({color: '#171b24', roughness: 0.92});
    const bedrockMat = new THREE.MeshStandardMaterial({color: '#090c12', roughness: 0.98, metalness: 0.05});
    const steelGirderMat = new THREE.MeshStandardMaterial({color: '#1b2230', roughness: 0.44, metalness: 0.84});
    const concretePillarMat = new THREE.MeshStandardMaterial({color: '#475569', roughness: 0.88, metalness: 0.14});
    const floorSlabMat = new THREE.MeshStandardMaterial({color: '#333c4c', roughness: 0.92, metalness: 0.12});
    const ceilWarmMat = new THREE.MeshBasicMaterial({color: '#fef3c7', toneMapped: false});
    const ceilCoolMat = new THREE.MeshBasicMaterial({color: '#bae6fd', toneMapped: false});
    const ledgeMats: Record<string, THREE.MeshStandardMaterial> = {
      concreteMidrise: new THREE.MeshStandardMaterial({color: '#8d867d', roughness: 0.78, metalness: 0.28}),
      twinSpire: new THREE.MeshStandardMaterial({color: '#151926', roughness: 0.78, metalness: 0.28}),
      default: new THREE.MeshStandardMaterial({color: '#364357', roughness: 0.78, metalness: 0.28}),
    };
    const colMats: Record<string, THREE.MeshStandardMaterial> = {
      concreteMidrise: new THREE.MeshStandardMaterial({color: '#8d867d', roughness: 0.86, metalness: 0.42}),
      twinSpire: new THREE.MeshStandardMaterial({color: '#151926', roughness: 0.36, metalness: 0.86}),
      default: new THREE.MeshStandardMaterial({color: '#364357', roughness: 0.36, metalness: 0.42}),
    };
    const concreteAccentMat = new THREE.MeshStandardMaterial({color: '#64748b', roughness: 0.86, metalness: 0.18});
    const glassTrimMat = new THREE.MeshBasicMaterial({color: '#38bdf8', transparent: true, opacity: 0.62, toneMapped: false});
    const cyberMagentaMat = new THREE.MeshBasicMaterial({color: '#e879f9', toneMapped: false});
    const billboardFrameMat = new THREE.MeshStandardMaterial({color: '#1e293b', metalness: 0.75, roughness: 0.35});
    const antennaMetalMat = new THREE.MeshStandardMaterial({color: '#cbd5e1', metalness: 0.82, roughness: 0.25});
    const spireMetalMat = new THREE.MeshStandardMaterial({color: '#94a3b8', metalness: 0.86, roughness: 0.22});
    const waterTowerWoodMat = new THREE.MeshStandardMaterial({color: '#785842', roughness: 0.85});
    const waterTowerCapMat = new THREE.MeshStandardMaterial({color: '#334155', roughness: 0.7});
    const waterTowerLegMat = new THREE.MeshStandardMaterial({color: '#1e293b', metalness: 0.75});
    const skylightMat = new THREE.MeshStandardMaterial({
      color: '#bae6fd',
      emissive: '#38bdf8',
      emissiveIntensity: 0.65,
      transparent: true,
      opacity: 0.74,
      metalness: 0.85,
      roughness: 0.14,
    });
    const rubbleBaseMat = new THREE.MeshStandardMaterial({
      color: '#5a616d',
      map: AssetCache.rockTextures.albedo,
      bumpMap: AssetCache.rockTextures.bump,
      bumpScale: 0.28,
      roughnessMap: AssetCache.rockTextures.roughness,
      roughness: 0.95,
      metalness: 0.08,
      flatShading: true,
    });
    const rubbleSlabLightMat = new THREE.MeshStandardMaterial({
      color: '#7a818c',
      map: AssetCache.rockTextures.albedo,
      bumpMap: AssetCache.rockTextures.bump,
      bumpScale: 0.24,
      roughnessMap: AssetCache.rockTextures.roughness,
      roughness: 0.92,
      metalness: 0.1,
      flatShading: true,
    });
    const rubbleSlabDarkMat = new THREE.MeshStandardMaterial({
      color: '#3c434f',
      map: AssetCache.rockTextures.albedo,
      bumpMap: AssetCache.rockTextures.bump,
      bumpScale: 0.26,
      roughnessMap: AssetCache.rockTextures.roughness,
      roughness: 0.94,
      metalness: 0.12,
      flatShading: true,
    });
    const rubbleBeamMat = new THREE.MeshStandardMaterial({color: '#1b202b', roughness: 0.44, metalness: 0.86});

    const trimBasicCache = new Map<string, THREE.MeshBasicMaterial>();
    const trimEmissiveCache = new Map<string, THREE.MeshStandardMaterial>();
    const awningCache = new Map<string, THREE.MeshStandardMaterial>();

    for (const b of CITY_LAYOUT.buildings) {
      if (!trimBasicCache.has(b.roofTrimColor)) {
        trimBasicCache.set(
          b.roofTrimColor,
          new THREE.MeshBasicMaterial({color: b.roofTrimColor, toneMapped: false}),
        );
      }
      if (!trimEmissiveCache.has(b.roofTrimColor)) {
        trimEmissiveCache.set(
          b.roofTrimColor,
          new THREE.MeshStandardMaterial({
            color: b.roofTrimColor,
            emissive: b.roofTrimColor,
            emissiveIntensity: 1.6,
            toneMapped: false,
          }),
        );
      }
      const awnCol = b.awningColor ?? '#1d4ed8';
      if (!awningCache.has(awnCol)) {
        awningCache.set(
          awnCol,
          new THREE.MeshStandardMaterial({color: awnCol, roughness: 0.48}),
        );
      }
    }

    return {
      unitBoxGeo,
      unitSphereGeo,
      unitCylGeo,
      unitConeGeo,
      rubbleBaseGeo,
      fourPillarsStdGeo,
      fourPillarsSpireGeo,
      fourSpireNeonGeo,
      parapetFrameGeo,
      outerGroundMat,
      bedrockMat,
      steelGirderMat,
      concretePillarMat,
      floorSlabMat,
      ceilWarmMat,
      ceilCoolMat,
      ledgeMats,
      colMats,
      concreteAccentMat,
      glassTrimMat,
      cyberMagentaMat,
      billboardFrameMat,
      antennaMetalMat,
      spireMetalMat,
      waterTowerWoodMat,
      waterTowerCapMat,
      waterTowerLegMat,
      skylightMat,
      rubbleBaseMat,
      rubbleSlabLightMat,
      rubbleSlabDarkMat,
      rubbleBeamMat,
      trimBasicCache,
      trimEmissiveCache,
      awningCache,
    };
  }, []);

  useEffect(() => () => {
    roadGeo.dispose();
    disposeCityTexturePack(textures);
    shared.unitBoxGeo.dispose();
    shared.unitSphereGeo.dispose();
    shared.unitCylGeo.dispose();
    shared.unitConeGeo.dispose();
    shared.fourPillarsStdGeo.dispose();
    shared.fourPillarsSpireGeo.dispose();
    shared.fourSpireNeonGeo.dispose();
    shared.parapetFrameGeo.dispose();
    shared.outerGroundMat.dispose();
    shared.bedrockMat.dispose();
    shared.steelGirderMat.dispose();
    shared.concretePillarMat.dispose();
    shared.floorSlabMat.dispose();
    shared.ceilWarmMat.dispose();
    shared.ceilCoolMat.dispose();
    Object.values(shared.ledgeMats).forEach((m) => m.dispose());
    Object.values(shared.colMats).forEach((m) => m.dispose());
    shared.concreteAccentMat.dispose();
    shared.glassTrimMat.dispose();
    shared.cyberMagentaMat.dispose();
    shared.billboardFrameMat.dispose();
    shared.antennaMetalMat.dispose();
    shared.spireMetalMat.dispose();
    shared.waterTowerWoodMat.dispose();
    shared.waterTowerCapMat.dispose();
    shared.waterTowerLegMat.dispose();
    shared.skylightMat.dispose();
    shared.rubbleBaseMat.dispose();
    shared.rubbleSlabLightMat.dispose();
    shared.rubbleSlabDarkMat.dispose();
    shared.rubbleBeamMat.dispose();
    shared.trimBasicCache.forEach((m) => m.dispose());
    shared.trimEmissiveCache.forEach((m) => m.dispose());
    shared.awningCache.forEach((m) => m.dispose());
  }, [roadGeo, shared, textures]);

  const yellowStripesRef = useRef<THREE.InstancedMesh>(null);
  const dashedLanesRef = useRef<THREE.InstancedMesh>(null);
  const crosswalksRef = useRef<THREE.InstancedMesh>(null);
  const sidewalkCurbsRef = useRef<THREE.InstancedMesh>(null);
  const sidewalkSlabsRef = useRef<THREE.InstancedMesh>(null);
  const lampPolesRef = useRef<THREE.InstancedMesh>(null);
  const lampBulbsRef = useRef<THREE.InstancedMesh>(null);
  const hvacBoxesRef = useRef<THREE.InstancedMesh>(null);
  const dustMotesRef = useRef<THREE.InstancedMesh>(null);
  const skylineRingRef = useRef<THREE.InstancedMesh>(null);
  const tierCornicesRef = useRef<THREE.InstancedMesh>(null);
  const tierPillarsRef = useRef<THREE.InstancedMesh>(null);
  const awningsRef = useRef<THREE.InstancedMesh>(null);
  const beaconMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const buildingGroupRefs = useRef<Array<THREE.Group | null>>([]);
  const buildingSkeletonRefs = useRef<Array<THREE.Group | null>>([]);
  const buildingTierRefs = useRef<Array<Array<THREE.Group | null>>>(
    CITY_LAYOUT.buildings.map((b) => Array.from({length: b.tierCount}, () => null)),
  );
  const buildingShadowMeshesRef = useRef<Array<Array<THREE.Mesh | null>>>(
    CITY_LAYOUT.buildings.map((b) => Array.from({length: b.tierCount}, () => null)),
  );
  const shadowUpdateTickRef = useRef(0);
  const rubbleMoundRefs = useRef<Array<THREE.Group | null>>([]);

  // Precomputed flat instance tables for all building tier cornices, corner pillars, and ground awnings!
  const {tierInstMeta, tierSlotMap, awningInstMeta, awningSlotMap} = useMemo(() => {
    const tiers: Array<{
      bIdx: number;
      ti: number;
      x: number;
      yMid: number;
      z: number;
      tw: number;
      td: number;
      tierH: number;
      color: string;
    }> = [];
    const slotMap: number[][] = [];
    const awnings: Array<{
      bIdx: number;
      x: number;
      y: number;
      z: number;
      sx: number;
      sy: number;
      sz: number;
      color: string;
    }> = [];
    const awnMap: number[][] = [];

    CITY_LAYOUT.buildings.forEach((b, bIdx) => {
      const tierCount = b.tierCount;
      const tierH = b.h / tierCount;
      const arch = b.archStyle;
      const trimCol =
        arch === 'concreteMidrise'
          ? '#8d867d'
          : arch === 'twinSpire'
            ? '#151926'
            : '#364357';
      const bSlots: number[] = [];
      for (let ti = 0; ti < tierCount; ti++) {
        const isTop = ti === tierCount - 1;
        const setback =
          arch === 'cyberTower'
            ? ti >= tierCount - 2
              ? 0.72
              : ti >= Math.floor(tierCount * 0.5)
                ? 0.86
                : 1.0
            : arch === 'twinSpire' && isTop
              ? 0.88
              : 1.0;
        const tw = b.w * setback;
        const td = b.d * setback;
        const yMid = (ti + 0.5) * tierH;
        bSlots.push(tiers.length);
        tiers.push({bIdx, ti, x: b.x, yMid, z: b.z, tw, td, tierH, color: trimCol});

        if (ti === 0) {
          const awnCol = b.awningColor ?? '#1d4ed8';
          const aIdx1 = awnings.length;
          awnings.push({
            bIdx,
            x: b.x,
            y: yMid + tierH * 0.14,
            z: b.z + td * 0.5 + 1.55,
            sx: tw * 0.66,
            sy: 0.42,
            sz: 3.1,
            color: awnCol,
          });
          const aIdx2 = awnings.length;
          awnings.push({
            bIdx,
            x: b.x,
            y: yMid + tierH * 0.14,
            z: b.z - td * 0.5 - 1.55,
            sx: tw * 0.66,
            sy: 0.42,
            sz: 3.1,
            color: awnCol,
          });
          awnMap[bIdx] = [aIdx1, aIdx2];
        }
      }
      slotMap.push(bSlots);
    });
    return {
      tierInstMeta: tiers,
      tierSlotMap: slotMap,
      awningInstMeta: awnings,
      awningSlotMap: awnMap,
    };
  }, []);
  const tierVisFlagsRef = useRef<Uint8Array>(new Uint8Array(tierInstMeta.length).fill(1));
  const awningVisFlagsRef = useRef<Uint8Array>(new Uint8Array(awningInstMeta.length).fill(1));

  const cityDustSeeds = useMemo(
    () =>
      Array.from({length: 110}, (_, i) => ({
        x: ((i * 73.1) % 160) - 80,
        y: 0.6 + ((i * 19.7) % 14),
        z: ((i * 47.9) % 160) - 80,
        speed: 0.35 + (i % 5) * 0.14,
        phase: i * 1.13,
        size: 0.065 + (i % 4) * 0.028,
      })),
    [],
  );

  const skyShaderMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: SKY_VERTEX_SHADER,
        fragmentShader: SKY_FRAGMENT_SHADER,
        uniforms: {
          uTime: {value: 0},
          uMode: {value: 1},
          uDarken: {value: 0},
          uSunDir: {value: new THREE.Vector3(0.45, 0.22, -0.86).normalize()},
        },
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
      }),
    [],
  );

  const buildingMaterials = useMemo(
    () =>
      textures.albedos.map(
        (tex, idx) =>
          new THREE.MeshStandardMaterial({
            map: tex,
            emissiveMap: textures.emissives[idx],
            emissive: new THREE.Color('#ffecc4'),
            emissiveIntensity: 1.2,
            roughnessMap: textures.roughnesses[idx],
            roughness: 0.88,
            metalnessMap: textures.metalnesses[idx],
            metalness: 0.78,
            bumpMap: textures.bumps[idx],
            bumpScale: 0.1,
          }),
      ),
    [textures],
  );

  const storefrontMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        map: textures.storefrontAlbedo,
        emissiveMap: textures.storefrontEmissive,
        emissive: new THREE.Color('#ffd980'),
        emissiveIntensity: 1.15,
        roughness: 0.34,
        metalness: 0.36,
      }),
    [textures],
  );

  const billboardMaterials = useMemo(
    () =>
      textures.billboards.map(
        (tex) =>
          new THREE.MeshStandardMaterial({
            map: tex,
            emissiveMap: tex,
            emissive: new THREE.Color('#ffffff'),
            emissiveIntensity: 1.4,
            roughness: 0.22,
            toneMapped: false,
          }),
      ),
    [textures],
  );

  const rooftopHelipadMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        map: textures.rooftopHelipad,
        roughness: 0.85,
        metalness: 0.1,
      }),
    [textures],
  );

  const rooftopGravelMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        map: textures.rooftopGravel,
        roughness: 0.92,
        metalness: 0.05,
      }),
    [textures],
  );

  useEffect(() => () => {
    skyShaderMat.dispose();
    buildingMaterials.forEach((m) => m.dispose());
    storefrontMat.dispose();
    billboardMaterials.forEach((m) => m.dispose());
    rooftopHelipadMat.dispose();
    rooftopGravelMat.dispose();
  }, [
    billboardMaterials,
    buildingMaterials,
    rooftopGravelMat,
    rooftopHelipadMat,
    skyShaderMat,
    storefrontMat,
  ]);

  useFrame(({clock}, delta) => {
    const t = clock.getElapsedTime();
    skyShaderMat.uniforms.uTime.value = t;
    const targetMode =
      lightingPreset === 'day' ? 0 : lightingPreset === 'night' ? 2 : 1;
    skyShaderMat.uniforms.uMode.value = THREE.MathUtils.lerp(
      skyShaderMat.uniforms.uMode.value,
      targetMode,
      Math.min(1, delta * 3.5),
    );
    const targetDark = darkMoodRef ? darkMoodRef.current : 0;
    skyShaderMat.uniforms.uDarken.value = THREE.MathUtils.lerp(
      skyShaderMat.uniforms.uDarken.value,
      targetDark,
      Math.min(1, delta * 3.0),
    );
    const emBoost =
      lightingPreset === 'night' ? 2.1 : lightingPreset === 'day' ? 0.55 : 1.2;
    for (let i = 0; i < buildingMaterials.length; i++) {
      buildingMaterials[i].emissiveIntensity = THREE.MathUtils.lerp(
        buildingMaterials[i].emissiveIntensity,
        emBoost,
        Math.min(1, delta * 3),
      );
    }
    if (beaconMatRef.current) {
      const pulse = 0.65 + 0.35 * Math.sin(t * 3.8);
      beaconMatRef.current.color.setRGB(1.8 * pulse, 0.25 * pulse, 0.42 * pulse);
    }

    // 1. REAL SUNKEN 3D ROAD HOLES: Reset or Carve Vertex Grid from ROAD_CARVE_QUEUE!
    if (lastRoadResetRef.current !== ROAD_CARVE_STATE.resetNonce) {
      lastRoadResetRef.current = ROAD_CARVE_STATE.resetNonce;
      const posAttr = roadGeo.getAttribute('position') as THREE.BufferAttribute;
      const colAttr = roadGeo.getAttribute('color') as THREE.BufferAttribute;
      for (let i = 0; i < posAttr.count; i++) {
        posAttr.setY(i, 0);
        colAttr.setXYZ(i, 1, 1, 1);
      }
      posAttr.needsUpdate = true;
      colAttr.needsUpdate = true;
      roadGeo.computeVertexNormals();
    }
    if (ROAD_CARVE_QUEUE.length > 0) {
      const posAttr = roadGeo.getAttribute('position') as THREE.BufferAttribute;
      const colAttr = roadGeo.getAttribute('color') as THREE.BufferAttribute;
      while (ROAD_CARVE_QUEUE.length > 0) {
        const ev = ROAD_CARVE_QUEUE.shift()!;
        const r = Math.max(2.2, ev.radius);
        const rOuter = r * 1.18;
        const rOuter2 = rOuter * rOuter;
        for (let i = 0; i < posAttr.count; i++) {
          const vx = posAttr.getX(i);
          const vz = posAttr.getZ(i);
          const dx = vx - ev.x;
          const dz = vz - ev.z;
          const d2 = dx * dx + dz * dz;
          if (d2 >= rOuter2) continue;
          const d = Math.sqrt(d2);
          const curY = posAttr.getY(i);
          if (d < r) {
            // Jagged recessed 3D concrete pit bowl (1.2 to 3.0 units deep!)
            const norm = d / r;
            const jag = 0.88 + 0.12 * Math.sin(Math.atan2(dz, dx) * 7 + ev.x);
            const depthHere = -ev.depth * Math.pow(1 - norm * norm, 0.72) * jag;
            if (depthHere < curY) {
              posAttr.setY(i, Math.max(-3.3, depthHere));
            }
            // Darken pit interior & broken concrete walls via vertex color
            const shade = THREE.MathUtils.lerp(0.16, 0.56, norm);
            colAttr.setXYZ(
              i,
              Math.min(colAttr.getX(i), shade),
              Math.min(colAttr.getY(i), shade),
              Math.min(colAttr.getZ(i), shade * 1.05),
            );
          } else if (curY >= -0.05) {
            // Subtle jagged upturned asphalt lip right outside crater edge
            const lipT = 1 - (d - r) / (rOuter - r);
            posAttr.setY(i, Math.min(0.28, curY + lipT * 0.22));
            colAttr.setXYZ(
              i,
              Math.min(colAttr.getX(i), 0.72),
              Math.min(colAttr.getY(i), 0.74),
              Math.min(colAttr.getZ(i), 0.78),
            );
          }
        }
      }
      posAttr.needsUpdate = true;
      colAttr.needsUpdate = true;
      roadGeo.computeVertexNormals();
    }

    // Ambient city dust motes
    if (dustMotesRef.current) {
      for (let i = 0; i < cityDustSeeds.length; i++) {
        const d = cityDustSeeds[i];
        const dx = ((d.x + t * d.speed * 1.8 + 80) % 160) - 80;
        const dy = d.y + Math.sin(t * 0.8 + d.phase) * 0.55;
        const dz = d.z + Math.cos(t * 0.5 + d.phase) * 1.2;
        _mDummy.position.set(dx, dy, dz);
        _mDummy.rotation.set(0, 0, 0);
        _mDummy.scale.set(d.size, d.size, d.size);
        _mDummy.updateMatrix();
        dustMotesRef.current.setMatrixAt(i, _mDummy.matrix);
      }
      dustMotesRef.current.instanceMatrix.needsUpdate = true;
    }

    // 2. MODULAR 5-TO-8 TIER BUILDING SHATTER SYNC + LAZY INTERIOR SKELETON REVEAL + 90u SHADOW CULL!
    shadowUpdateTickRef.current += delta;
    const refreshShadows = shadowUpdateTickRef.current >= 0.25;
    if (refreshShadows) shadowUpdateTickRef.current = 0;
    const px = playerPosRef?.current ? playerPosRef.current.x : 0;
    const pz = playerPosRef?.current ? playerPosRef.current.z : 0;
    const shadowsEnabled = resolveGraphicsBudget(graphicsQuality, isSoftwareGl).shadowsEnabled;
    const shadowRangeSq = 90 * 90;

    const buildings = CITY_LAYOUT.buildings;
    const cornMesh = tierCornicesRef.current;
    const pillMesh = tierPillarsRef.current;
    const awnMesh = awningsRef.current;
    const visFlags = tierVisFlagsRef.current;
    const awnFlags = awningVisFlagsRef.current;
    let tierInstDirty = false;
    let awnInstDirty = false;

    for (let i = 0; i < buildings.length; i++) {
      const b = buildings[i];
      const st = BUILDING_STRUCTURES[i];
      const bGrp = buildingGroupRefs.current[i];
      const skelGrp = buildingSkeletonRefs.current[i];
      const rGrp = rubbleMoundRefs.current[i];
      const tierRefs = buildingTierRefs.current[i];
      const bSlots = tierSlotMap[i];
      if (!st || !bGrp || !rGrp) continue;

      if (st.collapsed) {
        bGrp.visible = false;
        bGrp.position.set(b.x, 0, b.z);
        bGrp.rotation.set(0, 0, 0);
        if (skelGrp) {
          skelGrp.visible = false;
          skelGrp.scale.set(1, 1, 1);
        }
        rGrp.visible = true;
        rGrp.scale.set(1, 1, 1);
        if (bSlots) {
          for (let ti = 0; ti < bSlots.length; ti++) {
            const slotIdx = bSlots[ti];
            if (visFlags[slotIdx] !== 0) {
              visFlags[slotIdx] = 0;
              tierInstDirty = true;
              _mDummy.position.set(0, -999, 0);
              _mDummy.rotation.set(0, 0, 0);
              _mDummy.scale.set(0.0001, 0.0001, 0.0001);
              _mDummy.updateMatrix();
              cornMesh?.setMatrixAt(slotIdx, _mDummy.matrix);
              pillMesh?.setMatrixAt(slotIdx, _mDummy.matrix);
            }
          }
        }
        const aSlots = awningSlotMap[i];
        if (aSlots && awnMesh) {
          for (const aIdx of aSlots) {
            if (awnFlags[aIdx] !== 0) {
              awnFlags[aIdx] = 0;
              awnInstDirty = true;
              _mDummy.position.set(0, -999, 0);
              _mDummy.scale.set(0.0001, 0.0001, 0.0001);
              _mDummy.updateMatrix();
              awnMesh.setMatrixAt(aIdx, _mDummy.matrix);
            }
          }
        }
      } else if (st.collapsing) {
        const pose = evaluateTowerFallPose(
          st.collapseElapsed,
          b.h,
          st.tierCount,
          st.breakTierIdx,
          st.tiltDirX,
          st.tiltDirZ,
        );
        bGrp.visible = pose.towerVisible;
        bGrp.position.set(b.x + pose.offsetX, pose.offsetY, b.z + pose.offsetZ);
        bGrp.rotation.set(pose.rotX, 0, pose.rotZ);

        if (skelGrp) {
          skelGrp.visible = pose.skelVisible;
          skelGrp.scale.set(1, pose.skelScaleY, 1);
        }

        rGrp.visible = pose.rubbleVisible;
        if (pose.rubbleVisible) {
          rGrp.scale.set(1, pose.rubbleScaleY, 1);
        }

        const tierH = b.h / st.tierCount;
        if (tierRefs) {
          for (let ti = 0; ti < tierRefs.length; ti++) {
            const tm = tierRefs[ti];
            const tp = pose.tiers[ti];
            if (!tm || !tp) continue;
            const yMid = (ti + 0.5) * tierH;
            // Crack open the fault tier cleanly after initial shudder so interior steel girders snap into view!
            const crackedOpen = ti === st.breakTierIdx && st.collapseElapsed > 0.24;
            tm.visible = tp.visible && !crackedOpen;
            tm.position.set(tp.slideX, yMid + tp.yOffset, tp.slideZ);
            tm.rotation.set(tp.rotX, tp.rotY, tp.rotZ);
            tm.scale.set(tp.scaleX, tp.scaleY, tp.scaleZ);
          }
        }

        // Immediately hide static instanced exterior cornices, corner pillars & awnings so zero floating artifacts remain
        if (bSlots) {
          for (let ti = 0; ti < bSlots.length; ti++) {
            const slotIdx = bSlots[ti];
            if (visFlags[slotIdx] !== 0) {
              visFlags[slotIdx] = 0;
              tierInstDirty = true;
              _mDummy.position.set(0, -999, 0);
              _mDummy.rotation.set(0, 0, 0);
              _mDummy.scale.set(0.0001, 0.0001, 0.0001);
              _mDummy.updateMatrix();
              cornMesh?.setMatrixAt(slotIdx, _mDummy.matrix);
              pillMesh?.setMatrixAt(slotIdx, _mDummy.matrix);
            }
          }
        }
        const aSlots = awningSlotMap[i];
        if (aSlots && awnMesh) {
          for (const aIdx of aSlots) {
            if (awnFlags[aIdx] !== 0) {
              awnFlags[aIdx] = 0;
              awnInstDirty = true;
              _mDummy.position.set(0, -999, 0);
              _mDummy.scale.set(0.0001, 0.0001, 0.0001);
              _mDummy.updateMatrix();
              awnMesh.setMatrixAt(aIdx, _mDummy.matrix);
            }
          }
        }
      } else {
        bGrp.visible = true;
        bGrp.position.set(b.x, 0, b.z);
        bGrp.rotation.set(0, 0, 0);
        rGrp.visible = false;
        let anyBreached = false;
        const tierH = b.h / st.tierCount;
        if (tierRefs) {
          for (let ti = 0; ti < tierRefs.length; ti++) {
            const intact = st.tierIntact[ti] !== false;
            if (!intact) anyBreached = true;
            const tm = tierRefs[ti];
            if (tm) {
              tm.visible = intact;
              const yMid = (ti + 0.5) * tierH;
              if (tm.position.x !== 0 || tm.position.y !== yMid || tm.position.z !== 0) {
                tm.position.set(0, yMid, 0);
                tm.rotation.set(0, 0, 0);
                tm.scale.set(1, 1, 1);
              }
            }
            const slotIdx = bSlots ? bSlots[ti] : -1;
            if (slotIdx >= 0) {
              const want = intact ? 1 : 0;
              if (visFlags[slotIdx] !== want) {
                visFlags[slotIdx] = want;
                tierInstDirty = true;
                if (want === 1) {
                  const meta = tierInstMeta[slotIdx];
                  _mDummy.rotation.set(0, 0, 0);
                  _mDummy.position.set(meta.x, meta.yMid - meta.tierH * 0.5 + 0.28, meta.z);
                  _mDummy.scale.set(meta.tw + 0.45, 0.54, meta.td + 0.45);
                  _mDummy.updateMatrix();
                  cornMesh?.setMatrixAt(slotIdx, _mDummy.matrix);
                  _mDummy.position.set(meta.x, meta.yMid, meta.z);
                  _mDummy.scale.set(meta.tw, meta.tierH, meta.td);
                  _mDummy.updateMatrix();
                  pillMesh?.setMatrixAt(slotIdx, _mDummy.matrix);
                } else {
                  _mDummy.position.set(0, -999, 0);
                  _mDummy.rotation.set(0, 0, 0);
                  _mDummy.scale.set(0.0001, 0.0001, 0.0001);
                  _mDummy.updateMatrix();
                  cornMesh?.setMatrixAt(slotIdx, _mDummy.matrix);
                  pillMesh?.setMatrixAt(slotIdx, _mDummy.matrix);
                }
              }
            }
          }
        }
        const aSlots = awningSlotMap[i];
        const groundIntact = st.tierIntact[0] !== false ? 1 : 0;
        if (aSlots && awnMesh) {
          for (const aIdx of aSlots) {
            if (awnFlags[aIdx] !== groundIntact) {
              awnFlags[aIdx] = groundIntact;
              awnInstDirty = true;
              if (groundIntact === 1) {
                const am = awningInstMeta[aIdx];
                _mDummy.position.set(am.x, am.y, am.z);
                _mDummy.rotation.set(0, 0, 0);
                _mDummy.scale.set(am.sx, am.sy, am.sz);
                _mDummy.updateMatrix();
                awnMesh.setMatrixAt(aIdx, _mDummy.matrix);
              } else {
                _mDummy.position.set(0, -999, 0);
                _mDummy.scale.set(0.0001, 0.0001, 0.0001);
                _mDummy.updateMatrix();
                awnMesh.setMatrixAt(aIdx, _mDummy.matrix);
              }
            }
          }
        }
        // Only render hollow interior girders/slabs/lights once a building tier is actually breached!
        if (skelGrp) {
          skelGrp.visible = anyBreached;
          skelGrp.scale.set(1, 1, 1);
        }
        if (refreshShadows) {
          const dx = b.x - px;
          const dz = b.z - pz;
          const nearCast = shadowsEnabled && dx * dx + dz * dz <= shadowRangeSq;
          const sMeshes = buildingShadowMeshesRef.current[i];
          if (sMeshes) {
            for (let ti = 0; ti < sMeshes.length; ti++) {
              const sm = sMeshes[ti];
              if (sm) sm.castShadow = nearCast;
            }
          }
        }
      }
    }
    if (tierInstDirty) {
      if (cornMesh) cornMesh.instanceMatrix.needsUpdate = true;
      if (pillMesh) pillMesh.instanceMatrix.needsUpdate = true;
    }
    if (awnInstDirty && awnMesh) {
      awnMesh.instanceMatrix.needsUpdate = true;
    }
  });

  const {yellowStripeData, dashedLaneData, crosswalkData} = useMemo(() => {
    const yellows: Array<{x: number; z: number; sx: number; sz: number}> = [];
    const dashes: Array<{x: number; z: number; sx: number; sz: number}> = [];
    const crosses: Array<{x: number; z: number; sx: number; sz: number}> = [];
    const rcs = CITY_LAYOUT.roadCenters;
    const isNearInt = (coord: number) =>
      rcs.some((c) => Math.abs(coord - c) < STREET_WIDTH * 0.6);
    const span = CITY_HALF_EXTENT - 8;

    for (const rc of rcs) {
      for (let z = -span; z <= span; z += 14) {
        if (isNearInt(z)) continue;
        if (Math.abs(rc) < 56 && Math.abs(z) < 56) continue;
        yellows.push({x: rc - 0.26, z, sx: 0.2, sz: 12.2});
        yellows.push({x: rc + 0.26, z, sx: 0.2, sz: 12.2});
        dashes.push({x: rc - 4.0, z, sx: 0.2, sz: 5.0});
        dashes.push({x: rc + 4.0, z, sx: 0.2, sz: 5.0});
      }
      for (let x = -span; x <= span; x += 14) {
        if (isNearInt(x)) continue;
        if (Math.abs(x) < 56 && Math.abs(rc) < 56) continue;
        yellows.push({x, z: rc - 0.26, sx: 12.2, sz: 0.2});
        yellows.push({x, z: rc + 0.26, sx: 12.2, sz: 0.2});
        dashes.push({x, z: rc - 4.0, sx: 5.0, sz: 0.2});
        dashes.push({x, z: rc + 4.0, sx: 5.0, sz: 0.2});
      }
    }

    const crossOff = STREET_WIDTH * 0.56;
    const barOffsets = [-4.8, -2.4, 0, 2.4, 4.8];
    for (let ix = 1; ix < rcs.length - 1; ix++) {
      for (let iz = 1; iz < rcs.length - 1; iz++) {
        const rx = rcs[ix];
        const rz = rcs[iz];
        if (Math.abs(rx) < 56 && Math.abs(rz) < 56) continue;
        for (const side of [-1, 1]) {
          for (const bo of barOffsets) {
            crosses.push({x: rx + bo, z: rz + side * crossOff, sx: 0.85, sz: 2.6});
            crosses.push({x: rx + side * crossOff, z: rz + bo, sx: 2.6, sz: 0.85});
          }
        }
      }
    }
    return {
      yellowStripeData: yellows,
      dashedLaneData: dashes,
      crosswalkData: crosses,
    };
  }, []);

  const skylineRing = useMemo(() => {
    const items: Array<{x: number; z: number; w: number; h: number; d: number}> = [];
    for (let i = 0; i < 40; i++) {
      const ang = (i / 40) * Math.PI * 2;
      const dist = CITY_HALF_EXTENT + 75 + (i % 3) * 22;
      items.push({
        x: Math.cos(ang) * dist,
        z: Math.sin(ang) * dist,
        w: 22 + (i % 4) * 7,
        h: 40 + ((i * 31) % 85),
        d: 22 + ((i + 2) % 4) * 7,
      });
    }
    return items;
  }, []);

  useEffect(() => {
    const fill = (
      mesh: THREE.InstancedMesh | null,
      list: Array<{x: number; z: number; sx: number; sz: number}>,
      y: number,
    ) => {
      if (!mesh) return;
      list.forEach((it, i) => {
        _mDummy.position.set(it.x, y, it.z);
        _mDummy.rotation.set(0, 0, 0);
        _mDummy.scale.set(it.sx, 1, it.sz);
        _mDummy.updateMatrix();
        mesh.setMatrixAt(i, _mDummy.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    };
    fill(yellowStripesRef.current, yellowStripeData, 0.03);
    fill(dashedLanesRef.current, dashedLaneData, 0.03);
    fill(crosswalksRef.current, crosswalkData, 0.032);

    if (sidewalkCurbsRef.current && sidewalkSlabsRef.current) {
      CITY_LAYOUT.sidewalks.forEach((sw, i) => {
        _mDummy.position.set(sw.x, 0.075, sw.z);
        _mDummy.rotation.set(0, 0, 0);
        _mDummy.scale.set(sw.w + 0.5, 0.15, sw.d + 0.5);
        _mDummy.updateMatrix();
        sidewalkCurbsRef.current!.setMatrixAt(i, _mDummy.matrix);

        _mDummy.position.set(sw.x, 0.12, sw.z);
        _mDummy.scale.set(sw.w, 0.18, sw.d);
        _mDummy.updateMatrix();
        sidewalkSlabsRef.current!.setMatrixAt(i, _mDummy.matrix);
      });
      sidewalkCurbsRef.current.instanceMatrix.needsUpdate = true;
      sidewalkSlabsRef.current.instanceMatrix.needsUpdate = true;
    }

    if (lampPolesRef.current && lampBulbsRef.current) {
      CITY_LAYOUT.lamps.forEach((lamp, i) => {
        _mDummy.position.set(lamp.x, 3.6, lamp.z);
        _mDummy.rotation.set(0, lamp.rotY, 0);
        _mDummy.scale.set(1, 1, 1);
        _mDummy.updateMatrix();
        lampPolesRef.current!.setMatrixAt(i, _mDummy.matrix);

        _mDummy.position.set(
          lamp.x + Math.sin(lamp.rotY) * 1.1,
          7.1,
          lamp.z + Math.cos(lamp.rotY) * 1.1,
        );
        _mDummy.scale.set(1, 1, 1);
        _mDummy.updateMatrix();
        lampBulbsRef.current!.setMatrixAt(i, _mDummy.matrix);
      });
      lampPolesRef.current.instanceMatrix.needsUpdate = true;
      lampBulbsRef.current.instanceMatrix.needsUpdate = true;
    }

    if (hvacBoxesRef.current) {
      CITY_LAYOUT.hvacUnits.forEach((hv, i) => {
        _mDummy.position.set(hv.x, hv.y, hv.z);
        _mDummy.rotation.set(0, hv.rotY, 0);
        _mDummy.scale.set(hv.w, hv.h, hv.d);
        _mDummy.updateMatrix();
        hvacBoxesRef.current!.setMatrixAt(i, _mDummy.matrix);
      });
      hvacBoxesRef.current.instanceMatrix.needsUpdate = true;
    }

    if (skylineRingRef.current) {
      skylineRing.forEach((s, i) => {
        _mDummy.position.set(s.x, s.h / 2, s.z);
        _mDummy.rotation.set(0, 0, 0);
        _mDummy.scale.set(s.w, s.h, s.d);
        _mDummy.updateMatrix();
        skylineRingRef.current!.setMatrixAt(i, _mDummy.matrix);
      });
      skylineRingRef.current.instanceMatrix.needsUpdate = true;
    }

    // Populate Instanced Building Cornices, Corner Pillars & Ground Awnings (cuts ~550+ draw calls!)
    const tmpCol = new THREE.Color();
    if (tierCornicesRef.current && tierPillarsRef.current) {
      tierInstMeta.forEach((meta, i) => {
        _mDummy.rotation.set(0, 0, 0);
        _mDummy.position.set(meta.x, meta.yMid - meta.tierH * 0.5 + 0.28, meta.z);
        _mDummy.scale.set(meta.tw + 0.45, 0.54, meta.td + 0.45);
        _mDummy.updateMatrix();
        tierCornicesRef.current!.setMatrixAt(i, _mDummy.matrix);
        tmpCol.set(meta.color);
        tierCornicesRef.current!.setColorAt(i, tmpCol);

        _mDummy.position.set(meta.x, meta.yMid, meta.z);
        _mDummy.scale.set(meta.tw, meta.tierH, meta.td);
        _mDummy.updateMatrix();
        tierPillarsRef.current!.setMatrixAt(i, _mDummy.matrix);
        tierPillarsRef.current!.setColorAt(i, tmpCol);
      });
      tierCornicesRef.current.instanceMatrix.needsUpdate = true;
      if (tierCornicesRef.current.instanceColor) tierCornicesRef.current.instanceColor.needsUpdate = true;
      tierPillarsRef.current.instanceMatrix.needsUpdate = true;
      if (tierPillarsRef.current.instanceColor) tierPillarsRef.current.instanceColor.needsUpdate = true;
    }
    if (awningsRef.current) {
      awningInstMeta.forEach((am, i) => {
        _mDummy.position.set(am.x, am.y, am.z);
        _mDummy.rotation.set(0, 0, 0);
        _mDummy.scale.set(am.sx, am.sy, am.sz);
        _mDummy.updateMatrix();
        awningsRef.current!.setMatrixAt(i, _mDummy.matrix);
        tmpCol.set(am.color);
        awningsRef.current!.setColorAt(i, tmpCol);
      });
      awningsRef.current.instanceMatrix.needsUpdate = true;
      if (awningsRef.current.instanceColor) awningsRef.current.instanceColor.needsUpdate = true;
    }
  }, [awningInstMeta, crosswalkData, dashedLaneData, skylineRing, tierInstMeta, yellowStripeData]);

  const shadowsAllowed = resolveGraphicsBudget(graphicsQuality, isSoftwareGl).shadowsEnabled;

  return (
    <group>
      {/* Sunset-to-Neon-Dusk Gradient Sky Dome */}
      <mesh position={[0, 10, 0]} material={skyShaderMat}>
        <sphereGeometry args={[760, 32, 20]} />
      </mesh>

      {/* REAL SUNKEN 3D ROAD SURFACE: Subdivided 168x168 Vertex-Grid Weathered Wet Asphalt! */}
      <mesh geometry={roadGeo} receiveShadow>
        <meshStandardMaterial
          map={textures.asphalt}
          bumpMap={textures.asphaltBump}
          bumpScale={0.05}
          roughnessMap={textures.asphaltRoughness}
          roughness={0.94}
          metalness={0.22}
          vertexColors
        />
      </mesh>

      {/* Solid Dark Underground Bedrock Backing Beneath Sunken 3D Pits + Outer Ground Skirt */}
      <mesh
        position={[0, -3.7, 0]}
        scale={[920, 0.6, 920]}
        geometry={shared.unitBoxGeo}
        material={shared.bedrockMat}
        receiveShadow
      />
      {/* Outer Horizon Ground Ring Outside 420x420 Carved Arena */}
      <mesh
        position={[0, -0.02, -335]}
        scale={[920, 0.1, 250]}
        geometry={shared.unitBoxGeo}
        material={shared.outerGroundMat}
        receiveShadow
      />
      <mesh
        position={[0, -0.02, 335]}
        scale={[920, 0.1, 250]}
        geometry={shared.unitBoxGeo}
        material={shared.outerGroundMat}
        receiveShadow
      />
      <mesh
        position={[-335, -0.02, 0]}
        scale={[250, 0.1, 420]}
        geometry={shared.unitBoxGeo}
        material={shared.outerGroundMat}
        receiveShadow
      />
      <mesh
        position={[335, -0.02, 0]}
        scale={[250, 0.1, 420]}
        geometry={shared.unitBoxGeo}
        material={shared.outerGroundMat}
        receiveShadow
      />

      {/* Ambient Drifting City Dust Motes Catching Streetlights */}
      <instancedMesh
        ref={dustMotesRef}
        args={[undefined, undefined, cityDustSeeds.length]}
        frustumCulled={false}>
        <sphereGeometry args={[1, 5, 5]} />
        <meshBasicMaterial
          color="#fde68a"
          transparent
          opacity={0.34}
          depthWrite={false}
          toneMapped={false}
        />
      </instancedMesh>

      {/* Instanced Double-Yellow Centerlines, White Dashed Lanes & Crosswalks */}
      <instancedMesh
        ref={yellowStripesRef}
        args={[undefined, undefined, Math.max(1, yellowStripeData.length)]}>
        <boxGeometry args={[1, 0.03, 1]} />
        <meshBasicMaterial color="#fbbf24" />
      </instancedMesh>
      <instancedMesh
        ref={dashedLanesRef}
        args={[undefined, undefined, Math.max(1, dashedLaneData.length)]}>
        <boxGeometry args={[1, 0.03, 1]} />
        <meshBasicMaterial color="#e2e8f0" />
      </instancedMesh>
      <instancedMesh
        ref={crosswalksRef}
        args={[undefined, undefined, Math.max(1, crosswalkData.length)]}>
        <boxGeometry args={[1, 0.03, 1]} />
        <meshBasicMaterial color="#f1f5f9" />
      </instancedMesh>

      {/* Instanced Sidewalks & Curbs */}
      <instancedMesh
        ref={sidewalkCurbsRef}
        args={[undefined, undefined, Math.max(1, CITY_LAYOUT.sidewalks.length)]}
        receiveShadow>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#5c6678" roughness={0.9} />
      </instancedMesh>
      <instancedMesh
        ref={sidewalkSlabsRef}
        args={[undefined, undefined, Math.max(1, CITY_LAYOUT.sidewalks.length)]}
        receiveShadow>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial
          map={textures.sidewalk}
          bumpMap={textures.sidewalkBump}
          bumpScale={0.04}
          roughness={0.82}
          metalness={0.06}
        />
      </instancedMesh>

      {/* Central Boss Battleground Arena Glowing Rings (Open center so sunken 3D road pits carve directly in the arena!) */}
      <group position={[0, 0.045, 0]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[35.5, 37.6, 48]} />
          <meshBasicMaterial color="#38bdf8" toneMapped={false} />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[15.5, 16.4, 36]} />
          <meshBasicMaterial color="#fbbf24" toneMapped={false} />
        </mesh>
      </group>

      {/* 5 DISTINCT CITY ARCHITECTURAL STYLES — MODULAR 5-TO-8 TIER SHATTERABLE BUILDINGS (Pooled Geo/Mat + Lazy Interiors)! */}
      {CITY_LAYOUT.buildings.map((b, bIdx) => {
        const rubbleH = BUILDING_STRUCTURES[bIdx]?.rubbleHeight ?? 3.2;
        const tierCount = b.tierCount;
        const tierH = b.h / tierCount;
        const arch = b.archStyle;
        const bbSide = b.billboardSide ?? 0;
        const bbWidth = Math.min(11, (bbSide % 2 === 0 ? b.w : b.d) * 0.72);
        const bbY = Math.min(b.h - 4.5, Math.max(8, b.h * 0.62));
        const bbPos: [number, number, number] =
          bbSide === 0
            ? [0, bbY, b.d / 2 + 0.28]
            : bbSide === 1
              ? [b.w / 2 + 0.28, bbY, 0]
              : bbSide === 2
                ? [0, bbY, -b.d / 2 - 0.28]
                : [-b.w / 2 - 0.28, bbY, 0];
        const bbRotY = (bbSide * Math.PI) / 2;
        const styleKey =
          arch === 'concreteMidrise'
            ? 'concreteMidrise'
            : arch === 'twinSpire'
              ? 'twinSpire'
              : 'default';
        const ledgeMat = shared.ledgeMats[styleKey];
        const colMat = shared.colMats[styleKey];
        const trimBasicMat = shared.trimBasicCache.get(b.roofTrimColor)!;
        const trimEmissiveMat = shared.trimEmissiveCache.get(b.roofTrimColor)!;
        const awningMat = shared.awningCache.get(b.awningColor ?? '#1d4ed8')!;
        const rubbleRad = Math.min(b.w, b.d);

        return (
          <React.Fragment key={b.id}>
            <group
              ref={(el) => {
                buildingGroupRefs.current[bIdx] = el;
              }}
              position={[b.x, 0, b.z]}>
              {/* TRUE HOLLOW INTERIOR STRUCTURAL SKELETON (Hidden until first tier breach to save ~700 draw calls!) */}
              <group
                ref={(el) => {
                  buildingSkeletonRefs.current[bIdx] = el;
                }}
                visible={false}>
                {[
                  [-b.w * 0.42, -b.d * 0.42, 0.82],
                  [b.w * 0.42, -b.d * 0.42, 0.82],
                  [-b.w * 0.42, b.d * 0.42, 0.82],
                  [b.w * 0.42, b.d * 0.42, 0.82],
                  [-b.w * 0.18, 0, 1.15],
                  [b.w * 0.18, 0, 1.15],
                ].map(([gx, gz, gw], gi) => (
                  <mesh
                    key={`gcol-${bIdx}-${gi}`}
                    position={[gx, b.h * 0.48, gz]}
                    scale={[gw, b.h * 0.96, gw]}
                    geometry={shared.unitBoxGeo}
                    material={gi < 4 ? shared.steelGirderMat : shared.concretePillarMat}
                  />
                ))}
                {Array.from({length: tierCount}, (_, si) => {
                  const floorY = si * tierH + 0.32;
                  const ceilY = (si + 1) * tierH - 0.35;
                  return (
                    <group key={`skel-fl-${bIdx}-${si}`}>
                      <mesh
                        position={[0, floorY, 0]}
                        scale={[b.w * 0.88, 0.56, b.d * 0.88]}
                        geometry={shared.unitBoxGeo}
                        material={shared.floorSlabMat}
                        receiveShadow
                      />
                      <mesh
                        position={[0, ceilY, 0]}
                        scale={[b.w * 0.54, 0.16, 0.62]}
                        geometry={shared.unitBoxGeo}
                        material={si % 2 === 0 ? shared.ceilWarmMat : shared.ceilCoolMat}
                      />
                    </group>
                  );
                })}
              </group>

              {/* Stack of 5 to 8 Multi-Layered Architectural Exterior Floor Tiers */}
              {Array.from({length: tierCount}, (_, ti) => {
                const yMid = (ti + 0.5) * tierH;
                const isGround = ti === 0;
                const isTop = ti === tierCount - 1;
                const setback =
                  arch === 'cyberTower'
                    ? ti >= tierCount - 2
                      ? 0.72
                      : ti >= Math.floor(tierCount * 0.5)
                        ? 0.86
                        : 1.0
                    : arch === 'twinSpire' && isTop
                      ? 0.88
                      : 1.0;
                const tw = b.w * setback;
                const td = b.d * setback;

                return (
                  <group
                    key={`tier-${bIdx}-${ti}`}
                    ref={(el) => {
                      if (buildingTierRefs.current[bIdx]) {
                        buildingTierRefs.current[bIdx][ti] = el;
                      }
                    }}
                    position={[0, yMid, 0]}>
                    {/* Recessed Dark Reflective Curtain-Wall / Facade Core */}
                    <mesh
                      ref={(el) => {
                        if (buildingShadowMeshesRef.current[bIdx]) {
                          buildingShadowMeshesRef.current[bIdx][ti] = el;
                        }
                      }}
                      scale={[tw - 0.55, tierH - 0.52, td - 0.55]}
                      castShadow={shadowsAllowed}
                      receiveShadow
                      geometry={shared.unitBoxGeo}
                      material={
                        isGround
                          ? storefrontMat
                          : buildingMaterials[b.paletteIdx % buildingMaterials.length]
                      }
                    />

                    {/* Architectural Style-Specific Exterior Accents (Rendered on inner arena-adjacent ring to keep far perimeter fog fast!) */}
                    {Math.hypot(b.x, b.z) < 138 && arch === 'glassTower' && !isGround && (
                      <mesh
                        position={[0, -tierH * 0.42, 0]}
                        scale={[tw + 0.55, 0.22, td + 0.55]}
                        geometry={shared.unitBoxGeo}
                        material={shared.glassTrimMat}
                      />
                    )}

                    {Math.hypot(b.x, b.z) < 138 && arch === 'cyberTower' && (
                      <>
                        <mesh
                          position={[tw * 0.5 + 0.18, 0, td * 0.3]}
                          scale={[0.26, tierH * 0.78, 0.9]}
                          geometry={shared.unitBoxGeo}
                          material={trimBasicMat}
                        />
                        <mesh
                          position={[-tw * 0.5 - 0.18, 0, -td * 0.3]}
                          scale={[0.26, tierH * 0.78, 0.9]}
                          geometry={shared.unitBoxGeo}
                          material={shared.cyberMagentaMat}
                        />
                      </>
                    )}

                    {Math.hypot(b.x, b.z) < 138 && arch === 'concreteMidrise' && !isGround && (
                      <mesh
                        position={[0, -tierH * 0.36, 0]}
                        scale={[tw + 1.25, 0.44, td + 1.25]}
                        geometry={shared.unitBoxGeo}
                        material={shared.concreteAccentMat}
                      />
                    )}

                    {Math.hypot(b.x, b.z) < 138 && arch === 'twinSpire' && (
                      <mesh
                        scale={[tw, tierH, td]}
                        geometry={shared.fourSpireNeonGeo}
                        material={trimBasicMat}
                      />
                    )}

                    {/* Top-Tier Detailed Rooftop (Merged Parapet Frame, Helipads, Water Towers, Skylights & Antennas) */}
                    {isTop && (
                      <group position={[0, tierH * 0.5, 0]}>
                        <mesh
                          position={[0, 0.08, 0]}
                          scale={[tw - 0.45, 0.16, td - 0.45]}
                          receiveShadow
                          geometry={shared.unitBoxGeo}
                          material={b.hasHelipad ? rooftopHelipadMat : rooftopGravelMat}
                        />
                        {/* 4 Raised Rooftop Parapet Perimeter Walls Merged into 1 Draw Call */}
                        <mesh
                          scale={[tw, 1, td]}
                          geometry={shared.parapetFrameGeo}
                          material={ledgeMat}
                        />
                        <mesh
                          position={[0, -0.18, 0]}
                          scale={[tw + 0.3, 0.32, td + 0.3]}
                          geometry={shared.unitBoxGeo}
                          material={trimEmissiveMat}
                        />

                        {arch === 'glassTower' && (
                          <group position={[tw * 0.26, 0.16, td * 0.26]}>
                            <mesh
                              position={[0, 5.4, 0]}
                              scale={[0.16, 10.8, 0.16]}
                              geometry={shared.unitCylGeo}
                              material={shared.antennaMetalMat}
                            />
                            <mesh position={[0, 11.0, 0]} scale={[0.52, 0.52, 0.52]} geometry={shared.unitSphereGeo}>
                              <meshBasicMaterial ref={beaconMatRef} color="#ff3b5c" toneMapped={false} />
                            </mesh>
                          </group>
                        )}

                        {arch === 'concreteMidrise' && (
                          <group position={[tw * 0.24, 0.16, -td * 0.22]}>
                            <mesh
                              position={[0, 3.6, 0]}
                              scale={[2.1, 3.2, 2.1]}
                              castShadow={shadowsAllowed}
                              geometry={shared.unitCylGeo}
                              material={shared.waterTowerWoodMat}
                            />
                            <mesh
                              position={[0, 5.7, 0]}
                              scale={[2.25, 1.4, 2.25]}
                              geometry={shared.unitConeGeo}
                              material={shared.waterTowerCapMat}
                            />
                            {[-1.2, 1.2].map((lx, li) => (
                              <mesh
                                key={`wtl-${li}`}
                                position={[lx, 1.1, 0]}
                                scale={[0.26, 2.2, 0.26]}
                                geometry={shared.unitBoxGeo}
                                material={shared.waterTowerLegMat}
                              />
                            ))}
                          </group>
                        )}

                        {arch === 'commercialPlaza' && (
                          <mesh
                            position={[0, 1.8, 0]}
                            rotation={[0, 0, Math.PI / 2]}
                            material={shared.skylightMat}>
                            <cylinderGeometry args={[tw * 0.26, tw * 0.26, td * 0.62, 12, 1, false, 0, Math.PI]} />
                          </mesh>
                        )}

                        {arch === 'twinSpire' && (
                          <>
                            {[-tw * 0.24, tw * 0.24].map((sx, si) => (
                              <group key={`tsp-${si}`} position={[sx, 0.16, 0]}>
                                <mesh
                                  position={[0, 7.2, 0]}
                                  scale={[0.26, 14.4, 0.26]}
                                  geometry={shared.unitCylGeo}
                                  material={shared.spireMetalMat}
                                />
                                <mesh
                                  position={[0, 14.6, 0]}
                                  scale={[0.48, 0.48, 0.48]}
                                  geometry={shared.unitSphereGeo}
                                  material={trimBasicMat}
                                />
                              </group>
                            ))}
                          </>
                        )}
                      </group>
                    )}
                  </group>
                );
              })}

              {/* Rooftop / Facade Neon Holo-Billboard */}
              {b.hasBillboard && (
                <group position={bbPos} rotation={[0, bbRotY, 0]}>
                  <mesh
                    position={[0, 0, -0.09]}
                    scale={[bbWidth + 0.35, 3.6, 0.16]}
                    geometry={shared.unitBoxGeo}
                    material={shared.billboardFrameMat}
                  />
                  <mesh
                    material={
                      billboardMaterials[
                        (b.billboardIdx ?? 0) % billboardMaterials.length
                      ]
                    }>
                    <planeGeometry args={[bbWidth, 3.2]} />
                  </mesh>
                </group>
              )}
            </group>

            {/* Permanent Sculpted Jagged 3D Rubble Heap, Chiseled Concrete Boulders, Fractured Slabs & Twisted Steel I-Beams */}
            <group
              ref={(el) => {
                rubbleMoundRefs.current[bIdx] = el;
              }}
              position={[b.x, 0, b.z]}
              visible={false}>
              <mesh
                position={[0, rubbleH * 0.46, 0]}
                scale={[rubbleRad * 1.08, rubbleH, rubbleRad * 1.08]}
                geometry={shared.rubbleBaseGeo}
                material={shared.rubbleBaseMat}
                receiveShadow
                castShadow={shadowsAllowed}
              />
              {[
                [-b.w * 0.24, rubbleH * 0.62, -b.d * 0.18, 0.38, 0.42, -0.32, b.w * 0.44, 0.92, b.d * 0.36],
                [b.w * 0.22, rubbleH * 0.56, b.d * 0.19, -0.44, 0.85, 0.34, b.w * 0.42, 0.86, b.d * 0.34],
                [b.w * 0.12, rubbleH * 0.84, -b.d * 0.16, 0.28, -0.64, 0.46, b.w * 0.32, 0.78, b.d * 0.3],
                [-b.w * 0.19, rubbleH * 0.48, b.d * 0.24, -0.32, 1.15, -0.38, b.w * 0.36, 0.82, b.d * 0.32],
                [0.04 * b.w, rubbleH * 0.32, b.d * 0.38, 0.52, 0.25, 0.18, b.w * 0.3, 0.7, b.d * 0.26],
              ].map((sl, si) => (
                <mesh
                  key={`rslab-${bIdx}-${si}`}
                  position={[sl[0], sl[1], sl[2]]}
                  rotation={[sl[3], sl[4], sl[5]]}
                  scale={[sl[6], sl[7], sl[8]]}
                  geometry={AssetCache.fracturedSlabGeo}
                  material={si % 2 === 0 ? shared.rubbleSlabLightMat : shared.rubbleSlabDarkMat}
                  castShadow={shadowsAllowed}
                  receiveShadow
                />
              ))}
              {/* Chiseled Craggy Concrete Boulders ringing the debris skirt */}
              {[
                [-b.w * 0.42, 0.95, b.d * 0.18, 0.4, 1.2, 0.3, 2.3, 1.65, 2.1],
                [b.w * 0.38, 1.05, -b.d * 0.24, -0.5, 0.6, 0.9, 2.5, 1.85, 2.2],
                [b.w * 0.18, 0.85, b.d * 0.42, 0.7, -0.8, 0.2, 2.1, 1.45, 1.95],
                [-b.w * 0.26, 1.2, -b.d * 0.38, -0.3, 1.7, -0.6, 2.4, 1.75, 2.15],
                [0, rubbleH * 0.96, 0.05, 0.6, 0.3, -0.4, 2.2, 1.7, 2.0],
              ].map((rk, ri) => (
                <mesh
                  key={`rrock-${bIdx}-${ri}`}
                  position={[rk[0], rk[1], rk[2]]}
                  rotation={[rk[3], rk[4], rk[5]]}
                  scale={[rk[6], rk[7], rk[8]]}
                  geometry={AssetCache.chiseledRockGeo}
                  material={ri % 2 === 0 ? shared.rubbleSlabDarkMat : shared.rubbleSlabLightMat}
                  castShadow={shadowsAllowed}
                  receiveShadow
                />
              ))}
              {/* Jagged Bent Exposed Steel I-Beams & Rebar Protruding from Wreckage */}
              {[
                [-b.w * 0.16, rubbleH + 1.6, -b.d * 0.1, 0.44, 0.2, -0.58],
                [b.w * 0.2, rubbleH + 2.0, b.d * 0.14, -0.54, 0.6, 0.42],
                [0, rubbleH + 2.4, -b.d * 0.18, 0.65, -0.32, 0.28],
                [-b.w * 0.22, rubbleH + 1.35, b.d * 0.18, -0.38, 1.05, -0.52],
                [b.w * 0.08, rubbleH + 1.8, 0.08, 0.24, 0.82, 0.66],
                [-b.w * 0.06, rubbleH + 1.1, b.d * 0.28, 0.72, -0.55, 0.34],
              ].map((bm, bi) => (
                <mesh
                  key={`rbeam-${bIdx}-${bi}`}
                  position={[bm[0], bm[1], bm[2]]}
                  rotation={[bm[3], bm[4], bm[5]]}
                  scale={[0.42, 7.2, 0.42]}
                  geometry={shared.unitBoxGeo}
                  material={shared.rubbleBeamMat}
                  castShadow={shadowsAllowed}
                />
              ))}
            </group>
          </React.Fragment>
        );
      })}

      {/* Globally Instanced Building Floor Cornices, Corner Pillars & Lobby Awnings (3 draw calls for the ENTIRE city!) */}
      <instancedMesh
        ref={tierCornicesRef}
        args={[shared.unitBoxGeo, undefined, Math.max(1, tierInstMeta.length)]}
        castShadow={false}
        receiveShadow
        frustumCulled={false}>
        <meshStandardMaterial color="#ffffff" roughness={0.78} metalness={0.28} />
      </instancedMesh>
      <instancedMesh
        ref={tierPillarsRef}
        args={[shared.fourPillarsStdGeo, undefined, Math.max(1, tierInstMeta.length)]}
        castShadow={false}
        receiveShadow={false}
        frustumCulled={false}>
        <meshStandardMaterial color="#ffffff" roughness={0.42} metalness={0.45} />
      </instancedMesh>
      <instancedMesh
        ref={awningsRef}
        args={[shared.unitBoxGeo, undefined, Math.max(1, awningInstMeta.length)]}
        castShadow={false}
        receiveShadow={false}
        frustumCulled={false}>
        <meshStandardMaterial color="#ffffff" roughness={0.5} metalness={0.12} />
      </instancedMesh>

      {/* Instanced Streetlamps & Rooftop HVAC Units (shadows OFF on small decorative props!) */}
      <instancedMesh
        ref={lampPolesRef}
        args={[undefined, undefined, Math.max(1, CITY_LAYOUT.lamps.length)]}
        castShadow={false}
        receiveShadow={false}>
        <cylinderGeometry args={[0.09, 0.16, 7.2, 8]} />
        <meshStandardMaterial color="#273142" metalness={0.72} roughness={0.35} />
      </instancedMesh>
      <instancedMesh
        ref={lampBulbsRef}
        args={[undefined, undefined, Math.max(1, CITY_LAYOUT.lamps.length)]}
        castShadow={false}
        receiveShadow={false}>
        <sphereGeometry args={[0.36, 8, 8]} />
        <meshBasicMaterial color="#fef08a" toneMapped={false} />
      </instancedMesh>
      <instancedMesh
        ref={hvacBoxesRef}
        args={[undefined, undefined, Math.max(1, CITY_LAYOUT.hvacUnits.length)]}
        castShadow={false}
        receiveShadow={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#64748b" roughness={0.62} metalness={0.48} />
      </instancedMesh>

      {/* Instanced Distant Outer Skyline Silhouette Ring (40 draw calls -> 1) */}
      <instancedMesh
        ref={skylineRingRef}
        args={[undefined, undefined, skylineRing.length]}
        castShadow={false}
        receiveShadow={false}
        frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#352a4d" roughness={0.95} />
      </instancedMesh>
    </group>
  );
});
