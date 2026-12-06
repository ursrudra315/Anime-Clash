import {Html} from '@react-three/drei';
import {Canvas, useFrame, useThree} from '@react-three/fiber';
import {Bloom, EffectComposer} from '@react-three/postprocessing';
import type {MutableRefObject} from 'react';
import React, {
  Component,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import * as THREE from 'three';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {FloatingNumberPool} from './utils/FloatingNumberPool';
import {
  COLLAPSE_DURATION,
  computeCollapseEventStep,
  computeFallImpactPoint,
} from './utils/buildingCollapse';
import {
  computeEpicMoveChoreography,
  createAnimeSlashShaderMaterial,
  createShockwaveDomeShaderMaterial,
  createTaperedCrescentGeometry,
} from './utils/epicVfx';
import {detectSoftwareWebGL, resolveGraphicsBudget} from './utils/perf';
import {
  canSkipVictoryPose,
  computeVictoryCameraFrame,
  isVictoryPoseComplete,
  VICTORY_POSE_DURATION,
  VICTORY_POSE_PROFILES,
} from './utils/victoryPose';
import {
  BUILDING_STRUCTURES,
  CITY_LAYOUT,
  damageBuildingStructure,
  getEffectiveBuildingHeight,
  getGroundHeight,
  raycastBuildings,
  resetBuildingStructures,
  resetRoadCarves,
  resolveBuildingCollision,
} from './cityBuilder';
import {BossModel, type BossAnimState} from './components/BossModels';
import {
  CharacterSelectStage,
  type ShowcaseStageControl,
} from './components/CharacterSelectStage';
import {
  HeroAvatar,
  type AttackAnimId,
  type HeroAnimState,
} from './components/HeroModels';
import {
  OverheadNameplate,
  type NameplateState,
} from './components/OverheadNameplate';
import {ProceduralCity} from './components/ProceduralCity';
import {type RainPartImpulse, WeatherSystem} from './components/WeatherSystem';
import {
  CITY_HALF_EXTENT,
  getConfig,
  getWaveLevelTheme,
  getWaveSquad,
  getWaveSquadTitle,
  HERO_FINISHERS,
  HERO_MAP,
  THEME,
  TOTAL_CAMPAIGN_WAVES,
  VILLAIN_DEF_MAP,
} from './constants';
import {type InputSnapshot, useInput} from './input';
import {shapeStick, type TouchState} from './TouchControls';
import type {
  AllyMode,
  BossKind,
  DefeatReplayPhase,
  FloatingDamage,
  GraphicsQuality,
  HeroId,
  HudTelemetry,
  LightingPreset,
  VillainHudSlot,
  WaveUpgradesState,
  WeatherMode,
} from './types';
import {AssetCache} from './utils/AssetCache';
import {DebrisPhysicsManager} from './utils/DebrisPhysicsManager';
import {DestructionManager} from './utils/DestructionManager';
import {type DuoIntroState, updateDuoIntroCutscene} from './utils/DuoIntroDirector';
import {FireManager} from './utils/FireManager';
import {
  classifyHitImpactTier,
  computeContactPoint,
  HitImpactSystem,
} from './utils/HitImpactSystem';
import {LightningBoltPool} from './utils/LightningBoltPool';
import {VolumetricBeamPool} from './utils/VolumetricBeamRig';
import {gameAudio, type GameState} from './utils/helper';
import {ImpactTextPool} from './utils/ImpactTextPool';
import {ReplayBuffer} from './utils/ReplayBuffer';

// ============================================================================
// Pre-Allocated Scratch Vectors & Constants (Zero Per-Frame GC Allocations)
// ============================================================================
const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _vC = new THREE.Vector3();
const _vCamDesired = new THREE.Vector3();
const _vCamLook = new THREE.Vector3();
const _vCamDir = new THREE.Vector3();
const _vRayOrigin = new THREE.Vector3();
const _vRayHit = new THREE.Vector3();
const _vForward = new THREE.Vector3();
const _vRight = new THREE.Vector3();
const _vMove = new THREE.Vector3();
const _sunFocus = new THREE.Vector3();
const _sunForward = new THREE.Vector3();
const _dummy = new THREE.Object3D();
const _color = new THREE.Color();
const _upVec = new THREE.Vector3(0, 1, 0);
const _quatA = new THREE.Quaternion();

const MAX_PARTICLES = 320;
const MAX_SPARKS = 40;
const MAX_RINGS = 22;
const MAX_SLASHES = 18;
const MAX_DOMES = 10;
const MAX_CRATERS = 12;
const MAX_PROJECTILES = 48;
const MAX_DECOYS = 5;
const MAX_LIGHTNING = 6;
const MAX_VILLAINS = 4;
const MAX_DAMAGE_NUMS = 10;

interface VillainSim {
  id: number;
  active: boolean;
  kind: BossKind;
  name: string;
  title: string;
  accentColor: string;
  level: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rotX: number;
  rotY: number;
  rotZ: number;
  hp: number;
  maxHp: number;
  phase2: boolean;
  stunTimer: number;
  whiffTimer: number;
  skidBounceLeft: number;
  recoilBendTimer: number;
  superArmor: boolean;
  actionCd: number;
  comboCount: number;
  slamPhase: number;
  slamTimer: number;
  slamTargetX: number;
  slamTargetZ: number;
  flurrySlams: number;
  boomerangChargeTimer: number;
  boomerangTargetX: number;
  boomerangTargetY: number;
  boomerangTargetZ: number;
  batonInFlight: boolean;
  swaggerTimer: number;
  prevSpeed: number;
  ryujinMistTimer: number;
  ryujinCrescentChargeTimer: number;
  ryujinGuardHoldTimer: number;
  ryujinFlashDashCd: number;
  laserLockTimer: number;
  laserFireTimer: number;
  laserTargetX: number;
  laserTargetY: number;
  laserTargetZ: number;
  sweepTimer: number;
  sweepBaseYaw: number;
  stompCd: number;
  stompChargeTimer: number;
  titanBoostTimer: number;
  titanBoostCd: number;
  titanStepCd: number;
  titanIdleSteamCd: number;
  titanCannonPitch: number;
  titanCannonRecoil: number;
  vexusBarrageTimer: number;
  vexusMeteorTimer: number;
  vexusMeteorTargets: Array<{x: number; z: number}>;
  vexusBlinkCd: number;
  vexusBlinkFadeTimer: number;
  vexusMoteCd: number;
  vexusMoveCycle: number;
}

interface SparkSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  dx: number;
  dy: number;
  dz: number;
  speed: number;
  len: number;
  life: number;
  maxLife: number;
  color: string;
}

interface ParticleSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  size: number;
  gravity: number;
  color: string;
}

interface RingSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  rx: number;
  ry: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  color: string;
}

interface SlashSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  pitch: number;
  roll: number;
  maxScale: number;
  life: number;
  maxLife: number;
  color: string;
}

interface DomeSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  color: string;
}

interface CraterSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  radius: number;
  rotY: number;
  life: number;
  maxLife: number;
}

interface ProjectileSlot {
  active: boolean;
  fromPlayer: boolean;
  kind:
    | 'plasma'
    | 'shard'
    | 'vortex'
    | 'crimsonRepulse'
    | 'violetSphere'
    | 'emeraldWave'
    | 'emeraldDragon'
    | 'samuraiWave'
    | 'voidOrb'
    | 'voidMeteor'
    | 'mechLaser'
    | 'batonThrow'
    | 'voidStormSphere';
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  radius: number;
  damage: number;
  knockback: number;
  life: number;
  maxLife: number;
  color: string;
  pausedTimer: number;
  dropped: boolean;
  ownerVillainIdx: number;
  returning: boolean;
  hitPlayerOnce: boolean;
}

interface TankerSim {
  id: number;
  baseX: number;
  baseZ: number;
  baseRotY: number;
  x: number;
  z: number;
  rotY: number;
  hp: number;
  state: 'intact' | 'burning' | 'exploded';
  burnTimer: number;
}

const TANKER_SPAWNS: readonly [number, number, number][] = [
  [-56, -18, 0],
  [56, 18, Math.PI],
  [-18, 56, Math.PI / 2],
  [18, -56, -Math.PI / 2],
  [-62, 62, 0.78],
  [62, -62, -2.35],
];

interface LightningStrikeSlot {
  active: boolean;
  x: number;
  z: number;
  telegraphTimer: number; // 1.0s purple warning ring before bolt strikes!
  boltTimer: number; // 0.35s vertical lightning bolt visibility
  struck: boolean;
}

interface CarSim {
  id: number;
  baseX: number;
  baseZ: number;
  baseRotY: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rotX: number;
  rotY: number;
  rotZ: number;
  angX: number;
  angY: number;
  angZ: number;
  color: string;
  hp: number;
  launched: boolean;
  isSleeping: boolean;
  wrecked: boolean;
  smokeTick: number;
}

interface BreakableLampSim {
  baseX: number;
  baseZ: number;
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
  avz: number;
  broken: boolean;
  settled: boolean;
  sparkTimer: number;
  rattleTimer: number;
}

interface BarrierSim {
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
  launched: boolean;
  settled: boolean;
}

interface HydrantSim {
  baseX: number;
  baseZ: number;
  topX: number;
  topY: number;
  topZ: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  rz: number;
  broken: boolean;
  geyserTimer: number; // 15s pressurized white-blue water geyser!
}

interface CrateSim {
  id: number;
  baseX: number;
  baseZ: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rotX: number;
  rotY: number;
  rotZ: number;
  color: string;
  active: boolean;
  launched: boolean;
  isSleeping: boolean;
  matrixDirty: boolean;
  respawnTimer: number;
}

interface DecoySim {
  active: boolean;
  x: number;
  y: number;
  z: number;
  rotY: number;
  life: number;
}

/** Procedural canvas texture for glowing scorch impact craters on asphalt. */
function createCraterTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d')!;
  const scorch = ctx.createRadialGradient(128, 128, 10, 128, 128, 122);
  scorch.addColorStop(0, 'rgba(8, 8, 12, 0.96)');
  scorch.addColorStop(0.55, 'rgba(15, 12, 22, 0.84)');
  scorch.addColorStop(1, 'rgba(20, 15, 28, 0)');
  ctx.fillStyle = scorch;
  ctx.beginPath();
  ctx.arc(128, 128, 122, 0, Math.PI * 2);
  ctx.fill();
  const core = ctx.createRadialGradient(128, 128, 4, 128, 128, 56);
  core.addColorStop(0, 'rgba(254, 240, 138, 0.92)');
  core.addColorStop(0.48, 'rgba(249, 115, 22, 0.7)');
  core.addColorStop(1, 'rgba(249, 115, 22, 0)');
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(128, 128, 56, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 12; i++) {
    const ang = (i / 12) * Math.PI * 2 + (i % 3) * 0.14;
    ctx.strokeStyle = i % 2 === 0 ? '#fbbf24' : '#fb923c';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(128, 128);
    let r = 18;
    let curAng = ang;
    for (let seg = 0; seg < 4; seg++) {
      r += 24;
      curAng += seg % 2 === 0 ? 0.15 : -0.15;
      ctx.lineTo(128 + Math.cos(curAng) * r, 128 + Math.sin(curAng) * r);
    }
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Procedural dark starry cosmic dome texture for Aether-Six's Starfield Sanctum finisher. */
function createCosmicDomeTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const bg = ctx.createLinearGradient(0, 0, 0, 256);
  bg.addColorStop(0, '#02010a');
  bg.addColorStop(0.48, '#090724');
  bg.addColorStop(0.75, '#130b38');
  bg.addColorStop(1, '#040212');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 256);

  // Subtle cyan & violet nebula streaks
  for (let n = 0; n < 7; n++) {
    const nx = (n * 89 + 40) % 512;
    const ny = 40 + ((n * 43) % 160);
    const rg = ctx.createRadialGradient(nx, ny, 4, nx, ny, 78);
    rg.addColorStop(0, n % 2 === 0 ? 'rgba(56,189,248,0.22)' : 'rgba(192,132,252,0.24)');
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, 512, 256);
  }
  // Crisp starry pinpoints across the dome
  for (let i = 0; i < 260; i++) {
    const sx = (i * 197 + 13) % 512;
    const sy = (i * 83 + 29) % 256;
    const r = i % 11 === 0 ? 2.4 : i % 4 === 0 ? 1.5 : 0.9;
    ctx.fillStyle =
      i % 9 === 0 ? '#7dd3fc' : i % 7 === 0 ? '#e879f9' : '#ffffff';
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  // Glowing white-blue cosmic horizon band
  const band = ctx.createLinearGradient(0, 114, 0, 146);
  band.addColorStop(0, 'rgba(125,211,252,0)');
  band.addColorStop(0.5, 'rgba(224,242,254,0.65)');
  band.addColorStop(1, 'rgba(125,211,252,0)');
  ctx.fillStyle = band;
  ctx.fillRect(0, 114, 512, 32);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const SUN_OFFSET: readonly [number, number, number] = [32, 56, -38];
const SUN_SHADOW_EXTENT = 75; // Tight ±75u shadow camera frustum following player!
const MAX_POOL_LIGHTS = 3; // Fixed pre-allocated pool of 3 reusable PointLights!
const _cFogDay = new THREE.Color('#9ad3ff');
const _cFogSun = new THREE.Color(THEME.fogHex);
const _cFogNgt = new THREE.Color('#140a2e');
const _cSunDay = new THREE.Color('#fff9e6');
const _cSunSun = new THREE.Color('#ffd28e');
const _cSunNgt = new THREE.Color('#818cf8');
const _cAmbDay = new THREE.Color('#e6f2ff');
const _cAmbSun = new THREE.Color('#d8c8f8');
const _cAmbNgt = new THREE.Color('#7c6cff');

/** Unobtrusive live FPS monitor + studio PBR RoomEnvironment + adaptive graphics budget controller. */
function FpsAndQualityController({
  graphicsQuality,
  fpsDomRef,
}: {
  graphicsQuality: GraphicsQuality;
  fpsDomRef?: MutableRefObject<HTMLSpanElement | null>;
}) {
  const {gl, scene} = useThree();
  const framesRef = useRef(0);
  const accumRef = useRef(0);
  const isSoftwareGl = useMemo(() => detectSoftwareWebGL(), []);

  // Build crisp procedural PBR RoomEnvironment on hardware GPUs (skip expensive per-pixel PMREM IBL on software WebGL)
  useEffect(() => {
    if (isSoftwareGl) {
      scene.environment = null;
      return;
    }
    let envRT: THREE.WebGLRenderTarget | null = null;
    try {
      const pmrem = new THREE.PMREMGenerator(gl);
      const roomEnv = new RoomEnvironment();
      envRT = pmrem.fromScene(roomEnv, 0.04);
      scene.environment = envRT.texture;
      if ('environmentIntensity' in scene) {
        (scene as any).environmentIntensity = 0.45;
      }
      roomEnv.dispose();
      pmrem.dispose();
    } catch {
      // Fallback safely if PMREM is unavailable
    }
    return () => {
      if (envRT) {
        if (scene.environment === envRT.texture) {
          scene.environment = null;
        }
        envRT.dispose();
      }
    };
  }, [gl, isSoftwareGl, scene]);

  const shadowTickRef = useRef(0);
  const shadowIntervalRef = useRef(1);

  useEffect(() => {
    const budget = resolveGraphicsBudget(graphicsQuality, isSoftwareGl);
    const dpr = Math.min(window.devicePixelRatio || 1, budget.maxDpr);
    gl.setPixelRatio(dpr);
    gl.shadowMap.enabled = budget.shadowsEnabled;
    shadowIntervalRef.current = budget.shadowFrameInterval;
    // Throttle shadow-map passes to 30Hz on MEDIUM quality to slash GPU shadow cost in half!
    gl.shadowMap.autoUpdate = budget.shadowFrameInterval <= 1;
    gl.shadowMap.needsUpdate = true;
  }, [gl, graphicsQuality, isSoftwareGl]);

  useFrame((_, delta) => {
    if (shadowIntervalRef.current > 1 && gl.shadowMap.enabled) {
      shadowTickRef.current++;
      if (shadowTickRef.current >= shadowIntervalRef.current) {
        shadowTickRef.current = 0;
        gl.shadowMap.needsUpdate = true;
      }
    }
    framesRef.current++;
    accumRef.current += delta;
    if (accumRef.current >= 0.25) {
      const fps = Math.min(999, Math.round(framesRef.current / accumRef.current));
      if (fpsDomRef?.current) {
        fpsDomRef.current.textContent = `${fps} FPS`;
      }
      framesRef.current = 0;
      accumRef.current = 0;
    }
  });

  return null;
}

function DynamicLighting({
  lightingPreset,
  weatherMode,
  graphicsQuality,
  waveNumber,
  playerPosRef,
  darkMoodRef,
  ultDimRef,
  lightningFlashRef,
}: {
  lightingPreset: LightingPreset;
  weatherMode: WeatherMode;
  graphicsQuality: GraphicsQuality;
  waveNumber: number;
  playerPosRef: MutableRefObject<THREE.Vector3>;
  darkMoodRef: MutableRefObject<number>;
  ultDimRef: MutableRefObject<number>;
  lightningFlashRef: MutableRefObject<number>;
}) {
  const lightRef = useRef<THREE.DirectionalLight>(null);
  const ambRef = useRef<THREE.AmbientLight>(null);
  const hemiRef = useRef<THREE.HemisphereLight>(null);
  const {camera, scene} = useThree();
  const isSoftwareGl = useMemo(() => detectSoftwareWebGL(), []);

  // Dynamically resize DirectionalLight shadow map without recreating light (GPU HIGH: 1024, MED: 512, FAST/SW: OFF)
  useEffect(() => {
    const sun = lightRef.current;
    if (!sun) return;
    const budget = resolveGraphicsBudget(graphicsQuality, isSoftwareGl);
    sun.castShadow = budget.shadowsEnabled;
    const targetSz = budget.shadowMapSize;
    if (sun.shadow.mapSize.x !== targetSz || sun.shadow.mapSize.y !== targetSz) {
      sun.shadow.map?.dispose();
      sun.shadow.map = null;
      sun.shadow.mapSize.set(targetSz, targetSz);
      sun.shadow.needsUpdate = true;
    }
  }, [graphicsQuality, isSoftwareGl]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const isStorm =
      weatherMode === 'storm' || (weatherMode === 'auto' && waveNumber >= 3);
    const dark = Math.max(darkMoodRef.current, isStorm ? 0.36 : 0);
    const ultDim = ultDimRef.current;
    const boltFlash = lightningFlashRef.current;
    const targetFog =
      lightingPreset === 'day'
        ? _cFogDay
        : lightingPreset === 'night'
          ? _cFogNgt
          : _cFogSun;
    const targetSun =
      lightingPreset === 'day'
        ? _cSunDay
        : lightingPreset === 'night'
          ? _cSunNgt
          : _cSunSun;
    const targetAmb =
      lightingPreset === 'day'
        ? _cAmbDay
        : lightingPreset === 'night'
          ? _cAmbNgt
          : _cAmbSun;

    const sun = lightRef.current;
    if (sun) {
      // Tight ±75u shadow frustum follows the player smoothly!
      if (playerPosRef?.current) {
        _sunFocus.set(playerPosRef.current.x, 0, playerPosRef.current.z);
      } else {
        camera.getWorldDirection(_sunForward);
        _sunFocus.copy(camera.position).addScaledVector(_sunForward, 18);
        _sunFocus.y = 0;
      }
      sun.position.set(
        _sunFocus.x + SUN_OFFSET[0],
        _sunFocus.y + SUN_OFFSET[1],
        _sunFocus.z + SUN_OFFSET[2],
      );
      sun.target.position.copy(_sunFocus);
      sun.target.updateMatrixWorld();
      const baseInt =
        lightingPreset === 'day' ? 5.2 : lightingPreset === 'night' ? 3.1 : 4.8;
      const targetSunInt =
        (ultDim > 0.02
          ? baseInt * (1 - ultDim * 0.6)
          : Math.max(3.0, baseInt * (1 - dark * 0.34))) +
        boltFlash * 6.5;
      sun.intensity = THREE.MathUtils.lerp(sun.intensity, targetSunInt, dt * (boltFlash > 0.1 ? 26 : 6));
      sun.color.lerp(targetSun, dt * 4);
    }
    if (ambRef.current) {
      const baseAmb =
        lightingPreset === 'day' ? 1.85 : lightingPreset === 'night' ? 1.5 : 1.6;
      const targetAmbInt =
        ultDim > 0.02
          ? baseAmb * (1 - ultDim * 0.6)
          : Math.max(1.5, baseAmb * (1 - dark * 0.2));
      ambRef.current.intensity = THREE.MathUtils.lerp(
        ambRef.current.intensity,
        targetAmbInt,
        dt * 6,
      );
      ambRef.current.color.lerp(targetAmb, dt * 4);
    }
    if (hemiRef.current) {
      const baseHemi =
        lightingPreset === 'day' ? 1.5 : lightingPreset === 'night' ? 0.95 : 1.4;
      const targetHemiInt =
        ultDim > 0.02
          ? baseHemi * (1 - ultDim * 0.6)
          : baseHemi * (1 - dark * 0.25);
      hemiRef.current.intensity = THREE.MathUtils.lerp(
        hemiRef.current.intensity,
        targetHemiInt,
        dt * 6,
      );
    }
    if (scene.fog instanceof THREE.FogExp2) {
      scene.fog.color.lerp(targetFog, dt * 4);
      const targetFogDensity =
        weatherMode === 'clear'
          ? 0.0022
          : isStorm
            ? 0.0054
            : 0.0038;
      scene.fog.density = THREE.MathUtils.lerp(scene.fog.density, targetFogDensity, dt * 3);
    }
  });

  const budget = resolveGraphicsBudget(graphicsQuality, isSoftwareGl);
  const shadowRes = budget.shadowMapSize;

  return (
    <>
      <ambientLight
        ref={ambRef}
        color={getConfig('ambientColor')}
        intensity={getConfig('ambientIntensity')}
      />
      <directionalLight
        ref={lightRef}
        intensity={getConfig('sunIntensity')}
        color={getConfig('sunColor')}
        castShadow={budget.shadowsEnabled}
        shadow-mapSize={[shadowRes, shadowRes]}
        shadow-camera-near={1}
        shadow-camera-far={200}
        shadow-camera-left={-SUN_SHADOW_EXTENT}
        shadow-camera-right={SUN_SHADOW_EXTENT}
        shadow-camera-top={SUN_SHADOW_EXTENT}
        shadow-camera-bottom={-SUN_SHADOW_EXTENT}
        shadow-bias={-0.0005}
        shadow-normalBias={0.03}
      />
      <hemisphereLight
        ref={hemiRef}
        color={getConfig('hemiSkyColor')}
        groundColor={getConfig('hemiGroundColor')}
        intensity={getConfig('hemiIntensity')}
      />
    </>
  );
}

/** Large Red-and-Silver Explosive Fuel Tanker Truck parked at key intersections. */
const FuelTankerVisual = React.memo(function FuelTankerVisual() {
  return (
    <group>
      {/* Heavy Chassis Frame */}
      <mesh position={[0, 0.52, 0]} castShadow receiveShadow>
        <boxGeometry args={[2.5, 0.45, 7.6]} />
        <meshStandardMaterial color="#1e293b" roughness={0.65} metalness={0.55} />
      </mesh>
      {/* Red Tractor Cab (-Z front) */}
      <mesh position={[0, 1.55, -2.65]} castShadow>
        <boxGeometry args={[2.45, 1.75, 2.25]} />
        <meshStandardMaterial color="#dc2626" roughness={0.28} metalness={0.45} />
      </mesh>
      {/* Tinted Windshield */}
      <mesh position={[0, 1.82, -3.79]}>
        <boxGeometry args={[2.1, 0.72, 0.06]} />
        <meshStandardMaterial color="#0f1c2e" roughness={0.1} metalness={0.88} />
      </mesh>
      {/* Glowing Headlights */}
      <mesh position={[-0.85, 0.96, -3.8]}>
        <boxGeometry args={[0.42, 0.22, 0.05]} />
        <meshBasicMaterial color="#fef08a" toneMapped={false} />
      </mesh>
      <mesh position={[0.85, 0.96, -3.8]}>
        <boxGeometry args={[0.42, 0.22, 0.05]} />
        <meshBasicMaterial color="#fef08a" toneMapped={false} />
      </mesh>
      {/* Silver Cylindrical Fuel Tank with Red Hazard Bands */}
      <mesh position={[0, 1.78, 1.15]} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <cylinderGeometry args={[1.15, 1.15, 5.1, 14]} />
        <meshStandardMaterial color="#cbd5e1" metalness={0.86} roughness={0.22} />
      </mesh>
      <mesh position={[0, 1.78, 0.1]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[1.18, 1.18, 0.55, 14]} />
        <meshStandardMaterial
          color="#ef4444"
          emissive="#991b1b"
          emissiveIntensity={0.4}
          roughness={0.35}
        />
      </mesh>
      <mesh position={[0, 1.78, 2.2]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[1.18, 1.18, 0.55, 14]} />
        <meshStandardMaterial
          color="#ef4444"
          emissive="#991b1b"
          emissiveIntensity={0.4}
          roughness={0.35}
        />
      </mesh>
      {/* 6 Heavy Truck Tires grounded cleanly at y = 0 */}
      {[
        [-1.24, 0.48, -2.5],
        [1.24, 0.48, -2.5],
        [-1.24, 0.48, 0.6],
        [1.24, 0.48, 0.6],
        [-1.24, 0.48, 2.45],
        [1.24, 0.48, 2.45],
      ].map((p, i) => (
        <mesh
          key={i}
          position={[p[0], p[1], p[2]]}
          rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.48, 0.48, 0.34, 10]} />
          <meshStandardMaterial color="#0f172a" roughness={0.9} />
        </mesh>
      ))}
    </group>
  );
});

// Shared GPU-pooled car geometries & materials (cuts ~180 parked-car draw calls & buffer allocations!)
const CAR_SHARED = {
  bodyGeo: new THREE.BoxGeometry(1.94, 0.56, 4.16),
  cabinGeo: new THREE.BoxGeometry(1.64, 0.48, 2.02),
  headlightBarGeo: new THREE.BoxGeometry(1.62, 0.16, 0.08),
  taillightBarGeo: new THREE.BoxGeometry(1.62, 0.14, 0.08),
  undercarGeo: new THREE.BoxGeometry(2.04, 0.34, 3.3),
  cabinMat: new THREE.MeshStandardMaterial({
    color: '#0f1c2e',
    roughness: 0.1,
    metalness: 0.85,
  }),
  undercarMat: new THREE.MeshStandardMaterial({
    color: '#111827',
    roughness: 0.85,
    metalness: 0.2,
  }),
  headlightMat: new THREE.MeshBasicMaterial({
    color: '#fef08a',
    toneMapped: false,
  }),
  taillightMat: new THREE.MeshBasicMaterial({
    color: '#ef4444',
    toneMapped: false,
  }),
};

/** Physics-enabled downtown parked car visual (pooled shared geometry/materials — 4x fewer draw calls!). */
const ParkedCarVisual = React.memo(function ParkedCarVisual({
  color,
  bodyMatRef,
  roofMatRef,
}: {
  color: string;
  bodyMatRef: (m: THREE.MeshStandardMaterial | null) => void;
  roofMatRef: (m: THREE.MeshStandardMaterial | null) => void;
}) {
  return (
    <group>
      <mesh
        position={[0, 0.32, 0]}
        geometry={CAR_SHARED.undercarGeo}
        material={CAR_SHARED.undercarMat}
      />
      <mesh
        position={[0, 0.64, 0]}
        geometry={CAR_SHARED.bodyGeo}
        castShadow={false}
        receiveShadow>
        <meshStandardMaterial
          ref={(m) => {
            bodyMatRef(m);
            roofMatRef(m);
          }}
          color={color}
          roughness={0.26}
          metalness={0.52}
        />
      </mesh>
      <mesh
        position={[0, 1.1, 0.18]}
        geometry={CAR_SHARED.cabinGeo}
        material={CAR_SHARED.cabinMat}
      />
      <mesh
        position={[0, 0.62, -2.08]}
        geometry={CAR_SHARED.headlightBarGeo}
        material={CAR_SHARED.headlightMat}
      />
      <mesh
        position={[0, 0.64, 2.08]}
        geometry={CAR_SHARED.taillightBarGeo}
        material={CAR_SHARED.taillightMat}
      />
    </group>
  );
});

// ============================================================================
// Boss Rush Gameplay Scene (60 FPS Delta-Time Simulation)
// ============================================================================
interface SceneProps {
  gameState: GameState;
  setGameState: React.Dispatch<React.SetStateAction<GameState>>;
  inputRef: MutableRefObject<InputSnapshot>;
  touchRef: MutableRefObject<TouchState>;
  exitChat: (payload: Record<string, unknown>) => Promise<void>;
  gameStateRef: MutableRefObject<GameState>;
  selectedHero: HeroId;
  partnerHero: HeroId;
  allyMode: AllyMode;
  onHotSwapHeroes: (newMain: HeroId, newPartner: HeroId) => void;
  emergencyBackupHero: HeroId | null;
  emergencyBackupNonce: number;
  onEmergencyBackupTrigger: (open: boolean) => void;
  dynamicCamEnabled: boolean;
  onToggleDynamicCam: () => void;
  waveNumber: number;
  waveJumpNonce: number;
  lightingPreset: LightingPreset;
  weatherMode: WeatherMode;
  onCycleWeather: () => void;
  graphicsQuality: GraphicsQuality;
  onCycleGraphicsQuality: () => void;
  sharedPlayerPosRef: MutableRefObject<THREE.Vector3>;
  darkMoodRef: MutableRefObject<number>;
  ultDimRef: MutableRefObject<number>;
  lightningFlashRef: MutableRefObject<number>;
  resetCitySignal: number;
  collapseNearestSignal: number;
  victoryPoseSignal: number;
  victoryPoseSkipSignal: number;
  victoryShowcaseActive: boolean;
  onToggleSandbox: () => void;
  upgradesRef: MutableRefObject<WaveUpgradesState>;
  fullHealSignal: number;
  onBossDefeated: (defeatedWave: number) => void;
  isPaused: boolean;
  onTogglePauseMenu: () => void;
  assistOnRef: MutableRefObject<boolean>;
  hudTelemetryRef: MutableRefObject<HudTelemetry>;
  onHudSync: () => void;
  isOverlayVisible: boolean;
}

function Scene({
  gameState,
  setGameState,
  inputRef,
  touchRef,
  exitChat,
  gameStateRef,
  selectedHero,
  partnerHero,
  allyMode,
  onHotSwapHeroes,
  emergencyBackupHero,
  emergencyBackupNonce,
  onEmergencyBackupTrigger,
  dynamicCamEnabled,
  onToggleDynamicCam,
  waveNumber,
  waveJumpNonce,
  lightingPreset,
  weatherMode,
  onCycleWeather,
  graphicsQuality,
  onCycleGraphicsQuality,
  sharedPlayerPosRef,
  darkMoodRef,
  ultDimRef,
  lightningFlashRef,
  resetCitySignal,
  collapseNearestSignal,
  victoryPoseSignal,
  victoryPoseSkipSignal,
  victoryShowcaseActive,
  onToggleSandbox,
  upgradesRef,
  fullHealSignal,
  onBossDefeated,
  isPaused,
  onTogglePauseMenu,
  assistOnRef,
  hudTelemetryRef,
  onHudSync,
  isOverlayVisible,
}: SceneProps) {
  const {camera, size} = useThree();
  const craterTex = useMemo(() => createCraterTexture(), []);
  const cosmicDomeTex = useMemo(() => createCosmicDomeTexture(), []);
  const slashGeo = useMemo(() => createTaperedCrescentGeometry(), []);
  const domeGeo = useMemo(() => new THREE.IcosahedronGeometry(1, 2), []);
  const slashMats = useMemo(
    () => Array.from({length: MAX_SLASHES}, () => createAnimeSlashShaderMaterial('#00ff88')),
    [],
  );
  const domeMats = useMemo(
    () => Array.from({length: MAX_DOMES}, () => createShockwaveDomeShaderMaterial('#fef08a')),
    [],
  );
  const destruction = useMemo(() => new DestructionManager(), []);
  const debrisPhysics = useMemo(() => new DebrisPhysicsManager(), []);
  const fireManager = useMemo(() => new FireManager(), []);
  const lightningPool = useMemo(() => new LightningBoltPool(), []);
  const beamPool = useMemo(() => new VolumetricBeamPool(), []);
  const damagePool = useMemo(() => new FloatingNumberPool(), []);
  const hitImpact = useMemo(() => new HitImpactSystem(), []);
  const victoryStageVfxRef = useRef<THREE.Group>(null);
  const victoryPillarMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const victoryRingMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const victoryOrbitRingRef = useRef<THREE.Mesh>(null);
  const duoIntroStateRef = useRef<DuoIntroState>({
    p1Pos: new THREE.Vector3(-1.6, 0, 26),
    p1RotY: 0,
    p2Pos: new THREE.Vector3(1.6, 26, 26.4),
    p2RotY: -0.14,
    p2Visible: false,
    p2ActiveAfter: true,
    shotFiredMask: 0,
  });
  useEffect(() => {
    return () => {
      lightningPool.dispose();
      damagePool.dispose();
      beamPool.dispose();
      hitImpact.dispose();
    };
  }, [lightningPool, beamPool, damagePool, hitImpact]);
  const impactText = useMemo(() => new ImpactTextPool(), []);
  const replayBuffer = useMemo(() => new ReplayBuffer(), []);
  useEffect(() => {
    resetBuildingStructures();
    resetRoadCarves();
    if (ringInstMeshRef.current) {
      _dummy.position.set(0, -999, 0);
      _dummy.scale.set(0, 0, 0);
      _dummy.updateMatrix();
      for (let i = 0; i < MAX_RINGS; i++) {
        ringInstMeshRef.current.setMatrixAt(i, _dummy.matrix);
      }
      ringInstMeshRef.current.instanceMatrix.needsUpdate = true;
    }
    return () => {
      destruction.dispose();
      debrisPhysics.dispose();
      fireManager.dispose();
      impactText.dispose();
      craterTex.dispose();
      cosmicDomeTex.dispose();
      slashGeo.dispose();
      domeGeo.dispose();
      for (let i = 0; i < slashMats.length; i++) slashMats[i].dispose();
      for (let i = 0; i < domeMats.length; i++) domeMats[i].dispose();
    };
  }, [
    cosmicDomeTex,
    craterTex,
    debrisPhysics,
    destruction,
    domeGeo,
    domeMats,
    fireManager,
    impactText,
    slashGeo,
    slashMats,
  ]);

  // Visual Refs
  const playerGroupRef = useRef<THREE.Group>(null);
  const partnerGroupRef = useRef<THREE.Group>(null);
  const partnerReviveRingRef = useRef<THREE.Mesh>(null);
  const partnerBeamRef = useRef<THREE.Group>(null);
  const backupMeteorRef = useRef<THREE.Group>(null);
  const kazeVortexBladeRef = useRef<THREE.Group>(null);
  // Fixed Pre-Allocated Pool of 3 Reusable Dynamic PointLights (impacts, beams, intro rim, and closest fire — ZERO shader recompilation!)
  const impactLightRefs = useRef<Array<THREE.PointLight | null>>([]);
  const impactLightPoolRef = useRef<
    Array<{x: number; y: number; z: number; color: string; timer: number; maxTimer: number}>
  >(
    Array.from({length: MAX_POOL_LIGHTS}, () => ({
      x: 0,
      y: 2,
      z: 0,
      color: '#fef08a',
      timer: 0,
      maxTimer: 0.25,
    })),
  );
  const impactLightCursorRef = useRef(0);
  // Dual Rim light request states fulfilled by slots 0 & 1 of the fixed 3-PointLight pool (zero extra scene lights!)
  const introRimStateRef = useRef({x: 0, y: 3, z: 28, color: '#fbbf24', intensity: 0});
  const introRim2StateRef = useRef({x: 0, y: 3, z: 28, color: '#38bdf8', intensity: 0});
  const skyBoltCdRef = useRef(0);
  const rainPartRef = useRef<RainPartImpulse>({
    x: 0,
    z: 0,
    radius: 0,
    strength: 0,
    timer: 0,
  });
  const freezeBubbleRadiusRef = useRef<number>(0);
  const introCometRef = useRef<THREE.Group>(null);
  const introMistRef = useRef<THREE.Mesh>(null);
  // 14 Orbiting Pebbles (Solaris/Vexus) + 64 Frozen Raindrops in 4.5u Sphere (Aether-Six)
  const introOrbitPebblesRef = useRef<THREE.Group>(null);
  const introFrozenRainRef = useRef<THREE.InstancedMesh>(null);
  const frozenDropSeeds = useMemo(
    () =>
      Array.from({length: 64}, (_, i) => {
        const ang = (i * 2.39996) % (Math.PI * 2);
        const r = 1.05 + (((i * 17) % 100) / 100) * 3.45; // 1.05u .. 4.5u sphere!
        return {
          x: Math.cos(ang) * r,
          y: 0.4 + (((i * 31) % 100) / 100) * 3.1,
          z: Math.sin(ang) * r,
          phase: i * 0.73,
        };
      }),
    [],
  );
  // 3.2s Royal Villain Entrance 3D Choreography Props
  const royalDropPodsRef = useRef<THREE.Group>(null);
  const royalPodRefs = useRef<Array<THREE.Group | null>>([]);
  const royalPodDoorLRef = useRef<THREE.Mesh>(null);
  const royalPodDoorRRef = useRef<THREE.Mesh>(null);
  const royalCrimsonFogRef = useRef<THREE.Mesh>(null);
  const royalShadowRef = useRef<THREE.Mesh>(null);
  const titanDropStreakRef = useRef<THREE.Group>(null);
  const royalPortalRef = useRef<THREE.Group>(null);
  const villainGroupRefs = useRef<Array<THREE.Group | null>>([]);
  const mechSweepBeam2Ref = useRef<THREE.Mesh>(null);
  const afterimageRef = useRef<THREE.Group>(null);
  const afterimageBodyMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const afterimageHeadMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const samuraiTrailRef = useRef<THREE.Group>(null);
  const samuraiTrail2Ref = useRef<THREE.Group>(null);
  const royalCrimsonBoltRef = useRef<THREE.Group>(null);
  const particleMeshRef = useRef<THREE.InstancedMesh>(null);
  const sparkMeshRef = useRef<THREE.InstancedMesh>(null);
  const crateMeshRef = useRef<THREE.InstancedMesh>(null);
  const projMeshRef = useRef<THREE.InstancedMesh>(null);
  const ringInstMeshRef = useRef<THREE.InstancedMesh>(null);
  const slashRefs = useRef<Array<THREE.Mesh | null>>([]);
  const domeRefs = useRef<Array<THREE.Mesh | null>>([]);
  const craterRefs = useRef<Array<THREE.Mesh | null>>([]);
  const carRefs = useRef<Array<THREE.Group | null>>([]);
  const carBodyMatsRef = useRef<Array<THREE.MeshStandardMaterial | null>>([]);
  const carRoofMatsRef = useRef<Array<THREE.MeshStandardMaterial | null>>([]);
  const decoyRefs = useRef<Array<THREE.Group | null>>([]);
  const breakLampPoleMeshRef = useRef<THREE.InstancedMesh>(null);
  const breakLampBaseMeshRef = useRef<THREE.InstancedMesh>(null);
  const barrierMeshRef = useRef<THREE.InstancedMesh>(null);
  const hydrantTopMeshRef = useRef<THREE.InstancedMesh>(null);
  const hydrantBaseMeshRef = useRef<THREE.InstancedMesh>(null);
  const tankerRefs = useRef<Array<THREE.Group | null>>([]);
  const lockReticleRef = useRef<THREE.Group>(null);
  const koSkyBeamRef = useRef<THREE.Mesh>(null);
  const clashGroupRef = useRef<THREE.Group>(null);
  const clashHeroBeamRef = useRef<THREE.Mesh>(null);
  const clashBossBeamRef = useRef<THREE.Mesh>(null);
  const clashOrbRef = useRef<THREE.Mesh>(null);
  const samuraiClone1Ref = useRef<THREE.Group>(null);
  const samuraiClone2Ref = useRef<THREE.Group>(null);
  const mechSweepBeamRef = useRef<THREE.Mesh>(null);
  const subLogRef = useRef<THREE.Group>(null);
  const dramaticSphereRef = useRef<THREE.Group>(null);
  const dramaticDownBeamRef = useRef<THREE.Group>(null);
  const dramaticClonesGroupRef = useRef<THREE.Group>(null);
  const dramaticCloneRefs = useRef<Array<THREE.Group | null>>([]);
  const dramaticWindDomeRef = useRef<THREE.Mesh>(null);
  const dramaticCosmicDomeRef = useRef<THREE.Group>(null);
  const dramaticCosmicRingRef = useRef<THREE.Mesh>(null);
  const aetherBlueVortexRef = useRef<THREE.Group>(null);
  const kensaiXArcRef = useRef<THREE.Group>(null);
  const dramaticNineLinesRef = useRef<THREE.Group>(null);
  // Multi-Finisher Extra 3D VFX Refs (Dragon Coil, Tornado, Spirit Orb, Lightning Spear, White Clouds, Afterimages)
  const dragonCoilRef = useRef<THREE.Group>(null);
  const emeraldTornadoRef = useRef<THREE.Group>(null);
  const lightningSpearRef = useRef<THREE.Group>(null);
  const whiteCloudsRef = useRef<THREE.Group>(null);
  const omniGhostsRef = useRef<THREE.Group>(null);
  const omniGhostItemRefs = useRef<Array<THREE.Group | null>>([]);
  const replayBurstRef = useRef<THREE.Mesh>(null);
  const beamGroupRef = useRef<THREE.Group>(null);
  const beamCoreRef = useRef<THREE.Mesh>(null);
  const beamOuterRef = useRef<THREE.Mesh>(null);
  const beamHelixRefs = useRef<Array<THREE.Mesh | null>>([]);
  const coneBlastRef = useRef<THREE.Group>(null);
  const grappleMeshRef = useRef<THREE.Mesh>(null);

  // Boss Attack Telegraph Visual Refs
  const bruiserSlamRingRef = useRef<THREE.Mesh>(null);
  const titanStompRingRef = useRef<THREE.Mesh>(null);
  const kairoRushLaneRef = useRef<THREE.Mesh>(null);
  const vexusCaptureRingRef = useRef<THREE.Group>(null);
  const vexusCaptureInnerRef = useRef<THREE.Mesh>(null);
  const vexusMeteorRiftRefs = useRef<Array<THREE.Group | null>>([]);
  const vexusMeteorWarnRefs = useRef<Array<THREE.Mesh | null>>([]);
  const mechLaserWarnLRef = useRef<THREE.Mesh>(null);
  const mechLaserWarnRRef = useRef<THREE.Mesh>(null);
  const mechLaserFireLRef = useRef<THREE.Mesh>(null);
  const mechLaserFireRRef = useRef<THREE.Mesh>(null);
  const lightningRingRefs = useRef<Array<THREE.Mesh | null>>([]);
  const lightningBoltRefs = useRef<Array<THREE.Group | null>>([]);

  const [showBossFinishBanner, setShowBossFinishBanner] = useState(false);
  const [showPartnerReviveHint, setShowPartnerReviveHint] = useState(false);
  const [squadKinds, setSquadKinds] = useState<BossKind[]>(() =>
    getWaveSquad(waveNumber),
  );
  const [finishTargetIdx, setFinishTargetIdx] = useState(0);

  const endlessCycle = Math.max(0, waveNumber - TOTAL_CAMPAIGN_WAVES);
  const waveLeadKind = squadKinds[0] ?? 'cyberBruiser';
  const activeBossDef = VILLAIN_DEF_MAP[waveLeadKind];

  const heroAnimRef = useRef<HeroAnimState>({
    speed: 0,
    grounded: true,
    flying: false,
    isBlocking: false,
    awakening: false,
    isPowerCharging: false,
    dashing: false,
    hurtTimer: 0,
    whiteFlashTimer: 0,
    volleySpread: 1.0,
    attackAnimId: 'none',
    attackPhase: 'none',
    attackProgress: 0,
    attackWindupFrac: 0.25,
    comboStep: 1,
    shotHand: 0,
    colossusStage: 0,
    landingTimer: 0,
    ultimateGlow: 0,
    leapCharge: 0,
    cometActive: false,
    stasisDomeTimer: 0,
    eyeGlintTimer: 0,
    downed: false,
    introShot: 0,
    introProgress: 0,
    introTime: 0,
    dramaticBeat: 0,
    dramaticProgress: 0,
  });

  const partnerAnimRef = useRef<HeroAnimState>({
    speed: 0,
    grounded: true,
    flying: false,
    isBlocking: false,
    awakening: false,
    isPowerCharging: false,
    dashing: false,
    hurtTimer: 0,
    whiteFlashTimer: 0,
    volleySpread: 1.0,
    attackAnimId: 'none',
    attackPhase: 'none',
    attackProgress: 0,
    attackWindupFrac: 0.25,
    comboStep: 1,
    shotHand: 0,
    colossusStage: 0,
    landingTimer: 0,
    ultimateGlow: 0,
    leapCharge: 0,
    cometActive: false,
    stasisDomeTimer: 0,
    eyeGlintTimer: 0,
    downed: false,
    dramaticBeat: 0,
    dramaticProgress: 0,
  });

  const villainAnimRefs = useRef<Array<MutableRefObject<BossAnimState>>>(
    Array.from({length: MAX_VILLAINS}, () => ({
      current: {
        speed: 0,
        attackKind: 'idle',
        attackTimer: 0,
        hitFlash: 0,
        phase2: false,
        stunned: false,
        whiffStumble: false,
        thrusterLunge: false,
        superArmor: false,
      },
    })),
  );

  // 3D Floating Overhead Nameplate Refs (Main Hero, Partner Ally, and 4 Villain Slots)
  const playerPlateRef = useRef<NameplateState>({
    visible: true,
    name: HERO_MAP[selectedHero].name,
    title: HERO_MAP[selectedHero].codename,
    level: waveNumber,
    accentColor: HERO_MAP[selectedHero].accentColor,
    hpRatio: 1,
    showHpBar: false,
    tag: 'HERO',
  });
  const partnerPlateRef = useRef<NameplateState>({
    visible: false,
    name: HERO_MAP[partnerHero].name,
    title: HERO_MAP[partnerHero].codename,
    level: waveNumber,
    accentColor: HERO_MAP[partnerHero].accentColor,
    hpRatio: 1,
    showHpBar: true,
    tag: 'ALLY',
  });
  const villainPlateRefs = useRef<Array<MutableRefObject<NameplateState>>>(
    Array.from({length: MAX_VILLAINS}, () => ({
      current: {
        visible: false,
        name: 'KAIRO',
        title: 'Cyber Enforcer',
        level: 1,
        accentColor: '#ff2e4c',
        hpRatio: 1,
        showHpBar: true,
        superArmor: false,
      },
    })),
  );

  // Pre-Allocated 4-Slot Multi-Villain Wave Squad Pool
  const villainsRef = useRef<VillainSim[]>(
    Array.from({length: MAX_VILLAINS}, (_, idx) => ({
      id: idx,
      active: false,
      kind: 'cyberBruiser' as BossKind,
      name: 'KAIRO',
      title: 'Cyber Enforcer',
      accentColor: '#ff2e4c',
      level: 1,
      x: 0,
      y: 0,
      z: -22,
      vx: 0,
      vy: 0,
      vz: 0,
      rotX: 0,
      rotY: Math.PI,
      rotZ: 0,
      hp: 460,
      maxHp: 460,
      phase2: false,
      stunTimer: 0,
      whiffTimer: 0,
      skidBounceLeft: 0,
      recoilBendTimer: 0,
      superArmor: false,
      actionCd: 1.5,
      comboCount: 0,
      slamPhase: 0,
      slamTimer: 0,
      slamTargetX: 0,
      slamTargetZ: 0,
      flurrySlams: 0,
      boomerangChargeTimer: 0,
      boomerangTargetX: 0,
      boomerangTargetY: 4,
      boomerangTargetZ: 0,
      batonInFlight: false,
      swaggerTimer: 0,
      prevSpeed: 0,
      ryujinMistTimer: 0,
      ryujinCrescentChargeTimer: 0,
      ryujinGuardHoldTimer: 0,
      ryujinFlashDashCd: 1.4,
      laserLockTimer: 0,
      laserFireTimer: 0,
      laserTargetX: 0,
      laserTargetY: 1.4,
      laserTargetZ: 0,
      sweepTimer: 0,
      sweepBaseYaw: 0,
      stompCd: 3.5,
      stompChargeTimer: 0,
      titanBoostTimer: 0,
      titanBoostCd: 2.5,
      titanStepCd: 0.4,
      titanIdleSteamCd: 1.4,
      titanCannonPitch: 0.04,
      titanCannonRecoil: 0,
      vexusBarrageTimer: 0,
      vexusMeteorTimer: 0,
      vexusMeteorTargets: [
        {x: 0, z: 0},
        {x: 0, z: 0},
        {x: 0, z: 0},
      ],
      vexusBlinkCd: 3.5,
      vexusBlinkFadeTimer: 0,
      vexusMoteCd: 0.3,
      vexusMoveCycle: 0,
    })),
  );

  // 6 Large Red-and-Silver Explosive Fuel Tanker Trucks parked at key intersections
  const tankersRef = useRef<TankerSim[]>(
    TANKER_SPAWNS.map((t, idx) => ({
      id: idx,
      baseX: t[0],
      baseZ: t[1],
      baseRotY: t[2],
      x: t[0],
      z: t[1],
      rotY: t[2],
      hp: 65,
      state: 'intact',
      burnTimer: 0,
    })),
  );

  // Physics Parked Cars & Crates
  const carsRef = useRef<CarSim[]>(
    CITY_LAYOUT.parkedCars.map((sp) => ({
      id: sp.id,
      baseX: sp.x,
      baseZ: sp.z,
      baseRotY: sp.rotY,
      x: sp.x,
      y: 0,
      z: sp.z,
      vx: 0,
      vy: 0,
      vz: 0,
      rotX: 0,
      rotY: sp.rotY,
      rotZ: 0,
      angX: 0,
      angY: 0,
      angZ: 0,
      color: sp.color,
      hp: 85,
      launched: false,
      isSleeping: true,
      wrecked: false,
      smokeTick: 0,
    })),
  );

  // Breakable Plaza Streetlamps (12 interactive lampposts around the arena perimeter!)
  const breakLampsRef = useRef<BreakableLampSim[]>(
    Array.from({length: 12}, (_, i) => {
      const ang = (i / 12) * Math.PI * 2;
      const r = 39.5;
      const lx = Math.cos(ang) * r;
      const lz = Math.sin(ang) * r;
      return {
        baseX: lx,
        baseZ: lz,
        x: lx,
        y: 3.3,
        z: lz,
        vx: 0,
        vy: 0,
        vz: 0,
        rx: 0,
        ry: -ang,
        rz: 0,
        avx: 0,
        avz: 0,
        broken: false,
        settled: false,
        sparkTimer: 0,
        rattleTimer: 0,
      };
    }),
  );

  // Breakable Roadside Concrete Barriers (16 heavy jersey barriers framing the battle plaza!)
  const barriersRef = useRef<BarrierSim[]>(
    Array.from({length: 16}, (_, i) => {
      const ang = (i / 16) * Math.PI * 2 + 0.1;
      const r = 36.2;
      return {
        x: Math.cos(ang) * r,
        y: 0.55,
        z: Math.sin(ang) * r,
        vx: 0,
        vy: 0,
        vz: 0,
        rx: 0,
        ry: -ang,
        rz: 0,
        avx: 0,
        avy: 0,
        avz: 0,
        launched: false,
        settled: false,
      };
    }),
  );

  // Breakable Red Fire Hydrants (8 plaza curb hydrants that spray 15s pressurized water geysers!)
  const hydrantsRef = useRef<HydrantSim[]>(
    Array.from({length: 8}, (_, i) => {
      const ang = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const r = 32.5;
      const hx = Math.cos(ang) * r;
      const hz = Math.sin(ang) * r;
      return {
        baseX: hx,
        baseZ: hz,
        topX: hx,
        topY: 0.62,
        topZ: hz,
        vx: 0,
        vy: 0,
        vz: 0,
        rx: 0,
        rz: 0,
        broken: false,
        geyserTimer: 0,
      };
    }),
  );

  const cratesRef = useRef<CrateSim[]>(
    CITY_LAYOUT.crateSpawns.map((sp) => ({
      id: sp.id,
      baseX: sp.x,
      baseZ: sp.z,
      x: sp.x,
      y: 0.72,
      z: sp.z,
      vx: 0,
      vy: 0,
      vz: 0,
      rotX: 0,
      rotY: (sp.id * 0.7) % Math.PI,
      rotZ: 0,
      color: sp.color,
      active: true,
      launched: false,
      isSleeping: true,
      matrixDirty: true,
      respawnTimer: 0,
    })),
  );

  // Pooled VFX & Entities
  const particlesRef = useRef<ParticleSlot[]>(
    Array.from({length: MAX_PARTICLES}, () => ({
      active: false,
      x: 0,
      y: -999,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      life: 0,
      maxLife: 1,
      size: 0.35,
      gravity: 16,
      color: '#fbbf24',
    })),
  );
  const sparksRef = useRef<SparkSlot[]>(
    Array.from({length: MAX_SPARKS}, () => ({
      active: false,
      x: 0,
      y: -999,
      z: 0,
      dx: 0,
      dy: 1,
      dz: 0,
      speed: 28,
      len: 2.2,
      life: 0,
      maxLife: 0.24,
      color: '#fef08a',
    })),
  );
  const ringsRef = useRef<RingSlot[]>(
    Array.from({length: MAX_RINGS}, () => ({
      active: false,
      x: 0,
      y: -999,
      z: 0,
      rx: -Math.PI / 2,
      ry: 0,
      maxRadius: 10,
      life: 0,
      maxLife: 0.45,
      color: '#fbbf24',
    })),
  );
  const slashesRef = useRef<SlashSlot[]>(
    Array.from({length: MAX_SLASHES}, () => ({
      active: false,
      x: 0,
      y: -999,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      yaw: 0,
      pitch: 0,
      roll: 0,
      maxScale: 4,
      life: 0,
      maxLife: 0.28,
      color: '#fb923c',
    })),
  );
  const domesRef = useRef<DomeSlot[]>(
    Array.from({length: MAX_DOMES}, () => ({
      active: false,
      x: 0,
      y: -999,
      z: 0,
      maxRadius: 8,
      life: 0,
      maxLife: 0.4,
      color: '#fef08a',
    })),
  );
  const cratersRef = useRef<CraterSlot[]>(
    Array.from({length: MAX_CRATERS}, () => ({
      active: false,
      x: 0,
      y: -999,
      z: 0,
      radius: 7,
      rotY: 0,
      life: 0,
      maxLife: 16,
    })),
  );
  const projsRef = useRef<ProjectileSlot[]>(
    Array.from({length: MAX_PROJECTILES}, () => ({
      active: false,
      fromPlayer: true,
      kind: 'plasma',
      x: 0,
      y: -999,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      radius: 0.6,
      damage: 25,
      knockback: 18,
      life: 0,
      maxLife: 2,
      color: '#fef08a',
      pausedTimer: 0,
      dropped: false,
      ownerVillainIdx: -1,
      returning: false,
      hitPlayerOnce: false,
    })),
  );
  const decoysRef = useRef<DecoySim[]>(
    Array.from({length: MAX_DECOYS}, () => ({
      active: false,
      x: 0,
      y: -999,
      z: 0,
      rotY: 0,
      life: 0,
    })),
  );
  const lightningRef = useRef<LightningStrikeSlot[]>(
    Array.from({length: MAX_LIGHTNING}, () => ({
      active: false,
      x: 0,
      z: 0,
      telegraphTimer: 0,
      boltTimer: 0,
      struck: false,
    })),
  );

  // Core Player + Active 1-on-1 Boss Simulation State
  const sim = useRef({
    pos: new THREE.Vector3(0, getGroundHeight(0, 26), 26),
    vel: new THREE.Vector3(0, 0, 0),
    rotY: 0,
    camYaw: 0,
    camPitch: 0.22,
    grounded: true,
    coyoteTimer: 0,
    jumpsLeft: 2,
    flying: false,
    leapCharge: 0,
    isChargingLeap: false,
    lastSpaceTapTime: 0,
    hp: getConfig('playerMaxHealth'),
    maxHp: getConfig('playerMaxHealth'),
    energy: 35,
    score: gameStateRef.current.score || 0,
    heroId: selectedHero,

    // Shift Dash-Dodge (invulnerability + hollow/colored afterimage)
    cdDash: 0,
    dashIFrames: 0,
    afterimageTimer: 0,
    afterimageMax: 0.42,
    afterimageColor: '#22d3ee',
    afterimageWireframe: false,
    afterimageX: 0,
    afterimageY: 0,
    afterimageZ: 0,
    afterimageYaw: 0,
    // Dynamic 70-110ms Impact Frame & HUD Ability Cast Flash
    impactFrameTimer: 0,
    impactFrameInverted: false,
    lastCastKey: '',
    lastCastTimer: 0,
    awakeStepCd: 0,

    // 3-Phase Attack Controller
    cdPrimary: 0,
    cdSkill: 0,
    cdSpecial: 0,
    comboStep: 0,
    comboResetTimer: 0,
    shotHand: 0,
    atkAnimId: 'none' as AttackAnimId,
    atkElapsed: 0,
    atkDuration: 0,
    atkWindupFrac: 0.25,
    atkActiveFired: false,
    atkLockMove: false,
    atkIsUlt: false,
    flurryRemaining: 0,
    flurryTick: 0,
    pistonRemaining: 0,
    pistonTick: 0,
    cometDashTimer: 0,
    beamTimer: 0,
    beamDir: new THREE.Vector3(0, 0, -1),
    coneBlastTimer: 0,
    colossusPhase: 0,
    colossusTimer: 0,
    colossusRecoveryTimer: 0,
    grappleActive: false,
    grappleAnchor: new THREE.Vector3(),
    grappleTimer: 0,
    landingTimer: 0,

    // Lock-On, Block & Perfect Parry, Awakening (R), Phase 2, Power Clash & 1.2s KO Finisher!
    lockedOn: false,
    isBlocking: false,
    blockStartTime: -99,
    rmbHoldTime: 0,
    parrySlowMo: 0,
    parryPopupTimer: 0,
    bossStunTimer: 0,

    awakeningGauge: 25,
    awakeningTimer: 0,
    awakeningZoomTimer: 0,

    // 1-Second Cinematic Ult Camera, Hold-V Power Charge, 4-Hit Air Combo & Hero Passives!
    cinematicTimer: 0,
    cinematicMax: 0.9,
    cinematicHero: 'titan' as HeroId,
    cinematicBannerText: '',
    isPowerCharging: false,
    prevPowerCharging: false,
    chargeHumCd: 0,
    chargeRingCd: 0,
    chromaticFlash: 0,
    hurtTimer: 0,
    whiteFlashTimer: 0,
    dashingTimer: 0,
    airComboHitsLeft: 0,
    bossKnockbackTimer: 0,
    titanDodgeCd: 0,
    titanSidestepTimer: 0,
    titanSidestepDirX: 1,
    titanSidestepDirZ: 0,
    titanSprintSprayCd: 0,
    titanLeapPulseCd: 0,
    cdAuraFlex: 0,
    titanFlexShadowTimer: 0,
    solarisFlexGoldTimer: 0,
    solarisVanishWindow: 0,
    solarisCometHitDone: false,
    kazeFlexTailsTimer: 0,
    kazeDoubleJumpFlipTimer: 0,
    kazeSprintRippleCd: 0,
    kazeQSlideTimer: 0,
    kazeQSlideDirX: 0,
    kazeQSlideDirZ: 1,
    vectorFlexTimer: 0,
    vectorIdleSteamCd: 0,
    aetherFlexTimer: 0,
    aetherGlideRingCd: 0,
    kensaiFlexTimer: 0,
    kensaiDoubleJumpSpinTimer: 0,
    kensaiBackTurnTimer: 0,
    kensaiIdleMistCd: 0,
    kensaiSprintTrailCd: 0,
    dashStartTime: -99,
    playerSuperArmorTimer: 0,
    koGraphicTimer: 0,
    lastHitWasTitanQ: false,
    lastHitWasQ: false,
    // 2.8s Dramatic KO Cinematic Finisher State (3 Unique Finishers per Hero!)
    dramaticKoActive: false,
    dramaticKoElapsed: 0,
    dramaticKoHero: 'titan' as HeroId,
    dramaticKoVariant: 1 as 1 | 2 | 3,
    finisherCycleByHero: {
      titan: 0,
      solaris: 0,
      kaze: 0,
      vector: 0,
      aether: 0,
      kensai: 0,
    } as Record<HeroId, number>,
    dramaticKoTitle: '',
    dramaticKoPendingWave: 0,
    dramaticKoBeatFired: 0,
    dramaticKoStepIdx: 0,
    dramaticKoImpactFired: false,
    dramaticKoCloneTick: 0,
    dramaticKoSlashIdx: 0,
    stasisDomeTimer: 0,
    blueVortexActive: false,
    blueVortexX: 0,
    blueVortexY: 2,
    blueVortexZ: 0,
    blueVortexTimer: 0,
    blueVortexLifted: false,
    eyeGlintTimer: 0,
    kensaiXArcActive: false,
    kensaiXArcX: 0,
    kensaiXArcY: 2,
    kensaiXArcZ: 0,
    kensaiXArcYaw: 0,
    kensaiXArcTimer: 0,
    dramaticKoAnchorX: 0,
    dramaticKoAnchorY: 0,
    dramaticKoAnchorZ: 0,
    dramaticKoDirX: 0,
    dramaticKoDirZ: -1,
    dramaticKoYaw: 0,
    dramaticKoBwFlash: 0,
    dramaticKoWhiteFlash: 0,
    dramaticKoEmeraldTint: 0,
    bossFinishBannerVisible: false,
    prevDramaticFinish: false,
    prevHero1: false,
    prevHero2: false,
    prevHero3: false,
    eHoldTime: 0,
    dropkickActive: false,
    subLogTimer: 0,
    subLogX: 0,
    subLogY: 1,
    subLogZ: 0,
    subLogVx: 0,
    subLogVy: 0,
    subLogVz: 0,
    subLogRx: 0,
    subLogRz: 0,

    // Active 1-on-1 Villain Boss State
    bossWaveSpawned: 0,
    bossSpawnNonce: -1,
    bossActive: false,
    bossKind: 'cyberBruiser' as BossKind,
    bossX: 0,
    bossY: 0,
    bossZ: -20,
    bossVx: 0,
    bossVy: 0,
    bossVz: 0,
    bossRotX: 0,
    bossRotY: Math.PI,
    bossRotZ: 0,
    bossHp: 580,
    bossMaxHp: 580,
    bossEntranceTimer: 2.5,
    bossPhase2: false,
    bossPhase2PauseTimer: 0,
    bossPhase2BannerTimer: 0,
    bossFlurrySlams: 0,
    bossSweepTimer: 0,
    bossSweepBaseYaw: 0,
    samuraiClonesTimer: 0,
    samuraiClone1X: 0,
    samuraiClone1Z: 0,
    samuraiClone2X: 0,
    samuraiClone2Z: 0,
    bossKoSlowMoTimer: 0,
    bossKoPendingWave: 0,
    bossKoSkyBeamFired: false,
    bossActionCd: 1.6,
    bossComboCount: 0,
    bossSlamPhase: 0,
    bossSlamTimer: 0,
    bossSlamTargetX: 0,
    bossSlamTargetZ: 0,
    bossLaserLockTimer: 0,
    bossLaserFireTimer: 0,
    bossLaserTargetX: 0,
    bossLaserTargetY: 1.4,
    bossLaserTargetZ: 0,
    bossStompCd: 3.5,
    samuraiTrailTimer: 0,
    samuraiTrailX: 0,
    samuraiTrailZ: 0,
    samuraiTrailYaw: 0,
    samuraiTrail2X: 0,
    samuraiTrail2Z: 0,
    samuraiTrail2Yaw: 0,

    // Action Power Clash Mini-Game (Once per Boss Fight!)
    clashUsedThisWave: false,
    clashActive: false,
    clashTimer: 0,
    clashProgress: 50,

    // Edge Trackers
    prevCancel: false,
    prevSpace: false,
    prevPrimary: false,
    prevSkill: false,
    prevUltimate: false,
    prevSpecial: false,
    prevDash: false,
    prevLockOn: false,
    prevBlockKey: false,
    prevAwakening: false,
    prevSandbox: false,
    prevSummonPartner: false,
    prevHotSwap: false,
    prevTagUltimate: false,
    prevWeatherToggle: false,
    prevGraphicsToggle: false,

    // 2-Hero Partner / Ally AI State
    partnerId: partnerHero,
    partnerPos: new THREE.Vector3(-4.8, getGroundHeight(-4.8, 24), 24),
    partnerVel: new THREE.Vector3(0, 0, 0),
    partnerRotY: 0,
    partnerGrounded: true,
    partnerHp: getConfig('playerMaxHealth'),
    partnerMaxHp: getConfig('playerMaxHealth'),
    partnerActive: allyMode === 'always',
    partnerDowned: false,
    partnerReviveTimer: 0,
    partnerSummonTimer: 0,
    partnerSummonCd: 0,
    partnerDropIn: false,
    partnerHurtTimer: 0,
    partnerWhiteFlashTimer: 0,
    partnerIFrames: 0,
    partnerDashTimer: 0,
    partnerComboStep: 0,
    partnerLmbCd: 0.8,
    partnerSkillCd: 4.5,
    partnerDodgeCd: 0,
    partnerRescueCd: 0,
    partnerAtkAnimId: 'none' as AttackAnimId,
    partnerAtkElapsed: 0,
    partnerAtkDuration: 0,
    partnerAtkWindupFrac: 0.25,
    partnerAtkActiveFired: false,
    partnerBeamTimer: 0,
    partnerBeamDir: new THREE.Vector3(0, 0, -1),
    bossTauntTimer: 0,
    partnerReviveHintShown: false,
    // Hot-Swap (1.5s CD + 0.25s Smooth Camera Glide!) & Dual Tag-Team Ultimate State
    hotSwapCd: 0,
    swapCamGlideTimer: 0,
    swapCamStartPos: new THREE.Vector3(),
    tagSwapSlowMo: 0,
    tagSwapFlash: 0,
    tagUltActive: false,
    tagUltElapsed: 0,
    tagUltFired: false,
    tagUltHero1: selectedHero,
    tagUltHero2: partnerHero,
    tagUltAnchorX: 0,
    tagUltAnchorY: 0,
    tagUltAnchorZ: 0,
    tagUltDirX: 0,
    tagUltDirZ: -1,
    tagUltYaw: 0,
    tagUltBeamTimer: 0,

    // Multi-Villain Primary Target, Left Attack Callouts, Emergency Backup, Sky Dim & Dynamic Camera
    primaryVillainIdx: 0,
    koVillainIdx: 0,
    waveSquadBanner: '',
    attackCalloutText: '',
    attackCalloutSub: '',
    attackCalloutColor: '#fbbf24',
    attackCalloutTimer: 0,
    emergencyBackupUsedThisWave: false,
    emergencyBackupWaiting: false,
    lastEmergencyNonce: 0,
    backupDropCamTimer: 0,
    backupDropX: 0,
    backupDropZ: 0,
    ultDimTimer: 0,
    sideAngleTimer: 0,
    sideAngleSign: 1,
    dutchRollTimer: 0,
    dutchRollSign: 1,
    camRollCurrent: 0,
    ultThreeCutTimer: 0,
    ultThreeCutMax: 1.4,
    ultThreeCutHero: selectedHero,
    prevCamToggle: false,

    // 4.5s Cinematic Movie-Style Hero Intro Cutscene State
    introActive: false,
    introElapsed: 0,
    introPlayed: false,
    introShotFired: 0,
    introTitleChimeFired: false,
    introSparkFired: false,

    // 3.2s Royal Cinematic Villain Entrance Cutscene State
    royalIntroActive: false,
    royalIntroElapsed: 0,
    royalIntroLeadIdx: 0,
    royalIntroLeadKind: 'cyberBruiser' as BossKind,
    royalIntroFired: 0,
    royalIntroChimeFired: false,
    royalIntroTitle: '',
    royalIntroSub: '',
    royalIntroAccent: '#ff2e4c',

    // Collapsing Skyscraper Event Camera + Villain Signature Grab/Throw Moves + Villain-Side Defeat Replay!
    collapsedBuildingsCount: 0,
    collapseCamTimer: 0,
    collapseFocusX: 0,
    collapseFocusZ: 0,
    collapseFocusH: 45,
    lastBurstX: 0,
    lastBurstY: 1,
    lastBurstZ: 0,
    lastBurstColor: '#fbbf24',
    lastBurstTimer: 0,
    // Track winning villain & exact attack move for Villain-Side Defeat Replay!
    lastDamagerIdx: 0,
    lastDamagerName: 'KAIRO',
    lastDamagerMove: 'PLASMA STRIKE',
    lastDamagerAccent: '#ff2e4c',
    defeatReplayPhase: 'none' as DefeatReplayPhase,
    defeatReplayElapsed: 0,
    defeatReplayAudioFired: false,
    defeatReplayVillainIdx: 0,
    defeatReplayVillainName: 'KAIRO',
    defeatReplayMoveName: 'PLASMA STRIKE',
    defeatReplayAccent: '#ff2e4c',
    // Original Cinematic Villain Signature Moves (14s Global Squad CD + 6s Post-Grab Immunity + 3D Hit-Confirm!)
    villainSigCd: 10.0,
    postGrabImmunityTimer: 0,
    villainSigWarnTimer: 0,
    villainSigMaxWarn: 0.75,
    villainSigWarnIdx: 0,
    villainSigWarnName: '',
    villainSigWarnText: '',
    villainSigRingX: 0,
    villainSigRingY: 1.4,
    villainSigRingZ: 0,
    villainSigLungeActive: false,
    villainSigActive: false,
    villainSigElapsed: 0,
    villainSigIdx: 0,
    villainSigKind: 'cyberBruiser' as BossKind,
    villainSigTitle: '',
    villainSigSub: '',
    villainSigAccent: '#ff2e4c',
    villainSigBeatFired: 0,
    villainSigBuildIdx: -1,
    villainSigAnchorX: 0,
    villainSigAnchorY: 0,
    villainSigAnchorZ: 0,
    villainSigDirX: 0,
    villainSigDirZ: -1,
    camSpringVel: new THREE.Vector3(),

    // Camera & Juice (directional impact recoil + distance-scaled shake!)
    shake: 0,
    shakeDirX: 0,
    shakeDirY: 1,
    camRecoilX: 0,
    camRecoilY: 0,
    camRecoilZ: 0,
    hitFlash: 0,
    damageIFrames: 0,
    impactFlash: 0,
    dodgeFlash: 0,
    hitstop: 0,
    fovKick: 0,
    camZoom: 0,
    fovCurrent: getConfig('fov'),
    bannerText: '',
    bannerTimer: 0,
    hudSyncTimer: 0,
    scoreSyncTimer: 0,
    dmgDirty: false,
    terminated: false,
    // 3D Victory Pose Sequence state
    victoryPoseActive: false,
    victoryPoseElapsed: 0,
    victoryPosePendingWave: 0,
    victoryPoseHeroId: selectedHero as HeroId,
    victoryPoseAnchorX: 0,
    victoryPoseAnchorY: 0,
    victoryPoseAnchorZ: 20,
    victoryPoseYaw: 0,
    victoryPoseBurstStage: 0,
    victoryPoseSkipRequested: false,
    victoryShowcaseElapsed: 0,
  });

  const playerPosForWeatherRef = sharedPlayerPosRef;

  const startVictoryPoseSequence = useCallback(
    (defeatedWave: number) => {
      const s = sim.current;
      s.victoryPoseActive = true;
      s.victoryPoseElapsed = 0;
      s.victoryPosePendingWave = defeatedWave;
      s.victoryPoseHeroId = s.heroId;
      s.victoryPoseBurstStage = 0;
      s.victoryPoseSkipRequested = false;
      s.bossActive = false;
      s.bossKoSlowMoTimer = 0;
      s.dramaticKoActive = false;
      s.introActive = false;
      s.royalIntroActive = false;
      s.atkAnimId = 'none';
      s.beamTimer = 0;
      s.coneBlastTimer = 0;
      s.flying = false;
      s.grounded = true;
      s.vel.set(0, 0, 0);

      // Anchor winning hero cleanly in open street space with unobstructed hero lighting
      const safeX = THREE.MathUtils.clamp(s.pos.x, -42, 42);
      const safeZ = THREE.MathUtils.clamp(s.pos.z, -42, 42);
      const safeY = getGroundHeight(safeX, safeZ);
      s.victoryPoseAnchorX = safeX;
      s.victoryPoseAnchorY = safeY;
      s.victoryPoseAnchorZ = safeZ;
      s.victoryPoseYaw = s.rotY;
      s.pos.set(safeX, safeY, safeZ);

      // Hide defeated villains cleanly during victory showcase
      for (let vi = 0; vi < villainsRef.current.length; vi++) {
        villainsRef.current[vi].active = false;
        villainsRef.current[vi].hp = 0;
        const vg = villainGroupRefs.current[vi];
        if (vg) vg.visible = false;
        villainPlateRefs.current[vi].current.visible = false;
      }

      if (document.pointerLockElement) {
        try {
          document.exitPointerLock();
        } catch {
          // Ignore
        }
      }
      if (beamGroupRef.current) beamGroupRef.current.visible = false;
      if (koSkyBeamRef.current) koSkyBeamRef.current.visible = false;

      const hud = hudTelemetryRef.current;
      hud.victoryPoseActive = true;
      hud.victoryPoseElapsed = 0;
      hud.victoryPoseHeroId = s.heroId;
      hud.victoryPoseWave = defeatedWave;
      hud.victoryPoseFinal = defeatedWave === 6;
      hud.bossActive = false;
      hud.dramaticFinishReady = false;
      onHudSync();
      gameAudio.playVictoryFanfare?.();
    },
    [hudTelemetryRef, onHudSync],
  );

  // Sandbox Tools / Direct Victory Pose Preview Trigger
  const prevVictorySignalRef = useRef(victoryPoseSignal);
  useEffect(() => {
    if (victoryPoseSignal !== prevVictorySignalRef.current) {
      prevVictorySignalRef.current = victoryPoseSignal;
      startVictoryPoseSequence(waveNumber);
    }
  }, [startVictoryPoseSequence, victoryPoseSignal, waveNumber]);

  const prevVictorySkipRef = useRef(victoryPoseSkipSignal);
  useEffect(() => {
    if (victoryPoseSkipSignal !== prevVictorySkipRef.current) {
      prevVictorySkipRef.current = victoryPoseSkipSignal;
      if (sim.current.victoryPoseActive) {
        sim.current.victoryPoseSkipRequested = true;
      }
    }
  }, [victoryPoseSkipSignal]);

  // Sync mid-fight Hero Hot-Swap from Sandbox Tools Panel or B Hot-Swap
  useEffect(() => {
    const s = sim.current;
    if (s.heroId !== selectedHero) {
      s.heroId = selectedHero;
      s.flying = false;
      s.grappleActive = false;
      s.colossusPhase = 0;
      s.beamTimer = 0;
      s.atkAnimId = 'none';
      heroAnimRef.current.attackAnimId = 'none';
      heroAnimRef.current.attackPhase = 'none';
      heroAnimRef.current.flying = false;
      heroAnimRef.current.colossusStage = 0;
    }
  }, [selectedHero]);

  // Sync Partner Hero & Ally Mode from Hero Select / Sandbox Tools
  useEffect(() => {
    const s = sim.current;
    if (s.partnerId !== partnerHero) {
      s.partnerId = partnerHero;
      s.partnerAtkAnimId = 'none';
      partnerAnimRef.current.attackAnimId = 'none';
      partnerAnimRef.current.attackPhase = 'none';
      partnerAnimRef.current.flying = false;
    }
  }, [partnerHero]);

  useEffect(() => {
    const s = sim.current;
    if (allyMode === 'always') {
      s.partnerActive = true;
      s.partnerSummonTimer = 0;
      s.partnerSummonCd = 0;
    } else if (s.partnerSummonTimer <= 0) {
      s.partnerActive = false;
    }
  }, [allyMode]);

  // Sandbox Tools: Reset City Destruction (clears decals/rubble/debris slabs/fires + restores collapsed skyscrapers & props!)
  useEffect(() => {
    if (resetCitySignal <= 0) return;
    destruction.reset();
    debrisPhysics.reset();
    fireManager.reset();
    lightningPool.reset();
    beamPool.reset();
    resetBuildingStructures();
    sim.current.collapsedBuildingsCount = 0;
    for (let i = 0; i < carsRef.current.length; i++) {
      const c = carsRef.current[i];
      c.x = c.baseX;
      c.y = 0;
      c.z = c.baseZ;
      c.vx = c.vy = c.vz = 0;
      c.rotX = c.rotZ = 0;
      c.rotY = c.baseRotY;
      c.hp = 85;
      c.launched = false;
      c.isSleeping = true;
      c.wrecked = false;
      const bm = carBodyMatsRef.current[i];
      const rm = carRoofMatsRef.current[i];
      if (bm) {
        bm.color.set(c.color);
        bm.roughness = 0.22;
        bm.metalness = 0.55;
      }
      if (rm) {
        rm.color.set(c.color);
        rm.roughness = 0.22;
      }
    }
    for (let i = 0; i < tankersRef.current.length; i++) {
      const tk = tankersRef.current[i];
      tk.x = tk.baseX;
      tk.z = tk.baseZ;
      tk.rotY = tk.baseRotY;
      tk.hp = 65;
      tk.state = 'intact';
      tk.burnTimer = 0;
    }
    for (let i = 0; i < breakLampsRef.current.length; i++) {
      const lp = breakLampsRef.current[i];
      lp.x = lp.baseX;
      lp.y = 3.3;
      lp.z = lp.baseZ;
      lp.vx = lp.vy = lp.vz = 0;
      lp.rx = lp.rz = 0;
      lp.broken = false;
      lp.settled = false;
      lp.sparkTimer = 0;
      lp.rattleTimer = 0;
    }
    for (let i = 0; i < barriersRef.current.length; i++) {
      const ang = (i / 16) * Math.PI * 2 + 0.1;
      const br = barriersRef.current[i];
      br.x = Math.cos(ang) * 36.2;
      br.y = 0.55;
      br.z = Math.sin(ang) * 36.2;
      br.vx = br.vy = br.vz = 0;
      br.rx = br.rz = 0;
      br.ry = -ang;
      br.launched = false;
      br.settled = false;
    }
    for (let i = 0; i < hydrantsRef.current.length; i++) {
      const hy = hydrantsRef.current[i];
      hy.topX = hy.baseX;
      hy.topY = 0.62;
      hy.topZ = hy.baseZ;
      hy.vx = hy.vy = hy.vz = 0;
      hy.rx = hy.rz = 0;
      hy.broken = false;
      hy.geyserTimer = 0;
    }
    for (let i = 0; i < cratesRef.current.length; i++) {
      const cr = cratesRef.current[i];
      cr.active = true;
      cr.launched = false;
      cr.isSleeping = true;
      cr.matrixDirty = true;
      cr.x = cr.baseX;
      cr.y = 0.72;
      cr.z = cr.baseZ;
      cr.vx = cr.vy = cr.vz = 0;
      cr.rotX = cr.rotZ = 0;
    }
    gameAudio.playPowerupChime();
  }, [debrisPhysics, destruction, fireManager, resetCitySignal]);

  // Apply Full Heal when Recovery Upgrade Card is chosen
  useEffect(() => {
    if (fullHealSignal > 0) {
      sim.current.hp = sim.current.maxHp;
      sim.current.partnerHp = sim.current.partnerMaxHp;
      sim.current.partnerDowned = false;
      sim.current.partnerReviveTimer = 0;
      partnerAnimRef.current.downed = false;
      sim.current.energy = Math.min(100, sim.current.energy + 35);
    }
  }, [fullHealSignal]);

  // Spawn Escalating Multi-Villain Wave Squad cleanly whenever waveNumber or waveJumpNonce changes!
  useEffect(() => {
    if (gameState.status !== 'PLAYING') return;
    const s = sim.current;
    if (s.bossWaveSpawned === waveNumber && s.bossSpawnNonce === waveJumpNonce) {
      return;
    }

    const squad = getWaveSquad(waveNumber);
    setSquadKinds(squad);
    const hpScale = 1 + (waveNumber - 1) * 0.25; // +25% Max HP per wave!

    for (let i = 0; i < MAX_VILLAINS; i++) {
      const v = villainsRef.current[i];
      const anim = villainAnimRefs.current[i].current;
      const plate = villainPlateRefs.current[i].current;
      if (i < squad.length) {
        const kind = squad[i];
        const def = VILLAIN_DEF_MAP[kind];
        const sx = (i - (squad.length - 1) * 0.5) * 14;
        const sz = -22 - (i % 2) * 5;
        const floorY = getGroundHeight(sx, sz);
        const scaledHp = Math.round(def.baseHp * hpScale);

        v.active = true;
        v.kind = kind;
        v.name = def.name;
        v.title = def.title;
        v.accentColor = def.accentColor;
        v.level = waveNumber;
        v.x = sx;
        v.y =
          kind === 'voidOverlord'
            ? floorY + 7.5
            : kind === 'frostSovereign'
              ? floorY + 5.2
              : floorY;
        v.z = sz;
        v.vx = v.vy = v.vz = 0;
        v.rotX = 0;
        v.rotY = Math.PI;
        v.rotZ = 0;
        v.hp = scaledHp;
        v.maxHp = scaledHp;
        v.phase2 = false;
        v.stunTimer = 0;
        v.whiffTimer = 0;
        v.skidBounceLeft = 0;
        v.recoilBendTimer = 0;
        v.superArmor = false;
        v.actionCd = 1.2 + i * 0.55;
        v.comboCount = 0;
        v.slamPhase = 0;
        v.slamTimer = 0;
        v.flurrySlams = 0;
        v.boomerangChargeTimer = 0;
        v.batonInFlight = false;
        v.swaggerTimer = 0;
        v.prevSpeed = 0;
        v.ryujinMistTimer = 0;
        v.ryujinCrescentChargeTimer = 0;
        v.ryujinGuardHoldTimer = 0;
        v.ryujinFlashDashCd = 1.4;
        v.laserLockTimer = 0;
        v.laserFireTimer = 0;
        v.sweepTimer = 0;
        v.stompCd = 3.2 + i * 0.6;
        v.stompChargeTimer = 0;
        v.titanBoostTimer = 0;
        v.titanBoostCd = 2.4;
        v.titanStepCd = 0.4;
        v.titanIdleSteamCd = 1.3;
        v.titanCannonPitch = 0.04;
        v.titanCannonRecoil = 0;
        v.vexusBarrageTimer = 0;
        v.vexusMeteorTimer = 0;
        v.vexusBlinkCd = 3.2;
        v.vexusBlinkFadeTimer = 0;
        v.vexusMoteCd = 0.3;
        v.vexusMoveCycle = 0;

        anim.speed = 0;
        anim.attackKind = 'idle';
        anim.attackTimer = 0;
        anim.hitFlash = 0;
        anim.phase2 = false;
        anim.stunned = false;
        anim.whiffStumble = false;
        anim.thrusterLunge = false;
        anim.heavyRecoil = false;
        anim.kairoTelegraphCrouch = false;
        anim.kairoBatonInFlight = false;
        anim.kairoSwaggerTimer = 0;
        anim.ryujinMistFade = false;
        anim.ryujinGuardHoldTimer = 0;
        anim.ryujinTelegraphGlint = false;
        anim.titanCannonPitch = 0.04;
        anim.titanCannonRecoil = 0;
        anim.titanLockOnGlow = false;
        anim.titanStompCharge = false;
        anim.titanTelegraphCrouch = false;
        anim.titanBoostSlide = false;
        anim.titanSkyGrabHold = false;
        anim.vexusBarrageCharge = false;
        anim.vexusMeteorSnap = false;
        anim.vexusCaptureHold = false;
        anim.vexusBlinkFade = false;
        anim.superArmor = false;

        plate.visible = true;
        plate.name = def.name;
        plate.title = def.title;
        plate.level = waveNumber;
        plate.accentColor = def.accentColor;
        plate.hpRatio = 1;
        plate.showHpBar = true;
        plate.superArmor = false;

        const grp = villainGroupRefs.current[i];
        if (grp) {
          grp.visible = true;
          grp.rotation.order = 'YXZ';
          grp.rotation.set(0, Math.PI, 0);
          grp.position.set(v.x, v.y, v.z);
        }
      } else {
        v.active = false;
        v.hp = 0;
        v.whiffTimer = 0;
        v.skidBounceLeft = 0;
        v.recoilBendTimer = 0;
        v.superArmor = false;
        anim.phase2 = false;
        anim.stunned = false;
        anim.whiffStumble = false;
        anim.thrusterLunge = false;
        anim.heavyRecoil = false;
        anim.superArmor = false;
        plate.visible = false;
        const grp = villainGroupRefs.current[i];
        if (grp) grp.visible = false;
      }
    }

    const lead = villainsRef.current[0];
    s.bossWaveSpawned = waveNumber;
    s.bossSpawnNonce = waveJumpNonce;
    s.primaryVillainIdx = 0;
    s.koVillainIdx = 0;
    s.bossActive = true;
    s.bossKind = lead.kind;
    s.bossMaxHp = lead.maxHp;
    s.bossHp = lead.hp;
    s.bossX = lead.x;
    s.bossY = lead.y;
    s.bossZ = lead.z;
    s.bossVx = s.bossVy = s.bossVz = 0;
    s.bossRotX = 0;
    s.bossRotY = Math.PI;
    s.bossRotZ = 0;
    s.bossEntranceTimer = 2.6;
    s.waveSquadBanner =
      waveNumber === TOTAL_CAMPAIGN_WAVES
        ? `WAVE ${TOTAL_CAMPAIGN_WAVES} FINAL GAUNTLET — ${getWaveSquadTitle(waveNumber)}!`
        : `WAVE ${waveNumber} (${getWaveLevelTheme(waveNumber)}) — ${getWaveSquadTitle(waveNumber)}!`;

    // Multi-Villain Squad Staging: Pick Highest-Rank Lead Villain front-and-center!
    const rankOf = (k: BossKind) =>
      k === 'voidOverlord'
        ? 7
        : k === 'frostSovereign'
          ? 6
          : k === 'magmaBerserker'
            ? 5
            : k === 'titanMech'
              ? 4
              : k === 'stormPhantom'
                ? 3
                : k === 'cyberSamurai'
                  ? 2
                  : 1;
    let leadIdx = 0;
    let bestRank = -1;
    for (let i = 0; i < squad.length; i++) {
      const r = rankOf(villainsRef.current[i].kind);
      if (r > bestRank) {
        bestRank = r;
        leadIdx = i;
      }
    }
    const leadV = villainsRef.current[leadIdx];
    const leadDef = VILLAIN_DEF_MAP[leadV.kind];
    // Position Lead Villain front-and-center under spotlight, flanking squadmates 6-8u behind!
    let flankSlot = 0;
    for (let i = 0; i < squad.length; i++) {
      const v = villainsRef.current[i];
      if (i === leadIdx) {
        v.x = 0;
        v.z = -22;
      } else {
        const side = flankSlot % 2 === 0 ? -1 : 1;
        const row = Math.floor(flankSlot / 2);
        v.x = side * (6.8 + row * 3.5);
        v.z = -29 - row * 2.5;
        flankSlot++;
      }
      const fy = getGroundHeight(v.x, v.z);
      v.y =
        v.kind === 'voidOverlord'
          ? fy + 6.0
          : v.kind === 'frostSovereign'
            ? fy + 4.8
            : fy;
      const grp = villainGroupRefs.current[i];
      if (grp) {
        grp.position.set(v.x, v.y, v.z);
        grp.rotation.set(0, Math.PI, 0);
      }
    }
    s.primaryVillainIdx = leadIdx;
    s.royalIntroLeadIdx = leadIdx;
    s.royalIntroLeadKind = leadV.kind;
    s.royalIntroTitle = `WAVE ${waveNumber} — ${leadDef.name}`;
    s.royalIntroSub = `${leadDef.title} · ${getWaveSquadTitle(waveNumber)} · LVL ${waveNumber}`;
    s.royalIntroAccent = leadDef.accentColor;

    // Trigger 6.0s 4-Shot Tag-Team Duo Hero Intro Cutscene right after Hero Select on Wave 1!
    if (waveNumber === 1 && !s.introPlayed && waveJumpNonce === 0) {
      s.introPlayed = true;
      s.introActive = true;
      s.introElapsed = 0;
      s.introShotFired = 0;
      s.introTitleChimeFired = false;
      s.introSparkFired = false;
      duoIntroStateRef.current.shotFiredMask = 0;
      duoIntroStateRef.current.p2Visible = false;
      s.royalIntroActive = false;
      s.bossEntranceTimer = 0;
      for (let vi = 0; vi < MAX_VILLAINS; vi++) {
        const grp = villainGroupRefs.current[vi];
        if (grp) grp.visible = false;
        villainPlateRefs.current[vi].current.visible = false;
      }
      if (partnerGroupRef.current) partnerGroupRef.current.visible = false;
      partnerPlateRef.current.visible = false;
      playerPlateRef.current.visible = false;
      gameAudio.playIntroSoundscape();
    } else {
      // Launch 3.2s High-Aura Royal Cinematic Villain Entrance for Wave 2+ (or Wave Jump)!
      s.royalIntroActive = true;
      s.royalIntroElapsed = 0;
      s.royalIntroFired = 0;
      s.royalIntroChimeFired = false;
      s.bossEntranceTimer = 3.2;
      gameAudio.playRoyalArrival();
    }
    s.bossPhase2 = false;
    s.bossPhase2PauseTimer = 0;
    s.bossPhase2BannerTimer = 0;
    s.bossFlurrySlams = 0;
    s.bossSweepTimer = 0;
    s.samuraiClonesTimer = 0;
    s.bossStunTimer = 0;
    s.clashUsedThisWave = false;
    s.clashActive = false;
    s.villainSigWarnTimer = 0;
    s.villainSigLungeActive = false;
    s.villainSigCd = 10.0;
    s.postGrabImmunityTimer = 0;
    s.bossKoSlowMoTimer = 0;
    s.bossKoPendingWave = 0;
    s.bossKoSkyBeamFired = false;
    s.dramaticKoActive = false;
    s.dramaticKoElapsed = 0;
    s.dramaticKoBwFlash = 0;
    s.dramaticKoWhiteFlash = 0;
    s.dramaticKoEmeraldTint = 0;
    s.emergencyBackupUsedThisWave = false;
    s.emergencyBackupWaiting = false;
    s.bossFinishBannerVisible = false;
    setShowBossFinishBanner(false);
    heroAnimRef.current.dramaticBeat = 0;
    heroAnimRef.current.dramaticProgress = 0;
    s.bossTauntTimer = 0;
    if (s.partnerDowned) {
      s.partnerDowned = false;
      s.partnerReviveTimer = 0;
      s.partnerHp = Math.round(s.partnerMaxHp * 0.7);
      partnerAnimRef.current.downed = false;
    } else {
      s.partnerHp = Math.min(
        s.partnerMaxHp,
        s.partnerHp + Math.round(s.partnerMaxHp * 0.35),
      );
    }
    for (let i = 0; i < lightningRef.current.length; i++) {
      lightningRef.current[i].active = false;
    }
  }, [gameState.status, waveJumpNonce, waveNumber]);

  // Emergency Backup Fighter Sky-Drop Entrance when Player Chooses a Backup Hero at <30% HP (Wave 3+)!
  useEffect(() => {
    const s = sim.current;
    if (
      emergencyBackupNonce <= 0 ||
      emergencyBackupNonce === s.lastEmergencyNonce ||
      !emergencyBackupHero
    ) {
      return;
    }
    s.lastEmergencyNonce = emergencyBackupNonce;
    s.emergencyBackupWaiting = false;
    s.partnerId = emergencyBackupHero;
    s.partnerActive = true;
    s.partnerDowned = false;
    s.partnerReviveTimer = 0;
    s.partnerHp = s.partnerMaxHp;
    s.partnerSummonTimer = 999; // Stays until wave is cleared or 0 HP!
    s.partnerDropIn = true;
    partnerAnimRef.current.downed = false;

    const dropX = THREE.MathUtils.clamp(s.pos.x + _vRight.x * 4.6, -155, 155);
    const dropZ = THREE.MathUtils.clamp(s.pos.z + _vRight.z * 4.6, -155, 155);
    s.backupDropX = dropX;
    s.backupDropZ = dropZ;
    s.partnerPos.set(dropX, getGroundHeight(dropX, dropZ) + 46, dropZ);
    s.partnerVel.set(0, -68, 0);
    s.partnerRotY = s.rotY;
    s.backupDropCamTimer = dynamicCamEnabled ? 1.55 : 0;
    s.ultDimTimer = Math.max(s.ultDimTimer, 1.35);
    s.bannerText = `${HERO_MAP[emergencyBackupHero].name} — REINFORCEMENT INCOMING!`;
    s.bannerTimer = 2.6;
    gameAudio.playAwakeningRoar();
    gameAudio.playTagSwap();
  }, [dynamicCamEnabled, emergencyBackupHero, emergencyBackupNonce]);

  // VFX Spawners: Pool of 6 Reusable Dynamic Attack PointLights + Radial Rain-Parting Impulse + Impact Frames
  const triggerImpactLight = useCallback(
    (x: number, y: number, z: number, color: string, duration = 0.28) => {
      const pool = impactLightPoolRef.current;
      const idx = impactLightCursorRef.current % pool.length;
      impactLightCursorRef.current = (idx + 1) % pool.length;
      const slot = pool[idx];
      slot.x = x;
      slot.y = Math.max(1.2, y);
      slot.z = z;
      slot.color = color;
      slot.timer = duration;
      slot.maxTimer = Math.max(0.08, duration);
    },
    [],
  );

  const triggerRainPart = useCallback(
    (x: number, z: number, radius = 20, strength = 10, duration = 0.55) => {
      const rp = rainPartRef.current;
      rp.x = x;
      rp.z = z;
      rp.radius = Math.max(rp.timer > 0.05 ? rp.radius : 0, radius);
      // Support both outward blast (strength > 0) and inward Q windup pull (strength < 0)!
      rp.strength =
        strength < 0
          ? strength
          : Math.max(rp.timer > 0.05 ? rp.strength : 0, strength);
      rp.timer = Math.max(rp.timer, duration);
    },
    [],
  );

  const triggerImpactFrame = useCallback(
    (duration = 0.09, inverted = false, hitstopOverride?: number) => {
      const s = sim.current;
      s.impactFrameTimer = Math.max(s.impactFrameTimer, duration);
      s.impactFrameInverted = inverted;
      s.chromaticFlash = Math.max(s.chromaticFlash, Math.min(0.09, duration));
      s.hitstop = Math.max(s.hitstop, hitstopOverride ?? 0.055);
      // Immediately flush lightweight CSS flash overlay so 55ms/140ms frames are never skipped by 75ms HUD throttle!
      hudTelemetryRef.current.impactFrameTimer = s.impactFrameTimer;
      hudTelemetryRef.current.impactFrameInverted = s.impactFrameInverted;
      hudTelemetryRef.current.chromaticFlash = s.chromaticFlash;
      onHudSync();
    },
    [hudTelemetryRef, onHudSync],
  );

  const flashAbilitySlot = useCallback((key: string) => {
    const s = sim.current;
    s.lastCastKey = key;
    s.lastCastTimer = 0.24;
  }, []);

  const spawnSparks = useCallback(
    (
      x: number,
      y: number,
      z: number,
      count: number,
      color: string,
      speed = 34,
      len = 2.6,
    ) => {
      const pool = sparksRef.current;
      let spawned = 0;
      for (let i = 0; i < pool.length && spawned < count; i++) {
        if (!pool[i].active) {
          const sp = pool[i];
          const theta = Math.random() * Math.PI * 2;
          const elev = (Math.random() - 0.35) * Math.PI * 0.78;
          const ce = Math.cos(elev);
          sp.active = true;
          sp.x = x;
          sp.y = y;
          sp.z = z;
          sp.dx = Math.cos(theta) * ce;
          sp.dy = Math.sin(elev);
          sp.dz = Math.sin(theta) * ce;
          sp.speed = speed * (0.7 + Math.random() * 0.65);
          sp.len = len * (0.75 + Math.random() * 0.65);
          sp.maxLife = 0.16 + Math.random() * 0.15;
          sp.life = sp.maxLife;
          sp.color = color;
          spawned++;
        }
      }
    },
    [],
  );

  const spawnBurst = useCallback(
    (
      x: number,
      y: number,
      z: number,
      count: number,
      color: string,
      speedMin: number,
      speedMax: number,
      size = 0.35,
      gravity = 18,
    ) => {
      const pool = particlesRef.current;
      let spawned = 0;
      for (let i = 0; i < pool.length && spawned < count; i++) {
        if (!pool[i].active) {
          const p = pool[i];
          const theta = Math.random() * Math.PI * 2;
          const phi = Math.random() * Math.PI * 0.75;
          const spd = speedMin + Math.random() * (speedMax - speedMin);
          p.active = true;
          p.x = x;
          p.y = y;
          p.z = z;
          p.vx = Math.sin(phi) * Math.cos(theta) * spd;
          p.vy = Math.cos(phi) * spd + 2.5;
          p.vz = Math.sin(phi) * Math.sin(theta) * spd;
          p.maxLife = 0.34 + Math.random() * 0.4;
          p.life = p.maxLife;
          p.size = size * (0.7 + Math.random() * 0.7);
          p.gravity = gravity;
          p.color = color;
          spawned++;
        }
      }
    },
    [],
  );

  const spawnInwardSwirl = useCallback(
    (cx: number, cy: number, cz: number, count: number, color: string, radius = 5.0) => {
      const pool = particlesRef.current;
      let spawned = 0;
      for (let i = 0; i < pool.length && spawned < count; i++) {
        if (!pool[i].active) {
          const p = pool[i];
          const theta = Math.random() * Math.PI * 2;
          const r = radius * (0.65 + Math.random() * 0.5);
          p.active = true;
          p.x = cx + Math.cos(theta) * r;
          p.y = Math.max(0.2, cy + (Math.random() - 0.3) * 2.0);
          p.z = cz + Math.sin(theta) * r;
          p.vx = (cx - p.x) * 2.6 - Math.sin(theta) * 4.5;
          p.vy = (cy - p.y) * 2.6;
          p.vz = (cz - p.z) * 2.6 + Math.cos(theta) * 4.5;
          p.maxLife = 0.28 + Math.random() * 0.14;
          p.life = p.maxLife;
          p.size = 0.28;
          p.gravity = 0;
          p.color = color;
          spawned++;
        }
      }
    },
    [],
  );

  const spawnRing = useCallback(
    (
      x: number,
      y: number,
      z: number,
      maxRadius: number,
      color: string,
      maxLife = 0.42,
      rx = -Math.PI / 2,
      ry = 0,
    ) => {
      const pool = ringsRef.current;
      for (let i = 0; i < pool.length; i++) {
        if (!pool[i].active) {
          const r = pool[i];
          r.active = true;
          r.x = x;
          r.y = y;
          r.z = z;
          r.rx = rx;
          r.ry = ry;
          r.maxRadius = maxRadius;
          r.life = maxLife;
          r.maxLife = maxLife;
          r.color = color;
          return;
        }
      }
    },
    [],
  );

  const spawnSlash = useCallback(
    (
      x: number,
      y: number,
      z: number,
      vx: number,
      vy: number,
      vz: number,
      yaw: number,
      pitch: number,
      roll: number,
      maxScale: number,
      color: string,
      maxLife = 0.28,
    ) => {
      const pool = slashesRef.current;
      for (let i = 0; i < pool.length; i++) {
        if (!pool[i].active) {
          const sl = pool[i];
          sl.active = true;
          sl.x = x;
          sl.y = y;
          sl.z = z;
          sl.vx = vx;
          sl.vy = vy;
          sl.vz = vz;
          sl.yaw = yaw;
          sl.pitch = pitch;
          sl.roll = roll;
          sl.maxScale = maxScale;
          sl.life = maxLife;
          sl.maxLife = maxLife;
          sl.color = color;
          return;
        }
      }
    },
    [],
  );

  const spawnDome = useCallback(
    (x: number, y: number, z: number, maxRadius: number, color: string, maxLife = 0.36) => {
      const pool = domesRef.current;
      for (let i = 0; i < pool.length; i++) {
        if (!pool[i].active) {
          const d = pool[i];
          d.active = true;
          d.x = x;
          d.y = y;
          d.z = z;
          d.maxRadius = maxRadius;
          d.life = maxLife;
          d.maxLife = maxLife;
          d.color = color;
          return;
        }
      }
    },
    [],
  );

  const spawnCrater = useCallback((x: number, y: number, z: number, radius = 7.5) => {
    const pool = cratersRef.current;
    let target = pool[0];
    let minLife = 999;
    for (let i = 0; i < pool.length; i++) {
      if (!pool[i].active) {
        target = pool[i];
        break;
      }
      if (pool[i].life < minLife) {
        minLife = pool[i].life;
        target = pool[i];
      }
    }
    target.active = true;
    target.x = x;
    target.y = Math.max(0.06, y + 0.06);
    target.z = z;
    target.radius = radius;
    target.rotY = Math.random() * Math.PI * 2;
    target.maxLife = 16;
    target.life = 16;
  }, []);

  const spawnProjectile = useCallback(
    (
      fromPlayer: boolean,
      kind: ProjectileSlot['kind'],
      x: number,
      y: number,
      z: number,
      vx: number,
      vy: number,
      vz: number,
      radius: number,
      damage: number,
      knockback: number,
      maxLife: number,
      color: string,
    ) => {
      const pool = projsRef.current;
      for (let i = 0; i < pool.length; i++) {
        if (!pool[i].active) {
          const pr = pool[i];
          pr.active = true;
          pr.fromPlayer = fromPlayer;
          pr.kind = kind;
          pr.x = x;
          pr.y = y;
          pr.z = z;
          pr.vx = vx;
          pr.vy = vy;
          pr.vz = vz;
          pr.radius = radius;
          pr.damage = damage;
          pr.knockback = knockback;
          pr.life = maxLife;
          pr.maxLife = maxLife;
          pr.color = color;
      pr.pausedTimer = 0;
      pr.dropped = false;
          pr.ownerVillainIdx = -1;
          pr.returning = false;
          pr.hitPlayerOnce = false;
          return pr;
        }
      }
      return null;
    },
    [],
  );

  const pushDamageNumber = useCallback(
    (x: number, y: number, z: number, amount: number, color: string, label?: string) => {
      damagePool.spawn(x, y, z, amount, color, label);
    },
    [damagePool],
  );

  const damagePlayer = useCallback(
    (
      rawDamage: number,
      kbX = 0,
      kbY = 6,
      kbZ = 0,
      nowSec = 0,
      attackerIdx?: number,
      moveName?: string,
    ) => {
      const s = sim.current;
      if (
        s.dashIFrames > 0 ||
        s.damageIFrames > 0 ||
        s.bossKoSlowMoTimer > 0 ||
        s.clashActive ||
        s.awakeningZoomTimer > 0
      ) {
        return;
      }
      if (attackerIdx !== undefined && villainsRef.current[attackerIdx]) {
        const av = villainsRef.current[attackerIdx];
        s.lastDamagerIdx = attackerIdx;
        s.lastDamagerName = av.name;
        s.lastDamagerAccent = av.accentColor;
        if (moveName) s.lastDamagerMove = moveName;
      } else if (moveName) {
        s.lastDamagerMove = moveName;
      }

      // KENSAI PASSIVE ("IRON PARRY COUNTER"): Block (F) or Dodge (Shift) within 0.25s of an incoming non-ultimate hit ->
      // Bright golden-emerald metallic spark flash + resonant CLANG!, 100% damage negated, AND instant E Cross-Slash Dash cooldown reset!
      const kensaiIronParry =
        s.heroId === 'kensai' &&
        rawDamage <= 42 &&
        ((s.isBlocking && nowSec - s.blockStartTime <= 0.25) ||
          nowSec - s.dashStartTime <= 0.25);

      // PERFECT PARRY (Pressed Block within 0.25s before boss hit connects!) + KENSAI IRON PARRY COUNTER!
      if ((s.isBlocking && nowSec - s.blockStartTime <= 0.25) || kensaiIronParry) {
        s.damageIFrames = 0.55;
        s.parrySlowMo = 0.35;
        s.parryPopupTimer = 1.65;
        s.sideAngleTimer = 0.6;
        s.sideAngleSign = Math.random() > 0.5 ? 1 : -1;
        s.dutchRollTimer = 0.45;
        s.dutchRollSign = s.sideAngleSign;
        s.bossStunTimer = 1.5;
        s.energy = Math.min(100, s.energy + 35);
        if (s.awakeningTimer <= 0) {
          s.awakeningGauge = Math.min(100, s.awakeningGauge + 22);
        }
        if (kensaiIronParry) {
          // Instantly reset E Cross-Slash Dash cooldown!
          s.cdSkill = 0;
          s.eyeGlintTimer = 0.35;
          pushDamageNumber(s.pos.x, s.pos.y + 2.5, s.pos.z, 0, '#00ff88', 'IRON PARRY! [E] RESET!');
        }
        s.impactFlash = 0.85;
        s.shake = Math.max(s.shake, 0.55);
        gameAudio.playParryClang();
        triggerImpactLight(
          s.pos.x,
          s.pos.y + 1.5,
          s.pos.z,
          kensaiIronParry ? '#00ff88' : '#fef08a',
          0.34,
        );
        spawnSparks(s.pos.x, s.pos.y + 1.4, s.pos.z, 22, '#fef08a', 42, 3.6);
        if (kensaiIronParry) {
          spawnSparks(s.pos.x, s.pos.y + 1.4, s.pos.z, 14, '#00ff88', 46, 3.8);
        }
        hitImpact.spawnHitImpact(
          s.pos.x - Math.sin(s.rotY) * 0.9,
          s.pos.y + 1.45,
          s.pos.z - Math.cos(s.rotY) * 0.9,
          -Math.sin(s.rotY),
          0.25,
          -Math.cos(s.rotY),
          kensaiIronParry ? '#00ff88' : '#fef08a',
          'heavy',
        );
        spawnRing(s.pos.x, s.pos.y + 1.3, s.pos.z, 9.5, kensaiIronParry ? '#00ff88' : '#fbbf24', 0.38, 0, s.rotY);
        impactText.spawn('CLANG!', s.pos.x, s.pos.y + 2.2, s.pos.z, 5.2);
        // Stagger nearby villains backward (breaks Super-Armor cleanly!)
        for (let vi = 0; vi < MAX_VILLAINS; vi++) {
          const v = villainsRef.current[vi];
          if (!v.active || v.hp <= 0) continue;
          const bdx = v.x - s.pos.x;
          const bdz = v.z - s.pos.z;
          const bLen = Math.hypot(bdx, bdz) || 1;
          if (bLen < 14) {
            v.vx = (bdx / bLen) * 20;
            v.vz = (bdz / bLen) * 20;
            v.stunTimer = 1.5;
            v.superArmor = false;
            v.slamPhase = 0;
            v.stompChargeTimer = 0;
            v.laserLockTimer = 0;
            v.vexusBarrageTimer = 0;
            v.vexusMeteorTimer = 0;
          }
        }
        return;
      }

      // TITAN-ZERO PASSIVE ("EFFORTLESS SIDESTEP", Every 6s):
      // Smoothly slides 4 units sideways over 0.12s to evade light non-ultimate villain attacks for 0 damage!
      if (s.heroId === 'titan' && s.titanDodgeCd <= 0 && rawDamage <= 22) {
        s.titanDodgeCd = 6.0;
        s.damageIFrames = 0.48;
        const sideSign = Math.random() > 0.5 ? 1 : -1;
        s.titanSidestepTimer = 0.12;
        s.titanSidestepDirX = _vRight.x * sideSign;
        s.titanSidestepDirZ = _vRight.z * sideSign;
        s.afterimageTimer = 0.42;
        s.afterimageMax = 0.42;
        s.afterimageColor = '#ffffff';
        s.afterimageWireframe = false;
        s.afterimageX = s.pos.x;
        s.afterimageY = s.pos.y;
        s.afterimageZ = s.pos.z;
        s.afterimageYaw = s.rotY;
        gameAudio.playWindWhooshChime();
        triggerImpactLight(s.afterimageX, s.afterimageY + 1.4, s.afterimageZ, '#ffffff', 0.24);
        spawnRing(s.afterimageX, s.afterimageY + 1.1, s.afterimageZ, 5.2, '#ffffff', 0.3);
        pushDamageNumber(s.pos.x, s.pos.y + 2.0, s.pos.z, 0, '#ffffff', 'EFFORTLESS SIDESTEP!');
        return;
      }

      // REGULAR BLOCK (Holding F / RMB reduces incoming damage by 70%!) + G AURA FLEX Super-Armor!
      const hasSuperArmor = s.playerSuperArmorTimer > 0;
      const blockMult = s.isBlocking ? 0.3 : hasSuperArmor ? 0.55 : 1.0;
      const dmg = Math.round(
        rawDamage *
          blockMult *
          getConfig('enemyDamageScale') *
          (assistOnRef.current ? 0.72 : 1.0),
      );
      s.hp = Math.max(0, s.hp - dmg);
      if (s.awakeningTimer <= 0) {
        s.awakeningGauge = Math.min(100, s.awakeningGauge + 12);
      }
      s.damageIFrames = 0.45;
      s.hitFlash = s.isBlocking ? 0.2 : 0.55;
      if (!s.isBlocking && !hasSuperArmor) {
        // Brief 0.3s REACTION wince expression + 70ms white flash + boot slide recoil dust!
        s.hurtTimer = 0.3;
        s.whiteFlashTimer = 0.07;
        destruction.spawnDustCloud(s.pos.x, 0.25, s.pos.z, 3, 0.85, '#94a3b8');
      }
      s.shake = Math.max(s.shake, s.isBlocking ? 0.18 : 0.35);
      if (!hasSuperArmor) {
        s.vel.x += kbX * blockMult;
        s.vel.y = Math.max(s.vel.y, kbY * blockMult);
        s.vel.z += kbZ * blockMult;
      }
      if (s.isBlocking) {
        gameAudio.playSwordClash();
        spawnSparks(s.pos.x, s.pos.y + 1.3, s.pos.z, 8, '#38bdf8', 22, 2.0);
        pushDamageNumber(s.pos.x, s.pos.y + 1.6, s.pos.z, dmg, '#38bdf8', `GUARD -${dmg}`);
      } else {
        gameAudio.playGeneralDamage();
      }
    },
    [assistOnRef, impactText, pushDamageNumber, spawnRing, spawnSparks, triggerImpactLight],
  );

  const damagePartner = useCallback(
    (rawDamage: number, kbX = 0, kbY = 5, kbZ = 0) => {
      const s = sim.current;
      if (
        !s.partnerActive ||
        s.partnerDowned ||
        s.partnerIFrames > 0 ||
        s.tagUltActive ||
        s.dramaticKoActive ||
        s.bossKoSlowMoTimer > 0
      ) {
        return;
      }
      const dmg = Math.round(rawDamage * getConfig('enemyDamageScale') * 0.72);
      s.partnerHp = Math.max(0, s.partnerHp - dmg);
      s.partnerIFrames = 0.52;
      s.partnerHurtTimer = 0.38;
      s.partnerWhiteFlashTimer = 0.07;
      s.partnerVel.x += kbX * 0.65;
      s.partnerVel.y = Math.max(s.partnerVel.y, kbY * 0.7);
      s.partnerVel.z += kbZ * 0.65;
      spawnSparks(s.partnerPos.x, s.partnerPos.y + 1.3, s.partnerPos.z, 6, '#fb7185', 22, 2.0);
      if (s.partnerHp <= 0) {
        s.partnerDowned = true;
        s.partnerReviveTimer = 10.0;
        s.partnerAtkAnimId = 'none';
        s.bossTauntTimer = 0;
        partnerAnimRef.current.downed = true;
        partnerAnimRef.current.attackAnimId = 'none';
        partnerAnimRef.current.attackPhase = 'none';
        gameAudio.playGeneralDamage();
        pushDamageNumber(
          s.partnerPos.x,
          s.partnerPos.y + 2.2,
          s.partnerPos.z,
          0,
          '#fbbf24',
          'ALLY DOWN! (10s)',
        );
      }
    },
    [pushDamageNumber, spawnSparks],
  );

  // Unified Area Blast -> Directional Impact Recoil + Distance-Scaled Micro-Shake!
  const triggerDirectionalShake = useCallback(
    (
      power: number,
      dirX = 0,
      dirY = 1,
      worldX?: number,
      worldZ?: number,
      recoilDirX = 0,
      recoilDirZ = 0,
    ) => {
      const s = sim.current;
      let distScale = 1.0;
      if (worldX !== undefined && worldZ !== undefined) {
        const d = Math.hypot(camera.position.x - worldX, camera.position.z - worldZ);
        distScale = Math.max(0.28, Math.min(1.2, 1.15 - d / 78));
      }
      s.shake = Math.max(s.shake, power * distScale);
      s.shakeDirX = dirX;
      s.shakeDirY = dirY;
      if (Math.abs(recoilDirX) > 0.01 || Math.abs(recoilDirZ) > 0.01) {
        const rMag = Math.min(1.15, power * 0.65 * distScale);
        s.camRecoilX -= recoilDirX * rMag;
        s.camRecoilZ -= recoilDirZ * rMag;
        s.camRecoilY += rMag * 0.22;
      }
    },
    [camera],
  );

  // 3-Layer Shockwave: bright inner flash core + soft radial-feathered white leading-edge ring + ground-coupling puddle spray & dust + rain parting!
  const spawnMultiRingShockwave = useCallback(
    (x: number, y: number, z: number, radius: number, color: string) => {
      spawnDome(x, Math.max(0.8, y), z, Math.max(3.0, radius * 0.4), '#ffffff', 0.16);
      spawnDome(x, Math.max(0.8, y), z, Math.max(3.6, radius * 0.5), color, 0.24);
      spawnRing(x, Math.max(0.6, y), z, radius * 1.25, '#ffffff', 0.26, -Math.PI / 2, 0);
      spawnRing(x, 0.25, z, radius * 1.02, color, 0.48, -Math.PI / 2, 0);
      if (y <= 4.5) {
        destruction.spawnGroundCouplingSpray(x, z, Math.min(18, radius * 0.72), 14);
      } else {
        destruction.spawnDustCloud(x, 0.45, z, 7, Math.max(1.2, radius * 0.22), '#94a3b8');
      }
      triggerRainPart(x, z, Math.max(12, radius * 1.65), Math.min(18, radius * 0.55), 0.55);
      // Rattle nearby intact streetlamps when shockwaves hit!
      for (let i = 0; i < breakLampsRef.current.length; i++) {
        const lp = breakLampsRef.current[i];
        if (!lp.broken && Math.hypot(lp.baseX - x, lp.baseZ - z) < radius * 2.2) {
          lp.rattleTimer = 0.65;
        }
      }
    },
    [destruction, spawnDome, spawnRing, triggerRainPart],
  );

  /** Pops the stylized tilted left-side Attack Callout banner for 1.2s on E / RMB / Q! */
  const triggerAttackCallout = useCallback(
    (moveName: string, keyTag: string, color: string) => {
      const s = sim.current;
      s.attackCalloutText = moveName.toUpperCase().endsWith('!')
        ? moveName.toUpperCase()
        : `${moveName.toUpperCase()}!`;
      s.attackCalloutSub = `${HERO_MAP[s.heroId].name} · [${keyTag}]`;
      s.attackCalloutColor = color;
      s.attackCalloutTimer = 1.2;
    },
    [],
  );

  /**
   * Modular Tier-Shatter & Full Building Fracture Physics (ZERO SINKING!):
   * - Partial Breach: shatters ONLY the impacted floor tier, exposing hollow dark girders + 22+ tumbling chunks & glass!
   * - Full Collapse (0 HP): fractures the entire tower along diagonal break planes into 32 solid tumbling slabs & beams!
   */
  const applyBuildingDamage = useCallback(
    (
      bIdx: number,
      dmg: number,
      hitX: number,
      hitY: number,
      hitZ: number,
      nx: number,
      nz: number,
      crackRadius = 5.4,
    ) => {
      const b = CITY_LAYOUT.buildings[bIdx];
      const st = BUILDING_STRUCTURES[bIdx];
      if (!b || !st || st.collapsed || st.collapsing) return false;
      const facadeColor =
        b.archStyle === 'glassTower'
          ? '#2b4766'
          : b.archStyle === 'concreteMidrise'
            ? '#8c8378'
            : b.archStyle === 'cyberTower'
              ? '#243a47'
              : '#2b2f45';
      destruction.spawnWallCrack(hitX, Math.max(3.0, hitY), hitZ, nx, nz, crackRadius);
      const res = damageBuildingStructure(bIdx, dmg, -nx, -nz, hitY);
      const s = sim.current;
      if (res.justCollapsed) {
        s.collapsedBuildingsCount++;
        s.shake = Math.max(s.shake, 1.35);
        s.hitstop = Math.max(s.hitstop, 0.055);
        s.collapseCamTimer = COLLAPSE_DURATION;
        s.collapseFocusX = b.x;
        s.collapseFocusZ = b.z;
        s.collapseFocusH = b.h;
        s.score += 450;
        s.bannerText = 'SKYSCRAPER COLLAPSING!';
        s.bannerTimer = 3.1;
        gameAudio.playBuildingCollapseRumble();
        triggerImpactLight(b.x, res.breachedTierY, b.z, '#f97316', 1.4);
        // Stage 1 Buckling & Fracture Seam Burst (subsequent mid-air shear & colossal ground slam fire in useFrame!)
        destruction.spawnCollapseSeamBurst(
          b.x,
          res.breachedTierY,
          b.z,
          b.w,
          b.d,
          st.tiltDirX,
          st.tiltDirZ,
          facadeColor,
        );
        impactText.spawn('KRACK!', b.x, Math.max(10, res.breachedTierY + 4), b.z, 7.2);
        return true;
      } else {
        if (res.breachedTierIdx >= 0) {
          // Hollow out ONLY the impacted floor tier & burst 22+ chunks + 5 walkable/re-breakable solid slabs!
          destruction.spawnTierBreach(
            b.x,
            res.breachedTierY,
            b.z,
            b.w,
            res.breachedTierH,
            b.d,
            nx,
            nz,
            facadeColor,
          );
          debrisPhysics.spawnSolidSlabs(
            hitX + nx * 2.4,
            res.breachedTierY,
            hitZ + nz * 2.4,
            5,
            nx,
            nz,
            9,
            facadeColor,
            destruction,
          );
          triggerImpactLight(hitX, res.breachedTierY, hitZ, '#fb923c', 0.45);
          s.hitstop = Math.max(s.hitstop, 0.055);
        }
        pushDamageNumber(
          hitX + nx * 1.2,
          Math.max(4.0, hitY + 1.5),
          hitZ + nz * 1.2,
          0,
          '#fdba74',
          `FLOOR BREACH! (${Math.round(res.hpLeft)}%)`,
        );
      }
      return false;
    },
    [debrisPhysics, destruction, fireManager, impactText, pushDamageNumber, triggerImpactLight],
  );

  // Sandbox Tools: Collapse Nearest Standing Skyscraper directly in front of the player's camera view
  useEffect(() => {
    if (collapseNearestSignal <= 0) return;
    const s = sim.current;
    const fwdX = -Math.sin(s.camYaw);
    const fwdZ = -Math.cos(s.camYaw);
    let bestInFront = -1;
    let bestInFrontScore = Infinity;
    let bestAny = -1;
    let bestAnyDist = Infinity;
    for (let i = 0; i < CITY_LAYOUT.buildings.length; i++) {
      const st = BUILDING_STRUCTURES[i];
      if (!st || st.collapsed || st.collapsing) continue;
      const b = CITY_LAYOUT.buildings[i];
      const dx = b.x - s.pos.x;
      const dz = b.z - s.pos.z;
      const dist = Math.hypot(dx, dz);
      const dot = dist > 0.1 ? (dx * fwdX + dz * fwdZ) / dist : 0;
      if (dist < bestAnyDist) {
        bestAnyDist = dist;
        bestAny = i;
      }
      if (dot > 0.45 && dist < 135) {
        // Strongly favor tall towers squarely in front of the hero so the entire fall fills the viewport!
        const score = dist - dot * 45 - b.h * 0.35;
        if (score < bestInFrontScore) {
          bestInFrontScore = score;
          bestInFront = i;
        }
      }
    }
    const bestIdx = bestInFront >= 0 ? bestInFront : bestAny;
    if (bestIdx >= 0) {
      const b = CITY_LAYOUT.buildings[bestIdx];
      // Topple sideways across the viewer's sightline so the full falling silhouette reads dramatically!
      const rightX = Math.cos(s.camYaw);
      const rightZ = -Math.sin(s.camYaw);
      const sideSign = (b.x - s.pos.x) * rightX + (b.z - s.pos.z) * rightZ > 0 ? -1 : 1;
      const fallX = rightX * sideSign * 0.85 - fwdX * 0.35;
      const fallZ = rightZ * sideSign * 0.85 - fwdZ * 0.35;
      const len = Math.hypot(fallX, fallZ) || 1;
      // applyBuildingDamage tilts along (-nx, -nz), so set normal opposite the desired fall vector
      const nx = -(fallX / len);
      const nz = -(fallZ / len);
      const hitY = Math.max(7, b.h * 0.34);
      applyBuildingDamage(
        bestIdx,
        200,
        b.x + nx * (b.w * 0.5),
        hitY,
        b.z + nz * (b.d * 0.5),
        nx,
        nz,
        6.8,
      );
    }
  }, [applyBuildingDamage, collapseNearestSignal]);

  /** Starts the 2.8-second Dramatic KO Finisher cinematic (3 unique finishers per hero: [X] cycles, [1/2/3] chooses!). */
  const startDramaticKo = useCallback((targetIdx?: number, requestedVariant?: 1 | 2 | 3) => {
    const s = sim.current;
    if (s.dramaticKoActive || !s.bossActive) return;

    const vIdx = targetIdx ?? s.primaryVillainIdx;
    const tv = villainsRef.current[vIdx];
    s.koVillainIdx = vIdx;
    const tx = tv && tv.active ? tv.x : s.bossX;
    const tz = tv && tv.active ? tv.z : s.bossZ;
    const ax = THREE.MathUtils.clamp(tx, -130, 130);
    const az = THREE.MathUtils.clamp(tz, -130, 130);
    const ay = getGroundHeight(ax, az);

    let dx = ax - s.pos.x;
    let dz = az - s.pos.z;
    const len = Math.hypot(dx, dz);
    if (len < 0.5) {
      dx = -Math.sin(s.camYaw);
      dz = -Math.cos(s.camYaw);
    } else {
      dx /= len;
      dz /= len;
    }

    // Pick requested [1/2/3] finisher OR automatically cycle to the next fresh finisher on [X]!
    let variant: 1 | 2 | 3;
    if (requestedVariant) {
      variant = requestedVariant;
      s.finisherCycleByHero[s.heroId] = variant % 3;
    } else {
      const nextIdx = s.finisherCycleByHero[s.heroId] % 3;
      variant = (nextIdx + 1) as 1 | 2 | 3;
      s.finisherCycleByHero[s.heroId] = (nextIdx + 1) % 3;
    }

    s.dramaticKoActive = true;
    s.dramaticKoElapsed = 0;
    s.dramaticKoHero = s.heroId;
    s.dramaticKoVariant = variant;
    s.dramaticKoTitle = HERO_FINISHERS[s.heroId][variant - 1];
    s.dramaticKoPendingWave = waveNumber;
    s.dramaticKoBeatFired = 0;
    s.dramaticKoStepIdx = 0;
    s.dramaticKoImpactFired = false;
    s.dramaticKoCloneTick = 0;
    s.dramaticKoSlashIdx = 0;
    s.blueVortexActive = false;
    s.kensaiXArcActive = false;
    s.dramaticKoAnchorX = ax;
    s.dramaticKoAnchorY = ay;
    s.dramaticKoAnchorZ = az;
    s.dramaticKoDirX = dx;
    s.dramaticKoDirZ = dz;
    s.dramaticKoYaw = Math.atan2(-dx, -dz);
    s.dramaticKoBwFlash = 0;
    s.dramaticKoWhiteFlash = 0;
    s.dramaticKoEmeraldTint = 0;
    s.ultDimTimer = 2.8; // Dim city sky by 60% during Dramatic KO Finisher!

    // Cleanly pause regular combat actions & zero target villain HP
    if (tv) {
      tv.hp = 0;
      tv.x = ax;
      tv.y = ay;
      tv.z = az;
      tv.vx = tv.vy = tv.vz = 0;
      tv.rotX = 0;
      tv.rotZ = 0;
      tv.rotY = Math.atan2(-dx, -dz) + Math.PI;
      tv.superArmor = false;
    }
    s.bossHp = 0;
    s.bossX = ax;
    s.bossY = ay;
    s.bossZ = az;
    s.bossVx = s.bossVy = s.bossVz = 0;
    s.bossRotX = 0;
    s.bossRotZ = 0;
    s.bossRotY = Math.atan2(-dx, -dz) + Math.PI;
    s.bossKoSlowMoTimer = 0;
    s.clashActive = false;
    s.villainSigWarnTimer = 0;
    s.villainSigLungeActive = false;
    if (vexusCaptureRingRef.current) vexusCaptureRingRef.current.visible = false;
    s.cinematicTimer = 0;
    s.beamTimer = 0;
    s.coneBlastTimer = 0;
    s.colossusPhase = 0;
    s.grappleActive = false;
    s.flying = false;
    s.isBlocking = false;
    s.isPowerCharging = false;
    s.atkAnimId = 'none';
    heroAnimRef.current.attackAnimId = 'none';
    heroAnimRef.current.attackPhase = 'none';
    heroAnimRef.current.colossusStage = 0;
    heroAnimRef.current.isBlocking = false;
    heroAnimRef.current.isPowerCharging = false;
    heroAnimRef.current.dramaticBeat = 1;
    heroAnimRef.current.dramaticProgress = 0;
    heroAnimRef.current.dramaticVariant = variant;
    villainAnimRefs.current[vIdx].current.stunned = true;
    villainAnimRefs.current[vIdx].current.speed = 0;

    if (s.bossFinishBannerVisible) {
      s.bossFinishBannerVisible = false;
      setShowBossFinishBanner(false);
    }

    s.score += 1800 * waveNumber;
    s.hp = Math.min(s.maxHp, s.hp + Math.round(s.maxHp * 0.4));
    s.bannerText = `${tv ? tv.name : activeBossDef.name} — DRAMATIC FINISH!`;
    s.bannerTimer = 2.8;
    gameAudio.playDramaticBassDrop();
  }, [activeBossDef.name, waveNumber]);

  const applyPlayerBlast = useCallback(
    (
      cx: number,
      cy: number,
      cz: number,
      radius: number,
      baseDamage: number,
      knockback: number,
      color: string,
      energyGain = 9,
      breaksSuperArmor = false,
      heavyKineticSkid = false,
    ) => {
      const s = sim.current;
      const dmgMult = 1 + upgradesRef.current.damageStacks * 0.25;
      const damage = baseDamage * dmgMult;
      let hitSomething = false;

      // Record burst location for 30 Hz ReplayBuffer
      s.lastBurstX = cx;
      s.lastBurstY = cy;
      s.lastBurstZ = cz;
      s.lastBurstColor = color;
      s.lastBurstTimer = 0.25;

      // Secondary Shattering (Re-Breakable Debris): Punches, slams & beams crack & shatter large fallen debris slabs!
      debrisPhysics.damageSlabsInRadius(cx, cy, cz, radius + 1.2, Math.max(18, damage * 0.65), destruction);

      // Physical Shockwave Pressure: kicks settled 3D road rubble back into the air, breaches/collapses skyscrapers & triggers recoil!
      if (knockback >= 20 || radius >= 7) {
        destruction.pushRubbleOutward(cx, cz, radius * 1.45, Math.min(28, knockback * 0.48));
        // Shatterable & Collapsible Skyscrapers: squared-distance 90u cull before AABB math!
        if (knockback >= 34 || radius >= 11) {
          const cullSq = 90 * 90;
          for (let bIdx = 0; bIdx < CITY_LAYOUT.buildings.length; bIdx++) {
            const b = CITY_LAYOUT.buildings[bIdx];
            const bdx = cx - b.x;
            const bdz = cz - b.z;
            if (bdx * bdx + bdz * bdz > cullSq) continue;
            const effH = getEffectiveBuildingHeight(bIdx);
            const clampedX = THREE.MathUtils.clamp(cx, b.minX, b.maxX);
            const clampedZ = THREE.MathUtils.clamp(cz, b.minZ, b.maxZ);
            const distB = Math.hypot(cx - clampedX, cz - clampedZ);
            if (distB < radius + 2.2 && cy < effH) {
              const dL = Math.abs(clampedX - b.minX);
              const dR = Math.abs(b.maxX - clampedX);
              const dF = Math.abs(clampedZ - b.minZ);
              const dBk = Math.abs(b.maxZ - clampedZ);
              const mn = Math.min(dL, dR, dF, dBk);
              const nx = mn === dL ? -1 : mn === dR ? 1 : 0;
              const nz = mn === dF ? -1 : mn === dBk ? 1 : 0;
              const structDmg = radius >= 16 ? 75 : baseDamage >= 120 ? 55 : 34;
              applyBuildingDamage(
                bIdx,
                structDmg,
                nx < 0 ? b.minX : nx > 0 ? b.maxX : clampedX,
                Math.max(3.2, cy + 1.2),
                nz < 0 ? b.minZ : nz > 0 ? b.maxZ : clampedZ,
                nx,
                nz,
                radius >= 16 ? 7.2 : 5.2,
              );
              break;
            }
          }
        }
        if (knockback >= 36) {
          triggerDirectionalShake(
            Math.min(1.15, knockback * 0.018),
            _vForward.x,
            0.85,
            cx,
            cz,
            _vForward.x,
            _vForward.z,
          );
        }
      }

      // 1. Hit ALL Active Villains in the Multi-Villain Wave Squad!
      if (s.bossKoSlowMoTimer <= 0 && !s.dramaticKoActive) {
        for (let vi = 0; vi < MAX_VILLAINS; vi++) {
          const v = villainsRef.current[vi];
          if (!v.active || v.hp <= 0) continue;
          const isHeavyBoss = v.kind === 'titanMech' || v.kind === 'magmaBerserker';
          const bossH = v.kind === 'titanMech' ? 2.8 : v.kind === 'magmaBerserker' ? 2.6 : 2.0;
          const bossR = v.kind === 'titanMech' ? 2.8 : v.kind === 'magmaBerserker' ? 2.6 : 2.0;
          const dx = v.x - cx;
          const dy = v.y + bossH - cy;
          const dz = v.z - cz;
          const dist = Math.hypot(dx, dy, dz) || 0.01;
          if (dist > radius + bossR) continue;

          hitSomething = true;
          const awakeDmgBonus = s.awakeningTimer > 0 ? 1.35 : 1.0;
          const finalDmg = damage * awakeDmgBonus;
          v.hp = Math.max(0, v.hp - finalDmg);
          villainAnimRefs.current[vi].current.hitFlash = 0.16;
          s.score += Math.round(finalDmg * 2);
          s.energy = Math.min(100, s.energy + energyGain * getConfig('ultimateChargeRate'));
          if (s.awakeningTimer <= 0) {
            s.awakeningGauge = Math.min(100, s.awakeningGauge + Math.max(4, energyGain * 0.85));
          }

          // SUPER-ARMOR: Golden windup cannot be interrupted/knocked back by basic LMB hits!
          const armorHeld = v.superArmor && !breaksSuperArmor && baseDamage < 90 && knockback < 45;
          if (!armorHeld) {
            const kbRes = heavyKineticSkid
              ? isHeavyBoss
                ? 0.42
                : 0.72
              : isHeavyBoss
                ? 0.16
                : 0.34;
            v.vx += (dx / dist) * knockback * kbRes;
            v.vz += (dz / dist) * knockback * kbRes;
            if (heavyKineticSkid) {
              // Visceral Knockback: Bent-back recoil pose + upward arc + single asphalt bounce-skid!
              v.vy = Math.max(v.vy, 10.5);
              v.skidBounceLeft = 1;
              v.recoilBendTimer = 0.62;
              v.stunTimer = Math.max(v.stunTimer, 0.72);
              s.bossKnockbackTimer = 2.4;
              destruction.spawnSkidMark(v.x, v.z, Math.atan2(v.vx, v.vz), 6.5);
              destruction.spawnFlyingRubble(v.x, Math.max(0.4, v.y + 0.3), v.z, 7, 22);
              destruction.spawnDustCloud(v.x, 0.45, v.z, 6, 1.5, '#64748b');
            } else if (knockback >= 32) {
              s.bossKnockbackTimer = 2.2;
              destruction.spawnDustCloud(v.x, 0.35, v.z, 4, 1.1, '#94a3b8');
            }
          } else {
            pushDamageNumber(v.x, v.y + bossH + 2.0, v.z, 0, '#fde047', 'SUPER ARMOR!');
          }

          // Exact 3D point-of-contact hit impact: colorful sparks, chiseled debris & distorted air ripple!
          const contact = computeContactPoint(
            s.pos.x,
            s.pos.y + 1.45,
            s.pos.z,
            v.x,
            v.y + bossH,
            v.z,
            bossR * 0.75,
          );
          const impactTier = classifyHitImpactTier(
            finalDmg,
            knockback,
            breaksSuperArmor || heavyKineticSkid,
          );
          hitImpact.spawnHitImpact(
            contact.x,
            contact.y,
            contact.z,
            contact.nx,
            contact.ny,
            contact.nz,
            color,
            impactTier,
          );

          pushDamageNumber(v.x, v.y + bossH + 1.4, v.z, finalDmg, color);
          triggerImpactLight(contact.x, contact.y, contact.z, color, 0.24);
          spawnSparks(contact.x, contact.y, contact.z, 9, color, 36, 2.8);
          spawnBurst(contact.x, contact.y, contact.z, 8, color, 6, 18, 0.34);
          spawnBurst(contact.x, contact.y, contact.z, 5, '#475569', 5, 14, 0.32, 24);

          if (finalDmg >= 75) {
            impactText.spawn(
              Math.random() > 0.5 ? 'SMASH!' : 'KRACK!',
              v.x,
              v.y + bossH + 1.5,
              v.z,
              5.0,
            );
          }

          // PHASE 2 ENRAGE AT 50% HP!
          if (!v.phase2 && v.hp > 0 && v.hp <= v.maxHp * 0.5) {
            v.phase2 = true;
            s.bossPhase2 = true;
            s.bossPhase2BannerTimer = 2.4;
            v.slamPhase = 0;
            v.stompChargeTimer = 0;
            v.laserLockTimer = 0;
            v.vexusBarrageTimer = 0;
            v.vexusMeteorTimer = 0;
            villainAnimRefs.current[vi].current.phase2 = true;
            gameAudio.playBossHorn();
            gameAudio.playCraterRumble(1.2);
            triggerDirectionalShake(1.0, 0, 1.0);
            spawnRing(v.x, 0.8, v.z, 24, v.accentColor, 0.7);
            spawnDome(v.x, v.y + 2.2, v.z, 14, v.accentColor, 0.5);
            destruction.spawnRoadCrater(v.x, v.z, 6.8, 'fieryCrater', 12);
            impactText.spawn('BOOM!', v.x, v.y + 4.2, v.z, 5.6);
            s.bannerText = `${v.name} (${v.title}) — PHASE 2 ENRAGE!`;
            s.bannerTimer = 2.4;
          }

          if (v.hp <= 0) {
            // Count how many other squad members remain alive
            let othersAlive = 0;
            for (let oi = 0; oi < MAX_VILLAINS; oi++) {
              if (oi !== vi && villainsRef.current[oi].active && villainsRef.current[oi].hp > 0) {
                othersAlive++;
              }
            }
            if (othersAlive > 0) {
              // Squadmate defeated while others remain -> crisp KO burst + heal + keep fighting!
              v.active = false;
              v.superArmor = false;
              villainPlateRefs.current[vi].current.visible = false;
              const grp = villainGroupRefs.current[vi];
              if (grp) grp.visible = false;
              s.score += 900 * waveNumber;
              s.hp = Math.min(s.maxHp, s.hp + Math.round(s.maxHp * 0.16));
              triggerDirectionalShake(1.0, 0.25, 1.0);
              s.impactFlash = 0.7;
              gameAudio.playCraterRumble(1.1);
              gameAudio.playChiptuneExplosion();
              triggerImpactLight(v.x, v.y + 2.8, v.z, v.accentColor, 0.5);
              destruction.spawnRoadCrater(v.x, v.z, 8.2, 'fieryCrater', 14);
              spawnMultiRingShockwave(v.x, v.y + 1.8, v.z, 18, v.accentColor);
              impactText.spawn('BOOM!', v.x, v.y + 4.2, v.z, 6.0);
              s.bannerText = `${v.name} K.O.! (${othersAlive} REMAINING)`;
              s.bannerTimer = 2.2;
            } else {
              // FINAL VILLAIN OF THE WAVE DEFEATED!
              s.koVillainIdx = vi;
              s.bossX = v.x;
              s.bossY = v.y;
              s.bossZ = v.z;
              s.bossHp = 0;
              if (s.lastHitWasQ) {
                s.lastHitWasQ = false;
                s.lastHitWasTitanQ = false;
                startDramaticKo(vi);
                break;
              } else {
                s.bossKoSlowMoTimer = 1.2;
                s.bossKoPendingWave = waveNumber;
                if (s.lastHitWasTitanQ) {
                  s.koGraphicTimer = 0.36;
                  s.lastHitWasTitanQ = false;
                }
                s.bossKoSkyBeamFired = false;
                s.clashActive = false;
                s.score += 1500 * waveNumber;
                s.hp = Math.min(s.maxHp, s.hp + Math.round(s.maxHp * 0.4));
                const kdx = v.x - s.pos.x;
                const kdz = v.z - s.pos.z;
                const kd = Math.hypot(kdx, kdz) || 1;
                s.bossVx = (kdx / kd) * 44;
                s.bossVy = 15;
                s.bossVz = (kdz / kd) * 44;
                triggerDirectionalShake(1.45, 0.4, 1.0);
                s.impactFlash = 0.95;
                gameAudio.playCraterRumble(1.5);
                gameAudio.playChiptuneExplosion();
                gameAudio.playVictoryFanfare();
                triggerImpactLight(v.x, v.y + 3.0, v.z, '#fef08a', 0.65);
                destruction.spawnRoadCrater(v.x, v.z, 11, 'fieryCrater', 18);
                impactText.spawn('BOOM!', v.x, v.y + 4.2, v.z, 6.5);
                s.bannerText = `WAVE ${waveNumber} CLEARED! +40% HP`;
                s.bannerTimer = 2.6;
                break;
              }
            }
          }
        }
      }

      // 1b. Explosive Red-and-Silver Fuel Tanker Trucks (ignite 1.5s -> massive mushroom plume!)
      const tankers = tankersRef.current;
      for (let i = 0; i < tankers.length; i++) {
        const tk = tankers[i];
        if (tk.state !== 'intact') continue;
        const d = Math.hypot(tk.x - cx, 1.6 - cy, tk.z - cz);
        if (d <= radius + 3.6) {
          hitSomething = true;
          tk.hp -= damage;
          destruction.spawnEmbers(tk.x, 2.2, tk.z, 10, '#fb923c', 20);
          if (tk.hp <= 0) {
            tk.state = 'burning';
            tk.burnTimer = 1.5;
            gameAudio.playSizzleSteam();
            impactText.spawn('ZAP!', tk.x, 3.2, tk.z, 4.4);
          }
        }
      }

      // 2. Physics Cars — Flip Through Air, Turn Charred & STAY Overturned Smoking/Burning!
      const cars = carsRef.current;
      for (let i = 0; i < cars.length; i++) {
        const c = cars[i];
        const dx = c.x - cx;
        const dy = c.y + 0.8 - cy;
        const dz = c.z - cz;
        const dist = Math.hypot(dx, dy, dz) || 0.01;
        if (dist <= radius + 2.4) {
          hitSomething = true;
          c.launched = true;
          c.isSleeping = false;
          c.vx += (dx / dist) * knockback * 1.25;
          c.vy += Math.min(24, knockback * 0.55 + 9);
          c.vz += (dz / dist) * knockback * 1.25;
          c.angX = (Math.random() - 0.5) * 10;
          c.angY = (Math.random() - 0.5) * 8;
          c.angZ = (Math.random() > 0.5 ? 1 : -1) * (5 + Math.random() * 5);
          c.hp -= damage;
          hitImpact.spawnHitImpact(
            c.x,
            c.y + 0.9,
            c.z,
            -dx / dist,
            0.4,
            -dz / dist,
            color,
            'light',
          );
          if (c.hp <= 0 && !c.wrecked) {
            c.wrecked = true;
            s.score += 150;
            s.energy = Math.min(100, s.energy + 8);
            // Turn chassis charred/darkened permanently!
            const bMat = carBodyMatsRef.current[i];
            const rMat = carRoofMatsRef.current[i];
            if (bMat) {
              bMat.color.set('#1a181c');
              bMat.roughness = 0.92;
              bMat.metalness = 0.25;
            }
            if (rMat) {
              rMat.color.set('#171519');
              rMat.roughness = 0.92;
            }
            gameAudio.playCraterRumble(0.8);
            gameAudio.playChiptuneExplosion();
            destruction.spawnRoadCrater(c.x, c.z, 4.6, 'fieryCrater', 10);
            destruction.spawnDustCloud(c.x, c.y + 1.2, c.z, 8, 1.8, '#1e293b');
            destruction.spawnEmbers(c.x, c.y + 1.1, c.z, 16, '#ff6b1a', 26);
            fireManager.spawnFire(c.x, Math.max(0.45, c.y + 0.4), c.z, 1.45);
          }
        }
      }

      // 2b. Breakable Plaza Streetlamps (snap off base, tumble away, shoot crackling sparks from base!)
      const lamps = breakLampsRef.current;
      for (let i = 0; i < lamps.length; i++) {
        const lp = lamps[i];
        const dx = lp.x - cx;
        const dz = lp.z - cz;
        const dist = Math.hypot(dx, dz) || 0.01;
        if (dist <= radius + 1.8) {
          hitSomething = true;
          if (!lp.broken) {
            lp.broken = true;
            lp.settled = false;
            lp.sparkTimer = 25;
            gameAudio.playSizzleSteam();
            destruction.spawnEmbers(lp.baseX, 0.5, lp.baseZ, 12, '#38bdf8', 18);
          }
          lp.settled = false;
          lp.vx += (dx / dist) * Math.max(12, knockback * 0.7);
          lp.vy += 9 + Math.random() * 6;
          lp.vz += (dz / dist) * Math.max(12, knockback * 0.7);
          lp.avx = (Math.random() - 0.5) * 8;
          lp.avz = (Math.random() - 0.5) * 8;
        }
      }

      // 2c. Breakable Concrete Road Barriers (launch & tumble permanently across the road!)
      const barriers = barriersRef.current;
      for (let i = 0; i < barriers.length; i++) {
        const br = barriers[i];
        const dx = br.x - cx;
        const dz = br.z - cz;
        const dist = Math.hypot(dx, dz) || 0.01;
        if (dist <= radius + 2.0) {
          hitSomething = true;
          br.launched = true;
          br.settled = false;
          br.vx += (dx / dist) * Math.max(10, knockback * 0.75);
          br.vy += 7 + Math.random() * 7;
          br.vz += (dz / dist) * Math.max(10, knockback * 0.75);
          br.avx = (Math.random() - 0.5) * 9;
          br.avy = (Math.random() - 0.5) * 8;
          br.avz = (Math.random() - 0.5) * 9;
          destruction.spawnDustCloud(br.x, 0.6, br.z, 3, 1.1, '#94a3b8');
        }
      }

      // 2d. Breakable Red Fire Hydrants (snap off top & leave a 15-second pressurized water geyser!)
      const hydrants = hydrantsRef.current;
      for (let i = 0; i < hydrants.length; i++) {
        const hy = hydrants[i];
        if (hy.broken) continue;
        const dx = hy.baseX - cx;
        const dz = hy.baseZ - cz;
        const dist = Math.hypot(dx, dz) || 0.01;
        if (dist <= radius + 1.6) {
          hitSomething = true;
          hy.broken = true;
          hy.geyserTimer = 15.0;
          hy.vx = (dx / dist) * 18;
          hy.vy = 16;
          hy.vz = (dz / dist) * 18;
          gameAudio.playHydrantSnap();
          destruction.spawnWaterJet(hy.baseX, hy.baseZ, 12);
        }
      }

      // 3. Physics Crates (Zero Auto-Repair: smashed crates stay shattered permanently until match restart!)
      const crates = cratesRef.current;
      for (let i = 0; i < crates.length; i++) {
        const cr = crates[i];
        if (!cr.active) continue;
        const dx = cr.x - cx;
        const dy = cr.y - cy;
        const dz = cr.z - cz;
        const dist = Math.hypot(dx, dy, dz) || 0.01;
        if (dist <= radius + 1.2) {
          hitSomething = true;
          if (damage >= 35) {
            cr.active = false;
            cr.isSleeping = true;
            cr.matrixDirty = true;
            cr.respawnTimer = 999999; // Permanent devastation until new match!
            s.score += 40;
            s.energy = Math.min(100, s.energy + 4);
            destruction.spawnFlyingRubble(cr.x, cr.y + 0.3, cr.z, 5, 14);
            spawnBurst(cr.x, cr.y + 0.4, cr.z, 10, cr.color, 6, 18, 0.35);
            hitImpact.spawnHitImpact(
              cr.x,
              cr.y + 0.55,
              cr.z,
              -dx / dist,
              0.45,
              -dz / dist,
              color,
              'light',
            );
          } else {
            cr.launched = true;
            cr.isSleeping = false;
            cr.matrixDirty = true;
            cr.vx += (dx / dist) * knockback;
            cr.vy += 11;
            cr.vz += (dz / dist) * knockback;
          }
        }
      }

      return hitSomething;
    },
    [
      activeBossDef.accentColor,
      activeBossDef.name,
      applyBuildingDamage,
      debrisPhysics,
      destruction,
      fireManager,
      hitImpact,
      impactText,
      pushDamageNumber,
      spawnBurst,
      spawnDome,
      spawnRing,
      spawnSparks,
      startDramaticKo,
      triggerDirectionalShake,
      triggerImpactLight,
      upgradesRef,
      waveNumber,
    ],
  );

  // Initial camera position
  useEffect(() => {
    camera.position.set(0, 7, 36);
    camera.lookAt(0, 2, 0);
  }, [camera]);

  // ============================================================================
  // MAIN 60 FPS SIMULATION LOOP
  // ============================================================================
  useFrame((state, delta) => {
    const s = sim.current;
    const input = inputRef.current;
    const touch = touchRef.current;

    if (input) {
      const cancelPressed = input.actions.cancel;
      if (cancelPressed && !s.prevCancel) {
        const st = gameStateRef.current.status;
        if (st === 'PLAYING') {
          if (document.pointerLockElement) {
            try {
              document.exitPointerLock();
            } catch {
              // Ignore
            }
          }
          onTogglePauseMenu();
        } else if (st === 'START') {
          exitChat({}).catch(() => {});
        }
      }
      s.prevCancel = cancelPressed;

      if (gameStateRef.current.status === 'PLAYING') {
        if (input.actions.sandboxToggle && !s.prevSandbox) {
          gameAudio.playCrispClick();
          if (document.pointerLockElement) {
            try {
              document.exitPointerLock();
            } catch {
              // Ignore
            }
          }
          onToggleSandbox();
        }
        s.prevSandbox = input.actions.sandboxToggle;
      }
    }

    if (gameState.status === 'START') {
      const t = state.clock.getElapsedTime();
      camera.position.set(Math.sin(t * 0.16) * 62, 32, Math.cos(t * 0.16) * 62);
      camera.lookAt(0, 12, 0);
      return;
    }

    // Keep live 3D Hero Victory Pose orbiting smoothly behind Wave 6 Victory Banner & VICTORY screen!
    if (victoryShowcaseActive) {
      const rawShowcaseDt = Math.min(delta, 0.05);
      s.victoryShowcaseElapsed += rawShowcaseDt;
      const vt = VICTORY_POSE_DURATION + s.victoryShowcaseElapsed;
      const ha = heroAnimRef.current;
      ha.victoryPoseActive = true;
      ha.victoryPoseElapsed = vt;
      ha.speed = 0;
      ha.grounded = true;
      ha.flying = false;
      ha.attackAnimId = 'none';
      ha.attackPhase = 'none';
      ha.introShot = 0;
      ha.dramaticBeat = 0;
      if (playerGroupRef.current) {
        playerGroupRef.current.visible = true;
        playerGroupRef.current.position.set(
          s.victoryPoseAnchorX,
          s.victoryPoseAnchorY,
          s.victoryPoseAnchorZ,
        );
        playerGroupRef.current.rotation.y = s.victoryPoseYaw;
      }
      if (victoryStageVfxRef.current) {
        const vp = VICTORY_POSE_PROFILES[s.heroId];
        victoryStageVfxRef.current.visible = true;
        victoryStageVfxRef.current.position.set(
          s.victoryPoseAnchorX,
          s.victoryPoseAnchorY,
          s.victoryPoseAnchorZ,
        );
        if (victoryPillarMatRef.current) victoryPillarMatRef.current.color.set(vp.accentColor);
        if (victoryRingMatRef.current) victoryRingMatRef.current.color.set(vp.secondaryColor);
        if (victoryOrbitRingRef.current) {
          victoryOrbitRingRef.current.rotation.z += rawShowcaseDt * 1.4;
        }
      }
      const cf = computeVictoryCameraFrame(
        s.heroId,
        vt,
        s.victoryPoseAnchorX,
        s.victoryPoseAnchorY,
        s.victoryPoseAnchorZ,
        s.victoryPoseYaw,
      );
      camera.position.set(cf.camX, cf.camY, cf.camZ);
      camera.lookAt(cf.lookX, cf.lookY, cf.lookZ);
      const pCam = camera as THREE.PerspectiveCamera;
      if (Math.abs(pCam.fov - cf.fov) > 0.05) {
        pCam.fov = cf.fov;
        pCam.updateProjectionMatrix();
      }
      return;
    } else if (!s.victoryPoseActive && victoryStageVfxRef.current) {
      victoryStageVfxRef.current.visible = false;
      heroAnimRef.current.victoryPoseActive = false;
      partnerAnimRef.current.victoryPoseActive = false;
    }

    if (gameState.status !== 'PLAYING' || isPaused || s.terminated) {
      return;
    }

    const rawDt = Math.min(delta, 0.05);

    // Hit-stop micro-freeze on heavy impacts
    if (s.hitstop > 0) {
      s.hitstop = Math.max(0, s.hitstop - rawDt);
      if (s.shake > 0.01) {
        const mag = s.shake * 0.55;
        camera.position.x += (Math.random() - 0.5) * mag;
        camera.position.y += (Math.random() - 0.5) * mag;
      }
      return;
    }

    const nowSec = state.clock.getElapsedTime();
    beamPool.beginFrame();
    const actions = input.actions;
    const pointer = input.pointer;

    // Ambient Storm Sky Thunder: spawn realistic forked sky lightning bolts when storm flashes!
    skyBoltCdRef.current = Math.max(0, skyBoltCdRef.current - rawDt);
    if (lightningFlashRef.current > 0.78 && skyBoltCdRef.current <= 0) {
      skyBoltCdRef.current = 1.6;
      const bAng = Math.random() * Math.PI * 2;
      const bRad = 45 + Math.random() * 55;
      const bx = s.pos.x + Math.cos(bAng) * bRad;
      const bz = s.pos.z + Math.sin(bAng) * bRad;
      lightningPool.spawnBolt(bx, 92, bz, bx + (Math.random() - 0.5) * 14, 14, bz + (Math.random() - 0.5) * 14, '#7dd3fc', 0.22, 0.52, 4.6);
      triggerImpactLight(bx, 38, bz, '#bae6fd', 0.12);
    }

    // Keep shared player position synced for DynamicLighting (±75u shadow frustum) & ProceduralCity (90u shadow cull)!
    sharedPlayerPosRef.current.copy(s.pos);

    // Cycle Graphics Quality (HIGH / MEDIUM / FAST) with Key [O] cleanly!
    const gfxEdge = actions.graphicsToggle && !s.prevGraphicsToggle;
    s.prevGraphicsToggle = actions.graphicsToggle;
    if (gfxEdge) {
      gameAudio.playCrispClick();
      onCycleGraphicsQuality();
    }

    // Throttled React HUD Sync (~10 Hz / every 100ms) across ALL gameplay, intro & replay states!
    const syncHudThrottled = (stepDt: number, force = false) => {
      s.hudSyncTimer += stepDt;
      if (force || s.hudSyncTimer >= 0.1) {
        s.hudSyncTimer = 0;
        onHudSync();
      }
    };

    // Helper: update GPU-Instanced Shockwave Rings cleanly with zero per-ring draw calls!
    const updateInstancedRings = (stepDt: number) => {
      const rMesh = ringInstMeshRef.current;
      if (!rMesh) return;
      let dirty = false;
      for (let i = 0; i < ringsRef.current.length; i++) {
        const r = ringsRef.current[i];
        if (!r.active) continue;
        dirty = true;
        r.life -= stepDt;
        if (r.life <= 0) {
          r.active = false;
          _dummy.position.set(0, -999, 0);
          _dummy.scale.set(0, 0, 0);
          _dummy.updateMatrix();
          rMesh.setMatrixAt(i, _dummy.matrix);
          continue;
        }
        const prog = 1 - r.life / r.maxLife;
        const rad = THREE.MathUtils.lerp(0.8, r.maxRadius, 1 - Math.pow(1 - prog, 2));
        _dummy.position.set(r.x, r.y, r.z);
        _dummy.rotation.set(r.rx, r.ry, 0);
        _dummy.scale.set(rad, rad, 1);
        _dummy.updateMatrix();
        rMesh.setMatrixAt(i, _dummy.matrix);
        _color.set(r.color).multiplyScalar(Math.max(0.12, 1 - prog * 0.85));
        rMesh.setColorAt(i, _color);
      }
      if (dirty) {
        rMesh.instanceMatrix.needsUpdate = true;
        if (rMesh.instanceColor) rMesh.instanceColor.needsUpdate = true;
      }
    };

    // Helper: Fixed Pre-Allocated Pool of 3 Reusable PointLights (Dual Intro Rims + High-Priority Elemental VFX + Closest Active Fire!)
    const updateImpactLightPool = (stepDt: number) => {
      const pool = impactLightPoolRef.current;
      const rim1 = introRimStateRef.current;
      const rim2 = introRim2StateRef.current;
      let fireAssigned = false;
      const nearFire = fireManager.getClosestActiveFire(s.pos.x, s.pos.z);

      for (let li = 0; li < MAX_POOL_LIGHTS; li++) {
        const slot = pool[li];
        const lt = impactLightRefs.current[li];
        if (!lt) continue;

        if (slot.timer > 0) {
          slot.timer = Math.max(0, slot.timer - stepDt);
        }

        if (li === 0 && rim1.intensity > 0.5) {
          lt.position.set(rim1.x, rim1.y, rim1.z);
          lt.color.set(rim1.color);
          lt.intensity = rim1.intensity;
          lt.distance = 48;
        } else if (li === 1 && rim2.intensity > 0.5) {
          lt.position.set(rim2.x, rim2.y, rim2.z);
          lt.color.set(rim2.color);
          lt.intensity = rim2.intensity;
          lt.distance = 48;
        } else if (slot.timer > 0) {
          const ratio = slot.timer / Math.max(0.05, slot.maxTimer);
          lt.position.set(slot.x, slot.y, slot.z);
          lt.color.set(slot.color);
          lt.intensity = Math.min(210, ratio * 210);
          lt.distance = 72;
        } else if (!fireAssigned && nearFire) {
          fireAssigned = true;
          lt.position.set(nearFire.x, nearFire.y, nearFire.z);
          lt.color.set('#ff7a1a');
          lt.intensity = (26 + nearFire.scale * 15) * nearFire.flicker;
          lt.distance = 32 + nearFire.scale * 8;
        } else {
          lt.intensity = 0;
        }
      }
    };

    const updateCollapsingBuildings = (_stepDt: number) => {
      // Shattering collapses immediately burst independent 3D slabs/beams in DestructionManager (zero ground-sinking!)
    };

    // ========================================================================
    // VILLAIN-SIDE CINEMATIC DEFEAT REPLAY (SHOWING THE WINNING VILLAIN'S FINAL BLOW!)
    // Step 1 (0.5s): Knockout Freeze-Frame + "DEFEATED" pulse
    // Step 2 (1.1s): Quick VHS Rewind (3.5x reverse) + "<< REWINDING FINAL BLOW" + tape-rewind SFX
    // Step 3 (3.2s): 0.35x Slow-Mo Replay positioned directly ON THE WINNING VILLAIN'S SIDE,
    //                tracking from the villain's aura & strike outward to the devastating KO impact!
    // ========================================================================
    if (s.defeatReplayPhase !== 'none') {
      s.defeatReplayElapsed += rawDt;
      const skipReplay =
        (actions.confirm && !s.prevSpace) || (touch.taps.jump ?? 0) > 0;
      touch.taps.jump = 0;
      s.prevSpace = actions.confirm;

      let curSnap = replayBuffer.sampleAtNormalized(1.0);
      const applyReplaySnap = (u: number) => {
        const snap = replayBuffer.sampleAtNormalized(u);
        curSnap = snap;
        if (!snap) return;
        s.pos.set(snap.px, snap.py, snap.pz);
        s.rotY = snap.pRotY;
        if (playerGroupRef.current) {
          playerGroupRef.current.visible = true;
          playerGroupRef.current.position.set(snap.px, snap.py, snap.pz);
          playerGroupRef.current.rotation.y = snap.pRotY;
        }
        heroAnimRef.current.speed = snap.pSpeed;
        heroAnimRef.current.attackAnimId = snap.pAtkId;
        heroAnimRef.current.attackPhase = snap.pAtkPhase;
        heroAnimRef.current.attackProgress = snap.pAtkProg;
        heroAnimRef.current.hurtTimer = snap.pHurt;

        if (partnerGroupRef.current) {
          partnerGroupRef.current.visible = snap.partnerActive;
          if (snap.partnerActive) {
            partnerGroupRef.current.position.set(snap.ax, snap.ay, snap.az);
            partnerGroupRef.current.rotation.y = snap.aRotY;
          }
        }
        partnerAnimRef.current.speed = snap.aSpeed;
        partnerAnimRef.current.attackAnimId = snap.aAtkId;
        partnerAnimRef.current.attackPhase = snap.aAtkPhase;
        partnerAnimRef.current.attackProgress = snap.aAtkProg;

        for (let vi = 0; vi < MAX_VILLAINS; vi++) {
          const vs = snap.villains[vi];
          const grp = villainGroupRefs.current[vi];
          const anim = villainAnimRefs.current[vi].current;
          if (!vs || !grp) continue;
          grp.visible = vs.active;
          if (vs.active) {
            grp.position.set(vs.x, vs.y, vs.z);
            grp.rotation.order = 'YXZ';
            grp.rotation.set(vs.rotX, vs.rotY, vs.rotZ);
          }
          anim.speed = vs.speed;
          anim.attackKind = vs.attackKind;
          anim.attackTimer = vs.attackTimer;
          anim.hitFlash = vs.hitFlash;
        }

        if (replayBurstRef.current) {
          replayBurstRef.current.visible = snap.burstActive;
          if (snap.burstActive) {
            replayBurstRef.current.position.set(snap.burstX, snap.burstY, snap.burstZ);
            (replayBurstRef.current.material as THREE.MeshBasicMaterial).color.set(snap.burstColor);
          }
        }
      };

      let replayProg = 0;
      if (s.defeatReplayPhase === 'freeze') {
        replayProg = Math.min(1, s.defeatReplayElapsed / 0.5);
        applyReplaySnap(1.0);
        if (s.defeatReplayElapsed >= 0.5) {
          s.defeatReplayPhase = 'rewind';
          s.defeatReplayElapsed = 0;
          s.defeatReplayAudioFired = false;
        }
      } else if (s.defeatReplayPhase === 'rewind') {
        if (!s.defeatReplayAudioFired) {
          s.defeatReplayAudioFired = true;
          gameAudio.playTapeRewindZip();
        }
        replayProg = Math.min(1, s.defeatReplayElapsed / 1.1);
        const uBack = THREE.MathUtils.lerp(1.0, 0.34, replayProg);
        applyReplaySnap(uBack);
        const rwAng = s.rotY + Math.PI * 0.25 + replayProg * 0.9;
        _vCamDesired.set(
          s.pos.x + Math.sin(rwAng) * 11,
          s.pos.y + 3.4,
          s.pos.z + Math.cos(rwAng) * 11,
        );
        camera.position.lerp(_vCamDesired, Math.min(1, rawDt * 12));
        camera.lookAt(s.pos.x, s.pos.y + 1.4, s.pos.z);
        if (s.defeatReplayElapsed >= 1.1) {
          s.defeatReplayPhase = 'replay';
          s.defeatReplayElapsed = 0;
          s.defeatReplayAudioFired = false;
          gameAudio.playDramaticBassDrop();
        }
      } else {
        // Step 3 (3.2s at 0.35x slow-mo): VILLAIN-SIDE CINEMATIC CAMERA!
        replayProg = Math.min(1, s.defeatReplayElapsed / 3.2);
        const uFwd = THREE.MathUtils.lerp(0.34, 1.0, replayProg);
        applyReplaySnap(uFwd);

        // Locate the winning villain from the snapshot
        const winIdx = s.defeatReplayVillainIdx;
        const wv = curSnap?.villains[winIdx];
        if (wv && wv.active) {
          // Over-the-shoulder / front-quarter low hero-angle ON THE WINNING VILLAIN'S SIDE!
          const vFwdX = -Math.sin(wv.rotY);
          const vFwdZ = -Math.cos(wv.rotY);
          const vRightX = Math.cos(wv.rotY);
          const vRightZ = -Math.sin(wv.rotY);
          const trackBlend = THREE.MathUtils.smoothstep(replayProg, 0.28, 0.85);
          // Start tight beside/behind the villain's glowing shoulder framing their menacing pose -> track outward toward the player KO impact!
          const camX = THREE.MathUtils.lerp(
            wv.x - vFwdX * 4.4 + vRightX * 3.6,
            (wv.x + s.pos.x) * 0.5 + vRightX * 7.8,
            trackBlend,
          );
          const camY = Math.max(
            1.4,
            THREE.MathUtils.lerp(wv.y + 1.8, (wv.y + s.pos.y) * 0.5 + 2.6, trackBlend),
          );
          const camZ = THREE.MathUtils.lerp(
            wv.z - vFwdZ * 4.4 + vRightZ * 3.6,
            (wv.z + s.pos.z) * 0.5 + vRightZ * 7.8,
            trackBlend,
          );
          _vCamDesired.set(camX, camY, camZ);
          camera.position.lerp(_vCamDesired, Math.min(1, rawDt * 10));
          const lookX = THREE.MathUtils.lerp(wv.x + vFwdX * 2.2, s.pos.x, trackBlend);
          const lookY = THREE.MathUtils.lerp(wv.y + 2.3, s.pos.y + 1.4, trackBlend);
          const lookZ = THREE.MathUtils.lerp(wv.z + vFwdZ * 2.2, s.pos.z, trackBlend);
          camera.lookAt(lookX, lookY, lookZ);
          introRimStateRef.current.color = s.defeatReplayAccent;
          introRimStateRef.current.x = wv.x;
          introRimStateRef.current.y = wv.y + 4.0;
          introRimStateRef.current.z = wv.z;
          introRimStateRef.current.intensity = 115;
        } else {
          const orbAng = s.rotY - 0.6 + replayProg * 1.9;
          _vCamDesired.set(
            s.pos.x + Math.sin(orbAng) * 7.2,
            Math.max(1.2, s.pos.y + 1.5),
            s.pos.z + Math.cos(orbAng) * 7.2,
          );
          camera.position.lerp(_vCamDesired, Math.min(1, rawDt * 9));
          camera.lookAt(s.pos.x, s.pos.y + 1.35, s.pos.z);
        }
        if (replayProg > 0.8 && !s.defeatReplayAudioFired) {
          s.defeatReplayAudioFired = true;
          s.shake = 0.65;
          gameAudio.playImpactBassDrop();
        }
      }

      fireManager.update(rawDt * 0.35, camera.position.x, camera.position.z);
      destruction.update(rawDt * 0.35, s.pos.x, s.pos.z, camera.position.x, camera.position.z);
      lightningPool.update(rawDt * 0.35);
      beamPool.endFrame();
      updateImpactLightPool(rawDt);

      const hud = hudTelemetryRef.current;
      hud.defeatReplayPhase = s.defeatReplayPhase;
      hud.defeatReplayProgress = replayProg;
      hud.defeatVillainName = s.defeatReplayVillainName;
      hud.defeatMoveName = s.defeatReplayMoveName;
      hud.defeatAccentColor = s.defeatReplayAccent;
      hud.hp = 0;
      hud.score = s.score;
      syncHudThrottled(rawDt);

      if ((s.defeatReplayPhase === 'replay' && s.defeatReplayElapsed >= 3.2) || skipReplay) {
        s.defeatReplayPhase = 'none';
        s.terminated = true;
        introRimStateRef.current.intensity = 0;
        if (replayBurstRef.current) replayBurstRef.current.visible = false;
        hud.defeatReplayPhase = 'none';
        hud.defeatReplayProgress = 0;
        syncHudThrottled(rawDt, true);
        if (document.pointerLockElement) {
          try {
            document.exitPointerLock();
          } catch {
            // Ignore
          }
        }
        setGameState((prev) => ({...prev, score: s.score, status: 'GAME_OVER'}));
      }
      return;
    }

    // ========================================================================
    // 3.0-SECOND CLOSE-RANGE CINEMATIC VILLAIN SIGNATURE MOVES (2-CUT CHOREOGRAPHY!)
    // - Tight 3.8–5.5u Close-Range Action Tracking Camera showing wincing hurt face & shards whipping past lens!
    // - 10% black cinema letterbox, 30% ambient dim, 6-degree dynamic roll, stretched FOV 74,
    //   and crisp 0.35x slow-motion bursts at exact wall-entry & wall-exit shatter frames!
    // ========================================================================
    if (s.villainSigActive) {
      // Dynamic 0.35x slow-motion bursts right at wall-entry & wall-exit shatter moments!
      const preEl = s.villainSigElapsed;
      const isKairoSig = s.villainSigKind === 'cyberBruiser';
      const isRyujinSig = s.villainSigKind === 'cyberSamurai';
      const isTitanSig = s.villainSigKind === 'titanMech';
      const isVexusSig = s.villainSigKind === 'voidOverlord';
      const isTwoSecSig = isKairoSig || isRyujinSig;
      const inShatterSlowMo = isTwoSecSig
        ? (preEl >= 0.85 && preEl <= 1.05) || (preEl >= 1.4 && preEl <= 1.62)
        : isTitanSig
          ? (preEl >= 1.28 && preEl <= 1.52) || (preEl >= 1.68 && preEl <= 1.94)
          : isVexusSig
            ? (preEl >= 0.9 && preEl <= 1.12) || (preEl >= 1.28 && preEl <= 1.48)
            : (preEl >= 1.32 && preEl <= 1.62) || (preEl >= 1.98 && preEl <= 2.26);
      const sigTimeScale = inShatterSlowMo ? 0.35 : 1.0;
      const sigDt = rawDt * sigTimeScale;
      s.villainSigElapsed += sigDt;
      const el = s.villainSigElapsed;

      const vi = s.villainSigIdx;
      const v = villainsRef.current[vi];
      const vGrp = villainGroupRefs.current[vi];
      const vAnim = villainAnimRefs.current[vi]?.current;
      const kind = s.villainSigKind;
      const bIdx = s.villainSigBuildIdx;
      const targetB = bIdx >= 0 ? CITY_LAYOUT.buildings[bIdx] : null;
      const ax = s.villainSigAnchorX;
      const ayStart = s.villainSigAnchorY;
      const az = s.villainSigAnchorZ;
      const dirX = s.villainSigDirX;
      const dirZ = s.villainSigDirZ;
      const yaw = Math.atan2(-dirX, -dirZ);
      if (vexusCaptureRingRef.current) vexusCaptureRingRef.current.visible = false;
      if (kairoRushLaneRef.current) kairoRushLaneRef.current.visible = false;

      // Dim ambient city light (35% dim = 0.58 for TITAN-X & VEXUS; 30% dim = 0.5 for others) during signature assault
      const sigDimGoal =
        isTitanSig || isVexusSig ? (el < 1.95 ? 0.58 : 0) : el < 2.65 ? 0.5 : 0;
      ultDimRef.current = THREE.MathUtils.lerp(ultDimRef.current, sigDimGoal, Math.min(1, rawDt * 7));
      s.shake = Math.max(0, s.shake - rawDt * 2.5);
      s.impactFlash = Math.max(0, s.impactFlash - rawDt * 3.0);

      // Compute target building entry wall, hollow interior & far exit wall cleanly!
      const bX = targetB ? targetB.x : ax + dirX * 22;
      const bZ = targetB ? targetB.z : az + dirZ * 22;
      const bW = targetB ? targetB.w : 26;
      const bH = targetB ? getEffectiveBuildingHeight(bIdx) : 44;
      const toBX = bX - ax;
      const toBZ = bZ - az;
      const toBLen = Math.hypot(toBX, toBZ) || 1;
      const bDirX = toBX / toBLen;
      const bDirZ = toBZ / toBLen;
      const bSideX = -bDirZ;
      const bSideZ = bDirX;

      let camRollTarget = 0;
      let targetSigFov = 58;

      if (kind === 'cyberBruiser') {
        // KAIRO — "RIOT WALL-BREAKER" (2.0s Close-Range 2-Cut Sequence: Cut 1 0.7s + Cut 2 1.3s!):
        // Cut 1 (0.0–0.7s): Tight 4.2u close-up of Kairo's blazing red visor inches from player skimming them across wet asphalt in orange-red sparks & puddle spray!
        // Cut 2 (0.7–2.0s): Kairo spins & hurls player straight INTO and THROUGH ground floor of nearest skyscraper (4.2u chase, 6° roll, 0.35x slow-mo burst on entry/exit wall shatter) into jumpable/re-breakable slabs!
        camera.up.set(0, 1, 0);
        const entryX = bX - bDirX * (bW * 0.52);
        const entryZ = bZ - bDirZ * (bW * 0.52);
        const exitX = THREE.MathUtils.clamp(bX + bDirX * (bW * 0.62 + 10), -162, 162);
        const exitZ = THREE.MathUtils.clamp(bZ + bDirZ * (bW * 0.62 + 10), -162, 162);

        if (el < 0.7) {
          const p1 = el / 0.7;
          const curX = THREE.MathUtils.lerp(ax, entryX - bDirX * 6, p1);
          const curZ = THREE.MathUtils.lerp(az, entryZ - bDirZ * 6, p1);
          const fy = getGroundHeight(curX, curZ);
          if (v) {
            v.x = curX - bDirX * 1.35;
            v.y = fy;
            v.z = curZ - bDirZ * 1.35;
            v.rotY = Math.atan2(bDirX, bDirZ) + Math.PI;
          }
          s.pos.set(curX, fy + 0.35, curZ);
          s.rotY = Math.atan2(-bDirX, -bDirZ) + Math.PI;
          if (Math.random() < 0.88) {
            destruction.spawnEmbers(curX, fy + 0.25, curZ, 5, '#ff4500', 26);
            destruction.spawnSkidMark(curX, curZ, yaw, 3.8);
            spawnRing(curX, fy + 0.12, curZ, 3.2, '#e2e8f0', 0.24);
          }
          targetSigFov = 54;
          _vCamDesired.set(
            curX + bDirX * 3.3 + bSideX * 2.5,
            fy + 1.4,
            curZ + bDirZ * 3.3 + bSideZ * 2.5,
          );
          camera.position.lerp(_vCamDesired, Math.min(1, rawDt * 16));
          camera.lookAt(curX, fy + 1.5, curZ);
        } else {
          const p2 = Math.min(1, (el - 0.7) / 1.3);
          const throwX = THREE.MathUtils.lerp(entryX - bDirX * 6, exitX, Math.min(1, p2 * 1.24));
          const throwZ = THREE.MathUtils.lerp(entryZ - bDirZ * 6, exitZ, Math.min(1, p2 * 1.24));
          const throwY = Math.max(getGroundHeight(throwX, throwZ) + 0.4, 2.8 + Math.sin(p2 * Math.PI) * 2.4);
          s.pos.set(throwX, throwY, throwZ);
          s.rotY += 12 * sigDt;
          if (p2 >= 0.14 && s.villainSigBeatFired < 1) {
            s.villainSigBeatFired = 1;
            s.shake = 1.45;
            s.impactFlash = 0.85;
            triggerImpactFrame(0.085, false);
            gameAudio.playWallCrunch();
            gameAudio.playCraterRumble(1.3);
            if (targetB) {
              applyBuildingDamage(bIdx, 42, entryX, 4.2, entryZ, -bDirX, -bDirZ, 6.8);
            }
            spawnMultiRingShockwave(entryX, 4.2, entryZ, 15, '#ff1e3c');
            impactText.spawn('KRACK!', entryX, 6.0, entryZ, 6.0);
          }
          if (p2 >= 0.56 && s.villainSigBeatFired < 2) {
            s.villainSigBeatFired = 2;
            s.shake = 1.55;
            s.impactFlash = 0.88;
            triggerImpactFrame(0.09, false);
            gameAudio.playWallCrunch();
            gameAudio.playCraterRumble(1.4);
            if (targetB) {
              applyBuildingDamage(bIdx, 42, bX + bDirX * bW * 0.5, 4.0, bZ + bDirZ * bW * 0.5, bDirX, bDirZ, 7.2);
            }
            debrisPhysics.spawnSolidSlabs(exitX, 3.2, exitZ, 6, bDirX, bDirZ, 11, '#64748b', destruction);
            destruction.spawnRoadCrater(exitX, exitZ, 6.2, 'fieryCrater', 12);
            spawnMultiRingShockwave(exitX, 2.2, exitZ, 18, '#ff1e3c');
            impactText.spawn('SMASH!', exitX, 5.2, exitZ, 6.4);
          }
          targetSigFov = 74;
          camRollTarget = 0.105; // 6-degree roll
          _vCamDesired.set(
            throwX + bDirX * 3.2 + bSideX * 2.7,
            Math.max(1.5, throwY + 0.85),
            throwZ + bDirZ * 3.2 + bSideZ * 2.7,
          );
          camera.position.lerp(_vCamDesired, Math.min(1, rawDt * 15));
          camera.lookAt(throwX, throwY + 1.0, throwZ);
        }
      } else if (kind === 'cyberSamurai') {
        // RYUJIN — "CRIMSON TOWER CLEAVE" (2.0s Close-Range 2-Cut Sequence: Cut 1 0.7s + Cut 2 1.3s!):
        // Cut 1 (0.0–0.7s): Crimson fog swirls across 4.2u close camera; RYUJIN's glowing oni mask materializes point-blank delivering a rising katana strike from player's exact Y altitude alongside the glass skyscraper!
        // Cut 2 (0.7–2.0s): RYUJIN flash-steps beside airborne player leaving blazing red trails & kicks them diagonally STRAIGHT THROUGH two upper structural floors (6° roll, 0.35x shatter slow-mo) raining glass, steel girders & jumpable concrete slabs!
        camera.up.set(0, 1, 0);
        const startY = Math.max(1.4, ayStart);
        const upperY1 = Math.max(startY + 5.0, Math.min(Math.max(15, bH * 0.56), 36));
        const upperY2 = Math.max(upperY1 + 7.5, Math.min(Math.max(24, bH * 0.78), 48));
        const wallX = bX - bDirX * (bW * 0.52 + 1.4);
        const wallZ = bZ - bDirZ * (bW * 0.52 + 1.4);
        if (el < 0.7) {
          const p1 = el / 0.7;
          const curY = THREE.MathUtils.lerp(startY, upperY1, p1);
          s.pos.set(
            THREE.MathUtils.lerp(ax, wallX, Math.min(1, p1 * 1.2)),
            curY,
            THREE.MathUtils.lerp(az, wallZ, Math.min(1, p1 * 1.2)),
          );
          s.rotY = Math.atan2(-bDirX, -bDirZ) + Math.PI;
          if (v) {
            v.x = s.pos.x - bDirX * 1.65;
            v.y = Math.max(0.5, curY - 0.35);
            v.z = s.pos.z - bDirZ * 1.65;
            v.rotY = Math.atan2(bDirX, bDirZ) + Math.PI;
          }
          if (Math.random() < 0.88) {
            destruction.spawnDustCloud(s.pos.x, curY + 0.8, s.pos.z, 2, 1.9, '#991b1b');
            spawnSlash(s.pos.x, curY + 1.1, s.pos.z, 0, 7, 0, yaw, 0.25, nowSec * 14, 6.2, '#ff1e4d', 0.22);
            spawnSparks(s.pos.x, curY + 1.1, s.pos.z, 6, '#ff1744', 34, 2.8);
          }
          targetSigFov = 54;
          _vCamDesired.set(
            s.pos.x + bDirX * 3.0 + bSideX * 2.9,
            curY + 1.25,
            s.pos.z + bDirZ * 3.0 + bSideZ * 2.9,
          );
          camera.position.lerp(_vCamDesired, Math.min(1, rawDt * 16));
          camera.lookAt(s.pos.x, curY + 1.35, s.pos.z);
        } else {
          const p2 = Math.min(1, (el - 0.7) / 1.3);
          const farX = THREE.MathUtils.clamp(bX + bDirX * (bW * 0.65 + 14), -162, 162);
          const farZ = THREE.MathUtils.clamp(bZ + bDirZ * (bW * 0.65 + 14), -162, 162);
          const px = THREE.MathUtils.lerp(wallX, farX, p2);
          const pz = THREE.MathUtils.lerp(wallZ, farZ, p2);
          const py =
            p2 < 0.54
              ? THREE.MathUtils.lerp(upperY1, upperY2, p2 / 0.54)
              : THREE.MathUtils.lerp(upperY2, getGroundHeight(farX, farZ) + 0.3, Math.pow((p2 - 0.54) / 0.46, 1.8));
          s.pos.set(px, py, pz);
          s.rotY += 14 * sigDt;
          if (v && p2 < 0.26) {
            v.x = wallX - bDirX * 1.4;
            v.y = upperY1 - 0.2;
            v.z = wallZ - bDirZ * 1.4;
            v.rotY = Math.atan2(bDirX, bDirZ) + Math.PI;
          }
          if (p2 >= 0.12 && s.villainSigBeatFired < 1) {
            s.villainSigBeatFired = 1;
            s.shake = 1.48;
            s.impactFlash = 0.85;
            triggerImpactFrame(0.085, false);
            gameAudio.playSwordClash();
            gameAudio.playWallCrunch();
            if (targetB) {
              applyBuildingDamage(bIdx, 36, wallX, upperY1, wallZ, -bDirX, -bDirZ, 6.8);
              applyBuildingDamage(bIdx, 36, bX, upperY2, bZ, bDirX, bDirZ, 6.8);
            }
            spawnMultiRingShockwave(bX, upperY1, bZ, 20, '#e11d48');
            impactText.spawn('SLASH!', bX, upperY2 + 2, bZ, 6.5);
          }
          if (p2 >= 0.54 && s.villainSigBeatFired < 2) {
            s.villainSigBeatFired = 2;
            triggerImpactFrame(0.085, false);
            gameAudio.playWallCrunch();
            debrisPhysics.spawnSolidSlabs(farX, upperY2 * 0.5, farZ, 6, bDirX, bDirZ, 10, '#2b4766', destruction);
            spawnMultiRingShockwave(farX, upperY2 * 0.8, farZ, 18, '#ff1e4d');
          }
          if (p2 >= 0.9 && s.villainSigBeatFired < 3) {
            s.villainSigBeatFired = 3;
            destruction.spawnRoadCrater(farX, farZ, 6.4, 'fieryCrater', 12);
          }
          targetSigFov = 74;
          camRollTarget = -0.105; // 6-degree roll
          _vCamDesired.set(
            px + bDirX * 3.1 + bSideX * 2.9,
            Math.max(1.8, py + 1.0),
            pz + bDirZ * 3.1 + bSideZ * 2.9,
          );
          camera.position.lerp(_vCamDesired, Math.min(1, rawDt * 15));
          camera.lookAt(px, py + 1.0, pz);
        }
      } else if (kind === 'titanMech') {
        // TITAN-X — "SKY-GRAB METEOR THROW" (2.3s Close-Range 2-Cut Sequence: Cut 1 0.9s + Cut 2 1.4s!):
        // Cut 1 (0.0–0.9s): Tight 4.5u close-up clamping player inside TITAN-X's massive armored fist rocketing 50 units into rainy night sky with roaring purple back-thruster flames!
        // Cut 2 (0.9–2.3s): Pivots mid-air as camera orbits overhead & hurls player straight downward like a meteor (6° roll, FOV 74, 0.35x shatter slow-mo) through skyscraper roof & 3 structural floors OR into a massive smoking 3D road pit!
        camera.up.set(0, 1, 0);
        const startY = Math.max(1.2, ayStart);
        const apexY = startY + 50;
        if (el < 0.9) {
          const p1 = el / 0.9;
          const riseY = THREE.MathUtils.lerp(startY, apexY, 1 - Math.pow(1 - p1, 2.1));
          if (v) {
            v.x = ax;
            v.y = riseY;
            v.z = az;
            v.rotY = yaw + p1 * 1.35;
          }
          const vYawNow = v ? v.rotY : yaw;
          s.pos.set(
            ax - Math.sin(vYawNow) * 2.35,
            riseY + 3.2,
            az - Math.cos(vYawNow) * 2.35,
          );
          s.rotY = vYawNow + Math.PI;
          if (Math.random() < 0.9) {
            destruction.spawnEmbers(ax, riseY + 1.0, az, 6, '#b026ff', 30);
            destruction.spawnDustCloud(ax, riseY + 0.5, az, 2, 1.85, '#f8fafc');
          }
          if (s.villainSigBeatFired < 1) {
            s.villainSigBeatFired = 1;
            gameAudio.playMechHydraulicRoar();
            gameAudio.playAwakeningRoar();
            triggerImpactLight(ax, riseY + 2.4, az, '#a855f7', 0.95);
          }
          targetSigFov = 56;
          const orbA = yaw + p1 * 1.75;
          _vCamDesired.set(
            s.pos.x + Math.sin(orbA) * 4.5,
            s.pos.y + 0.45,
            s.pos.z + Math.cos(orbA) * 4.5,
          );
          camera.position.lerp(_vCamDesired, Math.min(1, rawDt * 16));
          camera.lookAt(s.pos.x, s.pos.y + 0.5, s.pos.z);
        } else {
          const p2 = Math.min(1, (el - 0.9) / 1.4);
          const fallT = Math.min(1, p2 / 0.66);
          const slamX = targetB && Math.hypot(bX - ax, bZ - az) < 46 ? bX : ax;
          const slamZ = targetB && Math.hypot(bX - ax, bZ - az) < 46 ? bZ : az;
          const hitTower = Boolean(targetB && slamX === bX);
          const slamTargetY = hitTower ? 3.0 : getGroundHeight(slamX, slamZ);
          const curX = THREE.MathUtils.lerp(ax, slamX, fallT);
          const curY = THREE.MathUtils.lerp(apexY, slamTargetY, fallT * fallT);
          const curZ = THREE.MathUtils.lerp(az, slamZ, fallT);
          s.pos.set(curX, curY, curZ);
          s.rotY += 15 * sigDt;
          if (v) {
            // Hold TITAN-X high in overhead throwing pose during initial hurl, then descend cleanly!
            const vDrop = Math.max(0, (p2 - 0.28) / 0.72);
            v.y = THREE.MathUtils.lerp(apexY, getGroundHeight(v.x, v.z), vDrop * vDrop);
          }
          if (fallT < 1 && Math.random() < 0.9) {
            destruction.spawnEmbers(curX, curY + 1.5, curZ, 6, '#f97316', 34);
            spawnSparks(curX, curY + 1.2, curZ, 4, '#c084fc', 32, 2.8);
          }
          // Punch vertically through skyscraper rooftop & 3 structural floors bursting concrete slabs & steel girders!
          if (hitTower && curY <= bH && s.villainSigBeatFired < 2) {
            s.villainSigBeatFired = 2;
            triggerImpactFrame(0.085, true);
            gameAudio.playWallCrunch();
            applyBuildingDamage(bIdx, 30, slamX, bH - 2, slamZ, -bDirX, -bDirZ, 7.4);
            applyBuildingDamage(bIdx, 30, slamX, bH * 0.72, slamZ, bDirX, bDirZ, 7.4);
            applyBuildingDamage(bIdx, 30, slamX, bH * 0.44, slamZ, -bDirX, -bDirZ, 7.4);
            debrisPhysics.spawnSolidSlabs(slamX, Math.max(6, bH * 0.5), slamZ, 6, bDirX, bDirZ, 12, '#64748b', destruction);
          }
          if (fallT >= 1 && s.villainSigBeatFired < 3) {
            s.villainSigBeatFired = 3;
            s.shake = 1.65;
            s.impactFlash = 0.94;
            triggerImpactFrame(0.105, true);
            gameAudio.playDramaticBassDrop();
            gameAudio.playCraterRumble(1.55);
            triggerImpactLight(slamX, slamTargetY + 3.5, slamZ, '#b026ff', 0.95);
            if (hitTower) {
              applyBuildingDamage(bIdx, 120, slamX, 6, slamZ, -bDirX, -bDirZ, 8.4);
            } else {
              // Massive smoking 3D road pit surrounded by upturned jumpable asphalt slabs!
              destruction.spawnRoadCrater(slamX, slamZ, 11.4, 'fieryCrater', 22, true);
              debrisPhysics.spawnSolidSlabs(slamX, 2.6, slamZ, 8, dirX, dirZ, 11, '#475569', destruction);
              fireManager.spawnFire(slamX, 0.3, slamZ, 2.6);
            }
            spawnMultiRingShockwave(slamX, slamTargetY + 1.5, slamZ, 34, '#b026ff');
            impactText.spawn('BOOM!', slamX, slamTargetY + 6.0, slamZ, 7.4);
          }
          targetSigFov = 74;
          camRollTarget = 0.105; // 6-degree roll
          if (p2 < 0.18 && v) {
            // Brief overhead pivot framing TITAN-X hurling hero downward!
            _vCamDesired.set(
              v.x + bSideX * 5.2 + bDirX * 2.8,
              v.y + 4.4,
              v.z + bSideZ * 5.2 + bDirZ * 2.8,
            );
            camera.position.lerp(_vCamDesired, Math.min(1, rawDt * 16));
            camera.lookAt(curX, curY + 0.8, curZ);
          } else {
            _vCamDesired.set(
              curX + bSideX * 4.5 - bDirX * 2.4,
              Math.max(2.2, curY + 2.2),
              curZ + bSideZ * 4.5 - bDirZ * 2.4,
            );
            camera.position.lerp(_vCamDesired, Math.min(1, rawDt * 16));
            camera.lookAt(curX, curY + 0.8, curZ);
          }
        }
      } else {
        // VEXUS — "VOID GRAVITY PINBALL" (2.2s Close-Range 2-Cut Sequence: Cut 1 0.7s + Cut 2 1.5s!):
        // Cut 1 (0.0–0.7s): Tight 4.4u close-up as crackling violet energy rings cinch around player, hoisting them 30 units into rainy night sky while VEXUS floats upright & unbothered in background!
        // Cut 2 (0.7–2.2s): Sideways hand flick flings player STRAIGHT THROUGH upper glass-and-steel structural floors of nearest skyscraper (4.4u chase, 6° roll, FOV 74, 0.35x slow-mo on entry/exit wall shatter) -> VEXUS warps directly ahead on far side & presses open palm downward spiking player into deep glowing violet 3D road pit!
        camera.up.set(0, 1, 0);
        const startY = Math.max(1.5, ayStart);
        const liftY = Math.min(48, Math.max(30, startY + 24));
        const farX = THREE.MathUtils.clamp(bX + bDirX * (bW * 0.65 + 11), -160, 160);
        const farZ = THREE.MathUtils.clamp(bZ + bDirZ * (bW * 0.65 + 11), -160, 160);
        const tierHitY = Math.min(liftY, Math.max(12, bH * 0.6));

        if (el < 0.7) {
          const p1 = el / 0.7;
          const ease1 = 1 - Math.pow(1 - p1, 2);
          s.pos.set(ax, THREE.MathUtils.lerp(startY, liftY, ease1), az);
          s.rotY = Math.atan2(-bDirX, -bDirZ) + Math.PI;
          if (v) {
            v.x = ax - bDirX * 8.5;
            v.y = THREE.MathUtils.lerp(Math.max(5.5, startY + 2), liftY + 2.2, ease1);
            v.z = az - bDirZ * 8.5;
            v.rotY = Math.atan2(bDirX, bDirZ) + Math.PI;
            v.rotX = 0;
            v.rotZ = 0;
          }
          if (Math.random() < 0.85) {
            spawnRing(s.pos.x, s.pos.y + 1.2, s.pos.z, 3.6, '#d946ef', 0.22);
            spawnSparks(s.pos.x, s.pos.y + 1.2, s.pos.z, 3, '#c084fc', 22, 1.8);
          }
          targetSigFov = 54;
          _vCamDesired.set(
            s.pos.x + bDirX * 3.6 + bSideX * 2.5,
            s.pos.y + 0.95,
            s.pos.z + bDirZ * 3.6 + bSideZ * 2.5,
          );
          camera.position.lerp(_vCamDesired, Math.min(1, rawDt * 16));
          camera.lookAt(s.pos.x, s.pos.y + 1.15, s.pos.z);
        } else if (el < 1.55) {
          const p2 = (el - 0.7) / 0.85;
          const curX = THREE.MathUtils.lerp(ax, farX, p2);
          const curZ = THREE.MathUtils.lerp(az, farZ, p2);
          s.pos.set(curX, tierHitY, curZ);
          s.rotY += 15 * sigDt;
          if (p2 >= 0.24 && s.villainSigBeatFired < 1) {
            s.villainSigBeatFired = 1;
            s.shake = 1.4;
            triggerImpactFrame(0.085, true);
            gameAudio.playWallCrunch();
            triggerImpactLight(bX, tierHitY, bZ, '#d946ef', 0.7);
            if (targetB) {
              applyBuildingDamage(bIdx, 50, bX - bDirX * bW * 0.48, tierHitY, bZ - bDirZ * bW * 0.48, -bDirX, -bDirZ, 7.2);
            }
            spawnMultiRingShockwave(bX, tierHitY, bZ, 18, '#c084fc');
            impactText.spawn('KRACK!', bX, tierHitY + 2.5, bZ, 6.2);
          }
          if (p2 >= 0.7 && s.villainSigBeatFired < 2) {
            s.villainSigBeatFired = 2;
            triggerImpactFrame(0.085, true);
            gameAudio.playWallCrunch();
            if (targetB) {
              applyBuildingDamage(bIdx, 38, bX + bDirX * bW * 0.48, tierHitY, bZ + bDirZ * bW * 0.48, bDirX, bDirZ, 7.2);
            }
            debrisPhysics.spawnSolidSlabs(farX, tierHitY * 0.6, farZ, 7, bDirX, bDirZ, 11, '#2b4766', destruction);
            // VEXUS immediately warps directly ahead on the far side!
            gameAudio.playTeleportChirp();
            spawnRing(farX + bDirX * 2.6, tierHitY + 2.5, farZ + bDirZ * 2.6, 5.5, '#d946ef', 0.32);
          }
          if (v && p2 >= 0.7) {
            v.x = farX + bDirX * 2.6;
            v.y = tierHitY + 2.8;
            v.z = farZ + bDirZ * 2.6;
            v.rotY = Math.atan2(-bDirX, -bDirZ) + Math.PI;
            v.rotX = 0;
            v.rotZ = 0;
          }
          targetSigFov = 74;
          camRollTarget = -0.105; // 6-degree roll
          _vCamDesired.set(
            curX + bDirX * 3.2 + bSideX * 3.0,
            tierHitY + 0.95,
            curZ + bDirZ * 3.2 + bSideZ * 3.0,
          );
          camera.position.lerp(_vCamDesired, Math.min(1, rawDt * 16));
          camera.lookAt(curX, tierHitY + 0.85, curZ);
        } else {
          const p3 = Math.min(1, (el - 1.55) / 0.65);
          const spikeT = Math.min(1, p3 / 0.45);
          const fy = getGroundHeight(farX, farZ);
          const curY = THREE.MathUtils.lerp(tierHitY, fy, spikeT * spikeT);
          s.pos.set(farX, curY, farZ);
          if (v) {
            v.x = farX + bDirX * 2.6;
            v.y = tierHitY + 2.8;
            v.z = farZ + bDirZ * 2.6;
            v.rotY = Math.atan2(-bDirX, -bDirZ) + Math.PI;
            v.rotX = 0;
            v.rotZ = 0;
          }
          if (spikeT >= 1 && s.villainSigBeatFired < 3) {
            s.villainSigBeatFired = 3;
            s.shake = 1.65;
            s.impactFlash = 0.92;
            triggerImpactFrame(0.105, true);
            gameAudio.playLightningStrike();
            gameAudio.playDramaticBassDrop();
            triggerImpactLight(farX, fy + 3.5, farZ, '#d946ef', 0.95);
            destruction.spawnRoadCrater(farX, farZ, 11.2, 'voidCrater', 20, true);
            fireManager.spawnFire(farX, fy + 0.3, farZ, 2.3);
            spawnMultiRingShockwave(farX, fy + 1.5, farZ, 34, '#c084fc');
            impactText.spawn('ZAP!', farX, fy + 6.0, farZ, 7.2);
          }
          targetSigFov = 72;
          camRollTarget = 0.105; // 6-degree roll
          _vCamDesired.set(
            farX + bSideX * 4.4 - bDirX * 2.2,
            Math.max(1.8, curY + 2.0),
            farZ + bSideZ * 4.4 - bDirZ * 2.2,
          );
          camera.position.lerp(_vCamDesired, Math.min(1, rawDt * 15));
          camera.lookAt(farX, curY + 1.15, farZ);
        }
      }

      // Apply Stretched Close-Range FOV (74°) & 6-Degree Dynamic Roll!
      s.fovCurrent = THREE.MathUtils.lerp(s.fovCurrent, targetSigFov, Math.min(1, rawDt * 14));
      if (camera instanceof THREE.PerspectiveCamera) {
        camera.fov = s.fovCurrent;
        camera.updateProjectionMatrix();
      }
      if (Math.abs(camRollTarget) > 0.001) {
        camera.rotateZ(camRollTarget);
      }
      if (s.shake > 0.01) {
        const mag = s.shake * 0.55;
        camera.position.x += (Math.random() - 0.5) * mag;
        camera.position.y += (Math.random() - 0.5) * mag;
      }

      if (playerGroupRef.current) {
        playerGroupRef.current.position.copy(s.pos);
        playerGroupRef.current.rotation.y = s.rotY;
      }
      if (v && vGrp) {
        vGrp.visible = true;
        vGrp.position.set(v.x, v.y, v.z);
        vGrp.rotation.y = v.rotY;
      }
      if (vAnim) {
        vAnim.attackKind =
          kind === 'cyberSamurai'
            ? el < 0.7
              ? 'swing1'
              : 'kick'
            : kind === 'titanMech'
              ? el < 0.9
                ? 'slam'
                : 'throw'
              : kind === 'voidOverlord'
                ? el < 0.7
                  ? 'slam'
                  : 'palmSpike'
                : 'slam';
        vAnim.attackTimer = 0.4;
        vAnim.thrusterLunge = false;
        vAnim.titanSkyGrabHold = kind === 'titanMech' && el < 0.9;
        vAnim.vexusCaptureHold = false;
      }
      heroAnimRef.current.hurtTimer = 0.48;
      updateImpactLightPool(rawDt);
      destruction.update(sigDt, s.pos.x, s.pos.z, camera.position.x, camera.position.z);
      lightningPool.update(sigDt);
      beamPool.endFrame();
      debrisPhysics.update(sigDt, destruction);
      fireManager.update(sigDt, camera.position.x, camera.position.z);
      impactText.update(rawDt);

      // Record signature cinematic snapshots into ReplayBuffer so Villain-Side Defeat Replay captures the full throw!
      if (replayBuffer.shouldSample(rawDt)) {
        const snap = replayBuffer.acquireWriteSlot();
        snap.time = nowSec;
        snap.px = s.pos.x;
        snap.py = s.pos.y;
        snap.pz = s.pos.z;
        snap.pRotY = s.rotY;
        snap.pSpeed = 20;
        snap.pAtkId = 'none';
        snap.pAtkPhase = 'none';
        snap.pAtkProg = 0;
        snap.pHurt = 0.45;
        snap.partnerActive = s.partnerActive;
        snap.ax = s.partnerPos.x;
        snap.ay = s.partnerPos.y;
        snap.az = s.partnerPos.z;
        snap.aRotY = s.partnerRotY;
        snap.aSpeed = 0;
        snap.aAtkId = 'none';
        snap.aAtkPhase = 'none';
        snap.aAtkProg = 0;
        snap.burstActive = s.impactFlash > 0.2;
        snap.burstX = s.pos.x;
        snap.burstY = s.pos.y + 1.2;
        snap.burstZ = s.pos.z;
        snap.burstColor = s.villainSigAccent;
        snap.attackerIdx = vi;
        snap.attackerName = v ? v.name : 'VILLAIN';
        snap.attackerMoveName = s.villainSigTitle;
        snap.attackerAccent = s.villainSigAccent;
        for (let oi = 0; oi < MAX_VILLAINS; oi++) {
          const ov = villainsRef.current[oi];
          const ova = villainAnimRefs.current[oi].current;
          const sv = snap.villains[oi];
          sv.active = ov.active && ov.hp > 0;
          sv.x = ov.x;
          sv.y = ov.y;
          sv.z = ov.z;
          sv.rotX = ov.rotX;
          sv.rotY = ov.rotY;
          sv.rotZ = ov.rotZ;
          sv.speed = ova.speed;
          sv.attackKind = ova.attackKind;
          sv.attackTimer = ova.attackTimer;
          sv.hitFlash = ova.hitFlash;
        }
      }

      const hud = hudTelemetryRef.current;
      hud.villainSigActive = true;
      hud.villainSigTitle = s.villainSigTitle;
      hud.villainSigSub = s.villainSigSub;
      hud.villainSigAccent = s.villainSigAccent;
      hud.villainSigWarnTimer = 0;
      hud.impactFlash = s.impactFlash;
      syncHudThrottled(rawDt);

      const sigEndDur = isTwoSecSig ? 2.0 : isTitanSig ? 2.3 : isVexusSig ? 2.2 : 3.0;
      if (el >= sigEndDur) {
        s.villainSigActive = false;
        s.villainSigLungeActive = false;
        // Enforce 14s global squad grab cooldown & 6s post-cinematic grab immunity!
        s.villainSigCd = Math.max(s.villainSigCd, 14.0);
        s.postGrabImmunityTimer = 6.0;
        if (vAnim) {
          vAnim.thrusterLunge = false;
          vAnim.titanSkyGrabHold = false;
        }
        ultDimRef.current = 0;
        s.fovCurrent = 62;
        if (camera instanceof THREE.PerspectiveCamera) {
          camera.fov = 62;
          camera.updateProjectionMatrix();
        }
        const finalDmg = Math.round((32 + waveNumber * 4) * getConfig('enemyDamageScale') * (assistOnRef.current ? 0.72 : 1.0));
        s.lastDamagerIdx = vi;
        s.lastDamagerName = v ? v.name : 'VILLAIN';
        s.lastDamagerMove = s.villainSigTitle;
        s.lastDamagerAccent = s.villainSigAccent;
        s.hp = Math.max(0, s.hp - finalDmg);
        s.damageIFrames = 0.8;
        s.hitFlash = 0.75;
        s.vel.set(0, 6, 0);
        hud.villainSigActive = false;
        hud.hp = Math.ceil(s.hp);
        onHudSync();
      }
      return;
    }

    // ========================================================================
    // 6.0-SECOND, 4-SHOT TAG-TEAM DUO HERO INTRO CUTSCENE (Skippable with [SPACE]!)
    // - BOTH selected Heroes (P1 Main Hero AND P2 Partner Ally) appear live in 3D together!
    // - 12% letterbox bars, 35% ambient dim, TWO pooled coloured rim PointLights behind the duo
    // - Shot 1 (0.0–1.7s): P1 Signature Origin Arrival (x = -1.6)
    // - Shot 2 (1.7–3.3s): Smooth whip-pan right as P2 arrives dynamically (x = +1.6)
    // - Shot 3 (3.3–5.0s): Wide front-quarter orbital push-in (FOV 46) + simultaneous focus beats + Dual Title Card (`[P1] × [P2] / TAG-TEAM VANGUARD`)
    // - Shot 4 (5.0–6.0s): P2 ready nod & aura-trailed upward/backward launch to rooftop standby -> smooth camera glide behind P1 -> Wave 1 begins!
    // ========================================================================
    if (s.introActive) {
      s.introElapsed += rawDt;
      const el = s.introElapsed;
      const anchorX = 0;
      const anchorZ = 26;
      const anchorY = getGroundHeight(anchorX, anchorZ);

      // Keep villains & nameplates hidden during Duo Hero Entrance
      for (let vi = 0; vi < MAX_VILLAINS; vi++) {
        const grp = villainGroupRefs.current[vi];
        if (grp) grp.visible = false;
        villainPlateRefs.current[vi].current.visible = false;
      }
      partnerPlateRef.current.visible = false;
      playerPlateRef.current.visible = false;
      if (introMistRef.current) introMistRef.current.visible = false;
      if (grappleMeshRef.current) grappleMeshRef.current.visible = false;
      if (dramaticClonesGroupRef.current) dramaticClonesGroupRef.current.visible = false;
      freezeBubbleRadiusRef.current = 0;

      // Press [SPACE] or tap Jump/Skip anytime to skip cleanly into Wave 1!
      const skipPressed =
        (actions.confirm && !s.prevSpace) || (touch.taps.jump ?? 0) > 0;
      touch.taps.jump = 0;
      s.prevSpace = actions.confirm;

      if (el >= 3.3 && !s.introTitleChimeFired) {
        s.introTitleChimeFired = true;
        gameAudio.playIntroTitleChime();
      }

      const dState = duoIntroStateRef.current;
      const res = updateDuoIntroCutscene(
        el,
        rawDt,
        nowSec,
        s.heroId,
        s.partnerId,
        heroAnimRef.current,
        partnerAnimRef.current,
        dState,
        camera as THREE.PerspectiveCamera,
        {
          getGroundHeight,
          spawnRing,
          spawnSparks,
          setRimLight: (slotIdx, x, y, z, color, intensity) => {
            const ref = slotIdx === 0 ? introRimStateRef.current : introRim2StateRef.current;
            ref.x = x;
            ref.y = y;
            ref.z = z;
            ref.color = color;
            ref.intensity = intensity;
          },
          setFrozenRainVisible: (vis, cx, cy, cz, releasing, relT) => {
            freezeBubbleRadiusRef.current = vis && !releasing ? 4.6 : 0;
            if (!introFrozenRainRef.current) return;
            introFrozenRainRef.current.visible = vis;
            if (!vis) return;
            for (let i = 0; i < frozenDropSeeds.length; i++) {
              const fd = frozenDropSeeds[i];
              const dy = fd.y - (releasing ? relT * relT * 24 : 0);
              if (dy < 0.08) {
                _dummy.position.set(0, -999, 0);
                _dummy.scale.set(0.001, 0.001, 0.001);
              } else {
                _dummy.position.set(
                  cx + fd.x,
                  cy + dy + (!releasing ? Math.sin(nowSec * 1.5 + fd.phase) * 0.015 : 0),
                  cz + fd.z,
                );
                _dummy.rotation.set(0, 0, 0);
                _dummy.scale.set(0.052, releasing ? 0.34 : 0.085, 0.052);
              }
              _dummy.updateMatrix();
              introFrozenRainRef.current.setMatrixAt(i, _dummy.matrix);
            }
            introFrozenRainRef.current.instanceMatrix.needsUpdate = true;
          },
          setOrbitPebblesVisible: (vis, cx, cy, cz, rotY) => {
            if (!introOrbitPebblesRef.current) return;
            introOrbitPebblesRef.current.visible = vis;
            if (!vis) return;
            introOrbitPebblesRef.current.position.set(cx, cy, cz);
            introOrbitPebblesRef.current.rotation.y = rotY;
            introOrbitPebblesRef.current.scale.set(1, 1, 1);
          },
          setCometVisible: (vis, x, y, z, _col, rotY) => {
            if (!introCometRef.current) return;
            introCometRef.current.visible = vis;
            if (!vis) return;
            introCometRef.current.position.set(x, y, z);
            introCometRef.current.rotation.set(0, rotY, 0);
            introCometRef.current.scale.set(1.15, 2.2, 1.15);
          },
          destruction,
          lightningPool,
        },
        s.partnerActive,
      );

      ultDimRef.current = THREE.MathUtils.lerp(ultDimRef.current, res.ambientDim, Math.min(1, rawDt * 8));
      s.pos.copy(dState.p1Pos);
      s.rotY = dState.p1RotY;
      s.partnerPos.copy(dState.p2Pos);
      s.partnerRotY = dState.p2RotY;

      if (playerGroupRef.current) {
        playerGroupRef.current.visible = true;
        playerGroupRef.current.position.copy(dState.p1Pos);
        playerGroupRef.current.rotation.y = dState.p1RotY;
      }
      if (partnerGroupRef.current) {
        partnerGroupRef.current.visible = dState.p2Visible;
        partnerGroupRef.current.position.copy(dState.p2Pos);
        partnerGroupRef.current.rotation.y = dState.p2RotY;
      }

      updateImpactLightPool(rawDt);
      destruction.update(rawDt, s.pos.x, s.pos.z, camera.position.x, camera.position.z);
      lightningPool.update(rawDt);
      beamPool.endFrame();
      updateInstancedRings(rawDt);

      const spMeshIntro = sparkMeshRef.current;
      if (spMeshIntro) {
        for (let i = 0; i < sparksRef.current.length; i++) {
          const sp = sparksRef.current[i];
          if (!sp.active) {
            _dummy.position.set(0, -999, 0);
            _dummy.scale.set(0.001, 0.001, 0.001);
            _dummy.updateMatrix();
            spMeshIntro.setMatrixAt(i, _dummy.matrix);
            continue;
          }
          sp.life -= rawDt;
          if (sp.life <= 0) {
            sp.active = false;
            _dummy.position.set(0, -999, 0);
            _dummy.scale.set(0.001, 0.001, 0.001);
            _dummy.updateMatrix();
            spMeshIntro.setMatrixAt(i, _dummy.matrix);
            continue;
          }
          sp.x += sp.dx * sp.speed * rawDt;
          sp.y += sp.dy * sp.speed * rawDt;
          sp.z += sp.dz * sp.speed * rawDt;
          const ratio = sp.life / sp.maxLife;
          _dummy.position.set(sp.x, sp.y, sp.z);
          _vA.set(sp.dx, sp.dy, sp.dz).normalize();
          _quatA.setFromUnitVectors(_upVec, _vA);
          _dummy.quaternion.copy(_quatA);
          _dummy.scale.set(0.28 * ratio, sp.len * ratio, 1);
          _dummy.updateMatrix();
          spMeshIntro.setMatrixAt(i, _dummy.matrix);
          _color.set(sp.color);
          spMeshIntro.setColorAt(i, _color);
        }
        spMeshIntro.instanceMatrix.needsUpdate = true;
        if (spMeshIntro.instanceColor) spMeshIntro.instanceColor.needsUpdate = true;
      }

      const hud = hudTelemetryRef.current;
      hud.introActive = true;
      hud.introElapsed = el;
      hud.introLetterboxPct = res.letterboxPct;
      hud.introTitleVisible = res.titleVisible;
      hud.heroId = s.heroId;
      hud.partnerId = s.partnerId;
      hud.impactFlash = s.impactFlash;
      syncHudThrottled(rawDt);

      // Seamless Handoff at 6.0s (or immediate [SPACE] Skip Intro) -> Restore lighting/FOV & launch Wave 1!
      if (res.finished || skipPressed) {
        s.introActive = false;
        ultDimRef.current = 0;
        freezeBubbleRadiusRef.current = 0;
        introRimStateRef.current.intensity = 0;
        introRim2StateRef.current.intensity = 0;
        for (const anim of [heroAnimRef.current, partnerAnimRef.current]) {
          anim.introShot = 0;
          anim.introProgress = 0;
          anim.introTime = 0;
          anim.ultimateGlow = 0;
          anim.eyeGlintTimer = 0;
          anim.speed = 0;
          anim.titanShadowForce = false;
          anim.solarisGoldForce = false;
          anim.kazeTailsForce = false;
          anim.vectorFlexForce = false;
          anim.aetherFlexForce = false;
          anim.kensaiFlexForce = false;
          anim.grounded = true;
          anim.flying = false;
          anim.dashing = false;
        }
        if (introCometRef.current) introCometRef.current.visible = false;
        if (introMistRef.current) introMistRef.current.visible = false;
        if (introOrbitPebblesRef.current) introOrbitPebblesRef.current.visible = false;
        if (introFrozenRainRef.current) introFrozenRainRef.current.visible = false;
        if (grappleMeshRef.current) grappleMeshRef.current.visible = false;

        // Keep BOTH P1 & P2 cleanly anchored at their exact grounded duo positions (zero teleport or re-jump!)
        const p1FinalX = anchorX - 1.6;
        const p1FinalZ = anchorZ;
        const p2FinalX = anchorX + 2.4;
        const p2FinalZ = anchorZ - 0.6;
        s.pos.set(p1FinalX, getGroundHeight(p1FinalX, p1FinalZ), p1FinalZ);
        s.vel.set(0, 0, 0);
        s.rotY = 0;
        s.camYaw = 0;
        s.camPitch = 0.22;
        s.fovCurrent = 62;
        s.partnerPos.set(p2FinalX, getGroundHeight(p2FinalX, p2FinalZ), p2FinalZ);
        s.partnerVel.set(0, 0, 0);
        s.partnerRotY = 0;
        s.partnerGrounded = true;
        camera.up.set(0, 1, 0);
        if (camera instanceof THREE.PerspectiveCamera) {
          camera.fov = 62;
          camera.updateProjectionMatrix();
        }
        if (playerGroupRef.current) {
          playerGroupRef.current.visible = true;
          playerGroupRef.current.position.copy(s.pos);
          playerGroupRef.current.rotation.y = 0;
        }
        if (partnerGroupRef.current) {
          partnerGroupRef.current.visible = s.partnerActive;
          partnerGroupRef.current.position.copy(s.partnerPos);
          partnerGroupRef.current.rotation.y = 0;
        }
        // Launch Wave 1 Royal Villain Entrance!
        s.royalIntroActive = true;
        s.royalIntroElapsed = 0;
        s.royalIntroFired = 0;
        s.royalIntroChimeFired = false;
        s.bossEntranceTimer = 3.2;
        gameAudio.playRoyalArrival();
        hud.introActive = false;
        hud.introLetterboxPct = 0;
        hud.introTitleVisible = false;
        hud.royalIntroActive = true;
        hud.royalIntroTitle = s.royalIntroTitle;
        hud.royalIntroSub = s.royalIntroSub;
        hud.royalIntroAccent = s.royalIntroAccent;
        hud.royalIntroLetterboxPct = 12;
        onHudSync();
      }
      return;
    }

    // ========================================================================
    // 3.2-SECOND HIGH-AURA ROYAL CINEMATIC VILLAIN ENTRANCE (Skippable with [SPACE]!)
    // 12% letterbox, 45% ambient dim + neon rim light, 44° cinema FOV, 0.45x slow-mo
    // peak hold (1.3s), priority Lead Villain front-and-center + flanked squadmates!
    // ========================================================================
    if (s.royalIntroActive) {
      s.royalIntroElapsed += rawDt;
      const el = s.royalIntroElapsed;
      const leadIdx = s.royalIntroLeadIdx;
      const lead = villainsRef.current[leadIdx] ?? villainsRef.current[0];
      const leadKind = s.royalIntroLeadKind;
      const cx = lead ? lead.x : 0;
      const cz = lead ? lead.z : -22;
      const cy = getGroundHeight(cx, cz);

      const skipRoyal =
        (actions.confirm && !s.prevSpace) || (touch.taps.jump ?? 0) > 0;
      touch.taps.jump = 0;
      s.prevSpace = actions.confirm;

      const royalDuration =
        leadKind === 'titanMech' || leadKind === 'voidOverlord' ? 3.4 : 3.2;
      // Peak menacing hold in crisp 0.45x slow-motion for 1.3s (1.1s .. 2.4s)
      const peakSlowMo = el >= 1.1 && el <= 2.4 ? 0.45 : 1.0;
      const fxDt = rawDt * peakSlowMo;
      const handoffStart = royalDuration - 0.6;
      const handoffT = THREE.MathUtils.clamp((el - handoffStart) / 0.6, 0, 1);

      // Sharp energy chime when peak hold begins at 1.1s!
      if (el >= 1.1 && !s.royalIntroChimeFired) {
        s.royalIntroChimeFired = true;
        gameAudio.playIntroTitleChime();
      }

      // Dim ambient city light by 45% (ultDimRef = 0.75 => 0.75 * 0.6 = 45%) & restore in final 0.6s!
      ultDimRef.current = THREE.MathUtils.lerp(
        ultDimRef.current,
        handoffT > 0 ? (1 - handoffT) * 0.75 : 0.75,
        Math.min(1, rawDt * 7),
      );
      const targetRoyalFov = THREE.MathUtils.lerp(44, 62, handoffT);
      s.fovCurrent = THREE.MathUtils.lerp(s.fovCurrent, targetRoyalFov, Math.min(1, rawDt * 11));
      if (camera instanceof THREE.PerspectiveCamera) {
        camera.fov = s.fovCurrent;
        camera.updateProjectionMatrix();
      }

      s.shake = Math.max(0, s.shake - rawDt * 2.5);
      s.impactFlash = Math.max(0, s.impactFlash - rawDt * 3.0);

      // Hide entrance helpers by default each frame
      if (royalDropPodsRef.current) royalDropPodsRef.current.visible = false;
      if (royalCrimsonFogRef.current) royalCrimsonFogRef.current.visible = false;
      if (royalCrimsonBoltRef.current) royalCrimsonBoltRef.current.visible = false;
      if (royalShadowRef.current) royalShadowRef.current.visible = false;
      if (titanDropStreakRef.current) titanDropStreakRef.current.visible = false;
      if (royalPortalRef.current) royalPortalRef.current.visible = false;
      if (introOrbitPebblesRef.current) introOrbitPebblesRef.current.visible = false;
      if (introFrozenRainRef.current) introFrozenRainRef.current.visible = false;
      if (mechLaserWarnLRef.current) mechLaserWarnLRef.current.visible = false;
      if (mechLaserWarnRRef.current) mechLaserWarnRRef.current.visible = false;
      for (let bi = 0; bi < 2; bi++) {
        const bm = lightningBoltRefs.current[bi];
        if (bm) bm.visible = false;
      }

      // Keep Player & Partner visible in ready stance watching the arrival
      if (playerGroupRef.current) {
        playerGroupRef.current.position.copy(s.pos);
        playerGroupRef.current.rotation.y = Math.atan2(-(cx - s.pos.x), -(cz - s.pos.z));
      }
      if (partnerGroupRef.current && s.partnerActive) {
        partnerGroupRef.current.visible = true;
        partnerGroupRef.current.position.copy(s.partnerPos);
        partnerGroupRef.current.rotation.y = Math.atan2(-(cx - s.partnerPos.x), -(cz - s.partnerPos.z));
      }

      const royalLetterbox =
        el < 0.25
          ? THREE.MathUtils.lerp(0, 12, el / 0.25)
          : el > handoffStart
            ? THREE.MathUtils.lerp(12, 0, handoffT)
            : 12;

      // Pose Lead Villain + Flanked Squadmates (standing 6-8u behind Lead in menacing ready poses!)
      for (let vi = 0; vi < MAX_VILLAINS; vi++) {
        const v = villainsRef.current[vi];
        const grp = villainGroupRefs.current[vi];
        const vAnim = villainAnimRefs.current[vi].current;
        if (!v.active || !grp) continue;
        villainPlateRefs.current[vi].current.visible = false;
        vAnim.royalIntroMode = vi === leadIdx ? 'lead' : 'flank';
        vAnim.royalIntroTime = el;
        vAnim.speed = 0;
        const vf = getGroundHeight(v.x, v.z);
        if (vi !== leadIdx) {
          grp.visible = el >= 0.45;
          grp.position.set(
            v.x,
            v.kind === 'voidOverlord'
              ? vf + 5.5
              : v.kind === 'frostSovereign'
                ? vf + 4.8
                : vf,
            v.z,
          );
          grp.rotation.set(0, Math.PI, 0);
        }
      }

      const leadGrp = villainGroupRefs.current[leadIdx];

      if (leadKind === 'cyberBruiser') {
        // KAIRO ("Cyber Enforcer") — 3.2-SECOND ROYAL DROP-POD ENTRY:
        // Keep camera.up.set(0, 1, 0) on ALL 3 shots & align Shot 2 front close-up strictly along KAIRO's true world forward vector!
        // Shot 1 (0.0–1.0s): Red holographic targeting pillar beams down -> heavy angular dark-steel drop-pod slams from sky carving permanent cracked landing imprint & venting red-lit steam!
        // Shot 2 (1.0–2.3s): Drop-pod doors pop outward -> KAIRO stalks slowly through drifting red steam, spins plasma baton once onto right shoulder, tilts head 12° with blinding crimson scanner flare!
        // Shot 3 (2.3–3.2s): Drops baton downward with sharp electric crackle sizzling sparks across wet puddles while flanked squadmates stand ready behind him!
        camera.up.set(0, 1, 0);
        const podSlamT = Math.min(1, el / 0.52);
        const podY = el < 0.52 ? THREE.MathUtils.lerp(cy + 46, cy, podSlamT * podSlamT) : cy;
        if (royalDropPodsRef.current) {
          royalDropPodsRef.current.visible = true;
          const pod0 = royalPodRefs.current[0];
          if (pod0) {
            pod0.visible = true;
            pod0.position.set(cx, podY, cz - 1.4);
          }
          for (let pi = 1; pi < 4; pi++) {
            const pOther = royalPodRefs.current[pi];
            if (pOther) pOther.visible = false;
          }
        }
        // Pop drop-pod doors outward starting at Shot 2 (t = 1.0s)!
        const doorOpenT = THREE.MathUtils.clamp((el - 0.96) / 0.28, 0, 1);
        if (royalPodDoorLRef.current && royalPodDoorRRef.current) {
          royalPodDoorLRef.current.position.x = THREE.MathUtils.lerp(-0.56, -1.55, doorOpenT);
          royalPodDoorLRef.current.rotation.y = -doorOpenT * 0.72;
          royalPodDoorRRef.current.position.x = THREE.MathUtils.lerp(0.56, 1.55, doorOpenT);
          royalPodDoorRRef.current.rotation.y = doorOpenT * 0.72;
        }

        const stepZ =
          el < 1.0
            ? cz - 1.4
            : THREE.MathUtils.lerp(cz - 1.2, cz + 1.8, Math.min(1, (el - 1.0) / 0.85));
        if (leadGrp) {
          leadGrp.visible = el >= 0.95;
          leadGrp.position.set(cx, cy, stepZ);
          leadGrp.rotation.set(0, Math.PI, 0);
        }
        if (royalCrimsonFogRef.current) {
          royalCrimsonFogRef.current.visible = el >= 0.52 && el < 2.85;
          royalCrimsonFogRef.current.position.set(cx, cy + 0.5, cz);
          royalCrimsonFogRef.current.scale.set(11, 1, 11);
        }
        // Shot 1 Pod Impact at 0.52s -> permanent cracked landing imprint + red-lit steam clouds!
        if (el >= 0.52 && s.royalIntroFired < 1) {
          s.royalIntroFired = 1;
          s.shake = 1.35;
          s.impactFlash = 0.65;
          gameAudio.playCraterRumble(1.35);
          gameAudio.playSizzleSteam();
          triggerImpactLight(cx, cy + 3.2, cz, '#ff1e3c', 1.1);
          destruction.spawnRoadCrater(cx, cz - 1.4, 6.2, 'fieryCrater', 12);
          spawnMultiRingShockwave(cx, cy + 0.4, cz - 1.4, 16, '#ff1e3c');
          destruction.spawnDustCloud(cx, cy + 0.9, cz - 1.4, 12, 2.5, '#991b1b');
        }
        // Shot 2 Door Pop + Baton Spin at 1.05s!
        if (el >= 1.05 && s.royalIntroFired < 2) {
          s.royalIntroFired = 2;
          gameAudio.playMechHydraulicRoar();
          gameAudio.playSwordClash();
          triggerImpactLight(cx, cy + 2.4, stepZ + 1.4, '#ff1e3c', 1.2);
          destruction.spawnDustCloud(cx, cy + 1.1, cz, 8, 1.9, '#991b1b');
        }
        // Shot 3 Baton Drop Electric Crackle at 2.3s!
        if (el >= 2.3 && s.royalIntroFired < 3) {
          s.royalIntroFired = 3;
          s.shake = 0.55;
          gameAudio.playSwordClash();
          gameAudio.playSizzleSteam();
          triggerImpactLight(cx, cy + 1.8, stepZ + 1.0, '#ff1e3c', 0.85);
          spawnSparks(cx - 0.6, cy + 0.9, stepZ + 0.8, 18, '#ff1e3c', 32, 2.6);
          spawnRing(cx, cy + 0.14, stepZ + 0.6, 8.5, '#ff2442', 0.42);
        }
        if (el >= 0.52 && Math.random() < 0.72) {
          destruction.spawnDustCloud(cx + (Math.random() - 0.5) * 4, cy + 0.55, stepZ, 1, 1.5, '#991b1b');
          if (el >= 1.0) {
            spawnSparks(cx - 0.7, cy + 1.5, stepZ + 0.4, 2, '#ff1e3c', 14, 1.4);
          }
        }
        // World forward vector for KAIRO facing Math.PI is (+0, 0, +1) -> +Z!
        const kairoFwdX = -Math.sin(Math.PI);
        const kairoFwdZ = -Math.cos(Math.PI);
        if (handoffT <= 0) {
          if (el < 1.0) {
            // Shot 1: Low wide angle tracking targeting pillar & slamming armored drop-pod!
            _vCamDesired.set(cx + 5.8, cy + 2.2, cz + 12.5);
            camera.position.lerp(_vCamDesired, Math.min(1, rawDt * 10));
            camera.lookAt(cx, Math.max(cy + 1.8, podY + 1.6), cz - 1.4);
          } else if (el < 2.3) {
            // Shot 2: Upright front close-up strictly along KAIRO's true world forward vector!
            const p2 = (el - 1.0) / 1.3;
            const frontD = THREE.MathUtils.lerp(6.4, 4.1, p2);
            _vCamDesired.set(
              cx + kairoFwdX * frontD + THREE.MathUtils.lerp(-0.4, 0.35, p2),
              cy + THREE.MathUtils.lerp(1.45, 2.2, p2),
              stepZ + kairoFwdZ * frontD,
            );
            camera.position.lerp(_vCamDesired, Math.min(1, rawDt * 11));
            camera.lookAt(cx, cy + 2.35, stepZ);
          } else {
            // Shot 3: Crisp step-back showing KAIRO dropping baton + flanked squadmates behind!
            const p3 = (el - 2.3) / 0.3;
            _vCamDesired.set(
              cx + THREE.MathUtils.lerp(0.5, 2.2, p3),
              cy + 1.9,
              stepZ + THREE.MathUtils.lerp(4.6, 8.2, p3),
            );
            camera.position.lerp(_vCamDesired, Math.min(1, rawDt * 11));
            camera.lookAt(cx, cy + 1.8, stepZ);
          }
        }
      } else if (leadKind === 'cyberSamurai') {
        // RYUJIN ("Crimson Blade") — 3.2-SECOND CRIMSON LIGHTNING ENTRY:
        // Keep camera.up.set(0, 1, 0) on ALL 3 shots & align Shot 2 front close-up strictly along RYUJIN's true world forward vector!
        // Shot 1 (0.0–1.0s): Dark storm clouds flash hot crimson -> jagged bolt of crimson lightning strikes wet asphalt with thunderclap bursting glowing red mist & sparks!
        // Shot 2 (1.0–2.3s): Pushes smoothly through parting red fog to tight front-quarter close-up -> RYUJIN rises from one-knee crouch drawing glowing crimson katana diagonally across oni mask with crisp SHING! chime!
        // Shot 3 (2.3–3.2s): Flicks katana cleanly to his side sending thin horizontal wave of red embers across wet puddles while squadmates stand behind him!
        camera.up.set(0, 1, 0);
        if (leadGrp) {
          leadGrp.visible = el >= 0.45;
          leadGrp.position.set(cx, cy, cz);
          leadGrp.rotation.set(0, Math.PI, 0);
        }
        if (royalCrimsonBoltRef.current) royalCrimsonBoltRef.current.visible = false;
        if (el >= 0.42 && s.royalIntroFired < 1) {
          s.royalIntroFired = 1;
          lightningFlashRef.current = 1.0;
          s.shake = 1.3;
          s.impactFlash = 0.78;
          lightningPool.spawnBolt(cx, cy + 48, cz, cx, cy + 0.15, cz, '#ff1744', 0.36, 0.52, 3.2);
          gameAudio.playLightningStrike();
          gameAudio.playCraterRumble(1.3);
          triggerImpactLight(cx, cy + 3.5, cz, '#ff1744', 1.2);
          destruction.spawnRoadCrater(cx, cz, 5.8, 'fieryCrater', 10);
          spawnMultiRingShockwave(cx, cy + 0.4, cz, 18, '#ff1744');
          destruction.spawnDustCloud(cx, cy + 0.9, cz, 12, 2.5, '#991b1b');
          spawnSparks(cx, cy + 1.2, cz, 22, '#ff1e4d', 36, 3.0);
        }
        if (el >= 1.35 && s.royalIntroFired < 2) {
          s.royalIntroFired = 2;
          gameAudio.playBladeDrawChime();
          gameAudio.playSwordClash();
          triggerImpactLight(cx, cy + 2.3, cz + 1.2, '#ff1e4d', 1.2);
          spawnSparks(cx, cy + 2.1, cz + 0.6, 16, '#fef08a', 32, 2.6);
        }
        if (el >= 2.3 && s.royalIntroFired < 3) {
          s.royalIntroFired = 3;
          s.shake = 0.58;
          gameAudio.playSwordClash();
          gameAudio.playWindWhooshChime();
          triggerImpactLight(cx, cy + 1.6, cz + 1.0, '#ff1e4d', 0.9);
          spawnRing(cx, cy + 1.15, cz, 19, '#ff1e4d', 0.55);
          destruction.spawnEmbers(cx, cy + 1.1, cz + 0.5, 22, '#ff1744', 34);
          spawnSparks(cx, cy + 1.2, cz + 0.5, 16, '#ff1e4d', 34, 2.8);
        }
        if (royalCrimsonFogRef.current) {
          royalCrimsonFogRef.current.visible = el >= 0.45 && el < 2.85;
          royalCrimsonFogRef.current.position.set(cx, cy + 0.7, cz);
          const sc = 10 + Math.min(1, Math.max(0, el - 0.45) / 1.1) * 14;
          royalCrimsonFogRef.current.scale.set(sc, 1, sc);
          royalCrimsonFogRef.current.rotation.y = nowSec * 1.2;
        }
        if (el >= 0.45 && Math.random() < 0.78) {
          destruction.spawnEmbers(cx, cy + 0.45, cz, 3, '#ff1e4d', 16);
        }
        const ryFwdX = -Math.sin(Math.PI);
        const ryFwdZ = -Math.cos(Math.PI);
        if (handoffT <= 0) {
          if (el < 1.0) {
            _vCamDesired.set(cx + 6.4, cy + 2.4, cz + 13.5);
            camera.position.lerp(_vCamDesired, Math.min(1, rawDt * 10));
            camera.lookAt(cx, cy + (el < 0.45 ? 10 : 2.2), cz);
          } else if (el < 2.3) {
            const p2 = (el - 1.0) / 1.3;
            const frontD = THREE.MathUtils.lerp(6.8, 3.85, p2);
            const sideOff = THREE.MathUtils.lerp(-1.4, 0.75, p2);
            _vCamDesired.set(
              cx + ryFwdX * frontD + sideOff,
              cy + THREE.MathUtils.lerp(1.45, 2.28, p2),
              cz + ryFwdZ * frontD,
            );
            camera.position.lerp(_vCamDesired, Math.min(1, rawDt * 12));
            camera.lookAt(cx, cy + THREE.MathUtils.lerp(1.6, 2.38, p2), cz);
          } else {
            const p3 = (el - 2.3) / 0.3;
            _vCamDesired.set(
              cx + THREE.MathUtils.lerp(0.8, 2.4, p3),
              cy + 2.0,
              cz + THREE.MathUtils.lerp(4.4, 8.6, p3),
            );
            camera.position.lerp(_vCamDesired, Math.min(1, rawDt * 11));
            camera.lookAt(cx, cy + 1.85, cz);
          }
        }
      } else if (leadKind === 'titanMech') {
        // TITAN-X ("Heavy Juggernaut") — 3.4-SECOND 3-SHOT SKY-KNEE CRATER ENTRY:
        // Keep camera.up.set(0, 1, 0) on ALL 3 shots & align Shot 2 push-in strictly along TITAN-X's true world forward vector (+Z)!
        // Shot 1 (0.0–1.0s): Low street-level camera looking up between skyscrapers as glowing purple streak drops straight down -> heavy 3-point knee-and-fist impact carving permanent sunken cracked crater & blasting puddle rings!
        // Shot 2 (1.0–2.4s): Low push-in through billowing concrete dust as TITAN-X rises slowly to full towering height, vents sharp white pressurized steam from back thrusters, folds twin shoulder cannons forward with mechanical clicks & surges purple chest reactor/visor!
        // Shot 3 (2.4–3.4s): Right boot slams down once at t=2.58s cracking asphalt beneath heel while locking visor onto hero, then glides cleanly back to player!
        camera.up.set(0, 1, 0);
        const dropT = Math.min(1, el / 0.52);
        const curY = el < 0.52 ? THREE.MathUtils.lerp(cy + 66, cy, dropT * dropT) : cy;
        if (royalShadowRef.current) {
          royalShadowRef.current.visible = el < 0.62;
          royalShadowRef.current.position.set(cx, cy + 0.09, cz);
          const shSc = 2.8 + dropT * 10.5;
          royalShadowRef.current.scale.set(shSc, shSc, 1);
        }
        if (titanDropStreakRef.current) {
          titanDropStreakRef.current.visible = el < 0.54;
          if (el < 0.54) {
            titanDropStreakRef.current.position.set(cx, curY + 5.5, cz);
            titanDropStreakRef.current.rotation.y = nowSec * 16;
          }
        }
        if (leadGrp) {
          leadGrp.visible = true;
          leadGrp.position.set(cx, curY, cz);
          leadGrp.rotation.set(0, Math.PI, 0);
        }
        // Shot 1 Impact (0.52s): Heavy three-point knee-and-fist impact carving permanent sunken crater + wet puddle blast rings!
        if (dropT >= 1 && s.royalIntroFired < 1) {
          s.royalIntroFired = 1;
          s.shake = 1.55;
          s.impactFlash = 0.75;
          gameAudio.playCraterRumble(1.5);
          gameAudio.playDramaticBassDrop();
          triggerImpactLight(cx, cy + 3.8, cz + 1.5, '#b026ff', 1.4);
          destruction.spawnRoadCrater(cx, cz, 9.2, 'fieryCrater', 18, true);
          spawnMultiRingShockwave(cx, cy + 0.5, cz, 26, '#b026ff');
          spawnRing(cx, cy + 0.16, cz, 22, '#e2e8f0', 0.62);
          destruction.spawnDustCloud(cx, cy + 1.0, cz, 16, 3.0, '#94a3b8');
        }
        // Shot 2 (1.25s): Rising hydraulic roar + twin pressurized white steam plumes venting from back thrusters!
        if (el >= 1.25 && s.royalIntroFired < 2) {
          s.royalIntroFired = 2;
          gameAudio.playMechHydraulicRoar();
          gameAudio.playSizzleSteam();
          triggerImpactLight(cx, cy + 3.8, cz + 2.0, '#d946ef', 1.3);
          destruction.spawnDustCloud(cx - 1.6, cy + 4.4, cz - 1.4, 8, 1.8, '#f8fafc', -2.8, -2.6);
          destruction.spawnDustCloud(cx + 1.6, cy + 4.4, cz - 1.4, 8, 1.8, '#f8fafc', 2.8, -2.6);
        }
        // Shot 2 (1.68s): Mechanical locking clicks as twin shoulder cannons fold smoothly forward into firing alignment!
        if (el >= 1.68 && s.royalIntroFired < 3) {
          s.royalIntroFired = 3;
          gameAudio.playBladeDrawChime();
          gameAudio.playCrispClick();
          spawnSparks(cx - 1.25, cy + 4.6, cz + 0.5, 8, '#e879f9', 20, 1.8);
          spawnSparks(cx + 1.25, cy + 4.6, cz + 0.5, 8, '#e879f9', 20, 1.8);
        }
        // Shot 3 (2.58s): Heavy right-boot stomp crack beneath heel locking glowing purple visor dead onto hero!
        if (el >= 2.58 && s.royalIntroFired < 4) {
          s.royalIntroFired = 4;
          s.shake = 0.72;
          gameAudio.playJumpLandingThud();
          gameAudio.playCraterRumble(0.8);
          triggerImpactLight(cx, cy + 2.0, cz + 1.2, '#b026ff', 0.85);
          destruction.spawnRoadCrater(cx, cz + 0.65, 4.2, 'crater', 8);
          spawnRing(cx, cy + 0.16, cz + 0.65, 11.5, '#b026ff', 0.45);
          destruction.spawnDustCloud(cx, cy + 0.45, cz + 0.65, 6, 1.6, '#94a3b8');
        }
        if (el >= 0.52 && el < 2.6 && Math.random() < 0.7) {
          destruction.spawnDustCloud(cx + (Math.random() - 0.5) * 4.5, cy + 0.7, cz, 1, 1.7, '#94a3b8');
        }
        // World forward vector for TITAN-X facing Math.PI is (+0, 0, +1) -> +Z!
        const tFwdX = -Math.sin(Math.PI);
        const tFwdZ = -Math.cos(Math.PI);
        if (handoffT <= 0) {
          if (el < 1.0) {
            // Shot 1: Low street-level camera looking UP between skyscrapers tracking glowing purple streak into crater impact!
            _vCamDesired.set(cx + 5.8, cy + 1.35, cz + 13.5);
            camera.position.lerp(_vCamDesired, Math.min(1, rawDt * 12));
            camera.lookAt(cx, Math.max(cy + 2.2, curY + 2.2), cz);
          } else if (el < 2.4) {
            // Shot 2: Dramatic low push-in strictly along TITAN-X's true world forward vector (+Z) through rising dust!
            const p2 = (el - 1.0) / 1.4;
            const frontD = THREE.MathUtils.lerp(10.8, 6.4, p2);
            _vCamDesired.set(
              cx + tFwdX * frontD + THREE.MathUtils.lerp(-1.1, 0.45, p2),
              cy + THREE.MathUtils.lerp(1.1, 2.85, p2),
              cz + tFwdZ * frontD,
            );
            camera.position.lerp(_vCamDesired, Math.min(1, rawDt * 11));
            camera.lookAt(cx, cy + THREE.MathUtils.lerp(2.4, 3.85, p2), cz);
          } else {
            // Shot 3: Solid low hero framing capturing right-boot stomp crack & purple visor lock-on!
            const p3 = (el - 2.4) / 0.4;
            _vCamDesired.set(
              cx + THREE.MathUtils.lerp(0.6, 2.4, p3),
              cy + 2.35,
              cz + THREE.MathUtils.lerp(6.8, 10.6, p3),
            );
            camera.position.lerp(_vCamDesired, Math.min(1, rawDt * 11));
            camera.lookAt(cx, cy + 3.2, cz);
          }
        }
      } else if (leadKind === 'stormPhantom' || leadKind === 'magmaBerserker') {
        // VOLTUS (Storm Phantom) & IGNIS (Magma Berserker) — High-Impact Sky Drop Entry!
        camera.up.set(0, 1, 0);
        const isVoltus = leadKind === 'stormPhantom';
        const landT = Math.min(1, el / 0.72);
        const curY = el < 0.72 ? THREE.MathUtils.lerp(cy + 34, cy, landT * landT) : cy;
        if (lead) lead.y = curY;
        if (leadGrp) {
          leadGrp.visible = true;
          leadGrp.position.set(cx, curY, cz);
          leadGrp.rotation.set(0, Math.PI, 0);
        }
        if (el >= 0.72 && s.royalIntroFired < 1) {
          s.royalIntroFired = 1;
          gameAudio.playCraterRumble(1.0);
          if (isVoltus) {
            lightningPool.spawnBolt(cx, cy + 38, cz, cx, cy + 0.5, cz, '#22d3ee', 0.45, 0.52, 2.8);
            spawnRing(cx, cy + 0.35, cz, 14, '#22d3ee', 0.55);
            hitImpact.spawnHitImpact(cx, cy + 1.2, cz, 0, 1, 0, '#22d3ee', 'heavy');
          } else {
            destruction.spawnRoadCrater(cx, cz, 6.2, 'fieryCrater', 10);
            destruction.spawnEmbers(cx, cy + 0.8, cz, 18, '#f97316', 28);
            spawnRing(cx, cy + 0.35, cz, 16, '#f97316', 0.6);
            hitImpact.spawnHitImpact(cx, cy + 1.2, cz, 0, 1, 0, '#f97316', 'heavy');
          }
          s.shake = Math.max(s.shake, 0.55);
        }
        const camDist = el < 1.2 ? 12.5 : THREE.MathUtils.lerp(7.6, 10.2, Math.min(1, (el - 1.2) / 1.8));
        _vCamDesired.set(cx + Math.sin(el * 0.65) * 2.4, cy + 2.6, cz + camDist);
        camera.position.lerp(_vCamDesired, Math.min(1, rawDt * 9));
        camera.lookAt(cx, curY + 2.2, cz);
      } else {
        // VEXUS ("Cosmic Overlord") & KRYOS ("Frost Sovereign") — 3.4-SECOND SKY PORTAL ENTRY:
        // Keep camera.up.set(0, 1, 0) on ALL 3 shots & align Shot 2 front-quarter close-up strictly along VEXUS's true world forward vector (+Z)!
        // Shot 1 (0.0–1.0s): Low street-level camera tilts UP into stormy sky as swirling dark-violet galaxy rift opens 26u above wet intersection, casting deep purple light across skyscrapers while nearby raindrops pause & drift gently upward!
        // Shot 2 (1.0–2.4s): VEXUS descends effortlessly upright out of swirling starfield rift with arms folded & galaxy cape billowing upward; tight front-quarter close-up as glowing violet eyes flare bright & 10 small asphalt pebbles lift slowly off street below!
        // Shot 3 (2.4–3.4s): Effortlessly uncrosses right hand & snaps fingers downward at t=2.55s -> sharp dark-violet energy rings pulse across wet puddles as sky rift closes cleanly behind him & camera returns!
        camera.up.set(0, 1, 0);
        const descT = THREE.MathUtils.clamp((el - 0.85) / 1.35, 0, 1);
        const curY =
          el < 0.85
            ? cy + 26
            : THREE.MathUtils.lerp(cy + 26, cy + 6.0, 1 - Math.pow(1 - descT, 2));
        if (lead) lead.y = curY;
        if (leadGrp) {
          leadGrp.visible = el >= 0.85;
          leadGrp.position.set(cx, curY, cz);
          leadGrp.rotation.set(0, Math.PI, 0);
        }
        // Swirling Dark-Violet Galaxy Rift 26u above wet intersection (closes cleanly in Shot 3!)
        if (royalPortalRef.current) {
          const portalOpen = el < 3.05;
          royalPortalRef.current.visible = portalOpen;
          if (portalOpen) {
            royalPortalRef.current.position.set(cx, cy + 26, cz);
            royalPortalRef.current.rotation.z = nowSec * 2.6;
            const openSc = Math.min(1, el / 0.65);
            const closeSc = el > 2.55 ? Math.max(0, (3.05 - el) / 0.5) : 1;
            const pSc = openSc * closeSc;
            royalPortalRef.current.scale.set(pSc * 12, pSc * 12, 1);
          }
        }
        // Shot 1: Nearby raindrops pause & drift gently UPWARD in zero-gravity rift!
        if (introFrozenRainRef.current) {
          const showUpRain = el < 2.6;
          introFrozenRainRef.current.visible = showUpRain;
          if (showUpRain) {
            for (let i = 0; i < frozenDropSeeds.length; i++) {
              const fd = frozenDropSeeds[i];
              const upLift = (el * 1.4 + fd.phase * 0.4) % 10;
              _dummy.position.set(
                cx + fd.x * 2.6,
                cy + 0.6 + fd.y * 2.0 + upLift,
                cz + fd.z * 2.6,
              );
              _dummy.rotation.set(0, 0, 0);
              _dummy.scale.set(0.055, 0.14, 0.055);
              _dummy.updateMatrix();
              introFrozenRainRef.current.setMatrixAt(i, _dummy.matrix);
            }
            introFrozenRainRef.current.instanceMatrix.needsUpdate = true;
          }
        }
        // Shot 2: 10+ small asphalt pebbles lifting slowly off the wet street below VEXUS!
        if (introOrbitPebblesRef.current) {
          const showPebs = el >= 1.0 && el < 3.1;
          introOrbitPebblesRef.current.visible = showPebs;
          if (showPebs) {
            const liftP = THREE.MathUtils.clamp((el - 1.0) / 1.5, 0, 1);
            introOrbitPebblesRef.current.position.set(cx, cy + 0.45 + liftP * 3.1, cz);
            introOrbitPebblesRef.current.rotation.y = nowSec * 0.55;
            introOrbitPebblesRef.current.scale.set(2.2, 1.5, 2.2);
          }
        }
        // Shot 1 (0.15s): Rift opens casting deep purple light across skyscrapers!
        if (el >= 0.15 && s.royalIntroFired < 1) {
          s.royalIntroFired = 1;
          gameAudio.playCosmicDomeExpand();
          triggerImpactLight(cx, cy + 22, cz, '#a855f7', 1.4);
          spawnRing(cx, cy + 25.5, cz, 18, '#c084fc', 0.65);
        }
        // Shot 2 (1.25s): VEXUS descends & glowing violet eyes flare bright!
        if (el >= 1.25 && s.royalIntroFired < 2) {
          s.royalIntroFired = 2;
          gameAudio.playAwakeningHum();
          triggerImpactLight(cx, curY + 2.5, cz + 2.2, '#d946ef', 1.3);
        }
        // Shot 3 (2.55s): Effortless downward finger-snap -> sharp dark-violet energy rings across wet puddles!
        if (el >= 2.55 && s.royalIntroFired < 3) {
          s.royalIntroFired = 3;
          s.shake = 0.68;
          s.impactFlash = 0.55;
          gameAudio.playBladeDrawChime();
          gameAudio.playDramaticBassDrop();
          triggerImpactLight(cx, cy + 2.5, cz + 1.5, '#d946ef', 1.0);
          spawnMultiRingShockwave(cx, cy + 0.18, cz, 26, '#a855f7');
          spawnRing(cx, cy + 0.14, cz, 19, '#e879f9', 0.52);
          spawnSparks(cx, cy + 0.5, cz, 18, '#d946ef', 28, 2.4);
        }
        // World forward vector for VEXUS facing Math.PI is (0, 0, +1) -> +Z!
        const vxFwdX = -Math.sin(Math.PI);
        const vxFwdZ = -Math.cos(Math.PI);
        if (handoffT <= 0) {
          if (el < 1.0) {
            // Shot 1: Low street-level camera tilts UP into stormy sky framing the 26u dark-violet galaxy rift!
            _vCamDesired.set(cx + 4.8, cy + 1.3, cz + 14.5);
            camera.position.lerp(_vCamDesired, Math.min(1, rawDt * 10));
            camera.lookAt(cx, cy + 23.5, cz);
          } else if (el < 2.4) {
            // Shot 2: Sweeps smoothly into tight front-quarter close-up strictly along VEXUS's true world forward vector (+Z)!
            const p2 = (el - 1.0) / 1.4;
            const frontD = THREE.MathUtils.lerp(9.5, 4.9, p2);
            const quarterOff = THREE.MathUtils.lerp(-2.2, 1.35, p2);
            _vCamDesired.set(
              cx + vxFwdX * frontD + quarterOff,
              curY + THREE.MathUtils.lerp(0.6, 2.45, p2),
              cz + vxFwdZ * frontD,
            );
            camera.position.lerp(_vCamDesired, Math.min(1, rawDt * 12));
            camera.lookAt(cx, curY + 2.35, cz);
          } else {
            // Shot 3: Pulls gracefully to frame finger-snap & pulsing violet puddle rings below!
            const p3 = (el - 2.4) / 0.4;
            _vCamDesired.set(
              cx + THREE.MathUtils.lerp(1.4, 3.6, p3),
              curY + THREE.MathUtils.lerp(1.6, 0.2, p3),
              cz + THREE.MathUtils.lerp(5.8, 12.2, p3),
            );
            camera.position.lerp(_vCamDesired, Math.min(1, rawDt * 11));
            camera.lookAt(cx, curY + 1.2, cz);
          }
        }
      }

      // Smoothly glide camera swiftly back behind Player Hero during final 0.6s!
      if (handoffT > 0) {
        const pYaw = Math.atan2(-(cx - s.pos.x), -(cz - s.pos.z));
        const bCamX = s.pos.x + Math.sin(pYaw) * 6.2 + Math.cos(pYaw) * 0.85;
        const bCamZ = s.pos.z + Math.cos(pYaw) * 6.2 - Math.sin(pYaw) * 0.85;
        _vCamDesired.set(bCamX, s.pos.y + 3.4, bCamZ);
        camera.position.lerp(_vCamDesired, Math.min(1, rawDt * 11));
        camera.lookAt(s.pos.x, s.pos.y + 1.85, s.pos.z);
      }

      // Neon Rim PointLight (slot 0 of fixed 3-PointLight pool) behind Lead Villain!
      introRimStateRef.current.color = s.royalIntroAccent;
      introRimStateRef.current.x = cx;
      introRimStateRef.current.y = cy + 5.5;
      introRimStateRef.current.z = cz - 3.8;
      introRimStateRef.current.intensity = (1 - handoffT) * 135;

      if (s.shake > 0.01) {
        const mag = s.shake * 0.55;
        camera.position.x += (Math.random() - 0.5) * mag;
        camera.position.y += (Math.random() - 0.5) * mag;
      }

      updateImpactLightPool(rawDt);
      destruction.update(fxDt, cx, cz, camera.position.x, camera.position.z);
      lightningPool.update(rawDt);
      hitImpact.update(fxDt, camera);
      beamPool.endFrame();

      // Update GPU-instanced rings & sparks during Royal Villain Entrance
      updateInstancedRings(fxDt);
      const spMeshRoy = sparkMeshRef.current;
      if (spMeshRoy) {
        for (let i = 0; i < sparksRef.current.length; i++) {
          const sp = sparksRef.current[i];
          if (!sp.active) {
            _dummy.position.set(0, -999, 0);
            _dummy.scale.set(0.001, 0.001, 0.001);
            _dummy.updateMatrix();
            spMeshRoy.setMatrixAt(i, _dummy.matrix);
            continue;
          }
          sp.life -= fxDt;
          if (sp.life <= 0) {
            sp.active = false;
            _dummy.position.set(0, -999, 0);
            _dummy.scale.set(0.001, 0.001, 0.001);
            _dummy.updateMatrix();
            spMeshRoy.setMatrixAt(i, _dummy.matrix);
            continue;
          }
          sp.x += sp.dx * sp.speed * fxDt;
          sp.y += sp.dy * sp.speed * fxDt;
          sp.z += sp.dz * sp.speed * fxDt;
          const ratio = sp.life / sp.maxLife;
          _dummy.position.set(sp.x, sp.y, sp.z);
          _vA.set(sp.dx, sp.dy, sp.dz).normalize();
          _quatA.setFromUnitVectors(_upVec, _vA);
          _dummy.quaternion.copy(_quatA);
          _dummy.scale.set(0.11 * ratio, sp.len * ratio, 0.11 * ratio);
          _dummy.updateMatrix();
          spMeshRoy.setMatrixAt(i, _dummy.matrix);
          _color.set(sp.color);
          spMeshRoy.setColorAt(i, _color);
        }
        spMeshRoy.instanceMatrix.needsUpdate = true;
        if (spMeshRoy.instanceColor) spMeshRoy.instanceColor.needsUpdate = true;
      }

      const hud = hudTelemetryRef.current;
      hud.royalIntroActive = true;
      hud.royalIntroTitle = s.royalIntroTitle;
      hud.royalIntroSub = s.royalIntroSub;
      hud.royalIntroAccent = s.royalIntroAccent;
      hud.royalIntroLetterboxPct = royalLetterbox;
      hud.impactFlash = s.impactFlash;
      syncHudThrottled(rawDt);

      if (el >= royalDuration || skipRoyal) {
        s.royalIntroActive = false;
        s.bossEntranceTimer = 0;
        ultDimRef.current = 0;
        introRimStateRef.current.intensity = 0;
        if (introOrbitPebblesRef.current) introOrbitPebblesRef.current.visible = false;
        if (introFrozenRainRef.current) introFrozenRainRef.current.visible = false;
        if (royalDropPodsRef.current) royalDropPodsRef.current.visible = false;
        if (royalCrimsonFogRef.current) royalCrimsonFogRef.current.visible = false;
        if (royalCrimsonBoltRef.current) royalCrimsonBoltRef.current.visible = false;
        if (royalShadowRef.current) royalShadowRef.current.visible = false;
        if (titanDropStreakRef.current) titanDropStreakRef.current.visible = false;
        if (royalPortalRef.current) royalPortalRef.current.visible = false;
        if (mechLaserWarnLRef.current) {
          mechLaserWarnLRef.current.visible = false;
          (mechLaserWarnLRef.current.material as THREE.MeshBasicMaterial).color.set('#ff1e42');
        }
        if (mechLaserWarnRRef.current) {
          mechLaserWarnRRef.current.visible = false;
          (mechLaserWarnRRef.current.material as THREE.MeshBasicMaterial).color.set('#ff1e42');
        }
        for (let bi = 0; bi < 2; bi++) {
          const bm = lightningBoltRefs.current[bi];
          if (bm) bm.visible = false;
        }

        // Clear royalIntroMode & ensure all squad villains are cleanly placed for immediate combat!
        for (let vi = 0; vi < MAX_VILLAINS; vi++) {
          const v = villainsRef.current[vi];
          const grp = villainGroupRefs.current[vi];
          villainAnimRefs.current[vi].current.royalIntroMode = 'none';
          villainAnimRefs.current[vi].current.royalIntroTime = 0;
          if (v.active && grp) {
            const vf = getGroundHeight(v.x, v.z);
            v.y =
              v.kind === 'voidOverlord'
                ? vf + 6.5
                : v.kind === 'frostSovereign'
                  ? vf + 4.8
                  : vf;
            grp.visible = true;
            grp.position.set(v.x, v.y, v.z);
            villainPlateRefs.current[vi].current.visible = true;
          }
        }
        s.camYaw = Math.atan2(-(cx - s.pos.x), -(cz - s.pos.z));
        s.rotY = s.camYaw;
        s.fovCurrent = 62;
        if (camera instanceof THREE.PerspectiveCamera) {
          camera.fov = 62;
          camera.updateProjectionMatrix();
        }
        hud.royalIntroActive = false;
        hud.royalIntroLetterboxPct = 0;
        hud.bossEntranceTimer = 0;
        onHudSync();
      }
      return;
    }

    // ========================================================================
    // 2.8-SECOND DRAMATIC KO FINISHER CINEMATIC (Unique 3-Beat Choreography per Hero!)
    // ========================================================================
    if (s.dramaticKoActive) {
      s.dramaticKoElapsed += rawDt;
      const el = s.dramaticKoElapsed;
      const hero = s.dramaticKoHero;
      const ax = s.dramaticKoAnchorX;
      const ay = s.dramaticKoAnchorY;
      const az = s.dramaticKoAnchorZ;
      const dirX = s.dramaticKoDirX;
      const dirZ = s.dramaticKoDirZ;
      const yaw = s.dramaticKoYaw;
      const sideX = -dirZ;
      const sideZ = dirX;

      s.dramaticKoBwFlash = Math.max(0, s.dramaticKoBwFlash - rawDt);
      s.dramaticKoWhiteFlash = Math.max(0, s.dramaticKoWhiteFlash - rawDt);
      s.impactFlash = Math.max(0, s.impactFlash - rawDt * 3.2);
      s.shake = Math.max(0, s.shake - rawDt * 2.4);

      // Hide normal combat helpers during Dramatic KO
      if (beamGroupRef.current) beamGroupRef.current.visible = false;
      if (coneBlastRef.current) coneBlastRef.current.visible = false;
      if (clashGroupRef.current) clashGroupRef.current.visible = false;
      if (lockReticleRef.current) lockReticleRef.current.visible = false;
      if (vexusCaptureRingRef.current) vexusCaptureRingRef.current.visible = false;
      if (dramaticSphereRef.current) dramaticSphereRef.current.visible = false;
      if (dramaticDownBeamRef.current) dramaticDownBeamRef.current.visible = false;
      if (dramaticClonesGroupRef.current) dramaticClonesGroupRef.current.visible = false;
      if (dramaticWindDomeRef.current) dramaticWindDomeRef.current.visible = false;
      if (dramaticCosmicDomeRef.current) dramaticCosmicDomeRef.current.visible = false;
      if (aetherBlueVortexRef.current) aetherBlueVortexRef.current.visible = false;
      if (kensaiXArcRef.current) kensaiXArcRef.current.visible = false;
      if (dramaticNineLinesRef.current) dramaticNineLinesRef.current.visible = false;
      if (dragonCoilRef.current) dragonCoilRef.current.visible = false;
      if (emeraldTornadoRef.current) emeraldTornadoRef.current.visible = false;
      if (lightningSpearRef.current) lightningSpearRef.current.visible = false;
      if (whiteCloudsRef.current) whiteCloudsRef.current.visible = false;
      if (omniGhostsRef.current) omniGhostsRef.current.visible = false;
      if (koSkyBeamRef.current) koSkyBeamRef.current.visible = false;
      s.dramaticKoEmeraldTint = 0;

      let dTimeScale = 0.32;
      const finVar = s.dramaticKoVariant;

      if (hero === 'titan' && finVar === 2) {
        // TITAN-ZERO FINISHER 2 ("TECTONIC ROAD FLIP!"):
        // Beat 1 (0.8s): Drops low pressing both fists into asphalt lifting 16 glowing tilted road slabs skyward with villain!
        // Beat 2 (0.8s): Camera tilts upward as TITAN-ZERO leaps above the floating tumbling road slabs, cape streaming downward!
        // Beat 3 (1.2s): Vertical overhead strike sending villain & slabs straight down into a deep smoking rubble crater with towering concrete dust clouds!
        if (el < 0.8) {
          const p1 = el / 0.8;
          dTimeScale = 0.32;
          heroAnimRef.current.dramaticBeat = 1;
          heroAnimRef.current.dramaticProgress = p1;
          s.pos.set(ax - dirX * 4.2, ay, az - dirZ * 4.2);
          s.rotY = yaw;
          if (s.dramaticKoBeatFired < 1) {
            s.dramaticKoBeatFired = 1;
            s.shake = 1.35;
            gameAudio.playCraterRumble(1.4);
            gameAudio.playDramaticBassDrop();
            triggerImpactLight(ax, ay + 2.0, az, '#fbbf24', 0.85);
            destruction.spawnRoadCrater(ax, az, 12.5, 'fieryCrater', 16, true);
            // Lift 16 large tilted road slabs skyward using existing pooled DebrisPhysicsManager & DestructionManager!
            debrisPhysics.spawnSolidSlabs(ax, ay + 2.4, az, 8, dirX, dirZ, 6.5, '#64748b', destruction);
            destruction.spawnFlyingRubble(ax, ay + 1.5, az, 16, 36);
            spawnMultiRingShockwave(ax, ay + 0.8, az, 22, '#f97316');
            impactText.spawn('KRACK!', ax, ay + 4.5, az, 6.2);
          }
          s.bossX = ax;
          s.bossY = ay + p1 * 28;
          s.bossZ = az;
          s.bossRotX += 11 * rawDt;
          _vCamDesired.set(ax + sideX * 15 - dirX * 8, ay + 1.8 + p1 * 8, az + sideZ * 15 - dirZ * 8);
          camera.position.lerp(_vCamDesired, Math.min(1, rawDt * 11));
          camera.lookAt(ax, ay + 6 + p1 * 18, az);
        } else if (el < 1.6) {
          const p2 = (el - 0.8) / 0.8;
          dTimeScale = 0.28;
          heroAnimRef.current.dramaticBeat = 2;
          heroAnimRef.current.dramaticProgress = p2;
          heroAnimRef.current.velY = 18;
          const apexY = ay + 34;
          s.pos.set(ax - dirX * 1.8, THREE.MathUtils.lerp(ay + 4, apexY, Math.min(1, p2 * 1.35)), az - dirZ * 1.8);
          s.rotY = yaw;
          s.bossX = ax;
          s.bossY = ay + 27;
          s.bossZ = az;
          // Camera tilts upward from below the floating tumbling slabs toward TITAN-ZERO leaping overhead!
          _vCamDesired.set(ax + sideX * 14 + dirX * 6, ay + 6 + p2 * 14, az + sideZ * 14 + dirZ * 6);
          camera.position.lerp(_vCamDesired, Math.min(1, rawDt * 12));
          camera.lookAt(ax, Math.max(ay + 20, s.pos.y - 2), az);
        } else {
          const p3 = THREE.MathUtils.clamp((el - 1.6) / 1.2, 0, 1);
          dTimeScale = THREE.MathUtils.lerp(0.45, 1.0, p3);
          heroAnimRef.current.dramaticBeat = 3;
          heroAnimRef.current.dramaticProgress = p3;
          heroAnimRef.current.velY = -36;
          const slamT = Math.min(1, p3 / 0.22);
          const curY = THREE.MathUtils.lerp(ay + 28, ay, slamT * slamT);
          s.pos.set(ax - dirX * 2.5, curY + 1.2, az - dirZ * 2.5);
          s.bossX = ax;
          s.bossY = curY;
          s.bossZ = az;
          if (slamT >= 1 && !s.dramaticKoImpactFired) {
            s.dramaticKoImpactFired = true;
            s.dramaticKoBwFlash = 0.14;
            s.hitstop = 0.11;
            s.shake = 1.65;
            gameAudio.playTitanHeavyImpact(1.55);
            gameAudio.playDramaticBassDrop();
            gameAudio.playVictoryFanfare();
            destruction.spawnRoadCrater(ax, az, 13.8, 'fieryCrater', 24, true);
            fireManager.spawnFire(ax, ay + 0.3, az, 2.5);
            fireManager.spawnFire(ax + sideX * 4, ay + 0.3, az + sideZ * 4, 1.9);
            // Towering concrete dust clouds rising from the deep smoking rubble crater!
            for (let dh = 1.5; dh <= 12; dh += 3.5) {
              destruction.spawnDustCloud(ax, ay + dh, az, 5, 3.6, '#cbd5e1');
            }
            spawnMultiRingShockwave(ax, ay + 1.5, az, 36, '#f97316');
            impactText.spawn('SMASH!', ax, ay + 6.0, az, 7.0);
          }
          _vCamDesired.set(ax + sideX * 24 - dirX * 16, ay + 9.5, az + sideZ * 24 - dirZ * 16);
          camera.position.lerp(_vCamDesired, Math.min(1, rawDt * 9));
          camera.lookAt(ax, ay + 3.0, az);
        }
      } else if (hero === 'titan' && finVar === 3) {
        // TITAN-ZERO FINISHER 3 ("OMNI-DIRECTIONAL BLITZ!"):
        // Beat 1 (0.7s): Steps forward and splits into 10 glowing white-and-red afterimage silhouettes surrounding stunned villain!
        // Beat 2 (1.0s): Camera orbits swiftly as all 10 afterimages dash past villain in criss-crossing white air-streaks with rhythmic sub-bass impacts!
        // Beat 3 (1.1s): Real TITAN-ZERO drops from directly above delivering a clean downward strike carving a wide crater & sweeping rain outward!
        if (el < 0.7) {
          const p1 = el / 0.7;
          dTimeScale = 0.25;
          heroAnimRef.current.dramaticBeat = 1;
          heroAnimRef.current.dramaticProgress = p1;
          s.pos.set(ax - dirX * 7.2, ay, az - dirZ * 7.2);
          s.rotY = yaw;
          if (s.dramaticKoBeatFired < 1) {
            s.dramaticKoBeatFired = 1;
            gameAudio.playWindWhooshChime();
          }
          if (omniGhostsRef.current) {
            omniGhostsRef.current.visible = true;
            for (let gi = 0; gi < 10; gi++) {
              const gm = omniGhostItemRefs.current[gi];
              if (!gm) continue;
              const ang = (gi / 10) * Math.PI * 2;
              const rad = THREE.MathUtils.lerp(2.0, 7.2, p1);
              gm.visible = p1 * 12 >= gi;
              gm.position.set(ax + Math.cos(ang) * rad, ay + 0.15, az + Math.sin(ang) * rad);
              gm.rotation.y = Math.atan2(-(ax - gm.position.x), -(az - gm.position.z));
            }
          }
          s.bossX = ax;
          s.bossY = ay;
          s.bossZ = az;
          const camA = yaw + p1 * 0.9;
          _vCamDesired.set(ax + Math.sin(camA) * 14, ay + 4.8, az + Math.cos(camA) * 14);
          camera.position.lerp(_vCamDesired, Math.min(1, rawDt * 12));
          camera.lookAt(ax, ay + 1.8, az);
        } else if (el < 1.7) {
          const p2 = (el - 0.7) / 1.0;
          dTimeScale = 0.3;
          heroAnimRef.current.dramaticBeat = 2;
          heroAnimRef.current.dramaticProgress = p2;
          if (omniGhostsRef.current) {
            omniGhostsRef.current.visible = true;
            for (let gi = 0; gi < 10; gi++) {
              const gm = omniGhostItemRefs.current[gi];
              if (!gm) continue;
              const ang = (gi / 10) * Math.PI * 2 + p2 * 5.8;
              const dashOsc = Math.sin(p2 * 26 + gi * 1.4);
              const rad = 2.6 + Math.abs(dashOsc) * 5.6;
              gm.visible = true;
              gm.position.set(ax + Math.cos(ang) * rad, ay + 0.6 + (gi % 3) * 1.1, az + Math.sin(ang) * rad);
              gm.rotation.y = Math.atan2(-(ax - gm.position.x), -(az - gm.position.z));
            }
          }
          const blitzIdx = Math.min(10, Math.floor(p2 * 10.5) + 1);
          while (s.dramaticKoSlashIdx < blitzIdx) {
            const ang = (s.dramaticKoSlashIdx / 10) * Math.PI * 2;
            s.pos.set(ax + Math.cos(ang) * 4.5, ay + 1.0, az + Math.sin(ang) * 4.5);
            s.rotY = Math.atan2(-(ax - s.pos.x), -(az - s.pos.z));
            gameAudio.playMeleePunch();
            if (s.dramaticKoSlashIdx % 2 === 0) gameAudio.playImpactBassDrop();
            s.shake = Math.max(s.shake, 0.48);
            // Criss-crossing white air-streaks across the villain!
            spawnSlash(ax, ay + 2.0, az, 0, 0, 0, ang, (s.dramaticKoSlashIdx % 2 === 0 ? 0.35 : -0.35), ang * 0.7, 9.5, '#ffffff', 0.24);
            spawnSparks(ax, ay + 2.0, az, 10, s.dramaticKoSlashIdx % 2 === 0 ? '#ffffff' : '#ef4444', 38, 3.2);
            spawnRing(ax, ay + 2.0, az, 9.5, '#ffffff', 0.24, 0, ang);
            s.dramaticKoSlashIdx++;
          }
          s.bossX = ax + Math.sin(nowSec * 45) * 0.4;
          s.bossY = ay + 2.2;
          s.bossZ = az + Math.cos(nowSec * 45) * 0.4;
          const camA = yaw + 0.9 + p2 * 3.6;
          _vCamDesired.set(ax + Math.sin(camA) * 17, ay + 6.5, az + Math.cos(camA) * 17);
          camera.position.lerp(_vCamDesired, Math.min(1, rawDt * 14));
          camera.lookAt(ax, ay + 2.2, az);
        } else {
          const p3 = THREE.MathUtils.clamp((el - 1.7) / 1.1, 0, 1);
          dTimeScale = THREE.MathUtils.lerp(0.4, 1.0, p3);
          heroAnimRef.current.dramaticBeat = 3;
          heroAnimRef.current.dramaticProgress = p3;
          heroAnimRef.current.velY = -36;
          const dropT = Math.min(1, p3 / 0.24);
          s.pos.set(ax - dirX * 1.4, THREE.MathUtils.lerp(ay + 24, ay, dropT * dropT), az - dirZ * 1.4);
          s.rotY = yaw;
          if (dropT >= 1 && !s.dramaticKoImpactFired) {
            s.dramaticKoImpactFired = true;
            s.dramaticKoBwFlash = 0.14;
            s.hitstop = 0.11;
            s.shake = 1.65;
            gameAudio.playTitanHeavyImpact(1.55);
            gameAudio.playDramaticBassDrop();
            gameAudio.playVictoryFanfare();
            triggerRainPart(ax, az, 46, 22, 1.35);
            destruction.spawnRoadCrater(ax, az, 13.5, 'fieryCrater', 22, true);
            fireManager.spawnFire(ax, ay + 0.3, az, 2.3);
            spawnMultiRingShockwave(ax, ay + 1.4, az, 38, '#ffffff');
            impactText.spawn('SMASH!', ax, ay + 6.0, az, 7.0);
          }
          s.bossX = ax;
          s.bossY = ay;
          s.bossZ = az;
          _vCamDesired.set(ax + sideX * 20 - dirX * 14, ay + 7.5, az + sideZ * 20 - dirZ * 14);
          camera.position.lerp(_vCamDesired, Math.min(1, rawDt * 10));
          camera.lookAt(ax, ay + 2.4, az);
        }
      } else if (hero === 'titan') {
        // TITAN-ZERO FINISHER 1 ("APEX STRAIGHT STRIKE!"):
        // Beat 1 (0.7s): Tight close-up on shadowed focused face as wind pulls street pebbles inward toward drawn-back right fist!
        // Beat 2 (0.25s): Stark B&W manga contrast frame with giant stylized red "K.O.!" graphic behind his fist!
        // Beat 3 (1.85s): Releases huge forward shockwave launching villain down a 120-unit sunken road trench & collapsing any skyscraper behind them!
        const startHx = ax - dirX * 7.5;
        const startHz = az - dirZ * 7.5;
        const startHy = getGroundHeight(startHx, startHz);
        if (el < 0.7) {
          const p1 = el / 0.7;
          dTimeScale = 0.3;
          heroAnimRef.current.dramaticBeat = 1;
          heroAnimRef.current.dramaticProgress = p1;
          s.pos.set(startHx, startHy, startHz);
          s.rotY = yaw;
          s.bossX = ax;
          s.bossY = ay;
          s.bossZ = az;
          s.bossRotX = 0;
          s.bossRotZ = 0;
          destruction.pullRubbleInward(startHx, startHz, 26, rawDt);
          if (Math.random() < 0.65) {
            destruction.spawnGravityLiftPebbles(startHx, startHy + 0.2, startHz, 2);
            spawnInwardSwirl(startHx, startHy + 1.3, startHz, 3, '#fef08a', 6.5);
          }
          const zoomD = THREE.MathUtils.lerp(5.0, 2.55, p1);
          _vCamDesired.set(
            startHx + dirX * zoomD + sideX * 0.85,
            startHy + 1.62,
            startHz + dirZ * zoomD + sideZ * 0.85,
          );
          camera.position.lerp(_vCamDesired, Math.min(1, rawDt * 14));
          camera.lookAt(startHx, startHy + 1.62, startHz);
        } else if (el < 0.95) {
          const p2 = (el - 0.7) / 0.25;
          dTimeScale = 0.28;
          heroAnimRef.current.dramaticBeat = 2;
          heroAnimRef.current.dramaticProgress = p2;
          if (s.dramaticKoBeatFired < 2) {
            s.dramaticKoBeatFired = 2;
            // 110ms freeze-frame at exact fist impact + dramatic 140ms B&W manga contrast flash + red "K.O.!" graphic!
            s.hitstop = 0.11;
            s.dramaticKoBwFlash = 0.14;
            s.koGraphicTimer = 0.28;
            s.shake = 1.35;
            gameAudio.playTitanHeavyImpact(1.55);
            gameAudio.playDramaticBassDrop();
            triggerImpactLight(ax, ay + 2.4, az, '#ffffff', 0.45);
            spawnMultiRingShockwave(ax, ay + 1.6, az, 16, '#fef08a');
          }
          const lunge = p2 * 5.2;
          s.pos.set(startHx + dirX * lunge, startHy, startHz + dirZ * lunge);
          s.rotY = yaw;
          _vCamDesired.set(
            s.pos.x - dirX * 2.8 + sideX * 2.3,
            startHy + 1.45,
            s.pos.z - dirZ * 2.8 + sideZ * 2.3,
          );
          camera.position.lerp(_vCamDesired, Math.min(1, rawDt * 18));
          camera.lookAt(ax, ay + 1.9, az);
        } else {
          const p3 = THREE.MathUtils.clamp((el - 0.95) / 1.85, 0, 1);
          dTimeScale = THREE.MathUtils.lerp(0.45, 1.0, p3);
          heroAnimRef.current.dramaticBeat = 3;
          heroAnimRef.current.dramaticProgress = p3;
          if (s.dramaticKoBeatFired < 3) {
            s.dramaticKoBeatFired = 3;
            s.shake = 1.45;
            gameAudio.playCraterRumble(1.5);
            gameAudio.playChiptuneExplosion();
            destruction.spawnRoadCrater(ax, az, 8.5, 'crater', 16);
            impactText.spawn('SMASH!', ax, ay + 3.4, az, 6.2);
          }
          const heroSurge = 5.2 + Math.min(1, p3 * 2.8) * 12;
          s.pos.set(startHx + dirX * heroSurge, startHy, startHz + dirZ * heroSurge);
          s.rotY = yaw;

          // Carve a 120-unit path of cracked road decals & flying 3D asphalt slabs!
          const targetSteps = Math.min(10, Math.floor(p3 * 12) + 1);
          while (s.dramaticKoStepIdx < targetSteps) {
            const stepD = (s.dramaticKoStepIdx + 1) * 12;
            const px = THREE.MathUtils.clamp(ax + dirX * stepD, -172, 172);
            const pz = THREE.MathUtils.clamp(az + dirZ * stepD, -172, 172);
            destruction.spawnScorchTrench(px, pz, yaw, 4.8, 13.5, 'scorchTrench');
            destruction.spawnFlyingRubble(px, 0.5, pz, 7, 22);
            destruction.spawnDustCloud(px, 0.8, pz, 3, 2.2, '#cbd5e1');
            // Collapse any skyscraper directly in the path behind the boss!
            for (let bi = 0; bi < CITY_LAYOUT.buildings.length; bi++) {
              const b = CITY_LAYOUT.buildings[bi];
              const st = BUILDING_STRUCTURES[bi];
              if (!st || st.collapsed || st.collapsing) continue;
              if (Math.hypot(b.x - px, b.z - pz) < Math.max(b.w, b.d) * 0.72 + 12) {
                applyBuildingDamage(bi, 120, b.x, 8, b.z, -dirX, -dirZ, 8.0);
              }
            }
            if (s.dramaticKoStepIdx % 3 === 0) {
              spawnRing(px, 1.4, pz, 11 + s.dramaticKoStepIdx * 1.4, '#fef08a', 0.4, 0, yaw);
              gameAudio.playCraterRumble(0.75);
            }
            s.dramaticKoStepIdx++;
          }

          // Boss tumbles rapidly 120 units down the avenue into a bright dust burst!
          const travel = Math.pow(p3, 0.72) * 120;
          const bx = THREE.MathUtils.clamp(ax + dirX * travel, -172, 172);
          const bz = THREE.MathUtils.clamp(az + dirZ * travel, -172, 172);
          const bf = getGroundHeight(bx, bz);
          s.bossX = bx;
          s.bossZ = bz;
          s.bossY = bf + Math.sin(p3 * Math.PI) * 9.5 + 0.7;
          s.bossRotX += 15 * rawDt;
          s.bossRotZ += 11 * rawDt;

          if (p3 >= 0.82 && !s.dramaticKoImpactFired) {
            s.dramaticKoImpactFired = true;
            s.impactFlash = 0.85;
            gameAudio.playDramaticBassDrop();
            gameAudio.playVictoryFanfare();
            destruction.spawnRoadCrater(bx, bz, 11.5, 'fieryCrater', 18, true);
            fireManager.spawnFire(bx, bf + 0.3, bz, 2.4);
            destruction.spawnDustCloud(bx, 1.8, bz, 16, 4.2, '#f8fafc');
            spawnMultiRingShockwave(bx, bf + 2.0, bz, 28, '#fef08a');
            impactText.spawn('BOOM!', bx, bf + 5.2, bz, 6.8);
          }

          // Dynamic tracking camera sweeping along the shattered 120-unit punch corridor!
          const camDist = THREE.MathUtils.lerp(10, 48, p3);
          _vCamDesired.set(
            ax + dirX * camDist + sideX * 15,
            ay + THREE.MathUtils.lerp(3.5, 11, p3),
            az + dirZ * camDist + sideZ * 15,
          );
          camera.position.lerp(_vCamDesired, Math.min(1, rawDt * 8));
          camera.lookAt(bx, s.bossY + 1.5, bz);
        }
      } else if (hero === 'solaris' && finVar === 2) {
        // SOLARIS FINISHER 2 ("GOLDEN WYRM FIST!"):
        // Beat 1 (0.7s): Tight front-quarter close-up coiling right fist as golden aura condenses into spiraling golden energy coil!
        // Beat 2 (0.9s): Camera tracks tightly as SOLARIS rockets straight through villain inside roaring golden coil tearing through any skyscraper behind them!
        // Beat 3 (1.2s): Towering golden spiral burst of sparks & rings while SOLARIS hovers calmly above settling rubble with right fist raised skyward!
        const startHx = ax - dirX * 18;
        const startHz = az - dirZ * 18;
        const endHx = ax + dirX * 28;
        const endHz = az + dirZ * 28;
        if (el < 0.7) {
          const p1 = el / 0.7;
          dTimeScale = 0.3;
          heroAnimRef.current.dramaticBeat = 1;
          heroAnimRef.current.dramaticProgress = p1;
          s.pos.set(startHx, ay + 1.8, startHz);
          s.rotY = yaw;
          if (dragonCoilRef.current) {
            dragonCoilRef.current.visible = true;
            dragonCoilRef.current.position.set(startHx, ay + 2.2, startHz);
            dragonCoilRef.current.rotation.set(0, yaw, nowSec * 16);
            const sc = 0.8 + p1 * 1.4;
            dragonCoilRef.current.scale.set(sc, sc, sc * 1.8);
          }
          if (s.dramaticKoBeatFired < 1) {
            s.dramaticKoBeatFired = 1;
            gameAudio.playAwakeningRoar();
            triggerImpactLight(startHx, ay + 3.0, startHz, '#fde047', 0.9);
          }
          _vCamDesired.set(startHx + sideX * 4.8 + dirX * 4.6, ay + 2.4, startHz + sideZ * 4.8 + dirZ * 4.6);
          camera.position.lerp(_vCamDesired, Math.min(1, rawDt * 14));
          camera.lookAt(startHx, ay + 2.1, startHz);
        } else if (el < 1.6) {
          const p2 = (el - 0.7) / 0.9;
          dTimeScale = 0.38;
          heroAnimRef.current.dramaticBeat = 2;
          heroAnimRef.current.dramaticProgress = p2;
          const curX = THREE.MathUtils.lerp(startHx, endHx, p2);
          const curZ = THREE.MathUtils.lerp(startHz, endHz, p2);
          s.pos.set(curX, ay + 2.4, curZ);
          s.rotY = yaw;
          if (dragonCoilRef.current) {
            dragonCoilRef.current.visible = true;
            dragonCoilRef.current.position.set(curX, ay + 2.4, curZ);
            dragonCoilRef.current.rotation.set(0, yaw, nowSec * 24);
            dragonCoilRef.current.scale.set(2.5, 2.5, 5.4);
          }
          if (p2 >= 0.36 && !s.dramaticKoImpactFired) {
            s.dramaticKoImpactFired = true;
            s.dramaticKoWhiteFlash = 0.1;
            s.shake = 1.6;
            gameAudio.playDramaticBassDrop();
            gameAudio.playCraterRumble(1.5);
            gameAudio.playVictoryFanfare();
            destruction.spawnRoadCrater(ax, az, 12.5, 'fieryCrater', 20, true);
            fireManager.spawnFire(ax, ay + 0.3, az, 2.6);
            // Tear through any skyscraper directly behind the villain!
            for (let bi = 0; bi < CITY_LAYOUT.buildings.length; bi++) {
              const b = CITY_LAYOUT.buildings[bi];
              const st = BUILDING_STRUCTURES[bi];
              if (!st || st.collapsed || st.collapsing) continue;
              if (Math.hypot(b.x - endHx, b.z - endHz) < Math.max(b.w, b.d) * 0.78 + 18) {
                applyBuildingDamage(bi, 115, b.x, 8, b.z, -dirX, -dirZ, 8.0);
              }
            }
            spawnMultiRingShockwave(ax, ay + 2.0, az, 34, '#fde047');
            spawnSparks(ax, ay + 2.5, az, 36, '#fde047', 48, 4.2);
            impactText.spawn('BOOM!', ax, ay + 5.8, az, 7.0);
          }
          s.bossX = ax + dirX * Math.max(0, (p2 - 0.3) * 38);
          s.bossY = ay + Math.sin(Math.max(0, p2 - 0.3) * Math.PI) * 12 + 1.0;
          s.bossZ = az + dirZ * Math.max(0, (p2 - 0.3) * 38);
          s.bossRotX += 14 * rawDt;
          _vCamDesired.set(curX + sideX * 11 - dirX * 6, ay + 4.4, curZ + sideZ * 11 - dirZ * 6);
          camera.position.lerp(_vCamDesired, Math.min(1, rawDt * 12));
          camera.lookAt(curX, ay + 2.5, curZ);
        } else {
          const p3 = THREE.MathUtils.clamp((el - 1.6) / 1.2, 0, 1);
          dTimeScale = THREE.MathUtils.lerp(0.5, 1.0, p3);
          heroAnimRef.current.dramaticBeat = 3;
          heroAnimRef.current.dramaticProgress = p3;
          // Hovers calmly above settling rubble with right fist raised skyward as golden spiral burst rises!
          s.pos.set(ax, ay + 7.5 + Math.sin(nowSec * 3) * 0.15, az);
          s.rotY = yaw;
          if (Math.random() < 0.75) {
            spawnSparks(ax, ay + 2.0 + p3 * 14, az, 4, '#fde047', 38, 3.6);
            spawnRing(ax, ay + 1.5 + p3 * 12, az, 12 + p3 * 18, '#fef08a', 0.35);
          }
          _vCamDesired.set(ax + sideX * 14 + dirX * 10, ay + 5.5, az + sideZ * 14 + dirZ * 10);
          camera.position.lerp(_vCamDesired, Math.min(1, rawDt * 9));
          camera.lookAt(ax, ay + 8.2, az);
        }
      } else if (hero === 'solaris' && finVar === 3) {
        // SOLARIS FINISHER 3 ("GIANT SKY STAR ORB!"):
        // Beat 1 (0.8s): Rockets 38u above skyscrapers raising both open palms as blue-white light streams rise from buildings!
        // Beat 2 (0.9s): Camera pulls wide showing gigantic luminous 12-unit azure energy sphere casting blue reflections below!
        // Beat 3 (1.1s): Presses palms downward dropping the giant orb -> crisp 110ms white impact frame, shockwave rings & massive crater!
        const hoverY = ay + 38;
        if (el < 0.8) {
          const p1 = el / 0.8;
          dTimeScale = 0.32;
          heroAnimRef.current.dramaticBeat = 1;
          heroAnimRef.current.dramaticProgress = p1;
          s.pos.set(ax, THREE.MathUtils.lerp(ay + 6, hoverY, 1 - Math.pow(1 - p1, 2)), az);
          s.rotY = yaw;
          if (s.dramaticKoBeatFired < 1) {
            s.dramaticKoBeatFired = 1;
            gameAudio.playAwakeningHum();
            triggerImpactLight(ax, hoverY + 6, az, '#38bdf8', 1.8);
          }
          if (dramaticSphereRef.current) {
            dramaticSphereRef.current.visible = true;
            dramaticSphereRef.current.position.set(ax, s.pos.y + 8.5, az);
            const sc = THREE.MathUtils.lerp(1.4, 5.8, p1);
            dramaticSphereRef.current.scale.set(sc, sc, sc);
            dramaticSphereRef.current.rotation.y = nowSec * 8;
          }
          if (Math.random() < 0.9) {
            spawnInwardSwirl(ax, s.pos.y + 8.5, az, 6, '#7dd3fc', 34);
          }
          _vCamDesired.set(ax + sideX * 14 - dirX * 10, s.pos.y - 3, az + sideZ * 14 - dirZ * 10);
          camera.position.lerp(_vCamDesired, Math.min(1, rawDt * 11));
          camera.lookAt(ax, s.pos.y + 5.5, az);
        } else if (el < 1.7) {
          const p2 = (el - 0.8) / 0.9;
          dTimeScale = 0.28;
          heroAnimRef.current.dramaticBeat = 2;
          heroAnimRef.current.dramaticProgress = p2;
          s.pos.set(ax, hoverY, az);
          s.rotY = yaw;
          // Gigantic luminous 12-unit azure energy sphere casting bright blue reflections across wet blocks below!
          triggerImpactLight(ax, ay + 14, az, '#38bdf8', 0.3);
          if (dramaticSphereRef.current) {
            dramaticSphereRef.current.visible = true;
            dramaticSphereRef.current.position.set(ax, hoverY + 10.5, az);
            const sc = THREE.MathUtils.lerp(5.8, 12.0, p2);
            dramaticSphereRef.current.scale.set(sc, sc, sc);
            dramaticSphereRef.current.rotation.y = nowSec * 10;
          }
          if (Math.random() < 0.9) {
            spawnInwardSwirl(ax, hoverY + 10.5, az, 6, '#bae6fd', 36);
          }
          const orbA = yaw + p2 * 1.5;
          _vCamDesired.set(ax + Math.sin(orbA) * 34, hoverY + 4, az + Math.cos(orbA) * 34);
          camera.position.lerp(_vCamDesired, Math.min(1, rawDt * 10));
          camera.lookAt(ax, hoverY + 9.0, az);
        } else {
          const p3 = THREE.MathUtils.clamp((el - 1.7) / 1.1, 0, 1);
          dTimeScale = THREE.MathUtils.lerp(0.45, 1.0, p3);
          heroAnimRef.current.dramaticBeat = 3;
          heroAnimRef.current.dramaticProgress = p3;
          const fallT = Math.min(1, p3 / 0.34);
          const orbY = THREE.MathUtils.lerp(hoverY + 10.5, ay + 2.5, fallT * fallT);
          if (dramaticSphereRef.current) {
            dramaticSphereRef.current.visible = true;
            dramaticSphereRef.current.position.set(ax, orbY, az);
            const sc = fallT < 1 ? 12.0 : 12.0 + (p3 - 0.34) * 24;
            dramaticSphereRef.current.scale.set(sc, sc, sc);
          }
          if (fallT >= 1 && !s.dramaticKoImpactFired) {
            s.dramaticKoImpactFired = true;
            // Crisp 110ms white impact frame + violent shockwave rings + massive smoking crater!
            s.dramaticKoWhiteFlash = 0.11;
            s.shake = 1.65;
            gameAudio.playDramaticBeamBlast();
            gameAudio.playCraterRumble(1.5);
            gameAudio.playVictoryFanfare();
            triggerImpactLight(ax, ay + 12, az, '#38bdf8', 1.1);
            destruction.spawnRoadCrater(ax, az, 14.5, 'fieryCrater', 24, true);
            debrisPhysics.damageSlabsInRadius(ax, ay + 2, az, 26, 90, destruction);
            fireManager.spawnFire(ax, ay + 0.3, az, 2.8);
            fireManager.spawnFire(ax - sideX * 5, ay + 0.3, az - sideZ * 5, 2.0);
            spawnMultiRingShockwave(ax, ay + 2.0, az, 42, '#38bdf8');
            impactText.spawn('BOOM!', ax, ay + 7.0, az, 7.4);
          }
          _vCamDesired.set(ax + sideX * 34 - dirX * 18, ay + 14, az + sideZ * 34 - dirZ * 18);
          camera.position.lerp(_vCamDesired, Math.min(1, rawDt * 9));
          camera.lookAt(ax, orbY, az);
        }
      } else if (hero === 'solaris') {
        // SOLARIS FINISHER 1 ("SOLAR HYPERBEAM!"): Beat 1 (0.6s) -> Beat 2 (0.8s) -> Beat 3 (1.4s)
        const hoverY = ay + 25;
        if (el < 0.6) {
          const p1 = el / 0.6;
          dTimeScale = 0.32;
          heroAnimRef.current.dramaticBeat = 1;
          heroAnimRef.current.dramaticProgress = p1;
          if (s.dramaticKoBeatFired < 1) {
            s.dramaticKoBeatFired = 1;
            s.impactFlash = 0.65;
            gameAudio.playTeleportChirp();
            spawnRing(s.pos.x, s.pos.y + 1.4, s.pos.z, 7.5, '#34d399', 0.35);
            spawnRing(ax, hoverY + 1.2, az, 9.0, '#fde047', 0.42);
          }
          s.pos.set(ax, hoverY, az);
          s.rotY = yaw;
          s.bossX = ax;
          s.bossY = ay;
          s.bossZ = az;
          _vCamDesired.set(
            ax + sideX * 10 - dirX * 8,
            ay + THREE.MathUtils.lerp(4.0, 17.5, p1),
            az + sideZ * 10 - dirZ * 8,
          );
          camera.position.lerp(_vCamDesired, Math.min(1, rawDt * 12));
          camera.lookAt(ax, hoverY + 1.2, az);
        } else if (el < 1.4) {
          const p2 = (el - 0.6) / 0.8;
          dTimeScale = 0.3;
          heroAnimRef.current.dramaticBeat = 2;
          heroAnimRef.current.dramaticProgress = p2;
          if (s.dramaticKoBeatFired < 2) {
            s.dramaticKoBeatFired = 2;
            gameAudio.playAwakeningHum();
          }
          s.pos.set(ax, hoverY, az);
          s.rotY = yaw;
          if (dramaticSphereRef.current) {
            dramaticSphereRef.current.visible = true;
            dramaticSphereRef.current.position.set(ax, hoverY - 0.8, az);
            const sc = THREE.MathUtils.lerp(0.65, 4.3, p2) + Math.sin(nowSec * 42) * 0.18;
            dramaticSphereRef.current.scale.set(sc, sc, sc);
            dramaticSphereRef.current.rotation.y = nowSec * 12;
            dramaticSphereRef.current.rotation.x = nowSec * 7;
          }
          if (Math.random() < 0.78) {
            destruction.spawnGravityLiftPebbles(ax, ay + 0.25, az, 3);
            spawnInwardSwirl(ax, hoverY - 0.6, az, 4, '#7dd3fc', 7.5);
          }
          const orbAng = yaw + p2 * Math.PI * 0.92;
          const orbR = THREE.MathUtils.lerp(9.5, 6.8, p2);
          _vCamDesired.set(
            ax + Math.sin(orbAng) * orbR,
            hoverY - 2.5 + p2 * 5.2,
            az + Math.cos(orbAng) * orbR,
          );
          camera.position.lerp(_vCamDesired, Math.min(1, rawDt * 12));
          camera.lookAt(ax, hoverY + 0.4, az);
        } else {
          const p3 = THREE.MathUtils.clamp((el - 1.4) / 1.4, 0, 1);
          dTimeScale = THREE.MathUtils.lerp(0.45, 1.0, p3);
          heroAnimRef.current.dramaticBeat = 3;
          heroAnimRef.current.dramaticProgress = p3;
          s.pos.set(ax, hoverY, az);
          s.rotY = yaw;
          if (s.dramaticKoBeatFired < 3) {
            s.dramaticKoBeatFired = 3;
            s.dramaticKoWhiteFlash = 0.1;
            s.impactFlash = 0.92;
            s.shake = 1.45;
            gameAudio.playDramaticBeamBlast();
            gameAudio.playCraterRumble(1.5);
            gameAudio.playVictoryFanfare();
            triggerImpactLight(ax, ay + 3.5, az, '#38bdf8', 0.95);
            destruction.spawnRoadCrater(ax, az, 12.6, 'fieryCrater', 20, true);
            fireManager.spawnFire(ax, ay + 0.3, az, 2.6);
            spawnMultiRingShockwave(ax, ay + 1.2, az, 32, '#38bdf8');
            impactText.spawn('BOOM!', ax, ay + 6.0, az, 6.8);
          }
          // Massive downward blue-white energy beam engulfing the boss + skyward pillar of light & smoke!
          if (dramaticDownBeamRef.current) {
            dramaticDownBeamRef.current.visible = true;
            const beamPulse = (1 - p3 * 0.25) * (1.0 + Math.sin(nowSec * 55) * 0.12);
            dramaticDownBeamRef.current.position.set(ax, ay + 12.2, az);
            dramaticDownBeamRef.current.scale.set(beamPulse, 25.5, beamPulse);
            dramaticDownBeamRef.current.rotation.y = nowSec * 14;
          }
          if (koSkyBeamRef.current) {
            koSkyBeamRef.current.visible = true;
            const pilW = 3.2 + p3 * 12;
            koSkyBeamRef.current.position.set(ax, ay + 68, az);
            koSkyBeamRef.current.scale.set(pilW, 1, pilW);
          }
          if (Math.random() < 0.72) {
            destruction.spawnDustCloud(ax, ay + 2.0 + p3 * 14, az, 3, 3.2, '#e2e8f0');
            destruction.spawnEmbers(ax, ay + 1.5, az, 4, '#7dd3fc', 32);
          }
          s.bossX = ax;
          s.bossY = ay + Math.sin(nowSec * 52) * 0.35;
          s.bossZ = az;
          s.bossRotX = p3 * 1.4;
          // Wide dramatic angle capturing the full 25u downward beam & skyward light pillar!
          _vCamDesired.set(
            ax + sideX * 26 - dirX * 14,
            ay + THREE.MathUtils.lerp(13, 8.5, p3),
            az + sideZ * 26 - dirZ * 14,
          );
          camera.position.lerp(_vCamDesired, Math.min(1, rawDt * 9));
          camera.lookAt(ax, ay + 9.5, az);
        }
      } else if (hero === 'kaze' && finVar === 2) {
        // KAZE FINISHER 2 ("BLAZING TAIL BEAM!"):
        // Beat 1 (0.7s): Blazing amber-gold aura cloak & 3 huge swirling energy tails flare wide crouching low compressing dark-crimson & orange orb!
        // Beat 2 (0.8s): Tight low-angle zoom on glowing amber eyes as falling rain turns to steam & road slabs vibrate around boots!
        // Beat 3 (1.3s): Fires colossal crimson-orange energy beam straight down avenue carving molten trench & collapsing any skyscraper behind villain!
        const startHx = ax - dirX * 16;
        const startHz = az - dirZ * 16;
        const startHy = getGroundHeight(startHx, startHz);
        heroAnimRef.current.awakening = true;
        if (el < 0.7) {
          const p1 = el / 0.7;
          dTimeScale = 0.3;
          heroAnimRef.current.dramaticBeat = 1;
          heroAnimRef.current.dramaticProgress = p1;
          s.pos.set(startHx, startHy, startHz);
          s.rotY = yaw;
          if (s.dramaticKoBeatFired < 1) {
            s.dramaticKoBeatFired = 1;
            gameAudio.playAwakeningRoar();
            triggerImpactLight(startHx, startHy + 2.4, startHz, '#f97316', 1.1);
          }
          if (dramaticSphereRef.current) {
            dramaticSphereRef.current.visible = true;
            dramaticSphereRef.current.position.set(startHx + dirX * 1.1, startHy + 1.25, startHz + dirZ * 1.1);
            const sc = 0.65 + p1 * 1.45;
            dramaticSphereRef.current.scale.set(sc, sc, sc);
          }
          if (Math.random() < 0.85) {
            spawnInwardSwirl(startHx + dirX * 1.1, startHy + 1.25, startHz + dirZ * 1.1, 4, '#dc2626', 6.5);
          }
          _vCamDesired.set(startHx + dirX * 5.8 + sideX * 2.8, startHy + 1.75, startHz + dirZ * 5.8 + sideZ * 2.8);
          camera.position.lerp(_vCamDesired, Math.min(1, rawDt * 12));
          camera.lookAt(startHx, startHy + 1.4, startHz);
        } else if (el < 1.5) {
          const p2 = (el - 0.7) / 0.8;
          dTimeScale = 0.26;
          heroAnimRef.current.dramaticBeat = 2;
          heroAnimRef.current.dramaticProgress = p2;
          s.pos.set(startHx, startHy, startHz);
          s.rotY = yaw;
          if (s.dramaticKoBeatFired < 2) {
            s.dramaticKoBeatFired = 2;
            gameAudio.playSizzleSteam();
            gameAudio.playAwakeningHum();
          }
          if (dramaticSphereRef.current) {
            dramaticSphereRef.current.visible = true;
            dramaticSphereRef.current.position.set(startHx + dirX * 1.15, startHy + 1.25, startHz + dirZ * 1.15);
            const sc = 2.1 + Math.sin(nowSec * 48) * 0.2;
            dramaticSphereRef.current.scale.set(sc, sc, sc);
          }
          if (Math.random() < 0.82) {
            // Falling rain turns to white steam & vibrating road slabs lift around boots!
            destruction.spawnDustCloud(startHx, startHy + 0.9, startHz, 2, 1.25, '#f8fafc');
            destruction.spawnGravityLiftPebbles(startHx, startHy + 0.15, startHz, 3);
            spawnSparks(startHx + dirX * 1.1, startHy + 1.25, startHz + dirZ * 1.1, 4, '#f97316', 28, 2.6);
          }
          // Tight low-angle zoom on glowing amber eyes!
          const zDist = THREE.MathUtils.lerp(3.6, 2.35, p2);
          _vCamDesired.set(startHx + dirX * zDist + sideX * 0.65, startHy + 1.38, startHz + dirZ * zDist + sideZ * 0.65);
          camera.position.lerp(_vCamDesired, Math.min(1, rawDt * 14));
          camera.lookAt(startHx, startHy + 1.55, startHz);
        } else {
          const p3 = THREE.MathUtils.clamp((el - 1.5) / 1.3, 0, 1);
          dTimeScale = THREE.MathUtils.lerp(0.42, 1.0, p3);
          heroAnimRef.current.dramaticBeat = 3;
          heroAnimRef.current.dramaticProgress = p3;
          s.pos.set(startHx, startHy, startHz);
          s.rotY = yaw;
          if (!s.dramaticKoImpactFired) {
            s.dramaticKoImpactFired = true;
            s.dramaticKoWhiteFlash = 0.1;
            s.shake = 1.65;
            gameAudio.playDramaticBeamBlast();
            gameAudio.playCraterRumble(1.5);
            gameAudio.playVictoryFanfare();
            destruction.spawnRoadCrater(ax, az, 12.8, 'fieryCrater', 20, true);
            fireManager.spawnFire(ax, ay + 0.3, az, 2.7);
            for (let st = 6; st <= 64; st += 12) {
              const tx = THREE.MathUtils.clamp(startHx + dirX * st, -168, 168);
              const tz = THREE.MathUtils.clamp(startHz + dirZ * st, -168, 168);
              destruction.spawnScorchTrench(tx, tz, yaw, 5.4, 13, 'scorchTrench');
              if (st === 18 || st === 30) fireManager.spawnFire(tx, ay + 0.25, tz, 1.8);
              // Trigger full shattering collapse on any skyscraper directly behind the villain!
              for (let bi = 0; bi < CITY_LAYOUT.buildings.length; bi++) {
                const b = CITY_LAYOUT.buildings[bi];
                const bst = BUILDING_STRUCTURES[bi];
                if (!bst || bst.collapsed || bst.collapsing) continue;
                if (Math.hypot(b.x - tx, b.z - tz) < Math.max(b.w, b.d) * 0.72 + 12) {
                  applyBuildingDamage(bi, 120, b.x, 8, b.z, -dirX, -dirZ, 8.0);
                }
              }
            }
            spawnMultiRingShockwave(ax, ay + 1.8, az, 34, '#f97316');
            impactText.spawn('BOOM!', ax, ay + 5.8, az, 7.0);
          }
          if (beamGroupRef.current) beamGroupRef.current.visible = false;
          beamPool.setBeam(
            0,
            startHx + dirX * 1.4,
            startHy + 1.5,
            startHz + dirZ * 1.4,
            startHx + dirX * 68,
            ay + 1.6,
            startHz + dirZ * 68,
            2.1,
            '#f97316',
            nowSec,
            camera.position.x,
            camera.position.y,
            camera.position.z,
            true,
          );
          if (Math.random() < 0.7) {
            destruction.spawnEmbers(ax, ay + 1.4, az, 5, '#fef08a', 32);
            destruction.spawnRainSteam(ax, ay + 0.8, az, 2, 1.8);
          }
          _vCamDesired.set(ax + sideX * 24 - dirX * 14, ay + 8.5, az + sideZ * 24 - dirZ * 14);
          camera.position.lerp(_vCamDesired, Math.min(1, rawDt * 9));
          camera.lookAt(ax, ay + 2.2, az);
        }
      } else if (hero === 'kaze' && finVar === 3) {
        // KAZE FINISHER 3 ("GRAND DECOY BARRAGE!"):
        // Beat 1 (0.7s): Thick white smoke blankets intersection as 8 Holo-Decoys encircle stunned villain in crisp slow-motion!
        // Beat 2 (1.0s): Camera orbits swiftly as all 8 decoys dash through villain in crisscrossing bright orange energy streaks with rhythmic sub-bass thumps!
        // Beat 3 (1.1s): Real KAZE drops from directly overhead holding twin oversized spinning cyan spheres in both hands slamming down into a blinding shockwave crater!
        if (el < 0.7) {
          const p1 = el / 0.7;
          dTimeScale = 0.26;
          heroAnimRef.current.dramaticBeat = 1;
          heroAnimRef.current.dramaticProgress = p1;
          if (s.dramaticKoBeatFired < 1) {
            s.dramaticKoBeatFired = 1;
            gameAudio.playIntroSmokeBurst();
            for (let c = 0; c < 8; c++) {
              const ca = (c / 8) * Math.PI * 2;
              destruction.spawnDustCloud(ax + Math.cos(ca) * 6.8, ay + 1.0, az + Math.sin(ca) * 6.8, 4, 2.2, '#f8fafc');
            }
          }
          if (omniGhostsRef.current) {
            omniGhostsRef.current.visible = true;
            for (let gi = 0; gi < 8; gi++) {
              const gm = omniGhostItemRefs.current[gi];
              if (!gm) continue;
              const ang = (gi / 8) * Math.PI * 2;
              const rad = THREE.MathUtils.lerp(2.5, 6.8, p1);
              gm.visible = true;
              gm.position.set(ax + Math.cos(ang) * rad, ay + 0.1, az + Math.sin(ang) * rad);
              gm.rotation.y = Math.atan2(-(ax - gm.position.x), -(az - gm.position.z));
            }
          }
          s.bossX = ax;
          s.bossY = ay;
          s.bossZ = az;
          s.pos.set(ax - dirX * 7.5, ay, az - dirZ * 7.5);
          s.rotY = yaw;
          const camA = yaw + p1 * 0.8;
          _vCamDesired.set(ax + Math.sin(camA) * 15, ay + 5.2, az + Math.cos(camA) * 15);
          camera.position.lerp(_vCamDesired, Math.min(1, rawDt * 12));
          camera.lookAt(ax, ay + 1.8, az);
        } else if (el < 1.7) {
          const p2 = (el - 0.7) / 1.0;
          dTimeScale = 0.34;
          heroAnimRef.current.dramaticBeat = 2;
          heroAnimRef.current.dramaticProgress = p2;
          if (omniGhostsRef.current) {
            omniGhostsRef.current.visible = true;
            for (let gi = 0; gi < 8; gi++) {
              const gm = omniGhostItemRefs.current[gi];
              if (!gm) continue;
              const ang = (gi / 8) * Math.PI * 2 + p2 * 7.2;
              const rad = 2.4 + Math.abs(Math.sin(p2 * 24 + gi * 1.3)) * 5.4;
              gm.visible = true;
              gm.position.set(ax + Math.cos(ang) * rad, ay + 0.8 + p2 * 10 + (gi % 2) * 1.4, az + Math.sin(ang) * rad);
              gm.rotation.y = Math.atan2(-(ax - gm.position.x), -(az - gm.position.z));
            }
          }
          s.dramaticKoCloneTick -= rawDt;
          if (s.dramaticKoCloneTick <= 0) {
            s.dramaticKoCloneTick = 0.11;
            gameAudio.playMeleePunch();
            gameAudio.playImpactBassDrop();
            s.shake = Math.max(s.shake, 0.48);
            spawnSparks(ax, ay + 2 + p2 * 10, az, 12, '#fb923c', 38, 3.4);
            spawnSlash(ax, ay + 2 + p2 * 10, az, 0, 6, 0, nowSec * 12, 0.35, 0.75, 7.2, '#fb923c', 0.22);
          }
          s.bossX = ax + Math.sin(nowSec * 42) * 0.4;
          s.bossY = ay + p2 * 12;
          s.bossZ = az + Math.cos(nowSec * 42) * 0.4;
          s.pos.set(ax, ay + 24, az);
          s.rotY = yaw;
          const camA = yaw + 0.8 + p2 * 3.8;
          _vCamDesired.set(ax + Math.sin(camA) * 17, ay + 6 + p2 * 9, az + Math.cos(camA) * 17);
          camera.position.lerp(_vCamDesired, Math.min(1, rawDt * 13));
          camera.lookAt(ax, ay + 2 + p2 * 10, az);
        } else {
          const p3 = THREE.MathUtils.clamp((el - 1.7) / 1.1, 0, 1);
          dTimeScale = THREE.MathUtils.lerp(0.45, 1.0, p3);
          heroAnimRef.current.dramaticBeat = 3;
          heroAnimRef.current.dramaticProgress = p3;
          const slamT = Math.min(1, p3 / 0.26);
          const cy = THREE.MathUtils.lerp(ay + 22, ay, slamT * slamT);
          s.pos.set(ax - dirX * 1.4, cy + 1.2, az - dirZ * 1.4);
          s.bossX = ax;
          s.bossY = Math.min(cy, ay + 12 * (1 - slamT));
          s.bossZ = az;
          if (slamT >= 1 && !s.dramaticKoImpactFired) {
            s.dramaticKoImpactFired = true;
            s.dramaticKoWhiteFlash = 0.11;
            s.shake = 1.65;
            gameAudio.playDramaticBassDrop();
            gameAudio.playCraterRumble(1.5);
            gameAudio.playVictoryFanfare();
            destruction.spawnRoadCrater(ax, az, 13.5, 'fieryCrater', 22, true);
            fireManager.spawnFire(ax, ay + 0.3, az, 2.4);
            spawnMultiRingShockwave(ax, ay + 1.5, az, 36, '#22d3ee');
            impactText.spawn('BOOM!', ax, ay + 6.0, az, 7.2);
          }
          _vCamDesired.set(ax + sideX * 24 - dirX * 15, ay + 10, az + sideZ * 24 - dirZ * 15);
          camera.position.lerp(_vCamDesired, Math.min(1, rawDt * 9));
          camera.lookAt(ax, ay + 3.0, az);
        }
      } else if (hero === 'kaze') {
        // KAZE FINISHER 1 ("CLONE JUGGLE & MEGA VORTEX!"): Beat 1 (0.9s) -> Beat 2 (0.7s) -> Beat 3 (1.2s)
        if (el < 0.9) {
          const p1 = el / 0.9;
          dTimeScale = 0.36;
          heroAnimRef.current.dramaticBeat = 1;
          heroAnimRef.current.dramaticProgress = p1;
          if (s.dramaticKoBeatFired < 1) {
            s.dramaticKoBeatFired = 1;
            gameAudio.playPowerupChime();
            gameAudio.playJumpLandingThud();
            for (let c = 0; c < 4; c++) {
              const ca = (c / 4) * Math.PI * 2;
              destruction.spawnDustCloud(
                ax + Math.cos(ca) * 4.5,
                ay + 1.2,
                az + Math.sin(ca) * 4.5,
                4,
                1.6,
                '#f8fafc',
              );
            }
          }
          // 4 blocky Holo-Decoys pop from smoke & juggle the boss 20 units into the air with orange streaks!
          const bossLiftY = ay + p1 * 20;
          s.bossX = ax + Math.sin(nowSec * 36) * 0.6;
          s.bossY = bossLiftY;
          s.bossZ = az + Math.cos(nowSec * 36) * 0.6;
          s.bossRotX += 10 * rawDt;
          s.bossRotZ += 8 * rawDt;

          if (dramaticClonesGroupRef.current) {
            dramaticClonesGroupRef.current.visible = true;
            for (let c = 0; c < 4; c++) {
              const cm = dramaticCloneRefs.current[c];
              if (!cm) continue;
              const ang = (c / 4) * Math.PI * 2 + p1 * 8.5;
              const rad = 2.6 + Math.sin(p1 * 18 + c * 1.5) * 1.6;
              const cx = ax + Math.cos(ang) * rad;
              const cz = az + Math.sin(ang) * rad;
              const cy = Math.max(ay, bossLiftY - 1.5 + Math.cos(p1 * 14 + c) * 2.2);
              cm.position.set(cx, cy, cz);
              cm.rotation.y = Math.atan2(ax - cx, az - cz) + Math.PI;
            }
          }
          s.dramaticKoCloneTick -= rawDt;
          if (s.dramaticKoCloneTick <= 0) {
            s.dramaticKoCloneTick = 0.14;
            gameAudio.playMeleePunch();
            gameAudio.playSwordClash();
            spawnSparks(ax, bossLiftY + 1.4, az, 10, '#fb923c', 36, 3.2);
            destruction.spawnEmbers(ax, bossLiftY + 1.2, az, 8, '#fb923c', 28);
            spawnSlash(ax, bossLiftY + 1.2, az, 0, 10, 0, nowSec * 9, 0.4, 0.8, 5.5, '#fb923c', 0.22);
          }
          s.pos.set(ax - dirX * 7, ay + p1 * 12, az - dirZ * 7);
          s.rotY = yaw;

          _vCamDesired.set(
            ax + sideX * 15 - dirX * 7,
            ay + 4.5 + p1 * 14,
            az + sideZ * 15 - dirZ * 7,
          );
          camera.position.lerp(_vCamDesired, Math.min(1, rawDt * 10));
          camera.lookAt(ax, bossLiftY + 1.4, az);
        } else if (el < 1.6) {
          const p2 = (el - 0.9) / 0.7;
          dTimeScale = 0.3;
          heroAnimRef.current.dramaticBeat = 2;
          heroAnimRef.current.dramaticProgress = p2;
          if (s.dramaticKoBeatFired < 2) {
            s.dramaticKoBeatFired = 2;
            gameAudio.playAwakeningHum();
            spawnRing(ax, ay + 34, az, 12, '#22d3ee', 0.45);
          }
          // Camera tilts skyward from street level showing Kaze diving down holding 4x spinning cyan vortex!
          const diveY = THREE.MathUtils.lerp(ay + 36, ay + 22, p2);
          s.pos.set(ax, diveY, az);
          s.rotY = yaw;
          s.bossX = ax;
          s.bossY = ay + 20;
          s.bossZ = az;
          s.bossRotX += 3 * rawDt;
          if (Math.random() < 0.7) {
            spawnSparks(ax, diveY + 2.0, az, 4, '#22d3ee', 26, 2.8);
          }
          _vCamDesired.set(ax + sideX * 9 - dirX * 8, ay + 2.2, az + sideZ * 9 - dirZ * 8);
          camera.position.lerp(_vCamDesired, Math.min(1, rawDt * 12));
          camera.lookAt(ax, diveY + 1.6, az);
        } else {
          const p3 = THREE.MathUtils.clamp((el - 1.6) / 1.2, 0, 1);
          dTimeScale = THREE.MathUtils.lerp(0.45, 1.0, p3);
          heroAnimRef.current.dramaticBeat = 3;
          heroAnimRef.current.dramaticProgress = p3;
          if (p3 < 0.24) {
            const fallT = p3 / 0.24;
            const curY = THREE.MathUtils.lerp(ay + 22, ay + 0.5, fallT * fallT);
            s.pos.set(ax - dirX * 2.2, curY + 1.4, az - dirZ * 2.2);
            s.bossX = ax;
            s.bossY = curY;
            s.bossZ = az;
          } else {
            const postT = (p3 - 0.24) / 0.76;
            if (!s.dramaticKoImpactFired) {
              s.dramaticKoImpactFired = true;
              s.impactFlash = 0.9;
              s.shake = 1.45;
              gameAudio.playDramaticBassDrop();
              gameAudio.playCraterRumble(1.5);
              gameAudio.playChiptuneExplosion();
              gameAudio.playVictoryFanfare();
              triggerImpactLight(ax, ay + 4.0, az, '#22d3ee', 0.85);
              destruction.spawnRoadCrater(ax, az, 11.8, 'crater', 18, true);
              fireManager.spawnFire(ax, ay + 0.3, az, 1.8);
              destruction.spawnDustCloud(ax, ay + 1.5, az, 16, 3.6, '#cbd5e1');
              spawnMultiRingShockwave(ax, ay + 1.2, az, 30, '#22d3ee');
              impactText.spawn('BOOM!', ax, ay + 5.5, az, 6.8);
            }
            s.pos.set(ax - dirX * 7.5, getGroundHeight(ax - dirX * 7.5, az - dirZ * 7.5), az - dirZ * 7.5);
            s.bossX = ax + dirX * (postT * 14);
            s.bossY = ay + Math.sin(postT * Math.PI) * 5 + 0.6;
            s.bossZ = az + dirZ * (postT * 14);
            s.bossRotX += 11 * rawDt;
            // Giant expanding cyan wind dome!
            if (dramaticWindDomeRef.current) {
              dramaticWindDomeRef.current.visible = true;
              const domeR = THREE.MathUtils.lerp(2.5, 27, 1 - Math.pow(1 - postT, 2.6));
              dramaticWindDomeRef.current.position.set(ax, ay + 0.5, az);
              dramaticWindDomeRef.current.scale.set(domeR, domeR * 0.88, domeR);
              dramaticWindDomeRef.current.rotation.y = nowSec * 11;
              const mat = dramaticWindDomeRef.current.material as THREE.MeshBasicMaterial;
              mat.opacity = Math.max(0.05, (1 - postT) * 0.62);
            }
            if (Math.random() < 0.65) {
              destruction.spawnDustCloud(ax, ay + 1.2, az, 2, 2.8, '#334155');
            }
          }
          s.rotY = yaw;
          _vCamDesired.set(
            ax + sideX * 26 - dirX * 16,
            ay + THREE.MathUtils.lerp(7, 12.5, p3),
            az + sideZ * 26 - dirZ * 16,
          );
          camera.position.lerp(_vCamDesired, Math.min(1, rawDt * 9));
          camera.lookAt(ax, ay + 4.5, az);
        }
      } else if (hero === 'aether' && finVar === 2) {
        // AETHER-SIX FINISHER 2 ("DUAL PRISM CONVERGENCE!"):
        // Beat 1 (0.8s): Levitates smoothly 10u above wet street spreading both arms; twin crimson & azure orbs ignite around BOTH hands!
        // Beat 2 (0.8s): Camera sweeps swiftly around hovering silhouette as pairings fuse into twin roaring purple convergence spheres!
        // Beat 3 (1.2s): Fires both violet spheres downward in parallel carving dual permanent violet scorch trenches & collapsing nearby skyscraper tiers!
        const startHx = ax - dirX * 12;
        const startHz = az - dirZ * 12;
        const hoverY = ay + 10.0;
        if (el < 0.8) {
          const p1 = el / 0.8;
          dTimeScale = 0.3;
          heroAnimRef.current.dramaticBeat = 1;
          heroAnimRef.current.dramaticProgress = p1;
          s.pos.set(startHx, THREE.MathUtils.lerp(ay + 1, hoverY, 1 - Math.pow(1 - p1, 2)), startHz);
          s.rotY = yaw;
          if (s.dramaticKoBeatFired < 1) {
            s.dramaticKoBeatFired = 1;
            gameAudio.playCosmicDomeExpand();
            triggerImpactLight(startHx, hoverY + 2, startHz, '#c084fc', 1.2);
          }
          if (Math.random() < 0.8) {
            spawnSparks(startHx, s.pos.y + 1.5, startHz, 4, Math.random() > 0.5 ? '#00bfff' : '#ff2a4b', 28, 2.6);
          }
          _vCamDesired.set(startHx + dirX * 6.2 + sideX * 4.5, s.pos.y + 1.4, startHz + dirZ * 6.2 + sideZ * 4.5);
          camera.position.lerp(_vCamDesired, Math.min(1, rawDt * 12));
          camera.lookAt(startHx, s.pos.y + 1.5, startHz);
        } else if (el < 1.6) {
          const p2 = (el - 0.8) / 0.8;
          dTimeScale = 0.28;
          heroAnimRef.current.dramaticBeat = 2;
          heroAnimRef.current.dramaticProgress = p2;
          s.pos.set(startHx, hoverY, startHz);
          s.rotY = yaw;
          if (s.dramaticKoBeatFired < 2) {
            s.dramaticKoBeatFired = 2;
            gameAudio.playAwakeningHum();
            triggerImpactLight(startHx, hoverY + 1.5, startHz, '#a855f7', 1.0);
          }
          if (dramaticSphereRef.current) {
            dramaticSphereRef.current.visible = true;
            dramaticSphereRef.current.position.set(startHx + dirX * 2.2, hoverY + 1.2, startHz + dirZ * 2.2);
            const sc = 1.6 + p2 * 3.8;
            dramaticSphereRef.current.scale.set(sc, sc, sc);
          }
          const orbA = yaw + p2 * 2.4;
          _vCamDesired.set(startHx + Math.sin(orbA) * 8.5, hoverY + 1.5, startHz + Math.cos(orbA) * 8.5);
          camera.position.lerp(_vCamDesired, Math.min(1, rawDt * 12));
          camera.lookAt(startHx, hoverY + 1.4, startHz);
        } else {
          const p3 = THREE.MathUtils.clamp((el - 1.6) / 1.2, 0, 1);
          dTimeScale = THREE.MathUtils.lerp(0.45, 1.0, p3);
          heroAnimRef.current.dramaticBeat = 3;
          heroAnimRef.current.dramaticProgress = p3;
          s.pos.set(startHx, hoverY, startHz);
          s.rotY = yaw;
          if (!s.dramaticKoImpactFired) {
            s.dramaticKoImpactFired = true;
            s.dramaticKoWhiteFlash = 0.12;
            s.shake = 1.65;
            gameAudio.playDramaticBassDrop();
            gameAudio.playCraterRumble(1.5);
            gameAudio.playVictoryFanfare();
            destruction.spawnRoadCrater(ax, az, 13.5, 'voidCrater', 22, true);
            // Carve DUAL parallel permanent glowing violet scorch trenches down the block!
            for (const latOff of [-4.2, 4.2]) {
              for (let st = 0; st <= 36; st += 12) {
                const tx = THREE.MathUtils.clamp(ax + sideX * latOff + dirX * st, -168, 168);
                const tz = THREE.MathUtils.clamp(az + sideZ * latOff + dirZ * st, -168, 168);
                destruction.spawnScorchTrench(tx, tz, yaw, 4.6, 14, 'violetTrail');
              }
            }
            for (let bi = 0; bi < CITY_LAYOUT.buildings.length; bi++) {
              const b = CITY_LAYOUT.buildings[bi];
              const bst = BUILDING_STRUCTURES[bi];
              if (!bst || bst.collapsed || bst.collapsing) continue;
              if (Math.hypot(b.x - ax, b.z - az) < Math.max(b.w, b.d) * 0.72 + 28) {
                applyBuildingDamage(bi, 80, b.x, 10, b.z, -dirX, -dirZ, 8.0);
              }
            }
            fireManager.spawnFire(ax, ay + 0.3, az, 2.5);
            spawnMultiRingShockwave(ax, ay + 2.0, az, 38, '#c084fc');
            impactText.spawn('BOOM!', ax, ay + 6.0, az, 7.2);
          }
          s.bossX = ax + dirX * (p3 * 36);
          s.bossY = ay + Math.sin(p3 * Math.PI) * 9 + 0.8;
          s.bossZ = az + dirZ * (p3 * 36);
          s.bossRotX += 14 * rawDt;
          _vCamDesired.set(ax + sideX * 26 - dirX * 16, ay + 11, az + sideZ * 26 - dirZ * 16);
          camera.position.lerp(_vCamDesired, Math.min(1, rawDt * 9));
          camera.lookAt(s.bossX, s.bossY + 1.8, s.bossZ);
        }
      } else if (hero === 'aether' && finVar === 3) {
        // AETHER-SIX FINISHER 3 ("ZERO-POINT COLLAPSE!"):
        // Beat 1 (0.8s): Raises right palm calmly skyward; giant azure gravity orb tears villain, nearby cars & 14 road slabs 28u into the air!
        // Beat 2 (0.8s): Camera tilts upward as all floating rubble compresses tightly around villain inside crackling blue-violet sphere!
        // Beat 3 (1.2s): Casually snaps fingers downward slamming compressed mass into asphalt -> 110ms inverted flash frame + massive smoking pit & jumpable slabs!
        const startHx = ax - dirX * 14;
        const startHz = az - dirZ * 14;
        const startHy = getGroundHeight(startHx, startHz);
        if (el < 0.8) {
          const p1 = el / 0.8;
          dTimeScale = 0.32;
          heroAnimRef.current.dramaticBeat = 1;
          heroAnimRef.current.dramaticProgress = p1;
          s.pos.set(startHx, startHy, startHz);
          s.rotY = yaw;
          if (s.dramaticKoBeatFired < 1) {
            s.dramaticKoBeatFired = 1;
            gameAudio.playCosmicDomeExpand();
            gameAudio.playCraterRumble(1.1);
            triggerImpactLight(ax, ay + 12, az, '#00bfff', 1.4);
            destruction.spawnFlyingRubble(ax, ay + 1.5, az, 14, 34);
          }
          s.bossX = ax;
          s.bossY = ay + p1 * 28;
          s.bossZ = az;
          s.bossRotX += 8 * rawDt;
          if (dramaticSphereRef.current) {
            dramaticSphereRef.current.visible = true;
            dramaticSphereRef.current.position.set(ax, ay + 2 + p1 * 26, az);
            const sc = 2.0 + p1 * 4.5;
            dramaticSphereRef.current.scale.set(sc, sc, sc);
          }
          _vCamDesired.set(startHx + sideX * 12 + dirX * 5, startHy + 2.4, startHz + sideZ * 12 + dirZ * 5);
          camera.position.lerp(_vCamDesired, Math.min(1, rawDt * 12));
          camera.lookAt(ax, ay + 4 + p1 * 22, az);
        } else if (el < 1.6) {
          const p2 = (el - 0.8) / 0.8;
          dTimeScale = 0.28;
          heroAnimRef.current.dramaticBeat = 2;
          heroAnimRef.current.dramaticProgress = p2;
          s.pos.set(startHx, startHy, startHz);
          s.rotY = yaw;
          s.bossX = ax;
          s.bossY = ay + 28;
          s.bossZ = az;
          if (dramaticSphereRef.current) {
            dramaticSphereRef.current.visible = true;
            dramaticSphereRef.current.position.set(ax, ay + 28, az);
            const sc = THREE.MathUtils.lerp(6.5, 3.2, p2);
            dramaticSphereRef.current.scale.set(sc, sc, sc);
            dramaticSphereRef.current.rotation.y = nowSec * 14;
          }
          if (Math.random() < 0.88) {
            spawnInwardSwirl(ax, ay + 28, az, 6, '#c084fc', 16);
            spawnSparks(ax, ay + 28, az, 4, '#38f6ff', 32, 3.0);
          }
          _vCamDesired.set(ax + sideX * 14 - dirX * 8, ay + 12 + p2 * 10, az + sideZ * 14 - dirZ * 8);
          camera.position.lerp(_vCamDesired, Math.min(1, rawDt * 11));
          camera.lookAt(ax, ay + 28, az);
        } else {
          const p3 = THREE.MathUtils.clamp((el - 1.6) / 1.2, 0, 1);
          dTimeScale = THREE.MathUtils.lerp(0.45, 1.0, p3);
          heroAnimRef.current.dramaticBeat = 3;
          heroAnimRef.current.dramaticProgress = p3;
          const dropT = Math.min(1, p3 / 0.26);
          const curY = THREE.MathUtils.lerp(ay + 28, ay, dropT * dropT);
          s.bossX = ax;
          s.bossY = curY;
          s.bossZ = az;
          if (dramaticSphereRef.current) {
            dramaticSphereRef.current.visible = dropT < 1;
            dramaticSphereRef.current.position.set(ax, curY + 2, az);
            dramaticSphereRef.current.scale.set(3.2, 3.2, 3.2);
          }
          if (dropT >= 1 && !s.dramaticKoImpactFired) {
            s.dramaticKoImpactFired = true;
            // Crisp 110ms inverted flash frame + massive smoking sunken road pit surrounded by jumpable slabs!
            triggerImpactFrame(0.11, true, 0.08);
            s.shake = 1.65;
            gameAudio.playDramaticBassDrop();
            gameAudio.playCraterRumble(1.5);
            gameAudio.playVictoryFanfare();
            destruction.spawnRoadCrater(ax, az, 14.5, 'voidCrater', 24, true);
            debrisPhysics.spawnSolidSlabs(ax, ay + 3.0, az, 8, dirX, dirZ, 11, '#475569', destruction);
            fireManager.spawnFire(ax, ay + 0.3, az, 2.6);
            spawnMultiRingShockwave(ax, ay + 2.0, az, 40, '#38bdf8');
            impactText.spawn('SMASH!', ax, ay + 6.5, az, 7.2);
          }
          _vCamDesired.set(ax + sideX * 26 - dirX * 16, ay + 11, az + sideZ * 26 - dirZ * 16);
          camera.position.lerp(_vCamDesired, Math.min(1, rawDt * 9));
          camera.lookAt(ax, ay + 3.0, az);
        }
      } else if (hero === 'aether') {
        // AETHER-SIX FINISHER 1 ("STARFIELD SANCTUM!"): Beat 1 (0.7s) -> Beat 2 (1.0s) -> Beat 3 (1.1s)
        const startHx = ax - dirX * 8.5;
        const startHz = az - dirZ * 8.5;
        const startHy = getGroundHeight(startHx, startHz);
        if (el < 0.7) {
          const p1 = el / 0.7;
          dTimeScale = 0.3;
          heroAnimRef.current.dramaticBeat = 1;
          heroAnimRef.current.dramaticProgress = p1;
          if (s.dramaticKoBeatFired < 1) {
            s.dramaticKoBeatFired = 1;
            gameAudio.playCosmicDomeExpand();
            gameAudio.playDramaticBassDrop();
            spawnRing(startHx, startHy + 1.5, startHz, 8, '#7dd3fc', 0.42, 0, yaw);
          }
          s.pos.set(startHx, startHy, startHz);
          s.rotY = yaw;
          s.bossX = ax;
          s.bossY = ay;
          s.bossZ = az;
          s.bossRotX = 0;
          s.bossRotZ = 0;
          // Extreme close-up on Aether-Six's glowing cyan eyes & two crossed fingers!
          const zoomD = THREE.MathUtils.lerp(4.0, 2.25, p1);
          _vCamDesired.set(
            startHx + dirX * zoomD + sideX * 0.65,
            startHy + 1.82,
            startHz + dirZ * zoomD + sideZ * 0.65,
          );
          camera.position.lerp(_vCamDesired, Math.min(1, rawDt * 15));
          camera.lookAt(startHx, startHy + 1.78, startHz);
        } else if (el < 1.7) {
          const p2 = (el - 0.7) / 1.0;
          dTimeScale = 0.36;
          heroAnimRef.current.dramaticBeat = 2;
          heroAnimRef.current.dramaticProgress = p2;
          if (s.dramaticKoBeatFired < 2) {
            s.dramaticKoBeatFired = 2;
            s.impactFlash = 0.75;
            gameAudio.playCosmicDomeExpand();
            spawnRing(ax, ay + 1.2, az, 42, '#e0f2fe', 0.65);
          }
          if (dramaticCosmicDomeRef.current) {
            dramaticCosmicDomeRef.current.visible = true;
            const domeR = THREE.MathUtils.lerp(4.5, 44, Math.min(1, p2 * 3.8));
            dramaticCosmicDomeRef.current.position.set(ax, ay + 0.5, az);
            dramaticCosmicDomeRef.current.scale.set(domeR, domeR, domeR);
            dramaticCosmicDomeRef.current.rotation.y = nowSec * 0.35;
          }
          if (dramaticCosmicRingRef.current) {
            dramaticCosmicRingRef.current.rotation.z = nowSec * 1.2;
          }
          s.bossX = ax;
          s.bossY = ay + 2.4 + Math.sin(nowSec * 4) * 0.12;
          s.bossZ = az;

          // Deliver 5 rapid criss-crossing cyan flash strikes around frozen villain!
          const desiredSlashes = Math.min(5, Math.floor(p2 * 5.2) + 1);
          while (s.dramaticKoSlashIdx < desiredSlashes) {
            const idx = s.dramaticKoSlashIdx;
            const ang = yaw + idx * ((Math.PI * 2) / 5) + 0.4;
            const dashR = 6.2;
            const hx = ax + Math.sin(ang) * dashR;
            const hz = az + Math.cos(ang) * dashR;
            s.pos.set(hx, getGroundHeight(hx, hz) + 1.0, hz);
            s.rotY = Math.atan2(-(ax - hx), -(az - hz));
            gameAudio.playSwordClash();
            gameAudio.playTeleportChirp();
            s.shake = Math.max(s.shake, 0.52);
            triggerImpactLight(ax, ay + 3.0, az, '#38bdf8', 0.25);
            spawnSlash(
              ax,
              ay + 2.6,
              az,
              0,
              0,
              0,
              ang,
              idx % 2 === 0 ? 0.35 : -0.35,
              idx * 0.9,
              9.5,
              '#38bdf8',
              0.3,
            );
            spawnSparks(ax, ay + 2.6, az, 14, '#7dd3fc', 42, 3.8);
            spawnRing(ax, ay + 2.5, az, 9.5, '#e0f2fe', 0.26, 0, ang);
            impactText.spawn(idx % 2 === 0 ? 'SLASH!' : 'ZAP!', ax, ay + 4.4, az, 4.8);
            s.dramaticKoSlashIdx++;
          }

          const camAng = yaw + 0.65 + p2 * 2.1;
          _vCamDesired.set(
            ax + Math.sin(camAng) * 19,
            ay + 7.5 + Math.sin(p2 * Math.PI) * 3.5,
            az + Math.cos(camAng) * 19,
          );
          camera.position.lerp(_vCamDesired, Math.min(1, rawDt * 10));
          camera.lookAt(ax, ay + 2.6, az);
        } else {
          const p3 = THREE.MathUtils.clamp((el - 1.7) / 1.1, 0, 1);
          dTimeScale = THREE.MathUtils.lerp(0.45, 1.0, p3);
          heroAnimRef.current.dramaticBeat = 3;
          heroAnimRef.current.dramaticProgress = p3;
          // Appear point-blank in front of the boss & detonate a blinding violet burst clearing the dome!
          const pbX = ax - dirX * 4.2;
          const pbZ = az - dirZ * 4.2;
          s.pos.set(pbX, getGroundHeight(pbX, pbZ), pbZ);
          s.rotY = yaw;

          if (p3 < 0.22) {
            if (dramaticCosmicDomeRef.current) {
              dramaticCosmicDomeRef.current.visible = true;
              const sh = 44 * (1 + p3 * 0.2);
              dramaticCosmicDomeRef.current.scale.set(sh, sh, sh);
            }
            _vCamDesired.set(
              pbX + sideX * 6.5 - dirX * 4.5,
              ay + 2.4,
              pbZ + sideZ * 6.5 - dirZ * 4.5,
            );
            camera.position.lerp(_vCamDesired, Math.min(1, rawDt * 14));
            camera.lookAt(ax, ay + 2.2, az);
          } else {
            const postT = (p3 - 0.22) / 0.78;
            if (!s.dramaticKoImpactFired) {
              s.dramaticKoImpactFired = true;
              s.dramaticKoWhiteFlash = 0.12;
              s.impactFlash = 0.95;
              s.shake = 1.55;
              gameAudio.playDramaticBassDrop();
              gameAudio.playCraterRumble(1.5);
              gameAudio.playChiptuneExplosion();
              gameAudio.playVictoryFanfare();
              triggerImpactLight(ax, ay + 4.0, az, '#c084fc', 0.9);
              destruction.spawnRoadCrater(ax, az, 12.2, 'voidCrater', 20);
              for (let f = 0; f < 5; f++) {
                const a = (f / 5) * Math.PI * 2;
                destruction.spawnScorchTrench(
                  ax + Math.sin(a) * 10,
                  az + Math.cos(a) * 10,
                  a,
                  3.2,
                  13,
                  'violetTrail',
                );
              }
              destruction.spawnEmbers(ax, ay + 2.0, az, 34, '#c084fc', 38);
              spawnMultiRingShockwave(ax, ay + 2.0, az, 36, '#a855f7');
              spawnDome(ax, ay + 2.2, az, 26, '#c084fc', 0.45);
              impactText.spawn('BOOM!', ax, ay + 6.0, az, 7.0);
            }
            // Cosmic dome shattered & cleared! Boss rockets backward in tumbling KO!
            s.bossX = ax + dirX * (postT * 36);
            s.bossY = ay + Math.sin(postT * Math.PI) * 10 + 0.8;
            s.bossZ = az + dirZ * (postT * 36);
            s.bossRotX += 14 * rawDt;
            s.bossRotZ += 11 * rawDt;
            _vCamDesired.set(
              ax + sideX * 24 - dirX * 16,
              ay + THREE.MathUtils.lerp(5.5, 11.5, postT),
              az + sideZ * 24 - dirZ * 16,
            );
            camera.position.lerp(_vCamDesired, Math.min(1, rawDt * 9));
            camera.lookAt(s.bossX, s.bossY + 1.5, s.bossZ);
          }
        }
      } else if (hero === 'kensai' && finVar === 2) {
        // KENSAI FINISHER 2 ("EMERALD TORNADO SLASH!"):
        // Beat 1 (0.8s): Spins rapidly in place igniting towering dark-emerald & black whirlwind vortex ripping slabs, shards & villain 25u straight up!
        // Beat 2 (0.8s): Camera tilts skyward tracking KENSAI leaping above the swirling green cyclone with all 3 blades blazing neon green!
        // Beat 3 (1.2s): Drives massive vertical spinning plunge straight down center of tornado -> deep smoking 3D road pit & scorching marks!
        if (el < 0.8) {
          const p1 = el / 0.8;
          dTimeScale = 0.34;
          s.dramaticKoEmeraldTint = 0.65;
          heroAnimRef.current.dramaticBeat = 1;
          heroAnimRef.current.dramaticProgress = p1;
          s.pos.set(ax - dirX * 2.5, ay + 0.6, az - dirZ * 2.5);
          s.rotY = yaw + nowSec * 22;
          if (s.dramaticKoBeatFired < 1) {
            s.dramaticKoBeatFired = 1;
            gameAudio.playEmeraldWaveRoar();
            gameAudio.playBladeDrawChime();
            triggerImpactLight(ax, ay + 8.0, az, '#00ff88', 1.4);
            destruction.spawnFlyingRubble(ax, ay + 1.5, az, 14, 34);
          }
          if (emeraldTornadoRef.current) {
            emeraldTornadoRef.current.visible = true;
            emeraldTornadoRef.current.position.set(ax, ay, az);
            emeraldTornadoRef.current.rotation.y = nowSec * 16;
            const sc = 0.65 + p1 * 1.45;
            emeraldTornadoRef.current.scale.set(sc, 0.85 + p1 * 1.35, sc);
          }
          s.bossX = ax + Math.cos(nowSec * 14) * 2.4;
          s.bossY = ay + p1 * 25;
          s.bossZ = az + Math.sin(nowSec * 14) * 2.4;
          s.bossRotX += 14 * rawDt;
          if (Math.random() < 0.8) {
            spawnSparks(ax, ay + p1 * 22, az, 6, '#34d399', 36, 3.4);
          }
          const camA = yaw + p1 * 1.8;
          _vCamDesired.set(ax + Math.sin(camA) * 20, ay + 4 + p1 * 9, az + Math.cos(camA) * 20);
          camera.position.lerp(_vCamDesired, Math.min(1, rawDt * 11));
          camera.lookAt(ax, ay + 5 + p1 * 16, az);
        } else if (el < 1.6) {
          const p2 = (el - 0.8) / 0.8;
          dTimeScale = 0.28;
          s.dramaticKoEmeraldTint = 0.82;
          heroAnimRef.current.dramaticBeat = 2;
          heroAnimRef.current.dramaticProgress = p2;
          const apexY = ay + 32;
          s.pos.set(ax, THREE.MathUtils.lerp(ay + 8, apexY, 1 - Math.pow(1 - p2, 2)), az);
          s.rotY = yaw;
          if (emeraldTornadoRef.current) {
            emeraldTornadoRef.current.visible = true;
            emeraldTornadoRef.current.position.set(ax, ay, az);
            emeraldTornadoRef.current.rotation.y = nowSec * 18;
            emeraldTornadoRef.current.scale.set(2.1, 2.2, 2.1);
          }
          s.bossX = ax + Math.cos(nowSec * 12) * 1.8;
          s.bossY = ay + 25;
          s.bossZ = az + Math.sin(nowSec * 12) * 1.8;
          _vCamDesired.set(ax + sideX * 14 - dirX * 10, ay + 8 + p2 * 14, az + sideZ * 14 - dirZ * 10);
          camera.position.lerp(_vCamDesired, Math.min(1, rawDt * 12));
          camera.lookAt(ax, Math.max(ay + 18, s.pos.y - 1), az);
        } else {
          const p3 = THREE.MathUtils.clamp((el - 1.6) / 1.2, 0, 1);
          dTimeScale = THREE.MathUtils.lerp(0.45, 1.0, p3);
          heroAnimRef.current.dramaticBeat = 3;
          heroAnimRef.current.dramaticProgress = p3;
          const plungeT = Math.min(1, p3 / 0.28);
          const curY = THREE.MathUtils.lerp(ay + 32, ay, plungeT * plungeT);
          s.pos.set(ax - dirX * 1.4, curY + 0.8, az - dirZ * 1.4);
          s.rotY = yaw + (plungeT < 1 ? nowSec * 28 : 0);
          s.bossX = ax;
          s.bossY = Math.min(ay + 25, curY);
          s.bossZ = az;
          if (plungeT >= 1 && !s.dramaticKoImpactFired) {
            s.dramaticKoImpactFired = true;
            s.dramaticKoWhiteFlash = 0.11;
            s.shake = 1.65;
            gameAudio.playEmeraldWaveRoar();
            gameAudio.playDramaticBassDrop();
            gameAudio.playCraterRumble(1.5);
            gameAudio.playVictoryFanfare();
            destruction.spawnRoadCrater(ax, az, 13.8, 'fieryCrater', 22, true);
            destruction.spawnScorchTrench(ax, az, yaw, 5.4, 28, 'emeraldTrail');
            fireManager.spawnFire(ax, ay + 0.3, az, 2.4);
            spawnMultiRingShockwave(ax, ay + 2.0, az, 38, '#00ff88');
            impactText.spawn('SLASH!', ax, ay + 6.0, az, 7.2);
          }
          _vCamDesired.set(ax + sideX * 24 - dirX * 14, ay + 10, az + sideZ * 24 - dirZ * 14);
          camera.position.lerp(_vCamDesired, Math.min(1, rawDt * 9));
          camera.lookAt(ax, ay + 3.0, az);
        }
      } else if (hero === 'kensai' && finVar === 3) {
        // KENSAI FINISHER 3 ("TRI-BLADE CROSS CLEAVE!"):
        // Beat 1 (0.7s): Vanishes into emerald mist circling villain in 4 rapid glowing green dash-streaks lifting villain slightly off road!
        // Beat 2 (0.8s): Materializes directly in front in crisp low stance with blazing horizontal green eye-glint as all 3 blades flare white-green!
        // Beat 3 (1.3s): Unleashes colossal overlapping triple-arc crescent wave straight through villain -> 110ms emerald-white flash, massive glowing trench & full skyscraper collapse behind them!
        const frontX = ax - dirX * 8.5;
        const frontZ = az - dirZ * 8.5;
        const frontY = getGroundHeight(frontX, frontZ);
        if (el < 0.7) {
          const p1 = el / 0.7;
          dTimeScale = 0.34;
          s.dramaticKoEmeraldTint = 0.6;
          heroAnimRef.current.dramaticBeat = 1;
          heroAnimRef.current.dramaticProgress = p1;
          const desired = Math.min(4, Math.floor(p1 * 4.4) + 1);
          while (s.dramaticKoSlashIdx < desired) {
            const ang = (s.dramaticKoSlashIdx / 4) * Math.PI * 2 + 0.35;
            const hx = ax + Math.cos(ang) * 5.8;
            const hz = az + Math.sin(ang) * 5.8;
            s.pos.set(hx, getGroundHeight(hx, hz) + 0.5, hz);
            s.rotY = Math.atan2(-(ax - hx), -(az - hz));
            gameAudio.playSwordClash();
            gameAudio.playTeleportChirp();
            destruction.spawnDustCloud(hx, ay + 1.0, hz, 4, 1.5, '#065f46');
            spawnSlash(ax, ay + 1.8 + s.dramaticKoSlashIdx * 0.4, az, 0, 2, 0, ang, 0.2, ang, 8.8, '#00ff88', 0.28);
            spawnSparks(ax, ay + 2.0, az, 12, '#6ee7b7', 38, 3.2);
            s.dramaticKoSlashIdx++;
          }
          s.bossX = ax;
          s.bossY = ay + p1 * 3.2;
          s.bossZ = az;
          const orbA = yaw + p1 * 1.6;
          _vCamDesired.set(ax + Math.sin(orbA) * 14, ay + 4.5, az + Math.cos(orbA) * 14);
          camera.position.lerp(_vCamDesired, Math.min(1, rawDt * 13));
          camera.lookAt(ax, ay + 2.2, az);
        } else if (el < 1.5) {
          const p2 = (el - 0.7) / 0.8;
          dTimeScale = 0.26;
          s.dramaticKoEmeraldTint = 0.85;
          heroAnimRef.current.dramaticBeat = 2;
          heroAnimRef.current.dramaticProgress = p2;
          heroAnimRef.current.eyeGlintTimer = 0.35;
          s.pos.set(frontX, frontY, frontZ);
          s.rotY = yaw;
          s.bossX = ax;
          s.bossY = ay + 3.2;
          s.bossZ = az;
          if (s.dramaticKoBeatFired < 2) {
            s.dramaticKoBeatFired = 2;
            gameAudio.playBladeDrawChime();
            triggerImpactLight(frontX, frontY + 1.8, frontZ, '#00ff88', 0.9);
          }
          if (Math.random() < 0.82) {
            spawnSparks(frontX, frontY + 1.3, frontZ, 5, '#6ee7b7', 28, 2.8);
          }
          const zD = THREE.MathUtils.lerp(4.0, 2.45, p2);
          _vCamDesired.set(frontX + dirX * zD + sideX * 0.75, frontY + 1.4, frontZ + dirZ * zD + sideZ * 0.75);
          camera.position.lerp(_vCamDesired, Math.min(1, rawDt * 14));
          camera.lookAt(frontX, frontY + 1.48, frontZ);
        } else {
          const p3 = THREE.MathUtils.clamp((el - 1.5) / 1.3, 0, 1);
          dTimeScale = THREE.MathUtils.lerp(0.42, 1.0, p3);
          s.dramaticKoEmeraldTint = Math.max(0, 1 - p3 * 2.2);
          heroAnimRef.current.dramaticBeat = 3;
          heroAnimRef.current.dramaticProgress = p3;
          s.pos.set(frontX + dirX * Math.min(6, p3 * 18), frontY, frontZ + dirZ * Math.min(6, p3 * 18));
          s.rotY = yaw;
          if (!s.dramaticKoImpactFired) {
            s.dramaticKoImpactFired = true;
            // 110ms emerald-white impact flash + colossal triple-arc crescent wave + massive glowing trench + full skyscraper collapse!
            s.dramaticKoWhiteFlash = 0.11;
            s.shake = 1.65;
            gameAudio.playEmeraldWaveRoar();
            gameAudio.playDramaticBassDrop();
            gameAudio.playCraterRumble(1.5);
            gameAudio.playVictoryFanfare();
            triggerImpactLight(ax, ay + 4.0, az, '#00ff88', 1.1);
            for (const rollAng of [-0.62, 0, 0.62]) {
              spawnSlash(ax, ay + 2.4, az, dirX * 36, 0, dirZ * 36, yaw, 0, rollAng, 16, '#00ff88', 0.48);
            }
            destruction.spawnRoadCrater(ax, az, 13.0, 'fieryCrater', 20, true);
            for (let st = 6; st <= 66; st += 12) {
              const tx = THREE.MathUtils.clamp(ax + dirX * st, -168, 168);
              const tz = THREE.MathUtils.clamp(az + dirZ * st, -168, 168);
              destruction.spawnScorchTrench(tx, tz, yaw, 5.8, 14, 'emeraldTrail');
              for (let bi = 0; bi < CITY_LAYOUT.buildings.length; bi++) {
                const b = CITY_LAYOUT.buildings[bi];
                const bst = BUILDING_STRUCTURES[bi];
                if (!bst || bst.collapsed || bst.collapsing) continue;
                if (Math.hypot(b.x - tx, b.z - tz) < Math.max(b.w, b.d) * 0.72 + 14) {
                  applyBuildingDamage(bi, 125, b.x, 8, b.z, -dirX, -dirZ, 8.2);
                }
              }
            }
            fireManager.spawnFire(ax, ay + 0.3, az, 2.5);
            spawnMultiRingShockwave(ax, ay + 2.0, az, 40, '#00ff88');
            impactText.spawn('SLASH!', ax, ay + 6.5, az, 7.4);
          }
          s.bossX = ax + dirX * (p3 * 48);
          s.bossY = ay + Math.sin(p3 * Math.PI) * 10 + 0.8;
          s.bossZ = az + dirZ * (p3 * 48);
          s.bossRotX += 15 * rawDt;
          _vCamDesired.set(ax + sideX * 26 - dirX * 14, ay + 10.5, az + sideZ * 26 - dirZ * 14);
          camera.position.lerp(_vCamDesired, Math.min(1, rawDt * 9));
          camera.lookAt(s.bossX, s.bossY + 1.8, s.bossZ);
        }
      } else if (hero === 'kensai') {
        // KENSAI FINISHER 1 ("NINE-BLADE PHANTOM!"): Beat 1 (0.7s) -> Beat 2 (0.9s) -> Beat 3 (0.5s freeze + 0.7s simultaneous burst)
        const startHx = ax - dirX * 10;
        const startHz = az - dirZ * 10;
        const startHy = getGroundHeight(startHx, startHz);
        const endHx = ax + dirX * 12;
        const endHz = az + dirZ * 12;
        const endHy = getGroundHeight(endHx, endHz);

        if (el < 0.7) {
          const p1 = el / 0.7;
          dTimeScale = 0.3;
          s.dramaticKoEmeraldTint = 0.35 + p1 * 0.55;
          heroAnimRef.current.dramaticBeat = 1;
          heroAnimRef.current.dramaticProgress = p1;
          if (s.dramaticKoBeatFired < 1) {
            s.dramaticKoBeatFired = 1;
            gameAudio.playBladeDrawChime();
            gameAudio.playAwakeningHum();
            spawnRing(startHx, startHy + 1.4, startHz, 9.5, '#10b981', 0.48, 0, yaw);
            spawnRing(startHx, startHy + 1.5, startHz, 12.5, '#a855f7', 0.52, 0, yaw);
          }
          s.pos.set(startHx, startHy, startHz);
          s.rotY = yaw;
          s.bossX = ax;
          s.bossY = ay;
          s.bossZ = az;
          s.bossRotX = 0;
          s.bossRotZ = 0;
          if (Math.random() < 0.8) {
            spawnSparks(
              startHx,
              startHy + 1.5,
              startHz,
              4,
              Math.random() > 0.45 ? '#34d399' : '#c084fc',
              28,
              2.8,
            );
          }
          // Heroic close-up showing Kensai's headband + 2 flanking green-purple phantom silhouettes (9 blades total!)
          const zoomD = THREE.MathUtils.lerp(5.8, 3.8, p1);
          _vCamDesired.set(
            startHx + dirX * zoomD + sideX * 1.4,
            startHy + 1.75,
            startHz + dirZ * zoomD + sideZ * 1.4,
          );
          camera.position.lerp(_vCamDesired, Math.min(1, rawDt * 12));
          camera.lookAt(startHx, startHy + 1.55, startHz);
        } else if (el < 1.6) {
          const p2 = (el - 0.7) / 0.9;
          dTimeScale = 0.32;
          s.dramaticKoEmeraldTint = 1.0;
          heroAnimRef.current.dramaticBeat = 2;
          heroAnimRef.current.dramaticProgress = p2;
          if (s.dramaticKoBeatFired < 2) {
            s.dramaticKoBeatFired = 2;
            gameAudio.playEmeraldWaveRoar();
            gameAudio.playSwordClash();
            s.shake = 0.85;
            triggerImpactLight(ax, ay + 2.5, az, '#10b981', 0.45);
          }
          // Slow-mo emerald blitz dash right past the boss!
          const curX = THREE.MathUtils.lerp(startHx, endHx, p2);
          const curZ = THREE.MathUtils.lerp(startHz, endHz, p2);
          s.pos.set(curX, getGroundHeight(curX, curZ), curZ);
          s.rotY = yaw;
          s.bossX = ax;
          s.bossY = ay;
          s.bossZ = az;
          if (Math.random() < 0.85) {
            spawnSlash(
              ax + (Math.random() - 0.5) * 3,
              ay + 1.8 + Math.random() * 2.2,
              az + (Math.random() - 0.5) * 3,
              0,
              0,
              0,
              yaw + (Math.random() - 0.5) * 1.4,
              (Math.random() - 0.5) * 0.9,
              Math.random() * Math.PI,
              9.5,
              Math.random() > 0.35 ? '#34d399' : '#c084fc',
              0.3,
            );
            spawnSparks(ax, ay + 2.2, az, 6, '#6ee7b7', 38, 3.6);
          }
          _vCamDesired.set(
            ax + sideX * 15 - dirX * 4,
            ay + 3.6,
            az + sideZ * 15 - dirZ * 4,
          );
          camera.position.lerp(_vCamDesired, Math.min(1, rawDt * 12));
          camera.lookAt(ax, ay + 2.2, az);
        } else {
          const p3 = THREE.MathUtils.clamp((el - 1.6) / 1.2, 0, 1);
          const pauseEnded = el >= 2.1; // Exact 0.5s motionless back-turned freeze with 9 glowing criss-crossing neon-green light lines!
          dTimeScale = pauseEnded ? THREE.MathUtils.lerp(0.5, 1.0, (el - 2.1) / 0.7) : 0.25;
          s.dramaticKoEmeraldTint = pauseEnded ? Math.max(0, 1 - (el - 2.1) * 2.5) : 1.0;
          heroAnimRef.current.dramaticBeat = 3;
          heroAnimRef.current.dramaticProgress = p3;
          s.pos.set(endHx, endHy, endHz);
          s.rotY = yaw;

          if (!pauseEnded) {
            // 0.5s dramatic pause: 9 glowing criss-crossing emerald-violet light lines lock around the boss!
            if (s.dramaticKoBeatFired < 3) {
              s.dramaticKoBeatFired = 3;
              gameAudio.playBladeDrawChime();
            }
            if (dramaticNineLinesRef.current) {
              dramaticNineLinesRef.current.visible = true;
              dramaticNineLinesRef.current.position.set(ax, ay + 2.4, az);
              dramaticNineLinesRef.current.rotation.y = yaw;
              const lp = 1.0 + Math.sin(nowSec * 36) * 0.04;
              dramaticNineLinesRef.current.scale.set(lp, lp, lp);
            }
            s.bossX = ax;
            s.bossY = ay;
            s.bossZ = az;
            _vCamDesired.set(
              endHx + sideX * 7.5 + dirX * 5.2,
              endHy + 2.1,
              endHz + sideZ * 7.5 + dirZ * 5.2,
            );
            camera.position.lerp(_vCamDesired, Math.min(1, rawDt * 12));
            camera.lookAt(ax, ay + 2.2, az);
          } else {
            const postT = THREE.MathUtils.clamp((el - 2.15) / 0.65, 0, 1);
            if (!s.dramaticKoImpactFired) {
              s.dramaticKoImpactFired = true;
              s.dramaticKoWhiteFlash = 0.12;
              s.impactFlash = 0.95;
              s.shake = 1.55;
              gameAudio.playEmeraldWaveRoar();
              gameAudio.playDramaticBassDrop();
              gameAudio.playVictoryFanfare();
              triggerImpactLight(ax, ay + 4.0, az, '#10b981', 0.9);
              destruction.spawnRoadCrater(ax, az, 12.0, 'crater', 20);
              destruction.spawnScorchTrench(ax, az, yaw + 0.72, 3.6, 20, 'emeraldTrail');
              destruction.spawnScorchTrench(ax, az, yaw - 0.72, 3.6, 20, 'emeraldTrail');
              destruction.spawnDustCloud(ax, ay + 1.8, az, 16, 3.8, '#065f46');
              destruction.spawnEmbers(ax, ay + 2.0, az, 36, '#34d399', 42);
              spawnMultiRingShockwave(ax, ay + 2.0, az, 36, '#10b981');
              spawnDome(ax, ay + 2.0, az, 24, '#34d399', 0.45);
              impactText.spawn('SLASH!', ax, ay + 5.8, az, 7.0);
            }
            s.bossX = ax - dirX * (postT * 30);
            s.bossY = ay + Math.sin(postT * Math.PI) * 10 + 0.8;
            s.bossZ = az - dirZ * (postT * 30);
            s.bossRotX += 15 * rawDt;
            s.bossRotZ += 12 * rawDt;
            _vCamDesired.set(
              ax + sideX * 24 + dirX * 12,
              ay + THREE.MathUtils.lerp(4.5, 11, postT),
              az + sideZ * 24 + dirZ * 12,
            );
            camera.position.lerp(_vCamDesired, Math.min(1, rawDt * 9));
            camera.lookAt(s.bossX, s.bossY + 1.6, s.bossZ);
          }
        }
      } else if (hero === 'vector' && finVar === 2) {
        // VECTOR FINISHER 2 ("FLAME METEOR GATLING!"):
        // Beat 1 (0.7s): Tight low close-up as both fists ignite in fiery orange-red flames with white steam clouds pouring off shoulders!
        // Beat 2 (1.0s): Unstoppable rapid barrage of 16 oversized blazing stretched fists slamming continuously into villain driving them through nearest skyscraper!
        // Beat 3 (1.1s): Massive double-fist fiery shockwave igniting persistent flames across shattered rubble mound!
        const startHx = ax - dirX * 10;
        const startHz = az - dirZ * 10;
        const startHy = getGroundHeight(startHx, startHz);
        if (el < 0.7) {
          const p1 = el / 0.7;
          dTimeScale = 0.3;
          heroAnimRef.current.dramaticBeat = 1;
          heroAnimRef.current.dramaticProgress = p1;
          s.pos.set(startHx, startHy, startHz);
          s.rotY = yaw;
          if (s.dramaticKoBeatFired < 1) {
            s.dramaticKoBeatFired = 1;
            gameAudio.playSizzleSteam();
            gameAudio.playAwakeningRoar();
            triggerImpactLight(startHx, startHy + 1.8, startHz, '#f97316', 0.9);
          }
          if (Math.random() < 0.85) {
            destruction.spawnDustCloud(startHx, startHy + 1.5, startHz, 2, 1.3, '#f8fafc');
            destruction.spawnEmbers(startHx + dirX * 0.6, startHy + 1.3, startHz + dirZ * 0.6, 5, '#ff5514', 24);
          }
          const zD = THREE.MathUtils.lerp(4.4, 2.8, p1);
          _vCamDesired.set(startHx + dirX * zD + sideX * 1.1, startHy + 1.25, startHz + dirZ * zD + sideZ * 1.1);
          camera.position.lerp(_vCamDesired, Math.min(1, rawDt * 14));
          camera.lookAt(startHx, startHy + 1.45, startHz);
        } else if (el < 1.7) {
          const p2 = (el - 0.7) / 1.0;
          dTimeScale = 0.36;
          heroAnimRef.current.dramaticBeat = 2;
          heroAnimRef.current.dramaticProgress = p2;
          heroAnimRef.current.volleySpread = 1.6;
          s.pos.set(startHx, startHy, startHz);
          s.rotY = yaw;
          const targetHits = Math.min(16, Math.floor(p2 * 16.5) + 1);
          while (s.dramaticKoSlashIdx < targetHits) {
            gameAudio.playElasticPistonThump();
            s.shake = Math.max(s.shake, 0.58);
            spawnRing(ax + (Math.random() - 0.5) * 4, ay + 1.5 + Math.random() * 2.5, az + (Math.random() - 0.5) * 4, 7.8, '#f97316', 0.24, 0, yaw);
            spawnSparks(ax, ay + 2.2, az, 10, '#fb7185', 42, 3.4);
            destruction.spawnEmbers(ax, ay + 2.0, az, 8, '#ff5514', 28);
            s.dramaticKoSlashIdx++;
          }
          s.bossX = ax + Math.sin(nowSec * 44) * 0.55;
          s.bossY = ay + 1.2;
          s.bossZ = az + Math.cos(nowSec * 44) * 0.55;
          _vCamDesired.set(startHx + sideX * 10 + dirX * 4, startHy + 2.8, startHz + sideZ * 10 + dirZ * 4);
          camera.position.lerp(_vCamDesired, Math.min(1, rawDt * 12));
          camera.lookAt(ax, ay + 2.0, az);
        } else {
          const p3 = THREE.MathUtils.clamp((el - 1.7) / 1.1, 0, 1);
          dTimeScale = THREE.MathUtils.lerp(0.45, 1.0, p3);
          heroAnimRef.current.dramaticBeat = 3;
          heroAnimRef.current.dramaticProgress = p3;
          if (!s.dramaticKoImpactFired) {
            s.dramaticKoImpactFired = true;
            s.dramaticKoWhiteFlash = 0.11;
            s.shake = 1.6;
            gameAudio.playDramaticBassDrop();
            gameAudio.playCraterRumble(1.5);
            gameAudio.playVictoryFanfare();
            let nearB = -1;
            let bestD = 9999;
            for (let bi = 0; bi < CITY_LAYOUT.buildings.length; bi++) {
              const st = BUILDING_STRUCTURES[bi];
              if (!st || st.collapsed || st.collapsing) continue;
              const b = CITY_LAYOUT.buildings[bi];
              const d = Math.hypot(b.x - ax, b.z - az);
              if (d < bestD) {
                bestD = d;
                nearB = bi;
              }
            }
            if (nearB >= 0 && bestD < 85) {
              const nb = CITY_LAYOUT.buildings[nearB];
              applyBuildingDamage(nearB, 115, nb.x, 8, nb.z, -dirX, -dirZ, 8.0);
              fireManager.spawnFire(nb.x, 1.5, nb.z, 2.8);
            }
            destruction.spawnRoadCrater(ax, az, 12.8, 'fieryCrater', 20, true);
            fireManager.spawnFire(ax, ay + 0.3, az, 2.7);
            spawnMultiRingShockwave(ax, ay + 2.0, az, 36, '#f97316');
            impactText.spawn('SMASH!', ax, ay + 6.0, az, 7.0);
          }
          s.bossX = ax + dirX * (p3 * 45);
          s.bossY = ay + Math.sin(p3 * Math.PI) * 9 + 1.0;
          s.bossZ = az + dirZ * (p3 * 45);
          s.bossRotX += 15 * rawDt;
          _vCamDesired.set(ax + sideX * 26 - dirX * 14, ay + 9.5, az + sideZ * 26 - dirZ * 14);
          camera.position.lerp(_vCamDesired, Math.min(1, rawDt * 9));
          camera.lookAt(s.bossX, s.bossY + 1.5, s.bossZ);
        }
      } else if (hero === 'vector' && finVar === 3) {
        // VECTOR FINISHER 3 ("WHITE STORM LIGHTNING STAMP!"):
        // Beat 1 (0.8s): Activates Radiant White form bouncing playfully high into storm clouds off glowing white cloud pads!
        // Beat 2 (0.8s): Camera tracks high in storm sky as VECTOR reaches out & grabs a massive crackling golden sky lightning bolt!
        // Beat 3 (1.2s): Flips downward hurling & stamping the golden lightning bolt through villain into asphalt -> blinding white-gold explosion & deep burning 3D pit!
        const apexY = ay + 35;
        heroAnimRef.current.awakening = true;
        if (el < 0.8) {
          const p1 = el / 0.8;
          dTimeScale = 0.32;
          heroAnimRef.current.dramaticBeat = 1;
          heroAnimRef.current.dramaticProgress = p1;
          if (s.dramaticKoBeatFired < 1) {
            s.dramaticKoBeatFired = 1;
            gameAudio.playRadiantBeat();
            gameAudio.playRubberBounce();
          }
          const curY = THREE.MathUtils.lerp(ay + 2, apexY, 1 - Math.pow(1 - p1, 2.2)) + Math.abs(Math.sin(p1 * Math.PI * 2)) * 2.5;
          s.pos.set(ax - dirX * 2, curY, az - dirZ * 2);
          s.rotY = yaw;
          if (whiteCloudsRef.current) {
            whiteCloudsRef.current.visible = true;
            whiteCloudsRef.current.position.set(ax, ay + 16, az);
            whiteCloudsRef.current.rotation.y = nowSec * 1.4;
          }
          _vCamDesired.set(ax + sideX * 14 - dirX * 10, Math.max(ay + 3, curY - 4), az + sideZ * 14 - dirZ * 10);
          camera.position.lerp(_vCamDesired, Math.min(1, rawDt * 11));
          camera.lookAt(s.pos.x, curY + 1.5, s.pos.z);
        } else if (el < 1.6) {
          const p2 = (el - 0.8) / 0.8;
          dTimeScale = 0.28;
          heroAnimRef.current.dramaticBeat = 2;
          heroAnimRef.current.dramaticProgress = p2;
          s.pos.set(ax - dirX * 2, apexY, az - dirZ * 2);
          s.rotY = yaw;
          if (s.dramaticKoBeatFired < 2) {
            s.dramaticKoBeatFired = 2;
            gameAudio.playLightningStrike();
            triggerImpactLight(ax, apexY + 4, az, '#fde047', 1.1);
          }
          if (whiteCloudsRef.current) {
            whiteCloudsRef.current.visible = true;
            whiteCloudsRef.current.position.set(ax, ay + 24, az);
            whiteCloudsRef.current.rotation.y = nowSec * 1.6;
          }
          if (lightningSpearRef.current) {
            lightningSpearRef.current.visible = true;
            lightningSpearRef.current.position.set(s.pos.x, apexY + 3.2, s.pos.z);
            lightningSpearRef.current.rotation.set(0.32, yaw, Math.sin(nowSec * 32) * 0.1);
          }
          if (Math.random() < 0.8) {
            spawnSparks(s.pos.x, apexY + 2.5, s.pos.z, 5, '#fde047', 34, 3.2);
          }
          const orbA = yaw + p2 * 1.2;
          _vCamDesired.set(ax + Math.sin(orbA) * 14, apexY + 2, az + Math.cos(orbA) * 14);
          camera.position.lerp(_vCamDesired, Math.min(1, rawDt * 12));
          camera.lookAt(s.pos.x, apexY + 2.2, s.pos.z);
        } else {
          const p3 = THREE.MathUtils.clamp((el - 1.6) / 1.2, 0, 1);
          dTimeScale = THREE.MathUtils.lerp(0.45, 1.0, p3);
          heroAnimRef.current.dramaticBeat = 3;
          heroAnimRef.current.dramaticProgress = p3;
          const dropT = Math.min(1, p3 / 0.24);
          const curY = THREE.MathUtils.lerp(apexY, ay, dropT * dropT);
          s.pos.set(ax - dirX * 2, curY, az - dirZ * 2);
          if (lightningSpearRef.current) {
            lightningSpearRef.current.visible = dropT < 1;
            lightningSpearRef.current.position.set(ax, curY + 6, az);
            lightningSpearRef.current.rotation.set(0, yaw, 0);
          }
          if (dropT >= 1 && !s.dramaticKoImpactFired) {
            s.dramaticKoImpactFired = true;
            s.dramaticKoWhiteFlash = 0.12;
            s.shake = 1.65;
            gameAudio.playLightningStrike();
            gameAudio.playDramaticBassDrop();
            gameAudio.playCraterRumble(1.5);
            gameAudio.playVictoryFanfare();
            destruction.spawnRoadCrater(ax, az, 14.5, 'fieryCrater', 24, true);
            fireManager.spawnFire(ax, ay + 0.3, az, 2.8);
            fireManager.spawnFire(ax + sideX * 4, ay + 0.3, az + sideZ * 4, 2.0);
            spawnMultiRingShockwave(ax, ay + 1.5, az, 40, '#fde047');
            impactText.spawn('ZAP!', ax, ay + 6.5, az, 7.4);
          }
          s.bossX = ax;
          s.bossY = ay;
          s.bossZ = az;
          _vCamDesired.set(ax + sideX * 26 - dirX * 16, ay + 11, az + sideZ * 26 - dirZ * 16);
          camera.position.lerp(_vCamDesired, Math.min(1, rawDt * 9));
          camera.lookAt(ax, ay + 3.0, az);
        }
      } else {
        // VECTOR FINISHER 1 ("GIANT SKY FIST!"): Beat 1 (0.8s) -> Beat 2 (0.8s) -> Beat 3 (1.2s)
        const skyApexY = ay + 36;
        if (el < 0.8) {
          const p1 = el / 0.8;
          dTimeScale = 0.34;
          heroAnimRef.current.dramaticBeat = 1;
          heroAnimRef.current.dramaticProgress = p1;
          if (s.dramaticKoBeatFired < 1) {
            s.dramaticKoBeatFired = 1;
            gameAudio.playRetroJump();
            gameAudio.playImpactBassDrop();
            spawnRing(ax, ay + 0.5, az, 12, '#fb7185', 0.45);
          }
          // Vector leaps 35 units above the skyscrapers while camera tilts upward from street level!
          const curY = THREE.MathUtils.lerp(ay + 1.0, skyApexY, 1 - Math.pow(1 - p1, 2.4));
          s.pos.set(ax - dirX * 1.5, curY, az - dirZ * 1.5);
          s.rotY = yaw;
          s.bossX = ax;
          s.bossY = ay;
          s.bossZ = az;
          _vCamDesired.set(ax + sideX * 12 - dirX * 12, ay + 2.0, az + sideZ * 12 - dirZ * 12);
          camera.position.lerp(_vCamDesired, Math.min(1, rawDt * 12));
          camera.lookAt(s.pos.x, curY + 1.5, s.pos.z);
        } else if (el < 1.6) {
          const p2 = (el - 0.8) / 0.8;
          dTimeScale = 0.3;
          heroAnimRef.current.dramaticBeat = 2;
          heroAnimRef.current.dramaticProgress = p2;
          if (s.dramaticKoBeatFired < 2) {
            s.dramaticKoBeatFired = 2;
            gameAudio.playAwakeningRoar();
            gameAudio.playSizzleSteam();
          }
          // Hang at sky apex as right fist scales 8x crimson-black with red sparks & white steam clouds!
          s.pos.set(ax - dirX * 1.2, skyApexY, az - dirZ * 1.2);
          s.rotY = yaw;
          if (Math.random() < 0.8) {
            destruction.spawnEmbers(s.pos.x, skyApexY + 2.5, s.pos.z, 5, '#ef4444', 28);
            destruction.spawnDustCloud(s.pos.x, skyApexY + 1.8, s.pos.z, 2, 2.2, '#f8fafc');
            spawnSparks(s.pos.x, skyApexY + 2.4, s.pos.z, 4, '#ff2a4a', 30, 3.0);
          }
          const camH = THREE.MathUtils.lerp(ay + 22, skyApexY - 3.5, p2);
          _vCamDesired.set(
            s.pos.x + sideX * 9.5 + dirX * 5.5,
            camH,
            s.pos.z + sideZ * 9.5 + dirZ * 5.5,
          );
          camera.position.lerp(_vCamDesired, Math.min(1, rawDt * 10));
          camera.lookAt(s.pos.x, skyApexY + 2.2, s.pos.z);
        } else {
          const p3 = THREE.MathUtils.clamp((el - 1.6) / 1.2, 0, 1);
          dTimeScale = THREE.MathUtils.lerp(0.45, 1.0, p3);
          heroAnimRef.current.dramaticBeat = 3;
          heroAnimRef.current.dramaticProgress = p3;
          if (p3 < 0.24) {
            const dropT = p3 / 0.24;
            const curY = THREE.MathUtils.lerp(skyApexY, ay, dropT * dropT);
            s.pos.set(ax - dirX * 1.2, curY, az - dirZ * 1.2);
            s.bossX = ax;
            s.bossY = ay;
            s.bossZ = az;
            _vCamDesired.set(ax + sideX * 18 - dirX * 14, ay + 6.5, az + sideZ * 18 - dirZ * 14);
            camera.position.lerp(_vCamDesired, Math.min(1, rawDt * 14));
            camera.lookAt(ax, Math.max(ay + 2, curY), az);
          } else {
            const postT = (p3 - 0.24) / 0.76;
            if (!s.dramaticKoImpactFired) {
              s.dramaticKoImpactFired = true;
              // 120ms white impact flash + heavy shake + wide ring of upturned 3D road slabs + glowing cracks!
              s.dramaticKoWhiteFlash = 0.12;
              s.shake = 1.6;
              gameAudio.playDramaticBassDrop();
              gameAudio.playCraterRumble(1.5);
              gameAudio.playChiptuneExplosion();
              gameAudio.playVictoryFanfare();
              triggerImpactLight(ax, ay + 4.0, az, '#ff2a4a', 0.9);
              destruction.spawnRoadCrater(ax, az, 12.8, 'fieryCrater', 24, true);
              fireManager.spawnFire(ax, ay + 0.3, az, 2.7);
              for (let f = 0; f < 6; f++) {
                const a = (f / 6) * Math.PI * 2;
                destruction.spawnScorchTrench(
                  ax + Math.sin(a) * 11,
                  az + Math.cos(a) * 11,
                  a,
                  3.2,
                  14,
                  'scorchTrench',
                );
              }
              destruction.spawnDustCloud(ax, ay + 1.8, az, 16, 3.8, '#f8fafc');
              destruction.spawnEmbers(ax, ay + 1.6, az, 32, '#ef4444', 36);
              spawnMultiRingShockwave(ax, ay + 1.4, az, 34, '#ef4444');
              impactText.spawn('SMASH!', ax, ay + 6.0, az, 7.0);
            }
            s.pos.set(ax - dirX * 2.2, getGroundHeight(ax - dirX * 2.2, az - dirZ * 2.2), az - dirZ * 2.2);
            s.bossX = ax + dirX * (postT * 22);
            s.bossY = ay + Math.sin(postT * Math.PI) * 8 + 0.6;
            s.bossZ = az + dirZ * (postT * 22);
            s.bossRotX += 14 * rawDt;
            s.bossRotZ += 10 * rawDt;
            _vCamDesired.set(
              ax + sideX * 26 - dirX * 18,
              ay + THREE.MathUtils.lerp(7, 13, postT),
              az + sideZ * 26 - dirZ * 18,
            );
            camera.position.lerp(_vCamDesired, Math.min(1, rawDt * 8));
            camera.lookAt(ax, ay + 3.0, az);
          }
          s.rotY = yaw;
        }
      }

      // Apply heavy cinematic camera shake
      if (s.shake > 0.01) {
        const mag = s.shake * 0.72;
        camera.position.x += (Math.random() - 0.5) * mag;
        camera.position.y += (Math.random() - 0.5) * mag;
      }

      // Keep 60% sky dim active during Dramatic KO Finisher!
      ultDimRef.current = THREE.MathUtils.lerp(ultDimRef.current, 1.0, Math.min(1, rawDt * 6));

      // Sync hero & target villain transforms during cinematic
      if (playerGroupRef.current) {
        playerGroupRef.current.position.copy(s.pos);
        playerGroupRef.current.rotation.y = s.rotY;
      }
      const koGrp = villainGroupRefs.current[s.koVillainIdx];
      if (koGrp) {
        koGrp.visible = true;
        koGrp.position.set(s.bossX, s.bossY, s.bossZ);
        koGrp.rotation.order = 'YXZ';
        koGrp.rotation.set(s.bossRotX, s.bossRotY, s.bossRotZ);
      }
      villainPlateRefs.current[s.koVillainIdx].current.visible = false;

      // Advance DestructionManager, Collapsing Skyscrapers & Persistent Fires smoothly!
      const simDt = rawDt * dTimeScale;
      updateCollapsingBuildings(rawDt);
      destruction.update(simDt, s.pos.x, s.pos.z, camera.position.x, camera.position.z);
      debrisPhysics.update(simDt, destruction);
      fireManager.update(rawDt, camera.position.x, camera.position.z);
      impactText.update(rawDt);

      updateInstancedRings(simDt);
      for (let i = 0; i < domesRef.current.length; i++) {
        const d = domesRef.current[i];
        const mesh = domeRefs.current[i];
        if (!mesh) continue;
        if (!d.active) {
          mesh.visible = false;
          continue;
        }
        d.life -= simDt;
        if (d.life <= 0) {
          d.active = false;
          mesh.visible = false;
          continue;
        }
        const prog = 1 - d.life / d.maxLife;
        const rad = THREE.MathUtils.lerp(0.7, d.maxRadius, 1 - Math.pow(1 - prog, 3));
        mesh.visible = true;
        mesh.position.set(d.x, d.y, d.z);
        mesh.scale.set(rad, rad, rad);
        const mat = domeMats[i];
        mat.uniforms.uColor.value.set(d.color);
        mat.uniforms.uProgress.value = prog;
        mat.uniforms.uOpacity.value = Math.pow(1 - prog, 1.05) * 0.86;
        mat.uniforms.uTime.value = (d.maxLife - d.life) * 2.4;
      }
      const spMesh = sparkMeshRef.current;
      if (spMesh) {
        for (let i = 0; i < sparksRef.current.length; i++) {
          const sp = sparksRef.current[i];
          if (!sp.active) {
            _dummy.position.set(0, -999, 0);
            _dummy.scale.set(0.001, 0.001, 0.001);
            _dummy.updateMatrix();
            spMesh.setMatrixAt(i, _dummy.matrix);
            continue;
          }
          sp.life -= simDt;
          if (sp.life <= 0) {
            sp.active = false;
            _dummy.position.set(0, -999, 0);
            _dummy.scale.set(0.001, 0.001, 0.001);
            _dummy.updateMatrix();
            spMesh.setMatrixAt(i, _dummy.matrix);
            continue;
          }
          sp.x += sp.dx * sp.speed * simDt;
          sp.y += sp.dy * sp.speed * simDt;
          sp.z += sp.dz * sp.speed * simDt;
          const ratio = sp.life / sp.maxLife;
          _dummy.position.set(sp.x, sp.y, sp.z);
          _vA.set(sp.dx, sp.dy, sp.dz).normalize();
          _quatA.setFromUnitVectors(_upVec, _vA);
          _dummy.quaternion.copy(_quatA);
          _dummy.scale.set(0.12 * ratio, sp.len * ratio, 0.12 * ratio);
          _dummy.updateMatrix();
          spMesh.setMatrixAt(i, _dummy.matrix);
          _color.set(sp.color);
          spMesh.setColorAt(i, _color);
        }
        spMesh.instanceMatrix.needsUpdate = true;
        if (spMesh.instanceColor) spMesh.instanceColor.needsUpdate = true;
      }
      lightningPool.update(rawDt);
      beamPool.endFrame();
      updateImpactLightPool(rawDt);

      // Sync HUD every frame during Dramatic KO for crisp 220ms B&W / 120ms white flashes!
      const hud = hudTelemetryRef.current;
      hud.dramaticFinishReady = false;
      hud.dramaticKoTimer = Math.max(0, 2.8 - el);
      hud.dramaticKoTitle = s.dramaticKoTitle;
      hud.dramaticKoBwFlash = s.dramaticKoBwFlash;
      hud.dramaticKoWhiteFlash = s.dramaticKoWhiteFlash;
      hud.dramaticKoEmeraldTint = s.dramaticKoEmeraldTint;
      hud.impactFlash = s.impactFlash;
      hud.bossHp = 0;
      hud.score = s.score;
      hud.hp = Math.ceil(s.hp);
      syncHudThrottled(rawDt, s.dramaticKoBwFlash > 0.16 || s.dramaticKoWhiteFlash > 0.08);

      // AFTERMATH at 2.8s: Restore normal camera, keep all permanent craters, open Wave Upgrade / Endless menu!
      if (el >= 2.8) {
        s.dramaticKoActive = false;
        s.dramaticKoElapsed = 0;
        s.dramaticKoBwFlash = 0;
        s.dramaticKoWhiteFlash = 0;
        s.bossActive = false;
        heroAnimRef.current.dramaticBeat = 0;
        heroAnimRef.current.dramaticProgress = 0;
        if (dramaticSphereRef.current) dramaticSphereRef.current.visible = false;
        if (dramaticDownBeamRef.current) dramaticDownBeamRef.current.visible = false;
        if (dramaticClonesGroupRef.current) dramaticClonesGroupRef.current.visible = false;
        if (dramaticWindDomeRef.current) dramaticWindDomeRef.current.visible = false;
        if (dramaticCosmicDomeRef.current) dramaticCosmicDomeRef.current.visible = false;
        if (dramaticNineLinesRef.current) dramaticNineLinesRef.current.visible = false;
        if (dragonCoilRef.current) dragonCoilRef.current.visible = false;
        if (emeraldTornadoRef.current) emeraldTornadoRef.current.visible = false;
        if (lightningSpearRef.current) lightningSpearRef.current.visible = false;
        if (whiteCloudsRef.current) whiteCloudsRef.current.visible = false;
        if (omniGhostsRef.current) omniGhostsRef.current.visible = false;
        if (beamGroupRef.current) beamGroupRef.current.visible = false;
        if (beamOuterRef.current) {
          (beamOuterRef.current.material as THREE.MeshBasicMaterial).color.set('#38bdf8');
        }
        if (koSkyBeamRef.current) koSkyBeamRef.current.visible = false;
        s.dramaticKoEmeraldTint = 0;
        const koDoneGrp = villainGroupRefs.current[s.koVillainIdx];
        if (koDoneGrp) koDoneGrp.visible = false;
        if (villainsRef.current[s.koVillainIdx]) {
          villainsRef.current[s.koVillainIdx].active = false;
          villainsRef.current[s.koVillainIdx].hp = 0;
        }
        ultDimRef.current = 0;

        // Place hero cleanly back on the street beside the permanent finisher crater!
        const safeX = THREE.MathUtils.clamp(ax - dirX * 10, -145, 145);
        const safeZ = THREE.MathUtils.clamp(az - dirZ * 10, -145, 145);
        s.pos.set(safeX, getGroundHeight(safeX, safeZ), safeZ);
        s.vel.set(0, 0, 0);
        s.grounded = true;
        s.flying = false;
        s.camYaw = yaw;
        s.camPitch = 0.22;
        if (playerGroupRef.current) {
          playerGroupRef.current.position.copy(s.pos);
          playerGroupRef.current.rotation.y = yaw;
        }

        hud.dramaticKoTimer = 0;
        hud.dramaticKoBwFlash = 0;
        hud.dramaticKoWhiteFlash = 0;
        hud.dramaticKoEmeraldTint = 0;
        hud.bossActive = false;
        onHudSync();

        const defeated = s.dramaticKoPendingWave;
        s.dramaticKoPendingWave = 0;
        startVictoryPoseSequence(defeated);
      }
      return;
    }

    // 1.2s DRAMATIC SLOW-MOTION KO FINISHER (boss tumbles backward smashing props -> bright sky light beam!)
    let timeScale = 1.0;
    if (s.bossKoSlowMoTimer > 0) {
      s.bossKoSlowMoTimer -= rawDt;
      timeScale = 0.28;
      const koDt = rawDt * 0.55;
      const koFloor = getGroundHeight(s.bossX, s.bossZ) + 0.45;
      s.bossVy += getConfig('gravity') * koDt;
      s.bossX += s.bossVx * koDt;
      s.bossY = Math.max(koFloor, s.bossY + s.bossVy * koDt);
      s.bossZ += s.bossVz * koDt;
      s.bossRotX += 11 * koDt;
      s.bossRotZ += 8 * koDt;
      if (s.bossY <= koFloor + 0.05 && Math.abs(s.bossVy) > 4) {
        s.bossVy = -s.bossVy * 0.4;
        destruction.spawnDustCloud(s.bossX, 0.6, s.bossZ, 4, 1.8, '#94a3b8');
      }
      // Smash nearby cars & lamps along ragdoll trajectory!
      for (let i = 0; i < carsRef.current.length; i++) {
        const c = carsRef.current[i];
        if (!c.launched && Math.hypot(c.x - s.bossX, c.z - s.bossZ) < 5.5) {
          c.launched = true;
          c.isSleeping = false;
          c.vx = s.bossVx * 0.6 + (Math.random() - 0.5) * 10;
          c.vy = 14;
          c.vz = s.bossVz * 0.6 + (Math.random() - 0.5) * 10;
          c.angX = 8;
          c.angZ = 9;
          gameAudio.playMeleePunch();
        }
      }
      for (let i = 0; i < breakLampsRef.current.length; i++) {
        const lp = breakLampsRef.current[i];
        if (!lp.broken && Math.hypot(lp.x - s.bossX, lp.z - s.bossZ) < 4.5) {
          lp.broken = true;
          lp.vx = s.bossVx * 0.5;
          lp.vy = 12;
          lp.vz = s.bossVz * 0.5;
          lp.avx = 8;
          lp.sparkTimer = 15;
        }
      }
      const koGrp2 = villainGroupRefs.current[s.koVillainIdx];
      if (koGrp2) {
        koGrp2.visible = true;
        koGrp2.position.set(s.bossX, s.bossY, s.bossZ);
        koGrp2.rotation.set(s.bossRotX, s.bossRotY, s.bossRotZ);
      }
      villainPlateRefs.current[s.koVillainIdx].current.visible = false;
      // Bright vertical beam of light into the sky in final 0.45s!
      if (s.bossKoSlowMoTimer <= 0.45 && !s.bossKoSkyBeamFired) {
        s.bossKoSkyBeamFired = true;
        s.impactFlash = 0.95;
        gameAudio.playImpactBassDrop();
        spawnDome(s.bossX, s.bossY + 2, s.bossZ, 26, '#fef08a', 0.5);
        spawnRing(s.bossX, 0.8, s.bossZ, 40, '#ffffff', 0.55);
      }
      if (koSkyBeamRef.current) {
        const showBeam = s.bossKoSlowMoTimer <= 0.45 && s.bossKoSlowMoTimer > 0;
        koSkyBeamRef.current.visible = showBeam;
        if (showBeam) {
          const beamW = 3.5 + (0.45 - s.bossKoSlowMoTimer) * 14;
          koSkyBeamRef.current.position.set(s.bossX, 65, s.bossZ);
          koSkyBeamRef.current.scale.set(beamW, 1, beamW);
        }
      }
      // Dramatic KO tracking camera orbiting the flying boss!
      _vCamDesired.set(
        s.bossX + Math.sin(nowSec * 2.2) * 18,
        Math.max(5, s.bossY + 7),
        s.bossZ + Math.cos(nowSec * 2.2) * 18,
      );
      camera.position.lerp(_vCamDesired, Math.min(1, rawDt * 8));
      camera.lookAt(s.bossX, s.bossY + 2.2, s.bossZ);
      destruction.update(koDt, s.pos.x, s.pos.z);
      hitImpact.update(koDt, camera);
      impactText.update(rawDt);

      if (s.bossKoSlowMoTimer <= 0) {
        s.bossActive = false;
        if (koSkyBeamRef.current) koSkyBeamRef.current.visible = false;
        const defeated = s.bossKoPendingWave;
        s.bossKoPendingWave = 0;
        startVictoryPoseSequence(defeated);
      }
      return;
    } else if (koSkyBeamRef.current) {
      koSkyBeamRef.current.visible = false;
    }

    // ========================================================================
    // 3.8-SECOND LIVE 3D HERO VICTORY POSE SEQUENCE (Post-Boss / Wave Defeat!)
    // Uses the live 3D HeroAvatar performing a signature hero pose on a sweeping
    // low-angle hero-orbit camera + celebratory light pillar & energy rings!
    // ========================================================================
    if (s.victoryPoseActive) {
      s.victoryPoseElapsed += rawDt;
      const vt = s.victoryPoseElapsed;
      const vHero = s.victoryPoseHeroId;
      const vp = VICTORY_POSE_PROFILES[vHero];
      const ax = s.victoryPoseAnchorX;
      const ay = s.victoryPoseAnchorY;
      const az = s.victoryPoseAnchorZ;
      const yaw = s.victoryPoseYaw;

      s.impactFlash = Math.max(0, s.impactFlash - rawDt * 2.6);
      s.chromaticFlash = Math.max(0, s.chromaticFlash - rawDt * 3);
      darkMoodRef.current = THREE.MathUtils.lerp(darkMoodRef.current, 0.14, Math.min(1, rawDt * 4));
      ultDimRef.current = THREE.MathUtils.lerp(ultDimRef.current, 0.08, Math.min(1, rawDt * 4));

      // Lock winning hero cleanly at victory spotlight anchor
      if (playerGroupRef.current) {
        playerGroupRef.current.visible = true;
        playerGroupRef.current.position.set(ax, ay, az);
        playerGroupRef.current.rotation.set(0, yaw, 0);
      }
      playerPlateRef.current.visible = false;

      // Drive winning hero's signature 3D victory choreography!
      const ha = heroAnimRef.current;
      ha.victoryPoseActive = true;
      ha.victoryPoseElapsed = vt;
      ha.speed = 0;
      ha.grounded = true;
      ha.flying = false;
      ha.dashing = false;
      ha.isBlocking = false;
      ha.isPowerCharging = false;
      ha.attackAnimId = 'none';
      ha.attackPhase = 'none';
      ha.introShot = 0;
      ha.dramaticBeat = 0;
      ha.hurtTimer = 0;

      // Position active P2 partner hero beside P1 striking their own victory pose!
      if (partnerGroupRef.current) {
        if (s.partnerActive && !s.partnerDowned) {
          const rightX = Math.cos(yaw);
          const rightZ = -Math.sin(yaw);
          const backX = Math.sin(yaw);
          const backZ = Math.cos(yaw);
          const px2 = ax + rightX * 2.15 + backX * 1.15;
          const pz2 = az + rightZ * 2.15 + backZ * 1.15;
          partnerGroupRef.current.visible = true;
          partnerGroupRef.current.position.set(px2, getGroundHeight(px2, pz2), pz2);
          partnerGroupRef.current.rotation.set(0, yaw - 0.18, 0);
          partnerPlateRef.current.visible = false;
          const pa = partnerAnimRef.current;
          pa.victoryPoseActive = true;
          pa.victoryPoseElapsed = Math.max(0, vt - 0.2);
          pa.speed = 0;
          pa.grounded = true;
          pa.flying = false;
          pa.attackAnimId = 'none';
          pa.attackPhase = 'none';
          pa.introShot = 0;
          pa.dramaticBeat = 0;
        } else {
          partnerGroupRef.current.visible = false;
        }
      }

      // Celebratory 3D Victory Light Column & Rotating Ground Halo
      if (victoryStageVfxRef.current) {
        victoryStageVfxRef.current.visible = true;
        victoryStageVfxRef.current.position.set(ax, ay, az);
        if (victoryPillarMatRef.current) {
          victoryPillarMatRef.current.color.set(vp.accentColor);
          victoryPillarMatRef.current.opacity = 0.22 + Math.sin(vt * 4.5) * 0.06;
        }
        if (victoryRingMatRef.current) {
          victoryRingMatRef.current.color.set(vp.secondaryColor);
        }
        if (victoryOrbitRingRef.current) {
          victoryOrbitRingRef.current.rotation.z = vt * 1.65;
          const pulse = 1 + Math.sin(vt * 5.0) * 0.07;
          victoryOrbitRingRef.current.scale.set(pulse, pulse, 1);
        }
      }

      // Two celebratory particle & shockwave bursts (opening flare + pose lock-in!)
      if (s.victoryPoseBurstStage === 0) {
        s.victoryPoseBurstStage = 1;
        spawnRing(ax, ay + 0.25, az, 12, vp.accentColor, 0.65);
        spawnSparks(ax, ay + 1.4, az, 20, vp.secondaryColor, 18, 2.2);
        triggerImpactLight(ax, ay + 2.5, az, vp.accentColor, 0.85);
      } else if (s.victoryPoseBurstStage === 1 && vt >= 0.92) {
        s.victoryPoseBurstStage = 2;
        spawnRing(ax, ay + 0.35, az, 16, vp.secondaryColor, 0.72);
        spawnSparks(ax, ay + 1.8, az, 24, vp.accentColor, 20, 2.5);
        triggerImpactLight(ax, ay + 2.8, az, vp.secondaryColor, 1.0);
      }

      // Smooth sweeping low-angle hero-orbit victory camera
      const cf = computeVictoryCameraFrame(vHero, vt, ax, ay, az, yaw);
      const lerpAlpha = vt < 0.08 ? 1 : Math.min(1, rawDt * 7.5);
      _vCamDesired.set(cf.camX, cf.camY, cf.camZ);
      camera.position.lerp(_vCamDesired, lerpAlpha);
      camera.lookAt(cf.lookX, cf.lookY, cf.lookZ);
      const pCam = camera as THREE.PerspectiveCamera;
      pCam.fov = THREE.MathUtils.lerp(pCam.fov, cf.fov, Math.min(1, rawDt * 8));
      pCam.updateProjectionMatrix();

      // Keep floating particles/rings/damage sprites animating cleanly during victory pose
      updateInstancedRings(rawDt);
      damagePool.update(rawDt);
      destruction.update(rawDt, ax, az);

      // Update spark streaks so celebratory sparks fly cleanly!
      const spMesh = sparkMeshRef.current;
      if (spMesh) {
        for (let i = 0; i < sparksRef.current.length; i++) {
          const sp = sparksRef.current[i];
          if (!sp.active) {
            _dummy.position.set(0, -999, 0);
            _dummy.scale.set(0.001, 0.001, 0.001);
            _dummy.updateMatrix();
            spMesh.setMatrixAt(i, _dummy.matrix);
            continue;
          }
          sp.life -= rawDt;
          if (sp.life <= 0) {
            sp.active = false;
            _dummy.position.set(0, -999, 0);
            _dummy.scale.set(0.001, 0.001, 0.001);
            _dummy.updateMatrix();
            spMesh.setMatrixAt(i, _dummy.matrix);
            continue;
          }
          sp.x += sp.dx * sp.speed * rawDt;
          sp.y += (sp.dy * sp.speed + 2.4) * rawDt;
          sp.z += sp.dz * sp.speed * rawDt;
          const ratio = sp.life / sp.maxLife;
          _dummy.position.set(sp.x, sp.y, sp.z);
          _vA.set(sp.dx, sp.dy + 0.3, sp.dz).normalize();
          _quatA.setFromUnitVectors(_upVec, _vA);
          _dummy.quaternion.copy(_quatA);
          _dummy.scale.set(0.28 * ratio, sp.len * ratio, 1);
          _dummy.updateMatrix();
          spMesh.setMatrixAt(i, _dummy.matrix);
          _color.set(sp.color);
          spMesh.setColorAt(i, _color);
        }
        spMesh.instanceMatrix.needsUpdate = true;
        if (spMesh.instanceColor) spMesh.instanceColor.needsUpdate = true;
      }

      // Sync victory HUD timer & allow Space / Enter / button skip after 0.55s
      const hud = hudTelemetryRef.current;
      hud.victoryPoseActive = true;
      hud.victoryPoseElapsed = vt;
      hud.victoryPoseHeroId = vHero;
      hud.victoryPoseWave = s.victoryPosePendingWave;
      hud.victoryPoseFinal = s.victoryPosePendingWave === 6;
      hud.score = s.score;
      syncHudThrottled(rawDt, vt < 0.08);

      const skipKey = Boolean(actions.tap || actions.confirm);
      const userSkipped =
        canSkipVictoryPose(vt) && (s.victoryPoseSkipRequested || skipKey);
      if (isVictoryPoseComplete(vt) || userSkipped) {
        const defeated = s.victoryPosePendingWave;
        s.victoryPoseActive = false;
        s.victoryPosePendingWave = 0;
        s.victoryPoseSkipRequested = false;
        s.victoryShowcaseElapsed = 0;
        hud.victoryPoseActive = false;
        if (defeated !== 6) {
          ha.victoryPoseActive = false;
          partnerAnimRef.current.victoryPoseActive = false;
          if (victoryStageVfxRef.current) victoryStageVfxRef.current.visible = false;
        }
        onHudSync();
        onBossDefeated(defeated);
      }
      return;
    }

    // ========================================================================
    // 2.1-SECOND DUAL TAG-TEAM ULTIMATE CINEMATIC (Key H at 100% Energy!)
    // Both Heroes teleport side-by-side -> Wide Two-Shot + Split-Banner -> Combined Dual Q Blast (1.8x DMG)!
    // ========================================================================
    if (s.tagUltActive) {
      s.tagUltElapsed += rawDt;
      const el = s.tagUltElapsed;
      const ax = s.tagUltAnchorX;
      const ay = s.tagUltAnchorY;
      const az = s.tagUltAnchorZ;
      const dirX = s.tagUltDirX;
      const dirZ = s.tagUltDirZ;
      const yaw = s.tagUltYaw;
      const sideX = -dirZ;
      const sideZ = dirX;
      const h1 = s.tagUltHero1;
      const h2 = s.tagUltHero2;

      s.impactFlash = Math.max(0, s.impactFlash - rawDt * 3.0);
      s.chromaticFlash = Math.max(0, s.chromaticFlash - rawDt);
      s.shake = Math.max(0, s.shake - rawDt * 2.2);

      // Keep both heroes locked side-by-side 16 units in front of the boss facing them!
      const h1x = THREE.MathUtils.clamp(ax - dirX * 16 - sideX * 2.1, -155, 155);
      const h1z = THREE.MathUtils.clamp(az - dirZ * 16 - sideZ * 2.1, -155, 155);
      const h2x = THREE.MathUtils.clamp(ax - dirX * 16 + sideX * 2.1, -155, 155);
      const h2z = THREE.MathUtils.clamp(az - dirZ * 16 + sideZ * 2.1, -155, 155);
      const h1y = getGroundHeight(h1x, h1z);
      const h2y = getGroundHeight(h2x, h2z);
      s.pos.set(h1x, h1y, h1z);
      s.rotY = yaw;
      s.partnerPos.set(h2x, h2y, h2z);
      s.partnerRotY = yaw;

      const qAnimFor = (hid: HeroId): AttackAnimId =>
        hid === 'titan'
          ? 'titan_q'
          : hid === 'solaris'
            ? 'solaris_q'
            : hid === 'kaze'
              ? 'kaze_q'
              : hid === 'aether'
                ? 'aether_q'
                : hid === 'kensai'
                  ? 'kensai_q'
                  : 'vector_q';

      const tScale = el < 0.85 ? 0.28 : THREE.MathUtils.lerp(0.55, 1.0, (el - 0.85) / 1.25);
      const simDt = rawDt * tScale;

      heroAnimRef.current.attackAnimId = qAnimFor(h1);
      heroAnimRef.current.attackPhase = el < 0.85 ? 'windup' : el < 1.75 ? 'active' : 'recovery';
      heroAnimRef.current.attackProgress = Math.min(1, el / 2.1);
      heroAnimRef.current.ultimateGlow = 1.0;
      heroAnimRef.current.colossusStage = h1 === 'vector' ? (el < 0.85 ? 2 : 4) : 0;

      partnerAnimRef.current.attackAnimId = qAnimFor(h2);
      partnerAnimRef.current.attackPhase = el < 0.85 ? 'windup' : el < 1.75 ? 'active' : 'recovery';
      partnerAnimRef.current.attackProgress = Math.min(1, el / 2.1);
      partnerAnimRef.current.ultimateGlow = 1.0;
      partnerAnimRef.current.colossusStage = h2 === 'vector' ? (el < 0.85 ? 2 : 4) : 0;

      if (el < 0.85) {
        // Phase 1: Wide Dramatic Two-Shot framing BOTH heroes side-by-side charging their Ultimates!
        const p1 = el / 0.85;
        if (Math.random() < 0.85) {
          spawnInwardSwirl(h1x, h1y + 1.5, h1z, 3, HERO_MAP[h1].accentColor, 5.2);
          spawnInwardSwirl(h2x, h2y + 1.5, h2z, 3, HERO_MAP[h2].accentColor, 5.2);
          destruction.spawnGravityLiftPebbles((h1x + h2x) * 0.5, ay + 0.2, (h1z + h2z) * 0.5, 2);
        }
        const midX = (h1x + h2x) * 0.5;
        const midZ = (h1z + h2z) * 0.5;
        const dist = THREE.MathUtils.lerp(8.4, 6.2, p1);
        _vCamDesired.set(
          midX + dirX * dist + sideX * THREE.MathUtils.lerp(-2.4, 2.4, p1),
          ay + 1.75,
          midZ + dirZ * dist + sideZ * THREE.MathUtils.lerp(-2.4, 2.4, p1),
        );
        camera.position.lerp(_vCamDesired, Math.min(1, rawDt * 14));
        camera.lookAt(midX, ay + 1.55, midZ);
      } else {
        // Phase 2: Fire BOTH Q Ultimates simultaneously into the boss for 1.8x damage + heavy craters!
        if (!s.tagUltFired) {
          s.tagUltFired = true;
          s.impactFlash = 0.95;
          s.chromaticFlash = 0.09;
          s.shake = 1.55;
          s.tagUltBeamTimer = 1.1;
          gameAudio.playTagTeamBurst();
          gameAudio.playCraterRumble(1.5);
          gameAudio.playChiptuneExplosion();

          const fireHeroUltEffect = (hid: HeroId, ox: number, oy: number, oz: number) => {
            const col = HERO_MAP[hid].accentColor;
            triggerImpactLight(ax, ay + 3.0, az, col, 0.75);
            spawnMultiRingShockwave(ox + dirX * 4, oy + 1.6, oz + dirZ * 4, 14, col);
            if (hid === 'titan') {
              s.coneBlastTimer = 0.9;
              for (let st = 6; st <= 22; st += 8) {
                destruction.spawnRoadCrater(ox + dirX * st, oz + dirZ * st, 6.5, 'crater', 10);
              }
            } else if (hid === 'solaris') {
              s.beamTimer = 1.1;
              s.beamDir.set(dirX, 0, dirZ).normalize();
              destruction.spawnScorchTrench(
                (ox + ax) * 0.5,
                (oz + az) * 0.5,
                yaw,
                5.0,
                22,
                'scorchTrench',
              );
            } else if (hid === 'kaze') {
              spawnProjectile(
                true,
                'vortex',
                ox + dirX * 2.5,
                oy + 2.0,
                oz + dirZ * 2.5,
                dirX * 36,
                0,
                dirZ * 36,
                2.8,
                80,
                38,
                1.1,
                '#22d3ee',
              );
              destruction.spawnScorchTrench((ox + ax) * 0.5, (oz + az) * 0.5, yaw, 4.8, 18, 'windGouge');
            } else if (hid === 'vector') {
              destruction.spawnRoadCrater(ax, az, 11.2, 'fieryCrater', 18);
              destruction.spawnEmbers(ax, ay + 1.8, az, 26, '#ff5514', 34);
              spawnDome(ax, ay + 1.8, az, 16, '#f97316', 0.55);
            } else if (hid === 'aether') {
              spawnProjectile(
                true,
                'violetSphere',
                ox + dirX * 3.0,
                oy + 2.2,
                oz + dirZ * 3.0,
                dirX * 38,
                0,
                dirZ * 38,
                3.2,
                85,
                40,
                1.1,
                '#a855f7',
              );
              destruction.spawnScorchTrench((ox + ax) * 0.5, (oz + az) * 0.5, yaw, 5.4, 22, 'violetTrail');
            } else {
              // Kensai Emerald Wyrm Surge
              spawnProjectile(
                true,
                'emeraldDragon',
                ox + dirX * 3.0,
                oy + 2.0,
                oz + dirZ * 3.0,
                dirX * 42,
                0,
                dirZ * 42,
                3.4,
                85,
                40,
                1.1,
                '#10b981',
              );
              destruction.spawnScorchTrench((ox + ax) * 0.5, (oz + az) * 0.5, yaw, 5.4, 22, 'emeraldTrail');
            }
          };

          fireHeroUltEffect(h1, h1x, h1y, h1z);
          fireHeroUltEffect(h2, h2x, h2y, h2z);

          // Combined 1.8x Ultimate Damage + Twin Overlapping Persistent Craters!
          destruction.spawnRoadCrater(ax, az, 12.2, 'fieryCrater', 20);
          spawnMultiRingShockwave(ax, ay + 2.0, az, 32, HERO_MAP[h1].accentColor);
          spawnMultiRingShockwave(ax, ay + 2.4, az, 26, HERO_MAP[h2].accentColor);
          impactText.spawn('BOOM!', ax, ay + 5.8, az, 7.2);
          s.lastHitWasQ = true;
          applyPlayerBlast(ax, ay + 2.0, az, 24, 485, 68, '#fef08a', 0);
          s.lastHitWasQ = false;
          // If the Dual Tag-Team Ult triggered Dramatic KO on a 0 HP boss, hand over immediately!
          if (s.dramaticKoActive) {
            s.tagUltActive = false;
            return;
          }
        }

        const p2 = THREE.MathUtils.clamp((el - 0.85) / 1.25, 0, 1);
        // Show twin beam visual connecting both heroes to the impact point!
        if (partnerBeamRef.current) {
          partnerBeamRef.current.visible = el < 1.85;
          partnerBeamRef.current.position.set(h2x, h2y + 1.5, h2z);
          partnerBeamRef.current.lookAt(ax, ay + 2.0, az);
          const bLen = Math.max(4, Math.hypot(ax - h2x, az - h2z));
          partnerBeamRef.current.scale.set(1.25, 1.25, bLen);
        }
        if (beamGroupRef.current) {
          beamGroupRef.current.visible = el < 1.85;
          beamGroupRef.current.position.set(h1x, h1y + 1.5, h1z);
          beamGroupRef.current.lookAt(ax, ay + 2.0, az);
          if (beamCoreRef.current && beamOuterRef.current) {
            beamCoreRef.current.scale.set(1.3, 1.3, 44);
            beamCoreRef.current.position.z = 22;
          }
        }
        if (Math.random() < 0.7) {
          spawnSparks(ax, ay + 2.2, az, 5, HERO_MAP[h1].accentColor, 38, 3.4);
          spawnSparks(ax, ay + 2.2, az, 5, HERO_MAP[h2].accentColor, 38, 3.4);
        }
        _vCamDesired.set(
          ax + sideX * 26 - dirX * 14,
          ay + THREE.MathUtils.lerp(6.5, 11.5, p2),
          az + sideZ * 26 - dirZ * 14,
        );
        camera.position.lerp(_vCamDesired, Math.min(1, rawDt * 9));
        camera.lookAt(ax, ay + 2.4, az);
      }

      if (s.shake > 0.01) {
        const mag = s.shake * 0.65;
        camera.position.x += (Math.random() - 0.5) * mag;
        camera.position.y += (Math.random() - 0.5) * mag;
      }

      if (playerGroupRef.current) {
        playerGroupRef.current.position.copy(s.pos);
        playerGroupRef.current.rotation.y = s.rotY;
      }
      if (partnerGroupRef.current) {
        partnerGroupRef.current.visible = true;
        partnerGroupRef.current.position.copy(s.partnerPos);
        partnerGroupRef.current.rotation.y = s.partnerRotY;
      }

      destruction.update(simDt, s.pos.x, s.pos.z);
      impactText.update(rawDt);

      const hud = hudTelemetryRef.current;
      hud.tagUltTimer = Math.max(0, 2.1 - el);
      hud.tagUltHero1 = h1;
      hud.tagUltHero2 = h2;
      hud.impactFlash = s.impactFlash;
      hud.chromaticFlash = s.chromaticFlash;
      hud.bossHp = Math.max(0, Math.ceil(s.bossHp));
      hud.score = s.score;
      syncHudThrottled(rawDt);

      if (el >= 2.1) {
        s.tagUltActive = false;
        s.tagUltElapsed = 0;
        s.beamTimer = 0;
        if (beamGroupRef.current) beamGroupRef.current.visible = false;
        if (partnerBeamRef.current) partnerBeamRef.current.visible = false;
        heroAnimRef.current.attackAnimId = 'none';
        heroAnimRef.current.attackPhase = 'none';
        heroAnimRef.current.colossusStage = 0;
        partnerAnimRef.current.attackAnimId = 'none';
        partnerAnimRef.current.attackPhase = 'none';
        partnerAnimRef.current.colossusStage = 0;
        s.camYaw = yaw;
        hud.tagUltTimer = 0;
        onHudSync();
      }
      return;
    } else if (partnerBeamRef.current && s.partnerBeamTimer <= 0) {
      partnerBeamRef.current.visible = false;
    }

    // EMERGENCY BACKUP FIGHTER TRIGGER (<30% HP from Wave 3 onward, once per wave -> 0.1x slow-motion!)
    if (
      waveNumber >= 3 &&
      !s.emergencyBackupUsedThisWave &&
      !s.emergencyBackupWaiting &&
      s.hp > 0 &&
      s.hp < s.maxHp * 0.3 &&
      s.bossActive &&
      !s.clashActive
    ) {
      s.emergencyBackupUsedThisWave = true;
      s.emergencyBackupWaiting = true;
      if (document.pointerLockElement) {
        try {
          document.exitPointerLock();
        } catch {
          // Ignore
        }
      }
      gameAudio.playAwakeningRoar();
      onEmergencyBackupTrigger(true);
    }
    if (s.emergencyBackupWaiting) {
      timeScale = 0.1;
    }

    // 60% SKY DIMMING & DYNAMIC HERO POINTLIGHT (2.0s during Q Ultimate / X Finisher!)
    if (s.ultDimTimer > 0) {
      s.ultDimTimer = Math.max(0, s.ultDimTimer - rawDt);
    }
    ultDimRef.current = THREE.MathUtils.lerp(
      ultDimRef.current,
      s.ultDimTimer > 0 ? 1.0 : 0.0,
      Math.min(1, rawDt * 7),
    );

    // Toggle Dynamic Cinematic Battle Camera with Key C!
    const camToggleEdge = actions.signature && !s.prevCamToggle;
    s.prevCamToggle = actions.signature;
    if (camToggleEdge) {
      gameAudio.playCrispClick();
      onToggleDynamicCam();
    }

    // Cycle Weather Mode (Auto / Storm / Clear) with Key P!
    const weatherEdge = actions.weatherToggle && !s.prevWeatherToggle;
    s.prevWeatherToggle = actions.weatherToggle;
    if (weatherEdge) {
      gameAudio.playCrispClick();
      onCycleWeather();
    }

    // 0.2s HOT-SWAP SLOW-MOTION TAG FLASH + 1.5s SWITCH COOLDOWN + 0.25s CAMERA GLIDE!
    s.hotSwapCd = Math.max(0, s.hotSwapCd - rawDt);
    s.swapCamGlideTimer = Math.max(0, s.swapCamGlideTimer - rawDt);
    if (s.tagSwapSlowMo > 0) {
      s.tagSwapSlowMo = Math.max(0, s.tagSwapSlowMo - rawDt);
      timeScale = Math.min(timeScale, 0.28);
    }
    s.tagSwapFlash = Math.max(0, s.tagSwapFlash - rawDt);
    s.attackCalloutTimer = Math.max(0, s.attackCalloutTimer - rawDt);
    s.sideAngleTimer = Math.max(0, s.sideAngleTimer - rawDt);
    s.dutchRollTimer = Math.max(0, s.dutchRollTimer - rawDt);
    s.ultThreeCutTimer = Math.max(0, s.ultThreeCutTimer - rawDt);
    s.backupDropCamTimer = Math.max(0, s.backupDropCamTimer - rawDt);

    // MULTI-STAGE SKYSCRAPER FALL SIMULATION (Buckle -> Implosion Blowouts -> Mid-Air Shear -> Pyroclastic Ground Slam -> Sculpted Rubble!)
    for (let bi = 0; bi < BUILDING_STRUCTURES.length; bi++) {
      const bst = BUILDING_STRUCTURES[bi];
      if (!bst || !bst.collapsing) continue;
      const b = CITY_LAYOUT.buildings[bi];
      const prevElapsed = bst.collapseElapsed;
      bst.collapseElapsed += rawDt;
      const ev = computeCollapseEventStep(prevElapsed, bst.collapseElapsed);
      const facadeColor =
        b.archStyle === 'glassTower'
          ? '#3b5575'
          : b.archStyle === 'concreteMidrise'
            ? '#8c8378'
            : b.archStyle === 'cyberTower'
              ? '#314957'
              : '#3c4358';
      const seamY = (bst.breakTierIdx + 0.5) * (b.h / Math.max(1, bst.tierCount));
      const imp = computeFallImpactPoint(b.x, b.z, b.h, bst.tiltDirX, bst.tiltDirZ);

      // Continuous seismic dust & tumbling rock gravel streaming off the falling skyscraper
      if (bst.collapseElapsed < 2.35 && Math.random() < rawDt * 14) {
        const pFrac = Math.min(1, bst.collapseElapsed / 2.05);
        const cx = b.x + bst.tiltDirX * (imp.reach * pFrac * 0.55) + (Math.random() - 0.5) * b.w * 0.5;
        const cz = b.z + bst.tiltDirZ * (imp.reach * pFrac * 0.55) + (Math.random() - 0.5) * b.d * 0.5;
        const cy = Math.max(1.8, b.h * (0.58 - pFrac * 0.44));
        destruction.spawnDustCloud(cx, cy, cz, 2, 2.8 + pFrac * 2.0, '#94a3b8', bst.tiltDirX * 2.8, bst.tiltDirZ * 2.8);
      }

      if (ev.faultBurst) {
        s.shake = Math.max(s.shake, 1.25);
        destruction.spawnEmbers(b.x, seamY, b.z, 26, '#38bdf8', 28);
        destruction.spawnGlassShards(b.x, seamY, b.z, bst.tiltDirX, bst.tiltDirZ, 30);
        destruction.spawnFlyingRubble(b.x + bst.tiltDirX * b.w * 0.35, seamY, b.z + bst.tiltDirZ * b.d * 0.35, 16, 18);
        spawnSparks(b.x, seamY, b.z, 16, '#fde047', 26, 2.4);
        // Snapping high-voltage building power conduits flashing across the fracture seam!
        for (let ci = 0; ci < 3; ci++) {
          const ang = (ci / 3) * Math.PI * 2;
          lightningPool.spawnBolt(
            b.x + Math.cos(ang) * b.w * 0.45,
            seamY + 1.5,
            b.z + Math.sin(ang) * b.d * 0.45,
            b.x + bst.tiltDirX * b.w * 0.55,
            seamY - 2.2,
            b.z + bst.tiltDirZ * b.d * 0.55,
            ci === 0 ? '#38bdf8' : '#fef08a',
            0.22,
            0.28,
            1.4,
          );
        }
      }

      if (ev.implosionFlash) {
        // Cascading floor-line structural blowout right as the tower breaks past buckling into topple!
        s.shake = Math.max(s.shake, 1.45);
        gameAudio.playRockCrack();
        const fx = b.x + bst.tiltDirX * b.w * 0.4;
        const fy = Math.max(5.5, seamY + b.h * 0.12);
        const fz = b.z + bst.tiltDirZ * b.d * 0.4;
        triggerImpactLight(fx, fy, fz, '#fb923c', 0.85);
        spawnDome(fx, fy, fz, Math.max(7.5, b.w * 0.65), '#f97316', 0.42);
        spawnRing(fx, fy, fz, Math.max(10, b.w * 0.85), '#fde047', 0.36);
        destruction.spawnEmbers(fx, fy, fz, 24, '#f97316', 30);
        destruction.spawnFlyingRubble(fx, fy, fz, 18, 22);
      }

      if (ev.midShear) {
        s.shake = Math.max(s.shake, 1.5);
        const my = Math.max(6, b.h * 0.42);
        triggerImpactLight(imp.midX, my, imp.midZ, '#fb923c', 1.0);
        spawnDome(imp.midX, my, imp.midZ, Math.max(8.5, b.w * 0.72), '#fb923c', 0.45);
        destruction.spawnCollapseSeamBurst(
          imp.midX,
          Math.max(6, b.h * 0.44),
          imp.midZ,
          b.w * 0.9,
          b.d * 0.9,
          bst.tiltDirX,
          bst.tiltDirZ,
          facadeColor,
        );
        destruction.spawnFlyingRubble(imp.midX, my, imp.midZ, 22, 24);
      }

      if (ev.secondaryCollapse) {
        // Upper-story blowout detonation as top floors whip sideways into freefall!
        s.shake = Math.max(s.shake, 1.6);
        const sy = Math.max(7, b.h * 0.32);
        triggerImpactLight(imp.midX, sy, imp.midZ, '#f59e0b', 0.9);
        spawnDome(imp.midX, sy, imp.midZ, Math.max(9.5, b.w * 0.75), '#f59e0b', 0.44);
        destruction.spawnEmbers(imp.midX, sy, imp.midZ, 26, '#fb923c', 32);
        destruction.spawnGlassShards(imp.midX, sy + 3, imp.midZ, bst.tiltDirX, bst.tiltDirZ, 30);
        lightningPool.spawnBolt(
          imp.midX - bst.tiltDirZ * 5,
          sy + 4,
          imp.midZ + bst.tiltDirX * 5,
          imp.midX + bst.tiltDirZ * 5,
          sy - 2,
          imp.midZ - bst.tiltDirX * 5,
          '#fef08a',
          0.22,
          0.24,
          1.3,
        );
      }

      if (ev.lateCrush) {
        s.shake = Math.max(s.shake, 1.65);
        destruction.spawnFlyingRubble(imp.midX, 7.5, imp.midZ, 28, 25);
        destruction.spawnGlassShards(imp.midX, 9.0, imp.midZ, bst.tiltDirX, bst.tiltDirZ, 32);
        destruction.spawnDustCloud(imp.midX, 4.0, imp.midZ, 14, 4.8, '#cbd5e1', bst.tiltDirX * 4.5, bst.tiltDirZ * 4.5);
      }

      if (ev.groundSlam) {
        s.shake = Math.max(s.shake, 2.45);
        s.hitstop = Math.max(s.hitstop, 0.055);
        s.fovKick = Math.max(s.fovKick, 11.5);
        s.bannerText = 'SKYSCRAPER SHATTERED!';
        s.bannerTimer = Math.max(s.bannerTimer, 2.2);
        gameAudio.playBuildingGroundSlam();
        triggerImpactLight(imp.x, 8, imp.z, '#f97316', 2.0);
        // Colossal Fresnel impact blast dome + sunken crater + sweeping pyroclastic dust wall + tumbling chiseled boulders!
        spawnDome(imp.x, 3.2, imp.z, Math.max(15, imp.reach * 0.62), '#f97316', 0.56);
        spawnDome(imp.midX, 4.0, imp.midZ, Math.max(11, imp.reach * 0.45), '#fef08a', 0.42);
        destruction.spawnRoadCrater(imp.x, imp.z, Math.min(12.0, Math.max(7.0, b.w * 0.65)), 'crater', 18, true);
        destruction.spawnPyroclasticDustWave(imp.midX, imp.midZ, Math.max(14, imp.reach * 0.62), bst.tiltDirX, bst.tiltDirZ);
        spawnMultiRingShockwave(imp.x, 0.55, imp.z, Math.max(16, imp.reach * 0.72), '#fb923c');
        destruction.spawnBuildingShatterCollapse(
          imp.midX,
          imp.midZ,
          b.w,
          b.h * 0.55,
          b.d,
          bst.tiltDirX,
          bst.tiltDirZ,
          facadeColor,
        );
        debrisPhysics.spawnSolidSlabs(
          imp.x,
          7.6,
          imp.z,
          12,
          bst.tiltDirX,
          bst.tiltDirZ,
          14,
          facadeColor,
          destruction,
        );
        destruction.spawnEmbers(imp.midX, 4.5, imp.midZ, 34, '#fb923c', 36);
        fireManager.spawnFire(b.x + bst.tiltDirX * b.w * 0.28, bst.rubbleHeight * 0.85, b.z + bst.tiltDirZ * b.d * 0.28, 3.1);
        fireManager.spawnFire(imp.midX, 1.4, imp.midZ, 2.6);
        fireManager.spawnFire(imp.x, 1.1, imp.z, 2.1);
        impactText.spawn('CRAAAASH!', imp.midX, 14, imp.midZ, 8.8);
      }

      if (ev.finished) {
        bst.collapsing = false;
        bst.collapsed = true;
        for (let ti = 0; ti < bst.tierIntact.length; ti++) bst.tierIntact[ti] = false;
      }
    }

    // 0.9s CINEMATIC Q ULTIMATE SLOW-MOTION (0.25x world speed!)
    if (s.cinematicTimer > 0) {
      s.cinematicTimer = Math.max(0, s.cinematicTimer - rawDt);
      timeScale = Math.min(timeScale, 0.25);
    }

    // 0.35s Perfect Parry Slow-Motion Freeze!
    if (s.parrySlowMo > 0) {
      s.parrySlowMo = Math.max(0, s.parrySlowMo - rawDt);
      timeScale = Math.min(timeScale, 0.22);
    }

    // 1.2s Awakening Transformation Zoom-In Burst!
    if (s.awakeningZoomTimer > 0) {
      s.awakeningZoomTimer = Math.max(0, s.awakeningZoomTimer - rawDt);
      timeScale = Math.min(timeScale, 0.25);
      if (Math.random() < 0.75) {
        destruction.spawnDustCloud(s.pos.x, s.pos.y + 0.4, s.pos.z, 2, 1.4, '#cbd5e1');
        spawnSparks(s.pos.x, s.pos.y + 1.5, s.pos.z, 4, HERO_MAP[s.heroId].accentColor, 26, 2.4);
      }
    }

    // 4-SECOND ACTION POWER CLASH MINI-GAME!
    if (s.clashActive) {
      s.clashTimer = Math.max(0, s.clashTimer - rawDt);
      // Boss pushes clash bar down; spamming Space / LMB / touch ATK/JUMP pushes it up!
      s.clashProgress -= (16 + endlessCycle * 3.5) * rawDt;
      const spaceTap = actions.confirm && !s.prevSpace;
      const lmbTap = actions.primary && !s.prevPrimary;
      const touchTap = (touch.taps.atk ?? 0) > 0 || (touch.taps.jump ?? 0) > 0;
      touch.taps.atk = 0;
      touch.taps.jump = 0;
      if (spaceTap || lmbTap || touchTap) {
        s.clashProgress = Math.min(100, s.clashProgress + 9.5);
        s.shake = Math.max(s.shake, 0.38);
        gameAudio.playParryClang();
      }
      s.prevSpace = actions.confirm;
      s.prevPrimary = actions.primary;

      // Position two colliding giant beams & crackling mid-street collision orb!
      const tNorm = THREE.MathUtils.clamp(s.clashProgress / 100, 0.12, 0.88);
      const midX = THREE.MathUtils.lerp(s.pos.x, s.bossX, tNorm);
      const midY = THREE.MathUtils.lerp(s.pos.y + 1.6, s.bossY + 2.4, tNorm);
      const midZ = THREE.MathUtils.lerp(s.pos.z, s.bossZ, tNorm);
      if (clashGroupRef.current && clashHeroBeamRef.current && clashBossBeamRef.current && clashOrbRef.current) {
        clashGroupRef.current.visible = true;
        clashOrbRef.current.position.set(midX, midY, midZ);
        const orbSc = 2.4 + Math.sin(nowSec * 36) * 0.45;
        clashOrbRef.current.scale.set(orbSc, orbSc, orbSc);
        // Hero beam segment
        _vA.set(s.pos.x, s.pos.y + 1.5, s.pos.z);
        _vB.set(midX - _vA.x, midY - _vA.y, midZ - _vA.z);
        const lenH = Math.max(0.5, _vB.length());
        clashHeroBeamRef.current.position.copy(_vA).addScaledVector(_vB, 0.5);
        _quatA.setFromUnitVectors(_upVec, _vB.divideScalar(lenH));
        clashHeroBeamRef.current.quaternion.copy(_quatA);
        clashHeroBeamRef.current.scale.set(1.4, lenH, 1.4);
        // Boss beam segment
        _vA.set(s.bossX, s.bossY + 2.4, s.bossZ);
        _vB.set(midX - _vA.x, midY - _vA.y, midZ - _vA.z);
        const lenB = Math.max(0.5, _vB.length());
        clashBossBeamRef.current.position.copy(_vA).addScaledVector(_vB, 0.5);
        _quatA.setFromUnitVectors(_upVec, _vB.divideScalar(lenB));
        clashBossBeamRef.current.quaternion.copy(_quatA);
        clashBossBeamRef.current.scale.set(1.4, lenB, 1.4);
      }
      if (Math.random() < 0.7) {
        spawnSparks(midX, midY, midZ, 5, '#fef08a', 36, 3.2);
        destruction.spawnDustCloud(midX, 0.5, midZ, 2, 1.8, '#94a3b8');
      }
      // Dramatic side-angle Clash Camera!
      const dx = s.bossX - s.pos.x;
      const dz = s.bossZ - s.pos.z;
      const len = Math.hypot(dx, dz) || 1;
      const sideX = -dz / len;
      const sideZ = dx / len;
      _vCamDesired.set(midX + sideX * 22, midY + 4.5, midZ + sideZ * 22);
      camera.position.lerp(_vCamDesired, Math.min(1, rawDt * 8));
      camera.lookAt(midX, midY, midZ);
      destruction.update(rawDt, s.pos.x, s.pos.z);
      impactText.update(rawDt);

      // Resolve Power Clash!
      if (s.clashProgress >= 100 || s.clashProgress <= 0 || s.clashTimer <= 0) {
        const playerWon = s.clashProgress >= 50;
        s.clashActive = false;
        if (clashGroupRef.current) clashGroupRef.current.visible = false;
        destruction.spawnRoadCrater(midX, midZ, 8.5, 'fieryCrater', 14);
        if (playerWon) {
          gameAudio.playCraterRumble(1.4);
          impactText.spawn('BOOM!', s.bossX, s.bossY + 4, s.bossZ, 6.2);
          s.bossVx = (dx / len) * 52;
          s.bossVz = (dz / len) * 52;
          s.bossStunTimer = 1.6;
          applyPlayerBlast(s.bossX, s.bossY + 2, s.bossZ, 16, 320, 60, '#fef08a', 0);
          s.bannerText = 'POWER CLASH WON! MASSIVE DAMAGE!';
          s.bannerTimer = 2.4;
        } else {
          gameAudio.playCraterRumble(1.2);
          impactText.spawn('KRACK!', s.pos.x, s.pos.y + 2, s.pos.z, 5.5);
          destruction.spawnRoadCrater(s.pos.x, s.pos.z, 6.5, 'crater', 10);
          s.vel.set((-dx / len) * 30, 12, (-dz / len) * 30);
          s.hp = Math.max(1, s.hp - 34);
          s.hitFlash = 0.65;
          s.bannerText = 'POWER CLASH LOST!';
          s.bannerTimer = 2.0;
        }
      }

      const hud = hudTelemetryRef.current;
      hud.clashActive = s.clashActive;
      hud.clashProgress = Math.max(0, Math.min(100, Math.round(s.clashProgress)));
      hud.clashTimer = Math.ceil(s.clashTimer);
      syncHudThrottled(rawDt);
      return;
    } else if (clashGroupRef.current) {
      clashGroupRef.current.visible = false;
    }

    const dt = rawDt * timeScale;

    // Boss Entrance Banner & Phase 2 Timers
    if (s.bossEntranceTimer > 0) s.bossEntranceTimer = Math.max(0, s.bossEntranceTimer - rawDt);
    if (s.bossPhase2PauseTimer > 0) s.bossPhase2PauseTimer = Math.max(0, s.bossPhase2PauseTimer - rawDt);
    if (s.bossPhase2BannerTimer > 0) s.bossPhase2BannerTimer = Math.max(0, s.bossPhase2BannerTimer - rawDt);
    if (s.parryPopupTimer > 0) s.parryPopupTimer = Math.max(0, s.parryPopupTimer - rawDt);
    if (s.bossStunTimer > 0) s.bossStunTimer = Math.max(0, s.bossStunTimer - dt);

    // Awakening Mode (Key R at 100% -> 18s!)
    const isAwakened = s.awakeningTimer > 0;
    if (s.awakeningTimer > 0) {
      s.awakeningTimer = Math.max(0, s.awakeningTimer - rawDt);
      s.awakeningGauge = (s.awakeningTimer / 18) * 100;
      if (Math.random() < dt * 12) {
        spawnSparks(s.pos.x, s.pos.y + 1.3, s.pos.z, 2, HERO_MAP[s.heroId].accentColor, 20, 2.2);
      }
    }
    const awakeEdge = actions.awakening && !s.prevAwakening;
    s.prevAwakening = actions.awakening;
    if (awakeEdge && s.awakeningGauge >= 100 && s.awakeningTimer <= 0) {
      s.awakeningTimer = 18;
      s.awakeningZoomTimer = 1.2;
      s.impactFlash = 0.85;
      s.fovKick = 12;
      s.shake = 0.85;
      if (s.heroId === 'titan') gameAudio.playDramaticBassDrop();
      if (s.heroId === 'solaris') {
        gameAudio.playLightningStrike();
        lightningPool.spawnBolt(s.pos.x, s.pos.y + 36, s.pos.z, s.pos.x, s.pos.y + 1.5, s.pos.z, '#fde047', 0.28, 0.36, 2.4);
        triggerImpactLight(s.pos.x, s.pos.y + 3.0, s.pos.z, '#ffe033', 0.9);
        spawnDome(s.pos.x, s.pos.y + 1.6, s.pos.z, 18, '#ffe033', 0.55);
        spawnSparks(s.pos.x, s.pos.y + 1.6, s.pos.z, 24, '#fef08a', 42, 3.6);
      } else if (s.heroId === 'kaze') {
        // Blazing amber-gold shockwave pulse unfolding 3 swaying energy tails!
        gameAudio.playDramaticBassDrop();
        triggerImpactLight(s.pos.x, s.pos.y + 2.4, s.pos.z, '#f97316', 0.9);
        spawnMultiRingShockwave(s.pos.x, s.pos.y + 0.5, s.pos.z, 22, '#fb923c');
        spawnSparks(s.pos.x, s.pos.y + 1.5, s.pos.z, 24, '#f97316', 38, 3.4);
      } else if (s.heroId === 'vector') {
        // High-energy white lightning pulse + joyful rhythmic drum-synth beat!
        gameAudio.playRadiantBeat();
        gameAudio.playLightningStrike();
        lightningPool.spawnBolt(s.pos.x, s.pos.y + 36, s.pos.z, s.pos.x, s.pos.y + 1.5, s.pos.z, '#fde047', 0.28, 0.38, 2.5);
        triggerImpactLight(s.pos.x, s.pos.y + 2.6, s.pos.z, '#f8faff', 1.0);
        spawnMultiRingShockwave(s.pos.x, s.pos.y + 0.5, s.pos.z, 24, '#f8faff');
        spawnSparks(s.pos.x, s.pos.y + 1.6, s.pos.z, 26, '#ffffff', 42, 3.6);
      } else if (s.heroId === 'aether') {
        // Expanding azure-crimson ripple dome locking glowing cyan eyes + prismOrbsGroup!
        gameAudio.playCosmicDomeExpand();
        gameAudio.playStasisBarrier();
        triggerImpactLight(s.pos.x, s.pos.y + 2.6, s.pos.z, '#38f6ff', 1.0);
        spawnDome(s.pos.x, s.pos.y + 1.6, s.pos.z, 18, '#00bfff', 0.55);
        spawnRing(s.pos.x, s.pos.y + 0.6, s.pos.z, 24, '#ff2a4b', 0.55);
        spawnRing(s.pos.x, s.pos.y + 1.2, s.pos.z, 20, '#38f6ff', 0.5);
        spawnSparks(s.pos.x, s.pos.y + 1.6, s.pos.z, 24, '#38f6ff', 38, 3.4);
      } else if (s.heroId === 'kensai') {
        // Deep emerald-and-violet mist surge + resonant metallic chime unlocking 9-blade phantomBladesGroup!
        gameAudio.playBladeDrawChime();
        gameAudio.playEmeraldWaveRoar();
        lightningPool.spawnBolt(s.pos.x - 1.2, s.pos.y + 24, s.pos.z, s.pos.x, s.pos.y + 1.4, s.pos.z, '#10b981', 0.26, 0.32, 2.0);
        triggerImpactLight(s.pos.x, s.pos.y + 2.4, s.pos.z, '#00ff88', 1.0);
        destruction.spawnDustCloud(s.pos.x, s.pos.y + 0.8, s.pos.z, 10, 2.2, '#065f46');
        destruction.spawnEmbers(s.pos.x, s.pos.y + 1.4, s.pos.z, 18, '#991b1b', 30);
        spawnRing(s.pos.x, s.pos.y + 0.5, s.pos.z, 22, '#00ff88', 0.55);
        spawnRing(s.pos.x, s.pos.y + 1.2, s.pos.z, 18, '#a855f7', 0.5);
      }
      gameAudio.playAwakeningRoar();
      spawnDome(s.pos.x, s.pos.y + 1.4, s.pos.z, 12, HERO_MAP[s.heroId].accentColor, 0.5);
      spawnRing(s.pos.x, s.pos.y + 0.5, s.pos.z, 20, '#fef08a', 0.6);
      impactText.spawn('VROOOM!', s.pos.x, s.pos.y + 2.8, s.pos.z, 5.5);
      s.bannerText = `${HERO_MAP[s.heroId].name} — AWAKENING UNLEASHED!`;
      s.bannerTimer = 2.8;
    }
    heroAnimRef.current.awakening = s.awakeningTimer > 0;

    // Update Dark Environment Mood (dims sky dome during Q/X Ult, Awakening, or Phase 2!)
    darkMoodRef.current =
      s.ultDimTimer > 0 ? 0.85 : s.awakeningTimer > 0 ? 0.65 : s.bossPhase2 ? 0.48 : 0;

    // DRAMATIC FINISH TRIGGER (< 15% HP on primary/final villain -> PRESS [X] RANDOM/CYCLE OR [1/2/3] CHOOSE FINISHER!)
    const pv = villainsRef.current[s.primaryVillainIdx];
    const dramaticReady =
      Boolean(pv && pv.active && pv.hp > 0 && pv.hp <= pv.maxHp * 0.15) &&
      !s.dramaticKoActive &&
      s.bossKoSlowMoTimer <= 0 &&
      !s.clashActive;
    if (dramaticReady !== s.bossFinishBannerVisible) {
      s.bossFinishBannerVisible = dramaticReady;
      setFinishTargetIdx(s.primaryVillainIdx);
      setShowBossFinishBanner(dramaticReady);
    }
    const dramaticEdge = actions.dramaticFinish && !s.prevDramaticFinish;
    const f1Edge = actions.hero1 && !s.prevHero1;
    const f2Edge = actions.hero2 && !s.prevHero2;
    const f3Edge = actions.hero3 && !s.prevHero3;
    s.prevDramaticFinish = actions.dramaticFinish;
    s.prevHero1 = actions.hero1;
    s.prevHero2 = actions.hero2;
    s.prevHero3 = actions.hero3;
    if (dramaticReady && (dramaticEdge || f1Edge || f2Edge || f3Edge)) {
      const chosenVar: 1 | 2 | 3 | undefined = f1Edge
        ? 1
        : f2Edge
          ? 2
          : f3Edge
            ? 3
            : undefined;
      startDramaticKo(s.primaryVillainIdx, chosenVar);
      return;
    }

    // SKY-DROP SUMMON PARTNER (Key G in "SUMMON WITH [G]" mode) OR TITAN-ZERO [G] AURA FLEX (8s CD)!
    const summonEdge = actions.summonPartner && !s.prevSummonPartner;
    s.prevSummonPartner = actions.summonPartner;
    if (
      summonEdge &&
      s.cdAuraFlex <= 0 &&
      (allyMode === 'always' || s.partnerActive || s.partnerSummonCd > 0) &&
      !s.dramaticKoActive &&
      !s.clashActive &&
      !s.tagUltActive
    ) {
      // G — AURA FLEX (8s Cooldown) for ALL 6 HEROES (including KENSAI!):
      const isSolFlex = s.heroId === 'solaris';
      const isKazeFlex = s.heroId === 'kaze';
      const isVecFlex = s.heroId === 'vector';
      const isAetherFlex = s.heroId === 'aether';
      const isKensaiFlex = s.heroId === 'kensai';
      s.cdAuraFlex = 8.0 * Math.pow(0.7, upgradesRef.current.cooldownStacks);
      if (isSolFlex) {
        s.solarisFlexGoldTimer = 1.2;
      } else if (isKazeFlex) {
        s.kazeFlexTailsTimer = 1.2;
      } else if (isVecFlex) {
        s.vectorFlexTimer = 1.2;
      } else if (isAetherFlex) {
        s.aetherFlexTimer = 1.2;
        s.stasisDomeTimer = Math.max(s.stasisDomeTimer, 1.2);
      } else if (isKensaiFlex) {
        s.kensaiFlexTimer = 1.2;
        s.eyeGlintTimer = Math.max(s.eyeGlintTimer, 0.85);
      } else {
        s.titanFlexShadowTimer = 1.45;
      }
      s.playerSuperArmorTimer = 1.2;
      s.energy = Math.min(100, s.energy + 20);
      s.shake = Math.max(s.shake, 0.62);
      s.fovKick = Math.max(s.fovKick, 7);
      const flexAnim: AttackAnimId = isSolFlex
        ? 'solaris_g'
        : isKazeFlex
          ? 'kaze_g'
          : isVecFlex
            ? 'vector_g'
            : isAetherFlex
              ? 'aether_g'
              : isKensaiFlex
                ? 'kensai_g'
                : 'titan_g';
      s.atkAnimId = flexAnim;
      s.atkElapsed = 0;
      s.atkDuration = 0.62;
      s.atkWindupFrac = 0.22;
      s.atkActiveFired = true;
      s.atkLockMove = false;
      s.atkIsUlt = false;
      heroAnimRef.current.attackAnimId = flexAnim;
      heroAnimRef.current.attackPhase = 'active';
      heroAnimRef.current.attackProgress = 0.25;
      heroAnimRef.current.attackWindupFrac = 0.22;
      flashAbilitySlot('G');
      const flexCol = isSolFlex
        ? '#ffe033'
        : isKazeFlex
          ? '#fb923c'
          : isVecFlex
            ? '#ef4444'
            : isAetherFlex
              ? '#38f6ff'
              : isKensaiFlex
                ? '#00ff88'
                : '#ffffff';
      triggerAttackCallout('AURA FLEX', 'G', flexCol);
      gameAudio.playDramaticBassDrop();
      if (isSolFlex) {
        gameAudio.playAwakeningRoar();
        destruction.spawnGravityLiftPebbles(s.pos.x, s.pos.y + 0.15, s.pos.z, 10);
        spawnDome(s.pos.x, s.pos.y + 1.4, s.pos.z, 15, '#ffe033', 0.48);
      } else if (isKazeFlex) {
        gameAudio.playAwakeningRoar();
        destruction.spawnEmbers(s.pos.x, s.pos.y + 0.35, s.pos.z, 14, '#f97316', 24);
        spawnDome(s.pos.x, s.pos.y + 1.2, s.pos.z, 14, '#fb923c', 0.45);
      } else if (isVecFlex) {
        gameAudio.playSizzleSteam();
        gameAudio.playLightningStrike();
        destruction.spawnDustCloud(s.pos.x, s.pos.y + 1.5, s.pos.z, 7, 1.5, '#f8fafc');
        spawnSparks(s.pos.x, s.pos.y + 1.4, s.pos.z, 18, '#dc2626', 36, 3.0);
        spawnRing(s.pos.x, s.pos.y + 0.2, s.pos.z, 18, '#ffffff', 0.44);
      } else if (isAetherFlex) {
        gameAudio.playStasisBarrier();
        gameAudio.playBladeDrawChime();
        spawnDome(s.pos.x, s.pos.y + 1.5, s.pos.z, 16, '#7dd3fc', 0.48);
        spawnRing(s.pos.x, s.pos.y + 0.2, s.pos.z, 20, '#38f6ff', 0.5);
      } else if (isKensaiFlex) {
        gameAudio.playBladeDrawChime();
        gameAudio.playEmeraldWaveRoar();
        destruction.spawnDustCloud(s.pos.x, s.pos.y + 0.5, s.pos.z, 8, 1.8, '#065f46');
        destruction.spawnEmbers(s.pos.x, s.pos.y + 1.3, s.pos.z, 16, '#991b1b', 28);
        spawnRing(s.pos.x, s.pos.y + 0.22, s.pos.z, 20, '#00ff88', 0.52);
      } else {
        gameAudio.playWindWhooshChime();
      }
      triggerImpactLight(s.pos.x, s.pos.y + 1.6, s.pos.z, flexCol, 0.55);
      triggerRainPart(s.pos.x, s.pos.z, 28, 16, 0.75);
      spawnMultiRingShockwave(s.pos.x, s.pos.y + 0.35, s.pos.z, 18, flexCol);
      for (let vi = 0; vi < MAX_VILLAINS; vi++) {
        const v = villainsRef.current[vi];
        if (!v.active || v.hp <= 0) continue;
        const vdx = v.x - s.pos.x;
        const vdz = v.z - s.pos.z;
        const vd = Math.hypot(vdx, vdz) || 0.01;
        if (vd < 18) {
          v.vx += (vdx / vd) * 34;
          v.vz += (vdz / vd) * 34;
          v.vy = Math.max(v.vy, 7);
          v.stunTimer = Math.max(v.stunTimer, 0.45);
        }
      }
      pushDamageNumber(s.pos.x, s.pos.y + 2.3, s.pos.z, 0, '#fef08a', 'AURA FLEX! +20% ULT');
    } else if (
      summonEdge &&
      allyMode === 'summon' &&
      !s.partnerActive &&
      s.partnerSummonCd <= 0
    ) {
      const sx = THREE.MathUtils.clamp(s.pos.x + _vRight.x * 4.5, -160, 160);
      const sz = THREE.MathUtils.clamp(s.pos.z + _vRight.z * 4.5, -160, 160);
      s.partnerActive = true;
      s.partnerDowned = false;
      s.partnerReviveTimer = 0;
      s.partnerHp = s.partnerMaxHp;
      s.partnerSummonTimer = 25.0;
      s.partnerDropIn = true;
      s.partnerPos.set(sx, getGroundHeight(sx, sz) + 28, sz);
      s.partnerVel.set(0, -48, 0);
      s.partnerRotY = s.rotY;
      partnerAnimRef.current.downed = false;
      gameAudio.playTagSwap();
      gameAudio.playRetroJump();
      s.bannerText = `${HERO_MAP[s.partnerId].name} DROPPING IN! (25s)`;
      s.bannerTimer = 2.0;
    }

    // INSTANT MID-FIGHT HERO SWITCHING (Press B or TAB -> 0.25s smooth camera glide to Partner's exact position, 1.5s CD!)
    const hotSwapPressed = Boolean(actions.hotSwap || actions.lockOn);
    const hotSwapEdge = hotSwapPressed && !s.prevHotSwap;
    s.prevHotSwap = hotSwapPressed;
    if (
      hotSwapEdge &&
      s.hotSwapCd <= 0 &&
      !s.partnerDowned &&
      !s.dramaticKoActive &&
      !s.tagUltActive &&
      !s.clashActive &&
      s.partnerId !== s.heroId
    ) {
      // If Partner wasn't on field yet in Summon mode, deploy them right beside you!
      if (!s.partnerActive) {
        const sx = THREE.MathUtils.clamp(s.pos.x - _vRight.x * 4.6, -160, 160);
        const sz = THREE.MathUtils.clamp(s.pos.z - _vRight.z * 4.6, -160, 160);
        s.partnerActive = true;
        if (allyMode === 'summon') s.partnerSummonTimer = 25.0;
        s.partnerPos.set(sx, getGroundHeight(sx, sz), sz);
        s.partnerVel.set(0, 0, 0);
        s.partnerRotY = s.rotY;
      }

      // Record camera origin for the crisp 0.25s glide directly behind the Partner Hero on the field!
      s.swapCamStartPos.copy(camera.position);
      s.swapCamGlideTimer = 0.25;
      s.hotSwapCd = 1.5;

      // Both heroes STAY right where they are on the field — control simply transfers!
      _vA.copy(s.pos);
      s.pos.copy(s.partnerPos);
      s.partnerPos.copy(_vA);

      _vB.copy(s.vel);
      s.vel.copy(s.partnerVel);
      s.partnerVel.copy(_vB);

      const tmpRot = s.rotY;
      s.rotY = s.partnerRotY;
      s.partnerRotY = tmpRot;

      const tmpHp = s.hp;
      s.hp = Math.max(1, s.partnerHp);
      s.partnerHp = Math.max(1, tmpHp);

      const newMain = s.partnerId;
      const newPartner = s.heroId;
      s.heroId = newMain;
      s.partnerId = newPartner;

      // Clear active moves cleanly & orient camera toward boss or new hero's facing
      s.atkAnimId = 'none';
      s.partnerAtkAnimId = 'none';
      s.flying = false;
      s.grappleActive = false;
      s.colossusPhase = 0;
      s.beamTimer = 0;
      s.isPowerCharging = false;
      heroAnimRef.current.attackAnimId = 'none';
      heroAnimRef.current.attackPhase = 'none';
      partnerAnimRef.current.attackAnimId = 'none';
      partnerAnimRef.current.attackPhase = 'none';

      if (s.bossActive && s.bossHp > 0) {
        s.camYaw = Math.atan2(-(s.bossX - s.pos.x), -(s.bossZ - s.pos.z));
        s.rotY = s.camYaw;
      } else {
        s.camYaw = s.rotY;
      }

      s.tagSwapSlowMo = 0.2;
      s.tagSwapFlash = 0.3;
      s.sideAngleTimer = 0.5;
      s.sideAngleSign = Math.random() > 0.5 ? 1 : -1;
      s.dutchRollTimer = 0.45;
      s.dutchRollSign = s.sideAngleSign;
      s.fovKick = Math.max(s.fovKick, 9);
      s.dashIFrames = Math.max(s.dashIFrames, 0.45);
      s.partnerIFrames = Math.max(s.partnerIFrames, 0.45);
      gameAudio.playTagSwap();
      triggerImpactLight(s.pos.x, s.pos.y + 1.8, s.pos.z, HERO_MAP[newMain].accentColor, 0.35);
      // Glowing tag-in shockwave burst around the hero you switched into!
      spawnMultiRingShockwave(s.pos.x, s.pos.y + 1.0, s.pos.z, 9.5, HERO_MAP[newMain].accentColor);
      pushDamageNumber(s.pos.x, s.pos.y + 2.3, s.pos.z, 0, HERO_MAP[newMain].accentColor, `TAG IN: ${HERO_MAP[newMain].name}!`);
      onHotSwapHeroes(newMain, newPartner);
    }

    // DUAL TAG-TEAM ULTIMATE (Key H at 100% Energy -> Both Heroes side-by-side fire Q together for 1.8x DMG!)
    const tagUltEdge = actions.tagUltimate && !s.prevTagUltimate;
    s.prevTagUltimate = actions.tagUltimate;
    if (
      tagUltEdge &&
      s.energy >= 100 &&
      !s.partnerDowned &&
      !s.dramaticKoActive &&
      !s.tagUltActive &&
      !s.clashActive
    ) {
      s.energy = 0;
      s.partnerActive = true;
      if (allyMode === 'summon') s.partnerSummonTimer = Math.max(s.partnerSummonTimer, 25.0);
      const ax =
        s.bossActive && s.bossHp > 0
          ? THREE.MathUtils.clamp(s.bossX, -135, 135)
          : THREE.MathUtils.clamp(s.pos.x + _vForward.x * 20, -135, 135);
      const az =
        s.bossActive && s.bossHp > 0
          ? THREE.MathUtils.clamp(s.bossZ, -135, 135)
          : THREE.MathUtils.clamp(s.pos.z + _vForward.z * 20, -135, 135);
      const ay = getGroundHeight(ax, az);
      let dx = ax - s.pos.x;
      let dz = az - s.pos.z;
      const dLen = Math.hypot(dx, dz);
      if (dLen < 0.5) {
        dx = _vForward.x;
        dz = _vForward.z;
      } else {
        dx /= dLen;
        dz /= dLen;
      }
      s.tagUltActive = true;
      s.tagUltElapsed = 0;
      s.tagUltFired = false;
      s.tagUltHero1 = s.heroId;
      s.tagUltHero2 = s.partnerId;
      s.tagUltAnchorX = ax;
      s.tagUltAnchorY = ay;
      s.tagUltAnchorZ = az;
      s.tagUltDirX = dx;
      s.tagUltDirZ = dz;
      s.tagUltYaw = Math.atan2(-dx, -dz);
      s.atkAnimId = 'none';
      s.partnerAtkAnimId = 'none';
      s.villainSigWarnTimer = 0;
      s.villainSigLungeActive = false;
      if (vexusCaptureRingRef.current) vexusCaptureRingRef.current.visible = false;
      s.cinematicTimer = 0;
      s.isBlocking = false;
      s.isPowerCharging = false;
      s.flying = false;
      s.grappleActive = false;
      s.colossusPhase = 0;
      gameAudio.playTagSwap();
      gameAudio.playAwakeningRoar();
      return;
    }

    // TARGET LOCK-ON TOGGLE (Middle-Click toggles Lock-On cleanly while TAB/B switches heroes!)
    if (!s.bossActive || s.bossHp <= 0) s.lockedOn = false;

    // Upgrade Multipliers (TITAN-ZERO & KAZE Awakening grant +30% sprint speed!)
    const upg = upgradesRef.current;
    const mobMult =
      (1 + upg.mobilityStacks * 0.2) *
      (s.awakeningTimer > 0
        ? s.heroId === 'titan' || s.heroId === 'kaze'
          ? 1.3
          : 1.24
        : 1.0);
    const cdMult = Math.pow(0.7, upg.cooldownStacks);

    // Camera Orbit (Locked-On Smooth Orbit OR Free Mouse-Look)
    const lookDx = pointer.lookDeltaX + touch.lookDeltaX * 1.45;
    const lookDy = pointer.lookDeltaY + touch.lookDeltaY * 1.35;
    pointer.lookDeltaX = 0;
    pointer.lookDeltaY = 0;
    touch.lookDeltaX = 0;
    touch.lookDeltaY = 0;

    if (s.lockedOn && s.bossActive && s.bossHp > 0) {
      const bdx = s.bossX - s.pos.x;
      const bdy = s.bossY + 2.2 - (s.pos.y + 1.8);
      const bdz = s.bossZ - s.pos.z;
      const targetYaw = Math.atan2(-bdx, -bdz);
      const yawDiff =
        THREE.MathUtils.euclideanModulo(targetYaw - s.camYaw + Math.PI, Math.PI * 2) -
        Math.PI;
      s.camYaw += yawDiff * Math.min(1, rawDt * 11);
      const hDist = Math.hypot(bdx, bdz) || 1;
      const targetPitch = THREE.MathUtils.clamp(-Math.atan2(bdy, hDist) + 0.14, -0.35, 0.85);
      s.camPitch = THREE.MathUtils.lerp(s.camPitch, targetPitch, Math.min(1, rawDt * 9));
    } else if (Math.abs(lookDx) > 0 || Math.abs(lookDy) > 0) {
      s.camYaw -= lookDx * 0.0028;
      s.camPitch = THREE.MathUtils.clamp(s.camPitch + lookDy * 0.0024, -0.42, 1.1);
    }

    const sinY = Math.sin(s.camYaw);
    const cosY = Math.cos(s.camYaw);
    _vForward.set(-sinY, 0, -cosY);
    _vRight.set(cosY, 0, -sinY);
    const cosP = Math.cos(s.camPitch);
    _vCamDir.set(-sinY * cosP, -Math.sin(s.camPitch), -cosY * cosP).normalize();

    // Auto-Aim all projectiles, beams & dashes straight toward Locked-On Boss!
    if (s.lockedOn && s.bossActive && s.bossHp > 0) {
      _vCamDir
        .set(s.bossX - s.pos.x, s.bossY + 2.2 - (s.pos.y + 1.5), s.bossZ - s.pos.z)
        .normalize();
    } else if ((touch.usingTouch || assistOnRef.current) && s.bossActive && s.bossHp > 0) {
      _vA.set(s.bossX - s.pos.x, s.bossY + 2.2 - (s.pos.y + 1.5), s.bossZ - s.pos.z);
      const len = _vA.length();
      if (len > 1 && len < 65) {
        _vA.divideScalar(len);
        if (_vA.dot(_vCamDir) > 0.85) _vCamDir.copy(_vA);
      }
    }

    // Rotate glowing Lock-On Diamond Reticle floating over boss's chest!
    if (lockReticleRef.current) {
      lockReticleRef.current.visible = s.lockedOn && s.bossActive && s.bossHp > 0;
      if (lockReticleRef.current.visible) {
        const chestY = s.bossKind === 'titanMech' ? 3.2 : 2.3;
        lockReticleRef.current.position.set(s.bossX, s.bossY + chestY, s.bossZ);
        lockReticleRef.current.lookAt(camera.position);
        lockReticleRef.current.rotateZ(nowSec * 3.2);
      }
    }

    // BLOCK & PERFECT PARRY (Hold F or Hold Right-Click!)
    if (actions.secondary) s.rmbHoldTime += rawDt;
    else s.rmbHoldTime = 0;
    const rmbBlocks =
      actions.secondary &&
      (s.heroId === 'titan' ||
        s.heroId === 'kaze' ||
        s.rmbHoldTime >= 0.16);
    const blockHeld = Boolean(actions.block || rmbBlocks);
    if (blockHeld && !s.isBlocking) {
      s.blockStartTime = nowSec;
    }
    s.isBlocking = blockHeld && s.atkAnimId === 'none';
    heroAnimRef.current.isBlocking = s.isBlocking;

    // Cooldowns & Timers
    s.cdPrimary = Math.max(0, s.cdPrimary - dt);
    s.cdSkill = Math.max(0, s.cdSkill - dt);
    s.cdSpecial = Math.max(0, s.cdSpecial - dt);
    s.cdDash = Math.max(0, s.cdDash - dt);
    s.cdAuraFlex = Math.max(0, s.cdAuraFlex - rawDt);
    s.titanFlexShadowTimer = Math.max(0, s.titanFlexShadowTimer - rawDt);
    s.solarisFlexGoldTimer = Math.max(0, s.solarisFlexGoldTimer - rawDt);
    s.solarisVanishWindow = Math.max(0, s.solarisVanishWindow - rawDt);
    s.kazeFlexTailsTimer = Math.max(0, s.kazeFlexTailsTimer - rawDt);
    s.kazeDoubleJumpFlipTimer = Math.max(0, s.kazeDoubleJumpFlipTimer - rawDt);
    s.vectorFlexTimer = Math.max(0, s.vectorFlexTimer - rawDt);
    s.aetherFlexTimer = Math.max(0, s.aetherFlexTimer - rawDt);
    s.kensaiFlexTimer = Math.max(0, s.kensaiFlexTimer - rawDt);
    s.kensaiDoubleJumpSpinTimer = Math.max(0, s.kensaiDoubleJumpSpinTimer - rawDt);
    s.kensaiBackTurnTimer = Math.max(0, s.kensaiBackTurnTimer - rawDt);
    if (s.kazeQSlideTimer > 0) {
      // KAZE Q Cold Hold (0.4s): Smooth backward slide on one boot leaving glowing orange skid rings across wet asphalt!
      s.kazeQSlideTimer = Math.max(0, s.kazeQSlideTimer - rawDt);
      s.pos.x += s.kazeQSlideDirX * 14 * rawDt;
      s.pos.z += s.kazeQSlideDirZ * 14 * rawDt;
      if (Math.random() < rawDt * 18) {
        spawnRing(s.pos.x, s.pos.y + 0.12, s.pos.z, 2.5, '#f97316', 0.34);
      }
    }
    s.playerSuperArmorTimer = Math.max(0, s.playerSuperArmorTimer - rawDt);
    s.titanDodgeCd = Math.max(0, s.titanDodgeCd - rawDt);
    if (s.titanSidestepTimer > 0) {
      // Smooth 4-unit sideways Effortless Sidestep slide over 0.12s!
      const stepDt = Math.min(rawDt, s.titanSidestepTimer);
      s.titanSidestepTimer = Math.max(0, s.titanSidestepTimer - rawDt);
      const slideDist = (4.0 / 0.12) * stepDt;
      s.pos.x += s.titanSidestepDirX * slideDist;
      s.pos.z += s.titanSidestepDirZ * slideDist;
    }
    heroAnimRef.current.titanShadowForce = s.titanFlexShadowTimer > 0;
    heroAnimRef.current.solarisGoldForce = s.solarisFlexGoldTimer > 0;
    heroAnimRef.current.kazeTailsForce = s.kazeFlexTailsTimer > 0;
    heroAnimRef.current.kazeDoubleJumpFlip = s.kazeDoubleJumpFlipTimer;
    heroAnimRef.current.vectorFlexForce = s.vectorFlexTimer > 0;
    heroAnimRef.current.vectorGrappling = s.grappleActive && !s.dropkickActive;
    heroAnimRef.current.aetherFlexForce = s.aetherFlexTimer > 0;
    heroAnimRef.current.kensaiFlexForce = s.kensaiFlexTimer > 0;
    heroAnimRef.current.kensaiDoubleJumpSpin = s.kensaiDoubleJumpSpinTimer;
    heroAnimRef.current.kensaiBackTurned = s.kensaiBackTurnTimer > 0;
    s.bossKnockbackTimer = Math.max(0, s.bossKnockbackTimer - rawDt);
    s.hurtTimer = Math.max(0, s.hurtTimer - rawDt);
    s.whiteFlashTimer = Math.max(0, s.whiteFlashTimer - rawDt);
    s.dashingTimer = Math.max(0, s.dashingTimer - rawDt);
    s.chromaticFlash = Math.max(0, s.chromaticFlash - rawDt);
    s.impactFrameTimer = Math.max(0, s.impactFrameTimer - rawDt);
    s.dramaticKoBwFlash = Math.max(0, s.dramaticKoBwFlash - rawDt);
    s.dramaticKoWhiteFlash = Math.max(0, s.dramaticKoWhiteFlash - rawDt);
    s.lastCastTimer = Math.max(0, s.lastCastTimer - rawDt);
    s.koGraphicTimer = Math.max(0, s.koGraphicTimer - rawDt);
    s.stasisDomeTimer = Math.max(0, s.stasisDomeTimer - rawDt);
    // Aether-Six Ambient Zero-Point Bubble: Falling raindrops slow/pause inside 2.5u while calm, widening to 3.4u on Block/Dodge/Aura Flex/Awakening!
    freezeBubbleRadiusRef.current =
      s.heroId === 'aether'
        ? isAwakened || s.isBlocking || s.stasisDomeTimer > 0 || s.aetherFlexTimer > 0
          ? 3.4
          : 2.5
        : 0;
    // Per-Hero Awakening Ground & Aura Polish (Titan boot wind rings, Kaze orange footsteps, Vector bounce ripples, Kensai green mist!)
    if (isAwakened && s.grounded) {
      s.awakeStepCd -= rawDt;
      if (s.awakeStepCd <= 0) {
        s.awakeStepCd = 0.28;
        if (s.heroId === 'titan') {
          spawnRing(s.pos.x, s.pos.y + 0.16, s.pos.z, 4.6, '#ffffff', 0.32);
          // Faint white steam rising off TITAN-ZERO's shoulders during 18s Awakening!
          destruction.spawnDustCloud(s.pos.x, s.pos.y + 1.55, s.pos.z, 1, 0.65, '#f8fafc');
        } else if (s.heroId === 'kaze' && Math.hypot(s.vel.x, s.vel.z) > 4) {
          spawnRing(s.pos.x, s.pos.y + 0.12, s.pos.z, 2.2, '#f97316', 0.36);
        } else if (s.heroId === 'vector' && Math.hypot(s.vel.x, s.vel.z) > 3) {
          spawnRing(s.pos.x, s.pos.y + 0.14, s.pos.z, 3.0, '#f8fafc', 0.28);
        } else if (s.heroId === 'kensai') {
          destruction.spawnDustCloud(s.pos.x, s.pos.y + 0.3, s.pos.z, 1, 1.15, '#065f46');
        }
      }
    }
    heroAnimRef.current.stasisDomeTimer = s.stasisDomeTimer;
    s.eyeGlintTimer = Math.max(0, s.eyeGlintTimer - rawDt);
    heroAnimRef.current.eyeGlintTimer = s.eyeGlintTimer;
    s.dashIFrames = Math.max(0, s.dashIFrames - rawDt);
    s.damageIFrames = Math.max(0, s.damageIFrames - rawDt);
    s.landingTimer = Math.max(0, s.landingTimer - rawDt);
    s.shake = Math.max(0, s.shake - rawDt * 2.8);
    s.fovKick = Math.max(0, s.fovKick - rawDt * 26);
    s.hitFlash = Math.max(0, s.hitFlash - rawDt * 2.6);
    s.impactFlash = Math.max(0, s.impactFlash - rawDt * 4.2);
    s.dodgeFlash = Math.max(0, s.dodgeFlash - rawDt * 3.0);
    heroAnimRef.current.hurtTimer = s.hurtTimer;
    heroAnimRef.current.whiteFlashTimer = s.whiteFlashTimer;
    heroAnimRef.current.dashing = s.dashingTimer > 0;

    // HOLD V — MANUAL POWER CHARGE (Grounded aura burst, rising pebbles & rising synth hum!)
    const wantsCharge =
      Boolean(actions.chargePower) &&
      s.grounded &&
      s.atkAnimId === 'none' &&
      !s.isBlocking &&
      !s.flying;
    s.isPowerCharging = wantsCharge;
    heroAnimRef.current.isPowerCharging = wantsCharge;
    if (wantsCharge) {
      s.energy = Math.min(100, s.energy + 22 * rawDt);
      if (s.awakeningTimer <= 0) {
        s.awakeningGauge = Math.min(100, s.awakeningGauge + 13 * rawDt);
      }
      s.chargeHumCd -= rawDt;
      if (s.chargeHumCd <= 0) {
        s.chargeHumCd = 0.22;
        gameAudio.playChargeHumPulse(s.energy / 100);
      }
      s.chargeRingCd -= rawDt;
      if (s.chargeRingCd <= 0) {
        s.chargeRingCd = 0.26;
        spawnRing(s.pos.x, 0.14, s.pos.z, 6.2, HERO_MAP[s.heroId].accentColor, 0.36);
        destruction.spawnGravityLiftPebbles(s.pos.x, s.pos.y + 0.15, s.pos.z, 3);
      }
    } else if (s.prevPowerCharging) {
      // Drop hovering street pebbles back down with gravity when V is released!
      destruction.spawnFlyingRubble(s.pos.x, s.pos.y + 1.8, s.pos.z, 8, 4.5);
    }
    s.prevPowerCharging = wantsCharge;
    if (s.comboResetTimer > 0) {
      s.comboResetTimer -= rawDt;
      if (s.comboResetTimer <= 0) s.comboStep = 0;
    }
    if (s.bannerTimer > 0) {
      s.bannerTimer -= rawDt;
      if (s.bannerTimer <= 0) s.bannerText = '';
    }
    if (heroAnimRef.current.ultimateGlow > 0 && s.beamTimer <= 0) {
      heroAnimRef.current.ultimateGlow = Math.max(0, heroAnimRef.current.ultimateGlow - dt * 0.9);
    }

    // Gather Movement Input (WASD + Touch Stick)
    let moveInX = (actions.right ? 1 : 0) - (actions.left ? 1 : 0);
    let moveInZ = (actions.down ? 1 : 0) - (actions.up ? 1 : 0);
    if (touch.stickActive) {
      const shaped = shapeStick(
        touch.stickX,
        touch.stickY,
        getConfig('touchDeadZone'),
        getConfig('touchSteerExpo'),
      );
      moveInX += shaped.x;
      moveInZ += shaped.y;
    }
    const moveMag = Math.hypot(moveInX, moveInZ);
    if (moveMag > 1) {
      moveInX /= moveMag;
      moveInZ /= moveMag;
    }
    _vMove
      .set(0, 0, 0)
      .addScaledVector(_vRight, moveInX)
      .addScaledVector(_vForward, -moveInZ);

    // SHIFT DASH-DODGE + KAZE PASSIVE ("DECOY SUBSTITUTION": leaves tumbling 3D wooden log + appears 10u behind boss!)
    const dashEdge = actions.sprint && !s.prevDash;
    s.prevDash = actions.sprint;
    if (dashEdge && s.cdDash <= 0) {
      s.cdDash = 1.35 * cdMult;
      s.dashStartTime = nowSec;
      s.dashIFrames = 0.46;
      s.dashingTimer = 0.32;
      s.dodgeFlash = 0.7;
      flashAbilitySlot('Shift');

      let kazeSubTriggered = false;
      if (s.heroId === 'kaze' && s.bossActive && s.bossHp > 0) {
        let threatIdx = -1;
        for (let vi = 0; vi < MAX_VILLAINS; vi++) {
          const tv = villainsRef.current[vi];
          const ta = villainAnimRefs.current[vi].current;
          if (!tv.active || tv.hp <= 0) continue;
          const d = Math.hypot(tv.x - s.pos.x, tv.z - s.pos.z);
          if (
            d < 13.0 &&
            (ta.attackTimer > 0 ||
              tv.slamPhase === 1 ||
              tv.superArmor ||
              tv.laserLockTimer > 0 ||
              (s.villainSigWarnTimer > 0 && s.villainSigWarnIdx === vi))
          ) {
            threatIdx = vi;
            break;
          }
        }
        if (threatIdx < 0) {
          for (let i = 0; i < projsRef.current.length; i++) {
            const pr = projsRef.current[i];
            if (
              pr.active &&
              !pr.fromPlayer &&
              Math.hypot(pr.x - s.pos.x, pr.y - (s.pos.y + 1.2), pr.z - s.pos.z) < 11.0
            ) {
              threatIdx = s.primaryVillainIdx;
              break;
            }
          }
        }
        if (threatIdx >= 0) {
          const tv = villainsRef.current[threatIdx] ?? villainsRef.current[s.primaryVillainIdx];
          kazeSubTriggered = true;
          // White smoke burst + wooden clack SFX + tumbling 3D wooden decoy log + instant blink directly behind attacking villain with 0.15s speed flash!
          spawnDome(s.pos.x, s.pos.y + 1.1, s.pos.z, 4.6, '#ffffff', 0.45);
          destruction.spawnDustCloud(s.pos.x, s.pos.y + 0.9, s.pos.z, 9, 1.65, '#f8fafc');
          s.subLogTimer = 2.6;
          s.subLogX = s.pos.x;
          s.subLogY = s.pos.y + 0.9;
          s.subLogZ = s.pos.z;
          s.subLogVx = (Math.random() - 0.5) * 6;
          s.subLogVy = 7.5;
          s.subLogVz = (Math.random() - 0.5) * 6;
          s.subLogRx = 0.3;
          s.subLogRz = 0.2;
          const targetX = tv ? tv.x : s.bossX;
          const targetY = tv ? tv.y : s.bossY;
          const targetZ = tv ? tv.z : s.bossZ;
          const targetRot = tv ? tv.rotY : s.bossRotY;
          const subX = THREE.MathUtils.clamp(targetX + Math.sin(targetRot) * 6.5, -162, 162);
          const subZ = THREE.MathUtils.clamp(targetZ + Math.cos(targetRot) * 6.5, -162, 162);
          s.pos.set(subX, Math.max(getGroundHeight(subX, subZ), targetY), subZ);
          s.camYaw = Math.atan2(-(targetX - s.pos.x), -(targetZ - s.pos.z));
          s.rotY = s.camYaw;
          s.dodgeFlash = 0.92;
          s.fovKick = Math.max(s.fovKick, 9);
          s.impactFlash = 0.32;
          gameAudio.playWoodDecoyClack();
          spawnRing(s.pos.x, s.pos.y + 1.1, s.pos.z, 5.4, '#22d3ee', 0.28, 0, s.rotY);
          pushDamageNumber(s.pos.x, s.pos.y + 2.1, s.pos.z, 0, '#22d3ee', 'SUBSTITUTION DECOY!');
        }
      }

      if (s.heroId === 'aether') {
        s.stasisDomeTimer = 0.85;
      }
      if (!kazeSubTriggered) {
        // Dash-cancelable 0.4s Cold Hold on ALL 6 HEROES' Q Ultimates (including KENSAI Q!)
        if (
          (s.atkAnimId === 'titan_q' ||
            s.atkAnimId === 'kaze_q' ||
            s.atkAnimId === 'aether_q' ||
            s.atkAnimId === 'kensai_q' ||
            (s.atkAnimId === 'solaris_q' && s.beamTimer <= 0) ||
            s.colossusPhase === 4) &&
          s.atkActiveFired
        ) {
          s.atkAnimId = 'none';
          s.atkLockMove = false;
          s.atkIsUlt = false;
          s.kazeQSlideTimer = 0;
          if (s.colossusPhase === 4) {
            s.colossusPhase = 0;
            s.colossusRecoveryTimer = 0;
            heroAnimRef.current.colossusStage = 0;
          }
          heroAnimRef.current.attackAnimId = 'none';
          heroAnimRef.current.attackPhase = 'none';
        }
        s.afterimageTimer = 0.42;
        s.afterimageMax = 0.42;
        s.afterimageColor = s.heroId === 'titan' ? '#ffffff' : HERO_MAP[s.heroId].accentColor;
        s.afterimageWireframe = false;
        s.afterimageX = s.pos.x;
        s.afterimageY = s.pos.y;
        s.afterimageZ = s.pos.z;
        s.afterimageYaw = s.rotY;
        const dDir = _vMove.lengthSq() > 0.04 ? _vA.copy(_vMove).normalize() : _vA.copy(_vForward);
        s.vel.x = dDir.x * 57 * mobMult;
        s.vel.z = dDir.z * 57 * mobMult;
        gameAudio.playRetroJump();
        spawnRing(s.pos.x, s.pos.y + 1.0, s.pos.z, 5.2, '#22d3ee', 0.28);
      }
    }

    // Update Kaze's Tumbling Procedural 3D Wooden Decoy Log
    if (subLogRef.current) {
      if (s.subLogTimer > 0) {
        s.subLogTimer -= dt;
        s.subLogVy += getConfig('gravity') * dt;
        s.subLogX += s.subLogVx * dt;
        s.subLogY += s.subLogVy * dt;
        s.subLogZ += s.subLogVz * dt;
        s.subLogRx += 7 * dt;
        s.subLogRz += 5 * dt;
        if (s.subLogY <= 0.35) {
          s.subLogY = 0.35;
          s.subLogVy = Math.abs(s.subLogVy) > 3 ? -s.subLogVy * 0.3 : 0;
          s.subLogVx *= 0.72;
          s.subLogVz *= 0.72;
        }
        subLogRef.current.visible = true;
        subLogRef.current.position.set(s.subLogX, s.subLogY, s.subLogZ);
        subLogRef.current.rotation.set(s.subLogRx, 0, s.subLogRz);
      } else {
        subLogRef.current.visible = false;
      }
    }
    if (afterimageRef.current) {
      if (s.afterimageTimer > 0) {
        s.afterimageTimer = Math.max(0, s.afterimageTimer - rawDt);
        const aAlpha = Math.max(0, s.afterimageTimer / Math.max(0.1, s.afterimageMax));
        afterimageRef.current.visible = true;
        afterimageRef.current.position.set(s.afterimageX, s.afterimageY, s.afterimageZ);
        afterimageRef.current.rotation.y = s.afterimageYaw;
        if (afterimageBodyMatRef.current) {
          afterimageBodyMatRef.current.color.set(s.afterimageColor);
          afterimageBodyMatRef.current.wireframe = s.afterimageWireframe;
          afterimageBodyMatRef.current.opacity = aAlpha * 0.75;
        }
        if (afterimageHeadMatRef.current) {
          afterimageHeadMatRef.current.color.set(s.afterimageColor);
          afterimageHeadMatRef.current.wireframe = s.afterimageWireframe;
          afterimageHeadMatRef.current.opacity = aAlpha * 0.85;
        }
      } else {
        afterimageRef.current.visible = false;
      }
    }

    // Jump / Charged Super-Leap / Double-Tap 3D Flight / Kaze Double-Jump
    const spaceHeld = Boolean(actions.confirm || touch.held.jump);
    const spaceJustPressed = (spaceHeld && !s.prevSpace) || (touch.taps.jump ?? 0) > 0;
    const spaceJustReleased = !spaceHeld && s.prevSpace;
    touch.taps.jump = 0;

    if (s.heroId === 'solaris') {
      if (spaceJustPressed) {
        if (nowSec - s.lastSpaceTapTime < 0.36) {
          s.flying = !s.flying;
          s.vel.y = s.flying ? 8 : 0;
          gameAudio.playRetroJump();
          spawnRing(s.pos.x, s.pos.y + 0.5, s.pos.z, 4.5, '#34d399', 0.3);
          s.lastSpaceTapTime = 0;
        } else {
          s.lastSpaceTapTime = nowSec;
          if (!s.flying && (s.grounded || s.coyoteTimer > 0)) {
            s.vel.y = getConfig('jumpPower') * mobMult;
            s.grounded = false;
            s.coyoteTimer = 0;
            gameAudio.playRetroJump();
          }
        }
      }
    } else if (s.heroId === 'titan') {
      if (spaceHeld && (s.grounded || s.coyoteTimer > 0)) {
        s.isChargingLeap = true;
        s.leapCharge = Math.min(1, s.leapCharge + dt * 1.25);
        // White ground-pressure rings pulsing under boots & vibrating street pebbles while holding Space!
        s.titanLeapPulseCd -= rawDt;
        if (s.titanLeapPulseCd <= 0) {
          s.titanLeapPulseCd = 0.18;
          spawnRing(s.pos.x, s.pos.y + 0.14, s.pos.z, 2.8 + s.leapCharge * 4.5, '#ffffff', 0.3);
          destruction.spawnGravityLiftPebbles(s.pos.x, s.pos.y + 0.12, s.pos.z, 2);
        }
      } else if (spaceJustReleased && s.isChargingLeap) {
        s.vel.y = (getConfig('jumpPower') + s.leapCharge * 34) * mobMult;
        s.vel.x += _vForward.x * s.leapCharge * 20;
        s.vel.z += _vForward.z * s.leapCharge * 20;
        s.grounded = false;
        s.coyoteTimer = 0;
        gameAudio.playRetroJump();
        if (s.leapCharge > 0.3) {
          // Loud launch boom + cracked road imprint + expanding white dust ring!
          gameAudio.playCraterRumble(0.9);
          gameAudio.playJumpLandingThud();
          s.shake = Math.max(s.shake, 0.45);
          destruction.spawnRoadCrater(s.pos.x, s.pos.z, 3.6 + s.leapCharge * 2.8, 'crater', 8);
          destruction.spawnDustCloud(s.pos.x, s.pos.y + 0.35, s.pos.z, 7, 1.85, '#cbd5e1');
          spawnRing(s.pos.x, s.pos.y + 0.18, s.pos.z, 6.5 + s.leapCharge * 8.5, '#ffffff', 0.42);
        }
        s.isChargingLeap = false;
        s.leapCharge = 0;
      } else if (!spaceHeld) {
        s.isChargingLeap = false;
        s.leapCharge = Math.max(0, s.leapCharge - dt * 3);
      }
    } else if (s.heroId === 'kaze' || s.heroId === 'aether' || s.heroId === 'kensai') {
      if (spaceJustPressed && (s.grounded || s.coyoteTimer > 0 || s.jumpsLeft > 0)) {
        const isSecond = !s.grounded && s.coyoteTimer <= 0;
        s.vel.y =
          getConfig('jumpPower') *
          (s.heroId === 'kaze'
            ? isSecond
              ? 1.28
              : 1.18
            : s.heroId === 'kensai'
              ? isSecond
                ? 1.24
                : 1.15
              : isSecond
                ? 1.2
                : 1.12) *
          mobMult;
        s.grounded = false;
        s.coyoteTimer = 0;
        s.jumpsLeft = Math.max(0, s.jumpsLeft - 1);
        if (s.heroId === 'aether') {
          if (isSecond) {
            gameAudio.playStasisBarrier();
            spawnRing(s.pos.x, s.pos.y + 0.16, s.pos.z, 5.4, '#7dd3fc', 0.32);
          } else {
            gameAudio.playRetroJump();
          }
        } else if (s.heroId === 'kensai') {
          gameAudio.playRetroJump();
          if (isSecond) {
            // Tight mid-air spinning twist with circular emerald wind ring!
            s.kensaiDoubleJumpSpinTimer = 0.42;
            gameAudio.playSwordClash();
            spawnRing(s.pos.x, s.pos.y + 0.16, s.pos.z, 6.2, '#00ff88', 0.32);
          }
        } else {
          gameAudio.playRetroJump();
          if (isSecond) {
            s.kazeDoubleJumpFlipTimer = 0.42;
            gameAudio.playWindWhooshChime();
            spawnRing(s.pos.x, s.pos.y + 0.16, s.pos.z, 6.2, '#ffffff', 0.32);
          }
        }
      }
    } else {
      if (spaceJustPressed && (s.grounded || s.coyoteTimer > 0)) {
        // Vector Awakened Form gets rubbery super-high bounce jumps!
        const rubberBounce = s.heroId === 'vector' && isAwakened ? 1.65 : 1.1;
        s.vel.y = getConfig('jumpPower') * rubberBounce * mobMult;
        s.grounded = false;
        s.coyoteTimer = 0;
        s.grappleActive = false;
        gameAudio.playRetroJump();
        if (s.heroId === 'vector' && isAwakened) {
          spawnRing(s.pos.x, s.pos.y + 0.2, s.pos.z, 6.5, '#f8fafc', 0.32);
        }
      }
    }

    // Attack Inputs (Desktop + Touch)
    const primaryPressed = Boolean(actions.primary || (touch.taps.atk ?? 0) > 0);
    touch.taps.atk = 0;
    let touchUlt = false;
    let touchSkill = false;
    let touchSpecial = false;
    if ((touch.taps.pwr ?? 0) > 0) {
      touch.taps.pwr = 0;
      if (s.energy >= 100) touchUlt = true;
      else if (s.cdSkill <= 0) touchSkill = true;
      else if (s.cdSpecial <= 0) touchSpecial = true;
    }
    const skillEdge = (actions.skill && !s.prevSkill) || touchSkill;
    const ultEdge = (actions.ultimate && !s.prevUltimate) || touchUlt;
    const specialEdge = (actions.secondary && !s.prevSpecial) || touchSpecial;

    const startThreePhase = (
      animId: AttackAnimId,
      duration: number,
      windupFrac = 0.25,
      lockMove = false,
      isUlt = false,
    ) => {
      s.atkAnimId = animId;
      s.atkElapsed = 0;
      s.atkDuration = duration;
      s.atkWindupFrac = windupFrac;
      s.atkActiveFired = false;
      s.atkLockMove = lockMove;
      s.atkIsUlt = isUlt;
      heroAnimRef.current.attackAnimId = animId;
      heroAnimRef.current.attackPhase = 'windup';
      heroAnimRef.current.attackProgress = 0;
      heroAnimRef.current.attackWindupFrac = windupFrac;
    };

    const heavyBusy =
      s.colossusPhase > 0 || (s.atkAnimId !== 'none' && s.atkIsUlt && !s.atkActiveFired);

    // LMB Primary — 4-HIT PROGRESSIVE ACTION COMBO + UPPERCUT AIR COMBO + AIR SLAM! (+30% faster cadence on VECTOR Radiant Awakening!)
    if (primaryPressed && s.cdPrimary <= 0 && !heavyBusy && !s.isPowerCharging) {
      const vecAwakeCadence = s.heroId === 'vector' && isAwakened ? 0.7 : 1.0;
      s.cdPrimary = HERO_MAP[s.heroId].primary.cooldown * cdMult * vecAwakeCadence;
      s.rotY = s.camYaw;
      flashAbilitySlot('LMB');

      // Mid-Air Follow-Up Combo Chain after an Uppercut Launcher!
      if (!s.grounded && s.pos.y > 3.0 && s.airComboHitsLeft > 0) {
        s.airComboHitsLeft--;
        if (s.airComboHitsLeft === 0) {
          // Final Air Combo Hit: Downward AIR SLAM spiking the boss straight into the asphalt!
          startThreePhase('airSlam', 0.36, 0.2, false, false);
        } else {
          // Mid-air hover strike beside the launched boss!
          s.vel.y = Math.max(s.vel.y, 4);
          s.bossVy = Math.max(s.bossVy, 4);
          s.comboStep = s.airComboHitsLeft === 1 ? 2 : 1;
          heroAnimRef.current.comboStep = s.comboStep;
          startThreePhase(
            s.heroId === 'titan'
              ? 'titan_lmb'
              : s.heroId === 'solaris'
                ? 'solaris_lmb'
                : s.heroId === 'kaze'
                  ? 'kaze_lmb'
                  : s.heroId === 'aether'
                    ? 'aether_lmb'
                    : s.heroId === 'kensai'
                      ? 'kensai_lmb'
                      : 'vector_lmb',
            0.26,
            0.2,
            false,
            false,
          );
        }
      } else {
        s.comboStep = (s.comboStep % 4) + 1;
        s.comboResetTimer = 1.3;
        heroAnimRef.current.comboStep = s.comboStep;

        if (s.comboStep === 4 && spaceHeld && s.grounded) {
          // Hold SPACE during Hit 4 -> UPPERCUT LAUNCHER (launches boss 14u high + auto-leaps hero up!)
          startThreePhase('uppercut', 0.42, 0.22, false, false);
        } else if (s.heroId === 'titan') {
          startThreePhase('titan_lmb', s.comboStep === 4 ? 0.4 : 0.32, 0.24, false, false);
        } else if (s.heroId === 'solaris') {
          s.shotHand = (s.shotHand + 1) % 2;
          heroAnimRef.current.shotHand = s.shotHand;
          startThreePhase('solaris_lmb', s.comboStep >= 3 ? 0.34 : 0.22, 0.2, false, false);
        } else if (s.heroId === 'kaze') {
          if (s.comboStep === 3 && s.grounded) {
            s.vel.y = 10.5;
            s.grounded = false;
          }
          startThreePhase('kaze_lmb', s.comboStep >= 3 ? 0.4 : 0.28, 0.24, false, false);
        } else if (s.heroId === 'aether') {
          startThreePhase('aether_lmb', s.comboStep >= 3 ? 0.36 : 0.26, 0.22, false, false);
        } else if (s.heroId === 'kensai') {
          startThreePhase('kensai_lmb', s.comboStep >= 3 ? 0.38 : 0.26, 0.22, false, false);
        } else {
          startThreePhase('vector_lmb', isAwakened ? 0.3 : 0.38, 0.24, false, false);
        }
      }
    }

    // Track Vector holding E longer to widen his Piston Volley cone!
    if (actions.skill && s.heroId === 'vector') {
      s.eHoldTime = Math.min(1.5, s.eHoldTime + rawDt);
      heroAnimRef.current.volleySpread = 1.0 + (s.eHoldTime / 1.5) * 0.85;
    } else if (!actions.skill) {
      s.eHoldTime = 0;
      if (s.pistonRemaining <= 0) heroAnimRef.current.volleySpread = 1.0;
    }

    // E Signature Skill (Titan-Zero Awakening = 1.2s CD; Aether-Six = -35% E CD; Kensai = -30% E CD!)
    if (skillEdge && s.cdSkill <= 0 && !heavyBusy && !s.isPowerCharging) {
      const awakeSkillMult =
        s.heroId === 'aether' && isAwakened
          ? 0.65
          : s.heroId === 'kensai' && isAwakened
            ? 0.7
            : 1.0;
      s.cdSkill =
        s.heroId === 'titan' && isAwakened
          ? 1.2
          : HERO_MAP[s.heroId].skill.cooldown * cdMult * awakeSkillMult;
      s.rotY = s.camYaw;
      flashAbilitySlot('E');
      triggerAttackCallout(
        HERO_MAP[s.heroId].skill.name,
        'E',
        HERO_MAP[s.heroId].accentColor,
      );
      if (s.heroId === 'titan') startThreePhase('titan_e', 0.94, 0.16, false, false);
      else if (s.heroId === 'solaris') startThreePhase('solaris_e', 0.7, 0.2, false, false);
      else if (s.heroId === 'kaze') startThreePhase('kaze_e', 0.56, 0.18 / 0.56, true, false);
      else if (s.heroId === 'aether') startThreePhase('aether_e', 0.64, 0.2 / 0.64, false, false);
      else if (s.heroId === 'kensai') {
        // 0.25s low crouched twin-sword cross stance with bright green eye glint before blitz dash!
        s.eyeGlintTimer = 0.28;
        gameAudio.playBladeDrawChime();
        startThreePhase('kensai_e', 0.68, 0.25 / 0.68, true, false);
      } else startThreePhase('vector_e', 0.96, 0.16, false, false);
    }

    // RMB Special: Solaris Phase Blink / Vector Dropkick / Aether-Six Crimson Repulse (-35% CD during Awakening!)
    if (specialEdge && s.cdSpecial <= 0 && !heavyBusy) {
      const aetherRmbCd = s.heroId === 'aether' && isAwakened ? 0.65 : 1.0;
      s.cdSpecial = HERO_MAP[s.heroId].special.cooldown * cdMult * aetherRmbCd;
      s.rotY = s.camYaw;
      flashAbilitySlot('RMB');
      if (
        s.heroId === 'solaris' ||
        s.heroId === 'vector' ||
        s.heroId === 'aether' ||
        s.heroId === 'kensai'
      ) {
        triggerAttackCallout(
          HERO_MAP[s.heroId].special.name,
          'RMB',
          HERO_MAP[s.heroId].accentColor,
        );
      }
      if (s.heroId === 'solaris') {
        // SOLARIS PASSIVE ("VANISH FOLLOW-UP"): Pressing RMB within 1.2s after knocking a villain back warps directly behind them mid-air!
        s.afterimageTimer = 0.42;
        s.afterimageMax = 0.42;
        s.afterimageColor = '#fde047';
        s.afterimageWireframe = false;
        s.afterimageX = s.pos.x;
        s.afterimageY = s.pos.y;
        s.afterimageZ = s.pos.z;
        s.afterimageYaw = s.rotY;
        s.dashIFrames = Math.max(s.dashIFrames, 0.38);

        if ((s.solarisVanishWindow > 0 || s.bossKnockbackTimer > 0) && s.bossActive && s.bossHp > 0) {
          s.solarisVanishWindow = 0;
          s.bossKnockbackTimer = 0;
          gameAudio.playTeleportChirp();
          triggerImpactLight(s.pos.x, s.pos.y + 1.4, s.pos.z, '#fde047', 0.24);
          spawnRing(s.pos.x, s.pos.y + 1.2, s.pos.z, 5.8, '#fde047', 0.28, 0, s.camYaw);
          const bx = s.bossX + Math.sin(s.bossRotY) * 4.0;
          const bz = s.bossZ + Math.cos(s.bossRotY) * 4.0;
          s.pos.set(bx, Math.max(getGroundHeight(bx, bz) + 0.5, s.bossY + 0.6), bz);
          s.vel.set(0, 3.5, 0);
          s.camYaw = Math.atan2(-(s.bossX - s.pos.x), -(s.bossZ - s.pos.z));
          s.rotY = s.camYaw;
          s.airComboHitsLeft = Math.max(s.airComboHitsLeft, 2);
          spawnDome(s.pos.x, s.pos.y + 1.2, s.pos.z, 4.5, '#fde047', 0.24);
          spawnSparks(s.pos.x, s.pos.y + 1.2, s.pos.z, 14, '#ffffff', 32, 2.6);
          pushDamageNumber(s.pos.x, s.pos.y + 2.2, s.pos.z, 0, '#fde047', 'VANISH FOLLOW-UP!');
        } else {
          // RMB — INSTANT TRANSMISSION: High-speed golden warp leaving afterimage, Fresnel burst & lightning tether!
          const startX = s.pos.x;
          const startY = s.pos.y + 1.3;
          const startZ = s.pos.z;
          gameAudio.playTeleportChirp();
          triggerImpactLight(startX, startY, startZ, '#fde047', 0.22);
          spawnRing(startX, startY, startZ, 5.4, '#fde047', 0.28, 0, s.camYaw);
          _vRayOrigin.set(s.pos.x, s.pos.y + 1.4, s.pos.z);
          const ray = raycastBuildings(_vRayOrigin, _vCamDir, 22, _vRayHit);
          const dist = ray.hit ? Math.max(2, ray.dist - 1.5) : 20;
          s.pos.addScaledVector(_vCamDir, dist);
          s.pos.y = Math.max(getGroundHeight(s.pos.x, s.pos.z) + 0.2, s.pos.y);
          spawnDome(s.pos.x, s.pos.y + 1.2, s.pos.z, 4.6, '#38bdf8', 0.24);
          spawnRing(s.pos.x, s.pos.y + 1.2, s.pos.z, 6.4, '#fde047', 0.32, 0, s.camYaw);
          spawnSparks(s.pos.x, s.pos.y + 1.2, s.pos.z, 12, '#fde047', 34, 2.4);
          lightningPool.spawnBolt(
            startX,
            startY,
            startZ,
            s.pos.x,
            s.pos.y + 1.3,
            s.pos.z,
            '#fde047',
            0.18,
            0.22,
            1.0,
          );
        }
      } else if (s.heroId === 'vector') {
        let grappled = false;
        let onBoss = false;
        if (s.bossActive && s.bossHp > 0) {
          _vA.set(s.bossX - s.pos.x, s.bossY + 2.0 - (s.pos.y + 1.5), s.bossZ - s.pos.z);
          const bd = _vA.length();
          if (bd > 5 && bd < 75 && (s.lockedOn || _vA.divideScalar(bd).dot(_vCamDir) > 0.65)) {
            s.grappleAnchor.set(s.bossX, s.bossY + 2.2, s.bossZ);
            grappled = true;
            onBoss = true;
          }
        }
        if (!grappled) {
          _vRayOrigin.set(s.pos.x, s.pos.y + 1.6, s.pos.z);
          const hit = raycastBuildings(_vRayOrigin, _vCamDir, 85, _vRayHit);
          if (hit.hit) {
            s.grappleAnchor.copy(_vRayHit);
            s.grappleAnchor.y = Math.max(s.grappleAnchor.y, 10);
            grappled = true;
          }
        }
        if (grappled) {
          s.grappleActive = true;
          s.dropkickActive = onBoss;
          s.grappleTimer = 1.4;
          s.grounded = false;
          if (onBoss) {
            startThreePhase('dropkick', 0.72, 0.12, false, false);
            s.atkActiveFired = true;
          }
          gameAudio.playArcadeLaser();
          spawnRing(s.grappleAnchor.x, s.grappleAnchor.y, s.grappleAnchor.z, 4, '#facc15', 0.32);
        }
      } else if (s.heroId === 'aether') {
        // AETHER-SIX RMB: Crimson Repulse (0.18s calm index-finger windup -> explosive crimson force orb!)
        startThreePhase('aether_rmb', 0.46, 0.18 / 0.46, false, false);
      } else if (s.heroId === 'kensai') {
        // KENSAI RMB: Gale Crescents (360-deg spin launching 3 curved neon-green wind-arc waves!)
        startThreePhase('kensai_rmb', 0.44, 0.2, false, false);
      }
    }

    // Q Ultimate (100% Energy -> Triggers Power Clash OR 0.9s Cinematic Cut-In Ult Sequence!)
    if (ultEdge && s.energy >= 100 && !heavyBusy) {
      s.energy = 0;
      s.rotY = s.camYaw;
      flashAbilitySlot('Q');
      heroAnimRef.current.ultimateGlow = 1.0;
      triggerRainPart(s.pos.x, s.pos.z, 34, 16, 1.35);
      // 60% Sky Dimming for 2.0s + Bright Hero-Colored Illumination + Left Attack Callout + 3-Cut Dynamic Cam!
      s.ultDimTimer = 2.0;
      s.dutchRollTimer = 0.85;
      s.dutchRollSign = Math.random() > 0.5 ? 1 : -1;
      triggerAttackCallout(
        HERO_MAP[s.heroId].ultimate.name,
        'Q',
        HERO_MAP[s.heroId].accentColor,
      );
      triggerImpactLight(
        s.pos.x,
        s.pos.y + 3.0,
        s.pos.z,
        HERO_MAP[s.heroId].accentColor,
        1.4,
      );

      // SYNCHRONIZED ALLY Q ULTIMATE: If Partner / Backup Ally is active & alive, they fire a synchronized Q surge!
      if (s.partnerActive && !s.partnerDowned && s.bossActive && s.bossHp > 0) {
        const pid = s.partnerId;
        const pCol = HERO_MAP[pid].accentColor;
        const tdx = s.bossX - s.partnerPos.x;
        const tdz = s.bossZ - s.partnerPos.z;
        const td = Math.hypot(tdx, tdz) || 1;
        s.partnerRotY = Math.atan2(-tdx, -tdz);
        partnerAnimRef.current.ultimateGlow = 1.0;
        spawnMultiRingShockwave(s.partnerPos.x, s.partnerPos.y + 1.5, s.partnerPos.z, 10, pCol);
        spawnProjectile(
          true,
          pid === 'aether'
            ? 'violetSphere'
            : pid === 'kensai'
              ? 'emeraldDragon'
              : pid === 'kaze'
                ? 'vortex'
                : 'plasma',
          s.partnerPos.x + (tdx / td) * 2.4,
          s.partnerPos.y + 1.8,
          s.partnerPos.z + (tdz / td) * 2.4,
          (tdx / td) * 44,
          0,
          (tdz / td) * 44,
          2.2,
          145,
          44,
          1.8,
          pCol,
        );
        pushDamageNumber(
          s.partnerPos.x,
          s.partnerPos.y + 2.5,
          s.partnerPos.z,
          0,
          pCol,
          `SYNC ${HERO_MAP[pid].ultimate.name.toUpperCase()}!`,
        );
      }

      const pvCheck = villainsRef.current[s.primaryVillainIdx];
      const bossChargingMajor =
        Boolean(
          pvCheck &&
            (pvCheck.slamPhase === 1 ||
              pvCheck.stompChargeTimer > 0 ||
              pvCheck.laserLockTimer > 0 ||
              pvCheck.sweepTimer > 0 ||
              pvCheck.vexusBarrageTimer > 0 ||
              pvCheck.vexusMeteorTimer > 0 ||
              pvCheck.superArmor),
        );

      if (!s.clashUsedThisWave && s.bossActive && s.bossHp > 0 && bossChargingMajor) {
        s.clashUsedThisWave = true;
        s.clashActive = true;
        s.clashTimer = 4.0;
        s.clashProgress = 50;
        s.bossSlamPhase = 0;
        s.bossLaserLockTimer = 0;
        s.bossSweepTimer = 0;
        gameAudio.playAwakeningRoar();
        gameAudio.playParryClang();
        impactText.spawn('CLANG!', (s.pos.x + s.bossX) * 0.5, 3.0, (s.pos.z + s.bossZ) * 0.5, 6.2);
      } else {
        // Trigger 0.9s Cinematic Cut-In + 3-Cut Dynamic Battle Camera Sequence!
        s.cinematicTimer = 0.9;
        s.cinematicMax = 0.9;
        s.cinematicHero = s.heroId;
        if (dynamicCamEnabled) {
          s.ultThreeCutTimer = 1.45;
          s.ultThreeCutMax = 1.45;
          s.ultThreeCutHero = s.heroId;
        }
        s.cinematicBannerText =
          s.heroId === 'titan'
            ? 'SERIOUS PUNCH!'
            : s.heroId === 'solaris'
              ? 'SUPER KAMEHAMEHA!'
              : s.heroId === 'kaze'
                ? 'RASENSHURIKEN!'
                : s.heroId === 'aether'
                  ? 'HOLLOW PURPLE!'
                  : s.heroId === 'kensai'
                    ? 'DRAGON TWISTER!'
                    : 'RED ROC SLAM!';

        if (s.heroId === 'titan') {
          // Exact 0.4s shadowed windup pulling rain & pebbles inward -> active lunge -> 0.4s dash-cancelable Cold Hold!
          s.cinematicTimer = 0.4;
          s.cinematicMax = 0.4;
          startThreePhase('titan_q', 1.2, 0.4 / 1.2, true, true);
          gameAudio.playAwakeningHum();
        } else if (s.heroId === 'solaris') {
          // Phase A Windup (0.55s) -> Active Beam (1.2s) -> Phase C Cold Hold (0.4s, dash-cancelable)!
          s.cinematicTimer = 0.55;
          s.cinematicMax = 0.55;
          s.beamDir.copy(_vCamDir);
          startThreePhase('solaris_q', 2.15, 0.55 / 2.15, true, true);
          gameAudio.playAwakeningHum();
        } else if (s.heroId === 'kaze') {
          // Phase A Windup (0.45s) -> Active Throw -> Phase C Backward Slide Cold Hold (0.4s, dash-cancelable)!
          s.cinematicTimer = 0.45;
          s.cinematicMax = 0.45;
          startThreePhase('kaze_q', 1.2, 0.45 / 1.2, true, true);
          gameAudio.playHowlingWindVortex();
        } else if (s.heroId === 'aether') {
          // Phase A Windup (0.55s, 50% dim, visor off, crimson+azure orbs merge) -> Active Launch -> Phase C Cold Hold (0.4s, dash-cancelable)!
          s.cinematicTimer = 0.55;
          s.cinematicMax = 0.55;
          startThreePhase('aether_q', 1.35, 0.55 / 1.35, true, true);
          gameAudio.playCosmicDomeExpand();
          gameAudio.playAwakeningHum();
        } else if (s.heroId === 'kensai') {
          // Phase A Windup (0.45s, 45% dim, headband ON, all 3 blades ignite green flames + dark-red sparks) -> Active Wave -> 0.4s Cold Hold!
          s.cinematicTimer = 0.45;
          s.cinematicMax = 0.45;
          startThreePhase('kensai_q', 1.25, 0.45 / 1.25, true, true);
          gameAudio.playBladeDrawChime();
          gameAudio.playAwakeningHum();
        } else {
          // VECTOR Q — GIANT MAGMA SLAM: 0.45s windup leaping 14u skyward with 4x fiery crimson fist -> downward slam -> 0.4s Cold Hold!
          s.cinematicTimer = 0.45;
          s.cinematicMax = 0.45;
          s.colossusPhase = 1;
          s.colossusTimer = 0.24;
          s.grappleActive = false;
          s.vel.set(_vForward.x * 12, 32, _vForward.z * 12);
          s.grounded = false;
          startThreePhase('vector_q', 2.4, 0.25, false, true);
          s.atkActiveFired = true;
          heroAnimRef.current.colossusStage = 1;
          gameAudio.playRetroJump();
          gameAudio.playSizzleSteam();
          spawnRing(s.pos.x, s.pos.y + 0.5, s.pos.z, 8.5, '#fb7185', 0.4);
        }
      }
    }

    s.prevSpace = spaceHeld;
    s.prevPrimary = actions.primary;
    s.prevSkill = actions.skill;
    s.prevUltimate = actions.ultimate;
    s.prevSpecial = actions.secondary;

    // 3-PHASE ATTACK EXECUTION UPDATE
    let targetCamZoom = 0;
    if (s.atkAnimId !== 'none' && s.colossusPhase === 0) {
      s.atkElapsed += dt;
      const prog = Math.min(1, s.atkElapsed / Math.max(0.05, s.atkDuration));
      const wf = s.atkWindupFrac;
      const phase = prog < wf ? 'windup' : prog < 0.7 ? 'active' : 'recovery';

      heroAnimRef.current.attackAnimId = s.atkAnimId;
      heroAnimRef.current.attackPhase = phase;
      heroAnimRef.current.attackProgress = prog;
      heroAnimRef.current.attackWindupFrac = wf;

      if (phase === 'windup') {
        s.rotY = s.camYaw;
        if (s.atkIsUlt) targetCamZoom = 2.4;
        if (s.atkAnimId === 'titan_q') {
          // Pull nearby rain streaks & street pebbles sharply INWARD toward TITAN-ZERO's drawn-back right fist!
          triggerRainPart(s.pos.x, s.pos.z, 22, -11, 0.22);
          destruction.pullRubbleInward(s.pos.x, s.pos.z, 22, dt * 1.6);
          if (Math.random() < 0.8) {
            destruction.spawnGravityLiftPebbles(s.pos.x, s.pos.y + 0.15, s.pos.z, 2);
            spawnInwardSwirl(s.pos.x, s.pos.y + 1.0, s.pos.z, 3, '#fef08a', 5.8);
            destruction.spawnDustCloud(s.pos.x, s.pos.y + 0.3, s.pos.z, 1, 1.1, '#94a3b8');
          }
        } else if (s.atkAnimId === 'solaris_q') {
          s.beamDir.copy(_vCamDir);
          // 14 Dark street pebbles orbit Solaris's boots + golden sparks crackle off hair during hip-cupped charge!
          if (introOrbitPebblesRef.current) {
            introOrbitPebblesRef.current.visible = true;
            introOrbitPebblesRef.current.position.set(s.pos.x, s.pos.y + 0.55, s.pos.z);
            introOrbitPebblesRef.current.rotation.y = nowSec * 2.4;
            introOrbitPebblesRef.current.scale.set(1.15, 1.15, 1.15);
          }
          if (Math.random() < 0.85) {
            destruction.spawnGravityLiftPebbles(s.pos.x, s.pos.y + 0.15, s.pos.z, 3);
            spawnSparks(s.pos.x, s.pos.y + 2.0, s.pos.z, 3, '#fde047', 24, 2.0);
            spawnInwardSwirl(s.pos.x + _vRight.x * 0.5, s.pos.y + 1.0, s.pos.z + _vRight.z * 0.5, 4, '#38bdf8', 5.0);
          }
        } else if (s.atkAnimId === 'kaze_q' && Math.random() < 0.85) {
          spawnInwardSwirl(s.pos.x, s.pos.y + 2.6, s.pos.z, 4, '#22d3ee', 5.2);
          spawnRing(s.pos.x, s.pos.y + 0.18, s.pos.z, 6.2, '#a5f3fc', 0.26);
          destruction.pullRubbleInward(s.pos.x, s.pos.z, 22, dt);
        } else if (s.atkAnimId === 'aether_q' && Math.random() < 0.85) {
          spawnInwardSwirl(s.pos.x, s.pos.y + 1.5, s.pos.z, 4, '#c084fc', 5.6);
          destruction.spawnGravityLiftPebbles(s.pos.x, s.pos.y + 0.2, s.pos.z, 2);
        } else if (s.atkAnimId === 'kensai_q' && Math.random() < 0.88) {
          // Bright green flames + dark-red sparks erupting around all 3 ignited blades!
          spawnSparks(s.pos.x, s.pos.y + 1.4, s.pos.z, 4, '#10b981', 26, 2.8);
          destruction.spawnEmbers(s.pos.x, s.pos.y + 1.1, s.pos.z, 4, '#991b1b', 22);
        }
      }

      if (prog >= wf && !s.atkActiveFired) {
        s.atkActiveFired = true;
        s.rotY = s.camYaw;
        // Restore world time to 1.0x smoothly when Q active strike lands + crisp 90ms Dynamic Impact Frame!
        if (s.atkIsUlt) {
          s.cinematicTimer = 0;
          if (introOrbitPebblesRef.current) introOrbitPebblesRef.current.visible = false;
          triggerImpactFrame(0.095, s.heroId === 'aether' || s.heroId === 'solaris');
        }
        const isHit3 = s.comboStep === 3;
        const isFin = s.comboStep === 4;
        const cMult = isFin ? 1.65 : isHit3 ? 1.25 : 1.0;
        const kbFin = isFin ? 58 : isHit3 ? 28 : 22;
        if (isFin && dynamicCamEnabled) {
          // Smart 25-deg side-angle swing for 0.6s + subtle Dutch-angle roll on 4th-hit combo knockbacks!
          s.sideAngleTimer = 0.6;
          s.sideAngleSign = s.comboStep % 2 === 0 ? 1 : -1;
          s.dutchRollTimer = 0.55;
          s.dutchRollSign = s.sideAngleSign;
        }

        if (s.atkAnimId === 'uppercut') {
          // Hold Space on Hit 4: 80ms Impact Frame + Vertical Column of Concrete Dust + 14u Skyward Launch!
          gameAudio.playMeleePunch();
          gameAudio.playRetroJump();
          triggerImpactFrame(0.08, false);
          const ux = s.pos.x + _vCamDir.x * 3.6;
          const uz = s.pos.z + _vCamDir.z * 3.6;
          triggerImpactLight(ux, 2.4, uz, HERO_MAP[s.heroId].accentColor, 0.35);
          // Rip vertical column of concrete dust upward!
          for (let h = 0.6; h <= 6.2; h += 1.8) {
            destruction.spawnDustCloud(ux, h, uz, 3, 1.35, '#94a3b8');
          }
          spawnMultiRingShockwave(ux, 1.4, uz, 9.5, HERO_MAP[s.heroId].accentColor);
          if (applyPlayerBlast(ux, 1.6, uz, 9.5, 65, 16, '#fef08a', 12)) {
            // Launch villain 16 units skyward & auto-leap beside them for 2 mid-air strikes + downward Air Slam!
            const pvUp = villainsRef.current[s.primaryVillainIdx];
            if (pvUp && pvUp.active && pvUp.hp > 0) {
              pvUp.vy = 31;
              pvUp.y += 1.6;
              pvUp.stunTimer = Math.max(pvUp.stunTimer, 1.35);
            }
            s.bossVy = 31;
            s.bossY += 1.6;
            s.bossStunTimer = 1.35;
            s.vel.set(_vForward.x * 8, 28.5, _vForward.z * 8);
            s.grounded = false;
            s.airComboHitsLeft = 3; // 2 mid-air strikes + 1 two-handed downward Air Slam!
            impactText.spawn('SMASH!', s.bossX, s.bossY + 2.5, s.bossZ, 5.2);
          }
        } else if (s.atkAnimId === 'airSlam') {
          // Two-Handed Downward AIR SLAM: Spikes villain straight into asphalt carving a sunken 3D road crater + heavy recoil & bounce!
          if (s.heroId === 'titan') {
            gameAudio.playTitanHeavyImpact(1.3);
            triggerImpactFrame(0.055, false, 0.075);
          } else {
            gameAudio.playCraterRumble(1.15);
          }
          s.chromaticFlash = 0.09;
          s.vel.y = -36;
          if (s.bossActive && s.bossHp > 0 && Math.hypot(s.bossX - s.pos.x, s.bossZ - s.pos.z) < 13) {
            const slamFloor = getGroundHeight(s.bossX, s.bossZ);
            const pvSlam = villainsRef.current[s.primaryVillainIdx];
            if (pvSlam && pvSlam.active && pvSlam.hp > 0) {
              pvSlam.vy = -44;
              pvSlam.y = Math.max(slamFloor, Math.min(pvSlam.y, slamFloor + 1.2));
            }
            s.bossVy = -44;
            s.bossY = Math.max(slamFloor, Math.min(s.bossY, slamFloor + 1.2));
            destruction.spawnRoadCrater(s.bossX, s.bossZ, 7.8, 'crater', 16, true);
            spawnMultiRingShockwave(s.bossX, 1.0, s.bossZ, 13, '#fbbf24');
            impactText.spawn('BOOM!', s.bossX, 3.0, s.bossZ, 5.6);
            applyPlayerBlast(s.bossX, 1.4, s.bossZ, 11.5, 95, 48, '#fbbf24', 12, false, s.heroId === 'titan');
          }
        } else if (s.atkAnimId === 'titan_lmb') {
          // OVERWHELMING HEAVY-IMPACT TITAN-ZERO LMB COMBO:
          // - Hits 1–2: 30ms hit-stop + snappy forward camera punch + glove-tip white sonic ring + boot ground dust puff
          // - Hits 3–4: 75ms hit-stop + directional camera recoil + 55ms high-contrast B&W CSS flash + 42Hz chest-rattling audio
          // - Hit 4: Wide conical air-cannon gust pushing cars & settled rubble slabs sideways + villain bent-back recoil & bounce-skid!
          s.vel.x += _vForward.x * (isFin ? 16 : isHit3 ? 12 : 7);
          s.vel.z += _vForward.z * (isFin ? 16 : isHit3 ? 12 : 7);
          gameAudio.playTitanHeavyImpact(isFin ? 1.22 : isHit3 ? 0.98 : 0.72);
          triggerDirectionalShake(
            isFin ? 0.95 : isHit3 ? 0.65 : 0.36,
            _vForward.x,
            0.75,
            s.pos.x,
            s.pos.z,
            isHit3 || isFin ? _vForward.x : -_vForward.x * 0.5,
            isHit3 || isFin ? _vForward.z : -_vForward.z * 0.5,
          );
          s.fovKick = Math.max(s.fovKick, isFin ? 9.5 : isHit3 ? 6.5 : 4.8);
          // Tight white sonic-cone ring snapped directly from crimson glove tip + expanding ground dust puff under boots!
          const tipX = s.pos.x + _vCamDir.x * 2.1;
          const tipY = s.pos.y + 1.45;
          const tipZ = s.pos.z + _vCamDir.z * 2.1;
          triggerImpactLight(tipX, tipY, tipZ, '#ffffff', 0.18);
          spawnRing(tipX, tipY, tipZ, isFin ? 9.6 : isHit3 ? 7.8 : 5.6, '#ffffff', 0.22, 0, s.camYaw);
          destruction.spawnDustCloud(s.pos.x, s.pos.y + 0.24, s.pos.z, 3, 1.15, '#cbd5e1');

          const px = s.pos.x + _vCamDir.x * 4.6;
          const pz = s.pos.z + _vCamDir.z * 4.6;
          if (s.comboStep === 1) {
            spawnRing(px, tipY, pz, 6.4, '#ffffff', 0.24, 0, s.camYaw);
            spawnSlash(tipX, tipY, tipZ, _vCamDir.x * 24, _vCamDir.y * 8, _vCamDir.z * 24, s.camYaw, s.camPitch, 0.35, 4.6, '#fef08a', 0.22);
          } else if (s.comboStep === 2) {
            spawnRing(px, tipY, pz, 9.2, '#fef08a', 0.28, 0, s.camYaw);
            spawnSlash(tipX, tipY, tipZ, _vCamDir.x * 26, _vCamDir.y * 8, _vCamDir.z * 26, s.camYaw, s.camPitch, -0.45, 5.8, '#fbbf24', 0.24);
            spawnSparks(px, tipY, pz, 14, '#fef08a', 38, 3.2);
          } else if (isHit3) {
            spawnMultiRingShockwave(px, tipY, pz, 10.0, '#ffffff');
            spawnSlash(px, tipY, pz, _vCamDir.x * 28, _vCamDir.y * 8, _vCamDir.z * 28, s.camYaw, s.camPitch, 0.16, 7.2, '#ffffff', 0.26);
            destruction.spawnSkidMark(px, pz, s.camYaw, 6.5);
            if (isAwakened) {
              destruction.spawnRoadCrater(px, pz, 4.8, 'crater', 8);
              impactText.spawn('KRACK!', px, tipY + 1.2, pz, 4.6);
            }
          } else {
            // Hit 4: Wide conical air-cannon gust visibly pushing nearby cars & settled rubble slabs sideways!
            s.coneBlastTimer = Math.max(s.coneBlastTimer, 0.28);
            spawnMultiRingShockwave(px, tipY, pz, 13.5, '#fbbf24');
            spawnDome(px, tipY, pz, 7.6, '#fef08a', 0.32);
            spawnSlash(px, tipY, pz, _vCamDir.x * 32, _vCamDir.y * 10, _vCamDir.z * 32, s.camYaw, s.camPitch, 0.55, 8.8, '#fef08a', 0.3);
            spawnSlash(px, tipY, pz, _vCamDir.x * 32, _vCamDir.y * 10, _vCamDir.z * 32, s.camYaw, s.camPitch, -0.55, 8.4, '#ef4444', 0.28);
            destruction.spawnRoadCrater(px, pz, isAwakened ? 6.2 : 5.2, 'crater', 12);
            destruction.pushRubbleOutward(px + _vForward.x * 4, pz + _vForward.z * 4, 18, 24);
            for (let ci = 0; ci < carsRef.current.length; ci++) {
              const c = carsRef.current[ci];
              const cdx = c.x - px;
              const cdz = c.z - pz;
              if (cdx * cdx + cdz * cdz < 22 * 22) {
                c.launched = true;
                c.isSleeping = false;
                c.vx += _vForward.x * 26 + (Math.random() - 0.5) * 8;
                c.vy = Math.max(c.vy, 7);
                c.vz += _vForward.z * 26 + (Math.random() - 0.5) * 8;
                c.angZ = (Math.random() > 0.5 ? 1 : -1) * 5;
              }
            }
            impactText.spawn('SMASH!', px, tipY + 1.2, pz, 5.2);
          }
          const kbTitan = isFin ? 74 : isHit3 ? 42 : 22;
          const hitLanded = applyPlayerBlast(
            px,
            tipY,
            pz,
            9.6,
            52 * cMult,
            kbTitan,
            '#fbbf24',
            10,
            isFin,
            isFin,
          );
          if (hitLanded) {
            if (isHit3 || isFin) {
              // 75ms hit-stop freeze + brief 55ms high-contrast white/black CSS flash overlay!
              triggerImpactFrame(0.055, false, 0.075);
              if (isHit3) {
                s.bossStunTimer = Math.max(s.bossStunTimer, 0.48);
                destruction.spawnSkidMark(s.bossX, s.bossZ, s.camYaw, 7.5);
              }
            } else {
              // LMB Hits 1–2: crisp 30ms hit-stop freeze!
              s.hitstop = Math.max(s.hitstop, 0.03);
            }
          }
        } else if (s.atkAnimId === 'titan_e') {
          s.flurryRemaining = 8;
          s.flurryTick = 0;
        } else if (s.atkAnimId === 'titan_q') {
          s.lastHitWasTitanQ = true;
          s.lastHitWasQ = true;
          s.vel.x += _vForward.x * 26;
          s.vel.z += _vForward.z * 26;
          s.coneBlastTimer = 0.85;
          triggerDirectionalShake(1.55, _vForward.x, 0.95, s.pos.x, s.pos.z, _vForward.x, _vForward.z);
          s.fovKick = 15;
          s.impactFlash = 0.95;
          // Exact 110ms freeze-frame at fist impact + dramatic 140ms B&W manga contrast flash + bold red "K.O.!"!
          s.hitstop = 0.11;
          s.dramaticKoBwFlash = 0.14;
          s.koGraphicTimer = 0.28;
          hudTelemetryRef.current.dramaticKoBwFlash = 0.14;
          hudTelemetryRef.current.koGraphicTimer = 0.28;
          onHudSync();
          gameAudio.playTitanHeavyImpact(1.55);
          gameAudio.playDramaticBassDrop();
          gameAudio.playChiptuneExplosion();
          triggerRainPart(s.pos.x + _vCamDir.x * 24, s.pos.z + _vCamDir.z * 24, 52, 24, 1.45);
          triggerImpactLight(s.pos.x + _vCamDir.x * 12, s.pos.y + 3, s.pos.z + _vCamDir.z * 12, '#fef08a', 0.55);
          const epicQ = computeEpicMoveChoreography('titan', 'specialQ', isAwakened);
          s.fovKick = Math.max(s.fovKick, epicQ.fovKick);
          s.hitstop = Math.max(s.hitstop, epicQ.hitstopSec);
          impactText.spawn(epicQ.impactWord, s.pos.x + _vCamDir.x * 10, s.pos.y + 3.4, s.pos.z + _vCamDir.z * 10, 6.4);
          spawnDome(s.pos.x + _vCamDir.x * 14, s.pos.y + 1.8, s.pos.z + _vCamDir.z * 14, epicQ.domeRadius, '#fef08a', 0.48);
          for (let li = 0; li < epicQ.lightningForks; li++) {
            const ang = (li / epicQ.lightningForks) * Math.PI * 2;
            const lx = s.pos.x + _vCamDir.x * (16 + li * 7) + Math.cos(ang) * 7;
            const lz = s.pos.z + _vCamDir.z * (16 + li * 7) + Math.sin(ang) * 7;
            lightningPool.spawnBolt(
              s.pos.x + _vCamDir.x * 2,
              s.pos.y + 1.6,
              s.pos.z + _vCamDir.z * 2,
              lx,
              s.pos.y + 1.2 + (li % 2) * 3.5,
              lz,
              li % 2 === 0 ? epicQ.primaryColor : epicQ.secondaryColor,
              0.24,
              0.3,
              1.6,
            );
          }
          for (let step = 10; step <= 118; step += 12) {
            const bx = THREE.MathUtils.clamp(s.pos.x + _vCamDir.x * step, -172, 172);
            const by = Math.max(1.2, s.pos.y + 1.5 + _vCamDir.y * step * 0.25);
            const bz = THREE.MathUtils.clamp(s.pos.z + _vCamDir.z * step, -172, 172);
            destruction.spawnScorchTrench(bx, bz, s.camYaw, 5.4, 13.5, 'scorchTrench');
            destruction.spawnFlyingRubble(bx, 0.55, bz, 6, 24);
            destruction.spawnDustCloud(bx, 0.85, bz, 3, 2.3, '#cbd5e1');
            if (step <= 58) {
              destruction.spawnRoadCrater(bx, bz, 5.8 + step * 0.06, 'crater', 10, true);
              spawnMultiRingShockwave(bx, by, bz, 10 + step * 0.28, '#fbbf24');
              applyPlayerBlast(bx, by, bz, 14 + step * 0.18, 185, 76, '#fef08a', 0, true, true);
              if (s.dramaticKoActive) break;
            } else if (step % 24 === 10) {
              spawnRing(bx, 1.5, bz, 12 + step * 0.1, '#ffffff', 0.42, 0, s.camYaw);
            }
          }
          s.lastHitWasTitanQ = false;
          s.lastHitWasQ = false;
        } else if (s.atkAnimId === 'solaris_lmb') {
          // SOLARIS 4-HIT PLASMA BOLTS & MARTIAL COMBO:
          // Hits 1–2: Fast alternating open-palm glowing cyan-gold bolts + muzzle flash + 25ms hit-stop feel
          // Hit 3: Spinning roundhouse kick launching curved golden-white crescent wave knocking villain off-balance
          // Hit 4: Heavy two-palm energy thrust with 65ms hit-stop, directional recoil & strong knockback (opens 1.2s RMB Vanish Follow-Up!)
          const mx = s.pos.x + _vCamDir.x * 2.0;
          const my = s.pos.y + 1.48;
          const mz = s.pos.z + _vCamDir.z * 2.0;
          if (s.comboStep === 3) {
            gameAudio.playSwordClash();
            gameAudio.playArcadeLaser();
            triggerImpactLight(mx, my, mz, '#fef08a', 0.2);
            spawnSlash(mx, my, mz, _vCamDir.x * 32, _vCamDir.y * 18, _vCamDir.z * 32, s.camYaw, s.camPitch, 0.14, 7.2, '#fef08a', 0.32);
            spawnProjectile(true, 'emeraldWave', mx, my, mz, _vCamDir.x * 54, _vCamDir.y * 32, _vCamDir.z * 54, 1.85, 50, 34, 1.2, '#fef08a');
            if (applyPlayerBlast(mx + _vCamDir.x * 2.5, my, mz + _vCamDir.z * 2.5, 7.6, 46, 36, '#fde047', 10)) {
              s.solarisVanishWindow = 1.2;
              s.bossStunTimer = Math.max(s.bossStunTimer, 0.5);
              s.hitstop = Math.max(s.hitstop, 0.035);
            }
          } else if (s.comboStep === 4) {
            gameAudio.playImpactBassDrop();
            gameAudio.playArcadeLaser();
            triggerDirectionalShake(0.88, _vForward.x, 0.72, s.pos.x, s.pos.z, _vForward.x, _vForward.z);
            s.fovKick = Math.max(s.fovKick, 8.5);
            const px = s.pos.x + _vCamDir.x * 4.5;
            const pz = s.pos.z + _vCamDir.z * 4.5;
            triggerImpactLight(px, my, pz, '#38bdf8', 0.28);
            lightningPool.spawnBolt(s.pos.x, s.pos.y + 1.6, s.pos.z, px, my, pz, '#fde047', 0.18, 0.22, 0.95);
            spawnDome(px, my, pz, 6.8, '#38bdf8', 0.3);
            spawnSlash(px, my, pz, _vCamDir.x * 28, _vCamDir.y * 12, _vCamDir.z * 28, s.camYaw, s.camPitch, -0.22, 8.2, '#fde047', 0.28);
            spawnMultiRingShockwave(px, my, pz, 12.5, '#fde047');
            spawnSparks(px, my, pz, 18, '#38bdf8', 42, 3.4);
            impactText.spawn('BOOM!', px, my + 1.4, pz, 5.2);
            if (applyPlayerBlast(px, my, pz, 9.8, 76, 68, '#fde047', 12, true, true)) {
              s.solarisVanishWindow = 1.2;
              triggerImpactFrame(0.055, false, 0.065);
            }
          } else {
            gameAudio.playArcadeLaser();
            const side = s.shotHand % 2 === 0 ? -0.45 : 0.45;
            const bx = s.pos.x + _vCamDir.x * 1.6 + _vRight.x * side;
            const bz = s.pos.z + _vCamDir.z * 1.6 + _vRight.z * side;
            triggerImpactLight(bx, my, bz, '#38bdf8', 0.14);
            spawnRing(bx, my, bz, 3.0, '#38bdf8', 0.18, 0, s.camYaw);
            spawnSparks(bx, my, bz, 6, '#fde047', 28, 2.2);
            spawnProjectile(true, 'plasma', bx, my, bz, _vCamDir.x * 68, _vCamDir.y * 68, _vCamDir.z * 68, 0.72, 38, 18, 1.5, '#fef08a');
          }
        } else if (s.atkAnimId === 'solaris_e') {
          const epicE = computeEpicMoveChoreography('solaris', 'skillE', isAwakened);
          s.cometDashTimer = 0.5;
          s.solarisCometHitDone = false;
          s.fovKick = Math.max(s.fovKick, epicE.fovKick);
          gameAudio.playRetroJump();
          gameAudio.playAwakeningRoar();
          triggerImpactLight(s.pos.x, s.pos.y + 1.4, s.pos.z, '#fde047', 0.36);
          spawnMultiRingShockwave(s.pos.x, s.pos.y + 1.2, s.pos.z, 8.6, '#fde047');
          spawnDome(s.pos.x, s.pos.y + 1.2, s.pos.z, 5.2, '#38bdf8', 0.28);
          for (let li = 0; li < epicE.lightningForks; li++) {
            const ang = (li / epicE.lightningForks) * Math.PI * 2;
            lightningPool.spawnBolt(
              s.pos.x,
              s.pos.y + 1.6,
              s.pos.z,
              s.pos.x + Math.cos(ang) * 6.5,
              s.pos.y + 0.4,
              s.pos.z + Math.sin(ang) * 6.5,
              li % 2 === 0 ? '#fde047' : '#38bdf8',
              0.2,
              0.24,
              1.1,
            );
          }
        } else if (s.atkAnimId === 'solaris_q') {
          const epicQ = computeEpicMoveChoreography('solaris', 'specialQ', isAwakened);
          s.vel.x -= _vForward.x * 8;
          s.vel.z -= _vForward.z * 8;
          s.beamTimer = 1.25;
          s.beamDir.copy(_vCamDir);
          s.impactFlash = 0.92;
          s.hitstop = Math.max(s.hitstop, epicQ.hitstopSec);
          s.fovKick = Math.max(s.fovKick, epicQ.fovKick);
          s.shake = isAwakened ? 1.45 : 1.0;
          gameAudio.playDramaticBeamBlast();
          gameAudio.playArcadeLaser();
          const mx = s.pos.x + s.beamDir.x * 4;
          const my = s.pos.y + 1.6;
          const mz = s.pos.z + s.beamDir.z * 4;
          triggerImpactLight(mx, my, mz, '#38bdf8', 0.65);
          spawnSparks(mx, my, mz, 24, '#7dd3fc', 48, 4.0);
          spawnDome(mx, my, mz, epicQ.domeRadius * 0.8, '#38bdf8', 0.45);
          spawnMultiRingShockwave(mx, my, mz, 13.5, '#7dd3fc');
          impactText.spawn(epicQ.impactWord, mx + s.beamDir.x * 6, my + 2.2, mz + s.beamDir.z * 6, 6.2);
          for (let li = 0; li < epicQ.lightningForks; li++) {
            const ang = (li / epicQ.lightningForks) * Math.PI * 2;
            const dist = 16 + li * 8;
            lightningPool.spawnBolt(
              mx,
              my,
              mz,
              s.pos.x + s.beamDir.x * dist + Math.cos(ang) * 4.5,
              my + s.beamDir.y * dist + Math.sin(ang) * 3.2,
              s.pos.z + s.beamDir.z * dist + Math.sin(ang) * 4.5,
              li % 2 === 0 ? '#38bdf8' : '#fde047',
              0.24,
              0.32,
              1.3,
            );
          }
        } else if (s.atkAnimId === 'kaze_lmb') {
          // KAZE 4-HIT SHARD FAN COMBO:
          // Hits 1–2: Fast agile palm strike & spinning heel kick with cyan-and-orange arc trails & 25ms hit-stop
          // Hit 3: Quick acrobatic hop fanning 3 glowing cyan plasma energy shards that spark brightly & stagger villains
          // Hit 4: Lunging forward thrust driving a condensed spinning cyan energy sphere into villain with 65ms hit-stop, camera kick & heavy asphalt-skimming knockback!
          const sx = s.pos.x + _vCamDir.x * 2.8;
          const sy = s.pos.y + 1.4;
          const sz = s.pos.z + _vCamDir.z * 2.8;
          if (s.comboStep === 3) {
            gameAudio.playSwordClash();
            gameAudio.playArcadeLaser();
            triggerImpactLight(sx, sy, sz, '#22d3ee', 0.2);
            spawnSlash(sx, sy, sz, _vCamDir.x * 28, _vCamDir.y * 16, _vCamDir.z * 28, s.camYaw, s.camPitch, 0.08, 6.2, '#22d3ee', 0.26);
            for (let k = -1; k <= 1; k++) {
              spawnProjectile(
                true,
                'shard',
                s.pos.x + _vCamDir.x * 1.4 + _vRight.x * k * 0.45,
                s.pos.y + 1.45,
                s.pos.z + _vCamDir.z * 1.4 + _vRight.z * k * 0.45,
                (_vCamDir.x + _vRight.x * k * 0.1) * 66,
                _vCamDir.y * 66,
                (_vCamDir.z + _vRight.z * k * 0.1) * 66,
                0.55,
                28,
                18,
                1.15,
                '#22d3ee',
              );
            }
          } else if (isFin) {
            // Hit 4: Lunging forward spinning cyan energy sphere thrust -> 65ms hit-stop, directional recoil & heavy skid knockback!
            s.vel.x += _vForward.x * 16;
            s.vel.z += _vForward.z * 16;
            gameAudio.playImpactBassDrop();
            gameAudio.playHowlingWindVortex();
            triggerDirectionalShake(0.92, _vForward.x, 0.78, s.pos.x, s.pos.z, _vForward.x, _vForward.z);
            s.fovKick = Math.max(s.fovKick, 9.0);
            const px = s.pos.x + _vCamDir.x * 4.2;
            const pz = s.pos.z + _vCamDir.z * 4.2;
            triggerImpactLight(px, sy, pz, '#22d3ee', 0.3);
            spawnDome(px, sy, pz, 7.2, '#22d3ee', 0.32);
            spawnSlash(px, sy, pz, _vCamDir.x * 28, _vCamDir.y * 12, _vCamDir.z * 28, s.camYaw, s.camPitch, 0.28, 7.8, '#22d3ee', 0.28);
            lightningPool.spawnBolt(s.pos.x, s.pos.y + 1.5, s.pos.z, px, sy, pz, '#22d3ee', 0.18, 0.22, 0.95);
            spawnMultiRingShockwave(px, sy, pz, 12.5, '#22d3ee');
            spawnSparks(px, sy, pz, 18, '#67e8f9', 42, 3.4);
            impactText.spawn('SHING!', px, sy + 1.3, pz, 5.2);
            if (applyPlayerBlast(px, sy, pz, 9.4, 72, 68, '#22d3ee', 12, true, true)) {
              triggerImpactFrame(0.055, false, 0.065);
            }
          } else {
            gameAudio.playSwordClash();
            triggerImpactLight(sx, sy, sz, '#22d3ee', 0.16);
            spawnSlash(sx, sy, sz, _vCamDir.x * 26, _vCamDir.y * 16, _vCamDir.z * 26, s.camYaw, s.camPitch, s.comboStep === 1 ? 0.65 : -0.35, 5.2, '#22d3ee', 0.25);
            spawnSlash(sx, sy + 0.14, sz, _vCamDir.x * 22, _vCamDir.y * 14, _vCamDir.z * 22, s.camYaw, s.camPitch, s.comboStep === 1 ? -0.52 : 0.52, 4.4, '#f97316', 0.22);
            if (applyPlayerBlast(sx, sy, sz, 6.4, 36 * cMult, 22, '#22d3ee', 8)) {
              s.hitstop = Math.max(s.hitstop, 0.025);
            }
          }
        } else if (s.atkAnimId === 'kaze_e') {
          // E — HOLO-DECOYS: Crisp smoke poof + white mist ring -> spawns 3 (or 5 Awakened) zigzag flanking Holo-Decoys!
          gameAudio.playIntroSmokeBurst();
          gameAudio.playPowerupChime();
          triggerImpactLight(s.pos.x, s.pos.y + 1.8, s.pos.z, '#fb923c', 0.35);
          spawnRing(s.pos.x, s.pos.y + 0.35, s.pos.z, 7.5, '#ffffff', 0.34);
          spawnSparks(s.pos.x, s.pos.y + 1.8, s.pos.z, 10, '#fbbf24', 28, 2.2);
          destruction.spawnDustCloud(s.pos.x - _vRight.x * 2.4, s.pos.y + 0.9, s.pos.z - _vRight.z * 2.4, 5, 1.5, '#f8fafc');
          destruction.spawnDustCloud(s.pos.x + _vRight.x * 2.4, s.pos.y + 0.9, s.pos.z + _vRight.z * 2.4, 5, 1.5, '#f8fafc');
          const maxClones = isAwakened ? 5 : 3;
          let placed = 0;
          for (let i = 0; i < decoysRef.current.length && placed < maxClones; i++) {
            const dc = decoysRef.current[i];
            if (!dc.active) {
              dc.active = true;
              const offsetSide = (placed - (maxClones - 1) * 0.5) * 2.4;
              dc.x = s.pos.x + _vRight.x * offsetSide + _vForward.x * 2;
              dc.y = s.pos.y;
              dc.z = s.pos.z + _vRight.z * offsetSide + _vForward.z * 2;
              dc.rotY = s.camYaw;
              dc.life = 8;
              lightningPool.spawnBolt(s.pos.x, s.pos.y + 1.4, s.pos.z, dc.x, dc.y + 1.4, dc.z, '#fb923c', 0.16, 0.22, 0.9);
              placed++;
            }
          }
          spawnDome(s.pos.x, s.pos.y + 1.2, s.pos.z, 6.4, '#22d3ee', 0.3);
          impactText.spawn('CLONE RUSH!', s.pos.x, s.pos.y + 3.2, s.pos.z, 4.8);
        } else if (s.atkAnimId === 'kaze_q') {
          const epicQ = computeEpicMoveChoreography('kaze', 'specialQ', isAwakened);
          s.hitstop = Math.max(s.hitstop, epicQ.hitstopSec);
          s.fovKick = Math.max(s.fovKick, epicQ.fovKick);
          s.shake = 0.85;
          // Phase C Cold Hold: Slide smoothly backward on one boot leaving glowing orange skid rings!
          s.kazeQSlideTimer = 0.4;
          s.kazeQSlideDirX = -_vForward.x;
          s.kazeQSlideDirZ = -_vForward.z;
          gameAudio.playHowlingWindVortex();
          gameAudio.playArcadeLaser();
          const kx = s.pos.x + _vCamDir.x * 2.5;
          const ky = s.pos.y + 2.2;
          const kz = s.pos.z + _vCamDir.z * 2.5;
          spawnMultiRingShockwave(kx, ky, kz, 12.5, '#22d3ee');
          spawnDome(kx, ky, kz, epicQ.domeRadius * 0.72, '#38bdf8', 0.38);
          spawnSlash(kx, ky, kz, _vCamDir.x * 32, _vCamDir.y * 16, _vCamDir.z * 32, s.camYaw, s.camPitch, 0.18, 9.8, '#22d3ee', 0.34);
          spawnSlash(kx, ky, kz, _vCamDir.x * 32, _vCamDir.y * 16, _vCamDir.z * 32, s.camYaw, s.camPitch, -0.52, 8.8, '#fb923c', 0.32);
          impactText.spawn(epicQ.impactWord, kx + _vCamDir.x * 4, ky + 1.8, kz + _vCamDir.z * 4, 6.0);
          for (let li = 0; li < epicQ.lightningForks; li++) {
            const ang = (li / epicQ.lightningForks) * Math.PI * 2;
            lightningPool.spawnBolt(
              kx,
              ky,
              kz,
              kx + Math.cos(ang) * 7.5,
              ky + (li % 2 === 0 ? 3.2 : -1.4),
              kz + Math.sin(ang) * 7.5,
              li % 2 === 0 ? '#22d3ee' : '#fb923c',
              0.2,
              0.28,
              1.2,
            );
          }
          spawnProjectile(true, 'vortex', kx, ky, kz, _vCamDir.x * 34, _vCamDir.y * 34, _vCamDir.z * 34, 2.75, 250, 52, 2.2, '#22d3ee');
        } else if (s.atkAnimId === 'vector_lmb') {
          // VECTOR 4-HIT ELASTIC RECOIL STRIKE:
          // Hit 1: 6x coiled piston right straight + crisp white air-rings + 25ms hit-stop
          // Hit 2: Wide sweeping left elastic hook + orange-red friction sparks
          // Hit 3: Elastic stretched straight kick sliding villain back with skid marks
          // Hit 4: Heavy dual-arm coiled bazooka palm thrust -> 70ms hit-stop, directional recoil, concentric white sonic rings & skyscraper-breaching knockback!
          const step = s.comboStep;
          const giantR = isAwakened ? 7.2 : 4.6;
          const giantDmg = (isAwakened ? 74 : 50) * cMult;
          const fx = s.pos.x + _vCamDir.x * 2.6;
          const fy = s.pos.y + 1.45;
          const fz = s.pos.z + _vCamDir.z * 2.6;
          if (isAwakened) {
            spawnSparks(fx, fy, fz, 10, '#ffffff', 38, 3.0);
            spawnSparks(fx, fy, fz, 8, '#ef4444', 36, 2.8);
          }

          if (step === 4) {
            gameAudio.playTitanHeavyImpact(1.25);
            triggerDirectionalShake(0.95, _vForward.x, 0.78, s.pos.x, s.pos.z, _vForward.x, _vForward.z);
            s.fovKick = Math.max(s.fovKick, 9.5);
            spawnDome(fx + _vCamDir.x * 3.5, fy, fz + _vCamDir.z * 3.5, 7.4, '#ff2e4c', 0.32);
            spawnSlash(fx + _vCamDir.x * 2.5, fy, fz + _vCamDir.z * 2.5, _vCamDir.x * 30, _vCamDir.y * 10, _vCamDir.z * 30, s.camYaw, s.camPitch, -0.18, 9.2, '#f97316', 0.28);
            for (let d = 4; d <= 18; d += 4.5) {
              const hx = s.pos.x + _vCamDir.x * d;
              const hy = s.pos.y + 1.4 + _vCamDir.y * d;
              const hz = s.pos.z + _vCamDir.z * d;
              spawnRing(hx, hy, hz, 8.5 + d * 0.2, '#ffffff', 0.28, 0, s.camYaw);
              if (applyPlayerBlast(hx, hy, hz, giantR + 2.2, giantDmg * 1.15, 76, '#ffffff', 12, true, true)) {
                impactText.spawn('SMASH!', hx, hy + 1.4, hz, 5.4);
                lightningPool.spawnBolt(s.pos.x, s.pos.y + 1.5, s.pos.z, hx, hy, hz, '#ff2e4c', 0.2, 0.24, 1.1);
                destruction.spawnRainSteam(hx, hy, hz, 4, 1.6);
                spawnMultiRingShockwave(hx, hy, hz, 13.5, '#ffffff');
                triggerImpactFrame(0.055, false, 0.07);
                break;
              }
            }
          } else if (step === 3) {
            gameAudio.playMeleePunch();
            gameAudio.playRubberBounce();
            s.shake = Math.max(s.shake, 0.45);
            s.fovKick = Math.max(s.fovKick, 6);
            for (let d = 4; d <= 16; d += 4.0) {
              const hx = s.pos.x + _vCamDir.x * d;
              const hy = s.pos.y + 1.3 + _vCamDir.y * d;
              const hz = s.pos.z + _vCamDir.z * d;
              if (applyPlayerBlast(hx, hy, hz, giantR + 0.8, giantDmg, 44, '#fb7185', 10)) {
                destruction.spawnSkidMark(s.bossX, s.bossZ, s.camYaw, 7.0);
                spawnRing(hx, hy, hz, 8.2, '#ffffff', 0.28, 0, s.camYaw);
                s.hitstop = Math.max(s.hitstop, 0.04);
                break;
              }
            }
          } else if (step === 2) {
            gameAudio.playMeleePunch();
            s.shake = Math.max(s.shake, 0.35);
            s.fovKick = Math.max(s.fovKick, 4.5);
            spawnSlash(fx, fy, fz, _vCamDir.x * 26, _vCamDir.y * 12, _vCamDir.z * 26, s.camYaw, s.camPitch, 0.12, 8.5, '#f97316', 0.28);
            spawnSparks(fx + _vCamDir.x * 2, fy, fz + _vCamDir.z * 2, 14, '#fb923c', 40, 3.0);
            for (let d = 4; d <= 16; d += 4.0) {
              const hx = s.pos.x + _vCamDir.x * d;
              const hy = s.pos.y + 1.4 + _vCamDir.y * d;
              const hz = s.pos.z + _vCamDir.z * d;
              if (applyPlayerBlast(hx, hy, hz, giantR + 1.2, giantDmg, 32, '#f97316', 10)) {
                s.hitstop = Math.max(s.hitstop, 0.025);
                break;
              }
            }
          } else {
            gameAudio.playMeleePunch();
            gameAudio.playRubberBounce();
            s.shake = Math.max(s.shake, 0.32);
            s.fovKick = Math.max(s.fovKick, 4.2);
            spawnRing(fx, fy, fz, 5.4, '#ffffff', 0.22, 0, s.camYaw);
            for (let d = 4; d <= 18; d += 4.5) {
              const hx = s.pos.x + _vCamDir.x * d;
              const hy = s.pos.y + 1.4 + _vCamDir.y * d;
              const hz = s.pos.z + _vCamDir.z * d;
              if (applyPlayerBlast(hx, hy, hz, giantR, giantDmg, 30, '#fb7185', 10)) {
                if (isAwakened) impactText.spawn('SMASH!', hx, hy + 1.2, hz, 4.6);
                spawnDome(hx, hy, hz, 4.2, '#fb923c', 0.25);
                spawnRing(hx, hy, hz, 7.5, '#ffffff', 0.28, 0, s.camYaw);
                s.hitstop = Math.max(s.hitstop, 0.025);
                break;
              }
            }
          }
        } else if (s.atkAnimId === 'vector_e') {
          s.pistonRemaining = 12;
          s.pistonTick = 0;
        } else if (s.atkAnimId === 'aether_lmb') {
          // AETHER-SIX LMB — PRISM MARTIAL ARTS (4-Hit Relaxed-Stance Chain):
          // Hit 1: Crisp right open-palm spatial push snapping electric-blue shockwave ring forward (25ms hit-stop)
          // Hit 2: Smooth spinning heel kick painting razor-sharp curved electric-blue arc ribbon
          // Hit 3: Instant short warp-step right beside villain delivering an effortless point-blank palm tap rattling screen!
          // Hit 4: Clean two-finger spatial thrust with 65ms hit-stop, directional recoil & sharp blue shockwaves breaching buildings!
          const step = s.comboStep;
          if (step === 3 && s.bossActive && s.bossHp > 0) {
            const dToV = Math.hypot(s.bossX - s.pos.x, s.bossZ - s.pos.z);
            if (dToV > 3.5 && dToV < 26) {
              // Instant short warp-step right beside the villain!
              spawnRing(s.pos.x, s.pos.y + 1.2, s.pos.z, 3.8, '#7dd3fc', 0.25);
              const wdx = s.bossX - s.pos.x;
              const wdz = s.bossZ - s.pos.z;
              const wLen = Math.hypot(wdx, wdz) || 1;
              const destX = THREE.MathUtils.clamp(s.bossX - (wdx / wLen) * 2.8, -162, 162);
              const destZ = THREE.MathUtils.clamp(s.bossZ - (wdz / wLen) * 2.8, -162, 162);
              s.pos.set(destX, Math.max(getGroundHeight(destX, destZ), s.bossY), destZ);
              s.camYaw = Math.atan2(-(s.bossX - destX), -(s.bossZ - destZ));
              s.rotY = s.camYaw;
              gameAudio.playTeleportChirp();
            }
          }
          s.vel.x += _vForward.x * (isFin ? 12 : 6);
          s.vel.z += _vForward.z * (isFin ? 12 : 6);
          const sx = s.pos.x + _vCamDir.x * 3.4;
          const sy = s.pos.y + 1.44;
          const sz = s.pos.z + _vCamDir.z * 3.4;
          triggerImpactLight(sx, sy, sz, '#38f6ff', 0.18);

          if (step === 1) {
            gameAudio.playStasisBarrier();
            gameAudio.playMeleePunch();
            spawnRing(sx, sy, sz, 6.2, '#38f6ff', 0.24, 0, s.camYaw);
            if (applyPlayerBlast(sx, sy, sz, 6.8, 44, 24, '#38f6ff', 10)) {
              s.hitstop = Math.max(s.hitstop, 0.025);
            }
          } else if (step === 2) {
            gameAudio.playSwordClash();
            spawnSlash(sx, sy, sz, _vCamDir.x * 26, _vCamDir.y * 12, _vCamDir.z * 26, s.camYaw, s.camPitch, -0.35, 7.6, '#38f6ff', 0.28);
            spawnSparks(sx, sy, sz, 10, '#7dd3fc', 36, 3.0);
            if (applyPlayerBlast(sx, sy, sz, 7.2, 48, 28, '#38f6ff', 10)) {
              s.hitstop = Math.max(s.hitstop, 0.025);
            }
          } else if (step === 3) {
            gameAudio.playImpactBassDrop();
            s.shake = Math.max(s.shake, 0.65);
            spawnRing(sx, sy, sz, 8.2, '#e0f2fe', 0.26, 0, s.camYaw);
            if (applyPlayerBlast(sx, sy, sz, 7.4, 56, 30, '#7dd3fc', 10)) {
              s.bossStunTimer = Math.max(s.bossStunTimer, 0.55);
              s.hitstop = Math.max(s.hitstop, 0.04);
            }
          } else {
            // Hit 4: Clean two-finger spatial thrust -> 65ms hit-stop, directional recoil & heavy knockback!
            gameAudio.playDramaticBassDrop();
            gameAudio.playStasisBarrier();
            triggerDirectionalShake(0.92, _vForward.x, 0.78, s.pos.x, s.pos.z, _vForward.x, _vForward.z);
            s.fovKick = Math.max(s.fovKick, 9.0);
            spawnDome(sx, sy, sz, 7.2, '#38f6ff', 0.32);
            spawnSlash(sx, sy, sz, _vCamDir.x * 28, _vCamDir.y * 12, _vCamDir.z * 28, s.camYaw, s.camPitch, 0.42, 8.4, '#38f6ff', 0.28);
            spawnMultiRingShockwave(sx, sy, sz, 12.5, '#38f6ff');
            spawnRing(sx, sy, sz, 9.8, '#ffffff', 0.28, 0, s.camYaw);
            impactText.spawn('ZAP!', sx, sy + 1.3, sz, 5.2);
            if (applyPlayerBlast(sx, sy, sz, 9.4, 74, 72, '#38f6ff', 12, true, true)) {
              triggerImpactFrame(0.055, true, 0.065);
            }
          }
        } else if (s.atkAnimId === 'aether_e') {
          // AETHER-SIX E: Azure Singularity — swirling neon-blue gravity orb (4.5u visual, 14u pull field) pulling & lifting!
          let vx = s.pos.x + _vCamDir.x * 16;
          let vz = s.pos.z + _vCamDir.z * 16;
          if (s.bossActive && s.bossHp > 0 && Math.hypot(s.bossX - s.pos.x, s.bossZ - s.pos.z) < 42) {
            vx = s.bossX;
            vz = s.bossZ;
          }
          const vy = Math.max(getGroundHeight(vx, vz) + 2.8, s.pos.y + 2.4);
          s.blueVortexActive = true;
          s.blueVortexX = THREE.MathUtils.clamp(vx, -165, 165);
          s.blueVortexY = vy;
          s.blueVortexZ = THREE.MathUtils.clamp(vz, -165, 165);
          s.blueVortexTimer = 1.45;
          s.blueVortexLifted = false;
          gameAudio.playStasisBarrier();
          gameAudio.playAwakeningHum();
          const epicE = computeEpicMoveChoreography('aether', 'skillE', isAwakened);
          triggerImpactLight(s.blueVortexX, vy, s.blueVortexZ, '#00bfff', 0.55);
          spawnMultiRingShockwave(s.blueVortexX, vy, s.blueVortexZ, 15, '#00bfff');
          spawnDome(s.blueVortexX, vy, s.blueVortexZ, epicE.domeRadius, '#38bdf8', 0.36);
          impactText.spawn(epicE.impactWord, s.blueVortexX, vy + 2.6, s.blueVortexZ, 5.4);
          for (let li = 0; li < epicE.lightningForks; li++) {
            const ang = (li / epicE.lightningForks) * Math.PI * 2;
            lightningPool.spawnBolt(
              s.blueVortexX + Math.cos(ang) * 9,
              vy + 3.5,
              s.blueVortexZ + Math.sin(ang) * 9,
              s.blueVortexX,
              vy,
              s.blueVortexZ,
              '#38bdf8',
              0.2,
              0.28,
              1.1,
            );
          }
        } else if (s.atkAnimId === 'aether_rmb') {
          // AETHER-SIX RMB: Crimson Repulse — dense pinpoint crimson force orb with 75ms hit-stop & massive building-breaching knockback!
          gameAudio.playArcadeLaser();
          gameAudio.playImpactBassDrop();
          const rx = s.pos.x + _vCamDir.x * 2.0;
          const ry = s.pos.y + 1.5;
          const rz = s.pos.z + _vCamDir.z * 2.0;
          triggerImpactLight(rx, ry, rz, '#ff2a4b', 0.28);
          spawnDome(rx, ry, rz, 5.2, '#ff2a4b', 0.26);
          spawnRing(rx, ry, rz, 5.4, '#ff2a4b', 0.24, 0, s.camYaw);
          spawnSparks(rx, ry, rz, 12, '#ff2a4b', 38, 2.8);
          lightningPool.spawnBolt(s.pos.x, s.pos.y + 1.5, s.pos.z, rx + _vCamDir.x * 6, ry, rz + _vCamDir.z * 6, '#ff2a4b', 0.18, 0.24, 1.1);
          spawnProjectile(
            true,
            'crimsonRepulse',
            rx,
            ry,
            rz,
            _vCamDir.x * 64,
            _vCamDir.y * 64,
            _vCamDir.z * 64,
            1.15,
            92,
            78,
            1.8,
            '#ff2a4b',
          );
        } else if (s.atkAnimId === 'aether_q') {
          // AETHER-SIX Q: Hollow Purple — Lapse Blue + Reversal Red convergence erupting into colossal dimensional void sphere!
          const epicQ = computeEpicMoveChoreography('aether', 'specialQ', isAwakened);
          s.impactFlash = 0.96;
          s.hitstop = Math.max(s.hitstop, epicQ.hitstopSec);
          s.fovKick = Math.max(s.fovKick, epicQ.fovKick);
          s.shake = 1.2;
          gameAudio.playDramaticBassDrop();
          gameAudio.playCosmicDomeExpand();
          gameAudio.playArcadeLaser();
          const px = s.pos.x + _vCamDir.x * 3.8;
          const py = Math.max(2.6, s.pos.y + 2.2);
          const pz = s.pos.z + _vCamDir.z * 3.8;
          triggerImpactLight(px, py, pz, '#c084fc', 0.8);
          spawnMultiRingShockwave(px, py, pz, 20, '#c084fc');
          spawnDome(px, py, pz, epicQ.domeRadius, '#a855f7', 0.46);
          impactText.spawn(epicQ.impactWord, px + _vCamDir.x * 4, py + 2.4, pz + _vCamDir.z * 4, 6.4);
          // Converging Lapse Blue + Reversal Red arcs fusing into Hollow Purple!
          lightningPool.spawnBolt(px - _vRight.x * 6.5, py + 2.2, pz - _vRight.z * 6.5, px, py, pz, '#38bdf8', 0.26, 0.34, 1.4);
          lightningPool.spawnBolt(px + _vRight.x * 6.5, py + 2.2, pz + _vRight.z * 6.5, px, py, pz, '#ff2a4b', 0.26, 0.34, 1.4);
          for (let li = 0; li < epicQ.lightningForks; li++) {
            const ang = (li / epicQ.lightningForks) * Math.PI * 2;
            lightningPool.spawnBolt(
              px,
              py,
              pz,
              px + Math.cos(ang) * 9.5 + _vCamDir.x * 8,
              py + (li % 2 === 0 ? 4.2 : -1.5),
              pz + Math.sin(ang) * 9.5 + _vCamDir.z * 8,
              li % 2 === 0 ? '#c084fc' : '#e0f2fe',
              0.22,
              0.3,
              1.4,
            );
          }
          const sphereRadius = isAwakened ? 4.8 : 3.3; // Colossal dimensional purple sphere!
          spawnProjectile(
            true,
            'violetSphere',
            px,
            py,
            pz,
            _vCamDir.x * 38,
            _vCamDir.y * 22,
            _vCamDir.z * 38,
            sphereRadius,
            275,
            74,
            2.6,
            '#a855f7',
          );
        } else if (s.atkAnimId === 'kensai_lmb') {
          // KENSAI LMB — TRI-BLADE STORM (4-Hit Whirlwind Chain; +35% reach & bonus damage during R Awakening via synced 9-blade phantomBladesGroup!):
          // Hit 1: Crisp diagonal right-hand emerald sweep (25ms hit-stop + metallic spark burst)
          // Hit 2: Counter-swinging left-hand amethyst strike painting intersecting violet-green arc ribbon
          // Hit 3: Rapid 360-degree three-blade surround spin creating twin neon emerald-violet circular slash halos staggering surrounding villains!
          // Hit 4: Heavy crossed twin-blade forward lunge with 65ms hit-stop, directional recoil, spark shower & building-breaching knockback!
          const step = s.comboStep;
          const reachMult = isAwakened ? 1.35 : 1.0;
          const phantomBonus = isAwakened ? 1.25 : 1.0;
          s.vel.x += _vForward.x * (isFin ? 16 : isHit3 ? 6 : 9);
          s.vel.z += _vForward.z * (isFin ? 16 : isHit3 ? 6 : 9);
          gameAudio.playSwordClash();
          const sx = isHit3 ? s.pos.x : s.pos.x + _vCamDir.x * 3.6;
          const sy = s.pos.y + 1.42;
          const sz = isHit3 ? s.pos.z : s.pos.z + _vCamDir.z * 3.6;
          const colA = step === 2 ? '#a855f7' : '#00ff88';
          const colB = step === 2 ? '#00ff88' : '#a855f7';
          triggerImpactLight(sx, sy, sz, colA, 0.2);

          if (isHit3) {
            // Twin neon emerald-violet circular slash halos surrounding KENSAI!
            spawnRing(s.pos.x, sy, s.pos.z, 9.6 * reachMult, '#00ff88', 0.3);
            spawnRing(s.pos.x, sy + 0.32, s.pos.z, 8.6 * reachMult, '#a855f7', 0.34);
            spawnSlash(s.pos.x, sy, s.pos.z, 0, 0, 0, s.camYaw, 0, 0.08, 8.5 * reachMult, '#00ff88', 0.28);
            spawnSlash(s.pos.x, sy + 0.2, s.pos.z, 0, 0, 0, s.camYaw + Math.PI, 0, -0.08, 8.0 * reachMult, '#a855f7', 0.28);
            spawnSparks(s.pos.x, sy, s.pos.z, 14, '#6ee7b7', 38, 3.0);
            if (applyPlayerBlast(s.pos.x, sy, s.pos.z, 9.5 * reachMult, 52 * phantomBonus, 28, '#00ff88', 10)) {
              for (let vi = 0; vi < MAX_VILLAINS; vi++) {
                const v = villainsRef.current[vi];
                if (v.active && v.hp > 0 && Math.hypot(v.x - s.pos.x, v.z - s.pos.z) < 11 * reachMult) {
                  v.stunTimer = Math.max(v.stunTimer, 0.55);
                }
              }
              s.hitstop = Math.max(s.hitstop, 0.035);
            }
          } else if (isFin) {
            // Hit 4: Heavy crossed twin-blade forward lunge -> 65ms hit-stop, directional recoil & asphalt-skimming knockback!
            gameAudio.playEmeraldWaveRoar();
            triggerDirectionalShake(0.95, _vForward.x, 0.78, s.pos.x, s.pos.z, _vForward.x, _vForward.z);
            s.fovKick = Math.max(s.fovKick, 9.5);
            spawnSlash(sx, sy, sz, _vCamDir.x * 24, _vCamDir.y * 10, _vCamDir.z * 24, s.camYaw, s.camPitch, 0.68, 9.2 * reachMult, '#00ff88', 0.3);
            spawnSlash(sx, sy, sz, _vCamDir.x * 24, _vCamDir.y * 10, _vCamDir.z * 24, s.camYaw, s.camPitch, -0.68, 9.2 * reachMult, '#a855f7', 0.3);
            spawnSparks(sx, sy, sz, 20, '#fef08a', 44, 3.4);
            spawnMultiRingShockwave(sx, sy, sz, 12.5 * reachMult, '#00ff88');
            impactText.spawn('SLASH!', sx, sy + 1.3, sz, 5.4);
            if (applyPlayerBlast(sx, sy, sz, 9.8 * reachMult, 76 * phantomBonus, 74, '#00ff88', 12, true, true)) {
              triggerImpactFrame(0.055, false, 0.065);
            }
          } else {
            spawnSlash(sx, sy, sz, _vCamDir.x * 22, _vCamDir.y * 10, _vCamDir.z * 22, s.camYaw, s.camPitch, step === 1 ? 0.62 : -0.62, 6.8 * reachMult, colA, 0.28);
            spawnSlash(sx, sy + 0.14, sz, _vCamDir.x * 18, _vCamDir.y * 10, _vCamDir.z * 18, s.camYaw, s.camPitch, step === 1 ? -0.38 : 0.38, 5.4 * reachMult, colB, 0.24);
            spawnSparks(sx, sy, sz, 12, '#fef08a', 36, 3.0);
            if (applyPlayerBlast(sx, sy, sz, 7.6 * reachMult, 46 * cMult * phantomBonus, 24, colA, 10)) {
              s.hitstop = Math.max(s.hitstop, 0.025);
            }
          }
        } else if (s.atkAnimId === 'kensai_e') {
          // KENSAI E — CROSS-SLASH DASH:
          // Phase B: Vanish-dashes 22 units straight through all villains ahead in a glowing green streak, stopping completely motionless with BACK TURNED!
          let dashDirX = _vForward.x;
          let dashDirZ = _vForward.z;
          let xArcX = s.pos.x + dashDirX * 11;
          let xArcZ = s.pos.z + dashDirZ * 11;
          if (s.bossActive && s.bossHp > 0 && Math.hypot(s.bossX - s.pos.x, s.bossZ - s.pos.z) < 34) {
            const dx = s.bossX - s.pos.x;
            const dz = s.bossZ - s.pos.z;
            const d = Math.hypot(dx, dz) || 1;
            dashDirX = dx / d;
            dashDirZ = dz / d;
            xArcX = s.bossX;
            xArcZ = s.bossZ;
          }
          const xArcY = Math.max(getGroundHeight(xArcX, xArcZ) + 2.1, s.pos.y + 1.8);
          const startX = s.pos.x;
          const startZ = s.pos.z;
          // Blitz full 22 units straight through villains ahead -> stop completely motionless with BACK TURNED!
          const destX = THREE.MathUtils.clamp(startX + dashDirX * 22, -168, 168);
          const destZ = THREE.MathUtils.clamp(startZ + dashDirZ * 22, -168, 168);
          // Glowing green streak along the 22-unit path
          for (let st = 4; st <= 20; st += 4) {
            const gx = startX + dashDirX * st;
            const gz = startZ + dashDirZ * st;
            spawnSparks(gx, s.pos.y + 1.3, gz, 4, '#00ff88', 24, 3.2);
          }
          s.pos.set(destX, Math.max(s.pos.y, getGroundHeight(destX, destZ)), destZ);
          s.vel.set(0, 0, 0); // Stops completely motionless with BACK TURNED to villains!
          s.rotY = Math.atan2(-dashDirX, -dashDirZ);
          s.kensaiBackTurnTimer = 0.34;
          s.dashIFrames = Math.max(s.dashIFrames, 0.38);
          s.fovKick = 11;
          gameAudio.playSwordClash();
          gameAudio.playTeleportChirp();
          // Leave huge glowing emerald X-arc + crossed emerald/amethyst slashes suspended mid-air behind him!
          s.kensaiXArcActive = true;
          s.kensaiXArcX = xArcX;
          s.kensaiXArcY = xArcY;
          s.kensaiXArcZ = xArcZ;
          s.kensaiXArcYaw = Math.atan2(-dashDirX, -dashDirZ);
          s.kensaiXArcTimer = 0.3;
          spawnSlash(xArcX, xArcY, xArcZ, 0, 0, 0, s.kensaiXArcYaw, 0, 0.72, 11.5, '#00ff88', 0.34);
          spawnSlash(xArcX, xArcY, xArcZ, 0, 0, 0, s.kensaiXArcYaw, 0, -0.72, 11.5, '#a855f7', 0.34);
          lightningPool.spawnBolt(startX, s.pos.y + 1.5, startZ, destX, s.pos.y + 1.5, destZ, '#00ff88', 0.22, 0.28, 1.2);
          spawnSparks(xArcX, xArcY, xArcZ, 18, '#00ff88', 38, 3.4);
          applyPlayerBlast(xArcX, xArcY, xArcZ, 8.5, 44, 10, '#00ff88', 8);
        } else if (s.atkAnimId === 'kensai_rmb') {
          // KENSAI RMB: Gale Crescents — 360-deg spin launching 3 curved neon-green wind-arc projectiles!
          gameAudio.playSwordClash();
          gameAudio.playArcadeLaser();
          const ox = s.pos.x + _vCamDir.x * 2.2;
          const oy = s.pos.y + 1.5;
          const oz = s.pos.z + _vCamDir.z * 2.2;
          triggerImpactLight(ox, oy, oz, '#10b981', 0.28);
          let waveIdx = 0;
          for (const angOff of [-0.24, 0, 0.24]) {
            const c = Math.cos(angOff);
            const sn = Math.sin(angOff);
            const vx = (_vCamDir.x * c - _vCamDir.z * sn) * 56;
            const vz = (_vCamDir.x * sn + _vCamDir.z * c) * 56;
            spawnSlash(
              ox,
              oy + (waveIdx - 1) * 0.22,
              oz,
              vx * 0.55,
              _vCamDir.y * 16,
              vz * 0.55,
              s.camYaw + angOff,
              s.camPitch,
              angOff * 1.4,
              7.2,
              waveIdx === 1 ? '#00ff88' : '#a855f7',
              0.3,
            );
            spawnProjectile(
              true,
              'emeraldWave',
              ox,
              oy,
              oz,
              vx,
              _vCamDir.y * 28,
              vz,
              1.65,
              52,
              36,
              1.45,
              '#10b981',
            );
            waveIdx++;
          }
          spawnRing(ox, oy, oz, 6.8, '#34d399', 0.26);
          spawnSparks(ox, oy, oz, 14, '#00ff88', 40, 2.8);
        } else if (s.atkAnimId === 'kensai_q') {
          // KENSAI Q: King of Hell Dragon Twister — soaring emerald-and-amethyst tempest slashes + Conqueror lightning!
          const epicQ = computeEpicMoveChoreography('kensai', 'specialQ', isAwakened);
          s.vel.x += _vForward.x * 28;
          s.vel.z += _vForward.z * 28;
          s.vel.y = Math.max(s.vel.y, 11);
          s.grounded = false;
          s.impactFlash = 0.94;
          s.chromaticFlash = 0.095;
          s.hitstop = Math.max(s.hitstop, epicQ.hitstopSec);
          s.fovKick = Math.max(s.fovKick, epicQ.fovKick);
          s.shake = 1.2;
          gameAudio.playEmeraldWaveRoar();
          gameAudio.playDramaticBassDrop();
          const qx = s.pos.x + _vCamDir.x * 4.0;
          const qy = Math.max(2.4, s.pos.y + 2.0);
          const qz = s.pos.z + _vCamDir.z * 4.0;
          triggerImpactLight(qx, qy, qz, '#00ff88', 0.8);
          spawnMultiRingShockwave(qx, qy, qz, 20, '#00ff88');
          spawnDome(qx, qy, qz, epicQ.domeRadius, '#10b981', 0.44);
          impactText.spawn(epicQ.impactWord, qx + _vCamDir.x * 4, qy + 2.4, qz + _vCamDir.z * 4, 6.4);
          for (let si = 0; si < epicQ.slashCount; si++) {
            const roll = (si % 2 === 0 ? 1 : -1) * (0.35 + si * 0.2);
            spawnSlash(
              qx,
              qy + si * 0.65,
              qz,
              _vCamDir.x * 34,
              _vCamDir.y * 16,
              _vCamDir.z * 34,
              s.camYaw + (si - 1.5) * 0.14,
              s.camPitch,
              roll,
              11.5 + si * 1.1,
              si % 2 === 0 ? '#00ff88' : '#a855f7',
              0.38,
            );
          }
          for (let li = 0; li < epicQ.lightningForks; li++) {
            const ang = (li / epicQ.lightningForks) * Math.PI * 2;
            lightningPool.spawnBolt(
              qx + Math.cos(ang) * 4.5,
              qy + 11,
              qz + Math.sin(ang) * 4.5,
              qx + Math.cos(ang) * 6.5,
              0.4,
              qz + Math.sin(ang) * 6.5,
              li % 2 === 0 ? '#00ff88' : '#a855f7',
              0.24,
              0.32,
              1.4,
            );
          }
          destruction.spawnEmbers(qx, qy, qz, 24, '#991b1b', 34);
          spawnProjectile(
            true,
            'emeraldDragon',
            qx,
            qy,
            qz,
            _vCamDir.x * 46,
            _vCamDir.y * 18,
            _vCamDir.z * 46,
            isAwakened ? 4.5 : 3.6,
            265,
            64,
            2.3,
            '#10b981',
          );
        }
      }

      if (prog >= 1) {
        s.atkAnimId = 'none';
        s.atkLockMove = false;
        s.atkIsUlt = false;
        heroAnimRef.current.attackAnimId = 'none';
        heroAnimRef.current.attackPhase = 'none';
        heroAnimRef.current.attackProgress = 0;
      }
    }
    s.camZoom = THREE.MathUtils.lerp(s.camZoom, targetCamZoom, Math.min(1, rawDt * 10));

    // Ongoing Aether-Six E: Azure Singularity Gravity Vortex (pulls boss, cars, crates & rubble inward then lifts them up!)
    if (s.blueVortexActive) {
      s.blueVortexTimer -= dt;
      const vx = s.blueVortexX;
      const vy = s.blueVortexY;
      const vz = s.blueVortexZ;
      if (aetherBlueVortexRef.current) {
        aetherBlueVortexRef.current.visible = true;
        aetherBlueVortexRef.current.position.set(vx, vy, vz);
        aetherBlueVortexRef.current.rotation.y = nowSec * 12;
        aetherBlueVortexRef.current.rotation.x = nowSec * 6;
        const vSc =
          s.blueVortexTimer < 0.3
            ? Math.max(0.1, (s.blueVortexTimer / 0.3) * 2.4)
            : 1.4 + Math.sin(nowSec * 28) * 0.18;
        aetherBlueVortexRef.current.scale.set(vSc, vSc, vSc);
      }
      if (Math.random() < 0.8) {
        spawnInwardSwirl(vx, vy, vz, 4, '#38bdf8', 11);
        destruction.pullRubbleInward(vx, vz, 28, dt * 1.5);
      }
      // Pull ALL active villains inside 14-unit gravity field in tight spiral tracks during first 1.15s!
      if (s.blueVortexTimer > 0.3) {
        for (let vi = 0; vi < MAX_VILLAINS; vi++) {
          const v = villainsRef.current[vi];
          if (!v.active || v.hp <= 0) continue;
          const vdx = vx - v.x;
          const vdz = vz - v.z;
          const vd = Math.hypot(vdx, vdz) || 0.01;
          if (vd < 16) {
            const pull = (1 - vd / 16) * 54 + 22;
            const nx = vdx / vd;
            const nz = vdz / vd;
            // Tight inward spiral swirl!
            v.vx += (nx * pull - nz * 18) * dt;
            v.vz += (nz * pull + nx * 18) * dt;
            v.vy = Math.max(v.vy, 5);
          }
        }
      }
      // Pull nearby Cars & Crates inward!
      for (let i = 0; i < carsRef.current.length; i++) {
        const c = carsRef.current[i];
        const cdx = vx - c.x;
        const cdz = vz - c.z;
        const cd = Math.hypot(cdx, cdz) || 0.01;
        if (cd < 28) {
          c.launched = true;
          c.isSleeping = false;
          c.vx += (cdx / cd) * 46 * dt;
          c.vz += (cdz / cd) * 46 * dt;
          c.vy = Math.max(c.vy, 6);
          c.angY = 5;
        }
      }
      for (let i = 0; i < cratesRef.current.length; i++) {
        const cr = cratesRef.current[i];
        if (!cr.active) continue;
        const cdx = vx - cr.x;
        const cdz = vz - cr.z;
        const cd = Math.hypot(cdx, cdz) || 0.01;
        if (cd < 26) {
          cr.launched = true;
          cr.isSleeping = false;
          cr.matrixDirty = true;
          cr.vx += (cdx / cd) * 48 * dt;
          cr.vz += (cdz / cd) * 48 * dt;
          cr.vy = Math.max(cr.vy, 7);
        }
      }
      // Final Gravity Lift Burst at timer <= 0.3s (deep spatial bass thoom lifting everything sky-high)!
      if (!s.blueVortexLifted && s.blueVortexTimer <= 0.3) {
        s.blueVortexLifted = true;
        gameAudio.playDramaticBassDrop();
        gameAudio.playCraterRumble(0.95);
        spawnMultiRingShockwave(vx, vy, vz, 16, '#00bfff');
        impactText.spawn('VROOOM!', vx, vy + 2.5, vz, 5.2);
        for (let vi = 0; vi < MAX_VILLAINS; vi++) {
          const v = villainsRef.current[vi];
          if (!v.active || v.hp <= 0) continue;
          if (Math.hypot(v.x - vx, v.z - vz) < 15) {
            v.vy = 28;
            v.stunTimer = Math.max(v.stunTimer, 0.95);
          }
        }
        applyPlayerBlast(vx, vy, vz, 15, 105, 18, '#00bfff', 14, true);
        for (let i = 0; i < carsRef.current.length; i++) {
          const c = carsRef.current[i];
          if (Math.hypot(c.x - vx, c.z - vz) < 16) {
            c.vy = 24;
          }
        }
      }
      if (s.blueVortexTimer <= 0) {
        s.blueVortexActive = false;
        if (aetherBlueVortexRef.current) aetherBlueVortexRef.current.visible = false;
      }
    } else if (aetherBlueVortexRef.current) {
      aetherBlueVortexRef.current.visible = false;
    }

    // Ongoing Kensai E Delayed Glowing Emerald X-Arc (hangs 0.3s mid-air then bursts & scars the asphalt!)
    if (s.kensaiXArcActive) {
      s.kensaiXArcTimer -= dt;
      if (kensaiXArcRef.current) {
        kensaiXArcRef.current.visible = true;
        kensaiXArcRef.current.position.set(s.kensaiXArcX, s.kensaiXArcY, s.kensaiXArcZ);
        kensaiXArcRef.current.rotation.set(0, s.kensaiXArcYaw, 0);
        const pulse = 1.0 + (0.3 - Math.max(0, s.kensaiXArcTimer)) * 1.4;
        kensaiXArcRef.current.scale.set(pulse, pulse, 1);
      }
      if (s.kensaiXArcTimer <= 0) {
        s.kensaiXArcActive = false;
        s.kensaiBackTurnTimer = 0;
        if (kensaiXArcRef.current) kensaiXArcRef.current.visible = false;
        const xx = s.kensaiXArcX;
        const xy = s.kensaiXArcY;
        const xz = s.kensaiXArcZ;
        const xyaw = s.kensaiXArcYaw;
        gameAudio.playEmeraldWaveRoar();
        gameAudio.playCraterRumble(1.05);
        s.chromaticFlash = 0.085;
        s.shake = Math.max(s.shake, 0.95);
        triggerImpactLight(xx, xy, xz, '#00ff88', 0.5);
        destruction.spawnScorchTrench(xx, xz, xyaw + 0.72, 3.0, 14, 'emeraldTrail');
        destruction.spawnScorchTrench(xx, xz, xyaw - 0.72, 3.0, 14, 'emeraldTrail');
        lightningPool.spawnBolt(xx, xy + 8.5, xz, xx, xy - 1.2, xz, '#10b981', 0.2, 0.26, 1.4);
        spawnMultiRingShockwave(xx, xy, xz, 15, '#00ff88');
        spawnSparks(xx, xy, xz, 24, '#6ee7b7', 44, 3.8);
        impactText.spawn('SHING!', xx, xy + 1.8, xz, 5.6);
        if (applyPlayerBlast(xx, xy, xz, 12.5, 124, 48, '#00ff88', 12, true, true)) {
          // Exact 75ms hit-stop detonation when KENSAI snaps blades cleanly back into stance!
          triggerImpactFrame(0.055, false, 0.075);
        }
      }
    } else if (kensaiXArcRef.current) {
      kensaiXArcRef.current.visible = false;
    }

    // Ongoing Multi-Tick Abilities
    if (s.flurryRemaining > 0) {
      s.flurryTick -= dt;
      if (s.flurryTick <= 0) {
        s.flurryRemaining--;
        const isFlurryFinisher = s.flurryRemaining === 0;
        s.flurryTick = 0.082;
        if (isFlurryFinisher) {
          // Final sudden heavy palm-thrust burst blasting villain 30 units back with 75ms hit-stop + 55ms B&W flash!
          gameAudio.playTitanHeavyImpact(1.25);
          triggerDirectionalShake(1.05, _vForward.x, 0.85, s.pos.x, s.pos.z, _vForward.x, _vForward.z);
          s.fovKick = Math.max(s.fovKick, 10);
          s.coneBlastTimer = Math.max(s.coneBlastTimer, 0.32);
          const px = s.pos.x + _vCamDir.x * 5.8;
          const py = s.pos.y + 1.45;
          const pz = s.pos.z + _vCamDir.z * 5.8;
          triggerImpactLight(px, py, pz, '#ffffff', 0.36);
          spawnMultiRingShockwave(px, py, pz, 16, '#fef08a');
          spawnDome(px, py, pz, 8.8, '#fef08a', 0.36);
          lightningPool.spawnBolt(s.pos.x, s.pos.y + 1.5, s.pos.z, px + _vRight.x * 4, py + 2.5, pz + _vRight.z * 4, '#fef08a', 0.2, 0.24, 1.2);
          lightningPool.spawnBolt(s.pos.x, s.pos.y + 1.5, s.pos.z, px - _vRight.x * 4, py + 2.5, pz - _vRight.z * 4, '#ef4444', 0.2, 0.24, 1.2);
          spawnSparks(px, py, pz, 18, '#fef08a', 48, 4.2);
          destruction.spawnEmbers(px, py, pz, 12, '#ff6b1a', 32);
          destruction.spawnDustCloud(s.pos.x, s.pos.y + 0.3, s.pos.z, 5, 1.6, '#cbd5e1');
          impactText.spawn('BARRAGE!', px, py + 1.6, pz, 5.8);
          if (applyPlayerBlast(px, py, pz, 11.5, 68, 78, '#ffffff', 8, true, true)) {
            triggerImpactFrame(0.055, false, 0.075);
          }
        } else {
          gameAudio.playTitanHeavyImpact(0.65);
          if (s.flurryRemaining % 2 === 0) gameAudio.playWindWhooshChime();
          s.shake = Math.max(s.shake, 0.28);
          const dist = 3.8 + (7 - s.flurryRemaining) * 1.1;
          const px = s.pos.x + _vCamDir.x * dist;
          const py = s.pos.y + 1.4;
          const pz = s.pos.z + _vCamDir.z * dist;
          triggerImpactLight(px, py, pz, '#ffffff', 0.16);
          spawnRing(px, py, pz, 8.6, '#ffffff', 0.24, 0, s.camYaw);
          if (s.flurryRemaining % 2 === 0) {
            spawnSlash(
              px,
              py + (Math.random() - 0.5) * 0.9,
              pz,
              _vCamDir.x * 26,
              _vCamDir.y * 8,
              _vCamDir.z * 26,
              s.camYaw,
              s.camPitch,
              (s.flurryRemaining % 4 === 0 ? 1 : -1) * 0.68,
              6.4,
              '#fef08a',
              0.22,
            );
          }
          spawnSparks(px, py, pz, 7, s.flurryRemaining % 2 === 0 ? '#ffffff' : '#f97316', 44, 3.8);
          // Continuous hail of bouncing orange-white sparks across the villain!
          destruction.spawnEmbers(px, py, pz, 5, '#fb923c', 26);
          triggerRainPart(px, pz, 16, 10, 0.3);
          for (let ci = 0; ci < carsRef.current.length; ci++) {
            const c = carsRef.current[ci];
            if (!c.launched && Math.hypot(c.x - px, c.z - pz) < 16) {
              c.rotZ = (Math.random() - 0.5) * 0.14;
              c.rotX = (Math.random() - 0.5) * 0.1;
            }
          }
          applyPlayerBlast(px, py, pz, 8.4, 34, 22, '#f59e0b', 5);
        }
      }
    }
    if (s.pistonRemaining > 0) {
      s.pistonTick -= dt;
      if (s.pistonTick <= 0) {
        s.pistonRemaining--;
        s.pistonTick = 0.072;
        gameAudio.playElasticPistonThump();
        s.shake = Math.max(s.shake, 0.26);
        const hx = s.pos.x + _vCamDir.x * 8.8;
        const hy = s.pos.y + 1.4;
        const hz = s.pos.z + _vCamDir.z * 8.8;
        const spreadVal = heroAnimRef.current.volleySpread;
        const spreadR = 8.2 * spreadVal;
        const hotCrimson = spreadVal > 1.2;
        triggerImpactLight(hx, hy, hz, hotCrimson ? '#ef4444' : '#f97316', 0.15);
        spawnRing(hx, hy, hz, spreadR * 0.78, hotCrimson ? '#ef4444' : '#fb923c', 0.24, 0, s.camYaw);
        spawnSparks(hx, hy, hz, 8, hotCrimson ? '#ff2a4a' : '#fef08a', 42, 3.2);
        if (s.pistonRemaining % 3 === 0) {
          // Conqueror's Haki crimson-black lightning crackling across Luffy's Gatling barrage!
          lightningPool.spawnBolt(
            s.pos.x,
            s.pos.y + 1.5,
            s.pos.z,
            hx + (Math.random() - 0.5) * 4,
            hy + (Math.random() - 0.5) * 2,
            hz + (Math.random() - 0.5) * 4,
            s.pistonRemaining % 2 === 0 ? '#ff1e42' : '#f97316',
            0.18,
            0.22,
            1.0,
          );
        }
        destruction.spawnEmbers(hx, hy, hz, 6, hotCrimson ? '#dc2626' : '#f97316', 24);
        applyPlayerBlast(hx, hy, hz, spreadR, 28, 22, hotCrimson ? '#ef4444' : '#fb7185', 4);
      }
    }
    heroAnimRef.current.cometActive = s.cometDashTimer > 0;
    if (s.cometDashTimer > 0) {
      // E — COMET SURGE: Supersonic horizontal dash lighting up wet puddles, sliding parked cars aside & launching hit villains upward with 60ms hit-stop!
      s.cometDashTimer = Math.max(0, s.cometDashTimer - dt);
      s.vel.copy(_vCamDir).multiplyScalar(75 * mobMult);
      if (Math.random() < 0.65) {
        spawnRing(s.pos.x, s.pos.y + 1.3, s.pos.z, 5.8, '#fef08a', 0.26, 0, s.camYaw);
        triggerImpactLight(s.pos.x, s.pos.y + 1.5, s.pos.z, '#fde047', 0.16);
      }
      // Slide nearby parked cars cleanly aside as Solaris streaks past!
      for (let ci = 0; ci < carsRef.current.length; ci++) {
        const c = carsRef.current[ci];
        const cdx = c.x - s.pos.x;
        const cdz = c.z - s.pos.z;
        const cd2 = cdx * cdx + cdz * cdz;
        if (cd2 < 12 * 12 && cd2 > 0.04) {
          const cd = Math.sqrt(cd2);
          c.launched = true;
          c.isSleeping = false;
          c.vx += (cdx / cd) * 24 * dt * 10;
          c.vz += (cdz / cd) * 24 * dt * 10;
          c.vy = Math.max(c.vy, 4.5);
        }
      }
      spawnBurst(s.pos.x, s.pos.y + 1.2, s.pos.z, 4, '#fde047', 4, 14, 0.36, 2);
      if (applyPlayerBlast(s.pos.x, s.pos.y + 1.3, s.pos.z, 6.2, 42, 34, '#fde047', 5)) {
        if (!s.solarisCometHitDone) {
          s.solarisCometHitDone = true;
          s.solarisVanishWindow = 1.2;
          s.hitstop = Math.max(s.hitstop, 0.06);
          const pvC = villainsRef.current[s.primaryVillainIdx];
          if (pvC && pvC.active && pvC.hp > 0) {
            pvC.vy = Math.max(pvC.vy, 18);
          }
          spawnSparks(s.pos.x, s.pos.y + 1.6, s.pos.z, 18, '#fef08a', 42, 3.6);
        }
      }
    }
    if (s.beamTimer > 0) {
      s.beamTimer = Math.max(0, s.beamTimer - dt);
      s.beamDir.lerp(_vCamDir, Math.min(1, dt * 3.5)).normalize();
      s.shake = Math.max(s.shake, isAwakened ? 0.72 : 0.45);
      triggerImpactLight(
        s.pos.x + s.beamDir.x * 16,
        s.pos.y + 2.4,
        s.pos.z + s.beamDir.z * 16,
        '#38bdf8',
        0.16,
      );
      triggerRainPart(s.pos.x + s.beamDir.x * 18, s.pos.z + s.beamDir.z * 18, 24, 14, 0.25);
      if (Math.random() < 0.65) {
        const d = 6 + Math.random() * 44;
        spawnSparks(
          s.pos.x + s.beamDir.x * d,
          s.pos.y + 1.5 + s.beamDir.y * d,
          s.pos.z + s.beamDir.z * d,
          3,
          '#7dd3fc',
          28,
          2.6,
        );
      }
      // SOLARIS Q Beam: Carve permanent glowing molten canyon trail + collapse any skyscraper directly in its path!
      if (Math.random() < dt * 10) {
        const dist = 7 + Math.random() * 46;
        const tx = s.pos.x + s.beamDir.x * dist;
        const tz = s.pos.z + s.beamDir.z * dist;
        const beamYaw = Math.atan2(s.beamDir.x, s.beamDir.z);
        destruction.spawnScorchTrench(tx, tz, beamYaw, isAwakened ? 6.2 : 4.6, 10.5, 'scorchTrench');
        destruction.spawnDustCloud(tx, 0.6, tz, 2, 1.6, '#cbd5e1');
        if (Math.random() < 0.25) gameAudio.playSizzleSteam();
      }
      s.lastHitWasQ = true;
      const beamR = isAwakened ? 8.2 : 5.4;
      for (let step = 6; step <= 64; step += 8) {
        const bx = s.pos.x + s.beamDir.x * step;
        const by = s.pos.y + 1.5 + s.beamDir.y * step;
        const bz = s.pos.z + s.beamDir.z * step;
        applyPlayerBlast(bx, by, bz, beamR, 235 * dt, 38, '#38bdf8', 0, true);
        if (s.dramaticKoActive) break;
      }
      s.lastHitWasQ = false;
    } else if (s.atkAnimId === 'solaris_q' && s.atkActiveFired && Math.random() < 0.6) {
      // Phase C Cold Hold (0.4s): Rising white steam & residual blue sparks off Solaris's forearms!
      destruction.spawnDustCloud(s.pos.x + _vForward.x * 0.6, s.pos.y + 1.45, s.pos.z + _vForward.z * 0.6, 1, 0.62, '#f8fafc');
      spawnSparks(s.pos.x + _vForward.x * 0.7, s.pos.y + 1.45, s.pos.z + _vForward.z * 0.7, 2, '#38bdf8', 14, 1.4);
    }
    if (s.colossusPhase === 1) {
      s.colossusTimer -= rawDt;
      heroAnimRef.current.colossusStage = 1;
      if (Math.random() < 0.8) {
        destruction.spawnDustCloud(s.pos.x, s.pos.y + 1.6, s.pos.z, 2, 1.35, '#f8fafc');
        spawnRing(s.pos.x, s.pos.y + 1.6, s.pos.z, 5.2, '#f8fafc', 0.28);
        spawnSparks(s.pos.x, s.pos.y + 2.0, s.pos.z, 3, '#ef4444', 24, 2.2);
      }
      if (s.colossusTimer <= 0) {
        s.colossusPhase = 2;
        s.colossusTimer = 0.21;
        s.vel.set(0, 0, 0);
        heroAnimRef.current.colossusStage = 2;
      }
    } else if (s.colossusPhase === 2) {
      s.colossusTimer -= rawDt;
      s.vel.set(0, 0, 0);
      if (Math.random() < 0.75) {
        spawnSparks(s.pos.x, s.pos.y + 2.2, s.pos.z, 4, '#dc2626', 28, 2.4);
      }
      if (s.colossusTimer <= 0) {
        s.colossusPhase = 3;
        s.cinematicTimer = 0;
        s.vel.set(_vForward.x * 16, -60, _vForward.z * 16);
        heroAnimRef.current.colossusStage = 3;
        s.fovKick = 11;
      }
    } else if (s.colossusPhase === 4) {
      s.colossusRecoveryTimer -= rawDt;
      heroAnimRef.current.colossusStage = 4;
      heroAnimRef.current.attackAnimId = 'vector_q';
      heroAnimRef.current.attackPhase = 'recovery';
      heroAnimRef.current.attackProgress =
        0.7 + (1 - Math.max(0, s.colossusRecoveryTimer) / 0.4) * 0.3;
      if (Math.random() < 0.55) {
        destruction.spawnDustCloud(s.pos.x, s.pos.y + 1.4, s.pos.z, 1, 0.9, '#f8fafc');
      }
      if (s.colossusRecoveryTimer <= 0) {
        s.colossusPhase = 0;
        s.atkAnimId = 'none';
        heroAnimRef.current.colossusStage = 0;
        heroAnimRef.current.attackAnimId = 'none';
        heroAnimRef.current.attackPhase = 'none';
      }
    }

    // Player Locomotion & AABB Building Collisions
    const prevY = s.pos.y;
    const baseSpd = getConfig('moveSpeed') * mobMult;
    if (s.grappleActive) {
      s.grappleTimer -= dt;
      if (s.dropkickActive && s.bossActive && s.bossHp > 0) {
        s.grappleAnchor.set(s.bossX, s.bossY + 2.0, s.bossZ);
      }
      _vA.copy(s.grappleAnchor).sub(s.pos);
      const dist = _vA.length();
      if (dist < 4.5 || s.grappleTimer <= 0 || spaceJustPressed) {
        if (s.dropkickActive && dist < 5.5) {
          // VECTOR RMB: High-speed Flying Feet-First Elastic Double Dropkick with 55ms hit-stop & heavy knockback sparks!
          gameAudio.playCraterRumble(1.05);
          s.chromaticFlash = 0.09;
          s.hitstop = 0.055;
          spawnMultiRingShockwave(s.bossX, s.bossY + 1.8, s.bossZ, 12, '#fb7185');
          spawnSparks(s.bossX, s.bossY + 2.0, s.bossZ, 18, '#fef08a', 42, 3.4);
          impactText.spawn('SMASH!', s.bossX, s.bossY + 3.0, s.bossZ, 5.2);
          applyPlayerBlast(s.bossX, s.bossY + 1.8, s.bossZ, 10.5, 96, 62, '#fb7185', 14, true, true);
        }
        s.grappleActive = false;
        s.dropkickActive = false;
        s.vel.y = Math.max(s.vel.y, 16);
        gameAudio.playRetroJump();
      } else {
        _vA.divideScalar(dist);
        s.vel.lerp(_vB.copy(_vA).multiplyScalar(72), Math.min(1, dt * 8));
      }
    } else if (s.flying) {
      _vA.set(0, 0, 0);
      if (moveMag > 0.05) {
        _vA.addScaledVector(_vRight, moveInX);
        _vA.addScaledVector(_vCamDir, -moveInZ);
      }
      if (spaceHeld) _vA.y += 1;
      if (actions.dive) _vA.y -= 1;
      if (_vA.lengthSq() > 1) _vA.normalize();
      // +35% supersonic flight speed during R Awakening + instant crisp braking back to upright hover!
      const flyAwakeMult = s.heroId === 'solaris' && isAwakened ? 1.55 * 1.35 : 1.55;
      const brakeRate = _vA.lengthSq() < 0.01 ? 14 : 8.5;
      s.vel.lerp(_vA.multiplyScalar(baseSpd * flyAwakeMult), Math.min(1, dt * brakeRate));
      s.grounded = false;
    } else if (s.cometDashTimer <= 0 && s.colossusPhase !== 2 && s.colossusPhase !== 3) {
      const moveLocked =
        (s.atkLockMove && !s.atkActiveFired) ||
        s.colossusPhase === 4 ||
        (s.atkAnimId === 'solaris_q' && s.beamTimer > 0);
      const accel = s.grounded ? 14 : 6;
      const slow = moveLocked ? 0 : s.isChargingLeap ? 0.35 : 1;
      s.vel.x = THREE.MathUtils.lerp(s.vel.x, _vMove.x * baseSpd * slow, Math.min(1, accel * dt));
      s.vel.z = THREE.MathUtils.lerp(s.vel.z, _vMove.z * baseSpd * slow, Math.min(1, accel * dt));
      s.vel.y += getConfig('gravity') * dt;
    }

    s.pos.addScaledVector(s.vel, dt);
    const col = resolveBuildingCollision(s.pos, s.vel, 0.7, 2.0, prevY);
    const debrisPlat = debrisPhysics.resolvePlatformHeight(
      s.pos.x,
      s.pos.z,
      prevY,
      s.pos.y,
      s.vel.y,
      0.7,
    );
    const wasGrounded = s.grounded;
    const rawFloorY = getGroundHeight(s.pos.x, s.pos.z);
    const playerFloorY = debrisPlat.supported
      ? Math.max(rawFloorY, debrisPlat.surfaceY)
      : rawFloorY;
    if (s.pos.y <= playerFloorY) {
      s.pos.y = playerFloorY;
      if (s.vel.y < -15) {
        s.landingTimer = 0.34;
        gameAudio.playJumpLandingThud();
        spawnRing(s.pos.x, playerFloorY + 0.15, s.pos.z, 5, '#cbd5e1', 0.3);
        if (debrisPlat.supported) {
          debrisPhysics.damageSlabsInRadius(s.pos.x, playerFloorY, s.pos.z, 3.0, 20, destruction);
        }
      }
      s.vel.y = 0;
      s.grounded = true;
      s.flying = false;
      s.jumpsLeft = 2;
    } else if (col.onRooftop) {
      if (!wasGrounded && s.vel.y < -12) {
        s.landingTimer = 0.3;
        gameAudio.playJumpLandingThud();
      }
      s.grounded = true;
      s.flying = false;
      s.jumpsLeft = 2;
    } else {
      s.grounded = false;
    }
    if (s.grounded) s.coyoteTimer = 0.14;
    else s.coyoteTimer = Math.max(0, s.coyoteTimer - dt);

    // VECTOR Q (Giant Magma Slam): 95ms white-gold impact flash, directional recoil, upturned 3D slabs, persistent fiery fissures & 0.4s Cold Hold!
    if (s.colossusPhase === 3 && (s.grounded || s.pos.y <= 0.2)) {
      s.colossusPhase = 4;
      s.colossusRecoveryTimer = 0.4;
      heroAnimRef.current.colossusStage = 4;
      s.vel.set(0, 0, 0);
      triggerDirectionalShake(1.5, 0, 1.0, s.pos.x, s.pos.z, _vForward.x, _vForward.z);
      s.fovKick = 14;
      s.impactFlash = 0.96;
      s.chromaticFlash = 0.095;
      s.dramaticKoWhiteFlash = 0.095;
      s.hitstop = 0.075;
      hudTelemetryRef.current.dramaticKoWhiteFlash = 0.095;
      onHudSync();
      gameAudio.playDramaticBassDrop();
      gameAudio.playCraterRumble(1.45);
      gameAudio.playChiptuneExplosion();
      triggerImpactLight(s.pos.x, 3.2, s.pos.z, '#ff5514', 0.55);
      destruction.spawnRoadCrater(s.pos.x, s.pos.z, 10.2, 'fieryCrater', 20, true);
      fireManager.spawnFire(s.pos.x, s.pos.y + 0.25, s.pos.z, 2.4);
      for (let f = 0; f < 5; f++) {
        const a = (f / 5) * Math.PI * 2;
        destruction.spawnScorchTrench(
          s.pos.x + Math.sin(a) * 8.5,
          s.pos.z + Math.cos(a) * 8.5,
          a,
          2.6,
          10,
          'scorchTrench',
        );
      }
      destruction.spawnDustCloud(s.pos.x, 1.0, s.pos.z, 14, 2.6, '#1e293b');
      destruction.spawnEmbers(s.pos.x, 1.0, s.pos.z, 32, '#ff5514', 36);
      spawnMultiRingShockwave(s.pos.x, s.pos.y + 0.8, s.pos.z, 28, '#fb7185');
      spawnDome(s.pos.x, s.pos.y + 0.6, s.pos.z, isAwakened ? 18 : 13.5, '#ff4500', 0.52);
      impactText.spawn('RED ROC!', s.pos.x, s.pos.y + 3.6, s.pos.z, 6.4);
      for (let li = 0; li < 4; li++) {
        const ang = (li / 4) * Math.PI * 2 + 0.4;
        lightningPool.spawnBolt(
          s.pos.x + Math.cos(ang) * 7.5,
          s.pos.y + 14,
          s.pos.z + Math.sin(ang) * 7.5,
          s.pos.x + Math.cos(ang) * 2.5,
          s.pos.y + 0.4,
          s.pos.z + Math.sin(ang) * 2.5,
          li % 2 === 0 ? '#ff1e42' : '#f97316',
          0.26,
          0.34,
          1.5,
        );
      }
      s.lastHitWasQ = true;
      applyPlayerBlast(s.pos.x, s.pos.y + 1.0, s.pos.z, 24, 255, 62, '#f97316', 0, true, true);
      s.lastHitWasQ = false;
    }

    const horizSpeed = Math.hypot(s.vel.x, s.vel.z);
    if (s.grounded && horizSpeed > 11 && Math.random() < 0.32) {
      spawnBurst(s.pos.x, s.pos.y + 0.16, s.pos.z, 2, '#94a3b8', 1.5, 4.5, 0.28, 4);
    }
    // TITAN-ZERO Fast Sprint kicks up crisp white wet-road spray rings; KAZE Shinobi Sprint leaves glowing orange-cyan wet ripples!
    if (s.heroId === 'titan' && s.grounded && horizSpeed > 14) {
      s.titanSprintSprayCd -= rawDt;
      if (s.titanSprintSprayCd <= 0) {
        s.titanSprintSprayCd = 0.16;
        spawnRing(s.pos.x, s.pos.y + 0.1, s.pos.z, 2.3, '#e2e8f0', 0.28);
      }
    } else if (s.heroId === 'kaze' && s.grounded && horizSpeed > 14) {
      s.kazeSprintRippleCd -= rawDt;
      if (s.kazeSprintRippleCd <= 0) {
        s.kazeSprintRippleCd = 0.15;
        spawnRing(
          s.pos.x,
          s.pos.y + 0.1,
          s.pos.z,
          2.4,
          Math.sin(nowSec * 18) > 0 ? '#22d3ee' : '#fb923c',
          0.3,
        );
      }
    } else if (s.heroId === 'vector' && s.grounded && horizSpeed < 1.2) {
      // Faint white steam wisps drifting off VECTOR's shoulders during idle!
      s.vectorIdleSteamCd -= rawDt;
      if (s.vectorIdleSteamCd <= 0) {
        s.vectorIdleSteamCd = 0.52;
        destruction.spawnDustCloud(s.pos.x, s.pos.y + 1.5, s.pos.z, 1, 0.55, '#f8fafc');
      }
    } else if (s.heroId === 'aether' && s.grounded && horizSpeed > 13.5) {
      // AETHER-SIX Spatial Glide pulses faint pale-blue spatial distortion rings behind his heels!
      s.aetherGlideRingCd -= rawDt;
      if (s.aetherGlideRingCd <= 0) {
        s.aetherGlideRingCd = 0.16;
        spawnRing(s.pos.x, s.pos.y + 0.16, s.pos.z, 2.6, '#bae6fd', 0.34);
      }
    } else if (s.heroId === 'kensai' && s.grounded) {
      if (horizSpeed > 14) {
        // KENSAI 24° Sprint: Crisp metallic emerald wind rings behind his boots!
        s.kensaiSprintTrailCd -= rawDt;
        if (s.kensaiSprintTrailCd <= 0) {
          s.kensaiSprintTrailCd = 0.16;
          spawnRing(s.pos.x, s.pos.y + 0.14, s.pos.z, 2.5, '#00ff88', 0.3);
        }
      } else if (horizSpeed < 1.2) {
        // Calm idle emerald mist & faint dark-red sparks drifting off blade edges!
        s.kensaiIdleMistCd -= rawDt;
        if (s.kensaiIdleMistCd <= 0) {
          s.kensaiIdleMistCd = 0.5;
          destruction.spawnDustCloud(s.pos.x, s.pos.y + 0.55, s.pos.z, 1, 0.72, '#065f46');
          destruction.spawnEmbers(s.pos.x, s.pos.y + 0.9, s.pos.z, 1, '#991b1b', 10);
        }
      }
    }
    if (s.atkAnimId === 'kensai_q' && s.atkActiveFired && Math.random() < 0.45) {
      // Phase C Cold Hold: Shaking off glowing green embers off his right blade!
      destruction.spawnEmbers(s.pos.x + _vRight.x * 0.5, s.pos.y + 1.0, s.pos.z + _vRight.z * 0.5, 2, '#00ff88', 16);
    }
    if (s.lockedOn || s.isBlocking || s.atkAnimId !== 'none' || s.beamTimer > 0 || s.grappleActive) {
      s.rotY = s.camYaw;
    } else if (horizSpeed > 1.2) {
      const targetRotY = Math.atan2(s.vel.x, s.vel.z) + Math.PI;
      const diff =
        THREE.MathUtils.euclideanModulo(targetRotY - s.rotY + Math.PI, Math.PI * 2) - Math.PI;
      s.rotY += THREE.MathUtils.clamp(diff, -getConfig('steerRate') * dt, getConfig('steerRate') * dt);
    }
    if (playerGroupRef.current) {
      playerGroupRef.current.position.copy(s.pos);
      playerGroupRef.current.rotation.y = s.rotY;
    }
    heroAnimRef.current.speed = horizSpeed;
    heroAnimRef.current.velY = s.vel.y;
    heroAnimRef.current.grounded = s.grounded;
    heroAnimRef.current.flying = s.flying;
    heroAnimRef.current.leapCharge = s.leapCharge;
    heroAnimRef.current.landingTimer = s.landingTimer;

    // Update Hero Special Visual Meshes — Pooled 3-Layer Volumetric Plasma Beam Rig + Emitter/Contact Star Lens Flares + Rain-to-Steam!
    if (beamGroupRef.current) beamGroupRef.current.visible = false;
    if (s.beamTimer > 0) {
      const bStartX = s.pos.x + s.beamDir.x * 1.25;
      const bStartY = s.pos.y + 1.5;
      const bStartZ = s.pos.z + s.beamDir.z * 1.25;
      _vRayOrigin.set(bStartX, bStartY, bStartZ);
      const bRay = raycastBuildings(_vRayOrigin, s.beamDir, 64, _vRayHit);
      const beamLen = bRay.hit ? Math.max(4, bRay.dist) : 64;
      const bEndX = bStartX + s.beamDir.x * beamLen;
      const bEndY = Math.max(0.4, bStartY + s.beamDir.y * beamLen);
      const bEndZ = bStartZ + s.beamDir.z * beamLen;
      const wMult = isAwakened && s.heroId === 'solaris' ? 1.85 : 1.15;
      const bColor = s.heroId === 'kaze' ? '#f97316' : '#38bdf8';
      beamPool.setBeam(
        0,
        bStartX,
        bStartY,
        bStartZ,
        bEndX,
        bEndY,
        bEndZ,
        wMult,
        bColor,
        nowSec,
        camera.position.x,
        camera.position.y,
        camera.position.z,
        true,
      );
      // Bind pooled PointLight dynamically to active beam contact tip + continuous molten sparks & white rain-to-steam clouds!
      triggerImpactLight(bEndX, Math.max(1.4, bEndY + 0.8), bEndZ, bColor, 0.16);
      if (Math.random() < dt * 28) {
        destruction.spawnEmbers(bEndX, bEndY, bEndZ, 5, '#fef08a', 30);
        destruction.spawnRainSteam(bEndX, bEndY, bEndZ, 2, 1.7);
      }
    }

    updateImpactLightPool(rawDt);
    if (coneBlastRef.current) {
      if (s.coneBlastTimer > 0) {
        s.coneBlastTimer = Math.max(0, s.coneBlastTimer - dt);
        const fade = THREE.MathUtils.clamp(s.coneBlastTimer / 0.42, 0, 1);
        const prog = 1 - fade;
        coneBlastRef.current.visible = true;
        coneBlastRef.current.position.set(
          s.pos.x + _vCamDir.x * (7.5 + prog * 18),
          s.pos.y + 1.65 + _vCamDir.y * (prog * 6),
          s.pos.z + _vCamDir.z * (7.5 + prog * 18),
        );
        coneBlastRef.current.rotation.set(0, s.camYaw, nowSec * 10);
        const sc = 0.72 + prog * 1.45;
        coneBlastRef.current.scale.set(sc, sc, 0.95 + prog * 1.55);
        const innerCone = coneBlastRef.current.children[0] as THREE.Mesh | undefined;
        const outerCone = coneBlastRef.current.children[1] as THREE.Mesh | undefined;
        if (innerCone && innerCone.material) {
          (innerCone.material as THREE.MeshBasicMaterial).opacity = fade * 0.48;
        }
        if (outerCone && outerCone.material) {
          (outerCone.material as THREE.MeshBasicMaterial).opacity = fade * 0.3;
        }
      } else {
        coneBlastRef.current.visible = false;
      }
    }
    if (grappleMeshRef.current) {
      grappleMeshRef.current.visible = s.grappleActive;
      if (s.grappleActive) {
        _vA.set(s.pos.x, s.pos.y + 1.4, s.pos.z);
        _vB.copy(s.grappleAnchor).sub(_vA);
        const len = Math.max(0.1, _vB.length());
        grappleMeshRef.current.position.copy(_vA).addScaledVector(_vB, 0.5);
        _quatA.setFromUnitVectors(_upVec, _vB.divideScalar(len));
        grappleMeshRef.current.quaternion.copy(_quatA);
        grappleMeshRef.current.scale.set(1, len, 1);
      }
    }

    // ========================================================================
    // ESCALATING MULTI-VILLAIN SQUAD AI (Flanking, Super-Armor & Wave 3+ Escalations!)
    // ========================================================================
    let showBruiserRing = false;
    let showTitanStompRing = false;
    let showVexusMeteorRifts = false;
    let showMechWarn = false;
    let showMechFire = false;
    let mechBeamOwner: VillainSim | null = null;
    let nearbyVillainCount = 0;

    if (samuraiClone1Ref.current) samuraiClone1Ref.current.visible = false;
    if (samuraiClone2Ref.current) samuraiClone2Ref.current.visible = false;
    if (mechSweepBeamRef.current) mechSweepBeamRef.current.visible = false;
    if (mechSweepBeam2Ref.current) mechSweepBeam2Ref.current.visible = false;

    if (s.bossTauntTimer > 0) s.bossTauntTimer = Math.max(0, s.bossTauntTimer - dt);
    const focusPartner = s.bossTauntTimer > 0 && s.partnerActive && !s.partnerDowned;
    const bTargetX = focusPartner ? s.partnerPos.x : s.pos.x;
    const bTargetY = focusPartner ? s.partnerPos.y : s.pos.y;
    const bTargetZ = focusPartner ? s.partnerPos.z : s.pos.z;

    // Automatic Per-Wave Scaling (+50% global character speed boost + 10% per wave!)
    const waveDmgScale = 1 + (waveNumber - 1) * 0.15;
    const waveSpdScale = 1.5 * (1 + (waveNumber - 1) * 0.1);
    const waveCdScale = Math.pow(0.88, waveNumber - 1);

    let aliveTotal = 0;
    for (let vi = 0; vi < MAX_VILLAINS; vi++) {
      if (villainsRef.current[vi].active && villainsRef.current[vi].hp > 0) aliveTotal++;
    }

    let nearestIdx = -1;
    let nearestDist = 9999;
    let aliveRank = 0;

    if (s.bossKoSlowMoTimer <= 0) {
      for (let vi = 0; vi < MAX_VILLAINS; vi++) {
        const v = villainsRef.current[vi];
        const vAnim = villainAnimRefs.current[vi].current;
        const vPlate = villainPlateRefs.current[vi].current;
        const vGrp = villainGroupRefs.current[vi];

        if (!v.active || v.hp <= 0) {
          vPlate.visible = false;
          if (vGrp) vGrp.visible = false;
          continue;
        }

        const myRank = aliveRank++;
        vAnim.attackTimer = Math.max(0, vAnim.attackTimer - dt);
        if (v.stunTimer > 0) v.stunTimer = Math.max(0, v.stunTimer - dt);
        if (v.whiffTimer > 0) v.whiffTimer = Math.max(0, v.whiffTimer - dt);
        if (v.recoilBendTimer > 0) v.recoilBendTimer = Math.max(0, v.recoilBendTimer - dt);
        if (v.swaggerTimer > 0) v.swaggerTimer = Math.max(0, v.swaggerTimer - dt);
        if (v.ryujinMistTimer > 0) v.ryujinMistTimer = Math.max(0, v.ryujinMistTimer - dt);
        if (v.ryujinGuardHoldTimer > 0) v.ryujinGuardHoldTimer = Math.max(0, v.ryujinGuardHoldTimer - dt);
        if (v.ryujinFlashDashCd > 0) v.ryujinFlashDashCd = Math.max(0, v.ryujinFlashDashCd - dt);
        if (v.titanBoostTimer > 0) v.titanBoostTimer = Math.max(0, v.titanBoostTimer - dt);
        if (v.titanBoostCd > 0) v.titanBoostCd = Math.max(0, v.titanBoostCd - dt);
        if (v.titanCannonRecoil > 0) v.titanCannonRecoil = Math.max(0, v.titanCannonRecoil - dt * 3.8);
        if (v.vexusBlinkCd > 0) v.vexusBlinkCd = Math.max(0, v.vexusBlinkCd - dt);
        if (v.vexusBlinkFadeTimer > 0) v.vexusBlinkFadeTimer = Math.max(0, v.vexusBlinkFadeTimer - dt);
        vAnim.stunned = v.stunTimer > 0;
        vAnim.whiffStumble = v.whiffTimer > 0;
        vAnim.heavyRecoil = v.recoilBendTimer > 0;
        vAnim.kairoSwaggerTimer = v.swaggerTimer;
        vAnim.kairoBatonInFlight = v.batonInFlight;
        const isKairoSigTelegraph =
          s.villainSigWarnTimer > 0 &&
          s.villainSigWarnIdx === vi &&
          v.kind === 'cyberBruiser';
        const isRyujinSigTelegraph =
          s.villainSigWarnTimer > 0 &&
          s.villainSigWarnIdx === vi &&
          v.kind === 'cyberSamurai';
        const isTitanSigTelegraph =
          s.villainSigWarnTimer > 0 &&
          s.villainSigWarnIdx === vi &&
          v.kind === 'titanMech';
        const isVexusSigTelegraph =
          s.villainSigWarnTimer > 0 &&
          s.villainSigWarnIdx === vi &&
          v.kind === 'voidOverlord';
        vAnim.kairoTelegraphCrouch = isKairoSigTelegraph && s.villainSigWarnTimer > 0.25;
        vAnim.ryujinTelegraphGlint = isRyujinSigTelegraph;
        vAnim.ryujinMistFade = v.ryujinMistTimer > 0 || (isRyujinSigTelegraph && s.villainSigWarnTimer > 0.45);
        vAnim.ryujinGuardHoldTimer = v.ryujinGuardHoldTimer;
        const isSigLunge =
          isTitanSigTelegraph &&
          s.villainSigLungeActive;
        vAnim.thrusterLunge = isSigLunge;
        vAnim.titanTelegraphCrouch = isTitanSigTelegraph && !s.villainSigLungeActive;
        vAnim.titanStompCharge = v.stompChargeTimer > 0;
        vAnim.titanLockOnGlow = v.laserLockTimer > 0 || v.sweepTimer > 0;
        vAnim.titanBoostSlide = v.titanBoostTimer > 0;
        vAnim.titanSkyGrabHold = false;
        vAnim.titanCannonPitch = v.titanCannonPitch;
        vAnim.titanCannonRecoil = v.titanCannonRecoil;
        vAnim.vexusBarrageCharge = v.vexusBarrageTimer > 0;
        vAnim.vexusMeteorSnap = v.vexusMeteorTimer > 0;
        vAnim.vexusCaptureHold = isVexusSigTelegraph;
        vAnim.vexusBlinkFade = v.vexusBlinkFadeTimer > 0;

        const dx = bTargetX - v.x;
        const dz = bTargetZ - v.z;
        const hDist = Math.hypot(dx, dz) || 0.01;
        const dirX = dx / hDist;
        const dirZ = dz / hDist;
        v.rotY = Math.atan2(dx, dz) + Math.PI;

        const distToPlayer = Math.hypot(s.pos.x - v.x, s.pos.z - v.z);
        if (distToPlayer < 40) nearbyVillainCount++;
        if (distToPlayer < nearestDist) {
          nearestDist = distToPlayer;
          nearestIdx = vi;
        }

        // Flanking AI: Multiple villains spread around the player at distinct angles instead of clumping!
        const flankAng =
          (myRank / Math.max(1, aliveTotal)) * Math.PI * 2 + nowSec * 0.25;
        const flankPrefR =
          v.kind === 'voidOverlord'
            ? 20
            : v.kind === 'frostSovereign'
              ? 18
              : v.kind === 'titanMech'
                ? 16
                : v.kind === 'cyberSamurai'
                  ? 11
                  : v.kind === 'stormPhantom'
                    ? 8.5
                    : v.kind === 'magmaBerserker'
                      ? 5.5
                      : 4.4;
        const flankX =
          aliveTotal > 1 ? bTargetX + Math.cos(flankAng) * flankPrefR : bTargetX;
        const flankZ =
          aliveTotal > 1 ? bTargetZ + Math.sin(flankAng) * flankPrefR : bTargetZ;
        const fdx = flankX - v.x;
        const fdz = flankZ - v.z;
        const fDist = Math.hypot(fdx, fdz) || 0.01;
        const fDirX = fdx / fDist;
        const fDirZ = fdz / fDist;

        const canAct =
          s.bossEntranceTimer <= 0.4 &&
          v.stunTimer <= 0 &&
          v.whiffTimer <= 0 &&
          !isSigLunge &&
          !isKairoSigTelegraph &&
          !isRyujinSigTelegraph &&
          !isTitanSigTelegraph &&
          !isVexusSigTelegraph;
        const phase2Mult = v.phase2 ? 1.2 : 1.0;
        const spdMult = waveSpdScale * phase2Mult;
        v.superArmor = false;

        if (canAct) {
          if (v.kind === 'cyberBruiser') {
            // KAIRO ("Cyber Enforcer") — Strict Ground/Air 3D-Validated AI:
            // 1. Seismic Baton Slam (0.55s gold Super-Armor telegraph + pulsing red circle -> short forward leap denting road)
            // 2. Anti-Air Overcharged Baton Boomerang (0.45s upward charge -> spinning plasma baton curves back into his hand!)
            // 3. Basic Melee Plasma Baton Flurry (|ΔY| <= 2.2, distXZ <= 5.5 -> 25ms hit-stop Hit 1 -> Hit 2 + 0.25s shoulder-rest swagger!)
            if (v.boomerangChargeTimer > 0) {
              // Phase A (0.45s): Plants boots wide aiming upward charging baton bright red!
              v.boomerangChargeTimer -= dt;
              v.vx *= 0.78;
              v.vz *= 0.78;
              v.boomerangTargetX = bTargetX + (focusPartner ? s.partnerVel.x : s.vel.x) * 0.25;
              v.boomerangTargetY = bTargetY + 1.4;
              v.boomerangTargetZ = bTargetZ + (focusPartner ? s.partnerVel.z : s.vel.z) * 0.25;
              vAnim.attackKind = 'boomerangCharge';
              vAnim.attackTimer = 0.25;
              if (Math.random() < 0.75) {
                spawnSparks(v.x + dirX * 0.8, v.y + 2.5, v.z + dirZ * 0.8, 3, '#ff1e3c', 22, 1.8);
              }
              if (v.boomerangChargeTimer <= 0) {
                // Hurl spinning glowing plasma baton along a fast 3D upward arc -> curves back into KAIRO's hand!
                vAnim.attackKind = 'swing1';
                vAnim.attackTimer = 0.38;
                v.batonInFlight = true;
                const ox = v.x + dirX * 1.4;
                const oy = v.y + 2.4;
                const oz = v.z + dirZ * 1.4;
                const ddx = v.boomerangTargetX - ox;
                const ddy = v.boomerangTargetY - oy;
                const ddz = v.boomerangTargetZ - oz;
                const dLen = Math.hypot(ddx, ddy, ddz) || 1;
                const throwSpd = 46;
                gameAudio.playSwordClash();
                triggerImpactLight(ox, oy, oz, '#ff1e3c', 0.24);
                spawnSparks(ox, oy, oz, 12, '#ff2442', 30, 2.4);
                const slot = spawnProjectile(
                  false,
                  'batonThrow',
                  ox,
                  oy,
                  oz,
                  (ddx / dLen) * throwSpd,
                  (ddy / dLen) * throwSpd,
                  (ddz / dLen) * throwSpd,
                  1.2,
                  17 * waveDmgScale,
                  26,
                  2.4,
                  '#ff1e3c',
                );
                if (slot) {
                  slot.ownerVillainIdx = vi;
                  slot.returning = false;
                  slot.hitPlayerOnce = false;
                }
              }
            } else if (v.slamPhase === 1) {
              // HEAVY — SEISMIC BATON SLAM (0.55s gold Super-Armor telegraph + pulsing red circular impact ring!)
              v.superArmor = true;
              v.slamTimer -= dt;
              v.vx *= 0.84;
              v.vz *= 0.84;
              showBruiserRing = true;
              if (Math.random() < 0.72) {
                destruction.spawnEmbers(v.x, v.y + 0.35, v.z, 3, '#ff1e3c', 18);
                spawnSparks(v.x, v.y + 0.4, v.z, 2, '#fef08a', 22, 1.8);
              }
              if (bruiserSlamRingRef.current) {
                bruiserSlamRingRef.current.visible = true;
                bruiserSlamRingRef.current.position.set(v.slamTargetX, 0.2, v.slamTargetZ);
                const sc = 2.0 + (1 - Math.max(0, v.slamTimer) / 0.55) * 8.5;
                bruiserSlamRingRef.current.scale.set(sc, sc, 1);
              }
              if (v.slamTimer <= 0) {
                v.slamPhase = 0;
                v.x = v.slamTargetX;
                v.z = v.slamTargetZ;
                v.y = getGroundHeight(v.x, v.z);
                v.vy = 0;
                vAnim.attackKind = 'slam';
                vAnim.attackTimer = 0.34;
                gameAudio.playCraterRumble(1.0);
                triggerDirectionalShake(0.82, 0, 1.0, v.x, v.z);
                triggerImpactLight(v.x, v.y + 2.2, v.z, '#ff1e3c', 0.45);
                destruction.spawnRoadCrater(v.x, v.z, 5.8, 'fieryCrater', 10);
                debrisPhysics.damageSlabsInRadius(v.x, v.y + 1.0, v.z, 9.5, 48, destruction);
                spawnSparks(v.x, v.y + 1.0, v.z, 16, '#ff1e3c', 38, 3.0);
                destruction.spawnEmbers(v.x, v.y + 0.6, v.z, 12, '#ff2442', 26);
                spawnRing(v.x, 0.35, v.z, 12, '#ff1e3c', 0.45);
                const pd = Math.hypot(s.pos.x - v.x, s.pos.z - v.z);
                if (pd < 9.5 && s.pos.y <= 4.2) {
                  damagePlayer(20 * waveDmgScale, ((s.pos.x - v.x) / (pd || 1)) * 18, 12, ((s.pos.z - v.z) / (pd || 1)) * 18, nowSec, vi, 'SEISMIC BATON SLAM');
                }
                const allyD = Math.hypot(s.partnerPos.x - v.x, s.partnerPos.z - v.z);
                if (allyD < 9.5 && s.partnerPos.y <= 4.2) {
                  damagePartner(18 * waveDmgScale, ((s.partnerPos.x - v.x) / (allyD || 1)) * 16, 10, ((s.partnerPos.z - v.z) / (allyD || 1)) * 16);
                }
                if (v.flurrySlams > 0 && bTargetY <= 4.0) {
                  v.flurrySlams--;
                  v.slamPhase = 1;
                  v.slamTimer = 0.55;
                  v.slamTargetX = bTargetX;
                  v.slamTargetZ = bTargetZ;
                }
              }
            } else {
              const spd = 15.0 * spdMult;
              const moveToX = hDist > 5.2 ? fDirX : dirX;
              const moveToZ = hDist > 5.2 ? fDirZ : dirZ;
              v.vx = THREE.MathUtils.lerp(v.vx, moveToX * (hDist > 3.6 ? spd : 0), dt * 5.2);
              v.vz = THREE.MathUtils.lerp(v.vz, moveToZ * (hDist > 3.6 ? spd : 0), dt * 5.2);
              const curSpd = Math.hypot(v.vx, v.vz);
              // Sprint scraping sparks off baton & light boot sparks on hard stops!
              if (curSpd > 10 && !v.batonInFlight && Math.random() < dt * 9) {
                destruction.spawnEmbers(v.x - dirX * 0.8, v.y + 0.35, v.z - dirZ * 0.8, 2, '#ff1e3c', 16);
              } else if (curSpd < 2.2 && !v.batonInFlight && Math.random() < dt * 3.5) {
                // Subtle red sparks hissing off baton tip onto wet puddles during idle!
                spawnSparks(v.x + dirX * 0.4, v.y + 1.9, v.z + dirZ * 0.4, 1, '#ff1e3c', 10, 1.2);
              }
              if (v.prevSpeed > 10 && curSpd < 4.5) {
                spawnSparks(v.x, v.y + 0.15, v.z, 5, '#fef08a', 18, 1.4);
              }
              v.prevSpeed = curSpd;

              v.actionCd -= dt * phase2Mult;
              if (v.actionCd <= 0 && !v.batonInFlight) {
                if (bTargetY > 4.0 && hDist < 58) {
                  // ANTI-AIR: Overcharged Baton Boomerang (0.45s upward charge -> spinning plasma baton returns to hand!)
                  v.boomerangChargeTimer = 0.45;
                  v.boomerangTargetX = bTargetX;
                  v.boomerangTargetY = bTargetY + 1.4;
                  v.boomerangTargetZ = bTargetZ;
                  v.actionCd = 2.2 * waveCdScale;
                  vAnim.attackKind = 'boomerangCharge';
                  vAnim.attackTimer = 0.48;
                  gameAudio.playBladeDrawChime();
                } else if (hDist <= 5.5 && Math.abs(bTargetY - v.y) <= 2.2) {
                  // BASIC MELEE — PLASMA BATON FLURRY (Strictly Ground: |ΔY| <= 2.2, distXZ <= 5.5!)
                  v.comboCount = (v.comboCount + 1) % 2;
                  const isHit1 = v.comboCount === 1;
                  vAnim.attackKind = isHit1 ? 'swing1' : 'swing2';
                  vAnim.attackTimer = 0.36;
                  v.actionCd = (isHit1 ? 0.44 : 1.55) * waveCdScale;
                  if (!isHit1) {
                    v.swaggerTimer = 0.58; // Includes brief 0.25s shoulder-rest swagger right after Hit 2!
                  }
                  gameAudio.playSwordClash();
                  if (!isHit1) gameAudio.playSizzleSteam();
                  spawnSlash(v.x + dirX * 2.2, v.y + 1.8, v.z + dirZ * 2.2, dirX * 16, 0, dirZ * 16, v.rotY, 0, isHit1 ? 0.14 : -0.68, 5.4, '#ff1e3c', 0.26);
                  spawnSparks(v.x + dirX * 2.2, v.y + 1.8, v.z + dirZ * 2.2, 8, '#ff1e3c', 30, 2.4);
                  const dPl = Math.hypot(s.pos.x - v.x, s.pos.z - v.z);
                  if (dPl <= 5.5 && Math.abs(s.pos.y - v.y) <= 2.2) {
                    if (isHit1) s.hitstop = Math.max(s.hitstop, 0.025); // 25ms hit-stop on Hit 1!
                    damagePlayer(13 * waveDmgScale, dirX * (isHit1 ? 8 : 16), isHit1 ? 3 : 6, dirZ * (isHit1 ? 8 : 16), nowSec, vi, 'PLASMA BATON FLURRY');
                  }
                  const dAl = Math.hypot(s.partnerPos.x - v.x, s.partnerPos.z - v.z);
                  if (dAl <= 5.5 && Math.abs(s.partnerPos.y - v.y) <= 2.2) {
                    damagePartner(13 * waveDmgScale, dirX * 12, 5, dirZ * 12);
                  }
                } else if (hDist <= 11.0 && bTargetY <= 4.0) {
                  // HEAVY — SEISMIC BATON SLAM (Ground & Low Jump: y <= 4.0, distXZ <= 11, 0.55s gold Super-Armor telegraph!)
                  v.slamPhase = 1;
                  v.slamTimer = 0.55;
                  v.flurrySlams = v.phase2 ? 1 : 0;
                  v.slamTargetX = bTargetX;
                  v.slamTargetZ = bTargetZ;
                  v.actionCd = 2.9 * waveCdScale;
                  vAnim.attackKind = 'slam';
                  vAnim.attackTimer = 0.9;
                  gameAudio.playRetroJump();
                }
              }
            }
          } else if (v.kind === 'cyberSamurai') {
            // RYUJIN ("Crimson Blade") — Strict Ground / Mid-Air 3D-Validated Cyber-Samurai AI:
            // 1. Ranged / Anti-Air Crimson Crescent Fan (0.4s low-hip draw telegraph -> true 3D pitch wave; Wave 3+ Triple-Fan!)
            // 2. Basic Melee Flash Katana Rush (|ΔY| <= 4.0, distXZ <= 6.5 -> 3-Hit combo + 25ms Hit-1 hit-stop + 0.25s guard hold)
            // 3. Acrobatic Mist-Dash Flanking (opacity 0.35 + 2 red afterimages) & Vertical Leaping (up to y <= 14)!
            if (v.ryujinCrescentChargeTimer > 0) {
              v.ryujinCrescentChargeTimer -= dt;
              v.vx *= 0.8;
              v.vz *= 0.8;
              v.superArmor = true;
              vAnim.attackKind = 'crescentCharge';
              vAnim.attackTimer = 0.25;
              if (Math.random() < 0.78) {
                spawnSparks(v.x - dirZ * 0.6, v.y + 1.4, v.z + dirX * 0.6, 3, '#ff1e4d', 22, 2.0);
              }
              if (v.ryujinCrescentChargeTimer <= 0) {
                const ndx = bTargetX - v.x;
                const ndy = bTargetY + 1.25 - (v.y + 1.9);
                const ndz = bTargetZ - v.z;
                const nLenH = Math.hypot(ndx, ndz) || 1;
                const nLen3D = Math.hypot(ndx, ndy, ndz) || 1;
                const ndirX = ndx / nLenH;
                const ndirZ = ndz / nLenH;
                const aimUpY = THREE.MathUtils.clamp(ndy / nLen3D, -0.85, 0.92);
                const aimHorizScale = Math.sqrt(Math.max(0.08, 1 - aimUpY * aimUpY));
                v.rotY = Math.atan2(ndx, ndz) + Math.PI;
                vAnim.attackKind = 'swing1';
                vAnim.attackTimer = 0.42;
                gameAudio.playSwordClash();
                triggerImpactLight(v.x + ndirX * 2.5, v.y + 1.9, v.z + ndirZ * 2.5, '#ff1e4d', 0.34);
                impactText.spawn('SLASH!', v.x + ndirX * 3, v.y + 2.6, v.z + ndirZ * 3, 4.4);
                spawnSlash(
                  v.x + ndirX * 2.5,
                  v.y + 2.0,
                  v.z + ndirZ * 2.5,
                  ndirX * 36 * aimHorizScale,
                  aimUpY * 36,
                  ndirZ * 36 * aimHorizScale,
                  v.rotY,
                  -Math.asin(aimUpY),
                  0,
                  7.4,
                  '#ff1e4d',
                  0.42,
                );
                const waveSpeed = bTargetY > 14.0 ? 48 : 38;
                const spreadSet = waveNumber >= 3 ? [-0.26, 0, 0.26] : [0];
                for (const ang of spreadSet) {
                  const cs = Math.cos(ang);
                  const sn = Math.sin(ang);
                  const rx = (ndirX * cs - ndirZ * sn) * aimHorizScale;
                  const rz = (ndirX * sn + ndirZ * cs) * aimHorizScale;
                  spawnProjectile(
                    false,
                    'samuraiWave',
                    v.x + ndirX * 2.5,
                    v.y + 1.9,
                    v.z + ndirZ * 2.5,
                    rx * waveSpeed,
                    aimUpY * waveSpeed,
                    rz * waveSpeed,
                    1.55,
                    16 * waveDmgScale,
                    16,
                    2.6,
                    '#ff1e4d',
                  );
                }
              }
            } else {
              const spd = 16.5 * spdMult;
              const moveToX = hDist > 5.8 ? fDirX : dirX;
              const moveToZ = hDist > 5.8 ? fDirZ : dirZ;
              v.vx = THREE.MathUtils.lerp(v.vx, moveToX * (hDist > 4.2 ? spd : 2.5), dt * 5.8);
              v.vz = THREE.MathUtils.lerp(v.vz, moveToZ * (hDist > 4.2 ? spd : 2.5), dt * 5.8);

              if (Math.hypot(v.vx, v.vz) < 3.5 && Math.random() < dt * 3.8) {
                destruction.spawnEmbers(v.x, v.y + 1.4, v.z, 1, '#ff1e4d', 8);
              }
              const curVFloor = getGroundHeight(v.x, v.z);
              if (
                v.y <= curVFloor + 0.35 &&
                bTargetY > v.y + 2.2 &&
                bTargetY <= 14.0 &&
                hDist < 16 &&
                Math.random() < dt * 1.4
              ) {
                v.vy = THREE.MathUtils.clamp(Math.sqrt(2 * 36 * (bTargetY - v.y + 2.5)), 16, 30);
                destruction.spawnDustCloud(v.x, v.y + 0.4, v.z, 5, 1.5, '#991b1b');
              }

              if (v.ryujinFlashDashCd <= 0 && hDist > 7.5 && hDist < 38) {
                v.ryujinFlashDashCd = 3.2 * waveCdScale;
                v.ryujinMistTimer = 0.42;
                const oldX = v.x;
                const oldZ = v.z;
                const dashAng = flankAng + (Math.random() > 0.5 ? 0.95 : -0.95);
                const destX = THREE.MathUtils.clamp(bTargetX + Math.cos(dashAng) * 9.5, -152, 152);
                const destZ = THREE.MathUtils.clamp(bTargetZ + Math.sin(dashAng) * 9.5, -152, 152);
                s.samuraiTrailTimer = 0.52;
                s.samuraiTrailX = oldX;
                s.samuraiTrailZ = oldZ;
                s.samuraiTrailYaw = v.rotY;
                s.samuraiTrail2X = (oldX + destX) * 0.5;
                s.samuraiTrail2Z = (oldZ + destZ) * 0.5;
                s.samuraiTrail2Yaw = v.rotY;
                destruction.spawnDustCloud(oldX, v.y + 1.2, oldZ, 6, 1.8, '#991b1b');
                spawnDome(oldX, v.y + 1.4, oldZ, 3.4, '#e11d48', 0.28);
                v.x = destX;
                v.z = destZ;
                v.y = Math.max(v.y, getGroundHeight(destX, destZ));
                destruction.spawnDustCloud(v.x, v.y + 1.2, v.z, 5, 1.6, '#991b1b');
                gameAudio.playWindWhooshChime();
              }

              v.actionCd -= dt * phase2Mult;
              if (v.actionCd <= 0) {
                const absDy = Math.abs(bTargetY - v.y);
                if (bTargetY > 4.0 || hDist > 10.0 || absDy > 4.0) {
                  v.ryujinCrescentChargeTimer = 0.4;
                  v.actionCd = (bTargetY > 14.0 ? 2.0 : 2.5) * waveCdScale;
                  vAnim.attackKind = 'crescentCharge';
                  vAnim.attackTimer = 0.42;
                  gameAudio.playBladeDrawChime();
                } else if (hDist <= 6.5 && absDy <= 4.0) {
                  v.comboCount = (v.comboCount + 1) % 3;
                  const hitNum = v.comboCount === 0 ? 3 : v.comboCount;
                  vAnim.attackKind =
                    hitNum === 1 ? 'swing1' : hitNum === 2 ? 'swing2' : 'swing3';
                  vAnim.attackTimer = hitNum === 3 ? 0.46 : 0.34;
                  v.actionCd = (hitNum === 3 ? 1.55 : 0.4) * waveCdScale;
                  if (hitNum === 2) {
                    s.samuraiTrailTimer = 0.38;
                    s.samuraiTrailX = v.x;
                    s.samuraiTrailZ = v.z;
                    s.samuraiTrailYaw = v.rotY;
                  } else if (hitNum === 3) {
                    v.ryujinGuardHoldTimer = 0.65;
                    destruction.spawnScorchTrench(v.x + dirX * 3.0, v.z + dirZ * 3.0, v.rotY, 1.5, 6.8, 'samuraiCut');
                  }
                  gameAudio.playSwordClash();
                  spawnSlash(
                    v.x + dirX * 2.4,
                    v.y + 1.8,
                    v.z + dirZ * 2.4,
                    dirX * 16,
                    0,
                    dirZ * 16,
                    v.rotY,
                    0,
                    hitNum === 1 ? 0.68 : hitNum === 2 ? 0.08 : -0.82,
                    hitNum === 3 ? 6.6 : 5.4,
                    '#ff1e4d',
                    0.26,
                  );
                  spawnSparks(v.x + dirX * 2.4, v.y + 1.8, v.z + dirZ * 2.4, 9, '#ff1744', 32, 2.6);
                  const dPl = Math.hypot(s.pos.x - v.x, s.pos.z - v.z);
                  if (dPl <= 6.5 && Math.abs(s.pos.y - v.y) <= 4.0) {
                    if (hitNum === 1) s.hitstop = Math.max(s.hitstop, 0.025);
                    damagePlayer(
                      (hitNum === 3 ? 17 : 13) * waveDmgScale,
                      dirX * (hitNum === 3 ? 20 : 10),
                      hitNum === 3 ? 8 : 4,
                      dirZ * (hitNum === 3 ? 20 : 10),
                      nowSec,
                      vi,
                      'FLASH KATANA RUSH',
                    );
                  }
                  const dAl = Math.hypot(s.partnerPos.x - v.x, s.partnerPos.z - v.z);
                  if (dAl <= 6.5 && Math.abs(s.partnerPos.y - v.y) <= 4.0) {
                    damagePartner(14 * waveDmgScale, dirX * 14, 6, dirZ * 14);
                  }
                }
              }
            }
          } else if (v.kind === 'titanMech') {
            // TITAN-X ("Heavy Juggernaut") — Strict 3D-Validated Heavy Mech AI:
            // 1. Heavy Hydraulic Earth Stomp (player.y <= 4.0, distXZ <= 9.5 -> 0.6s Super-Armor telegraph + pulsing purple ground ring -> crater, debris launch, steam vent)
            // 2. Twin Shoulder Lock-On Lasers (heavily prioritized at y > 10.0 or distXZ > 14 -> 1.1s boot-cracking pitch-tracked lock-on -> recoiling twin purple beams shattering building facades!)
            // 3. Wave 3+ Dual Sweeping Purple Beams (50° scissor arc across wet road carving twin violet scorch trails & slicing street props!)
            // 4. Heavy Ground-Shaking Strides (puddle ripples + footstep thuds), Idle Back Steam Vents & Distant Thruster Booster Slide!
            const backX = Math.sin(v.rotY);
            const backZ = Math.cos(v.rotY);

            if (v.stompChargeTimer > 0) {
              // HYDRAULIC EARTH STOMP — 0.6s Super-Armor Telegraph raising right boot & pulsing purple ground ring!
              v.superArmor = true;
              v.stompChargeTimer -= dt;
              v.vx *= 0.78;
              v.vz *= 0.78;
              vAnim.attackKind = 'stompCharge';
              vAnim.attackTimer = 0.25;
              showTitanStompRing = true;
              if (titanStompRingRef.current) {
                titanStompRingRef.current.visible = true;
                titanStompRingRef.current.position.set(v.x, getGroundHeight(v.x, v.z) + 0.18, v.z);
                const stProg = 1 - Math.max(0, v.stompChargeTimer) / 0.6;
                const sc = 2.6 + stProg * 7.8;
                titanStompRingRef.current.scale.set(sc, sc, 1);
              }
              if (Math.random() < 0.7) {
                spawnSparks(v.x, v.y + 1.8, v.z, 2, '#d946ef', 20, 1.8);
              }
              if (v.stompChargeTimer <= 0) {
                vAnim.attackKind = 'slam';
                vAnim.attackTimer = 0.5;
                gameAudio.playCraterRumble(1.15);
                gameAudio.playSizzleSteam();
                triggerDirectionalShake(0.95, 0, 1.0, v.x, v.z);
                triggerImpactLight(v.x, v.y + 2.4, v.z, '#b026ff', 0.55);
                // Radial road cracks, wide electric-purple shockwave ring, pushes loose debris slabs upward & vents white steam!
                destruction.spawnRoadCrater(v.x, v.z, 7.4, 'crater', 14);
                destruction.pushRubbleOutward(v.x, v.z, 15, 22);
                debrisPhysics.damageSlabsInRadius(v.x, v.y + 1.0, v.z, 11.0, 56, destruction);
                destruction.spawnDustCloud(v.x + backX * 1.4, v.y + 3.4, v.z + backZ * 1.4, 6, 1.6, '#f8fafc');
                spawnMultiRingShockwave(v.x, v.y + 0.35, v.z, 15, '#b026ff');
                if (s.pos.y <= 4.0 && Math.hypot(s.pos.x - v.x, s.pos.z - v.z) <= 10.5) {
                  damagePlayer(20 * waveDmgScale, dirX * 24, 13, dirZ * 24, nowSec, vi, 'HYDRAULIC EARTH STOMP');
                }
                if (s.partnerPos.y <= 4.0 && Math.hypot(s.partnerPos.x - v.x, s.partnerPos.z - v.z) <= 10.5) {
                  damagePartner(18 * waveDmgScale, dirX * 20, 11, dirZ * 20);
                }
              }
            } else if (v.sweepTimer > 0) {
              // WAVE 3+ ESCALATION: Dual Sweeping Purple Beams starting wide (±25° = 50° arc) & scissoring smoothly across the road!
              v.superArmor = true;
              v.sweepTimer -= dt;
              v.vx *= 0.8;
              v.vz *= 0.8;
              v.titanCannonPitch = THREE.MathUtils.lerp(v.titanCannonPitch, -0.06, Math.min(1, dt * 8));
              const p = 1 - Math.max(0, v.sweepTimer) / 2.0;
              const halfArc = (25 * Math.PI) / 180; // Exact 50-degree total arc!
              const sweepAngles =
                waveNumber >= 3
                  ? [
                      v.sweepBaseYaw - halfArc + p * (halfArc * 2),
                      v.sweepBaseYaw + halfArc - p * (halfArc * 2),
                    ]
                  : [v.sweepBaseYaw - halfArc + p * (halfArc * 2)];
              sweepAngles.forEach((sy, bIdx) => {
                const bxDir = -Math.sin(sy);
                const bzDir = -Math.cos(sy);
                const bMesh = bIdx === 0 ? mechSweepBeamRef.current : mechSweepBeam2Ref.current;
                if (bMesh) bMesh.visible = false; // Replaced by 3-Layer Volumetric Plasma Beam Rig!
                const sideOff = (bIdx === 0 ? -1.4 : 1.4);
                const shX = v.x + Math.cos(v.rotY) * sideOff;
                const shZ = v.z - Math.sin(v.rotY) * sideOff;
                const endX = v.x + bxDir * 44;
                const endZ = v.z + bzDir * 44;
                beamPool.setBeam(
                  3 + bIdx,
                  shX,
                  v.y + 4.3,
                  shZ,
                  endX,
                  0.6,
                  endZ,
                  0.78,
                  '#b026ff',
                  nowSec,
                  camera.position.x,
                  camera.position.y,
                  camera.position.z,
                  true,
                );
                if (Math.random() < dt * 14) {
                  const sDist = 8 + Math.random() * 30;
                  const tx = v.x + bxDir * sDist;
                  const tz = v.z + bzDir * sDist;
                  destruction.spawnScorchTrench(tx, tz, sy, 2.5, 8.2, 'violetTrail');
                  destruction.spawnRainSteam(tx, 0.4, tz, 2, 1.4);
                  destruction.spawnEmbers(tx, 0.5, tz, 4, '#f0abfc', 24);
                  triggerImpactLight(tx, 1.8, tz, '#b026ff', 0.22);
                }
                // Slice cleanly through nearby street props along the sweeping beam!
                for (let ci = 0; ci < cratesRef.current.length; ci++) {
                  const cr = cratesRef.current[ci];
                  if (!cr.active) continue;
                  const rx = cr.x - v.x;
                  const rz = cr.z - v.z;
                  const along = rx * bxDir + rz * bzDir;
                  if (along > 2 && along < 46 && Math.abs(rx * bzDir - rz * bxDir) < 2.2) {
                    cr.active = false;
                    cr.isSleeping = true;
                    cr.matrixDirty = true;
                    destruction.spawnFlyingRubble(cr.x, cr.y + 0.3, cr.z, 4, 14);
                    spawnSparks(cr.x, cr.y + 0.6, cr.z, 6, '#e879f9', 26, 2.2);
                  }
                }
                for (let bi = 0; bi < barriersRef.current.length; bi++) {
                  const br = barriersRef.current[bi];
                  if (br.launched) continue;
                  const rx = br.x - v.x;
                  const rz = br.z - v.z;
                  const along = rx * bxDir + rz * bzDir;
                  if (along > 2 && along < 46 && Math.abs(rx * bzDir - rz * bxDir) < 2.4) {
                    br.launched = true;
                    br.settled = false;
                    br.vx = bxDir * 16;
                    br.vy = 10;
                    br.vz = bzDir * 16;
                    br.avx = 7;
                    br.avz = 6;
                    spawnSparks(br.x, 0.9, br.z, 6, '#e879f9', 26, 2.2);
                  }
                }
                for (let li = 0; li < breakLampsRef.current.length; li++) {
                  const lp = breakLampsRef.current[li];
                  if (lp.broken) continue;
                  const rx = lp.x - v.x;
                  const rz = lp.z - v.z;
                  const along = rx * bxDir + rz * bzDir;
                  if (along > 2 && along < 46 && Math.abs(rx * bzDir - rz * bxDir) < 2.2) {
                    lp.broken = true;
                    lp.settled = false;
                    lp.sparkTimer = 20;
                    lp.vx = bxDir * 14;
                    lp.vy = 10;
                    lp.vz = bzDir * 14;
                    lp.avx = 7;
                  }
                }
                const toPX = s.pos.x - v.x;
                const toPZ = s.pos.z - v.z;
                const alongP = toPX * bxDir + toPZ * bzDir;
                if (alongP > 2 && alongP < 48 && s.pos.y <= 3.6) {
                  const perp = Math.abs(toPX * bzDir - toPZ * bxDir);
                  if (perp < 2.2) {
                    damagePlayer(18 * waveDmgScale, bxDir * 16, 10, bzDir * 16, nowSec, vi, 'DUAL SWEEPING BEAMS');
                  }
                }
              });
            } else if (v.laserLockTimer > 0) {
              // TWIN SHOULDER LOCK-ON LASERS (1.1s Lock-On Telegraph tracking true 3D pitch!)
              v.superArmor = true;
              v.laserLockTimer -= dt;
              v.vx *= 0.82;
              v.vz *= 0.82;
              v.laserTargetX = THREE.MathUtils.lerp(v.laserTargetX, bTargetX, Math.min(1, dt * 5.6));
              v.laserTargetY = THREE.MathUtils.lerp(v.laserTargetY, bTargetY + 1.35, Math.min(1, dt * 5.6));
              v.laserTargetZ = THREE.MathUtils.lerp(v.laserTargetZ, bTargetZ, Math.min(1, dt * 5.6));
              const aimH = Math.max(1.5, Math.hypot(v.laserTargetX - v.x, v.laserTargetZ - v.z));
              v.titanCannonPitch = THREE.MathUtils.clamp(
                Math.atan2(v.laserTargetY - (v.y + 4.4), aimH),
                -0.42,
                1.18,
              );
              showMechWarn = true;
              mechBeamOwner = v;
              if (v.laserLockTimer <= 0) {
                v.laserFireTimer = 0.45;
                v.titanCannonRecoil = 1.0;
                vAnim.attackKind = 'laser';
                vAnim.attackTimer = 0.48;
                gameAudio.playCraterRumble(0.95);
                gameAudio.playSizzleSteam();
                // White hydraulic steam bursts shooting cleanly from both shoulder vents on recoil!
                destruction.spawnDustCloud(v.x - 1.6, v.y + 4.4, v.z, 6, 1.5, '#f8fafc');
                destruction.spawnDustCloud(v.x + 1.6, v.y + 4.4, v.z, 6, 1.5, '#f8fafc');
                triggerImpactLight(v.laserTargetX, v.laserTargetY + 1.2, v.laserTargetZ, '#d946ef', 0.55);
                impactText.spawn('ZAP!', v.laserTargetX, Math.max(2.5, v.laserTargetY + 1.2), v.laserTargetZ, 4.8);
                // Check if twin plasma beams strike & shatter any skyscraper facade along the 3D laser ray!
                _vRayOrigin.set(v.x, v.y + 4.4, v.z);
                _vA.set(
                  v.laserTargetX - v.x,
                  v.laserTargetY - (v.y + 4.4),
                  v.laserTargetZ - v.z,
                );
                const beamDist = Math.max(2, _vA.length());
                _vA.divideScalar(beamDist);
                const bHit = raycastBuildings(_vRayOrigin, _vA, beamDist + 14, _vRayHit);
                if (bHit.hit && bHit.building) {
                  const hb = bHit.building;
                  const hbIdx = CITY_LAYOUT.buildings.indexOf(hb);
                  if (hbIdx >= 0) {
                    const dL = Math.abs(_vRayHit.x - hb.minX);
                    const dR = Math.abs(hb.maxX - _vRayHit.x);
                    const dF = Math.abs(_vRayHit.z - hb.minZ);
                    const dBk = Math.abs(hb.maxZ - _vRayHit.z);
                    const mn = Math.min(dL, dR, dF, dBk);
                    const nx = mn === dL ? -1 : mn === dR ? 1 : 0;
                    const nz = mn === dF ? -1 : mn === dBk ? 1 : 0;
                    applyBuildingDamage(hbIdx, 32, _vRayHit.x, _vRayHit.y, _vRayHit.z, nx, nz, 5.6);
                    spawnSparks(_vRayHit.x, _vRayHit.y, _vRayHit.z, 14, '#e879f9', 36, 3.0);
                  }
                }
                if (v.laserTargetY < 4.5) {
                  destruction.spawnRoadCrater(v.laserTargetX, v.laserTargetZ, 5.4, 'fieryCrater', 10);
                }
                spawnDome(v.laserTargetX, v.laserTargetY, v.laserTargetZ, 5.8, '#b026ff', 0.36);
                if (Math.hypot(s.pos.x - v.laserTargetX, s.pos.y + 1.2 - v.laserTargetY, s.pos.z - v.laserTargetZ) < 4.8) {
                  damagePlayer(22 * waveDmgScale, dirX * 16, 8, dirZ * 16, nowSec, vi, 'TWIN SHOULDER LASERS');
                }
                if (Math.hypot(s.partnerPos.x - v.laserTargetX, s.partnerPos.y + 1.2 - v.laserTargetY, s.partnerPos.z - v.laserTargetZ) < 4.8) {
                  damagePartner(20 * waveDmgScale, dirX * 14, 8, dirZ * 14);
                }
              }
            } else if (v.laserFireTimer > 0) {
              v.laserFireTimer -= dt;
              showMechFire = true;
              mechBeamOwner = v;
            } else {
              // Heavy Ground-Shaking Strides OR Thruster Booster Slide when distant (> 22u)!
              if (hDist > 22 && v.titanBoostCd <= 0 && bTargetY <= 12.0) {
                v.titanBoostTimer = 0.65;
                v.titanBoostCd = 4.4 * waveCdScale;
                gameAudio.playMechHydraulicRoar();
                triggerImpactLight(v.x + backX * 1.4, v.y + 2.8, v.z + backZ * 1.4, '#b026ff', 0.45);
              }
              const boosting = v.titanBoostTimer > 0;
              const spd = (boosting ? 25.5 : 8.4) * spdMult;
              const moveToX = boosting ? dirX : fDirX;
              const moveToZ = boosting ? dirZ : fDirZ;
              v.vx = THREE.MathUtils.lerp(v.vx, moveToX * (hDist > 5.2 || boosting ? spd : 0), dt * (boosting ? 6.5 : 3.2));
              v.vz = THREE.MathUtils.lerp(v.vz, moveToZ * (hDist > 5.2 || boosting ? spd : 0), dt * (boosting ? 6.5 : 3.2));
              v.titanCannonPitch = THREE.MathUtils.lerp(v.titanCannonPitch, 0.05, Math.min(1, dt * 4));

              const curSpd = Math.hypot(v.vx, v.vz);
              if (boosting) {
                if (Math.random() < dt * 20) {
                  destruction.spawnEmbers(v.x + backX * 1.5, v.y + 2.6, v.z + backZ * 1.5, 3, '#b026ff', 22);
                  destruction.spawnDustCloud(v.x + backX * 1.2, v.y + 0.4, v.z + backZ * 1.2, 1, 1.3, '#f8fafc');
                  spawnRing(v.x, getGroundHeight(v.x, v.z) + 0.14, v.z, 3.2, '#e2e8f0', 0.28);
                }
              } else if (curSpd > 2.2) {
                // Deliberate ground-shaking strides: wet puddle ripples + metallic footstep thuds!
                v.titanStepCd -= dt;
                if (v.titanStepCd <= 0) {
                  v.titanStepCd = 0.58;
                  spawnRing(v.x, getGroundHeight(v.x, v.z) + 0.12, v.z, 3.8, '#cbd5e1', 0.34);
                  if (distToPlayer < 32) {
                    gameAudio.playJumpLandingThud();
                    s.shake = Math.max(s.shake, 0.09);
                  }
                }
              } else {
                // Idle periodic white steam vents from rear back exhausts!
                v.titanIdleSteamCd -= dt;
                if (v.titanIdleSteamCd <= 0) {
                  v.titanIdleSteamCd = 1.65;
                  destruction.spawnDustCloud(v.x + backX * 1.4, v.y + 3.2, v.z + backZ * 1.4, 2, 1.0, '#f8fafc');
                }
              }

              v.stompCd -= dt * phase2Mult;
              v.actionCd -= dt * phase2Mult;

              if (bTargetY <= 4.0 && hDist <= 9.5 && v.stompCd <= 0 && !boosting) {
                // Trigger 0.6s Super-Armor Hydraulic Earth Stomp!
                v.stompCd = 4.0 * waveCdScale;
                v.stompChargeTimer = 0.6;
                vAnim.attackKind = 'stompCharge';
                vAnim.attackTimer = 0.65;
                gameAudio.playMechHydraulicRoar();
              } else if (v.actionCd <= 0 && hDist < 84 && !boosting) {
                if (bTargetY > 10.0 || hDist > 14.0) {
                  // ANTI-AIR / LONG-RANGE PRIORITY: Twin Shoulder Lock-On Lasers (1.1s telegraph tracking 3D pitch!)
                  v.actionCd = (bTargetY > 10.0 ? 2.5 : 3.0) * waveCdScale;
                  v.laserLockTimer = 1.1;
                  v.laserTargetX = bTargetX;
                  v.laserTargetY = bTargetY + 1.35;
                  v.laserTargetZ = bTargetZ;
                  // Brace armored boots cracking asphalt beneath heels!
                  destruction.spawnRoadCrater(v.x, v.z, 3.8, 'crater', 6);
                  gameAudio.playMechHydraulicRoar();
                  gameAudio.playAwakeningHum();
                } else if ((v.phase2 || waveNumber >= 3) && bTargetY <= 4.5 && Math.random() > 0.42) {
                  // Wave 3+ Dual Sweeping Purple Beams (50° scissor arc!)
                  v.actionCd = 3.6 * waveCdScale;
                  v.sweepTimer = 2.0;
                  v.sweepBaseYaw = v.rotY;
                  gameAudio.playAwakeningHum();
                } else {
                  v.actionCd = 3.1 * waveCdScale;
                  v.laserLockTimer = 1.1;
                  v.laserTargetX = bTargetX;
                  v.laserTargetY = bTargetY + 1.35;
                  v.laserTargetZ = bTargetZ;
                  destruction.spawnRoadCrater(v.x, v.z, 3.8, 'crater', 6);
                  gameAudio.playMechHydraulicRoar();
                  gameAudio.playAwakeningHum();
                }
              }
            }
          } else if (v.kind === 'stormPhantom') {
            // VOLTUS ("Storm Phantom") — Hyper-Agile Zig-Zag Lightning Assassin!
            const strafeSign = Math.sin(nowSec * 2.6 + vi) >= 0 ? 1 : -1;
            const tanX = -dirZ * strafeSign;
            const tanZ = dirX * strafeSign;
            const approachSpd = hDist > 7.5 ? 17.5 * spdMult : 8.5 * spdMult;
            const strafeSpd = (v.phase2 ? 12.5 : 9.0) * spdMult;
            v.vx = THREE.MathUtils.lerp(v.vx, dirX * approachSpd + tanX * strafeSpd, Math.min(1, dt * 6.5));
            v.vz = THREE.MathUtils.lerp(v.vz, dirZ * approachSpd + tanZ * strafeSpd, Math.min(1, dt * 6.5));
            v.actionCd -= dt * phase2Mult;
            if (v.actionCd <= 0) {
              const pick = v.comboCount % 3;
              v.comboCount++;
              if (pick === 0 && hDist < 28) {
                // High-Voltage Lightning Blink Dash!
                v.actionCd = 1.9 * waveCdScale;
                vAnim.attackKind = 'dash';
                vAnim.attackTimer = 0.44;
                const oldX = v.x;
                const oldY = v.y + 1.8;
                const oldZ = v.z;
                const blinkX = THREE.MathUtils.clamp(bTargetX + tanX * 4.5, -155, 155);
                const blinkZ = THREE.MathUtils.clamp(bTargetZ + tanZ * 4.5, -155, 155);
                v.x = blinkX;
                v.z = blinkZ;
                v.y = getGroundHeight(blinkX, blinkZ);
                lightningPool.spawnBolt(oldX, oldY, oldZ, v.x, v.y + 1.8, v.z, '#22d3ee', 0.34, 0.36, 2.0);
                spawnRing(v.x, v.y + 0.5, v.z, 6.5, '#06b6d4', 0.36);
                gameAudio.playTeleportChirp();
                if (Math.hypot(bTargetX - v.x, bTargetZ - v.z) < 6.8) {
                  damagePlayer(15 * waveDmgScale, dirX * 14, 6, dirZ * 14, nowSec, vi, 'VOLT BLINK SLASH');
                }
              } else if (pick === 1 && hDist < 12) {
                // Twin Plasma Claw Cross-Slash!
                v.actionCd = 1.55 * waveCdScale;
                vAnim.attackKind = v.comboCount % 2 === 0 ? 'swing1' : 'swing2';
                vAnim.attackTimer = 0.42;
                v.vx = dirX * 26;
                v.vz = dirZ * 26;
                spawnSlash(v.x + dirX * 1.8, v.y + 1.8, v.z + dirZ * 1.8, dirX * 14, 0, dirZ * 14, v.rotY, 0, 0.45, 4.6, '#22d3ee', 0.24);
                gameAudio.playSwordClash();
                if (hDist < 7.2) {
                  damagePlayer(16 * waveDmgScale, dirX * 16, 7, dirZ * 16, nowSec, vi, 'PLASMA CLAW FLURRY');
                }
              } else {
                // Thunderclap Sky Bolt!
                v.actionCd = 2.35 * waveCdScale;
                vAnim.attackKind = 'lightning';
                vAnim.attackTimer = 0.52;
                v.superArmor = true;
                const tx = bTargetX;
                const tz = bTargetZ;
                const tf = getGroundHeight(tx, tz);
                lightningPool.spawnBolt(tx, tf + 34, tz, tx, tf + 0.4, tz, '#67e8f9', 0.42, 0.48, 2.8);
                spawnDome(tx, tf + 1.2, tz, 7.5, '#06b6d4', 0.4);
                spawnRing(tx, tf + 0.25, tz, 9.5, '#22d3ee', 0.42);
                gameAudio.playLightningStrike();
                if (Math.hypot(s.pos.x - tx, s.pos.z - tz) < 6.2 && s.pos.y < tf + 10) {
                  damagePlayer(19 * waveDmgScale, dirX * 12, 10, dirZ * 12, nowSec, vi, 'THUNDERCLAP BOLT');
                }
              }
            }
          } else if (v.kind === 'magmaBerserker') {
            // IGNIS ("Magma Berserker") — Super-Armored Volcanic Hammer Juggernaut!
            const walkSpd = (v.phase2 ? 12.2 : 9.4) * spdMult;
            v.vx = THREE.MathUtils.lerp(v.vx, fDirX * walkSpd, Math.min(1, dt * 3.8));
            v.vz = THREE.MathUtils.lerp(v.vz, fDirZ * walkSpd, Math.min(1, dt * 3.8));
            v.actionCd -= dt * phase2Mult;
            if (vAnim.attackTimer > 0.08) v.superArmor = true;
            if (v.actionCd <= 0) {
              const pick = v.comboCount % 3;
              v.comboCount++;
              if (pick === 0 && hDist < 15) {
                // Volcanic Great-Hammer Earth Slam (fiery road crater + radial magma orbs!)
                v.actionCd = 2.6 * waveCdScale;
                vAnim.attackKind = 'slam';
                vAnim.attackTimer = 0.62;
                v.superArmor = true;
                const sx = v.x + dirX * 2.8;
                const sz = v.z + dirZ * 2.8;
                const sf = getGroundHeight(sx, sz);
                destruction.spawnRoadCrater(sx, sz, 6.4, 'fieryCrater', 10);
                destruction.spawnEmbers(sx, sf + 0.8, sz, 18, '#f97316', 26);
                spawnDome(sx, sf + 1.4, sz, 11, '#f97316', 0.46);
                spawnRing(sx, sf + 0.3, sz, 14, '#fde047', 0.48);
                gameAudio.playCraterRumble(1.1);
                s.shake = Math.max(s.shake, 0.48);
                for (let mi = -1; mi <= 1; mi++) {
                  const ang = Math.atan2(dirX, dirZ) + mi * 0.42;
                  spawnProjectile(
                    false,
                    'crimsonRepulse',
                    sx,
                    sf + 1.8,
                    sz,
                    Math.sin(ang) * 26,
                    4.5,
                    Math.cos(ang) * 26,
                    1.05,
                    15 * waveDmgScale,
                    16,
                    2.6,
                    '#f97316',
                  );
                }
                if (Math.hypot(s.pos.x - sx, s.pos.z - sz) < 9.5 && s.pos.y < sf + 4.5) {
                  damagePlayer(22 * waveDmgScale, dirX * 22, 12, dirZ * 22, nowSec, vi, 'VOLCANIC SLAM');
                }
              } else if (pick === 1 && hDist < 26) {
                // Inferno Lariat Bull-Charge!
                v.actionCd = 2.2 * waveCdScale;
                vAnim.attackKind = 'dash';
                vAnim.attackTimer = 0.56;
                v.superArmor = true;
                v.vx = dirX * 34;
                v.vz = dirZ * 34;
                destruction.spawnEmbers(v.x, v.y + 1.8, v.z, 12, '#f97316', 22);
                spawnRing(v.x, v.y + 1.8, v.z, 6.5, '#fb923c', 0.35, 0, v.rotY);
                gameAudio.playMechHydraulicRoar();
                if (hDist < 9.2) {
                  damagePlayer(20 * waveDmgScale, dirX * 26, 10, dirZ * 26, nowSec, vi, 'INFERNO LARIAT');
                }
              } else {
                // Molten Hammer Cleave & Magma Lob
                v.actionCd = 2.1 * waveCdScale;
                vAnim.attackKind = 'swing1';
                vAnim.attackTimer = 0.48;
                spawnSlash(v.x + dirX * 2.4, v.y + 2.2, v.z + dirZ * 2.4, dirX * 16, 0, dirZ * 16, v.rotY, 0, -0.35, 5.8, '#f97316', 0.28);
                _vA.set(bTargetX - v.x, bTargetY + 1.2 - (v.y + 2.6), bTargetZ - v.z).normalize();
                spawnProjectile(
                  false,
                  'crimsonRepulse',
                  v.x + dirX * 1.5,
                  v.y + 2.6,
                  v.z + dirZ * 1.5,
                  _vA.x * 32,
                  _vA.y * 32,
                  _vA.z * 32,
                  1.25,
                  17 * waveDmgScale,
                  18,
                  2.8,
                  '#fb923c',
                );
                gameAudio.playSwordClash();
              }
            }
          } else if (v.kind === 'frostSovereign') {
            // KRYOS ("Frost Sovereign") — Levitating Glacial Monarch & Icicle Spear Barrage AI!
            const curFloorY = getGroundHeight(v.x, v.z);
            const rawAlt = Math.max(curFloorY + 4.4, bTargetY + 3.4) + Math.sin(nowSec * 2.1 + vi) * 0.9;
            const cruiseAlt = THREE.MathUtils.clamp(rawAlt, curFloorY + 3.2, Math.max(curFloorY + 10.5, bTargetY + 4.8));
            v.vy = THREE.MathUtils.lerp(v.vy, THREE.MathUtils.clamp((cruiseAlt - v.y) * 3.0, -10, 12), Math.min(1, dt * 4.8));

            const orbitDir = Math.sin(nowSec * 0.42 + vi) >= 0 ? 1 : -1;
            const tanX = -dirZ * orbitDir;
            const tanZ = dirX * orbitDir;
            const radialSpd = THREE.MathUtils.clamp((hDist - 17) * 0.85, -8, 12) * spdMult;
            const orbitSpd = (v.phase2 ? 11.4 : 8.6) * spdMult;
            v.vx = THREE.MathUtils.lerp(v.vx, dirX * radialSpd + tanX * orbitSpd, Math.min(1, dt * 3.4));
            v.vz = THREE.MathUtils.lerp(v.vz, dirZ * radialSpd + tanZ * orbitSpd, Math.min(1, dt * 3.4));

            // Blizzard Blink Reposition when cornered up close (< 7.5u)
            if (hDist < 7.5 && v.vexusBlinkCd <= 0) {
              v.vexusBlinkCd = 4.0 * waveCdScale;
              spawnRing(v.x, v.y + 1.8, v.z, 5.4, '#38bdf8', 0.35, 0, v.rotY);
              spawnSparks(v.x, v.y + 1.8, v.z, 12, '#bae6fd', 22, 2.0);
              const blinkSide = Math.random() > 0.5 ? 1 : -1;
              v.x = THREE.MathUtils.clamp(v.x + (-dirZ * blinkSide - dirX * 0.45) * 15, -152, 152);
              v.z = THREE.MathUtils.clamp(v.z + (dirX * blinkSide - dirZ * 0.45) * 15, -152, 152);
              v.y = getGroundHeight(v.x, v.z) + 5.2;
              spawnRing(v.x, v.y + 1.8, v.z, 6.0, '#7dd3fc', 0.38, 0, v.rotY);
              gameAudio.playTeleportChirp();
            }

            v.actionCd -= dt * phase2Mult;
            if (v.actionCd <= 0) {
              const pick = v.comboCount % 2;
              v.comboCount++;
              if (pick === 0) {
                // 5-Spear Glacial Icicle Fan Barrage!
                v.actionCd = 2.25 * waveCdScale;
                vAnim.attackKind = 'voidBarrage';
                vAnim.attackTimer = 0.48;
                const rightX = Math.cos(v.rotY);
                const rightZ = -Math.sin(v.rotY);
                const count = v.phase2 ? 5 : 3;
                const half = (count - 1) * 0.5;
                for (let si = 0; si < count; si++) {
                  const spread = (si - half) * 0.22;
                  const ox = v.x + rightX * spread * 4.0;
                  const oy = v.y + 2.4;
                  const oz = v.z + rightZ * spread * 4.0;
                  _vA.set(bTargetX - ox, bTargetY + 1.2 - oy, bTargetZ - oz).normalize();
                  spawnProjectile(
                    false,
                    'voidOrb',
                    ox,
                    oy,
                    oz,
                    (_vA.x + rightX * spread * 0.35) * 33,
                    _vA.y * 33,
                    (_vA.z + rightZ * spread * 0.35) * 33,
                    0.85,
                    14 * waveDmgScale,
                    14,
                    2.8,
                    '#38bdf8',
                  );
                }
                gameAudio.playArcadeLaser();
                triggerImpactLight(v.x, v.y + 2.4, v.z, '#38bdf8', 0.36);
              } else {
                // Absolute Zero Frost Nova!
                v.actionCd = 2.85 * waveCdScale;
                vAnim.attackKind = 'slam';
                vAnim.attackTimer = 0.56;
                v.superArmor = true;
                spawnDome(v.x, v.y + 1.5, v.z, 13.5, '#38bdf8', 0.48);
                spawnRing(v.x, v.y + 1.2, v.z, 15.5, '#bae6fd', 0.5);
                spawnSparks(v.x, v.y + 1.6, v.z, 16, '#e0f2fe', 30, 2.6);
                gameAudio.playCosmicDomeExpand();
                if (Math.hypot(s.pos.x - v.x, s.pos.z - v.z) < 12.0 && Math.abs(s.pos.y - v.y) < 8.0) {
                  damagePlayer(18 * waveDmgScale, dirX * 18, 9, dirZ * 18, nowSec, vi, 'ABSOLUTE ZERO NOVA');
                }
              }
            }
          } else {
            // VEXUS ("Cosmic Overlord") — Regal Zero-Gravity Levitation & Cosmic Spell AI:
            // - Permanently levitates upright 3.0–12.0u above wet asphalt with tiny violet starlight motes drifting off boots
            // - Void Blink Reposition: when cornered up close (< 7.5u), fades into violet star-distortion ring & warps 16u sideways/upward!
            // - Full 3D Moveset:
            //   1. Void Barrage Orbs (0.35s shoulder orb summon -> 4 curving 3D homing dark-violet orbs)
            //   2. Cosmic Meteor Volley (0.55s overhead finger-snap opening 3 rifts 22u above target + ground warning rings -> 3 violet-rimmed meteors!)
            //   3. Height-Adaptive Zone Control: Grounded (y <= 8) sequential 0.65s sprint-tracking lightning rings (3 in W1–2, 5 in W3+) OR Flying (y > 8) crackling 0.65s mid-air storm spheres!
            const curFloorY = getGroundHeight(v.x, v.z);
            const rawAlt = Math.max(curFloorY + 4.5, bTargetY + 4.2) + Math.sin(nowSec * 1.9 + vi) * 1.1;
            const cruiseAlt = THREE.MathUtils.clamp(rawAlt, curFloorY + 3.0, Math.max(curFloorY + 12.0, bTargetY + 5.5));
            const desiredVy = THREE.MathUtils.clamp((cruiseAlt - v.y) * 3.0, -12, 14);
            v.vy = THREE.MathUtils.lerp(v.vy, desiredVy, Math.min(1, dt * 5.0));

            const orbitDir = Math.sin(nowSec * 0.38 + vi) >= 0 ? 1 : -1;
            const tanX = -dirZ * orbitDir;
            const tanZ = dirX * orbitDir;
            const radialSpd = THREE.MathUtils.clamp((hDist - 19) * 0.85, -8, 13) * spdMult;
            const orbitSpd = (v.phase2 ? 12.2 : 9.4) * spdMult;
            v.vx = THREE.MathUtils.lerp(v.vx, dirX * radialSpd + tanX * orbitSpd, Math.min(1, dt * 3.4));
            v.vz = THREE.MathUtils.lerp(v.vz, dirZ * radialSpd + tanZ * orbitSpd, Math.min(1, dt * 3.4));

            // Tiny violet starlight motes drifting continuously off VEXUS's levitating boots!
            v.vexusMoteCd -= dt;
            if (v.vexusMoteCd <= 0) {
              v.vexusMoteCd = 0.22;
              spawnSparks(v.x + (Math.random() - 0.5) * 0.8, v.y + 0.15, v.z + (Math.random() - 0.5) * 0.8, 1, '#d946ef', 7, 1.1);
            }

            // VOID BLINK REPOSITION: When cornered up close (< 7.5u), warp 16u sideways/upward with crisp violet star-distortion ring!
            if (hDist < 7.5 && v.vexusBlinkCd <= 0 && v.vexusBarrageTimer <= 0 && v.vexusMeteorTimer <= 0) {
              v.vexusBlinkCd = 4.2 * waveCdScale;
              v.vexusBlinkFadeTimer = 0.24;
              spawnRing(v.x, v.y + 1.8, v.z, 5.2, '#d946ef', 0.35, 0, v.rotY);
              spawnSparks(v.x, v.y + 1.8, v.z, 12, '#e879f9', 26, 2.2);
              const blinkSide = Math.random() > 0.5 ? 1 : -1;
              const bx = THREE.MathUtils.clamp(v.x + (-dirZ * blinkSide - dirX * 0.4) * 16, -152, 152);
              const bz = THREE.MathUtils.clamp(v.z + (dirX * blinkSide - dirZ * 0.4) * 16, -152, 152);
              const bFloor = getGroundHeight(bx, bz);
              v.x = bx;
              v.z = bz;
              v.y = THREE.MathUtils.clamp(v.y + 3.2, bFloor + 4.5, bFloor + 12.0);
              v.vx = 0;
              v.vz = 0;
              spawnRing(v.x, v.y + 1.8, v.z, 5.8, '#a855f7', 0.35, 0, v.rotY);
              triggerImpactLight(v.x, v.y + 2.0, v.z, '#d946ef', 0.4);
              gameAudio.playCosmicDomeExpand();
              gameAudio.playTeleportChirp();
            }

            if (v.vexusBarrageTimer > 0) {
              // RANGED — VOID BARRAGE ORBS Phase A (0.35s): 4 dark-violet orbs materialize in arc beside shoulders!
              v.superArmor = true;
              v.vexusBarrageTimer -= dt;
              v.vx *= 0.84;
              v.vz *= 0.84;
              if (v.vexusBarrageTimer <= 0) {
                // Phase B: Wrist flick launching 4 smooth curving 3D homing void orbs toward player's true 3D coords!
                vAnim.attackKind = 'voidBarrage';
                vAnim.attackTimer = 0.42;
                gameAudio.playArcadeLaser();
                triggerImpactLight(v.x, v.y + 2.6, v.z, '#d946ef', 0.4);
                const rightX = Math.cos(v.rotY);
                const rightZ = -Math.sin(v.rotY);
                const orbOffsets: [number, number][] = [
                  [-1.55, 2.5],
                  [-0.95, 3.2],
                  [0.95, 3.2],
                  [1.55, 2.5],
                ];
                for (let oi = 0; oi < orbOffsets.length; oi++) {
                  const [sx, sy] = orbOffsets[oi];
                  const ox = v.x + rightX * sx;
                  const oy = v.y + sy;
                  const oz = v.z + rightZ * sx;
                  _vA.set(bTargetX - ox, bTargetY + 1.3 - oy, bTargetZ - oz).normalize();
                  // Slight initial lateral curve fan so the 4 orbs arc gracefully inward toward target!
                  const curveSign = oi < 2 ? -1 : 1;
                  const ivx = (_vA.x + rightX * curveSign * 0.28) * 28;
                  const ivy = (_vA.y + 0.14) * 28;
                  const ivz = (_vA.z + rightZ * curveSign * 0.28) * 28;
                  spawnProjectile(false, 'voidOrb', ox, oy, oz, ivx, ivy, ivz, 0.95, 14 * waveDmgScale, 14, 3.0, '#c084fc');
                }
              }
            } else if (v.vexusMeteorTimer > 0) {
              // MID/LONG RANGE — COSMIC METEOR VOLLEY Phase A (0.55s): 3 swirling rifts 22u overhead + 3 violet warning rings on street!
              v.superArmor = true;
              v.vexusMeteorTimer -= dt;
              v.vx *= 0.82;
              v.vz *= 0.82;
              showVexusMeteorRifts = true;
              const mProg = 1 - Math.max(0, v.vexusMeteorTimer) / 0.55;
              for (let mi = 0; mi < 3; mi++) {
                const mt = v.vexusMeteorTargets[mi];
                const mFloor = getGroundHeight(mt.x, mt.z);
                const rGrp = vexusMeteorRiftRefs.current[mi];
                const wMesh = vexusMeteorWarnRefs.current[mi];
                if (rGrp) {
                  rGrp.visible = true;
                  rGrp.position.set(mt.x, mFloor + 22, mt.z);
                  rGrp.rotation.z = nowSec * 5.2 + mi;
                  const rSc = 1.6 + mProg * 2.2;
                  rGrp.scale.set(rSc, rSc, 1);
                }
                if (wMesh) {
                  wMesh.visible = true;
                  wMesh.position.set(mt.x, mFloor + 0.18, mt.z);
                  const wSc = 3.2 + mProg * 1.8;
                  wMesh.scale.set(wSc, wSc, 1);
                }
              }
              if (v.vexusMeteorTimer <= 0) {
                // Phase B: Drop 3 glowing violet-rimmed rock meteors straight downward!
                vAnim.attackKind = 'meteorSnap';
                vAnim.attackTimer = 0.48;
                gameAudio.playCosmicDomeExpand();
                gameAudio.playAwakeningHum();
                for (let mi = 0; mi < 3; mi++) {
                  const mt = v.vexusMeteorTargets[mi];
                  const mFloor = getGroundHeight(mt.x, mt.z);
                  spawnRing(mt.x, mFloor + 21.5, mt.z, 5.2, '#d946ef', 0.38);
                  spawnProjectile(
                    false,
                    'voidMeteor',
                    mt.x,
                    mFloor + 22,
                    mt.z,
                    0,
                    -42,
                    0,
                    1.65,
                    19 * waveDmgScale,
                    20,
                    2.0,
                    '#a855f7',
                  );
                }
              }
            } else {
              if (vAnim.attackTimer > 0.08) v.superArmor = true;
              v.actionCd -= dt * phase2Mult;
              if (v.actionCd <= 0) {
                const pick = v.vexusMoveCycle % 3;
                v.vexusMoveCycle++;
                if (pick === 0) {
                  // 1. RANGED — VOID BARRAGE ORBS (0.35s Phase A -> 4 curving homing orbs!)
                  v.actionCd = 2.45 * waveCdScale;
                  v.vexusBarrageTimer = 0.35;
                  gameAudio.playBladeDrawChime();
                } else if (pick === 1 && s.pos.y <= 14.0) {
                  // 2. MID/LONG RANGE — COSMIC METEOR VOLLEY (0.55s overhead rifts + ground rings!)
                  v.actionCd = 2.9 * waveCdScale;
                  v.vexusMeteorTimer = 0.55;
                  for (let mi = 0; mi < 3; mi++) {
                    const spreadA = (mi - 1) * 0.72 + nowSec * 0.4;
                    const offR = mi === 1 ? 1.5 : 6.2;
                    v.vexusMeteorTargets[mi].x = THREE.MathUtils.clamp(
                      bTargetX + Math.cos(spreadA) * offR + (focusPartner ? s.partnerVel.x : s.vel.x) * 0.32,
                      -158,
                      158,
                    );
                    v.vexusMeteorTargets[mi].z = THREE.MathUtils.clamp(
                      bTargetZ + Math.sin(spreadA) * offR + (focusPartner ? s.partnerVel.z : s.vel.z) * 0.32,
                      -158,
                      158,
                    );
                  }
                  gameAudio.playCosmicDomeExpand();
                } else {
                  // 3. ZONE CONTROL — HEIGHT-ADAPTIVE STORM LIGHTNING / AERIAL STORM SPHERES!
                  v.actionCd = 2.85 * waveCdScale;
                  v.superArmor = true;
                  vAnim.attackKind = 'lightning';
                  vAnim.attackTimer = 0.68;
                  if (s.pos.y > 8.0) {
                    // FLYING PLAYER: Crackling mid-air violet storm spheres forming along 3D flight path (0.65s converge warning before detonation!)
                    const sphereCount = waveNumber >= 3 ? 5 : 4;
                    for (let k = 0; k < sphereCount; k++) {
                      const leadT = 0.16 + k * 0.24;
                      const ang = (k / sphereCount) * Math.PI * 2 + nowSec * 1.1;
                      const sx = THREE.MathUtils.clamp(s.pos.x + s.vel.x * leadT + Math.cos(ang) * 3.8, -162, 162);
                      const sy = Math.max(7.2, s.pos.y + s.vel.y * leadT * 0.4 + Math.sin(ang * 1.4) * 2.0);
                      const sz = THREE.MathUtils.clamp(s.pos.z + s.vel.z * leadT + Math.sin(ang) * 3.8, -162, 162);
                      spawnRing(sx, sy, sz, 4.4, '#d946ef', 0.55);
                      spawnProjectile(false, 'voidStormSphere', sx, sy, sz, s.vel.x * 0.28, s.vel.y * 0.2, s.vel.z * 0.28, 1.55, 18 * waveDmgScale, 18, 0.65 + k * 0.12, '#d946ef');
                    }
                  } else {
                    // GROUNDED PLAYER: Sequential glowing violet ground rune circles (0.65s warning charge each; 3 in W1–2, 5 rapid sprint-tracking rings in W3+!)
                    const boltCount = waveNumber >= 3 ? 5 : 3;
                    for (let k = 0; k < Math.min(boltCount, MAX_LIGHTNING); k++) {
                      const slot = lightningRef.current[k];
                      slot.active = true;
                      slot.telegraphTimer = 0.65 + k * 0.18;
                      slot.boltTimer = 0;
                      slot.struck = false;
                      const leadT = k * 0.32;
                      slot.x = THREE.MathUtils.clamp(s.pos.x + s.vel.x * leadT, -165, 165);
                      slot.z = THREE.MathUtils.clamp(s.pos.z + s.vel.z * leadT, -165, 165);
                    }
                  }
                  gameAudio.playAwakeningHum();
                }
              }
            }
          }
        }

        // Villain Physics Stabilization & Anti-Clump Separation
        const isLevBoss = v.kind === 'voidOverlord' || v.kind === 'frostSovereign';
        const isColossusBoss = v.kind === 'titanMech' || v.kind === 'magmaBerserker';
        if (isLevBoss) {
          if (!canAct) {
            const holdFloor = getGroundHeight(v.x, v.z);
            const holdAlt =
              holdFloor + (v.kind === 'voidOverlord' ? 7.2 : 5.0) + Math.sin(nowSec * 2.4 + vi) * 1.0;
            if (v.stunTimer > 0 && v.vy < -8) {
              v.vy += getConfig('gravity') * 0.55 * dt;
            } else {
              v.vy = THREE.MathUtils.lerp(
                v.vy,
                THREE.MathUtils.clamp((holdAlt - v.y) * 2.6, -12, 14),
                Math.min(1, dt * 4.5),
              );
            }
            v.vx *= Math.max(0, 1 - dt * 2.8);
            v.vz *= Math.max(0, 1 - dt * 2.8);
          }
        } else if (isSigLunge) {
          // TITAN-X 3D Thruster Lunge bypasses gravity while rocketing along true 3D vector toward player!
        } else {
          v.vy += getConfig('gravity') * dt;
          if (v.whiffTimer > 0) {
            // Dedicated Punishable WHIFF STUMBLE (1.0s heavy momentum skid & white back-thruster steam vents for TITAN-X!)
            v.vx *= Math.max(0, 1 - dt * 2.1);
            v.vz *= Math.max(0, 1 - dt * 2.1);
            if (Math.random() < dt * 14) {
              destruction.spawnDustCloud(v.x, v.y + 0.35, v.z, 1, 0.95, '#94a3b8');
              if (v.kind === 'titanMech') {
                const bx = Math.sin(v.rotY) * 1.4;
                const bz = Math.cos(v.rotY) * 1.4;
                destruction.spawnDustCloud(v.x + bx, v.y + 3.4, v.z + bz, 2, 1.35, '#f8fafc');
              }
            }
          } else if (!canAct) {
            v.vx *= Math.max(0, 1 - dt * 3.5);
            v.vz *= Math.max(0, 1 - dt * 3.5);
          }
        }

        // Soft separation between squadmates so villains never overlap on one spot
        for (let oj = 0; oj < MAX_VILLAINS; oj++) {
          if (oj === vi) continue;
          const ov = villainsRef.current[oj];
          if (!ov.active || ov.hp <= 0) continue;
          const sx = v.x - ov.x;
          const sz = v.z - ov.z;
          const sd = Math.hypot(sx, sz);
          if (sd > 0.01 && sd < 6.5) {
            const push = (6.5 - sd) * 5.0 * dt;
            v.vx += (sx / sd) * push;
            v.vz += (sz / sd) * push;
          }
        }

        const prevBY = v.y;
        v.x += v.vx * dt;
        v.y += v.vy * dt;
        v.z += v.vz * dt;

        const preSpd = Math.hypot(v.vx, v.vz);
        _vA.set(v.x, v.y, v.z);
        _vB.set(v.vx, v.vy, v.vz);
        const bCol = resolveBuildingCollision(
          _vA,
          _vB,
          isColossusBoss ? 2.4 : 1.9,
          isColossusBoss ? 5.6 : 4.5,
          prevBY,
        );
        if (bCol.wallHit && preSpd > (isLevBoss ? 16 : 10)) {
          if (bCol.hitBuildingIdx >= 0 && preSpd > 20) {
            // STRAIGHT-THROUGH-BUILDING BREACH PHYSICS (Entry Breach -> Hollow Interior Crash -> Far Wall Exit Blowout!)
            const hb = CITY_LAYOUT.buildings[bCol.hitBuildingIdx];
            const inDirX = -bCol.wallNormalX;
            const inDirZ = -bCol.wallNormalZ;
            const entryX = _vA.x;
            const entryZ = _vA.z;
            const breachY = Math.max(3.5, _vA.y + 2.2);
            // 1. Entry Breach + Interior Pillar Smash
            applyBuildingDamage(bCol.hitBuildingIdx, 40, entryX, breachY, entryZ, bCol.wallNormalX, bCol.wallNormalZ, 6.2);
            // 2. Exit Blowout cleanly out the far wall onto the next street!
            const exitX = THREE.MathUtils.clamp(
              hb.x + inDirX * (hb.w * 0.56 + 4.2),
              -162,
              162,
            );
            const exitZ = THREE.MathUtils.clamp(
              hb.z + inDirZ * (hb.d * 0.56 + 4.2),
              -162,
              162,
            );
            applyBuildingDamage(bCol.hitBuildingIdx, 35, exitX - inDirX * 3.5, breachY, exitZ - inDirZ * 3.5, inDirX, inDirZ, 6.8);
            debrisPhysics.spawnSolidSlabs(exitX, breachY, exitZ, 6, inDirX, inDirZ, 12, '#64748b', destruction);
            destruction.spawnDustCloud(exitX, breachY, exitZ, 10, 2.8, '#cbd5e1');
            spawnMultiRingShockwave(exitX, breachY, exitZ, 14, '#bae6fd');
            gameAudio.playWallCrunch();
            gameAudio.playCraterRumble(1.15);
            const wallBonus = Math.round(v.maxHp * 0.12);
            v.hp = Math.max(1, v.hp - wallBonus);
            v.stunTimer = Math.max(v.stunTimer, 1.25);
            s.shake = Math.max(s.shake, 0.95);
            s.hitstop = 0.06;
            _vA.set(exitX, Math.max(getGroundHeight(exitX, exitZ) + 0.6, _vA.y), exitZ);
            _vB.set(inDirX * 18, 7, inDirZ * 18);
            pushDamageNumber(exitX, _vA.y + 4.2, exitZ, wallBonus, '#38bdf8', `BUILDING BREACH! -${wallBonus}`);
            impactText.spawn('KRACK!', exitX, _vA.y + 3.6, exitZ, 6.0);
          } else {
            if (bCol.hitBuildingIdx >= 0) {
              applyBuildingDamage(
                bCol.hitBuildingIdx,
                48,
                _vA.x,
                _vA.y + 2.4,
                _vA.z,
                bCol.wallNormalX,
                bCol.wallNormalZ,
                5.4,
              );
            } else {
              destruction.spawnWallCrack(_vA.x, _vA.y + 2.4, _vA.z, bCol.wallNormalX, bCol.wallNormalZ, 5.0);
            }
            gameAudio.playWallCrunch();
            const wallBonus = Math.round(v.maxHp * 0.08);
            v.hp = Math.max(1, v.hp - wallBonus);
            v.stunTimer = Math.max(v.stunTimer, 1.0);
            s.shake = Math.max(s.shake, 0.72);
            s.hitstop = 0.045;
            pushDamageNumber(_vA.x, _vA.y + 4.0, _vA.z, wallBonus, '#bae6fd', `WALL SMASH! -${wallBonus}`);
            impactText.spawn('KRACK!', _vA.x, _vA.y + 3.2, _vA.z, 5.2);
            _vB.x = bCol.wallNormalX * 22;
            _vB.z = bCol.wallNormalZ * 22;
            _vB.y = 8;
          }
        } else if (bCol.wallHit && isLevBoss) {
          _vB.x += bCol.wallNormalX * 8;
          _vB.z += bCol.wallNormalZ * 8;
          _vB.y = Math.max(_vB.y, 6);
        }

        const vDebrisPlat =
          !isLevBoss
            ? debrisPhysics.resolvePlatformHeight(_vA.x, _vA.z, prevBY, _vA.y, _vB.y, 1.5)
            : {supported: false, surfaceY: 0};
        const vRawFloorY = getGroundHeight(_vA.x, _vA.z);
        const vFloorY = vDebrisPlat.supported
          ? Math.max(vRawFloorY, vDebrisPlat.surfaceY)
          : vRawFloorY;
        v.x = _vA.x;
        v.z = _vA.z;
        v.vx = _vB.x;
        v.vz = _vB.z;
        // Dark boot-skid marks & kicking concrete dust clouds when knocked-back villains slide fast across the road!
        if (
          !isLevBoss &&
          v.y <= vFloorY + 0.25 &&
          preSpd > 14 &&
          Math.random() < dt * 10
        ) {
          destruction.spawnSkidMark(v.x, v.z, Math.atan2(v.vx, v.vz), 4.4);
        }

        if (isLevBoss) {
          // VEXUS permanently levitates upright 3.0 to 12.0+ units above wet asphalt with composed regal posture!
          const minFlightY = v.stunTimer > 0 && _vB.y < 0 ? vFloorY + 2.0 : vFloorY + 3.0;
          if (_vA.y <= minFlightY) {
            v.y = minFlightY;
            v.vy = _vB.y < -12 ? -_vB.y * 0.25 : Math.max(0, _vB.y);
          } else {
            v.y = Math.min(34, _vA.y);
            v.vy = v.y >= 34 && _vB.y > 0 ? 0 : _vB.y;
          }
          v.rotX = 0;
          v.rotZ = 0;
        } else {
          v.y = Math.max(vFloorY, _vA.y);
          if (v.y <= vFloorY + 0.08 && _vB.y < -4 && v.skidBounceLeft > 0 && preSpd > 12) {
            // Visceral single asphalt BOUNCE + dark smoking skid marks + loose tumbling road slabs!
            v.skidBounceLeft = 0;
            v.vy = Math.min(11, Math.max(7.5, Math.abs(_vB.y) * 0.45));
            v.vx *= 0.82;
            v.vz *= 0.82;
            gameAudio.playJumpLandingThud();
            destruction.spawnSkidMark(v.x, v.z, Math.atan2(v.vx, v.vz), 8.2);
            destruction.spawnDustCloud(v.x, vFloorY + 0.4, v.z, 6, 1.8, '#334155');
            destruction.spawnFlyingRubble(v.x, vFloorY + 0.35, v.z, 8, 22);
            destruction.pushRubbleOutward(v.x, v.z, 10, 16);
          } else {
            v.vy = v.y <= vFloorY + 0.001 && _vB.y < 0 ? 0 : _vB.y;
            if (v.y <= vFloorY + 0.05 && preSpd < 6) v.skidBounceLeft = 0;
          }
          v.rotX = 0;
          v.rotZ = 0;
        }

        vAnim.speed = Math.hypot(v.vx, v.vz);
        vAnim.superArmor = v.superArmor;
        if (vGrp) {
          vGrp.visible = true;
          vGrp.position.set(v.x, v.y, v.z);
          vGrp.rotation.order = 'YXZ';
          vGrp.rotation.set(v.rotX, v.rotY, v.rotZ);
          const fl = vAnim.hitFlash > 0 ? 1.07 : 1.0;
          vGrp.scale.set(fl, fl, fl);
          vAnim.hitFlash = Math.max(0, vAnim.hitFlash - dt);
        }

        // Update 3D Overhead Nameplate for each active Villain!
        vPlate.visible = true;
        vPlate.name = v.name;
        vPlate.title = v.title;
        vPlate.level = v.level;
        vPlate.accentColor = v.accentColor;
        vPlate.hpRatio = v.hp / Math.max(1, v.maxHp);
        vPlate.superArmor = v.superArmor;
      }

      // ======================================================================
      // STRICT 3D-VALIDATED TWO-STEP CINEMATIC VILLAIN GRAB SYSTEM
      // - 14s Global Squad Cooldown + 6s Post-Grab Immunity + Player State Protection (Q/X/R/B)
      // - Line-of-Sight raycastBuildings check + Strict per-villain 3D Altitude/Distance/Building Gate
      // - Step A (0.75s–0.85s Telegraph): Full player control; Titan-X 3D thruster lunge; Vexus converging violet ring
      // - Step B (Strike Frame 3D Hit-Confirm): Miss -> CANCEL + "DODGED!" + 0.9s WHIFF STUMBLE recovery!
      // ======================================================================
      s.villainSigCd = Math.max(0, s.villainSigCd - dt);
      s.postGrabImmunityTimer = Math.max(0, s.postGrabImmunityTimer - rawDt);

      const hasLineOfSight = (
        vx: number,
        vy: number,
        vz: number,
        px: number,
        py: number,
        pz: number,
      ): boolean => {
        const ox = vx;
        const oy = vy + 2.0;
        const oz = vz;
        const dxL = px - ox;
        const dyL = py + 1.4 - oy;
        const dzL = pz - oz;
        const lenL = Math.hypot(dxL, dyL, dzL);
        if (lenL < 1.5) return true;
        _vRayOrigin.set(ox, oy, oz);
        _vA.set(dxL / lenL, dyL / lenL, dzL / lenL);
        const hit = raycastBuildings(_vRayOrigin, _vA, lenL, _vRayHit);
        return !hit.hit || hit.dist >= lenL - 1.2;
      };

      const findStandingBuildingWithin = (x: number, z: number, maxDist: number): number => {
        let bestIdx = -1;
        let bestD = maxDist;
        for (let bi = 0; bi < CITY_LAYOUT.buildings.length; bi++) {
          const st = BUILDING_STRUCTURES[bi];
          if (!st || st.collapsed) continue;
          const b = CITY_LAYOUT.buildings[bi];
          const d = Math.hypot(b.x - x, b.z - z);
          if (d <= bestD) {
            bestD = d;
            bestIdx = bi;
          }
        }
        return bestIdx;
      };

      const isPlayerGrabProtected = (): boolean =>
        s.postGrabImmunityTimer > 0 ||
        s.playerSuperArmorTimer > 0 ||
        s.dashIFrames > 0 ||
        s.damageIFrames > 0 ||
        s.atkIsUlt ||
        s.cinematicTimer > 0 ||
        s.beamTimer > 0 ||
        s.colossusPhase > 0 ||
        s.dramaticKoActive ||
        s.awakeningZoomTimer > 0 ||
        s.tagSwapFlash > 0 ||
        s.tagSwapSlowMo > 0 ||
        s.swapCamGlideTimer > 0 ||
        s.clashActive ||
        s.tagUltActive ||
        s.introActive ||
        s.royalIntroActive ||
        s.bossKoSlowMoTimer > 0;

      if (vexusCaptureRingRef.current) vexusCaptureRingRef.current.visible = false;
      if (kairoRushLaneRef.current) kairoRushLaneRef.current.visible = false;

      if (s.villainSigWarnTimer > 0) {
        s.villainSigWarnTimer -= rawDt;
        const wv = villainsRef.current[s.villainSigWarnIdx];
        const wAnim = villainAnimRefs.current[s.villainSigWarnIdx]?.current;
        const playerEnteredProtected =
          s.atkIsUlt ||
          s.cinematicTimer > 0 ||
          s.beamTimer > 0 ||
          s.colossusPhase > 0 ||
          s.dramaticKoActive ||
          s.awakeningZoomTimer > 0 ||
          s.tagSwapFlash > 0 ||
          s.tagSwapSlowMo > 0 ||
          s.swapCamGlideTimer > 0 ||
          s.clashActive ||
          s.tagUltActive;

        if (!wv || !wv.active || wv.hp <= 0 || wv.stunTimer > 0 || playerEnteredProtected) {
          s.villainSigWarnTimer = 0;
          s.villainSigLungeActive = false;
          if (wAnim) wAnim.thrusterLunge = false;
        } else {
          wv.superArmor = true;
          const wProg = 1 - Math.max(0, s.villainSigWarnTimer) / Math.max(0.1, s.villainSigMaxWarn);
          const dxP = s.pos.x - wv.x;
          const dyP = s.pos.y - wv.y;
          const dzP = s.pos.z - wv.z;
          const hDistP = Math.hypot(dxP, dzP);
          const dist3DP = Math.hypot(dxP, dyP, dzP);

          if (wv.kind === 'cyberBruiser') {
            // KAIRO STEP A (0.75s): Crouches scraping plasma baton against wet asphalt throwing bouncing sparks + glowing crimson rush lane on street -> surges down rush lane in final 0.25s!
            const rxLen = Math.max(4, Math.min(11, hDistP + 1.8));
            const laneYaw = Math.atan2(dxP, dzP);
            if (kairoRushLaneRef.current) {
              kairoRushLaneRef.current.visible = true;
              kairoRushLaneRef.current.position.set(
                wv.x + (dxP / (hDistP || 1)) * (rxLen * 0.5),
                getGroundHeight(wv.x, wv.z) + 0.16,
                wv.z + (dzP / (hDistP || 1)) * (rxLen * 0.5),
              );
              kairoRushLaneRef.current.rotation.set(-Math.PI / 2, 0, laneYaw);
              kairoRushLaneRef.current.scale.set(2.4, rxLen, 1);
            }
            if (s.villainSigWarnTimer > 0.25) {
              wv.vx *= 0.8;
              wv.vz *= 0.8;
              wv.rotY = laneYaw + Math.PI;
              if (Math.random() < 0.85) {
                destruction.spawnEmbers(wv.x, wv.y + 0.3, wv.z, 4, '#ff1e3c', 22);
                spawnSparks(wv.x, wv.y + 0.35, wv.z, 3, '#fef08a', 26, 2.0);
              }
            } else {
              // Final 0.25s: Surges swiftly down the crimson rush lane!
              const surgeSpd = 34;
              const nrmX = -Math.sin(wv.rotY);
              const nrmZ = -Math.cos(wv.rotY);
              wv.vx = nrmX * surgeSpd;
              wv.vz = nrmZ * surgeSpd;
              if (Math.random() < 0.8) {
                destruction.spawnEmbers(wv.x, wv.y + 0.4, wv.z, 3, '#ff1e3c', 24);
              }
            }
          } else if (wv.kind === 'titanMech') {
            // TITAN-X STEP A (0.8s): 0.42s crouched thruster-lit charge with glowing violet right gauntlet -> 0.38s straight 3D thruster lunge toward player's current 3D position!
            wv.rotY = Math.atan2(dxP, dzP) + Math.PI;
            const bBackX = Math.sin(wv.rotY) * 1.5;
            const bBackZ = Math.cos(wv.rotY) * 1.5;
            if (s.villainSigWarnTimer > 0.38) {
              s.villainSigLungeActive = false;
              wv.vx *= 0.78;
              wv.vz *= 0.78;
              if (Math.random() < 0.85) {
                destruction.spawnEmbers(wv.x + bBackX, wv.y + 2.5, wv.z + bBackZ, 3, '#b026ff', 22);
                spawnSparks(wv.x, wv.y + 2.0, wv.z, 2, '#d946ef', 20, 1.8);
              }
            } else {
              if (!s.villainSigLungeActive) {
                s.villainSigLungeActive = true;
                gameAudio.playMechHydraulicRoar();
              }
              if (wAnim) wAnim.thrusterLunge = true;
              const toLen = Math.max(0.1, dist3DP);
              const lungeSpd = THREE.MathUtils.clamp(toLen * 4.2, 22, 42);
              wv.vx = (dxP / toLen) * lungeSpd;
              wv.vy = (dyP / toLen) * lungeSpd;
              wv.vz = (dzP / toLen) * lungeSpd;
              if (Math.random() < 0.9) {
                destruction.spawnEmbers(wv.x + bBackX, wv.y + 2.6, wv.z + bBackZ, 5, '#b026ff', 26);
                destruction.spawnDustCloud(wv.x + bBackX, wv.y + 2.4, wv.z + bBackZ, 1, 1.35, '#f8fafc');
              }
            }
          } else if (wv.kind === 'cyberSamurai') {
            wv.rotY = Math.atan2(dxP, dzP) + Math.PI;
            if (s.villainSigWarnTimer > 0.3) {
              wv.vx *= 0.78;
              wv.vz *= 0.78;
              if (Math.random() < 0.78) {
                destruction.spawnDustCloud(wv.x, wv.y + 1.2, wv.z, 2, 1.6, '#991b1b');
                spawnSparks(wv.x, wv.y + 2.0, wv.z, 2, '#ff1744', 18, 2.0);
              }
            } else {
              const toLen = Math.max(0.1, dist3DP);
              const rushSpd = THREE.MathUtils.clamp(toLen * 4.5, 22, 46);
              wv.vx = (dxP / toLen) * rushSpd;
              wv.vy = s.pos.y > 2.5 ? (dyP / toLen) * rushSpd + 6 : (dyP / toLen) * rushSpd;
              wv.vz = (dzP / toLen) * rushSpd;
              if (Math.random() < 0.8) {
                destruction.spawnDustCloud(wv.x, wv.y + 1.2, wv.z, 2, 1.5, '#991b1b');
              }
            }
          } else if (wv.kind === 'voidOverlord' && vexusCaptureRingRef.current) {
            // VEXUS STEP A (0.85s): Floats completely upright lifting open palm while violet capture ring shrinks from initial radius 5.5 -> 3.8!
            wv.vx *= 0.82;
            wv.vz *= 0.82;
            wv.rotY = Math.atan2(dxP, dzP) + Math.PI;
            vexusCaptureRingRef.current.visible = true;
            vexusCaptureRingRef.current.position.set(
              s.villainSigRingX,
              s.villainSigRingY,
              s.villainSigRingZ,
            );
            vexusCaptureRingRef.current.rotation.y = nowSec * 4.8;
            const outerSc = THREE.MathUtils.lerp(5.5, 3.8, wProg);
            vexusCaptureRingRef.current.scale.set(outerSc, outerSc, outerSc);
            if (vexusCaptureInnerRef.current) {
              const innerSc = THREE.MathUtils.lerp(1.0, 0.14, wProg);
              vexusCaptureInnerRef.current.scale.set(innerSc, innerSc, 1);
            }
            if (Math.random() < 0.7) {
              spawnSparks(s.villainSigRingX, s.villainSigRingY, s.villainSigRingZ, 2, '#e879f9', 18, 1.8);
            }
          }

          if (wv.kind !== 'voidOverlord' && Math.random() < 0.68) {
            spawnRing(wv.x, wv.y + 1.6, wv.z, 6.8, '#ff1e42', 0.22);
          }

          // For Titan-X & KAIRO rush lunge, allow exact 3D contact in the final 0.25s OR at strike frame 0!
          const titanEarlyOverlap =
            wv.kind === 'titanMech' &&
            s.villainSigWarnTimer <= 0.25 &&
            dist3DP <= 3.5 &&
            !isPlayerGrabProtected() &&
            !(s.isBlocking && nowSec - s.blockStartTime <= 0.32);
          const kairoEarlyOverlap =
            wv.kind === 'cyberBruiser' &&
            s.villainSigWarnTimer <= 0.25 &&
            dist3DP <= 3.2 &&
            s.pos.y <= 2.5 &&
            !isPlayerGrabProtected() &&
            !(s.isBlocking && nowSec - s.blockStartTime <= 0.32);
          const ryujinEarlyOverlap =
            wv.kind === 'cyberSamurai' &&
            s.villainSigWarnTimer <= 0.25 &&
            dist3DP <= 3.5 &&
            s.pos.y <= 16.0 &&
            !isPlayerGrabProtected() &&
            !(s.isBlocking && nowSec - s.blockStartTime <= 0.32);

          if (
            s.villainSigWarnTimer <= 0 ||
            titanEarlyOverlap ||
            kairoEarlyOverlap ||
            ryujinEarlyOverlap
          ) {
            s.villainSigWarnTimer = 0;
            s.villainSigLungeActive = false;
            if (wAnim) wAnim.thrusterLunge = false;

            const parried = s.isBlocking && nowSec - s.blockStartTime <= 0.32;
            const protectedOrDodged = isPlayerGrabProtected();
            let hitConfirmed = false;
            let buildForSig = -1;

            if (!parried && !protectedOrDodged) {
              if (wv.kind === 'cyberBruiser') {
                // KAIRO STEP B: Strictly ground-only 3D strike check (dist3D <= 3.2, player.y <= 2.5) + standing building <= 45u + LOS!
                buildForSig = findStandingBuildingWithin(s.pos.x, s.pos.z, 45);
                hitConfirmed =
                  dist3DP <= 3.2 &&
                  s.pos.y <= 2.5 &&
                  Math.abs(s.pos.y - wv.y) <= 2.5 &&
                  buildForSig >= 0 &&
                  hasLineOfSight(wv.x, wv.y, wv.z, s.pos.x, s.pos.y, s.pos.z);
              } else if (wv.kind === 'cyberSamurai') {
                buildForSig = findStandingBuildingWithin(s.pos.x, s.pos.z, 45);
                hitConfirmed =
                  dist3DP <= 3.5 &&
                  s.pos.y <= 16.0 &&
                  buildForSig >= 0 &&
                  hasLineOfSight(wv.x, wv.y, wv.z, s.pos.x, s.pos.y, s.pos.z);
              } else if (wv.kind === 'titanMech') {
                // TITAN-X: Physical 3D fist-to-player bounding sphere overlap (dist3D <= 3.5)!
                buildForSig = findStandingBuildingWithin(s.pos.x, s.pos.z, 55);
                hitConfirmed = dist3DP <= 3.5;
              } else {
                // VEXUS: Player still inside converging violet capture ring 3D radius (<= 3.8u) when it snaps shut!
                const ringDist3D = Math.hypot(
                  s.pos.x - s.villainSigRingX,
                  s.pos.y + 1.2 - s.villainSigRingY,
                  s.pos.z - s.villainSigRingZ,
                );
                buildForSig = findStandingBuildingWithin(s.pos.x, s.pos.z, 65);
                hitConfirmed = ringDist3D <= 3.8;
              }
            }

            if (parried) {
              // Perfect Parry Counter on Villain Signature Grab!
              wv.superArmor = false;
              wv.stunTimer = 1.5;
              damagePlayer(10, 0, 0, 0, nowSec, s.villainSigWarnIdx, s.villainSigWarnName);
            } else if (!hitConfirmed) {
              // STEP B WHIFF: CANCEL cinematic completely, display "DODGED!", enter punishable WHIFF recovery!
              wv.superArmor = false;
              wv.whiffTimer = wv.kind === 'titanMech' ? 1.0 : 0.9;
              const whiffFwdX = -Math.sin(wv.rotY);
              const whiffFwdZ = -Math.cos(wv.rotY);
              if (wv.kind === 'voidOverlord') {
                // VEXUS: Burst violet capture ring into harmless sparks & hold 0.9s brief spell-feedback pause!
                wv.vx = 0;
                wv.vz = 0;
                spawnRing(s.villainSigRingX, s.villainSigRingY, s.villainSigRingZ, 5.2, '#e879f9', 0.32);
                spawnSparks(s.villainSigRingX, s.villainSigRingY, s.villainSigRingZ, 18, '#d946ef', 28, 2.4);
              } else {
                wv.vx = whiffFwdX * 19;
                wv.vz = whiffFwdZ * 19;
                wv.vy = Math.min(wv.vy, 2);
                destruction.spawnDustCloud(wv.x, wv.y + 0.4, wv.z, 5, 1.35, '#94a3b8');
              }
              gameAudio.playWindWhooshChime();
              if (wv.kind === 'titanMech') {
                gameAudio.playSizzleSteam();
                destruction.spawnDustCloud(wv.x - whiffFwdX * 1.4, wv.y + 3.4, wv.z - whiffFwdZ * 1.4, 6, 1.6, '#f8fafc');
              }
              pushDamageNumber(s.pos.x, s.pos.y + 2.3, s.pos.z, 0, '#22d3ee', 'DODGED!');
              pushDamageNumber(wv.x, wv.y + 3.6, wv.z, 0, '#fb923c', 'WHIFF! PUNISH!');
            } else {
              // STEP B CONFIRMED: Launch 3.0s close-range Villain Signature Cinematic from player's TRUE 3D altitude!
              const dl = Math.max(0.01, hDistP);
              s.villainSigActive = true;
              s.villainSigElapsed = 0;
              s.villainSigIdx = s.villainSigWarnIdx;
              s.villainSigKind = wv.kind;
              s.villainSigTitle = s.villainSigWarnName;
              s.villainSigSub = `${wv.name} · ${wv.title}`;
              s.villainSigAccent = wv.accentColor;
              s.villainSigBeatFired = 0;
              s.villainSigBuildIdx = buildForSig;
              s.villainSigAnchorX = s.pos.x;
              s.villainSigAnchorY = s.pos.y;
              s.villainSigAnchorZ = s.pos.z;
              s.villainSigDirX = dxP / dl;
              s.villainSigDirZ = dzP / dl;
              s.atkAnimId = 'none';
              s.flying = false;
              s.grappleActive = false;
              gameAudio.playRoyalArrival();
              return;
            }
          }
        }
      } else if (
        s.villainSigCd <= 0 &&
        s.bossEntranceTimer <= 0 &&
        !isPlayerGrabProtected()
      ) {
        // STEP A INITIATION GATE: Pick closest eligible villain passing strict 3D height, distance, building & LOS rules!
        let candIdx = -1;
        let candDist = 9999;
        for (let vi = 0; vi < MAX_VILLAINS; vi++) {
          const v = villainsRef.current[vi];
          if (
            !v.active ||
            v.hp <= 0 ||
            v.stunTimer > 0 ||
            v.whiffTimer > 0 ||
            v.slamPhase > 0 ||
            v.stompChargeTimer > 0 ||
            v.laserLockTimer > 0 ||
            v.sweepTimer > 0 ||
            v.vexusBarrageTimer > 0 ||
            v.vexusMeteorTimer > 0
          ) {
            continue;
          }
          const hD = Math.hypot(s.pos.x - v.x, s.pos.z - v.z);
          const d3 = Math.hypot(s.pos.x - v.x, s.pos.y - v.y, s.pos.z - v.z);
          let eligible = false;
          if (v.kind === 'cyberBruiser') {
            eligible =
              s.pos.y <= 2.2 &&
              Math.abs(s.pos.y - v.y) <= 2.2 &&
              hD <= 10.0 &&
              findStandingBuildingWithin(s.pos.x, s.pos.z, 45) >= 0;
          } else if (v.kind === 'cyberSamurai') {
            eligible =
              s.pos.y <= 14.0 &&
              d3 <= 14.0 &&
              findStandingBuildingWithin(s.pos.x, s.pos.z, 45) >= 0;
          } else if (v.kind === 'titanMech') {
            eligible = s.pos.y <= 20.0 && d3 <= 16.0;
          } else {
            // VEXUS: Full 3D air or ground capture when true 3D distance <= 26.0 + clear LOS!
            eligible = d3 <= 26.0;
          }
          if (eligible && d3 < candDist && hasLineOfSight(v.x, v.y, v.z, s.pos.x, s.pos.y, s.pos.z)) {
            candDist = d3;
            candIdx = vi;
          }
        }

        if (candIdx >= 0) {
          const cand = villainsRef.current[candIdx];
          s.villainSigCd = 14.0; // Shared 14s Global Squad Cinematic Cooldown!
          const warnDur =
            cand.kind === 'voidOverlord' ? 0.85 : cand.kind === 'titanMech' ? 0.8 : 0.75;
          s.villainSigWarnTimer = warnDur;
          s.villainSigMaxWarn = warnDur;
          s.villainSigWarnIdx = candIdx;
          s.villainSigLungeActive = false;
          if (cand.kind === 'voidOverlord') {
            s.villainSigRingX = s.pos.x;
            s.villainSigRingY = s.pos.y + 1.2;
            s.villainSigRingZ = s.pos.z;
          }
          const sigName =
            cand.kind === 'cyberBruiser'
              ? 'RIOT WALL-BREAKER'
              : cand.kind === 'cyberSamurai'
                ? 'CRIMSON TOWER CLEAVE'
                : cand.kind === 'titanMech'
                  ? 'SKY-GRAB METEOR THROW'
                  : cand.kind === 'stormPhantom'
                    ? 'OVERDRIVE THUNDERCLAP'
                    : cand.kind === 'magmaBerserker'
                      ? 'VOLCANIC EARTHBREAKER'
                      : cand.kind === 'frostSovereign'
                        ? 'ABSOLUTE ZERO JUDGMENT'
                        : 'VOID GRAVITY PINBALL';
          s.villainSigWarnName = sigName;
          s.villainSigWarnText =
            cand.kind === 'voidOverlord'
              ? `WARNING! ${cand.name}: ${sigName} — ESCAPE VIOLET RING OR PARRY [F]!`
              : `WARNING! ${cand.name}: ${sigName} — JUMP / FLY / DODGE [SHIFT] OR PARRY [F]!`;
          if (cand.kind === 'voidOverlord') {
            gameAudio.playCosmicDomeExpand();
            triggerImpactLight(cand.x, cand.y + 2.5, cand.z, '#d946ef', 0.85);
          } else {
            gameAudio.playBladeDrawChime();
            triggerImpactLight(cand.x, cand.y + 2.5, cand.z, '#ff1e42', 0.7);
          }
        }
      }

      // Sync Primary Villain Target -> legacy s.boss* fields for Lock-On, Partner AI, Dramatic KO & Clash!
      if (nearestIdx >= 0) {
        const curPrimary = villainsRef.current[s.primaryVillainIdx];
        if (!s.lockedOn || !curPrimary || !curPrimary.active || curPrimary.hp <= 0) {
          s.primaryVillainIdx = nearestIdx;
        }
        const pvLive = villainsRef.current[s.primaryVillainIdx];
        if (pvLive && pvLive.active && pvLive.hp > 0) {
          s.bossActive = true;
          s.bossKind = pvLive.kind;
          s.bossX = pvLive.x;
          s.bossY = pvLive.y;
          s.bossZ = pvLive.z;
          s.bossVx = pvLive.vx;
          s.bossVy = pvLive.vy;
          s.bossVz = pvLive.vz;
          s.bossRotY = pvLive.rotY;
          s.bossHp = pvLive.hp;
          s.bossMaxHp = pvLive.maxHp;
        }
      }

      // Position TITAN-X Twin Shoulder Laser Warning / Fire Beams
      const placeBeam = (
        mesh: THREE.Mesh | null,
        visible: boolean,
        sideSign: number,
        width: number,
      ) => {
        if (!mesh) return;
        mesh.visible = visible && Boolean(mechBeamOwner);
        if (!mesh.visible || !mechBeamOwner) return;
        const rightX = Math.cos(mechBeamOwner.rotY) * sideSign * 1.75;
        const rightZ = -Math.sin(mechBeamOwner.rotY) * sideSign * 1.75;
        _vA.set(mechBeamOwner.x + rightX, mechBeamOwner.y + 4.3, mechBeamOwner.z + rightZ);
        _vB.set(mechBeamOwner.laserTargetX, mechBeamOwner.laserTargetY, mechBeamOwner.laserTargetZ).sub(_vA);
        const len = Math.max(0.5, _vB.length());
        mesh.position.copy(_vA).addScaledVector(_vB, 0.5);
        _quatA.setFromUnitVectors(_upVec, _vB.divideScalar(len));
        mesh.quaternion.copy(_quatA);
        mesh.scale.set(width, len, width);
      };
      placeBeam(mechLaserWarnLRef.current, showMechWarn, -1, 0.09);
      placeBeam(mechLaserWarnRRef.current, showMechWarn, 1, 0.09);
      if (mechLaserFireLRef.current) mechLaserFireLRef.current.visible = false;
      if (mechLaserFireRRef.current) mechLaserFireRRef.current.visible = false;
      if (showMechFire && mechBeamOwner) {
        const mRightX = Math.cos(mechBeamOwner.rotY);
        const mRightZ = -Math.sin(mechBeamOwner.rotY);
        const mFwdX = -Math.sin(mechBeamOwner.rotY);
        const mFwdZ = -Math.cos(mechBeamOwner.rotY);
        for (let si = 0; si < 2; si++) {
          const sSign = si === 0 ? -1 : 1;
          beamPool.setBeam(
            1 + si,
            mechBeamOwner.x + mRightX * (sSign * 1.48) + mFwdX * 1.05,
            mechBeamOwner.y + 4.45,
            mechBeamOwner.z + mRightZ * (sSign * 1.48) + mFwdZ * 1.05,
            mechBeamOwner.laserTargetX,
            mechBeamOwner.laserTargetY,
            mechBeamOwner.laserTargetZ,
            0.76,
            '#b026ff',
            nowSec,
            camera.position.x,
            camera.position.y,
            camera.position.z,
            true,
          );
        }
        triggerImpactLight(
          mechBeamOwner.laserTargetX,
          Math.max(1.2, mechBeamOwner.laserTargetY + 0.8),
          mechBeamOwner.laserTargetZ,
          '#b026ff',
          0.18,
        );
        if (Math.random() < dt * 28) {
          destruction.spawnEmbers(
            mechBeamOwner.laserTargetX,
            Math.max(0.3, mechBeamOwner.laserTargetY),
            mechBeamOwner.laserTargetZ,
            5,
            '#f0abfc',
            30,
          );
          destruction.spawnRainSteam(
            mechBeamOwner.laserTargetX,
            Math.max(0.3, mechBeamOwner.laserTargetY),
            mechBeamOwner.laserTargetZ,
            2,
            1.5,
          );
        }
      }
    }

    // Update Main Hero & Partner Ally 3D Floating Overhead Nameplates!
    playerPlateRef.current.visible = !isOverlayVisible && !s.dramaticKoActive && !s.tagUltActive;
    playerPlateRef.current.name = HERO_MAP[s.heroId].name;
    playerPlateRef.current.title = HERO_MAP[s.heroId].codename;
    playerPlateRef.current.level = waveNumber;
    playerPlateRef.current.accentColor = HERO_MAP[s.heroId].accentColor;

    partnerPlateRef.current.visible =
      s.partnerActive && !isOverlayVisible && !s.dramaticKoActive && !s.tagUltActive;
    partnerPlateRef.current.name = HERO_MAP[s.partnerId].name;
    partnerPlateRef.current.title = s.partnerDowned
      ? `DOWN (${Math.ceil(s.partnerReviveTimer)}s)`
      : HERO_MAP[s.partnerId].codename;
    partnerPlateRef.current.level = waveNumber;
    partnerPlateRef.current.accentColor = HERO_MAP[s.partnerId].accentColor;
    partnerPlateRef.current.hpRatio = s.partnerHp / Math.max(1, s.partnerMaxHp);

    if (bruiserSlamRingRef.current && !showBruiserRing) {
      bruiserSlamRingRef.current.visible = false;
    }
    if (titanStompRingRef.current && !showTitanStompRing) {
      titanStompRingRef.current.visible = false;
    }
    if (!showVexusMeteorRifts) {
      for (let mi = 0; mi < 3; mi++) {
        const rGrp = vexusMeteorRiftRefs.current[mi];
        const wMesh = vexusMeteorWarnRefs.current[mi];
        if (rGrp) rGrp.visible = false;
        if (wMesh) wMesh.visible = false;
      }
    }
    if (samuraiTrailRef.current) {
      if (s.samuraiTrailTimer > 0) {
        s.samuraiTrailTimer = Math.max(0, s.samuraiTrailTimer - dt);
        samuraiTrailRef.current.visible = true;
        samuraiTrailRef.current.position.set(
          s.samuraiTrailX,
          getGroundHeight(s.samuraiTrailX, s.samuraiTrailZ),
          s.samuraiTrailZ,
        );
        samuraiTrailRef.current.rotation.y = s.samuraiTrailYaw;
        if (samuraiTrail2Ref.current) {
          samuraiTrail2Ref.current.visible = s.samuraiTrailTimer > 0.14;
          samuraiTrail2Ref.current.position.set(
            s.samuraiTrail2X,
            getGroundHeight(s.samuraiTrail2X, s.samuraiTrail2Z),
            s.samuraiTrail2Z,
          );
          samuraiTrail2Ref.current.rotation.y = s.samuraiTrail2Yaw;
        }
      } else {
        samuraiTrailRef.current.visible = false;
        if (samuraiTrail2Ref.current) samuraiTrail2Ref.current.visible = false;
      }
    }

    // Update Wave 4 Violet Lightning Bolts & 1.0s Ground Warning Circles
    for (let i = 0; i < lightningRef.current.length; i++) {
      const lt = lightningRef.current[i];
      const ringM = lightningRingRefs.current[i];
      const boltM = lightningBoltRefs.current[i];
      if (!lt.active) {
        if (ringM) ringM.visible = false;
        if (boltM) boltM.visible = false;
        continue;
      }
      if (!lt.struck) {
        lt.telegraphTimer -= dt;
        if (ringM) {
          ringM.visible = true;
          ringM.position.set(lt.x, 0.2, lt.z);
          ringM.rotation.set(-Math.PI / 2, 0, nowSec * 4.5 + i);
          const sc = 4.2 + (1 - Math.max(0, lt.telegraphTimer)) * 1.4;
          ringM.scale.set(sc, sc, 1);
        }
        if (boltM) boltM.visible = false;
        if (lt.telegraphTimer <= 0) {
          lt.struck = true;
          lt.boltTimer = 0.26;
          gameAudio.playLightningStrike();
          gameAudio.playCraterRumble(0.8);
          triggerDirectionalShake(0.65, 0, 1.0, lt.x, lt.z);
          // Realistic Forked & Flickering Multi-Segment Lightning Bolt + 90ms Cloud & Wet-Asphalt Flash + Ozone Smoke + Bouncing White-Hot Sparks!
          const lFloor = getGroundHeight(lt.x, lt.z);
          lightningPool.spawnBolt(
            lt.x + (Math.random() - 0.5) * 3.5,
            lFloor + 46,
            lt.z + (Math.random() - 0.5) * 3.5,
            lt.x,
            lFloor + 0.15,
            lt.z,
            '#b026ff',
            0.24,
            0.46,
            3.2,
          );
          triggerImpactLight(lt.x, lFloor + 2.6, lt.z, '#c084fc', 0.18);
          triggerImpactLight(lt.x, lFloor + 28, lt.z, '#a855f7', 0.12);
          destruction.spawnRainSteam(lt.x, lFloor + 0.5, lt.z, 4, 1.6);
          destruction.spawnEmbers(lt.x, lFloor + 0.4, lt.z, 14, '#ffffff', 30);
          destruction.spawnGroundCouplingSpray(lt.x, lt.z, 7.5, 12);
          // Void Overlord lightning leaves blackened smoking strike craters crackling with lingering purple arcs!
          destruction.spawnRoadCrater(lt.x, lt.z, 4.8, 'voidCrater', 10);
          spawnRing(lt.x, lFloor + 0.25, lt.z, 8.2, '#c084fc', 0.4);
          impactText.spawn('ZAP!', lt.x, lFloor + 3.5, lt.z, 4.4);
          let vxIdx = s.primaryVillainIdx;
          for (let oi = 0; oi < MAX_VILLAINS; oi++) {
            if (villainsRef.current[oi].active && villainsRef.current[oi].kind === 'voidOverlord') {
              vxIdx = oi;
              break;
            }
          }
          if (Math.hypot(s.pos.x - lt.x, s.pos.z - lt.z) < 5.0 && s.pos.y < 14) {
            damagePlayer(22 * (1 + endlessCycle * 0.25), 0, 10, 0, nowSec, vxIdx, 'VOID LIGHTNING STRIKE');
          }
          if (Math.hypot(s.partnerPos.x - lt.x, s.partnerPos.z - lt.z) < 5.0 && s.partnerPos.y < 14) {
            damagePartner(20 * (1 + endlessCycle * 0.25), 0, 10, 0);
          }
        }
      } else {
        lt.boltTimer -= dt;
        if (ringM) ringM.visible = false;
        if (boltM) boltM.visible = false; // Replaced by pooled forked LightningBoltPool!
        if (lt.boltTimer > 0.16) {
          triggerImpactLight(lt.x, 3.5, lt.z, '#e879f9', 0.12);
          spawnSparks(lt.x, 1.2, lt.z, 4, '#ffffff', 36, 3.2);
        }
        if (lt.boltTimer <= 0) lt.active = false;
      }
    }

    // ========================================================================
    // 2-HERO PARTNER / ALLY AI SIMULATION LOOP
    // (Flanks Boss opposite player, stays within 25u exploring, 4-hit LMB combos,
    //  6s E specials, dodges telegraphed AoEs, <30% HP Rescue Taunt, 10s Downed Revive!)
    // ========================================================================
    s.partnerIFrames = Math.max(0, s.partnerIFrames - rawDt);
    s.partnerHurtTimer = Math.max(0, s.partnerHurtTimer - rawDt);
    s.partnerWhiteFlashTimer = Math.max(0, s.partnerWhiteFlashTimer - rawDt);
    s.partnerDashTimer = Math.max(0, s.partnerDashTimer - rawDt);
    s.partnerDodgeCd = Math.max(0, s.partnerDodgeCd - dt);
    s.partnerRescueCd = Math.max(0, s.partnerRescueCd - dt);
    s.partnerSummonCd = Math.max(0, s.partnerSummonCd - rawDt);
    s.partnerBeamTimer = Math.max(0, s.partnerBeamTimer - dt);

    if (allyMode === 'summon' && s.partnerActive) {
      s.partnerSummonTimer -= rawDt;
      if (s.partnerSummonTimer <= 0) {
        s.partnerActive = false;
        s.partnerSummonTimer = 0;
        s.partnerSummonCd = 14.0;
        spawnRing(s.partnerPos.x, s.partnerPos.y + 1.2, s.partnerPos.z, 6.0, '#38bdf8', 0.35);
        s.bannerText = `${HERO_MAP[s.partnerId].name} REGROUPING! (14s CD)`;
        s.bannerTimer = 1.8;
      }
    }

    if (s.partnerActive) {
      const pPos = s.partnerPos;
      const pVel = s.partnerVel;
      const pid = s.partnerId;

      // Passive gentle HP regen when not downed
      if (!s.partnerDowned && s.partnerHurtTimer <= 0 && s.partnerHp < s.partnerMaxHp) {
        s.partnerHp = Math.min(s.partnerMaxHp, s.partnerHp + 1.6 * dt);
      }

      if (s.partnerDowned) {
        // Kneeling stunned for 10s; walking within 4.5u accelerates recovery 3.5x!
        const distToPlayer = Math.hypot(s.pos.x - pPos.x, s.pos.z - pPos.z);
        const reviveRate = distToPlayer < 4.5 ? 3.5 : 1.0;
        s.partnerReviveTimer = Math.max(0, s.partnerReviveTimer - rawDt * reviveRate);
        if (distToPlayer < 4.5 && Math.random() < 0.38) {
          spawnSparks(pPos.x, pPos.y + 1.2, pPos.z, 2, '#fde047', 14, 1.4);
        }
        pVel.x *= Math.max(0, 1 - dt * 8);
        pVel.z *= Math.max(0, 1 - dt * 8);
        pVel.y += getConfig('gravity') * dt;
        pPos.addScaledVector(pVel, dt);
        const pf = getGroundHeight(pPos.x, pPos.z);
        if (pPos.y <= pf) {
          pPos.y = pf;
          pVel.y = 0;
        }
        partnerAnimRef.current.downed = true;
        partnerAnimRef.current.speed = 0;
        partnerAnimRef.current.hurtTimer = 0.4;
        if (!s.partnerReviveHintShown) {
          s.partnerReviveHintShown = true;
          setShowPartnerReviveHint(true);
        }
        if (partnerReviveRingRef.current) {
          partnerReviveRingRef.current.visible = true;
          partnerReviveRingRef.current.position.set(pPos.x, pf + 0.14, pPos.z);
          const sc = 1.8 + Math.sin(nowSec * 8) * 0.25;
          partnerReviveRingRef.current.scale.set(sc, sc, 1);
        }
        if (s.partnerReviveTimer <= 0) {
          s.partnerDowned = false;
          s.partnerHp = Math.round(s.partnerMaxHp * 0.5);
          s.partnerIFrames = 1.0;
          partnerAnimRef.current.downed = false;
          if (s.partnerReviveHintShown) {
            s.partnerReviveHintShown = false;
            setShowPartnerReviveHint(false);
          }
          if (partnerReviveRingRef.current) partnerReviveRingRef.current.visible = false;
          gameAudio.playPowerupChime();
          spawnRing(pPos.x, pPos.y + 0.5, pPos.z, 7.0, '#34d399', 0.42);
          pushDamageNumber(pPos.x, pPos.y + 2.2, pPos.z, 0, '#34d399', 'ALLY RECOVERED!');
        }
      } else {
        partnerAnimRef.current.downed = false;
        if (s.partnerReviveHintShown) {
          s.partnerReviveHintShown = false;
          setShowPartnerReviveHint(false);
        }
        if (partnerReviveRingRef.current) partnerReviveRingRef.current.visible = false;

        // 1. Telegraphed Boss AoE Dodge Check
        if (s.partnerDodgeCd <= 0 && s.partnerGrounded && !s.partnerDropIn) {
          let dangerX = 0;
          let dangerZ = 0;
          let inDanger = false;
          if (s.bossSlamPhase === 1 && Math.hypot(pPos.x - s.bossSlamTargetX, pPos.z - s.bossSlamTargetZ) < 13.5) {
            inDanger = true;
            dangerX = s.bossSlamTargetX;
            dangerZ = s.bossSlamTargetZ;
          } else if (s.bossLaserLockTimer > 0 && Math.hypot(pPos.x - s.bossLaserTargetX, pPos.z - s.bossLaserTargetZ) < 6.8) {
            inDanger = true;
            dangerX = s.bossLaserTargetX;
            dangerZ = s.bossLaserTargetZ;
          } else {
            for (let li = 0; li < lightningRef.current.length; li++) {
              const lt = lightningRef.current[li];
              if (lt.active && !lt.struck && Math.hypot(pPos.x - lt.x, pPos.z - lt.z) < 6.2) {
                inDanger = true;
                dangerX = lt.x;
                dangerZ = lt.z;
                break;
              }
            }
          }
          if (inDanger) {
            s.partnerDodgeCd = 2.0;
            s.partnerIFrames = 0.55;
            s.partnerDashTimer = 0.3;
            const awayX = pPos.x - dangerX;
            const awayZ = pPos.z - dangerZ;
            const al = Math.hypot(awayX, awayZ) || 1;
            pVel.x = (awayX / al) * 48;
            pVel.z = (awayZ / al) * 48;
            pVel.y = 8;
            spawnRing(pPos.x, pPos.y + 0.9, pPos.z, 4.5, '#22d3ee', 0.28);
          }
        }

        // 2. Emergency Rescue (< 30% Player HP): Dash into Boss with Knockback Hit & Draw Focus!
        if (
          s.hp < s.maxHp * 0.3 &&
          s.partnerRescueCd <= 0 &&
          s.bossActive &&
          s.bossHp > 0 &&
          !s.partnerDropIn
        ) {
          s.partnerRescueCd = 11.0;
          s.bossTauntTimer = 4.5;
          const bdx = s.bossX - s.pos.x;
          const bdz = s.bossZ - s.pos.z;
          const bd = Math.hypot(bdx, bdz) || 1;
          const rx = THREE.MathUtils.clamp(s.bossX - (bdx / bd) * 3.8, -160, 160);
          const rz = THREE.MathUtils.clamp(s.bossZ - (bdz / bd) * 3.8, -160, 160);
          pPos.set(rx, getGroundHeight(rx, rz), rz);
          s.partnerRotY = Math.atan2(-(s.bossX - rx), -(s.bossZ - rz));
          s.partnerDashTimer = 0.35;
          s.partnerIFrames = 0.5;
          gameAudio.playTagSwap();
          gameAudio.playMeleePunch();
          spawnMultiRingShockwave(s.bossX, s.bossY + 1.8, s.bossZ, 10, HERO_MAP[pid].accentColor);
          applyPlayerBlast(s.bossX, s.bossY + 1.8, s.bossZ, 9.5, 42, 46, HERO_MAP[pid].accentColor, 4);
          pushDamageNumber(pPos.x, pPos.y + 2.4, pPos.z, 0, '#38bdf8', 'COVERING YOU!');
        }

        // 3. Movement Goal: Flank Opposite Side of Boss in Combat OR Stay Within 25u Exploring!
        const bossInFight =
          s.bossActive &&
          s.bossHp > 0 &&
          s.bossEntranceTimer <= 0.6 &&
          Math.hypot(s.bossX - s.pos.x, s.bossZ - s.pos.z) < 70;
        const pToPlayerDist = Math.hypot(s.pos.x - pPos.x, s.pos.z - pPos.z);

        let goalX = s.pos.x - _vRight.x * 4.5 - _vForward.x * 2.5;
        let goalZ = s.pos.z - _vRight.z * 4.5 - _vForward.z * 2.5;
        const isRangedAlly = pid === 'solaris' || pid === 'aether';
        const prefRange = isRangedAlly ? 12.5 : 5.4;

        if (bossInFight && pToPlayerDist < 55) {
          // Opposite flank of the boss relative to player!
          const p2bX = s.bossX - s.pos.x;
          const p2bZ = s.bossZ - s.pos.z;
          const p2bLen = Math.hypot(p2bX, p2bZ) || 1;
          goalX = s.bossX + (p2bX / p2bLen) * prefRange;
          goalZ = s.bossZ + (p2bZ / p2bLen) * prefRange;
        } else if (pToPlayerDist > 25) {
          // Exploration leash: stay strictly within 25 units of the player!
          if (pToPlayerDist > 42) {
            const bx = THREE.MathUtils.clamp(s.pos.x - _vRight.x * 5, -160, 160);
            const bz = THREE.MathUtils.clamp(s.pos.z - _vRight.z * 5, -160, 160);
            pPos.set(bx, getGroundHeight(bx, bz) + 1.5, bz);
            pVel.set(0, 0, 0);
            spawnRing(bx, pPos.y + 0.5, bz, 4.5, HERO_MAP[pid].accentColor, 0.28);
          }
        }

        const prevPY = pPos.y;
        const gdx = goalX - pPos.x;
        const gdz = goalZ - pPos.z;
        const gDist = Math.hypot(gdx, gdz);
        const allySpd = pToPlayerDist > 20 ? 36 : 27.75;
        if (s.partnerDashTimer <= 0 && !s.partnerDropIn) {
          const desiredVx = gDist > 1.8 ? (gdx / (gDist || 1)) * allySpd : 0;
          const desiredVz = gDist > 1.8 ? (gdz / (gDist || 1)) * allySpd : 0;
          pVel.x = THREE.MathUtils.lerp(pVel.x, desiredVx, Math.min(1, dt * 7));
          pVel.z = THREE.MathUtils.lerp(pVel.z, desiredVz, Math.min(1, dt * 7));
        }
        pVel.y += getConfig('gravity') * dt;
        pPos.addScaledVector(pVel, dt);
        resolveBuildingCollision(pPos, pVel, 0.7, 2.0, prevPY);
        const pDebrisPlat = debrisPhysics.resolvePlatformHeight(
          pPos.x,
          pPos.z,
          prevPY,
          pPos.y,
          pVel.y,
          0.7,
        );
        const pRawFloor = getGroundHeight(pPos.x, pPos.z);
        const pFloor = pDebrisPlat.supported
          ? Math.max(pRawFloor, pDebrisPlat.surfaceY)
          : pRawFloor;
        if (backupMeteorRef.current) {
          backupMeteorRef.current.visible = s.partnerDropIn;
          if (s.partnerDropIn) {
            backupMeteorRef.current.position.set(pPos.x, pPos.y + 4.0, pPos.z);
            backupMeteorRef.current.rotation.y = nowSec * 14;
            if (Math.random() < 0.85) {
              spawnSparks(pPos.x, pPos.y + 1.5, pPos.z, 4, HERO_MAP[pid].accentColor, 26, 2.8);
            }
          }
        }
        if (pPos.y <= pFloor) {
          pPos.y = pFloor;
          if (s.partnerDropIn) {
            // DRAMATIC SKY-DROP LANDING: Superhero crouch, massive shockwave knocking ALL nearby villains back, road crater & +20% HP heal!
            s.partnerDropIn = false;
            partnerAnimRef.current.landingTimer = 0.55;
            if (backupMeteorRef.current) backupMeteorRef.current.visible = false;
            s.hp = Math.min(s.maxHp, s.hp + Math.round(s.maxHp * 0.2));
            s.shake = Math.max(s.shake, 1.15);
            s.impactFlash = 0.72;
            gameAudio.playDramaticBassDrop();
            gameAudio.playCraterRumble(1.2);
            gameAudio.playPowerupChime();
            triggerImpactLight(pPos.x, pFloor + 2.8, pPos.z, HERO_MAP[pid].accentColor, 0.75);
            destruction.spawnRoadCrater(pPos.x, pPos.z, 8.8, 'fieryCrater', 16);
            spawnMultiRingShockwave(pPos.x, pFloor + 0.4, pPos.z, 22, HERO_MAP[pid].accentColor);
            destruction.spawnDustCloud(pPos.x, pFloor + 0.8, pPos.z, 12, 2.6, '#f8fafc');
            impactText.spawn('SMASH!', pPos.x, pFloor + 3.6, pPos.z, 5.8);
            applyPlayerBlast(pPos.x, pFloor + 1.6, pPos.z, 22, 65, 62, HERO_MAP[pid].accentColor, 10, true);
            s.bannerText = `REINFORCEMENT ARRIVED! (${HERO_MAP[pid].name} · +20% HP)`;
            s.bannerTimer = 2.6;
          }
          pVel.y = 0;
          s.partnerGrounded = true;
        } else {
          s.partnerGrounded = false;
        }

        // Face Boss during combat or movement direction while exploring
        if (bossInFight) {
          s.partnerRotY = Math.atan2(-(s.bossX - pPos.x), -(s.bossZ - pPos.z));
        } else if (Math.hypot(pVel.x, pVel.z) > 1.5) {
          s.partnerRotY = Math.atan2(-pVel.x, -pVel.z);
        }

        // 4. Partner Animated 3-Phase LMB Combos & 6-Second E Special Attacks!
        s.partnerLmbCd = Math.max(0, s.partnerLmbCd - dt);
        s.partnerSkillCd = Math.max(0, s.partnerSkillCd - dt);

        if (bossInFight && !s.partnerDropIn && s.partnerAtkAnimId === 'none') {
          const bossD = Math.hypot(s.bossX - pPos.x, s.bossZ - pPos.z);
          if (s.partnerSkillCd <= 0 && bossD < 26) {
            s.partnerSkillCd = 6.0;
            s.partnerAtkAnimId =
              pid === 'titan'
                ? 'titan_e'
                : pid === 'solaris'
                  ? 'solaris_e'
                  : pid === 'kaze'
                    ? 'kaze_e'
                    : pid === 'aether'
                      ? 'aether_e'
                      : pid === 'kensai'
                        ? 'kensai_e'
                        : 'vector_e';
            s.partnerAtkElapsed = 0;
            s.partnerAtkDuration = 0.72;
            s.partnerAtkWindupFrac = 0.25;
            s.partnerAtkActiveFired = false;
          } else if (s.partnerLmbCd <= 0 && bossD < (isRangedAlly ? 24 : 8.5)) {
            s.partnerComboStep = (s.partnerComboStep % 4) + 1;
            partnerAnimRef.current.comboStep = s.partnerComboStep;
            partnerAnimRef.current.shotHand = s.partnerComboStep;
            s.partnerLmbCd = s.partnerComboStep === 4 ? 1.15 : 0.62;
            s.partnerAtkAnimId =
              pid === 'titan'
                ? 'titan_lmb'
                : pid === 'solaris'
                  ? 'solaris_lmb'
                  : pid === 'kaze'
                    ? 'kaze_lmb'
                    : pid === 'aether'
                      ? 'aether_lmb'
                      : pid === 'kensai'
                        ? 'kensai_lmb'
                        : 'vector_lmb';
            s.partnerAtkElapsed = 0;
            s.partnerAtkDuration = 0.34;
            s.partnerAtkWindupFrac = 0.24;
            s.partnerAtkActiveFired = false;
          }
        }

        // Advance Partner's 3-Phase Attack State Machine
        if (s.partnerAtkAnimId !== 'none') {
          s.partnerAtkElapsed += dt;
          const pProg = Math.min(1, s.partnerAtkElapsed / Math.max(0.05, s.partnerAtkDuration));
          const pwf = s.partnerAtkWindupFrac;
          const pPhase = pProg < pwf ? 'windup' : pProg < 0.72 ? 'active' : 'recovery';
          partnerAnimRef.current.attackAnimId = s.partnerAtkAnimId;
          partnerAnimRef.current.attackPhase = pPhase;
          partnerAnimRef.current.attackProgress = pProg;
          partnerAnimRef.current.attackWindupFrac = pwf;

          if (pProg >= pwf && !s.partnerAtkActiveFired) {
            s.partnerAtkActiveFired = true;
            const col = HERO_MAP[pid].accentColor;
            const toBX = s.bossX - pPos.x;
            const toBY = s.bossY + 2.0 - (pPos.y + 1.5);
            const toBZ = s.bossZ - pPos.z;
            const toBLen = Math.hypot(toBX, toBY, toBZ) || 1;
            const aimX = toBX / toBLen;
            const aimY = toBY / toBLen;
            const aimZ = toBZ / toBLen;
            const isESkill = s.partnerAtkAnimId.endsWith('_e');

            if (isESkill) {
              // Partner Signature E Special (every 6s)!
              gameAudio.playSwordClash();
              spawnMultiRingShockwave(s.bossX, s.bossY + 1.8, s.bossZ, 9.5, col);
              if (pid === 'solaris') {
                pVel.set(aimX * 32, 4, aimZ * 32);
                spawnRing(pPos.x, pPos.y + 1.2, pPos.z, 6.5, '#34d399', 0.34, 0, s.partnerRotY);
              } else if (pid === 'kaze') {
                spawnDome(pPos.x, pPos.y + 1.2, pPos.z, 4.2, '#ffffff', 0.38);
                spawnProjectile(true, 'shard', pPos.x, pPos.y + 1.5, pPos.z, aimX * 56, aimY * 56, aimZ * 56, 0.55, 22, 14, 1.2, '#22d3ee');
              } else if (pid === 'aether') {
                spawnInwardSwirl(s.bossX, s.bossY + 2.0, s.bossZ, 10, '#38bdf8', 9.0);
                s.bossVy = Math.max(s.bossVy, 12);
              } else if (pid === 'kensai') {
                spawnSlash(s.bossX, s.bossY + 2.0, s.bossZ, 0, 0, 0, s.partnerRotY, 0, 0.78, 7.2, '#34d399', 0.32);
                spawnSlash(s.bossX, s.bossY + 2.0, s.bossZ, 0, 0, 0, s.partnerRotY, 0, -0.78, 7.2, '#10b981', 0.32);
              } else {
                spawnSparks(s.bossX, s.bossY + 2.0, s.bossZ, 12, col, 34, 2.8);
              }
              applyPlayerBlast(s.bossX, s.bossY + 1.8, s.bossZ, 9.5, 48, 22, col, 4);
            } else {
              // Partner Animated LMB Combo Strike!
              if (pid === 'solaris') {
                spawnProjectile(true, 'plasma', pPos.x + aimX * 1.4, pPos.y + 1.5, pPos.z + aimZ * 1.4, aimX * 58, aimY * 58, aimZ * 58, 0.6, 20, 10, 1.3, '#fef08a');
              } else if (pid === 'kaze') {
                spawnProjectile(true, 'shard', pPos.x + aimX * 1.4, pPos.y + 1.5, pPos.z + aimZ * 1.4, aimX * 58, aimY * 58, aimZ * 58, 0.48, 18, 10, 1.1, '#22d3ee');
                spawnSlash(pPos.x + aimX * 2.4, pPos.y + 1.4, pPos.z + aimZ * 2.4, aimX * 16, 0, aimZ * 16, s.partnerRotY, 0, 0.5, 4.4, '#22d3ee', 0.24);
              } else {
                const hx = pPos.x + aimX * 3.5;
                const hz = pPos.z + aimZ * 3.5;
                spawnSlash(hx, pPos.y + 1.4, hz, aimX * 14, 0, aimZ * 14, s.partnerRotY, 0, s.partnerComboStep % 2 === 0 ? -0.55 : 0.55, 5.2, col, 0.24);
                applyPlayerBlast(hx, pPos.y + 1.5, hz, 7.8, 22, 14, col, 2);
              }
            }
          }
          if (pProg >= 1) {
            s.partnerAtkAnimId = 'none';
            partnerAnimRef.current.attackAnimId = 'none';
            partnerAnimRef.current.attackPhase = 'none';
            partnerAnimRef.current.attackProgress = 0;
          }
        }

        partnerAnimRef.current.speed = Math.hypot(pVel.x, pVel.z);
        partnerAnimRef.current.grounded = s.partnerGrounded;
        partnerAnimRef.current.dashing = s.partnerDashTimer > 0;
        partnerAnimRef.current.hurtTimer = s.partnerHurtTimer;
        partnerAnimRef.current.whiteFlashTimer = s.partnerWhiteFlashTimer;
      }

      if (partnerGroupRef.current) {
        partnerGroupRef.current.visible = true;
        partnerGroupRef.current.position.copy(pPos);
        partnerGroupRef.current.rotation.y = s.partnerRotY;
      }
    } else {
      if (partnerGroupRef.current) partnerGroupRef.current.visible = false;
      if (partnerReviveRingRef.current) partnerReviveRingRef.current.visible = false;
    }

    // Update Kaze Blocky AI Holo-Decoys (flanking zigzag dash paths -> quick strike -> glowing orange-cyan energy smoke puff!)
    for (let i = 0; i < decoysRef.current.length; i++) {
      const dc = decoysRef.current[i];
      const grp = decoyRefs.current[i];
      if (!dc.active) {
        if (grp) grp.visible = false;
        continue;
      }
      dc.life -= dt;
      if (dc.life <= 0) {
        dc.active = false;
        if (grp) grp.visible = false;
        continue;
      }
      if (s.bossActive && s.bossHp > 0) {
        const dx = s.bossX - dc.x;
        const dz = s.bossZ - dc.z;
        const dist = Math.hypot(dx, dz) || 1;
        const nx = dx / dist;
        const nz = dz / dist;
        // Flanking zigzag lateral weave while closing in!
        const zig = dist > 5.0 ? Math.sin(nowSec * 9.5 + i * 2.1) * 0.52 : 0;
        const mvX = nx - nz * zig;
        const mvZ = nz + nx * zig;
        const mvLen = Math.hypot(mvX, mvZ) || 1;
        const cloneSpd = isAwakened ? 57 : 40.5;
        dc.x += (mvX / mvLen) * cloneSpd * dt;
        dc.z += (mvZ / mvLen) * cloneSpd * dt;
        dc.y = Math.max(
          getGroundHeight(dc.x, dc.z),
          THREE.MathUtils.lerp(dc.y, s.bossY, Math.min(1, dt * 6)),
        );
        dc.rotY = Math.atan2(mvX, mvZ) + Math.PI;
        if (dist < 3.4) {
          dc.active = false;
          if (grp) grp.visible = false;
          gameAudio.playIntroSmokeBurst();
          gameAudio.playMeleePunch();
          destruction.spawnDustCloud(dc.x, dc.y + 1.1, dc.z, 6, 1.7, '#f8fafc');
          spawnDome(dc.x, dc.y + 1.2, dc.z, 5.5, '#fb923c', 0.34);
          spawnRing(dc.x, dc.y + 0.8, dc.z, 8.5, '#22d3ee', 0.35);
          spawnSparks(dc.x, dc.y + 1.3, dc.z, 10, '#fb923c', 32, 2.8);
          applyPlayerBlast(dc.x, dc.y + 1.2, dc.z, 7.8, 68, 22, '#22d3ee', 7);
          continue;
        }
      }
      if (grp) {
        grp.visible = true;
        grp.position.set(dc.x, dc.y, dc.z);
        grp.rotation.y = dc.rotY;
      }
    }

    // Update Physics Parked Cars with Sleeping Physics (skip gravity/transform once settled!)
    for (let i = 0; i < carsRef.current.length; i++) {
      const c = carsRef.current[i];
      const grp = carRefs.current[i];
      if (c.launched && !c.isSleeping) {
        c.vy += getConfig('gravity') * dt;
        c.x += c.vx * dt;
        c.y += c.vy * dt;
        c.z += c.vz * dt;
        c.rotX += c.angX * dt;
        c.rotY += c.angY * dt;
        c.rotZ += c.angZ * dt;
        const floorY = Math.abs(Math.sin(c.rotZ)) > 0.6 ? 0.85 : 0;
        if (c.y <= floorY) {
          c.y = floorY;
          if (Math.abs(c.vy) > 6) {
            c.vy = -c.vy * 0.32;
            c.vx *= 0.65;
            c.vz *= 0.65;
            c.angX *= 0.55;
            c.angZ *= 0.55;
            destruction.spawnDustCloud(c.x, 0.4, c.z, 3, 1.1, '#64748b');
          } else {
            c.vy = 0;
            c.vx *= 0.78;
            c.vz *= 0.78;
            c.angX *= 0.7;
            c.angY *= 0.7;
            c.angZ *= 0.7;
            if (c.vx * c.vx + c.vy * c.vy + c.vz * c.vz < 0.01) {
              c.vx = c.vy = c.vz = 0;
              c.angX = c.angY = c.angZ = 0;
              c.isSleeping = true;
            }
          }
        }
        if (grp) {
          grp.visible = true;
          grp.position.set(c.x, c.y, c.z);
          grp.rotation.set(c.rotX, c.rotY, c.rotZ);
        }
      }
      if (c.wrecked) {
        c.smokeTick -= dt;
        if (c.smokeTick <= 0) {
          c.smokeTick = 0.34 + Math.random() * 0.22;
          destruction.spawnDustCloud(c.x, c.y + 1.1, c.z, 1, 1.15, '#1e293b');
          destruction.spawnEmbers(c.x, c.y + 0.9, c.z, 2, '#ff6b1a', 8);
        }
      }
    }

    // Update Breakable Plaza Streetlamps (tumble away + broken bases shoot crackling electric sparks!)
    const lampPolesM = breakLampPoleMeshRef.current;
    const lampBasesM = breakLampBaseMeshRef.current;
    if (lampPolesM && lampBasesM) {
      for (let i = 0; i < breakLampsRef.current.length; i++) {
        const lp = breakLampsRef.current[i];
        if (lp.broken) {
          if (!lp.settled) {
            lp.vy += getConfig('gravity') * dt;
            lp.x += lp.vx * dt;
            lp.y += lp.vy * dt;
            lp.z += lp.vz * dt;
            lp.rx += lp.avx * dt;
            lp.rz += lp.avz * dt;
            if (lp.y <= 0.35) {
              lp.y = 0.35;
              lp.rx = Math.PI / 2;
              if (Math.abs(lp.vy) > 4) {
                lp.vy = -lp.vy * 0.28;
                lp.vx *= 0.6;
                lp.vz *= 0.6;
              } else {
                lp.vy = 0;
                lp.vx *= 0.7;
                lp.vz *= 0.7;
                if (Math.hypot(lp.vx, lp.vz) < 0.35) lp.settled = true;
              }
            }
          }
          if (lp.sparkTimer > 0) {
            lp.sparkTimer -= dt;
            if (Math.random() < dt * 4.5) {
              destruction.spawnEmbers(lp.baseX, 0.45, lp.baseZ, 2, '#38bdf8', 11);
            }
          }
        }
        let rattleRx = lp.rx;
        let rattleRz = lp.rz;
        if (!lp.broken && lp.rattleTimer > 0) {
          lp.rattleTimer = Math.max(0, lp.rattleTimer - rawDt);
          const osc = Math.sin(nowSec * 42) * lp.rattleTimer * 0.16;
          rattleRx += osc;
          rattleRz += osc * 0.85;
        }
        _dummy.position.set(lp.x, lp.y, lp.z);
        _dummy.rotation.set(rattleRx, lp.ry, rattleRz);
        _dummy.scale.set(1, 1, 1);
        _dummy.updateMatrix();
        lampPolesM.setMatrixAt(i, _dummy.matrix);

        _dummy.position.set(lp.baseX, 0.24, lp.baseZ);
        _dummy.rotation.set(0, lp.ry, 0);
        _dummy.scale.set(1, 1, 1);
        _dummy.updateMatrix();
        lampBasesM.setMatrixAt(i, _dummy.matrix);
      }
      lampPolesM.instanceMatrix.needsUpdate = true;
      lampBasesM.instanceMatrix.needsUpdate = true;
    }

    // Update Breakable Concrete Road Barriers
    const barM = barrierMeshRef.current;
    if (barM) {
      for (let i = 0; i < barriersRef.current.length; i++) {
        const br = barriersRef.current[i];
        if (br.launched && !br.settled) {
          br.vy += getConfig('gravity') * dt;
          br.x += br.vx * dt;
          br.y += br.vy * dt;
          br.z += br.vz * dt;
          br.rx += br.avx * dt;
          br.ry += br.avy * dt;
          br.rz += br.avz * dt;
          if (br.y <= 0.55) {
            br.y = 0.55;
            if (Math.abs(br.vy) > 4) {
              br.vy = -br.vy * 0.28;
              br.vx *= 0.62;
              br.vz *= 0.62;
            } else {
              br.vy = 0;
              br.vx *= 0.72;
              br.vz *= 0.72;
              if (Math.hypot(br.vx, br.vz) < 0.35) br.settled = true;
            }
          }
        }
        _dummy.position.set(br.x, br.y, br.z);
        _dummy.rotation.set(br.rx, br.ry, br.rz);
        _dummy.scale.set(1, 1, 1);
        _dummy.updateMatrix();
        barM.setMatrixAt(i, _dummy.matrix);
      }
      barM.instanceMatrix.needsUpdate = true;
    }

    // Update Breakable Red Fire Hydrants (15-second pressurized white-blue water geyser!)
    const hyTopM = hydrantTopMeshRef.current;
    const hyBaseM = hydrantBaseMeshRef.current;
    if (hyTopM && hyBaseM) {
      for (let i = 0; i < hydrantsRef.current.length; i++) {
        const hy = hydrantsRef.current[i];
        if (hy.broken) {
          if (hy.topY > 0.28 || hy.vy > 0) {
            hy.vy += getConfig('gravity') * dt;
            hy.topX += hy.vx * dt;
            hy.topY += hy.vy * dt;
            hy.topZ += hy.vz * dt;
            hy.rx += 9 * dt;
            hy.rz += 7 * dt;
            if (hy.topY <= 0.28) {
              hy.topY = 0.28;
              hy.vy = 0;
              hy.vx *= 0.65;
              hy.vz *= 0.65;
            }
          }
          if (hy.geyserTimer > 0) {
            hy.geyserTimer -= dt;
            if (Math.random() < dt * 28) {
              destruction.spawnWaterJet(hy.baseX, hy.baseZ, 2);
            }
          }
        }
        _dummy.position.set(hy.topX, hy.topY, hy.topZ);
        _dummy.rotation.set(hy.rx, 0, hy.rz);
        _dummy.scale.set(1, 1, 1);
        _dummy.updateMatrix();
        hyTopM.setMatrixAt(i, _dummy.matrix);

        _dummy.position.set(hy.baseX, 0.2, hy.baseZ);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.set(1, 1, 1);
        _dummy.updateMatrix();
        hyBaseM.setMatrixAt(i, _dummy.matrix);
      }
      hyTopM.instanceMatrix.needsUpdate = true;
      hyBaseM.instanceMatrix.needsUpdate = true;
    }

    // Update 6 Explosive Red-and-Silver Fuel Tanker Trucks (1.5s warning burn -> MASSIVE mushroom explosion!)
    for (let i = 0; i < tankersRef.current.length; i++) {
      const tk = tankersRef.current[i];
      const grp = tankerRefs.current[i];
      if (tk.state === 'exploded') {
        if (grp) grp.visible = false;
        continue;
      }
      if (grp) {
        grp.visible = true;
        grp.position.set(tk.x, 0, tk.z);
        grp.rotation.y = tk.rotY;
      }
      if (tk.state === 'burning') {
        tk.burnTimer -= dt;
        if (Math.random() < dt * 16) {
          destruction.spawnEmbers(tk.x, 2.5, tk.z, 3, '#ff6b1a', 18);
          destruction.spawnDustCloud(tk.x, 2.8, tk.z, 1, 1.4, '#1e293b');
        }
        if (tk.burnTimer <= 0) {
          tk.state = 'exploded';
          if (grp) grp.visible = false;
          // MASSIVE Fiery Mushroom Plume + Huge Permanent Crater + Heavy Boss Blast Damage!
          triggerDirectionalShake(1.45, 0, 1.0);
          s.impactFlash = 0.9;
          s.hitstop = 0.055;
          gameAudio.playCraterRumble(1.5);
          gameAudio.playChiptuneExplosion();
          triggerImpactLight(tk.x, 5.0, tk.z, '#ff6b1a', 0.65);
          destruction.spawnRoadCrater(tk.x, tk.z, 11.5, 'fieryCrater', 20, true);
          fireManager.spawnFire(tk.x, 0.3, tk.z, 2.7);
          // Rising mushroom stem & cap clouds!
          destruction.spawnDustCloud(tk.x, 2.5, tk.z, 12, 2.6, '#f97316');
          destruction.spawnDustCloud(tk.x, 8.5, tk.z, 14, 3.6, '#1e293b');
          destruction.spawnEmbers(tk.x, 4.0, tk.z, 30, '#fef08a', 36);
          spawnDome(tk.x, 2.5, tk.z, 18, '#f97316', 0.6);
          spawnRing(tk.x, 0.8, tk.z, 30, '#fef08a', 0.72);
          impactText.spawn('BOOM!', tk.x, 6.5, tk.z, 6.5);
          applyPlayerBlast(tk.x, 2.0, tk.z, 24, 240, 58, '#f97316', 18);
        }
      }
    }

    const crateMesh = crateMeshRef.current;
    if (crateMesh) {
      let cratesDirty = false;
      for (let i = 0; i < cratesRef.current.length; i++) {
        const cr = cratesRef.current[i];
        if (!cr.active) {
          if (cr.matrixDirty) {
            cr.matrixDirty = false;
            _dummy.position.set(0, -999, 0);
            _dummy.scale.set(0, 0, 0);
            _dummy.updateMatrix();
            crateMesh.setMatrixAt(i, _dummy.matrix);
            cratesDirty = true;
          }
          continue;
        }
        if (cr.launched && !cr.isSleeping) {
          cr.vy += getConfig('gravity') * dt;
          cr.x += cr.vx * dt;
          cr.y += cr.vy * dt;
          cr.z += cr.vz * dt;
          cr.rotX += 5 * dt;
          if (cr.y <= 0.72) {
            cr.y = 0.72;
            cr.vy = 0;
            cr.vx *= 0.75;
            cr.vz *= 0.75;
            if (cr.vx * cr.vx + cr.vy * cr.vy + cr.vz * cr.vz < 0.01) {
              cr.vx = cr.vy = cr.vz = 0;
              cr.isSleeping = true;
            }
          }
          cr.matrixDirty = true;
        }
        if (cr.matrixDirty) {
          if (cr.isSleeping) cr.matrixDirty = false;
          _dummy.position.set(cr.x, cr.y, cr.z);
          _dummy.rotation.set(cr.rotX, cr.rotY, cr.rotZ);
          _dummy.scale.set(1, 1, 1);
          _dummy.updateMatrix();
          crateMesh.setMatrixAt(i, _dummy.matrix);
          _color.set(cr.color);
          crateMesh.setColorAt(i, _color);
          cratesDirty = true;
        }
      }
      if (cratesDirty) {
        crateMesh.instanceMatrix.needsUpdate = true;
        if (crateMesh.instanceColor) crateMesh.instanceColor.needsUpdate = true;
      }
    }

    // Update Projectiles (+ Kaze 4-blade rotating cyan vortex tracking!)
    let activeKazeVortex: ProjectileSlot | null = null;
    const projMesh = projMeshRef.current;
    if (projMesh) {
      for (let i = 0; i < projsRef.current.length; i++) {
        const pr = projsRef.current[i];
        if (!pr.active) {
          _dummy.position.set(0, -999, 0);
          _dummy.scale.set(0.001, 0.001, 0.001);
          _dummy.updateMatrix();
          projMesh.setMatrixAt(i, _dummy.matrix);
          continue;
        }
        pr.life -= dt;
        if (pr.pausedTimer > 0) {
          // AETHER-SIX ZERO-POINT BARRIER: Projectile frozen mid-air 3u away for 0.6s before dropping harmlessly!
          pr.pausedTimer -= dt;
          if (pr.pausedTimer <= 0) {
            pr.dropped = true;
            pr.vx *= 0.05;
            pr.vy = -6;
            pr.vz *= 0.05;
            pr.color = '#7dd3fc';
            pr.life = Math.min(pr.life, 0.55);
          }
        } else if (pr.dropped) {
          pr.vy += getConfig('gravity') * dt;
          pr.x += pr.vx * dt;
          pr.y += pr.vy * dt;
          pr.z += pr.vz * dt;
        } else {
          pr.x += pr.vx * dt;
          pr.y += pr.vy * dt;
          pr.z += pr.vz * dt;
        }
        // KAZE Q (Tempest Vortex): Rotating 4-blade cyan vortex pulls villains, parked cars & loose rubble rapidly inward!
        if (pr.kind === 'vortex') {
          activeKazeVortex = pr;
          pr.radius = Math.min(5.0, pr.radius + dt * 1.5);
          destruction.pullRubbleInward(pr.x, pr.z, 28, dt * 1.4);
          for (let vi = 0; vi < MAX_VILLAINS; vi++) {
            const v = villainsRef.current[vi];
            if (!v.active || v.hp <= 0) continue;
            const pdx = pr.x - v.x;
            const pdz = pr.z - v.z;
            const pd = Math.hypot(pdx, pdz);
            if (pd > 0.5 && pd < 26) {
              v.vx += (pdx / pd) * 48 * dt;
              v.vz += (pdz / pd) * 48 * dt;
            }
          }
          // Pull nearby parked cars inward along swirling wind trails!
          for (let ci = 0; ci < carsRef.current.length; ci++) {
            const c = carsRef.current[ci];
            const cdx = pr.x - c.x;
            const cdz = pr.z - c.z;
            const cd2 = cdx * cdx + cdz * cdz;
            if (cd2 > 1 && cd2 < 24 * 24) {
              const cd = Math.sqrt(cd2);
              c.launched = true;
              c.isSleeping = false;
              c.vx += (cdx / cd) * 38 * dt;
              c.vz += (cdz / cd) * 38 * dt;
              c.vy = Math.max(c.vy, 5);
              c.angY = 6;
            }
          }
          if (Math.random() < dt * 14) {
            const yaw = Math.atan2(pr.vx, pr.vz);
            destruction.spawnScorchTrench(pr.x, pr.z, yaw, 3.8, 6.5, 'windGouge');
            spawnSparks(pr.x, pr.y, pr.z, 3, '#67e8f9', 30, 2.8);
          }
        } else if (pr.kind === 'violetSphere') {
          // AETHER-SIX Q (Prism Convergence): Giant 6-unit (9u Awakened) violet sphere illuminates skyscrapers, carves glowing violet trench & collapses buildings!
          triggerImpactLight(pr.x, pr.y + 1.5, pr.z, '#a855f7', 0.16);
          if (Math.random() < dt * 16) {
            const yaw = Math.atan2(pr.vx, pr.vz);
            destruction.spawnScorchTrench(pr.x, pr.z, yaw, pr.radius * 1.9, 10.5, 'violetTrail');
            spawnSparks(pr.x, pr.y, pr.z, 4, '#c084fc', 30, 3.2);
            destruction.spawnDustCloud(pr.x, 0.6, pr.z, 2, 2.2, '#3b0764');
          }
          s.lastHitWasQ = true;
          applyPlayerBlast(pr.x, pr.y, pr.z, pr.radius + 3.6, 175 * dt, 46, '#c084fc', 0, true);
          s.lastHitWasQ = false;
        } else if (pr.kind === 'emeraldDragon') {
          // KENSAI Q (Emerald Wyrm Surge): Spiraling emerald-black wave illuminates skyscrapers via pooled emerald PointLight, collapses damaged tiers & carves permanent glowing trench!
          triggerImpactLight(pr.x, pr.y + 1.6, pr.z, '#00ff88', 0.16);
          if (Math.random() < dt * 18) {
            const yaw = Math.atan2(pr.vx, pr.vz);
            destruction.spawnScorchTrench(pr.x, pr.z, yaw, 5.8, 10.5, 'emeraldTrail');
            spawnRing(pr.x, pr.y, pr.z, pr.radius * 2.4, '#00ff88', 0.28, 0, yaw);
            destruction.spawnEmbers(pr.x, pr.y, pr.z, 5, '#991b1b', 28);
            spawnSparks(pr.x, pr.y, pr.z, 5, '#00ff88', 34, 3.4);
          }
          s.lastHitWasQ = true;
          applyPlayerBlast(pr.x, pr.y, pr.z, pr.radius + 3.8, 180 * dt, 48, '#00ff88', 0, true);
          s.lastHitWasQ = false;
        } else if (pr.kind === 'emeraldWave') {
          // KENSAI RMB: Curved neon-green wind-arc wave lights up wet puddles, knocks back props & staggers grounded/airborne villains!
          if (Math.random() < dt * 12) {
            triggerImpactLight(pr.x, pr.y + 0.8, pr.z, '#00ff88', 0.12);
            spawnSparks(pr.x, pr.y, pr.z, 2, '#34d399', 22, 2.0);
          }
        } else if (pr.kind === 'samuraiWave') {
          if (pr.y < 4.0 && Math.random() < dt * 12) {
            triggerImpactLight(pr.x, Math.max(1.2, pr.y), pr.z, '#ff1e4d', 0.12);
            const yaw = Math.atan2(pr.vx, pr.vz);
            destruction.spawnScorchTrench(pr.x, pr.z, yaw, 1.4, 7.5, 'samuraiCut');
          } else if (pr.y >= 4.0 && Math.random() < dt * 12) {
            spawnSparks(pr.x, pr.y, pr.z, 2, '#ff1e4d', 18, 2.2);
          }
        } else if (pr.kind === 'batonThrow') {
          // KAIRO ANTI-AIR: Overcharged Baton Boomerang! Flies upward along fast 3D arc -> curves smoothly back into KAIRO's hand!
          const ownerV = pr.ownerVillainIdx >= 0 ? villainsRef.current[pr.ownerVillainIdx] : null;
          if (pr.pausedTimer <= 0 && !pr.dropped) {
            if (!pr.returning && pr.life <= pr.maxLife * 0.56) {
              pr.returning = true;
            }
            if (pr.returning && ownerV && ownerV.active && ownerV.hp > 0) {
              const rx = ownerV.x - pr.x;
              const ry = ownerV.y + 2.1 - pr.y;
              const rz = ownerV.z - pr.z;
              const rDist = Math.hypot(rx, ry, rz) || 1;
              if (rDist < 2.4) {
                ownerV.batonInFlight = false;
                pr.life = 0; // Caught cleanly back into KAIRO's hand!
              } else {
                const retSpd = 52;
                pr.vx = THREE.MathUtils.lerp(pr.vx, (rx / rDist) * retSpd, Math.min(1, dt * 8.5));
                pr.vy = THREE.MathUtils.lerp(pr.vy, (ry / rDist) * retSpd, Math.min(1, dt * 8.5));
                pr.vz = THREE.MathUtils.lerp(pr.vz, (rz / rDist) * retSpd, Math.min(1, dt * 8.5));
              }
            }
          }
          if (Math.random() < dt * 22) {
            spawnSparks(pr.x, pr.y, pr.z, 2, '#ff1e3c', 18, 2.0);
          }
        } else if (pr.kind === 'voidStormSphere') {
          // VEXUS ANTI-AIR: Crackling mid-air violet storm sphere (0.65s glowing converge warning before detonation!)
          if (Math.random() < dt * 20) {
            spawnSparks(pr.x, pr.y, pr.z, 2, '#e879f9', 24, 2.4);
          }
        } else if (pr.kind === 'voidOrb') {
          // VEXUS Void Barrage Orbs: Smooth curving 3D homing arcs toward player's true 3D coordinates!
          if (!pr.fromPlayer && pr.pausedTimer <= 0 && !pr.dropped) {
            const tx = s.pos.x - pr.x;
            const ty = s.pos.y + 1.3 - pr.y;
            const tz = s.pos.z - pr.z;
            const tl = Math.hypot(tx, ty, tz) || 1;
            const spd = 29;
            pr.vx = THREE.MathUtils.lerp(pr.vx, (tx / tl) * spd, Math.min(1, dt * 2.6));
            pr.vy = THREE.MathUtils.lerp(pr.vy, (ty / tl) * spd, Math.min(1, dt * 2.6));
            pr.vz = THREE.MathUtils.lerp(pr.vz, (tz / tl) * spd, Math.min(1, dt * 2.6));
          }
          if (Math.random() < dt * 14) {
            spawnBurst(pr.x, pr.y, pr.z, 2, '#3b0764', 1, 4, 0.34, 0);
            spawnSparks(pr.x, pr.y, pr.z, 1, '#f0abfc', 14, 1.6);
          }
        } else if (pr.kind === 'voidMeteor') {
          // VEXUS Cosmic Meteor Volley: Glowing violet-rimmed rock meteor dropping straight downward!
          if (Math.random() < dt * 20) {
            destruction.spawnEmbers(pr.x, pr.y, pr.z, 3, '#d946ef', 18);
            destruction.spawnDustCloud(pr.x, pr.y, pr.z, 1, 1.25, '#1e1b4b');
          }
        }

        let expired = pr.life <= 0 || pr.y <= 0.1;
        // Check building wall collision with squared-distance 90u cull!
        if (!expired) {
          const projCullSq = 90 * 90;
          for (let bIdx = 0; bIdx < CITY_LAYOUT.buildings.length; bIdx++) {
            const b = CITY_LAYOUT.buildings[bIdx];
            const bdx = pr.x - b.x;
            const bdz = pr.z - b.z;
            if (bdx * bdx + bdz * bdz > projCullSq) continue;
            const effH = getEffectiveBuildingHeight(bIdx);
            if (
              pr.x > b.minX &&
              pr.x < b.maxX &&
              pr.z > b.minZ &&
              pr.z < b.maxZ &&
              pr.y < effH
            ) {
              expired = true;
              const dL = Math.abs(pr.x - b.minX);
              const dR = Math.abs(b.maxX - pr.x);
              const dF = Math.abs(pr.z - b.minZ);
              const dB = Math.abs(b.maxZ - pr.z);
              const m = Math.min(dL, dR, dF, dB);
              const nx = m === dL ? -1 : m === dR ? 1 : 0;
              const nz = m === dF ? -1 : m === dB ? 1 : 0;
              const heavyProj =
                pr.kind === 'vortex' ||
                pr.kind === 'violetSphere' ||
                pr.kind === 'emeraldDragon';
              applyBuildingDamage(
                bIdx,
                pr.kind === 'violetSphere' || pr.kind === 'emeraldDragon' ? 120 : heavyProj ? 75 : 22,
                nx < 0 ? b.minX : nx > 0 ? b.maxX : pr.x,
                pr.y,
                nz < 0 ? b.minZ : nz > 0 ? b.maxZ : pr.z,
                nx,
                nz,
                heavyProj ? 6.4 : 3.4,
              );
              break;
            }
          }
        }
        if (!expired) {
          if (pr.fromPlayer) {
            if (pr.kind !== 'violetSphere' && pr.kind !== 'emeraldDragon') {
              for (let vi = 0; vi < MAX_VILLAINS; vi++) {
                const v = villainsRef.current[vi];
                if (
                  v.active &&
                  v.hp > 0 &&
                  Math.hypot(pr.x - v.x, pr.y - (v.y + 2.2), pr.z - v.z) <
                    pr.radius + 2.6
                ) {
                  expired = true;
                  break;
                }
              }
            }
          } else if (!pr.dropped) {
            const hitDist = Math.hypot(
              pr.x - s.pos.x,
              pr.y - (s.pos.y + 1.2),
              pr.z - s.pos.z,
            );
            // AETHER-SIX PASSIVE (ZERO-POINT BARRIER): While blocking/dodging, pause incoming boss orbs mid-air 3u away for 0.6s!
            if (
              s.heroId === 'aether' &&
              pr.pausedTimer <= 0 &&
              (s.isBlocking || s.dashIFrames > 0 || s.stasisDomeTimer > 0) &&
              hitDist <= 4.3 &&
              hitDist >= 1.5
            ) {
              pr.pausedTimer = 0.6;
              const dNorm = hitDist || 1;
              pr.x = s.pos.x + ((pr.x - s.pos.x) / dNorm) * 3.0;
              pr.z = s.pos.z + ((pr.z - s.pos.z) / dNorm) * 3.0;
              s.stasisDomeTimer = Math.max(s.stasisDomeTimer, 0.7);
              gameAudio.playStasisBarrier();
              spawnRing(pr.x, pr.y, pr.z, 2.8, '#7dd3fc', 0.45, 0, s.rotY);
              pushDamageNumber(pr.x, pr.y + 0.8, pr.z, 0, '#7dd3fc', 'STASIS!');
              continue;
            }
            if (hitDist < pr.radius + 1.0 && pr.pausedTimer <= 0) {
              // KENSAI PASSIVE ("IRON PARRY COUNTER"): Deflect incoming non-ultimate projectile within 0.25s of Block (F) or Dodge (Shift) -> 0 damage + instant E cooldown reset!
              if (
                s.heroId === 'kensai' &&
                pr.kind !== 'voidMeteor' &&
                ((s.isBlocking && nowSec - s.blockStartTime <= 0.25) ||
                  nowSec - s.dashStartTime <= 0.25)
              ) {
                pr.active = false;
                s.cdSkill = 0;
                s.damageIFrames = 0.55;
                s.eyeGlintTimer = 0.35;
                s.energy = Math.min(100, s.energy + 20);
                gameAudio.playParryClang();
                triggerImpactLight(s.pos.x, s.pos.y + 1.5, s.pos.z, '#00ff88', 0.32);
                spawnSparks(pr.x, pr.y, pr.z, 18, '#fef08a', 42, 3.4);
                spawnSparks(pr.x, pr.y, pr.z, 12, '#00ff88', 44, 3.4);
                spawnRing(s.pos.x, s.pos.y + 1.3, s.pos.z, 8.5, '#00ff88', 0.34, 0, s.rotY);
                impactText.spawn('CLANG!', s.pos.x, s.pos.y + 2.2, s.pos.z, 5.0);
                pushDamageNumber(s.pos.x, s.pos.y + 2.5, s.pos.z, 0, '#00ff88', 'IRON PARRY! [E] RESET!');
                continue;
              }
              // VECTOR PASSIVE ("ELASTIC REBOUND"): Bright concentric ripple ring on torso + springy boing!
              if (s.heroId === 'vector' && pr.kind !== 'voidMeteor') {
                pr.fromPlayer = true;
                pr.vx = -pr.vx * 1.15;
                pr.vy = Math.abs(pr.vy) + 4;
                pr.vz = -pr.vz * 1.15;
                pr.color = '#fb7185';
                pr.life = 1.6;
                gameAudio.playRubberBounce();
                spawnRing(s.pos.x, s.pos.y + 1.3, s.pos.z, 4.8, '#fb7185', 0.28, 0, s.rotY);
                spawnRing(s.pos.x, s.pos.y + 1.3, s.pos.z, 3.0, '#ffffff', 0.22, 0, s.rotY);
                damagePlayer(pr.damage * 0.5, 0, 2, 0, nowSec);
                pushDamageNumber(s.pos.x, s.pos.y + 2.0, s.pos.z, 0, '#fb7185', 'ELASTIC REBOUND!');
                continue;
              }
              if (pr.kind === 'batonThrow') {
                // Overcharged Baton Boomerang hits once mid-air and curves smoothly back into KAIRO's hand!
                if (!pr.hitPlayerOnce) {
                  pr.hitPlayerOnce = true;
                  pr.returning = true;
                  damagePlayer(
                    pr.damage,
                    pr.vx * 0.44,
                    9,
                    pr.vz * 0.44,
                    nowSec,
                    pr.ownerVillainIdx >= 0 ? pr.ownerVillainIdx : s.primaryVillainIdx,
                    'OVERCHARGED BATON BOOMERANG',
                  );
                  spawnRing(pr.x, pr.y, pr.z, 5.6, '#ff1e3c', 0.3);
                  spawnSparks(pr.x, pr.y, pr.z, 14, '#ff1e3c', 32, 2.8);
                  spawnBurst(pr.x, pr.y, pr.z, 8, '#ff1e3c', 4, 12, 0.3);
                }
                continue;
              }
              expired = true;
              const projMoveName =
                pr.kind === 'samuraiWave'
                  ? 'CRIMSON CRESCENT'
                  : pr.kind === 'voidStormSphere'
                    ? 'VOID STORM SPHERE'
                    : pr.kind === 'voidMeteor'
                      ? 'COSMIC METEOR VOLLEY'
                      : 'VOID ENERGY ORB';
              damagePlayer(pr.damage, pr.vx * 0.25, 6, pr.vz * 0.25, nowSec, s.primaryVillainIdx, projMoveName);
              if (pr.kind === 'voidStormSphere') {
                spawnRing(pr.x, pr.y, pr.z, 5.2, pr.color, 0.3);
                spawnSparks(pr.x, pr.y, pr.z, 12, pr.color, 30, 2.6);
              }
              spawnBurst(pr.x, pr.y, pr.z, 8, pr.color, 4, 12, 0.3);
            } else if (
              s.partnerActive &&
              !s.partnerDowned &&
              pr.pausedTimer <= 0 &&
              Math.hypot(
                pr.x - s.partnerPos.x,
                pr.y - (s.partnerPos.y + 1.2),
                pr.z - s.partnerPos.z,
              ) <
                pr.radius + 1.0
            ) {
              expired = true;
              damagePartner(pr.damage, pr.vx * 0.2, 5, pr.vz * 0.2);
              spawnBurst(pr.x, pr.y, pr.z, 6, pr.color, 4, 10, 0.28);
            }
            if (pr.kind === 'voidMeteor' && pr.y <= getGroundHeight(pr.x, pr.z) + 0.45) {
              expired = true;
              const mfy = getGroundHeight(pr.x, pr.z);
              destruction.spawnRoadCrater(pr.x, pr.z, 5.6, 'voidCrater', 12, true);
              destruction.spawnFlyingRubble(pr.x, mfy + 0.6, pr.z, 8, 22);
              spawnRing(pr.x, mfy + 0.35, pr.z, 9.5, '#c084fc', 0.42);
              triggerImpactLight(pr.x, mfy + 2.2, pr.z, '#d946ef', 0.45);
              gameAudio.playCraterRumble(0.95);
              if (Math.hypot(s.pos.x - pr.x, s.pos.z - pr.z) < 5.5 && s.pos.y < mfy + 4.5) {
                damagePlayer(pr.damage, 0, 10, 0, nowSec, s.primaryVillainIdx, 'COSMIC METEOR VOLLEY');
              }
              if (Math.hypot(s.partnerPos.x - pr.x, s.partnerPos.z - pr.z) < 5.5 && s.partnerPos.y < mfy + 4.5) {
                damagePartner(pr.damage, 0, 8, 0);
              }
            }
          }
        }

        if (expired) {
          pr.active = false;
          if (pr.fromPlayer) {
            if (pr.kind === 'vortex') {
              triggerDirectionalShake(1.25, 0.3, 1.0);
              s.impactFlash = 0.85;
              s.hitstop = 0.055;
              gameAudio.playCraterRumble(1.3);
              gameAudio.playChiptuneExplosion();
              // 1.8x Giant Permanent Crater + thick swirling concrete dust dome!
              destruction.spawnRoadCrater(pr.x, pr.z, 9.2, 'crater', 18, true);
              destruction.spawnDustCloud(pr.x, 1.4, pr.z, 16, 2.8, '#cbd5e1');
              s.chromaticFlash = 0.09;
              spawnMultiRingShockwave(pr.x, Math.max(1, pr.y), pr.z, 24, '#22d3ee');
              s.lastHitWasQ = true;
              applyPlayerBlast(pr.x, pr.y, pr.z, 22, pr.damage, pr.knockback, '#22d3ee', 0);
              s.lastHitWasQ = false;
            } else if (pr.kind === 'crimsonRepulse') {
              // AETHER-SIX RMB: Crimson Repulse burst -> expanding scarlet shockwave rings, 75ms hit-stop, heavy directional recoil & building-breaching knockback!
              triggerDirectionalShake(1.05, 0.25, 0.95, pr.x, pr.z, _vForward.x, _vForward.z);
              s.chromaticFlash = 0.09;
              gameAudio.playDramaticBassDrop();
              gameAudio.playCraterRumble(1.0);
              gameAudio.playChiptuneExplosion();
              triggerImpactLight(pr.x, pr.y + 1.5, pr.z, '#ff2a4b', 0.42);
              destruction.spawnRoadCrater(pr.x, pr.z, 5.8, 'fieryCrater', 12);
              spawnMultiRingShockwave(pr.x, Math.max(0.8, pr.y), pr.z, 15, '#ff2a4b');
              impactText.spawn('BOOM!', pr.x, Math.max(2.2, pr.y + 1.5), pr.z, 5.4);
              if (applyPlayerBlast(pr.x, pr.y, pr.z, 12.0, pr.damage, pr.knockback, '#ff2a4b', 12, true, true)) {
                triggerImpactFrame(0.055, false, 0.075);
              }
            } else if (pr.kind === 'violetSphere') {
              // AETHER-SIX Q: Final Violet Convergence detonation!
              triggerDirectionalShake(1.4, 0.35, 1.0);
              s.impactFlash = 0.9;
              s.chromaticFlash = 0.09;
              gameAudio.playDramaticBassDrop();
              gameAudio.playCraterRumble(1.4);
              destruction.spawnRoadCrater(pr.x, pr.z, 10.5, 'voidCrater', 18, true);
              spawnMultiRingShockwave(pr.x, Math.max(1.2, pr.y), pr.z, 26, '#c084fc');
              impactText.spawn('BOOM!', pr.x, Math.max(3.0, pr.y + 2.0), pr.z, 6.4);
              s.lastHitWasQ = true;
              applyPlayerBlast(pr.x, pr.y, pr.z, 20, pr.damage, pr.knockback, '#c084fc', 0);
              s.lastHitWasQ = false;
            } else if (pr.kind === 'emeraldWave') {
              // KENSAI RMB: Curved neon-green wind-arc wave stagger & knockback burst!
              gameAudio.playSwordClash();
              spawnRing(pr.x, Math.max(0.8, pr.y), pr.z, 6.8, '#34d399', 0.28);
              spawnSparks(pr.x, pr.y, pr.z, 10, '#6ee7b7', 30, 2.6);
              if (applyPlayerBlast(pr.x, pr.y, pr.z, 6.2, pr.damage, pr.knockback, '#10b981', 6)) {
                s.bossStunTimer = Math.max(s.bossStunTimer, 0.4);
              }
            } else if (pr.kind === 'emeraldDragon') {
              // KENSAI Q: Final Emerald Wyrm Surge detonation!
              triggerDirectionalShake(1.4, 0.35, 1.0);
              s.impactFlash = 0.9;
              s.chromaticFlash = 0.09;
              gameAudio.playEmeraldWaveRoar();
              gameAudio.playCraterRumble(1.4);
              destruction.spawnRoadCrater(pr.x, pr.z, 10.5, 'crater', 18, true);
              spawnMultiRingShockwave(pr.x, Math.max(1.2, pr.y), pr.z, 28, '#10b981');
              impactText.spawn('SLASH!', pr.x, Math.max(3.0, pr.y + 2.0), pr.z, 6.5);
              s.lastHitWasQ = true;
              applyPlayerBlast(pr.x, pr.y, pr.z, 21, pr.damage, pr.knockback, '#10b981', 0);
              s.lastHitWasQ = false;
            } else {
              const hitPl = applyPlayerBlast(pr.x, pr.y, pr.z, 4.4, pr.damage, pr.knockback, pr.color, 5);
              if (hitPl && pr.kind === 'plasma') {
                // Crisp 25ms hit-stop feel on SOLARIS Plasma Bolts!
                s.hitstop = Math.max(s.hitstop, 0.025);
              } else if (hitPl && pr.kind === 'shard') {
                // KAZE Hit 3 Cyan Plasma Shards spark brightly & stagger villains!
                s.bossStunTimer = Math.max(s.bossStunTimer, 0.35);
                spawnSparks(pr.x, pr.y, pr.z, 8, '#67e8f9', 34, 2.6);
              }
              destruction.spawnEmbers(pr.x, pr.y, pr.z, 6, pr.color, 18);
              spawnRing(pr.x, pr.y, pr.z, 3.2, pr.color, 0.2);
            }
          } else if (pr.kind === 'voidStormSphere') {
            // Crackling mid-air violet storm sphere 0.65s converge detonation!
            triggerImpactLight(pr.x, pr.y, pr.z, '#d946ef', 0.35);
            spawnRing(pr.x, pr.y, pr.z, 6.2, '#d946ef', 0.36);
            spawnDome(pr.x, pr.y, pr.z, 4.4, '#a855f7', 0.28);
            spawnSparks(pr.x, pr.y, pr.z, 14, '#f0abfc', 30, 2.6);
            gameAudio.playLightningStrike();
            if (!pr.dropped && Math.hypot(s.pos.x - pr.x, s.pos.y + 1.2 - pr.y, s.pos.z - pr.z) <= 4.6) {
              damagePlayer(pr.damage, 0, 6, 0, nowSec, s.primaryVillainIdx, 'AERIAL STORM SPHERE');
            }
          } else if (pr.kind === 'batonThrow') {
            if (pr.ownerVillainIdx >= 0 && villainsRef.current[pr.ownerVillainIdx]) {
              villainsRef.current[pr.ownerVillainIdx].batonInFlight = false;
            }
            spawnSparks(pr.x, Math.max(0.3, pr.y), pr.z, 8, '#ff1e3c', 22, 2.0);
          }
          _dummy.position.set(0, -999, 0);
          _dummy.scale.set(0.001, 0.001, 0.001);
          _dummy.updateMatrix();
          projMesh.setMatrixAt(i, _dummy.matrix);
          continue;
        }

        _dummy.position.set(pr.x, pr.y, pr.z);
        if (pr.kind === 'samuraiWave' || pr.kind === 'emeraldWave') {
          const horizSpd = Math.hypot(pr.vx, pr.vz) || 1;
          const wavePitch = -Math.atan2(pr.vy, horizSpd);
          _dummy.rotation.set(wavePitch, Math.atan2(pr.vx, pr.vz), 0);
          _dummy.scale.set(pr.radius * 2.4, 0.28, pr.radius * 0.85);
        } else if (pr.kind === 'batonThrow') {
          // Rapidly spinning glowing red plasma baton!
          _dummy.rotation.set(nowSec * 24, Math.atan2(pr.vx, pr.vz), nowSec * 16);
          _dummy.scale.set(0.32, 2.35, 0.32);
        } else if (pr.kind === 'voidStormSphere') {
          // 0.65s converging crackling mid-air violet storm sphere!
          const conv = THREE.MathUtils.clamp(pr.life / Math.max(0.1, pr.maxLife), 0.2, 1.2);
          const sp = pr.radius * (0.55 + conv * 0.72 + Math.sin(nowSec * 32 + i) * 0.16);
          _dummy.rotation.set(nowSec * 8, nowSec * 11, nowSec * 6);
          _dummy.scale.set(sp, sp, sp);
        } else if (pr.kind === 'emeraldDragon') {
          _dummy.rotation.set(nowSec * 9, Math.atan2(pr.vx, pr.vz), nowSec * 12);
          _dummy.scale.set(pr.radius * 1.4, pr.radius * 1.15, pr.radius * 2.1);
        } else {
          _dummy.rotation.set(nowSec * 9, nowSec * 12, 0);
          _dummy.scale.set(pr.radius, pr.radius, pr.radius);
        }
        _dummy.updateMatrix();
        projMesh.setMatrixAt(i, _dummy.matrix);
        _color.set(pr.color);
        projMesh.setColorAt(i, _color);
      }
      projMesh.instanceMatrix.needsUpdate = true;
      if (projMesh.instanceColor) projMesh.instanceColor.needsUpdate = true;
    }
    if (kazeVortexBladeRef.current) {
      if (activeKazeVortex) {
        kazeVortexBladeRef.current.visible = true;
        kazeVortexBladeRef.current.position.set(
          activeKazeVortex.x,
          activeKazeVortex.y,
          activeKazeVortex.z,
        );
        kazeVortexBladeRef.current.rotation.y = nowSec * 22;
        const sc = Math.max(1.2, activeKazeVortex.radius * 0.72);
        kazeVortexBladeRef.current.scale.set(sc, sc, sc);
      } else {
        kazeVortexBladeRef.current.visible = false;
      }
    }

    // Update Pooled Particles, Rings, Slashes, Domes & Craters
    const pMesh = particleMeshRef.current;
    if (pMesh) {
      for (let i = 0; i < particlesRef.current.length; i++) {
        const p = particlesRef.current[i];
        if (!p.active) {
          _dummy.position.set(0, -999, 0);
          _dummy.scale.set(0.001, 0.001, 0.001);
          _dummy.updateMatrix();
          pMesh.setMatrixAt(i, _dummy.matrix);
          continue;
        }
        p.life -= dt;
        if (p.life <= 0) {
          p.active = false;
          _dummy.position.set(0, -999, 0);
          _dummy.scale.set(0.001, 0.001, 0.001);
          _dummy.updateMatrix();
          pMesh.setMatrixAt(i, _dummy.matrix);
          continue;
        }
        p.vy -= p.gravity * dt;
        p.x += p.vx * dt;
        p.y = Math.max(0.15, p.y + p.vy * dt);
        p.z += p.vz * dt;
        const sc = p.size * (p.life / p.maxLife);
        _dummy.position.set(p.x, p.y, p.z);
        _dummy.rotation.set(p.life * 6, p.life * 8, 0);
        _dummy.scale.set(sc, sc, sc);
        _dummy.updateMatrix();
        pMesh.setMatrixAt(i, _dummy.matrix);
        _color.set(p.color);
        pMesh.setColorAt(i, _color);
      }
      pMesh.instanceMatrix.needsUpdate = true;
      if (pMesh.instanceColor) pMesh.instanceColor.needsUpdate = true;
    }

    const spMesh = sparkMeshRef.current;
    if (spMesh) {
      for (let i = 0; i < sparksRef.current.length; i++) {
        const sp = sparksRef.current[i];
        if (!sp.active) {
          _dummy.position.set(0, -999, 0);
          _dummy.scale.set(0.001, 0.001, 0.001);
          _dummy.updateMatrix();
          spMesh.setMatrixAt(i, _dummy.matrix);
          continue;
        }
        sp.life -= dt;
        if (sp.life <= 0) {
          sp.active = false;
          _dummy.position.set(0, -999, 0);
          _dummy.scale.set(0.001, 0.001, 0.001);
          _dummy.updateMatrix();
          spMesh.setMatrixAt(i, _dummy.matrix);
          continue;
        }
        sp.x += sp.dx * sp.speed * dt;
        sp.y += sp.dy * sp.speed * dt;
        sp.z += sp.dz * sp.speed * dt;
        const ratio = sp.life / sp.maxLife;
        _dummy.position.set(sp.x, sp.y, sp.z);
        _vA.set(sp.dx, sp.dy, sp.dz).normalize();
        _quatA.setFromUnitVectors(_upVec, _vA);
          _dummy.quaternion.copy(_quatA);
          _dummy.scale.set(0.28 * ratio, sp.len * ratio, 1);
          _dummy.updateMatrix();
          spMesh.setMatrixAt(i, _dummy.matrix);
        _color.set(sp.color);
        spMesh.setColorAt(i, _color);
      }
      spMesh.instanceMatrix.needsUpdate = true;
      if (spMesh.instanceColor) spMesh.instanceColor.needsUpdate = true;
    }

    updateInstancedRings(dt);

    for (let i = 0; i < slashesRef.current.length; i++) {
      const sl = slashesRef.current[i];
      const mesh = slashRefs.current[i];
      if (!mesh) continue;
      if (!sl.active) {
        mesh.visible = false;
        continue;
      }
      sl.life -= dt;
      if (sl.life <= 0) {
        sl.active = false;
        mesh.visible = false;
        continue;
      }
      sl.x += sl.vx * dt;
      sl.y += sl.vy * dt;
      sl.z += sl.vz * dt;
      const prog = 1 - sl.life / sl.maxLife;
      const sc = THREE.MathUtils.lerp(0.88, sl.maxScale * 1.24, 1 - Math.pow(1 - prog, 2.3));
      mesh.visible = true;
      mesh.position.set(sl.x, sl.y, sl.z);
      mesh.rotation.set(sl.pitch, sl.yaw, sl.roll + prog * 1.55);
      mesh.scale.set(sc, sc * 0.62, sc);
      const smat = slashMats[i];
      smat.uniforms.uColor.value.set(sl.color);
      smat.uniforms.uProgress.value = prog;
      smat.uniforms.uOpacity.value = Math.pow(1 - prog, 0.72) * 0.98;
    }

    for (let i = 0; i < domesRef.current.length; i++) {
      const d = domesRef.current[i];
      const mesh = domeRefs.current[i];
      if (!mesh) continue;
      if (!d.active) {
        mesh.visible = false;
        continue;
      }
      d.life -= dt;
      if (d.life <= 0) {
        d.active = false;
        mesh.visible = false;
        continue;
      }
      const prog = 1 - d.life / d.maxLife;
      const rad = THREE.MathUtils.lerp(0.75, d.maxRadius * 1.12, 1 - Math.pow(1 - prog, 3));
      mesh.visible = true;
      mesh.position.set(d.x, d.y, d.z);
      mesh.scale.set(rad, rad, rad);
      const dmat = domeMats[i];
      dmat.uniforms.uColor.value.set(d.color);
      dmat.uniforms.uProgress.value = prog;
      dmat.uniforms.uOpacity.value = Math.pow(1 - prog, 1.05) * 0.92;
      dmat.uniforms.uTime.value = (d.maxLife - d.life) * 2.4;
    }

    for (let i = 0; i < cratersRef.current.length; i++) {
      const cr = cratersRef.current[i];
      const mesh = craterRefs.current[i];
      if (!mesh) continue;
      if (!cr.active) {
        mesh.visible = false;
        continue;
      }
      cr.life -= dt;
      if (cr.life <= 0) {
        cr.active = false;
        mesh.visible = false;
        continue;
      }
      mesh.visible = true;
      mesh.position.set(cr.x, cr.y, cr.z);
      mesh.rotation.set(-Math.PI / 2, 0, cr.rotY);
      mesh.scale.set(cr.radius, cr.radius, 1);
      (mesh.material as THREE.MeshBasicMaterial).opacity = Math.min(
        0.92,
        (cr.life / cr.maxLife) * 2.4,
      );
    }

    // Update Collapsing Skyscrapers, Walkable/Re-Breakable DebrisPhysicsManager, FireManager & DestructionManager!
    updateCollapsingBuildings(dt);
    destruction.update(dt, s.pos.x, s.pos.z, camera.position.x, camera.position.z);
    lightningPool.update(rawDt);
    beamPool.endFrame();
    debrisPhysics.update(dt, destruction);
    fireManager.update(dt, camera.position.x, camera.position.z);
    impactText.update(rawDt);
    hitImpact.update(dt, camera);

    // Continuously Record Last 4.5 Seconds @ 30 Hz into Lightweight ReplayBuffer!
    s.lastBurstTimer = Math.max(0, s.lastBurstTimer - rawDt);
    if (replayBuffer.shouldSample(rawDt)) {
      const snap = replayBuffer.acquireWriteSlot();
      snap.time = nowSec;
      snap.px = s.pos.x;
      snap.py = s.pos.y;
      snap.pz = s.pos.z;
      snap.pRotY = s.rotY;
      snap.pSpeed = horizSpeed;
      snap.pAtkId = heroAnimRef.current.attackAnimId;
      snap.pAtkPhase = heroAnimRef.current.attackPhase;
      snap.pAtkProg = heroAnimRef.current.attackProgress;
      snap.pHurt = s.hurtTimer;
      snap.partnerActive = s.partnerActive;
      snap.ax = s.partnerPos.x;
      snap.ay = s.partnerPos.y;
      snap.az = s.partnerPos.z;
      snap.aRotY = s.partnerRotY;
      snap.aSpeed = partnerAnimRef.current.speed;
      snap.aAtkId = partnerAnimRef.current.attackAnimId;
      snap.aAtkPhase = partnerAnimRef.current.attackPhase;
      snap.aAtkProg = partnerAnimRef.current.attackProgress;
      snap.burstActive = s.lastBurstTimer > 0;
      snap.burstX = s.lastBurstX;
      snap.burstY = s.lastBurstY;
      snap.burstZ = s.lastBurstZ;
      snap.burstColor = s.lastBurstColor;
      snap.attackerIdx = s.lastDamagerIdx;
      snap.attackerName = s.lastDamagerName;
      snap.attackerMoveName = s.lastDamagerMove;
      snap.attackerAccent = s.lastDamagerAccent;
      for (let vi = 0; vi < MAX_VILLAINS; vi++) {
        const v = villainsRef.current[vi];
        const va = villainAnimRefs.current[vi].current;
        const sv = snap.villains[vi];
        sv.active = v.active && v.hp > 0;
        sv.x = v.x;
        sv.y = v.y;
        sv.z = v.z;
        sv.rotX = v.rotX;
        sv.rotY = v.rotY;
        sv.rotZ = v.rotZ;
        sv.speed = va.speed;
        sv.attackKind = va.attackKind;
        sv.attackTimer = va.attackTimer;
        sv.hitFlash = va.hitFlash;
      }
    }

    // Zero-React 3D Pooled Floating Damage Numbers + Passive Energy/HP Regen
    damagePool.update(rawDt);
    s.energy = Math.min(100, s.energy + 2.4 * dt * getConfig('ultimateChargeRate'));
    if (s.hitFlash <= 0 && s.hp < s.maxHp) {
      s.hp = Math.min(s.maxHp, s.hp + 2.2 * dt);
    }

    // On Player 0 HP: Launch Villain-Side Cinematic Defeat Rewind & Slow-Mo Replay Clip!
    if (s.hp <= 0 && !s.terminated && s.defeatReplayPhase === 'none') {
      const snapCount = replayBuffer.freezeForPlayback();
      if (snapCount >= 6) {
        const winV = villainsRef.current[s.lastDamagerIdx] ?? villainsRef.current[s.primaryVillainIdx];
        s.defeatReplayVillainIdx = winV ? winV.id : s.primaryVillainIdx;
        s.defeatReplayVillainName = winV ? winV.name : s.lastDamagerName;
        s.defeatReplayMoveName = s.lastDamagerMove || 'FINISHING STRIKE';
        s.defeatReplayAccent = winV ? winV.accentColor : s.lastDamagerAccent;
        s.defeatReplayPhase = 'freeze';
        s.defeatReplayElapsed = 0;
        s.defeatReplayAudioFired = false;
        s.impactFlash = 0.85;
        gameAudio.playImpactBassDrop();
        return;
      }
      s.terminated = true;
      if (document.pointerLockElement) {
        try {
          document.exitPointerLock();
        } catch {
          // Ignore
        }
      }
      setGameState((prev) => ({...prev, score: s.score, status: 'GAME_OVER'}));
      return;
    }

    // Movie-Grade Cinematic Camera System (Spring-Damped Motion, 60->75 FOV, 3-5 deg Dutch Angle, Collapse Event Framing!)
    s.collapseCamTimer = Math.max(0, s.collapseCamTimer - rawDt);
    const aspect = size.width / Math.max(1, size.height);
    const baseFov = dynamicCamEnabled ? 60 : getConfig('fov');
    const portraitFov =
      aspect < 1
        ? Math.min(82, baseFov / Math.pow(Math.max(aspect, 0.45), 0.45))
        : baseFov;
    const speedRatio = Math.min(1, s.vel.length() / 28);
    // Smoothly widen FOV from 60 to 75 during high-speed sprints/dashes when Cinematic Cam is ON!
    const dynFovBoost = dynamicCamEnabled
      ? speedRatio * 15 + (s.dashingTimer > 0 ? 6 : 0)
      : speedRatio * 6;
    const targetFov = Math.min(
      84,
      portraitFov + dynFovBoost + (s.beamTimer > 0 ? 7 : 0) + s.fovKick - s.camZoom * 2.0,
    );
    s.fovCurrent = THREE.MathUtils.lerp(s.fovCurrent, targetFov, Math.min(1, rawDt * 10));
    if (camera instanceof THREE.PerspectiveCamera) {
      if (Math.abs(camera.fov - s.fovCurrent) > 0.08) {
        camera.fov = s.fovCurrent;
        camera.updateProjectionMatrix();
      }
    }

    const portraitDistMult =
      aspect < 1 ? Math.min(1.45, 1 / Math.sqrt(Math.max(aspect, 0.45))) : 1;
    // Multi-Villain Framing & Collapsing Skyscraper Event Framing!
    const collapseEventActive =
      dynamicCamEnabled &&
      s.collapseCamTimer > 0 &&
      Math.hypot(s.collapseFocusX - s.pos.x, s.collapseFocusZ - s.pos.z) < 110;
    const multiPullback =
      collapseEventActive
        ? 1.18
        : dynamicCamEnabled && nearbyVillainCount >= 2
          ? 1.08
          : 1.0;
    const multiLift =
      (dynamicCamEnabled && nearbyVillainCount >= 2 ? 0.55 : 0) +
      (collapseEventActive ? 1.1 : 0);
    const sideSwingActive = dynamicCamEnabled && s.sideAngleTimer > 0;
    const sideSwingYaw = sideSwingActive
      ? s.camYaw + s.sideAngleSign * ((25 * Math.PI) / 180) * (s.sideAngleTimer / 0.6)
      : s.camYaw;
    const camSinY = Math.sin(sideSwingYaw);
    const camCosY = Math.cos(sideSwingYaw);
    const awakeZoom = s.awakeningZoomTimer > 0 ? 2.2 : 0;
    const sideZoomPunch = sideSwingActive ? 1.1 : 0;
    const camDist = Math.max(
      3.4,
      (6.2 + speedRatio * 1.4 - s.camZoom - awakeZoom - sideZoomPunch) *
        portraitDistMult *
        multiPullback,
    );
    _vCamLook.set(s.pos.x, s.pos.y + 1.85, s.pos.z);
    _vC.set(
      camSinY * cosP * camDist + _vRight.x * 0.85,
      Math.sin(s.camPitch) * camDist + (sideSwingActive ? 0.5 : 0.95) + multiLift,
      camCosY * cosP * camDist + _vRight.z * 0.85,
    );
    const desiredLen = _vC.length();
    _vB.copy(_vC).divideScalar(desiredLen || 1);
    const camOcc = raycastBuildings(_vCamLook, _vB, desiredLen, _vRayHit);
    const finalDist = camOcc.hit ? Math.max(2.8, camOcc.dist - 0.8) : desiredLen;
    _vCamDesired.copy(_vCamLook).addScaledVector(_vB, finalDist);
    _vCamDesired.y = Math.max(1.2, _vCamDesired.y);

    // 3-CUT DYNAMIC CAMERA: Emergency Backup Fighter Sky-Drop!
    if (dynamicCamEnabled && s.backupDropCamTimer > 0) {
      const p = 1 - s.backupDropCamTimer / 1.55;
      const bx = s.backupDropX;
      const bz = s.backupDropZ;
      if (p < 0.35) {
        // Cut 1: Tight upward sky-tracking shot on blazing falling meteor!
        _vCamDesired.set(bx + _vRight.x * 9, 4.5, bz + _vRight.z * 9);
        camera.position.lerp(_vCamDesired, Math.min(1, rawDt * 14));
        camera.lookAt(s.partnerPos.x, Math.max(2, s.partnerPos.y), s.partnerPos.z);
      } else if (p < 0.72) {
        // Cut 2: Low-angle impact crater sweep!
        const ang = s.camYaw + p * 1.6;
        _vCamDesired.set(bx + Math.sin(ang) * 14, 3.2, bz + Math.cos(ang) * 14);
        camera.position.lerp(_vCamDesired, Math.min(1, rawDt * 14));
        camera.lookAt(bx, 1.8, bz);
      } else {
        // Cut 3: Wide pull-out showing hero & reinforcement standing together!
        _vCamDesired.set(bx + _vRight.x * 16 - _vForward.x * 12, 9.5, bz + _vRight.z * 16 - _vForward.z * 12);
        camera.position.lerp(_vCamDesired, Math.min(1, rawDt * 10));
        camera.lookAt((s.pos.x + bx) * 0.5, 2.0, (s.pos.z + bz) * 0.5);
      }
    } else if (s.cinematicTimer > 0) {
      const cProg = 1 - s.cinematicTimer / Math.max(0.1, s.cinematicMax);
      const hY = s.rotY;
      const fx = -Math.sin(hY);
      const fz = -Math.cos(hY);
      const rx = Math.cos(hY);
      const rz = -Math.sin(hY);

      if (s.cinematicHero === 'titan') {
        // Low front-left close-up showing intense face & cocked fist, zooming closer during windup!
        const zoom = THREE.MathUtils.lerp(4.6, 3.1, cProg);
        _vCamDesired.set(
          s.pos.x + fx * zoom - rx * 1.4,
          s.pos.y + 1.15,
          s.pos.z + fz * zoom - rz * 1.4,
        );
        camera.position.lerp(_vCamDesired, Math.min(1, rawDt * 16));
        camera.lookAt(s.pos.x, s.pos.y + 1.65, s.pos.z);
      } else if (s.cinematicHero === 'solaris') {
        // Smooth 120-degree orbit around Solaris in horse stance as cyan orb sparks at hip!
        const ang = hY + Math.PI * 0.25 + cProg * ((120 * Math.PI) / 180);
        const rad = THREE.MathUtils.lerp(5.4, 6.2, cProg);
        _vCamDesired.set(
          s.pos.x + Math.sin(ang) * rad,
          s.pos.y + 2.1,
          s.pos.z + Math.cos(ang) * rad,
        );
        camera.position.lerp(_vCamDesired, Math.min(1, rawDt * 14));
        camera.lookAt(s.pos.x, s.pos.y + 1.4, s.pos.z);
      } else if (s.cinematicHero === 'kaze') {
        // Low-angle heroic tilt upward looking at Kaze holding spinning cyan vortex against the sky!
        _vCamDesired.set(
          s.pos.x + fx * 3.8 + rx * 1.6,
          s.pos.y + 0.55,
          s.pos.z + fz * 3.8 + rz * 1.6,
        );
        camera.position.lerp(_vCamDesired, Math.min(1, rawDt * 14));
        camera.lookAt(s.pos.x, s.pos.y + 2.6, s.pos.z);
      } else if (s.cinematicHero === 'aether') {
        // Dramatic close-up sweeping across Aether-Six's uncovered glowing cyan eyes as red & blue orbs converge!
        const zoom = THREE.MathUtils.lerp(4.4, 2.9, cProg);
        _vCamDesired.set(
          s.pos.x + fx * zoom + rx * THREE.MathUtils.lerp(-1.2, 1.2, cProg),
          s.pos.y + 1.68,
          s.pos.z + fz * zoom + rz * THREE.MathUtils.lerp(-1.2, 1.2, cProg),
        );
        camera.position.lerp(_vCamDesired, Math.min(1, rawDt * 15));
        camera.lookAt(s.pos.x, s.pos.y + 1.55, s.pos.z);
      } else if (s.cinematicHero === 'kensai') {
        // Low dramatic upward sweep capturing Kensai's headband & 3 emerald-flaming katanas!
        const ang = cProg * 1.4;
        _vCamDesired.set(
          s.pos.x + (fx * Math.cos(ang) + rx * Math.sin(ang)) * 3.9,
          s.pos.y + 1.15,
          s.pos.z + (fz * Math.cos(ang) + rz * Math.sin(ang)) * 3.9,
        );
        camera.position.lerp(_vCamDesired, Math.min(1, rawDt * 14));
        camera.lookAt(s.pos.x, s.pos.y + 1.5, s.pos.z);
      } else {
        // Vector: swings upward tracking him mid-air as fiery oversized fist swells huge!
        _vCamDesired.set(
          s.pos.x + rx * 6.5 - fx * 3.0,
          Math.max(2.0, s.pos.y - 3.2),
          s.pos.z + rz * 6.5 - fz * 3.0,
        );
        camera.position.lerp(_vCamDesired, Math.min(1, rawDt * 12));
        camera.lookAt(s.pos.x, s.pos.y + 1.6, s.pos.z);
      }
    } else {
      // Smooth spring-back for directional camera impact recoil!
      s.camRecoilX = THREE.MathUtils.lerp(s.camRecoilX, 0, Math.min(1, rawDt * 11));
      s.camRecoilY = THREE.MathUtils.lerp(s.camRecoilY, 0, Math.min(1, rawDt * 11));
      s.camRecoilZ = THREE.MathUtils.lerp(s.camRecoilZ, 0, Math.min(1, rawDt * 11));
      _vCamDesired.x += s.camRecoilX;
      _vCamDesired.y += s.camRecoilY;
      _vCamDesired.z += s.camRecoilZ;
      if (s.swapCamGlideTimer > 0) {
        // Crisp 0.25s smooth ease-out camera glide directly behind the newly controlled Partner Hero!
        const glideT = 1 - s.swapCamGlideTimer / 0.25;
        const eased = 1 - Math.pow(1 - glideT, 3);
        camera.position.lerpVectors(s.swapCamStartPos, _vCamDesired, eased);
        s.camSpringVel.set(0, 0, 0);
      } else {
        // Smooth spring-damped third-person camera motion (crisp & movie-grade without lag!)
        const stiff = dynamicCamEnabled ? 135 : 185;
        const damp = dynamicCamEnabled ? 19 : 24;
        const dxC = _vCamDesired.x - camera.position.x;
        const dyC = _vCamDesired.y - camera.position.y;
        const dzC = _vCamDesired.z - camera.position.z;
        if (dxC * dxC + dyC * dyC + dzC * dzC > 900) {
          camera.position.copy(_vCamDesired);
          s.camSpringVel.set(0, 0, 0);
        } else {
          s.camSpringVel.x += (dxC * stiff - s.camSpringVel.x * damp) * rawDt;
          s.camSpringVel.y += (dyC * stiff - s.camSpringVel.y * damp) * rawDt;
          s.camSpringVel.z += (dzC * stiff - s.camSpringVel.z * damp) * rawDt;
          camera.position.addScaledVector(s.camSpringVel, rawDt);
        }
      }
      if (s.shake > 0.01) {
        const mag = s.shake * 0.7;
        const osc = Math.sin(nowSec * 68);
        camera.position.x +=
          osc * s.shakeDirX * mag * 0.65 + (Math.random() - 0.5) * mag * 0.55;
        camera.position.y +=
          osc * s.shakeDirY * mag * 0.65 + (Math.random() - 0.5) * mag * 0.55;
      }
      _vA.copy(_vCamLook).addScaledVector(_vCamDir, 12);
      // Event Framing: Track collapsing skyscraper smoothly from upper stories down to ground impact!
      if (collapseEventActive) {
        const remFrac = Math.min(1, s.collapseCamTimer / COLLAPSE_DURATION);
        const blend = Math.min(0.68, remFrac * 0.78);
        const trackY = Math.max(4.0, Math.min(34, s.collapseFocusH * (0.12 + remFrac * 0.42)));
        _vB.set(s.collapseFocusX, trackY, s.collapseFocusZ);
        _vA.lerp(_vB, blend);
      }
      camera.lookAt(_vA);
    }

    // Subtle 3–5° Dutch-Angle Roll during high-speed dashes, air combos & heavy finishers when Cinematic Cam is ON!
    const airComboActive = !s.grounded && s.pos.y > 3.5 && s.airComboHitsLeft > 0;
    const dashTilt = s.dashingTimer > 0 || speedRatio > 0.85;
    const targetRoll = !dynamicCamEnabled
      ? 0
      : s.dutchRollTimer > 0 || s.cinematicTimer > 0
        ? s.dutchRollSign * 0.075
        : airComboActive
          ? 0.068
          : dashTilt
            ? (moveInX !== 0 ? -Math.sign(moveInX) : 1) * 0.056
            : 0;
    s.camRollCurrent = THREE.MathUtils.lerp(s.camRollCurrent, targetRoll, Math.min(1, rawDt * 10));
    if (Math.abs(s.camRollCurrent) > 0.0005) {
      camera.rotateZ(s.camRollCurrent);
    }

    // Throttled HUD Sync (~13.3 Hz / every 75ms — decoupled from 60 FPS WebGL loop!)
    s.hudSyncTimer += rawDt;
    if (s.hudSyncTimer >= 0.075) {
      s.hudSyncTimer = 0;
      const hud = hudTelemetryRef.current;
      hud.hp = Math.ceil(s.hp);
      hud.maxHp = s.maxHp;
      hud.energy = Math.floor(s.energy);
      hud.score = s.score;
      hud.heroId = s.heroId;
      hud.waveNumber = waveNumber;
      hud.endlessCycle = endlessCycle;
      hud.bossKind = s.bossKind;
      hud.bossName = VILLAIN_DEF_MAP[s.bossKind].name;
      hud.bossTitle =
        endlessCycle > 0
          ? `ENDLESS WAVE ${waveNumber} · LVL ${waveNumber}`
          : VILLAIN_DEF_MAP[s.bossKind].title;
      hud.bossHp = Math.max(0, Math.ceil(s.bossHp));
      hud.bossMaxHp = s.bossMaxHp;
      hud.bossActive = s.bossActive;
      const vSlots: VillainHudSlot[] = [];
      for (let vi = 0; vi < squadKinds.length && vi < MAX_VILLAINS; vi++) {
        const v = villainsRef.current[vi];
        vSlots.push({
          id: vi,
          kind: v.kind,
          name: v.name,
          title: v.title,
          accentColor: v.accentColor,
          hp: Math.max(0, Math.ceil(v.hp)),
          maxHp: v.maxHp,
          level: v.level,
          alive: v.active && v.hp > 0,
          superArmor: v.superArmor,
        });
      }
      hud.villains = vSlots;
      hud.waveSquadBanner = s.waveSquadBanner;
      hud.attackCalloutText = s.attackCalloutText;
      hud.attackCalloutSub = s.attackCalloutSub;
      hud.attackCalloutColor = s.attackCalloutColor;
      hud.attackCalloutTimer = s.attackCalloutTimer;
      hud.emergencyBackupOpen = s.emergencyBackupWaiting;
      hud.dynamicCamEnabled = dynamicCamEnabled;
      hud.introActive = false;
      hud.introElapsed = 5.0;
      hud.introLetterboxPct = 0;
      hud.introTitleVisible = false;
      hud.bossEntranceTimer = s.bossEntranceTimer;
      hud.isFlying = s.flying;
      hud.isGrappling = s.grappleActive;
      hud.leapCharge = s.leapCharge;
      hud.pointerLocked = pointer.pointerLocked;
      hud.cdPrimary = s.cdPrimary;
      hud.cdSkill = s.cdSkill;
      hud.cdDash = s.cdDash;
      hud.cdSpecial =
        s.heroId === 'titan' || s.heroId === 'kaze' ? s.cdAuraFlex : s.cdSpecial;
      hud.lockedOn = s.lockedOn;
      hud.isBlocking = s.isBlocking;
      hud.parryPopupTimer = s.parryPopupTimer;
      hud.awakeningGauge = Math.floor(s.awakeningGauge);
      hud.awakeningActive = s.awakeningTimer > 0;
      hud.awakeningRemaining = s.awakeningTimer;
      hud.awakeningZoomTimer = s.awakeningZoomTimer;
      hud.bossPhase2 = s.bossPhase2;
      hud.bossPhase2BannerTimer = s.bossPhase2BannerTimer;
      hud.clashActive = s.clashActive;
      hud.clashProgress = Math.round(s.clashProgress);
      hud.clashTimer = Math.ceil(s.clashTimer);
      hud.cinematicTimer = s.cinematicTimer;
      hud.cinematicBannerText = s.cinematicBannerText;
      hud.isPowerCharging = s.isPowerCharging;
      hud.chromaticFlash = s.chromaticFlash;
      hud.koGraphicTimer = s.koGraphicTimer;
      hud.dramaticFinishReady = dramaticReady;
      hud.dramaticKoTimer = 0;
      hud.dramaticKoTitle = '';
      hud.dramaticKoBwFlash = s.dramaticKoBwFlash;
      hud.dramaticKoWhiteFlash = s.dramaticKoWhiteFlash;
      hud.dramaticKoEmeraldTint = 0;
      hud.partnerId = s.partnerId;
      hud.partnerHp = Math.ceil(s.partnerHp);
      hud.partnerMaxHp = s.partnerMaxHp;
      hud.partnerActive = s.partnerActive;
      hud.partnerDowned = s.partnerDowned;
      hud.partnerReviveTimer = s.partnerReviveTimer;
      hud.partnerSummonRemaining = s.partnerSummonTimer;
      hud.partnerSummonCd = s.partnerSummonCd;
      hud.allyMode = allyMode;
      hud.hotSwapCd = s.hotSwapCd;
      hud.tagSwapFlash = s.tagSwapFlash;
      hud.tagUltTimer = 0;
      hud.tagUltHero1 = s.heroId;
      hud.tagUltHero2 = s.partnerId;
      hud.royalIntroActive = false;
      hud.royalIntroLetterboxPct = 0;
      hud.weatherMode = weatherMode;
      hud.collapsedBuildingsCount = s.collapsedBuildingsCount;
      hud.defeatReplayPhase = 'none';
      hud.defeatReplayProgress = 0;
      hud.defeatVillainName = s.lastDamagerName;
      hud.defeatMoveName = s.lastDamagerMove;
      hud.defeatAccentColor = s.lastDamagerAccent;
      hud.villainSigWarnTimer = s.villainSigWarnTimer;
      hud.villainSigWarnText = s.villainSigWarnText;
      hud.villainSigActive = false;
      hud.villainSigTitle = '';
      hud.villainSigSub = '';
      hud.villainSigAccent = '#ff2e4c';
      hud.impactFrameTimer = s.impactFrameTimer;
      hud.impactFrameInverted = s.impactFrameInverted;
      hud.lastCastKey = s.lastCastKey;
      hud.lastCastTimer = s.lastCastTimer;
      hud.hitFlash = s.hitFlash;
      hud.impactFlash = s.impactFlash;
      hud.dodgeFlash = s.dodgeFlash;
      hud.speedLines = Math.min(
        1,
        Math.max(
          speedRatio > 0.65 ? (speedRatio - 0.65) / 0.35 : 0,
          s.beamTimer > 0 ||
            s.coneBlastTimer > 0 ||
            s.cometDashTimer > 0 ||
            s.awakeningZoomTimer > 0 ||
            s.awakeningTimer > 0 ||
            s.tagSwapFlash > 0.05
            ? 0.95
            : 0,
        ),
      );
      hud.bannerText = s.bannerText;
      hud.victoryPoseActive = false;
      onHudSync();
    }

    s.scoreSyncTimer += rawDt;
    if (s.scoreSyncTimer >= 0.5 && s.score !== gameStateRef.current.score) {
      s.scoreSyncTimer = 0;
      setGameState((prev) =>
        prev.score === s.score ? prev : {...prev, score: s.score},
      );
    }
  });

  return (
    <group>
      <fogExp2 attach="fog" args={[THEME.fogHex, 0.0038]} />

      {/* 400 x 400 Open Downtown Battleground (90u shadow culling + full disposal!) */}
      <ProceduralCity
        lightingPreset={lightingPreset}
        darkMoodRef={darkMoodRef}
        playerPosRef={playerPosForWeatherRef}
        graphicsQuality={graphicsQuality}
      />

      {/* Dynamic Quality-Scaled Weather System (HIGH: 900, MEDIUM: 500, FAST: 300 rain streaks!) */}
      <WeatherSystem
        weatherMode={weatherMode}
        graphicsQuality={graphicsQuality}
        waveNumber={waveNumber}
        playerPosRef={playerPosForWeatherRef}
        lightningFlashRef={lightningFlashRef}
        rainPartRef={rainPartRef}
        freezeBubbleRadiusRef={freezeBubbleRadiusRef}
      />

      {/* Royal Villain Entrance 3D Choreography Props */}
      {/* 1. KAIRO: Red Holographic Targeting Pillars & Heavy Armored Drop-Pods */}
      <group ref={royalDropPodsRef} visible={false}>
        {[0, 1, 2, 3].map((pi) => (
          <group
            key={`rpod-${pi}`}
            ref={(el) => {
              royalPodRefs.current[pi] = el;
            }}
            visible={false}>
            <mesh position={[0, 1.6, 0]} castShadow>
              <cylinderGeometry args={[1.3, 1.75, 3.2, 6]} />
              <meshStandardMaterial color="#181c26" metalness={0.86} roughness={0.28} />
            </mesh>
            <mesh position={[0, 1.7, 0]}>
              <cylinderGeometry args={[1.78, 1.78, 0.32, 6]} />
              <meshBasicMaterial color="#ff1e3c" toneMapped={false} />
            </mesh>
            {pi === 0 && (
              <>
                <mesh ref={royalPodDoorLRef} position={[-0.56, 1.55, 1.45]} castShadow>
                  <boxGeometry args={[1.05, 2.9, 0.16]} />
                  <meshStandardMaterial color="#272e3f" metalness={0.84} roughness={0.28} />
                </mesh>
                <mesh ref={royalPodDoorRRef} position={[0.56, 1.55, 1.45]} castShadow>
                  <boxGeometry args={[1.05, 2.9, 0.16]} />
                  <meshStandardMaterial color="#272e3f" metalness={0.84} roughness={0.28} />
                </mesh>
              </>
            )}
            {/* Red Holographic Targeting Pillar */}
            <mesh position={[0, 26, 0]}>
              <cylinderGeometry args={[1.35, 1.35, 52, 12, 1, true]} />
              <meshBasicMaterial
                color="#ff2e4c"
                transparent
                opacity={0.28}
                side={THREE.DoubleSide}
                depthWrite={false}
                toneMapped={false}
              />
            </mesh>
          </group>
        ))}
      </group>
      {/* 2. RYUJIN: Deep Rolling Crimson Fog Ring + Jagged Crimson Storm Lightning Bolt */}
      <mesh ref={royalCrimsonFogRef} visible={false} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[1, 24]} />
        <meshBasicMaterial
          color="#9f1239"
          transparent
          opacity={0.44}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
      <group ref={royalCrimsonBoltRef} visible={false}>
        {[
          [0, 5, 0, 0.2, 0, 0.14],
          [0.9, 15, -0.5, -0.2, 0, -0.18],
          [-0.7, 25, 0.6, 0.18, 0, 0.22],
          [0.8, 35, -0.4, -0.16, 0, -0.16],
          [-0.4, 45, 0.3, 0.12, 0, 0.14],
        ].map((seg, sIdx) => (
          <group
            key={`rcb-${sIdx}`}
            position={[seg[0], seg[1], seg[2]]}
            rotation={[seg[3], seg[4], seg[5]]}>
            <mesh>
              <cylinderGeometry args={[0.3, 0.42, 11.4, 6]} />
              <meshBasicMaterial color="#ffffff" toneMapped={false} />
            </mesh>
            <mesh>
              <cylinderGeometry args={[0.78, 0.96, 11.4, 6]} />
              <meshBasicMaterial color="#ff1744" transparent opacity={0.62} toneMapped={false} />
            </mesh>
          </group>
        ))}
      </group>
      {/* 3. TITAN-X: Massive Expanding Warning Drop Shadow & Purple Sky-Drop Streak */}
      <mesh ref={royalShadowRef} visible={false} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[1, 24]} />
        <meshBasicMaterial color="#04050a" transparent opacity={0.78} depthWrite={false} />
      </mesh>
      <group ref={titanDropStreakRef} visible={false}>
        <mesh>
          <coneGeometry args={[2.2, 13.5, 12, 1, true]} />
          <meshBasicMaterial
            color="#b026ff"
            transparent
            opacity={0.78}
            side={THREE.DoubleSide}
            toneMapped={false}
          />
        </mesh>
        <mesh position={[0, -4.4, 0]}>
          <sphereGeometry args={[1.65, 12, 12]} />
          <meshBasicMaterial color="#f5d0fe" toneMapped={false} />
        </mesh>
      </group>
      {/* 4. VEXUS: Glowing Dark Galaxy Sky Portal 30u Above Street */}
      <group ref={royalPortalRef} visible={false} rotation={[Math.PI / 2, 0, 0]}>
        <mesh>
          <circleGeometry args={[0.92, 28]} />
          <meshBasicMaterial color="#120426" side={THREE.DoubleSide} toneMapped={false} />
        </mesh>
        <mesh>
          <ringGeometry args={[0.82, 1.0, 28]} />
          <meshBasicMaterial color="#c084fc" side={THREE.DoubleSide} toneMapped={false} />
        </mesh>
        <mesh>
          <ringGeometry args={[0.45, 0.6, 24]} />
          <meshBasicMaterial
            color="#e879f9"
            transparent
            opacity={0.75}
            side={THREE.DoubleSide}
            toneMapped={false}
          />
        </mesh>
      </group>

      {/* Dedicated Persistent DestructionManager, DebrisPhysicsManager, FireManager & 3D Comic Impact Text Sprites */}
      <primitive object={destruction.rootGroup} />
      <primitive object={debrisPhysics.rootGroup} />
      <primitive object={fireManager.rootGroup} />
      <primitive object={lightningPool.rootGroup} />
      <primitive object={beamPool.rootGroup} />
      <primitive object={impactText.rootGroup} />
      <primitive object={damagePool.rootGroup} />
      <primitive object={hitImpact.rootGroup} />

      {/* Celebratory 3D Victory Pose Stage Spotlight Column & Hero Aura Ring */}
      <group ref={victoryStageVfxRef} visible={false}>
        <mesh position={[0, 14, 0]}>
          <cylinderGeometry args={[2.1, 3.6, 28, 20, 1, true]} />
          <meshBasicMaterial
            ref={victoryPillarMatRef}
            color="#facc15"
            transparent
            opacity={0.22}
            side={THREE.DoubleSide}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
            toneMapped={false}
          />
        </mesh>
        <mesh
          ref={victoryOrbitRingRef}
          position={[0, 0.14, 0]}
          rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[1.65, 2.25, 36]} />
          <meshBasicMaterial
            ref={victoryRingMatRef}
            color="#fde047"
            transparent
            opacity={0.82}
            side={THREE.DoubleSide}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
            toneMapped={false}
          />
        </mesh>
        <mesh position={[0, 0.1, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[2.75, 2.95, 36]} />
          <meshBasicMaterial
            color="#ffffff"
            transparent
            opacity={0.55}
            side={THREE.DoubleSide}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
            toneMapped={false}
          />
        </mesh>
      </group>

      {/* Replay Attack Burst Sphere */}
      <mesh ref={replayBurstRef} visible={false}>
        <icosahedronGeometry args={[2.6, 1]} />
        <meshBasicMaterial color="#fbbf24" transparent opacity={0.55} toneMapped={false} />
      </mesh>

      {/* Multi-Finisher 3D VFX: Solaris Golden Dragon Coil, Kensai Emerald Tornado, Vector Lightning Spear & Clouds, 10 Omni Afterimages */}
      <group ref={dragonCoilRef} visible={false}>
        {[0, 1, 2, 3, 4, 5].map((ci) => (
          <mesh key={`dcoil-${ci}`} position={[0, 0, -ci * 1.4]} rotation={[0, 0, ci * 0.6]}>
            <torusGeometry args={[1.4 - ci * 0.14, 0.24, 6, 16]} />
            <meshBasicMaterial color={ci % 2 === 0 ? '#fde047' : '#f97316'} toneMapped={false} />
          </mesh>
        ))}
        <mesh position={[0, 0, -2.5]} rotation={[Math.PI / 2, 0, 0]}>
          <coneGeometry args={[1.6, 8.5, 10, 1, true]} />
          <meshBasicMaterial color="#fef08a" transparent opacity={0.45} side={THREE.DoubleSide} toneMapped={false} />
        </mesh>
      </group>
      <group ref={emeraldTornadoRef} visible={false}>
        {[0, 1, 2, 3, 4, 5].map((ti) => (
          <mesh key={`etorn-${ti}`} position={[0, 2.2 + ti * 3.8, 0]} rotation={[Math.PI / 2, 0, ti * 0.5]}>
            <torusGeometry args={[2.4 + ti * 1.15, 0.42, 6, 20]} />
            <meshBasicMaterial color={ti % 2 === 0 ? '#10b981' : '#09090b'} transparent opacity={0.78} toneMapped={false} />
          </mesh>
        ))}
      </group>
      <group ref={lightningSpearRef} visible={false}>
        <mesh>
          <cylinderGeometry args={[0.35, 0.72, 22, 6]} />
          <meshBasicMaterial color="#fde047" toneMapped={false} />
        </mesh>
        <mesh>
          <cylinderGeometry args={[0.16, 0.3, 22.4, 6]} />
          <meshBasicMaterial color="#ffffff" toneMapped={false} />
        </mesh>
      </group>
      <group ref={whiteCloudsRef} visible={false}>
        {[
          [-3.2, 0, 0, 2.2],
          [3.2, 0.8, -1.5, 2.5],
          [0, -0.5, 2.8, 2.8],
          [-2.0, 1.2, -2.8, 2.0],
        ].map((cl, ci) => (
          <mesh key={`wcld-${ci}`} position={[cl[0], cl[1], cl[2]]}>
            <dodecahedronGeometry args={[cl[3], 1]} />
            <meshBasicMaterial color="#f8fafc" transparent opacity={0.86} toneMapped={false} />
          </mesh>
        ))}
      </group>
      <group ref={omniGhostsRef} visible={false}>
        {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((gi) => (
          <group
            key={`ogh-${gi}`}
            ref={(el) => {
              omniGhostItemRefs.current[gi] = el;
            }}
            visible={false}>
            <mesh position={[0, 1.15, 0]}>
              <boxGeometry args={[0.74, 1.1, 0.44]} />
              <meshBasicMaterial
                color={gi % 2 === 0 ? '#ffffff' : '#ef4444'}
                transparent
                opacity={0.74}
                toneMapped={false}
              />
            </mesh>
            <mesh position={[0, 1.92, 0]}>
              <boxGeometry args={[0.5, 0.5, 0.5]} />
              <meshBasicMaterial
                color={gi % 2 === 0 ? '#fef08a' : '#ffffff'}
                transparent
                opacity={0.85}
                toneMapped={false}
              />
            </mesh>
          </group>
        ))}
      </group>

      {/* Glowing Rotating Diamond Target Lock-On Reticle floating over Boss Chest */}
      <group ref={lockReticleRef} visible={false}>
        <mesh>
          <ringGeometry args={[0.85, 1.05, 4]} />
          <meshBasicMaterial
            color="#facc15"
            side={THREE.DoubleSide}
            depthTest={false}
            toneMapped={false}
          />
        </mesh>
        <mesh rotation={[0, 0, Math.PI / 4]}>
          <ringGeometry args={[0.42, 0.56, 4]} />
          <meshBasicMaterial
            color="#38bdf8"
            side={THREE.DoubleSide}
            depthTest={false}
            toneMapped={false}
          />
        </mesh>
      </group>

      {/* KO Finisher Bright Vertical Sky Light Beam */}
      <mesh ref={koSkyBeamRef} visible={false}>
        <cylinderGeometry args={[1, 1.5, 140, 16, 1, true]} />
        <meshBasicMaterial
          color="#fef08a"
          transparent
          opacity={0.78}
          side={THREE.DoubleSide}
          toneMapped={false}
        />
      </mesh>

      {/* Dramatic KO VFX: Solaris Charging Giant Blue-White Sphere */}
      <group ref={dramaticSphereRef} visible={false}>
        <mesh>
          <sphereGeometry args={[0.72, 16, 16]} />
          <meshBasicMaterial color="#ffffff" toneMapped={false} />
        </mesh>
        <mesh>
          <icosahedronGeometry args={[1.05, 1]} />
          <meshBasicMaterial
            color="#38bdf8"
            transparent
            opacity={0.65}
            toneMapped={false}
          />
        </mesh>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[1.38, 0.08, 6, 20]} />
          <meshBasicMaterial color="#e0f2fe" toneMapped={false} />
        </mesh>
      </group>

      {/* Dramatic KO VFX: Solaris Massive Downward Vertical Hyperbeam */}
      <group ref={dramaticDownBeamRef} visible={false}>
        <mesh>
          <cylinderGeometry args={[1.9, 2.5, 1, 16]} />
          <meshBasicMaterial color="#ffffff" toneMapped={false} />
        </mesh>
        <mesh>
          <cylinderGeometry args={[3.4, 4.6, 1, 16, 1, true]} />
          <meshBasicMaterial
            color="#38bdf8"
            transparent
            opacity={0.56}
            side={THREE.DoubleSide}
            toneMapped={false}
          />
        </mesh>
      </group>

      {/* Dramatic KO VFX: Kaze 4 Blocky Holo-Decoys Juggling Boss */}
      <group ref={dramaticClonesGroupRef} visible={false}>
        {[0, 1, 2, 3].map((ci) => (
          <group
            key={`dclone-${ci}`}
            ref={(el) => {
              dramaticCloneRefs.current[ci] = el;
            }}>
            <mesh position={[0, 1.15, 0]}>
              <boxGeometry args={[0.74, 0.96, 0.44]} />
              <meshBasicMaterial
                color="#0f766e"
                transparent
                opacity={0.88}
                toneMapped={false}
              />
            </mesh>
            <mesh position={[0, 1.9, 0]}>
              <boxGeometry args={[0.52, 0.5, 0.5]} />
              <meshBasicMaterial color="#22d3ee" toneMapped={false} />
            </mesh>
            <mesh position={[0, 1.25, -0.55]}>
              <boxGeometry args={[0.25, 0.25, 0.85]} />
              <meshBasicMaterial color="#fb923c" toneMapped={false} />
            </mesh>
          </group>
        ))}
      </group>

      {/* Dramatic KO VFX: Kaze Giant Expanding Cyan Wind Dome */}
      <mesh ref={dramaticWindDomeRef} visible={false}>
        <sphereGeometry args={[1, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.55]} />
        <meshBasicMaterial
          color="#22d3ee"
          transparent
          opacity={0.55}
          side={THREE.DoubleSide}
          toneMapped={false}
        />
      </mesh>

      {/* Dramatic KO VFX: Aether-Six Huge Dark Starry Cosmic Dome + Glowing White-Blue Light Ring */}
      <group ref={dramaticCosmicDomeRef} visible={false}>
        <mesh>
          <sphereGeometry args={[1, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.54]} />
          <meshBasicMaterial
            map={cosmicDomeTex}
            side={THREE.BackSide}
            transparent
            opacity={0.94}
            toneMapped={false}
          />
        </mesh>
        <mesh ref={dramaticCosmicRingRef} rotation={[Math.PI / 2, 0, 0]} position={[0, 0.28, 0]}>
          <torusGeometry args={[0.96, 0.032, 8, 40]} />
          <meshBasicMaterial color="#e0f2fe" toneMapped={false} />
        </mesh>
        <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0.14, 0]}>
          <ringGeometry args={[0.91, 1.0, 40]} />
          <meshBasicMaterial
            color="#38bdf8"
            transparent
            opacity={0.78}
            side={THREE.DoubleSide}
            toneMapped={false}
          />
        </mesh>
      </group>

      {/* Aether-Six E: Swirling Neon-Blue Gravity Singularity Orb */}
      <group ref={aetherBlueVortexRef} visible={false}>
        <mesh>
          <sphereGeometry args={[0.85, 16, 16]} />
          <meshBasicMaterial color="#e0f2fe" toneMapped={false} />
        </mesh>
        <mesh>
          <icosahedronGeometry args={[1.35, 1]} />
          <meshBasicMaterial
            color="#0ea5e9"
            transparent
            opacity={0.58}
            wireframe
            toneMapped={false}
          />
        </mesh>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[1.85, 0.12, 8, 24]} />
          <meshBasicMaterial color="#38bdf8" toneMapped={false} />
        </mesh>
        <mesh rotation={[0.7, 0.5, 0]}>
          <torusGeometry args={[1.55, 0.09, 8, 20]} />
          <meshBasicMaterial color="#7dd3fc" toneMapped={false} />
        </mesh>
      </group>

      {/* Kensai E: Glowing Mid-Air Emerald X-Arc (Detonates 0.3s after Cross-Slash Dash!) */}
      <group ref={kensaiXArcRef} visible={false}>
        <mesh rotation={[0, 0, Math.PI / 4]}>
          <boxGeometry args={[6.4, 0.38, 0.16]} />
          <meshBasicMaterial color="#34d399" toneMapped={false} />
        </mesh>
        <mesh rotation={[0, 0, Math.PI / 4]}>
          <boxGeometry args={[6.2, 0.14, 0.22]} />
          <meshBasicMaterial color="#ffffff" toneMapped={false} />
        </mesh>
        <mesh rotation={[0, 0, -Math.PI / 4]}>
          <boxGeometry args={[6.4, 0.38, 0.16]} />
          <meshBasicMaterial color="#10b981" toneMapped={false} />
        </mesh>
        <mesh rotation={[0, 0, -Math.PI / 4]}>
          <boxGeometry args={[6.2, 0.14, 0.22]} />
          <meshBasicMaterial color="#ffffff" toneMapped={false} />
        </mesh>
      </group>

      {/* Kensai Dramatic Finisher: 9 Glowing Criss-Crossing Emerald-Violet Light Slash Lines */}
      <group ref={dramaticNineLinesRef} visible={false}>
        {[
          [0, 0.4, 0, 0.15, 0, 0.35, '#34d399'],
          [0, -0.2, 0, -0.22, 0.2, -0.52, '#a855f7'],
          [0.3, 0.6, 0.2, 0.35, -0.3, 0.92, '#6ee7b7'],
          [-0.4, 0.1, -0.2, -0.35, 0.4, -1.05, '#c084fc'],
          [0, 0.9, 0, 0.1, 0.6, 1.48, '#10b981'],
          [0.2, -0.5, -0.3, -0.18, -0.5, 0.12, '#34d399'],
          [-0.2, 0.3, 0.3, 0.42, 0.7, -0.78, '#a855f7'],
          [0.4, -0.3, 0.2, -0.45, -0.7, 0.68, '#6ee7b7'],
          [0, 0.15, 0, 0.28, 1.1, -0.22, '#ffffff'],
        ].map((ln, idx) => (
          <mesh
            key={`nline-${idx}`}
            position={[ln[0] as number, ln[1] as number, ln[2] as number]}
            rotation={[ln[3] as number, ln[4] as number, ln[5] as number]}>
            <boxGeometry args={[12.5, 0.18, 0.18]} />
            <meshBasicMaterial color={ln[6] as string} toneMapped={false} />
          </mesh>
        ))}
      </group>

      {/* Action Power Clash Colliding Giant Beams & Collision Orb */}
      <group ref={clashGroupRef} visible={false}>
        <mesh ref={clashHeroBeamRef}>
          <cylinderGeometry args={[1, 1, 1, 12]} />
          <meshBasicMaterial color="#38bdf8" toneMapped={false} />
        </mesh>
        <mesh ref={clashBossBeamRef}>
          <cylinderGeometry args={[1, 1, 1, 12]} />
          <meshBasicMaterial color="#ff2a55" toneMapped={false} />
        </mesh>
        <mesh ref={clashOrbRef}>
          <icosahedronGeometry args={[1, 1]} />
          <meshBasicMaterial color="#fef08a" toneMapped={false} />
        </mesh>
      </group>

      {/* Wave 2 Phase 2: 2 Red Shadow Samurai Clones */}
      <group ref={samuraiClone1Ref} visible={false}>
        <mesh position={[0, 1.5, 0]}>
          <boxGeometry args={[1.1, 2.2, 0.65]} />
          <meshBasicMaterial color="#ff1e42" transparent opacity={0.65} toneMapped={false} />
        </mesh>
      </group>
      <group ref={samuraiClone2Ref} visible={false}>
        <mesh position={[0, 1.5, 0]}>
          <boxGeometry args={[1.1, 2.2, 0.65]} />
          <meshBasicMaterial color="#ff1e42" transparent opacity={0.65} toneMapped={false} />
        </mesh>
      </group>

      {/* TITAN-X Escalated Wave 3+: Dual 180-Degree Sweeping Purple Laser Beams */}
      <mesh ref={mechSweepBeamRef} visible={false}>
        <cylinderGeometry args={[0.7, 1.0, 48, 12]} />
        <meshBasicMaterial
          color="#e879f9"
          transparent
          opacity={0.9}
          toneMapped={false}
        />
      </mesh>
      <mesh ref={mechSweepBeam2Ref} visible={false}>
        <cylinderGeometry args={[0.65, 0.95, 48, 12]} />
        <meshBasicMaterial
          color="#c084fc"
          transparent
          opacity={0.86}
          toneMapped={false}
        />
      </mesh>

      {/* Emergency Backup Fighter Blazing Sky-Drop Meteor Streak */}
      <group ref={backupMeteorRef} visible={false}>
        <mesh>
          <coneGeometry args={[2.2, 11.5, 12, 1, true]} />
          <meshBasicMaterial
            color="#38bdf8"
            transparent
            opacity={0.72}
            side={THREE.DoubleSide}
            toneMapped={false}
          />
        </mesh>
        <mesh position={[0, -3.2, 0]}>
          <sphereGeometry args={[1.6, 12, 12]} />
          <meshBasicMaterial color="#ffffff" toneMapped={false} />
        </mesh>
      </group>

      {/* Kaze Q: Rotating 4-Blade Glowing Cyan Energy Vortex */}
      <group ref={kazeVortexBladeRef} visible={false}>
        <mesh>
          <sphereGeometry args={[0.75, 14, 14]} />
          <meshBasicMaterial color="#ffffff" toneMapped={false} />
        </mesh>
        {[0, 1, 2, 3].map((bIdx) => (
          <mesh
            key={`kblade-${bIdx}`}
            rotation={[0, (bIdx * Math.PI) / 2, 0]}
            position={[0, 0, 0]}>
            <boxGeometry args={[4.4, 0.14, 0.72]} />
            <meshBasicMaterial
              color={bIdx % 2 === 0 ? '#22d3ee' : '#a5f3fc'}
              transparent
              opacity={0.88}
              toneMapped={false}
            />
          </mesh>
        ))}
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[2.1, 0.14, 6, 22]} />
          <meshBasicMaterial color="#67e8f9" toneMapped={false} />
        </mesh>
      </group>

      {/* 6 Explosive Red-and-Silver Fuel Tanker Trucks at Key Intersections */}
      {tankersRef.current.map((tk, idx) => (
        <group
          key={`tanker-${tk.id}`}
          ref={(el) => {
            tankerRefs.current[idx] = el;
          }}
          position={[tk.x, 0, tk.z]}
          rotation={[0, tk.rotY, 0]}>
          <FuelTankerVisual />
        </group>
      ))}

      {/* Breakable Plaza Streetlamps (Pole + Broken Sparking Base, shadows OFF!) */}
      <instancedMesh
        ref={breakLampPoleMeshRef}
        args={[undefined, undefined, breakLampsRef.current.length]}
        castShadow={false}
        receiveShadow={false}>
        <cylinderGeometry args={[0.1, 0.14, 6.4, 8]} />
        <meshStandardMaterial color="#334155" metalness={0.78} roughness={0.32} />
      </instancedMesh>
      <instancedMesh
        ref={breakLampBaseMeshRef}
        args={[undefined, undefined, breakLampsRef.current.length]}
        castShadow={false}
        receiveShadow={false}>
        <cylinderGeometry args={[0.24, 0.3, 0.48, 8]} />
        <meshStandardMaterial color="#1e293b" metalness={0.8} roughness={0.35} />
      </instancedMesh>

      {/* Breakable Roadside Concrete Jersey Barriers */}
      <instancedMesh
        ref={barrierMeshRef}
        args={[undefined, undefined, barriersRef.current.length]}
        castShadow={false}
        receiveShadow>
        <boxGeometry args={[3.4, 1.1, 0.72]} />
        <meshStandardMaterial color="#94a3b8" roughness={0.9} metalness={0.05} />
      </instancedMesh>

      {/* Breakable Red Fire Hydrants (Top + Broken Geyser Base) */}
      <instancedMesh
        ref={hydrantTopMeshRef}
        args={[undefined, undefined, hydrantsRef.current.length]}
        castShadow={false}
        receiveShadow={false}>
        <cylinderGeometry args={[0.22, 0.25, 0.78, 10]} />
        <meshStandardMaterial color="#dc2626" metalness={0.45} roughness={0.38} />
      </instancedMesh>
      <instancedMesh
        ref={hydrantBaseMeshRef}
        args={[undefined, undefined, hydrantsRef.current.length]}
        castShadow={false}
        receiveShadow={false}>
        <cylinderGeometry args={[0.26, 0.3, 0.4, 10]} />
        <meshStandardMaterial color="#991b1b" metalness={0.5} roughness={0.4} />
      </instancedMesh>

      {/* Fixed Pre-Allocated Pool of 3 Reusable Dynamic PointLights (Impacts, Beams, Rim & Closest Fire — ZERO runtime light add/remove!) */}
      {[0, 1, 2].map((li) => (
        <pointLight
          key={`implight-${li}`}
          ref={(el) => {
            impactLightRefs.current[li] = el;
          }}
          position={[0, 2, 0]}
          color="#fef08a"
          intensity={0}
          distance={68}
          decay={1.35}
          castShadow={false}
        />
      ))}
      {/* 14 Orbiting Dark Street Pebbles (Solaris Hover Intro & Scaled Up for Vexus Royal Levitation!) */}
      <group ref={introOrbitPebblesRef} visible={false}>
        {Array.from({length: 14}, (_, pi) => {
          const ang = (pi / 14) * Math.PI * 2;
          const r = 1.25 + (pi % 3) * 0.42;
          const py = ((pi * 0.37) % 1.4) - 0.55;
          const sz = 0.14 + (pi % 4) * 0.045;
          return (
            <mesh
              key={`orbpeb-${pi}`}
              position={[Math.cos(ang) * r, py, Math.sin(ang) * r]}
              rotation={[pi * 0.7, pi * 1.1, pi * 0.5]}>
              <dodecahedronGeometry args={[sz, 0]} />
              <meshStandardMaterial
                color="#1f2937"
                emissive="#475569"
                emissiveIntensity={0.25}
                roughness={0.85}
              />
            </mesh>
          );
        })}
      </group>
      {/* 44 Shimmering Glowing Raindrops Frozen Mid-Air in 4u Dome (Aether-Six Intro!) */}
      <instancedMesh
        ref={introFrozenRainRef}
        args={[undefined, undefined, frozenDropSeeds.length]}
        visible={false}
        frustumCulled={false}>
        <octahedronGeometry args={[1, 0]} />
        <meshBasicMaterial
          color="#bae6fd"
          transparent
          opacity={0.88}
          toneMapped={false}
        />
      </instancedMesh>
      <group ref={introCometRef} visible={false}>
        <mesh>
          <coneGeometry args={[1.6, 12, 12, 1, true]} />
          <meshBasicMaterial
            color="#fde047"
            transparent
            opacity={0.78}
            side={THREE.DoubleSide}
            toneMapped={false}
          />
        </mesh>
        <mesh position={[0, -4.2, 0]}>
          <sphereGeometry args={[1.35, 12, 12]} />
          <meshBasicMaterial color="#ffffff" toneMapped={false} />
        </mesh>
      </group>
      <mesh ref={introMistRef} visible={false}>
        <cylinderGeometry args={[4.5, 6.2, 3.6, 18, 1, true]} />
        <meshBasicMaterial
          color="#38bdf8"
          transparent
          opacity={0.28}
          side={THREE.DoubleSide}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>

      {/* Playable Sculpted PBR Articulated Hero (Slot 1) + 3D Overhead Nameplate + Fast Contact Shadow Disc */}
      <group ref={playerGroupRef} position={[0, 0, 26]}>
        <HeroAvatar heroId={selectedHero} animRef={heroAnimRef} />
        <mesh
          visible={graphicsQuality === 'fast'}
          position={[0, 0.04, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          scale={[0.85, 0.85, 1]}
          geometry={AssetCache.contactShadowGeo}
          material={AssetCache.contactShadowMat}
        />
        <OverheadNameplate
          stateRef={playerPlateRef}
          yOffset={2.9}
          scaleX={3.4}
          scaleY={1.0}
        />
      </group>

      {/* Partner / Emergency Backup Ally AI Hero (Slot 2) + 3D Overhead Nameplate + Fast Contact Shadow Disc */}
      <group ref={partnerGroupRef} position={[-4.8, 0, 24]} visible={false}>
        <HeroAvatar key={partnerHero} heroId={partnerHero} animRef={partnerAnimRef} />
        <mesh
          visible={graphicsQuality === 'fast'}
          position={[0, 0.04, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          scale={[0.85, 0.85, 1]}
          geometry={AssetCache.contactShadowGeo}
          material={AssetCache.contactShadowMat}
        />
        <OverheadNameplate
          stateRef={partnerPlateRef}
          yOffset={2.95}
          scaleX={3.6}
          scaleY={1.08}
        />
        {showPartnerReviveHint &&
          !isOverlayVisible &&
          gameState.status === 'PLAYING' && (
            <Html position={[0, 2.6, 0]} center zIndexRange={[10, 0]}>
              <div className="pointer-events-none select-none px-2.5 py-0.5 rounded-full bg-amber-500/95 text-slate-950 text-[10px] font-black tracking-wider border border-white shadow-lg whitespace-nowrap animate-pulse">
                ALLY DOWN · WALK NEAR TO REVIVE!
              </div>
            </Html>
          )}
      </group>

      {/* Partner Downed Pulsing Golden Revive Circle */}
      <mesh
        ref={partnerReviveRingRef}
        visible={false}
        rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.78, 1.0, 24]} />
        <meshBasicMaterial
          color="#fbbf24"
          transparent
          opacity={0.85}
          side={THREE.DoubleSide}
          toneMapped={false}
        />
      </mesh>

      {/* Partner Secondary Beam Visual for Dual Tag-Team Ultimate */}
      <group ref={partnerBeamRef} visible={false}>
        <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, 0.5]}>
          <cylinderGeometry args={[0.7, 1.1, 1, 12]} />
          <meshBasicMaterial color="#ffffff" toneMapped={false} />
        </mesh>
        <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, 0.5]}>
          <cylinderGeometry args={[1.6, 2.2, 1, 12, 1, true]} />
          <meshBasicMaterial
            color={HERO_MAP[partnerHero].accentColor}
            transparent
            opacity={0.55}
            side={THREE.DoubleSide}
            toneMapped={false}
          />
        </mesh>
      </group>

      {/* Kaze Passive: Procedural 3D Tumbling Wooden Substitution Decoy Cylinder with Fluttering Leaf Ribbon */}
      <group ref={subLogRef} visible={false}>
        <mesh castShadow>
          <cylinderGeometry args={[0.28, 0.3, 1.35, 10]} />
          <meshStandardMaterial color="#784b32" roughness={0.92} />
        </mesh>
        <mesh>
          <cylinderGeometry args={[0.31, 0.31, 0.22, 10]} />
          <meshStandardMaterial color="#10b981" roughness={0.55} />
        </mesh>
        <mesh position={[0.26, 0.08, 0.14]} rotation={[0.4, 0.2, -0.5]}>
          <boxGeometry args={[0.08, 0.48, 0.03]} />
          <meshBasicMaterial color="#34d399" toneMapped={false} />
        </mesh>
      </group>

      {/* Dash-Dodge / Titan Ghost Sidestep Hollow Outline / Solaris Golden Afterimage */}
      <group ref={afterimageRef} visible={false}>
        <mesh position={[0, 1.15, 0]}>
          <boxGeometry args={[0.78, 1.3, 0.44]} />
          <meshBasicMaterial
            ref={afterimageBodyMatRef}
            color="#22d3ee"
            transparent
            opacity={0.55}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            toneMapped={false}
          />
        </mesh>
        <mesh position={[0, 1.98, 0]}>
          <boxGeometry args={[0.54, 0.52, 0.5]} />
          <meshBasicMaterial
            ref={afterimageHeadMatRef}
            color="#cffafe"
            transparent
            opacity={0.65}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            toneMapped={false}
          />
        </mesh>
      </group>

      {/* Multi-Villain Wave Squad (Up to 4 Simultaneous Villains with 3D Overhead Nameplates & Mini HP Bars!) */}
      {[0, 1, 2, 3].map((vIdx) => {
        const vKind = squadKinds[vIdx] ?? 'cyberBruiser';
        const isMech = vKind === 'titanMech';
        return (
          <group
            key={`villain-slot-${vIdx}`}
            ref={(el) => {
              villainGroupRefs.current[vIdx] = el;
            }}
            position={[0, 0.12, -22]}
            visible={false}>
            <BossModel
              key={`${vIdx}-${vKind}`}
              kind={vKind}
              animRef={villainAnimRefs.current[vIdx]}
            />
            <mesh
              visible={graphicsQuality === 'fast'}
              position={[0, 0.05, 0]}
              rotation={[-Math.PI / 2, 0, 0]}
              scale={[isMech ? 2.1 : 1.35, isMech ? 2.1 : 1.35, 1]}
              geometry={AssetCache.contactShadowGeo}
              material={AssetCache.contactShadowMat}
            />
            <OverheadNameplate
              stateRef={villainPlateRefs.current[vIdx]}
              yOffset={isMech ? 6.4 : 4.5}
              scaleX={4.5}
              scaleY={1.34}
            />
            {showBossFinishBanner &&
              finishTargetIdx === vIdx &&
              !isOverlayVisible &&
              gameState.status === 'PLAYING' && (
                <Html
                  position={[0, isMech ? 7.6 : 5.7, 0]}
                  center
                  zIndexRange={[10, 0]}>
                  <div
                    className="pointer-events-none select-none -skew-x-12 px-3.5 py-1 bg-gradient-to-r from-amber-500 via-rose-600 to-fuchsia-600 border-2 border-white shadow-[0_0_24px_rgba(244,63,94,0.95)] animate-pulse whitespace-nowrap"
                    style={{fontFamily: THEME.displayFont}}>
                    <span className="block skew-x-12 text-[11px] sm:text-xs font-black tracking-widest text-white drop-shadow-[0_2px_3px_rgba(0,0,0,0.95)]">
                      [X] RANDOM FINISHER · [1/2/3] CHOOSE!
                    </span>
                  </div>
                </Html>
              )}
          </group>
        );
      })}

      {/* Wave 1 Bruiser Telegraphed Red Jump-Slam Ground Ring */}
      <mesh
        ref={bruiserSlamRingRef}
        visible={false}
        rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.8, 1.0, 28]} />
        <meshBasicMaterial
          color="#ff2442"
          transparent
          opacity={0.85}
          side={THREE.DoubleSide}
          toneMapped={false}
        />
      </mesh>

      {/* TITAN-X Hydraulic Earth Stomp: 0.6s Pulsing Electric-Purple Ground Warning Ring */}
      <mesh
        ref={titanStompRingRef}
        visible={false}
        rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.78, 1.0, 28]} />
        <meshBasicMaterial
          color="#b026ff"
          transparent
          opacity={0.88}
          side={THREE.DoubleSide}
          toneMapped={false}
        />
      </mesh>

      {/* KAIRO Riot Wall-Breaker: 0.75s Flashing Glowing Crimson Ground Rush Lane */}
      <mesh
        ref={kairoRushLaneRef}
        visible={false}
        rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial
          color="#ff1e3c"
          transparent
          opacity={0.48}
          side={THREE.DoubleSide}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>

      {/* VEXUS Cosmic Meteor Volley: 3 Overhead Dark-Violet Sky Rifts (22u up) & Street Warning Rings */}
      {[0, 1, 2].map((mi) => (
        <React.Fragment key={`vmet-${mi}`}>
          <group
            ref={(el) => {
              vexusMeteorRiftRefs.current[mi] = el;
            }}
            visible={false}
            rotation={[Math.PI / 2, 0, 0]}>
            <mesh>
              <circleGeometry args={[0.85, 20]} />
              <meshBasicMaterial color="#120426" side={THREE.DoubleSide} toneMapped={false} />
            </mesh>
            <mesh>
              <ringGeometry args={[0.76, 1.0, 20]} />
              <meshBasicMaterial color="#d946ef" side={THREE.DoubleSide} toneMapped={false} />
            </mesh>
          </group>
          <mesh
            ref={(el) => {
              vexusMeteorWarnRefs.current[mi] = el;
            }}
            visible={false}
            rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[0.76, 1.0, 24]} />
            <meshBasicMaterial
              color="#a855f7"
              transparent
              opacity={0.86}
              side={THREE.DoubleSide}
              toneMapped={false}
            />
          </mesh>
        </React.Fragment>
      ))}

      {/* VEXUS Void Gravity Pinball: 0.85s Converging 3D Violet Capture Ring (initial 5.5 -> 3.8u escape radius!) */}
      <group ref={vexusCaptureRingRef} visible={false}>
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.88, 1.0, 32]} />
          <meshBasicMaterial
            color="#c084fc"
            transparent
            opacity={0.92}
            side={THREE.DoubleSide}
            toneMapped={false}
          />
        </mesh>
        <mesh>
          <torusGeometry args={[0.96, 0.04, 8, 32]} />
          <meshBasicMaterial
            color="#e879f9"
            transparent
            opacity={0.85}
            toneMapped={false}
          />
        </mesh>
        <mesh rotation={[0, Math.PI / 2, 0]}>
          <torusGeometry args={[0.96, 0.035, 8, 32]} />
          <meshBasicMaterial
            color="#a855f7"
            transparent
            opacity={0.75}
            toneMapped={false}
          />
        </mesh>
        <mesh ref={vexusCaptureInnerRef} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.72, 0.92, 6]} />
          <meshBasicMaterial
            color="#ffffff"
            transparent
            opacity={0.95}
            side={THREE.DoubleSide}
            toneMapped={false}
          />
        </mesh>
      </group>

      {/* RYUJIN: 2 Translucent Crimson Flash-Dash Afterimage Silhouettes */}
      <group ref={samuraiTrailRef} visible={false}>
        <mesh position={[0, 1.6, 0]}>
          <boxGeometry args={[1.15, 2.2, 0.65]} />
          <meshBasicMaterial color="#ff1e4d" transparent opacity={0.48} toneMapped={false} />
        </mesh>
        <mesh position={[0, 2.95, 0]}>
          <boxGeometry args={[0.68, 0.68, 0.68]} />
          <meshBasicMaterial color="#ff1744" transparent opacity={0.55} toneMapped={false} />
        </mesh>
      </group>
      <group ref={samuraiTrail2Ref} visible={false}>
        <mesh position={[0, 1.6, 0]}>
          <boxGeometry args={[1.15, 2.2, 0.65]} />
          <meshBasicMaterial color="#e11d48" transparent opacity={0.34} toneMapped={false} />
        </mesh>
        <mesh position={[0, 2.95, 0]}>
          <boxGeometry args={[0.68, 0.68, 0.68]} />
          <meshBasicMaterial color="#ff1e4d" transparent opacity={0.4} toneMapped={false} />
        </mesh>
      </group>

      {/* Wave 3 Titan Mech Twin Red Warning Beams & Twin Purple Shoulder Lasers */}
      <mesh ref={mechLaserWarnLRef} visible={false}>
        <cylinderGeometry args={[1, 1, 1, 6]} />
        <meshBasicMaterial color="#ff1e42" transparent opacity={0.8} toneMapped={false} />
      </mesh>
      <mesh ref={mechLaserWarnRRef} visible={false}>
        <cylinderGeometry args={[1, 1, 1, 6]} />
        <meshBasicMaterial color="#ff1e42" transparent opacity={0.8} toneMapped={false} />
      </mesh>
      <mesh ref={mechLaserFireLRef} visible={false}>
        <cylinderGeometry args={[0.52, 0.52, 1, 10]} />
        <meshBasicMaterial color="#ffffff" toneMapped={false} />
        <mesh>
          <cylinderGeometry args={[1.15, 1.15, 1, 12, 1, true]} />
          <meshBasicMaterial
            color="#d946ef"
            transparent
            opacity={0.55}
            side={THREE.DoubleSide}
            toneMapped={false}
          />
        </mesh>
      </mesh>
      <mesh ref={mechLaserFireRRef} visible={false}>
        <cylinderGeometry args={[0.52, 0.52, 1, 10]} />
        <meshBasicMaterial color="#ffffff" toneMapped={false} />
        <mesh>
          <cylinderGeometry args={[1.15, 1.15, 1, 12, 1, true]} />
          <meshBasicMaterial
            color="#d946ef"
            transparent
            opacity={0.55}
            side={THREE.DoubleSide}
            toneMapped={false}
          />
        </mesh>
      </mesh>

      {/* VEXUS Cosmic Void Overlord Glowing Violet Rune Lightning Telegraphs & Sky Bolts */}
      {lightningRef.current.map((_, idx) => (
        <React.Fragment key={`lt-${idx}`}>
          <mesh
            ref={(el) => {
              lightningRingRefs.current[idx] = el;
            }}
            visible={false}
            rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[0.78, 1.0, 24]} />
            <meshBasicMaterial
              color="#c084fc"
              transparent
              opacity={0.92}
              side={THREE.DoubleSide}
              toneMapped={false}
            />
            {/* Inner Geometric Violet Rune Hex-Ring */}
            <mesh position={[0, 0, 0.02]}>
              <ringGeometry args={[0.42, 0.56, 6]} />
              <meshBasicMaterial
                color="#e879f9"
                transparent
                opacity={0.85}
                side={THREE.DoubleSide}
                toneMapped={false}
              />
            </mesh>
          </mesh>
          <group
            ref={(el) => {
              lightningBoltRefs.current[idx] = el;
            }}
            visible={false}>
            {[
              [0, 5, 0, 0.22, 0, 0.14],
              [0.9, 15, -0.5, -0.2, 0, -0.18],
              [-0.6, 25, 0.6, 0.18, 0, 0.22],
              [0.8, 35, -0.4, -0.16, 0, -0.16],
              [-0.4, 45, 0.3, 0.12, 0, 0.14],
            ].map((seg, sIdx) => (
              <group
                key={sIdx}
                position={[seg[0], seg[1], seg[2]]}
                rotation={[seg[3], seg[4], seg[5]]}>
                <mesh>
                  <cylinderGeometry args={[0.28, 0.38, 11.4, 6]} />
                  <meshBasicMaterial color="#ffffff" toneMapped={false} />
                </mesh>
                <mesh>
                  <cylinderGeometry args={[0.68, 0.85, 11.4, 6]} />
                  <meshBasicMaterial
                    color="#c084fc"
                    transparent
                    opacity={0.52}
                    toneMapped={false}
                  />
                </mesh>
              </group>
            ))}
          </group>
        </React.Fragment>
      ))}

      {/* Realistic Multi-Layer Energy Beam (White-Hot Core + Additive Plasma Sheath + Muzzle Flare + Spiral Vortex Rings) */}
      <group ref={beamGroupRef} visible={false}>
        {/* Blazing Muzzle Energy Flare Sphere at Caster Hands */}
        <mesh position={[0, 0, 0.9]}>
          <sphereGeometry args={[2.35, 14, 12]} />
          <meshBasicMaterial
            color="#ffffff"
            transparent
            opacity={0.95}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            toneMapped={false}
          />
        </mesh>
        <mesh ref={beamCoreRef} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.92, 1.38, 1, 14]} />
          <meshBasicMaterial color="#ffffff" toneMapped={false} />
        </mesh>
        <mesh
          ref={beamOuterRef}
          rotation={[Math.PI / 2, 0, 0]}
          position={[0, 0, 32]}>
          <cylinderGeometry args={[2.25, 3.1, 64, 16, 1, true]} />
          <meshBasicMaterial
            color="#38bdf8"
            transparent
            opacity={0.62}
            side={THREE.DoubleSide}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            toneMapped={false}
          />
        </mesh>
        {/* 10 Fast-Moving Additive Plasma Vortex Rings Racing Down the Beam */}
        {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((rIdx) => (
          <mesh
            key={`bhlx-${rIdx}`}
            ref={(el) => {
              beamHelixRefs.current[rIdx] = el;
            }}
            position={[0, 0, 2 + rIdx * 6]}>
            <torusGeometry args={[2.65, 0.22, 6, 18]} />
            <meshBasicMaterial
              color={rIdx % 2 === 0 ? '#7dd3fc' : '#ffffff'}
              transparent
              opacity={0.92}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              toneMapped={false}
            />
          </mesh>
        ))}
      </group>

      {/* Kinetic Mach-Pressure Cones (28-segment smooth translucent supersonic veils with fade-out) */}
      <group ref={coneBlastRef} visible={false}>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <coneGeometry args={[2.1, 15, 28, 1, true]} />
          <meshBasicMaterial
            map={AssetCache.machConeTex}
            color="#ffffff"
            transparent
            opacity={0.48}
            side={THREE.DoubleSide}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
            toneMapped={false}
          />
        </mesh>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <coneGeometry args={[3.9, 13.5, 28, 1, true]} />
          <meshBasicMaterial
            map={AssetCache.machConeTex}
            color="#fef08a"
            transparent
            opacity={0.3}
            side={THREE.DoubleSide}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
            toneMapped={false}
          />
        </mesh>
      </group>

      {/* Vector Coil Grapple Line */}
      <mesh ref={grappleMeshRef} visible={false}>
        <cylinderGeometry args={[0.11, 0.11, 1, 8]} />
        <meshBasicMaterial color="#facc15" toneMapped={false} />
      </mesh>

      {/* Kaze Blocky AI Holo-Decoys with Trailing Neon-Orange Motion Ribbons */}
      {decoysRef.current.map((_, idx) => (
        <group
          key={`dec-${idx}`}
          ref={(el) => {
            decoyRefs.current[idx] = el;
          }}
          visible={false}>
          <mesh position={[0, 1.15, 0]}>
            <boxGeometry args={[0.72, 0.9, 0.42]} />
            <meshBasicMaterial color="#22d3ee" transparent opacity={0.85} toneMapped={false} />
          </mesh>
          <mesh position={[0, 1.88, 0]}>
            <boxGeometry args={[0.5, 0.48, 0.48]} />
            <meshBasicMaterial color="#cffafe" toneMapped={false} />
          </mesh>
          {/* Neon-Orange Motion Ribbon Trailing Behind Streaking Decoy */}
          <mesh position={[0, 1.25, 1.1]} rotation={[Math.PI / 2, 0, 0]}>
            <coneGeometry args={[0.38, 2.2, 6, 1, true]} />
            <meshBasicMaterial
              color="#fb923c"
              transparent
              opacity={0.78}
              side={THREE.DoubleSide}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              toneMapped={false}
            />
          </mesh>
        </group>
      ))}

      {/* Physics Parked Cars (turn charred & stay overturned smoking/burning!) */}
      {carsRef.current.map((car, idx) => (
        <group
          key={`car-${car.id}`}
          ref={(el) => {
            carRefs.current[idx] = el;
          }}
          position={[car.x, car.y, car.z]}
          rotation={[0, car.rotY, 0]}>
          <ParkedCarVisual
            color={car.color}
            bodyMatRef={(m) => {
              carBodyMatsRef.current[idx] = m;
            }}
            roofMatRef={(m) => {
              carRoofMatsRef.current[idx] = m;
            }}
          />
        </group>
      ))}

      {/* Destructible Crates (shadows OFF on small props!) */}
      <instancedMesh
        ref={crateMeshRef}
        args={[undefined, undefined, Math.max(1, cratesRef.current.length)]}
        castShadow={false}
        receiveShadow={false}>
        <boxGeometry args={[1.2, 1.2, 1.2]} />
        <meshStandardMaterial roughness={0.68} metalness={0.12} />
      </instancedMesh>

      {/* Pooled GPU-Instanced Projectiles, Particles, Spark Streaks & Expanding Energy Rings (shadows OFF!) */}
      <instancedMesh
        ref={projMeshRef}
        args={[undefined, undefined, MAX_PROJECTILES]}
        castShadow={false}
        receiveShadow={false}
        frustumCulled={false}>
        <dodecahedronGeometry args={[1, 0]} />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
      <instancedMesh
        ref={particleMeshRef}
        args={[AssetCache.unitBox, undefined, MAX_PARTICLES]}
        castShadow={false}
        receiveShadow={false}
        frustumCulled={false}>
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
      <instancedMesh
        ref={sparkMeshRef}
        args={[AssetCache.unitPlane, undefined, MAX_SPARKS]}
        castShadow={false}
        receiveShadow={false}
        frustumCulled={false}>
        <meshBasicMaterial
          map={AssetCache.emberSparkTex}
          transparent
          opacity={0.96}
          side={THREE.DoubleSide}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          toneMapped={false}
        />
      </instancedMesh>
      <instancedMesh
        ref={ringInstMeshRef}
        args={[AssetCache.unitPlane, undefined, MAX_RINGS]}
        castShadow={false}
        receiveShadow={false}
        frustumCulled={false}>
        <meshBasicMaterial
          map={AssetCache.shockwaveRingTex}
          color="#ffffff"
          transparent
          opacity={0.94}
          side={THREE.DoubleSide}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          toneMapped={false}
        />
      </instancedMesh>
      {/* Single-Draw-Call GLSL Tapered Anime Blade & Impact Slash Crescents */}
      {slashesRef.current.map((_, idx) => (
        <mesh
          key={`sl-${idx}`}
          ref={(el) => {
            slashRefs.current[idx] = el;
          }}
          geometry={slashGeo}
          material={slashMats[idx]}
          visible={false}
          frustumCulled={false}
        />
      ))}
      {/* Single-Draw-Call GLSL Hollow Fresnel Shockwave & Explosion Domes */}
      {domesRef.current.map((_, idx) => (
        <mesh
          key={`dm-${idx}`}
          ref={(el) => {
            domeRefs.current[idx] = el;
          }}
          geometry={domeGeo}
          material={domeMats[idx]}
          visible={false}
          frustumCulled={false}
        />
      ))}
      {cratersRef.current.map((_, idx) => (
        <mesh
          key={`cr-${idx}`}
          ref={(el) => {
            craterRefs.current[idx] = el;
          }}
          visible={false}>
          <planeGeometry args={[2, 2]} />
          <meshBasicMaterial
            map={craterTex}
            transparent
            depthWrite={false}
            toneMapped={false}
          />
        </mesh>
      ))}
    </group>
  );
}

// ============================================================================
// WebGL Context Probe & Error Boundary
// ============================================================================
function canCreateWebGLContext(): boolean {
  if (typeof document === 'undefined') return true;
  try {
    const probeCanvas = document.createElement('canvas');
    probeCanvas.width = 1;
    probeCanvas.height = 1;
    const gl = probeCanvas.getContext('webgl2');
    if (!gl) return false;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    probeCanvas.width = 0;
    probeCanvas.height = 0;
    return true;
  } catch {
    return false;
  }
}

function WebGlUnavailableFallback() {
  return (
    <div
      role="alert"
      className="w-full h-full flex items-center justify-center bg-zinc-950 text-zinc-300 p-6 text-center text-sm">
      3D graphics unavailable on this device or browser tab.
    </div>
  );
}

const WEBGL_CONTEXT_ERROR_RE = /webgl2? context/i;

class CanvasErrorBoundary extends Component<
  {readonly children: React.ReactNode},
  {readonly error: Error | null}
> {
  state: {readonly error: Error | null} = {error: null};
  static getDerivedStateFromError(error: Error) {
    return {error};
  }
  componentDidCatch(error: Error): void {
    if (WEBGL_CONTEXT_ERROR_RE.test(error?.message ?? '')) console.error(error);
  }
  render(): React.ReactNode {
    const {error} = this.state;
    if (error) {
      if (!WEBGL_CONTEXT_ERROR_RE.test(error.message ?? '')) throw error;
      return <WebGlUnavailableFallback />;
    }
    return this.props.children;
  }
}

const STATIC_CAMERA_CONFIG = {
  fov: getConfig('fov'),
  near: 0.2,
  far: 1100,
  position: [0, 7, 36] as [number, number, number],
};
const STATIC_DPR_HIGH: [number, number] = [1, 1.25];
const STATIC_DPR_STD: [number, number] = [1, 1];
const STATIC_SCENE_CONFIG = {background: new THREE.Color(THEME.skyHex)};

export interface GameProps {
  gameState: GameState;
  setGameState: React.Dispatch<React.SetStateAction<GameState>>;
  exitChat: (payload: Record<string, unknown>) => Promise<void>;
  gameStateRef: MutableRefObject<GameState>;
  externalInputRef?: MutableRefObject<InputSnapshot>;
  touchRef: MutableRefObject<TouchState>;
  selectedHero: HeroId;
  partnerHero: HeroId;
  allyMode: AllyMode;
  onHotSwapHeroes: (newMain: HeroId, newPartner: HeroId) => void;
  emergencyBackupHero: HeroId | null;
  emergencyBackupNonce: number;
  onEmergencyBackupTrigger: (open: boolean) => void;
  dynamicCamEnabled: boolean;
  onToggleDynamicCam: () => void;
  waveNumber: number;
  waveJumpNonce: number;
  lightingPreset: LightingPreset;
  weatherMode: WeatherMode;
  onCycleWeather: () => void;
  graphicsQuality: GraphicsQuality;
  onCycleGraphicsQuality: () => void;
  fpsDomRef?: MutableRefObject<HTMLSpanElement | null>;
  resetCitySignal: number;
  collapseNearestSignal?: number;
  victoryPoseSignal?: number;
  victoryPoseSkipSignal?: number;
  victoryShowcaseActive?: boolean;
  onToggleSandbox: () => void;
  upgradesRef: MutableRefObject<WaveUpgradesState>;
  fullHealSignal: number;
  onBossDefeated: (defeatedWave: number) => void;
  isPaused: boolean;
  onTogglePauseMenu: () => void;
  assistOnRef: MutableRefObject<boolean>;
  hudTelemetryRef: MutableRefObject<HudTelemetry>;
  onHudSync: () => void;
  isOverlayVisible: boolean;
  selectStageControlRef: MutableRefObject<ShowcaseStageControl>;
  selectShowP2: boolean;
}

export function Game({
  gameState,
  setGameState,
  exitChat,
  gameStateRef,
  externalInputRef,
  touchRef,
  selectedHero,
  partnerHero,
  allyMode,
  onHotSwapHeroes,
  emergencyBackupHero,
  emergencyBackupNonce,
  onEmergencyBackupTrigger,
  dynamicCamEnabled,
  onToggleDynamicCam,
  waveNumber,
  waveJumpNonce,
  lightingPreset,
  weatherMode,
  onCycleWeather,
  graphicsQuality,
  onCycleGraphicsQuality,
  fpsDomRef,
  resetCitySignal,
  collapseNearestSignal = 0,
  victoryPoseSignal = 0,
  victoryPoseSkipSignal = 0,
  victoryShowcaseActive = false,
  onToggleSandbox,
  upgradesRef,
  fullHealSignal,
  onBossDefeated,
  isPaused,
  onTogglePauseMenu,
  assistOnRef,
  hudTelemetryRef,
  onHudSync,
  isOverlayVisible,
  selectStageControlRef,
  selectShowP2,
}: GameProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useInput(containerRef, {enabled: true, externalInputRef});
  const [webGlAvailable, setWebGlAvailable] = useState(canCreateWebGLContext);
  const darkMoodRef = useRef(0);
  const ultDimRef = useRef(0);
  const lightningFlashRef = useRef(0);
  const sharedPlayerPosRef = useRef(new THREE.Vector3(0, 0, 26));

  const handleCanvasClick = useCallback(() => {
    if (
      gameStateRef.current.status !== 'PLAYING' ||
      isPaused ||
      isOverlayVisible ||
      touchRef.current.usingTouch
    ) {
      return;
    }
    gameAudio.resume();
    const canvas = containerRef.current?.querySelector('canvas');
    if (canvas && !document.pointerLockElement && canvas.requestPointerLock) {
      try {
        Promise.resolve(canvas.requestPointerLock()).catch(() => {});
      } catch {
        // Ignore
      }
    }
  }, [gameStateRef, isPaused, isOverlayVisible, touchRef]);

  const isSoftwareGl = useMemo(() => detectSoftwareWebGL(), []);
  const graphicsBudget = useMemo(
    () => resolveGraphicsBudget(graphicsQuality, isSoftwareGl),
    [graphicsQuality, isSoftwareGl],
  );

  const createGlRenderer = useCallback(
    (defaultProps: Record<string, unknown>) => {
      try {
        const useAA = !isSoftwareGl;
        const context =
          !defaultProps.context &&
          defaultProps.canvas instanceof HTMLCanvasElement
            ? (defaultProps.canvas.getContext('webgl2', {
                alpha: false,
                antialias: useAA,
                powerPreference: 'high-performance',
                preserveDrawingBuffer: false,
              }) ?? undefined)
            : undefined;
        const renderer = new THREE.WebGLRenderer({
          ...defaultProps,
          ...(context ? {context} : {}),
          alpha: false,
          antialias: useAA,
          powerPreference: 'high-performance',
          preserveDrawingBuffer: false,
        });
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.08;
        renderer.shadowMap.enabled = !isSoftwareGl;
        renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        return renderer;
      } catch (err) {
        console.error(err);
        setWebGlAvailable(false);
        return new Promise<never>(() => {});
      }
    },
    [isSoftwareGl],
  );

  return (
    <div
      ref={containerRef}
      onClick={handleCanvasClick}
      className="w-full h-full canvas-wrapper relative">
      {webGlAvailable ? (
        <CanvasErrorBoundary>
          <Canvas
            shadows={graphicsBudget.shadowsEnabled ? 'soft' : false}
            dpr={graphicsBudget.maxDpr}
            camera={STATIC_CAMERA_CONFIG}
            gl={createGlRenderer}
            scene={STATIC_SCENE_CONFIG}>
            <FpsAndQualityController
              graphicsQuality={graphicsQuality}
              fpsDomRef={fpsDomRef}
            />
            <Suspense fallback={null}>
              {gameState.status === 'START' ? (
                <CharacterSelectStage
                  p1Hero={selectedHero}
                  p2Hero={partnerHero}
                  showP2={selectShowP2}
                  controlRef={selectStageControlRef}
                />
              ) : (
                <>
                  <DynamicLighting
                    lightingPreset={lightingPreset}
                    weatherMode={weatherMode}
                    graphicsQuality={graphicsQuality}
                    waveNumber={waveNumber}
                    playerPosRef={sharedPlayerPosRef}
                    darkMoodRef={darkMoodRef}
                    ultDimRef={ultDimRef}
                    lightningFlashRef={lightningFlashRef}
                  />

                  <Scene
                    gameState={gameState}
                    setGameState={setGameState}
                    inputRef={inputRef}
                    touchRef={touchRef}
                    exitChat={exitChat}
                    gameStateRef={gameStateRef}
                    selectedHero={selectedHero}
                    partnerHero={partnerHero}
                    allyMode={allyMode}
                    onHotSwapHeroes={onHotSwapHeroes}
                    emergencyBackupHero={emergencyBackupHero}
                    emergencyBackupNonce={emergencyBackupNonce}
                    onEmergencyBackupTrigger={onEmergencyBackupTrigger}
                    dynamicCamEnabled={dynamicCamEnabled}
                    onToggleDynamicCam={onToggleDynamicCam}
                    waveNumber={waveNumber}
                    waveJumpNonce={waveJumpNonce}
                    lightingPreset={lightingPreset}
                    weatherMode={weatherMode}
                    onCycleWeather={onCycleWeather}
                    graphicsQuality={graphicsQuality}
                    onCycleGraphicsQuality={onCycleGraphicsQuality}
                    sharedPlayerPosRef={sharedPlayerPosRef}
                    darkMoodRef={darkMoodRef}
                    ultDimRef={ultDimRef}
                    lightningFlashRef={lightningFlashRef}
                    resetCitySignal={resetCitySignal}
                    collapseNearestSignal={collapseNearestSignal}
                    victoryPoseSignal={victoryPoseSignal}
                    victoryPoseSkipSignal={victoryPoseSkipSignal}
                    victoryShowcaseActive={victoryShowcaseActive}
                    onToggleSandbox={onToggleSandbox}
                    upgradesRef={upgradesRef}
                    fullHealSignal={fullHealSignal}
                    onBossDefeated={onBossDefeated}
                    isPaused={isPaused}
                    onTogglePauseMenu={onTogglePauseMenu}
                    assistOnRef={assistOnRef}
                    hudTelemetryRef={hudTelemetryRef}
                    onHudSync={onHudSync}
                    isOverlayVisible={isOverlayVisible}
                  />
                </>
              )}

              {/* Half-Resolution Bloom on GPU HIGH/MEDIUM; Direct renderer.render on FAST & software WebGL for max FPS! */}
              {graphicsBudget.bloomEnabled && (
                <EffectComposer multisampling={0} resolutionScale={0.5}>
                  <Bloom
                    luminanceThreshold={0.85}
                    luminanceSmoothing={0.25}
                    intensity={0.55}
                    radius={0.38}
                    mipmapBlur
                    resolutionScale={0.5}
                  />
                </EffectComposer>
              )}
            </Suspense>
          </Canvas>
        </CanvasErrorBoundary>
      ) : (
        <WebGlUnavailableFallback />
      )}
    </div>
  );
}
