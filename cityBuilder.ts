import * as THREE from 'three';
import {
  BLOCK_SIZE,
  CELL_STRIDE,
  CITY_GRID_COUNT,
  CITY_HALF_EXTENT,
  STREET_WIDTH,
} from './constants';
import type {BuildingArchStyle, BuildingData} from './types';
import {createSeededRandom} from './utils';

export interface StreetLampPos {
  x: number;
  z: number;
  rotY: number;
}

export interface CrateSpawn {
  id: number;
  x: number;
  z: number;
  color: string;
}

export interface ParkedCarSpawn {
  id: number;
  x: number;
  z: number;
  rotY: number;
  color: string;
}

export interface RooftopHvac {
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  rotY: number;
}

export interface CityLayout {
  buildings: BuildingData[];
  sidewalks: Array<{x: number; z: number; w: number; d: number}>;
  roadCenters: number[];
  lamps: StreetLampPos[];
  crateSpawns: CrateSpawn[];
  parkedCars: ParkedCarSpawn[];
  hvacUnits: RooftopHvac[];
}

const BUILDING_TRIM_COLORS = [
  '#38bdf8',
  '#fbbf24',
  '#fb7185',
  '#34d399',
  '#a78bfa',
];

const AWNING_COLORS = [
  '#b91c1c',
  '#0f766e',
  '#1d4ed8',
  '#b45309',
  '#334155',
];

const CAR_COLORS = [
  '#ef4444',
  '#3b82f6',
  '#facc15',
  '#10b981',
  '#f97316',
  '#e2e8f0',
  '#ec4899',
  '#06b6d4',
];

const CRATE_COLORS = ['#ea580c', '#d97706', '#0284c7', '#dc2626', '#16a34a'];

/**
 * Generates the spacious 400 x 400 unit open downtown battleground (-200 to +200):
 * - Wide open central intersection/plaza (~116 x 116 units) for epic Boss Rush duels
 * - Surrounded by varied skyscrapers (heights 25 to 100 units), neon billboards, streetlamps & sidewalks
 * - Physics-enabled parked cars & street crates around the plaza perimeter & avenues
 */
export function buildCityLayout(seed = 202607): CityLayout {
  const rng = createSeededRandom(seed);
  const buildings: BuildingData[] = [];
  const sidewalks: Array<{x: number; z: number; w: number; d: number}> = [];
  const lamps: StreetLampPos[] = [];
  const crateSpawns: CrateSpawn[] = [];
  const parkedCars: ParkedCarSpawn[] = [];
  const hvacUnits: RooftopHvac[] = [];

  // 7 road centerlines spanning [-198, +198] every 66 units (16-unit-wide avenues)
  const roadCenters: number[] = [];
  for (let i = 0; i <= CITY_GRID_COUNT; i++) {
    roadCenters.push((i - CITY_GRID_COUNT / 2) * CELL_STRIDE);
  }

  let crateId = 1;
  let carId = 1;
  let billboardCounter = 0;

  for (let gx = 0; gx < CITY_GRID_COUNT; gx++) {
    for (let gz = 0; gz < CITY_GRID_COUNT; gz++) {
      const cx = (gx - (CITY_GRID_COUNT - 1) / 2) * CELL_STRIDE; // -165, -99, -33, +33, +99, +165
      const cz = (gz - (CITY_GRID_COUNT - 1) / 2) * CELL_STRIDE;

      // Leave the 2x2 center cells completely open as a spacious central battleground plaza!
      const isCenterArena = (gx === 2 || gx === 3) && (gz === 2 || gz === 3);
      if (isCenterArena) {
        continue;
      }

      sidewalks.push({x: cx, z: cz, w: BLOCK_SIZE, d: BLOCK_SIZE});

      const lampOff = BLOCK_SIZE / 2 - 1.2;
      lamps.push(
        {x: cx + lampOff, z: cz + lampOff, rotY: -Math.PI * 0.75},
        {x: cx - lampOff, z: cz - lampOff, rotY: Math.PI * 0.25},
      );

      // 5 Visually Distinct Procedural City Architecture Styles across blocks!
      const styleCycle: BuildingArchStyle[] = [
        'glassTower',
        'cyberTower',
        'concreteMidrise',
        'commercialPlaza',
        'twinSpire',
      ];
      const archStyle = styleCycle[(gx * 3 + gz * 2) % styleCycle.length];

      const h =
        archStyle === 'glassTower'
          ? Math.round(68 + rng() * 28) // 68-96u reflective glass corporate towers
          : archStyle === 'twinSpire'
            ? Math.round(74 + rng() * 24) // 74-98u chamfered exoskeleton landmarks
            : archStyle === 'cyberTower'
              ? Math.round(56 + rng() * 24) // 56-80u stepped cyber-towers
              : archStyle === 'concreteMidrise'
                ? Math.round(34 + rng() * 18) // 34-52u concrete & steel apartment mid-rises
                : Math.round(24 + rng() * 12); // 24-36u wide commercial plazas

      const w =
        archStyle === 'commercialPlaza'
          ? Math.round(36 + rng() * 8)
          : Math.round(26 + rng() * 12);
      const d =
        archStyle === 'commercialPlaza'
          ? Math.round(36 + rng() * 8)
          : Math.round(26 + rng() * 12);

      const paletteIdx =
        archStyle === 'glassTower'
          ? 0
          : archStyle === 'concreteMidrise'
            ? 1
            : archStyle === 'cyberTower'
              ? 2
              : archStyle === 'twinSpire'
                ? 3
                : 0;
      // Stack of 5 to 8 independent modular 3D floor-block tiers!
      const tierCount = Math.max(5, Math.min(8, Math.round(h / 12)));
      const hasBillboard =
        archStyle === 'cyberTower' || (h >= 38 && rng() > 0.42);

      buildings.push({
        id: `b-${gx}-${gz}`,
        x: cx,
        z: cz,
        w,
        d,
        h,
        minX: cx - w / 2,
        maxX: cx + w / 2,
        minZ: cz - d / 2,
        maxZ: cz + d / 2,
        paletteIdx,
        archStyle,
        tierCount,
        hasSpire: archStyle === 'glassTower' || archStyle === 'twinSpire',
        hasHelipad: archStyle === 'glassTower' || (h >= 54 && rng() > 0.5),
        hasCrown: h >= 42,
        hasBillboard,
        billboardIdx: hasBillboard ? billboardCounter++ % 6 : 0,
        billboardSide: (gx + gz) % 4,
        roofTrimColor:
          BUILDING_TRIM_COLORS[(gx * 3 + gz) % BUILDING_TRIM_COLORS.length],
        awningColor: AWNING_COLORS[(gx + gz) % AWNING_COLORS.length],
        podiumHeight: archStyle === 'commercialPlaza' ? 6.2 : 4.4,
      });

      hvacUnits.push({
        x: cx - w * 0.26,
        y: h + 0.85,
        z: cz - d * 0.26,
        w: 2.6,
        h: 1.5,
        d: 2.4,
        rotY: (gx + gz) % 2 === 0 ? 0 : Math.PI / 2,
      });

      // Crates near sidewalk corners facing the battle plaza
      if (crateSpawns.length < 36) {
        crateSpawns.push({
          id: crateId++,
          x: cx + (cx < 0 ? BLOCK_SIZE / 2 - 2 : -(BLOCK_SIZE / 2 - 2)),
          z: cz + (cz < 0 ? 6 : -6),
          color: CRATE_COLORS[crateId % CRATE_COLORS.length],
        });
      }
    }
  }

  // Ring of physics-enabled parked cars around the central intersection & avenues so players can punch/blast them!
  const carSpots: Array<[number, number, number]> = [
    [-46, -24, 0],
    [-46, 22, Math.PI],
    [46, -22, 0],
    [46, 24, Math.PI],
    [-22, -46, Math.PI / 2],
    [22, -46, -Math.PI / 2],
    [-22, 46, Math.PI / 2],
    [22, 46, -Math.PI / 2],
    [-64, -10, 0],
    [64, 10, Math.PI],
    [-10, -64, Math.PI / 2],
    [10, 64, -Math.PI / 2],
    [-64, 48, 0],
    [64, -48, Math.PI],
    [-48, 64, -Math.PI / 2],
    [48, -64, Math.PI / 2],
    [-82, 0, Math.PI / 2],
    [82, 0, -Math.PI / 2],
  ];
  for (const [x, z, rotY] of carSpots) {
    parkedCars.push({
      id: carId++,
      x,
      z,
      rotY,
      color: CAR_COLORS[carId % CAR_COLORS.length],
    });
  }

  // Extra arena-edge crates right in the central plaza for instant destructive fun!
  for (let i = 0; i < 12; i++) {
    const ang = (i / 12) * Math.PI * 2;
    crateSpawns.push({
      id: crateId++,
      x: Math.cos(ang) * 34,
      z: Math.sin(ang) * 34,
      color: CRATE_COLORS[i % CRATE_COLORS.length],
    });
  }

  // Corner streetlamps illuminating the central battle plaza
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2 + Math.PI / 8;
    lamps.push({
      x: Math.cos(ang) * 52,
      z: Math.sin(ang) * 52,
      rotY: -ang,
    });
  }

  return {
    buildings,
    sidewalks,
    roadCenters,
    lamps,
    crateSpawns,
    parkedCars,
    hvacUnits,
  };
}

export const CITY_LAYOUT: CityLayout = buildCityLayout(202607);

export interface RoadCarveEvent {
  x: number;
  z: number;
  radius: number;
  depth: number;
}

/** Shared queue consumed by ProceduralCity's subdivided asphalt vertex grid to carve REAL sunken 3D pits! */
export const ROAD_CARVE_QUEUE: RoadCarveEvent[] = [];
export const ROAD_CARVE_STATE = {resetNonce: 0};

export function enqueueRoadCarve(
  x: number,
  z: number,
  radius: number,
  depth: number,
): void {
  ROAD_CARVE_QUEUE.push({x, z, radius, depth});
}

export function resetRoadCarves(): void {
  ROAD_CARVE_QUEUE.length = 0;
  ROAD_CARVE_STATE.resetNonce++;
}

export interface BuildingStructuralState {
  hp: number;
  maxHp: number;
  tierCount: number;
  tierIntact: boolean[];
  breakTierIdx: number;
  collapsing: boolean;
  collapseElapsed: number;
  collapsed: boolean;
  tiltDirX: number;
  tiltDirZ: number;
  rubbleHeight: number;
  impactCount: number;
}

export const BUILDING_STRUCTURES: BuildingStructuralState[] =
  CITY_LAYOUT.buildings.map((b, i) => ({
    hp: 100,
    maxHp: 100,
    tierCount: b.tierCount,
    tierIntact: Array.from({length: b.tierCount}, () => true),
    breakTierIdx: Math.max(1, Math.floor(b.tierCount * 0.35)),
    collapsing: false,
    collapseElapsed: 0,
    collapsed: false,
    tiltDirX: i % 2 === 0 ? 1 : -1,
    tiltDirZ: i % 3 === 0 ? 1 : 0,
    rubbleHeight: 3.1 + (i % 4) * 0.4,
    impactCount: 0,
  }));

export function resetBuildingStructures(): void {
  for (let i = 0; i < BUILDING_STRUCTURES.length; i++) {
    const st = BUILDING_STRUCTURES[i];
    st.hp = st.maxHp;
    st.breakTierIdx = Math.max(1, Math.floor(st.tierCount * 0.35));
    st.collapsing = false;
    st.collapseElapsed = 0;
    st.collapsed = false;
    st.impactCount = 0;
    for (let t = 0; t < st.tierIntact.length; t++) {
      st.tierIntact[t] = true;
    }
  }
}

export function getEffectiveBuildingHeight(idx: number): number {
  const b = CITY_LAYOUT.buildings[idx];
  const st = BUILDING_STRUCTURES[idx];
  if (!b || !st) return 0;
  if (st.collapsed || st.collapsing) return st.rubbleHeight;
  return b.h;
}

/**
 * Deals structural damage to a modular 5-8 tier skyscraper:
 * - Partial Breach (HP > 0): shatters ONLY the impacted floor tier(s) exposing bent internal steel girders!
 * - Full Shattering Collapse (0 HP): immediately fractures the tower into 25-35 tumbling 3D slabs & beams (never sinks intact)!
 */
export function damageBuildingStructure(
  idx: number,
  damage: number,
  pushDirX: number,
  pushDirZ: number,
  hitY = 6,
): {
  justCollapsed: boolean;
  alreadyCollapsed: boolean;
  hpLeft: number;
  breachedTierIdx: number;
  breachedTierY: number;
  breachedTierH: number;
} {
  const st = BUILDING_STRUCTURES[idx];
  const b = CITY_LAYOUT.buildings[idx];
  if (!st || !b) {
    return {
      justCollapsed: false,
      alreadyCollapsed: true,
      hpLeft: 0,
      breachedTierIdx: -1,
      breachedTierY: 4,
      breachedTierH: 8,
    };
  }
  if (st.collapsed || st.collapsing) {
    return {
      justCollapsed: false,
      alreadyCollapsed: true,
      hpLeft: 0,
      breachedTierIdx: -1,
      breachedTierY: st.rubbleHeight,
      breachedTierH: 4,
    };
  }

  const tierH = b.h / st.tierCount;
  const hitTier = Math.max(
    0,
    Math.min(st.tierCount - 1, Math.floor(Math.max(0.5, hitY) / tierH)),
  );
  const breachedTierY = (hitTier + 0.5) * tierH;

  st.impactCount++;
  st.hp = Math.max(0, st.hp - damage);

  // Mark impacted floor tier breached immediately on partial hits!
  let breachedTierIdx = -1;
  if (st.tierIntact[hitTier]) {
    st.tierIntact[hitTier] = false;
    breachedTierIdx = hitTier;
  }

  // Count how many tiers remain intact; if <= 2 tiers left OR HP reaches 0 -> full shattering collapse!
  let intactRemaining = 0;
  for (let t = 0; t < st.tierIntact.length; t++) {
    if (st.tierIntact[t]) intactRemaining++;
  }

  if (st.hp <= 0 || intactRemaining <= Math.max(1, Math.floor(st.tierCount * 0.35))) {
    st.hp = 0;
    st.collapsing = true;
    st.collapseElapsed = 0;
    st.collapsed = false;
    st.breakTierIdx = Math.max(0, Math.min(st.tierCount - 2, hitTier));
    const toCenterX = -b.x;
    const toCenterZ = -b.z;
    const tx = Math.abs(pushDirX) > 0.15 ? pushDirX : toCenterX;
    const tz = Math.abs(pushDirZ) > 0.15 ? pushDirZ : toCenterZ;
    const len = Math.hypot(tx, tz) || 1;
    st.tiltDirX = tx / len;
    st.tiltDirZ = tz / len;
    return {
      justCollapsed: true,
      alreadyCollapsed: false,
      hpLeft: 0,
      breachedTierIdx: hitTier,
      breachedTierY,
      breachedTierH: tierH,
    };
  }

  return {
    justCollapsed: false,
    alreadyCollapsed: false,
    hpLeft: st.hp,
    breachedTierIdx,
    breachedTierY,
    breachedTierH: tierH,
  };
}

/**
 * Returns the exact walkable surface elevation at world (x, z):
 * - 0.21 on raised concrete sidewalks around city blocks
 * - 0.00 on asphalt streets & central battleground arena (allowing real sunken 3D holes everywhere!)
 */
export function getGroundHeight(x: number, z: number): number {
  const sidewalks = CITY_LAYOUT.sidewalks;
  for (let i = 0; i < sidewalks.length; i++) {
    const sw = sidewalks[i];
    const hw = sw.w * 0.5 + 0.25;
    const hd = sw.d * 0.5 + 0.25;
    if (
      x >= sw.x - hw &&
      x <= sw.x + hw &&
      z >= sw.z - hd &&
      z <= sw.z + hd
    ) {
      return 0.21;
    }
  }
  return 0;
}

/** Clean AABB skyscraper collision + rooftop/rubble-mound landing resolver across the 400x400 arena. */
export function resolveBuildingCollision(
  pos: THREE.Vector3,
  vel: THREE.Vector3,
  radius: number,
  entityHeight: number,
  prevY: number,
): {
  onRooftop: boolean;
  roofY: number;
  wallHit: boolean;
  wallNormalX: number;
  wallNormalZ: number;
  hitBuildingIdx: number;
} {
  let onRooftop = false;
  let roofY = 0;
  let wallHit = false;
  let wallNormalX = 0;
  let wallNormalZ = 0;
  let hitBuildingIdx = -1;

  const buildings = CITY_LAYOUT.buildings;
  const maxCullSq = 90 * 90; // Skip distant skyscrapers outside 90-unit radius!
  for (let i = 0; i < buildings.length; i++) {
    const b = buildings[i];
    const bdx = pos.x - b.x;
    const bdz = pos.z - b.z;
    if (bdx * bdx + bdz * bdz > maxCullSq) continue;
    const effH = getEffectiveBuildingHeight(i);
    const minX = b.minX - radius;
    const maxX = b.maxX + radius;
    const minZ = b.minZ - radius;
    const maxZ = b.maxZ + radius;

    if (pos.x > minX && pos.x < maxX && pos.z > minZ && pos.z < maxZ) {
      // Allow easy stepping/leaping onto fallen rubble mounds as well as standing skyscrapers!
      const stepTolerance = BUILDING_STRUCTURES[i].collapsed ? 1.85 : 1.1;
      if (prevY >= effH - stepTolerance && pos.y <= effH + 0.25 && vel.y <= 0.5) {
        pos.y = effH;
        vel.y = 0;
        onRooftop = true;
        roofY = Math.max(roofY, effH);
        continue;
      }
      if (pos.y >= effH - 0.05) continue;

      if (pos.y + entityHeight > 0 && pos.y < effH) {
        const dLeft = pos.x - minX;
        const dRight = maxX - pos.x;
        const dFront = pos.z - minZ;
        const dBack = maxZ - pos.z;
        const minPen = Math.min(dLeft, dRight, dFront, dBack);

        wallHit = true;
        hitBuildingIdx = i;
        if (minPen === dLeft) {
          pos.x = minX;
          if (vel.x > 0) vel.x = 0;
          wallNormalX = -1;
          wallNormalZ = 0;
        } else if (minPen === dRight) {
          pos.x = maxX;
          if (vel.x < 0) vel.x = 0;
          wallNormalX = 1;
          wallNormalZ = 0;
        } else if (minPen === dFront) {
          pos.z = minZ;
          if (vel.z > 0) vel.z = 0;
          wallNormalX = 0;
          wallNormalZ = -1;
        } else {
          pos.z = maxZ;
          if (vel.z < 0) vel.z = 0;
          wallNormalX = 0;
          wallNormalZ = 1;
        }
      }
    }
  }

  const limit = CITY_HALF_EXTENT - radius - 2.0;
  if (pos.x < -limit) {
    pos.x = -limit;
    if (vel.x < 0) vel.x = 0;
  } else if (pos.x > limit) {
    pos.x = limit;
    if (vel.x > 0) vel.x = 0;
  }
  if (pos.z < -limit) {
    pos.z = -limit;
    if (vel.z < 0) vel.z = 0;
  } else if (pos.z > limit) {
    pos.z = limit;
    if (vel.z > 0) vel.z = 0;
  }

  return {onRooftop, roofY, wallHit, wallNormalX, wallNormalZ, hitBuildingIdx};
}

/** Ray-AABB intersection against skyscrapers for Vector's Coil Grapple & camera occlusion. */
export function raycastBuildings(
  origin: THREE.Vector3,
  dir: THREE.Vector3,
  maxDist: number,
  outPoint: THREE.Vector3,
): {hit: boolean; dist: number; building: BuildingData | null} {
  let closestDist = maxDist;
  let hitBuilding: BuildingData | null = null;

  const invX = Math.abs(dir.x) > 1e-6 ? 1 / dir.x : 1e9;
  const invY = Math.abs(dir.y) > 1e-6 ? 1 / dir.y : 1e9;
  const invZ = Math.abs(dir.z) > 1e-6 ? 1 / dir.z : 1e9;

  const buildings = CITY_LAYOUT.buildings;
  for (let i = 0; i < buildings.length; i++) {
    const b = buildings[i];
    const effH = getEffectiveBuildingHeight(i);
    const tx1 = (b.minX - origin.x) * invX;
    const tx2 = (b.maxX - origin.x) * invX;
    let tmin = Math.min(tx1, tx2);
    let tmax = Math.max(tx1, tx2);

    const ty1 = (0 - origin.y) * invY;
    const ty2 = (effH - origin.y) * invY;
    tmin = Math.max(tmin, Math.min(ty1, ty2));
    tmax = Math.min(tmax, Math.max(ty1, ty2));

    const tz1 = (b.minZ - origin.z) * invZ;
    const tz2 = (b.maxZ - origin.z) * invZ;
    tmin = Math.max(tmin, Math.min(tz1, tz2));
    tmax = Math.min(tmax, Math.max(tz1, tz2));

    if (tmax >= Math.max(0.2, tmin) && tmin < closestDist) {
      const hitT = tmin > 0.2 ? tmin : tmax;
      if (hitT < closestDist && hitT > 0.2) {
        closestDist = hitT;
        hitBuilding = b;
      }
    }
  }

  if (hitBuilding) {
    outPoint.copy(origin).addScaledVector(dir, closestDist);
    return {hit: true, dist: closestDist, building: hitBuilding};
  }
  return {hit: false, dist: maxDist, building: null};
}

// ============================================================================
// Procedural PBR Canvas Textures (Gritty Asphalt, 4 Facades, Sidewalks, Billboards)
// ============================================================================
const FACADE_PALETTES = [
  {
    wall: '#2b3d54',
    frame: '#4d637d',
    mullion: '#16202e',
    glassDark: '#132236',
    glassReflect: '#7cb5d6',
    kind: 'glass',
  },
  {
    wall: '#9e9589',
    frame: '#bfb6aa',
    mullion: '#36312b',
    glassDark: '#1c2a3b',
    glassReflect: '#8eaac4',
    kind: 'concrete',
  },
  {
    wall: '#25353f',
    frame: '#4b616d',
    mullion: '#141e24',
    glassDark: '#122c36',
    glassReflect: '#66b0b5',
    kind: 'modern',
  },
  {
    wall: '#272938',
    frame: '#494e69',
    mullion: '#131521',
    glassDark: '#171d30',
    glassReflect: '#8998bf',
    kind: 'glass',
  },
];

const BILLBOARD_DESIGNS = [
  {bg1: '#0f172a', bg2: '#1e3a8a', accent: '#38bdf8', title: 'APEX', sub: 'SKYLINE ARENA'},
  {bg1: '#1c1917', bg2: '#7c2d12', accent: '#fbbf24', title: 'SOLAR GRID', sub: 'METRO ENERGY'},
  {bg1: '#042f2e', bg2: '#0f766e', accent: '#34d399', title: 'METRO RAIL', sub: 'DOWNTOWN LOOP'},
  {bg1: '#2e1065', bg2: '#581c87', accent: '#e879f9', title: 'NEXUS', sub: 'ORBITAL CORE'},
  {bg1: '#450a0a', bg2: '#991b1b', accent: '#fca5a5', title: 'OVERDRIVE', sub: 'BOSS RUSH LIVE'},
  {bg1: '#0c4a6e', bg2: '#0284c7', accent: '#fef08a', title: 'AERO LABS', sub: 'HYPER THRUST'},
];

export interface CityTexturePack {
  albedos: THREE.CanvasTexture[];
  emissives: THREE.CanvasTexture[];
  roughnesses: THREE.CanvasTexture[];
  metalnesses: THREE.CanvasTexture[];
  bumps: THREE.CanvasTexture[];
  storefrontAlbedo: THREE.CanvasTexture;
  storefrontEmissive: THREE.CanvasTexture;
  billboards: THREE.CanvasTexture[];
  asphalt: THREE.CanvasTexture;
  asphaltBump: THREE.CanvasTexture;
  asphaltRoughness: THREE.CanvasTexture;
  sidewalk: THREE.CanvasTexture;
  sidewalkBump: THREE.CanvasTexture;
  plazaTile: THREE.CanvasTexture;
  plazaTileBump: THREE.CanvasTexture;
  rooftopHelipad: THREE.CanvasTexture;
  rooftopGravel: THREE.CanvasTexture;
}

export function createSkyscraperTextures(): CityTexturePack {
  const albedos: THREE.CanvasTexture[] = [];
  const emissives: THREE.CanvasTexture[] = [];
  const roughnesses: THREE.CanvasTexture[] = [];
  const metalnesses: THREE.CanvasTexture[] = [];
  const bumps: THREE.CanvasTexture[] = [];

  for (let p = 0; p < FACADE_PALETTES.length; p++) {
    const pal = FACADE_PALETTES[p];
    const rng = createSeededRandom(900 + p * 77);
    const size = 512;

    const cAlbedo = document.createElement('canvas');
    cAlbedo.width = cAlbedo.height = size;
    const ctxA = cAlbedo.getContext('2d')!;

    const cEmissive = document.createElement('canvas');
    cEmissive.width = cEmissive.height = size;
    const ctxE = cEmissive.getContext('2d')!;

    const cRough = document.createElement('canvas');
    cRough.width = cRough.height = size;
    const ctxR = cRough.getContext('2d')!;

    const cMetal = document.createElement('canvas');
    cMetal.width = cMetal.height = size;
    const ctxM = cMetal.getContext('2d')!;

    const cBump = document.createElement('canvas');
    cBump.width = cBump.height = size;
    const ctxB = cBump.getContext('2d')!;

    ctxA.fillStyle = pal.wall;
    ctxA.fillRect(0, 0, size, size);
    ctxE.fillStyle = '#000000';
    ctxE.fillRect(0, 0, size, size);
    ctxR.fillStyle = pal.kind === 'glass' ? '#7a7a7a' : '#dcdcdc';
    ctxR.fillRect(0, 0, size, size);
    ctxM.fillStyle = pal.kind === 'glass' ? '#585858' : '#242424';
    ctxM.fillRect(0, 0, size, size);
    ctxB.fillStyle = '#c4c4c4';
    ctxB.fillRect(0, 0, size, size);

    const cols = 8;
    const rows = 8;
    const cw = size / cols;
    const ch = size / rows;

    for (let r = 0; r < rows; r++) {
      const y = r * ch;
      ctxA.fillStyle = pal.frame;
      ctxA.fillRect(0, y, size, 14);
      ctxA.fillStyle = 'rgba(0,0,0,0.38)';
      ctxA.fillRect(0, y + 14, size, 3);
      ctxB.fillStyle = '#ffffff';
      ctxB.fillRect(0, y, size, 14);
      ctxR.fillStyle = '#d4d4d4';
      ctxR.fillRect(0, y, size, 15);
    }
    for (let c = 0; c < cols; c++) {
      ctxA.fillStyle = pal.mullion;
      ctxA.fillRect(c * cw, 0, 7, size);
      ctxB.fillStyle = '#ededed';
      ctxB.fillRect(c * cw, 0, 7, size);
    }

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const wx = c * cw + 9;
        const wy = r * ch + 18;
        const ww = cw - 13;
        const wh = ch - 23;

        ctxR.fillStyle = '#181818';
        ctxR.fillRect(wx, wy, ww, wh);
        ctxM.fillStyle = '#b4b4b4';
        ctxM.fillRect(wx, wy, ww, wh);
        ctxB.fillStyle = '#323232';
        ctxB.fillRect(wx, wy, ww, wh);

        const roll = rng();
        if (roll > 0.54) {
          const litColor =
            roll > 0.84 ? '#67e8f9' : roll > 0.68 ? '#ffd27d' : '#fde68a';
          const gr = ctxA.createLinearGradient(wx, wy, wx, wy + wh);
          gr.addColorStop(0, '#ffffff');
          gr.addColorStop(0.28, litColor);
          gr.addColorStop(1, '#27344a');
          ctxA.fillStyle = gr;
          ctxA.fillRect(wx, wy, ww, wh);
          ctxE.fillStyle = litColor;
          ctxE.fillRect(wx, wy, ww, wh);
        } else {
          const gr = ctxA.createLinearGradient(wx, wy, wx + ww, wy + wh);
          gr.addColorStop(0, pal.glassReflect);
          gr.addColorStop(0.4, pal.glassDark);
          gr.addColorStop(1, '#070b14');
          ctxA.fillStyle = gr;
          ctxA.fillRect(wx, wy, ww, wh);
        }
        ctxA.fillStyle = pal.mullion;
        ctxA.fillRect(wx + ww * 0.5 - 1, wy, 2, wh);
        ctxE.fillStyle = '#000000';
        ctxE.fillRect(wx + ww * 0.5 - 1, wy, 2, wh);
      }
    }

    const setupTex = (canvas: HTMLCanvasElement, isColor: boolean) => {
      const tex = new THREE.CanvasTexture(canvas);
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
      tex.repeat.set(2, 4);
      tex.anisotropy = 4;
      return tex;
    };
    albedos.push(setupTex(cAlbedo, true));
    emissives.push(setupTex(cEmissive, true));
    roughnesses.push(setupTex(cRough, false));
    metalnesses.push(setupTex(cMetal, false));
    bumps.push(setupTex(cBump, false));
  }

  // Storefront
  const cStoreA = document.createElement('canvas');
  cStoreA.width = 512;
  cStoreA.height = 128;
  const sCtxA = cStoreA.getContext('2d')!;
  const cStoreE = document.createElement('canvas');
  cStoreE.width = 512;
  cStoreE.height = 128;
  const sCtxE = cStoreE.getContext('2d')!;
  sCtxA.fillStyle = '#273244';
  sCtxA.fillRect(0, 0, 512, 128);
  sCtxE.fillStyle = '#000000';
  sCtxE.fillRect(0, 0, 512, 128);
  for (let bay = 0; bay < 4; bay++) {
    const bx = bay * 128 + 14;
    const gr = sCtxA.createLinearGradient(bx, 22, bx, 106);
    gr.addColorStop(0, '#fef3c7');
    gr.addColorStop(0.55, '#f59e0b');
    gr.addColorStop(1, '#451a03');
    sCtxA.fillStyle = gr;
    sCtxA.fillRect(bx, 22, 100, 84);
    sCtxE.fillStyle = '#fbbf24';
    sCtxE.fillRect(bx + 2, 24, 96, 74);
  }
  const storefrontAlbedo = new THREE.CanvasTexture(cStoreA);
  storefrontAlbedo.wrapS = THREE.RepeatWrapping;
  storefrontAlbedo.colorSpace = THREE.SRGBColorSpace;
  const storefrontEmissive = new THREE.CanvasTexture(cStoreE);
  storefrontEmissive.wrapS = THREE.RepeatWrapping;
  storefrontEmissive.colorSpace = THREE.SRGBColorSpace;

  // Billboards
  const billboards = BILLBOARD_DESIGNS.map((bd) => {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 192;
    const ctx = c.getContext('2d')!;
    const gr = ctx.createLinearGradient(0, 0, 512, 192);
    gr.addColorStop(0, bd.bg1);
    gr.addColorStop(1, bd.bg2);
    ctx.fillStyle = gr;
    ctx.fillRect(0, 0, 512, 192);
    ctx.strokeStyle = bd.accent;
    ctx.lineWidth = 8;
    ctx.strokeRect(6, 6, 500, 180);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 62px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(bd.title, 256, 78);
    ctx.fillStyle = bd.accent;
    ctx.font = '700 24px sans-serif';
    ctx.fillText(bd.sub, 256, 138);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  });

  // Sleek Realistic Dark Urban Asphalt + Fine Micro-Grain Bump + Subtle Damp Sheen RoughnessMap
  const cRoad = document.createElement('canvas');
  cRoad.width = cRoad.height = 512;
  const rCtx = cRoad.getContext('2d')!;
  const cRoadB = document.createElement('canvas');
  cRoadB.width = cRoadB.height = 512;
  const rbCtx = cRoadB.getContext('2d')!;
  const cRoadR = document.createElement('canvas');
  cRoadR.width = cRoadR.height = 512;
  const rrCtx = cRoadR.getContext('2d')!;

  rCtx.fillStyle = '#181c24';
  rCtx.fillRect(0, 0, 512, 512);
  rbCtx.fillStyle = '#808080';
  rbCtx.fillRect(0, 0, 512, 512);
  // Smooth matte-satin dry tarmac base (~0.78 roughness)
  rrCtx.fillStyle = '#c8c8c8';
  rrCtx.fillRect(0, 0, 512, 512);

  // Subtle longitudinal tire-wear & lane sheen variation (looks like real city tarmac, zero polka-dots!)
  const sheenBand1 = rCtx.createLinearGradient(0, 0, 512, 0);
  sheenBand1.addColorStop(0, 'rgba(12, 15, 22, 0.14)');
  sheenBand1.addColorStop(0.28, 'rgba(34, 41, 54, 0.12)');
  sheenBand1.addColorStop(0.5, 'rgba(14, 18, 26, 0.16)');
  sheenBand1.addColorStop(0.76, 'rgba(32, 39, 52, 0.11)');
  sheenBand1.addColorStop(1, 'rgba(12, 15, 22, 0.14)');
  rCtx.fillStyle = sheenBand1;
  rCtx.fillRect(0, 0, 512, 512);

  // Fine, sparse micro-aggregate mineral grain (1px subtle specks — far fewer & cleaner than heavy pebbles!)
  const rngR = createSeededRandom(1234);
  for (let i = 0; i < 4800; i++) {
    const x = rngR() * 512;
    const y = rngR() * 512;
    const v = rngR();
    rCtx.fillStyle =
      v > 0.78
        ? 'rgba(54, 64, 80, 0.42)'
        : v > 0.35
          ? 'rgba(14, 17, 24, 0.45)'
          : 'rgba(38, 46, 60, 0.36)';
    rCtx.fillRect(x, y, 1.3, 1.3);
    rbCtx.fillStyle = v > 0.5 ? '#989898' : '#686868';
    rbCtx.fillRect(x, y, 1.3, 1.3);
  }

  // Crisp subtle weathered hairline tar seams
  rCtx.strokeStyle = 'rgba(7, 9, 13, 0.62)';
  rCtx.lineWidth = 1.25;
  rbCtx.strokeStyle = '#383838';
  rbCtx.lineWidth = 1.5;
  for (let cr = 0; cr < 5; cr++) {
    let cx = rngR() * 512;
    let cy = rngR() * 512;
    rCtx.beginPath();
    rbCtx.beginPath();
    rCtx.moveTo(cx, cy);
    rbCtx.moveTo(cx, cy);
    for (let s = 0; s < 6; s++) {
      cx += (rngR() - 0.5) * 46;
      cy += (rngR() - 0.5) * 46;
      rCtx.lineTo(cx, cy);
      rbCtx.lineTo(cx, cy);
    }
    rCtx.stroke();
    rbCtx.stroke();
  }

  // Only 2 soft, subtle rain-damp sheen zones per tile (no stark circular blotches everywhere!)
  for (let p = 0; p < 2; p++) {
    const px = 96 + rngR() * 320;
    const py = 96 + rngR() * 320;
    const rad = 52 + rngR() * 54;
    const darkGrad = rCtx.createRadialGradient(px, py, 8, px, py, rad);
    darkGrad.addColorStop(0, 'rgba(8, 12, 20, 0.22)');
    darkGrad.addColorStop(0.6, 'rgba(10, 14, 22, 0.11)');
    darkGrad.addColorStop(1, 'rgba(10, 14, 22, 0)');
    rCtx.fillStyle = darkGrad;
    rCtx.beginPath();
    rCtx.arc(px, py, rad, 0, Math.PI * 2);
    rCtx.fill();

    const roughGrad = rrCtx.createRadialGradient(px, py, 8, px, py, rad);
    roughGrad.addColorStop(0, 'rgba(64, 64, 64, 0.65)');
    roughGrad.addColorStop(0.65, 'rgba(118, 118, 118, 0.35)');
    roughGrad.addColorStop(1, 'rgba(200, 200, 200, 0)');
    rrCtx.fillStyle = roughGrad;
    rrCtx.beginPath();
    rrCtx.arc(px, py, rad, 0, Math.PI * 2);
    rrCtx.fill();
  }

  const asphalt = new THREE.CanvasTexture(cRoad);
  asphalt.wrapS = asphalt.wrapT = THREE.RepeatWrapping;
  asphalt.colorSpace = THREE.SRGBColorSpace;
  asphalt.repeat.set(24, 24);
  asphalt.anisotropy = 8;
  const asphaltBump = new THREE.CanvasTexture(cRoadB);
  asphaltBump.wrapS = asphaltBump.wrapT = THREE.RepeatWrapping;
  asphaltBump.repeat.set(24, 24);
  const asphaltRoughness = new THREE.CanvasTexture(cRoadR);
  asphaltRoughness.wrapS = asphaltRoughness.wrapT = THREE.RepeatWrapping;
  asphaltRoughness.repeat.set(24, 24);

  // Tiled Concrete Sidewalks
  const cWalk = document.createElement('canvas');
  cWalk.width = cWalk.height = 256;
  const wCtx = cWalk.getContext('2d')!;
  const cWalkB = document.createElement('canvas');
  cWalkB.width = cWalkB.height = 256;
  const wbCtx = cWalkB.getContext('2d')!;
  wCtx.fillStyle = '#9aa3b2';
  wCtx.fillRect(0, 0, 256, 256);
  wbCtx.fillStyle = '#c8c8c8';
  wbCtx.fillRect(0, 0, 256, 256);
  wCtx.strokeStyle = '#525f73';
  wCtx.lineWidth = 2.5;
  wbCtx.strokeStyle = '#303030';
  wbCtx.lineWidth = 3;
  for (let i = 0; i <= 256; i += 32) {
    wCtx.beginPath();
    wCtx.moveTo(i, 0);
    wCtx.lineTo(i, 256);
    wCtx.stroke();
    wCtx.beginPath();
    wCtx.moveTo(0, i);
    wCtx.lineTo(256, i);
    wCtx.stroke();
    wbCtx.beginPath();
    wbCtx.moveTo(i, 0);
    wbCtx.lineTo(i, 256);
    wbCtx.stroke();
    wbCtx.beginPath();
    wbCtx.moveTo(0, i);
    wbCtx.lineTo(256, i);
    wbCtx.stroke();
  }
  const sidewalk = new THREE.CanvasTexture(cWalk);
  sidewalk.wrapS = sidewalk.wrapT = THREE.RepeatWrapping;
  sidewalk.colorSpace = THREE.SRGBColorSpace;
  sidewalk.repeat.set(5, 5);
  const sidewalkBump = new THREE.CanvasTexture(cWalkB);
  sidewalkBump.wrapS = sidewalkBump.wrapT = THREE.RepeatWrapping;
  sidewalkBump.repeat.set(5, 5);

  // Decorative Central Plaza Pavers
  const cPlaza = document.createElement('canvas');
  cPlaza.width = cPlaza.height = 256;
  const pCtx = cPlaza.getContext('2d')!;
  const cPlazaB = document.createElement('canvas');
  cPlazaB.width = cPlazaB.height = 256;
  const pbCtx = cPlazaB.getContext('2d')!;
  pCtx.fillStyle = '#647085';
  pCtx.fillRect(0, 0, 256, 256);
  pbCtx.fillStyle = '#d0d0d0';
  pbCtx.fillRect(0, 0, 256, 256);
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      pCtx.fillStyle = (row + col) % 2 === 0 ? '#748199' : '#637087';
      pCtx.fillRect(col * 32 + 2, row * 32 + 2, 28, 28);
      pbCtx.strokeStyle = '#303030';
      pbCtx.lineWidth = 3;
      pbCtx.strokeRect(col * 32 + 1, row * 32 + 1, 30, 30);
    }
  }
  const plazaTile = new THREE.CanvasTexture(cPlaza);
  plazaTile.wrapS = plazaTile.wrapT = THREE.RepeatWrapping;
  plazaTile.colorSpace = THREE.SRGBColorSpace;
  plazaTile.repeat.set(10, 10);
  const plazaTileBump = new THREE.CanvasTexture(cPlazaB);
  plazaTileBump.wrapS = plazaTileBump.wrapT = THREE.RepeatWrapping;
  plazaTileBump.repeat.set(10, 10);

  // Rooftops
  const cRoof = document.createElement('canvas');
  cRoof.width = cRoof.height = 256;
  const rfCtx = cRoof.getContext('2d')!;
  rfCtx.fillStyle = '#475569';
  rfCtx.fillRect(0, 0, 256, 256);
  rfCtx.strokeStyle = '#334155';
  rfCtx.lineWidth = 10;
  rfCtx.strokeRect(8, 8, 240, 240);
  const rooftopGravel = new THREE.CanvasTexture(cRoof);
  rooftopGravel.colorSpace = THREE.SRGBColorSpace;

  const cHeli = document.createElement('canvas');
  cHeli.width = cHeli.height = 256;
  const hCtx = cHeli.getContext('2d')!;
  hCtx.drawImage(cRoof, 0, 0);
  hCtx.strokeStyle = '#fbbf24';
  hCtx.lineWidth = 8;
  hCtx.beginPath();
  hCtx.arc(128, 128, 66, 0, Math.PI * 2);
  hCtx.stroke();
  hCtx.fillStyle = '#fef08a';
  hCtx.fillRect(98, 92, 14, 72);
  hCtx.fillRect(144, 92, 14, 72);
  hCtx.fillRect(98, 121, 60, 14);
  const rooftopHelipad = new THREE.CanvasTexture(cHeli);
  rooftopHelipad.colorSpace = THREE.SRGBColorSpace;

  return {
    albedos,
    emissives,
    roughnesses,
    metalnesses,
    bumps,
    storefrontAlbedo,
    storefrontEmissive,
    billboards,
    asphalt,
    asphaltBump,
    asphaltRoughness,
    sidewalk,
    sidewalkBump,
    plazaTile,
    plazaTileBump,
    rooftopHelipad,
    rooftopGravel,
  };
}

export function disposeCityTexturePack(pack: CityTexturePack): void {
  pack.albedos.forEach((t) => t.dispose());
  pack.emissives.forEach((t) => t.dispose());
  pack.roughnesses.forEach((t) => t.dispose());
  pack.metalnesses.forEach((t) => t.dispose());
  pack.bumps.forEach((t) => t.dispose());
  pack.billboards.forEach((t) => t.dispose());
  pack.storefrontAlbedo.dispose();
  pack.storefrontEmissive.dispose();
  pack.asphalt.dispose();
  pack.asphaltBump.dispose();
  pack.asphaltRoughness.dispose();
  pack.sidewalk.dispose();
  pack.sidewalkBump.dispose();
  pack.plazaTile.dispose();
  pack.plazaTileBump.dispose();
  pack.rooftopHelipad.dispose();
  pack.rooftopGravel.dispose();
}
