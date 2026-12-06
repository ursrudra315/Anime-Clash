// tslint:disable
/* eslint-disable */
/** 3D Vector. */
export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

/** 3D Position as a tuple. */
export type Position3D = [number, number, number];

/** Represents an object in the 3D scene. */
export interface Entity3D {
  id: string | number;
  type?: string;
  position: Vec3 | Position3D;
  rotation?: Vec3 | Position3D;
  scale?: Vec3 | Position3D;
  velocity?: Vec3;
  active?: boolean;
  [key: string]: any;
}

/** Represents a particle in a particle system. */
export interface Particle {
  id: string | number;
  position: Vec3 | Position3D;
  velocity?: Vec3 | Position3D;
  life: number;
  maxLife: number;
  color?: string;
  size?: number;
  [key: string]: any;
}

/** 6 Playable Stylized Heroes. */
export type HeroId =
  | 'titan'
  | 'solaris'
  | 'kaze'
  | 'vector'
  | 'aether'
  | 'kensai';

export type LightingPreset = 'day' | 'sunset' | 'night';

export type AllyMode = 'always' | 'summon';

export type WeatherMode = 'auto' | 'storm' | 'clear';

export type GraphicsQuality = 'high' | 'medium' | 'fast';

export type DefeatReplayPhase = 'none' | 'freeze' | 'rewind' | 'replay';

/** 7 Unique Boss Rush Villain Archetypes across 10 Campaign Waves + Endless. */
export type BossKind =
  | 'cyberBruiser'
  | 'cyberSamurai'
  | 'titanMech'
  | 'voidOverlord'
  | 'stormPhantom'
  | 'magmaBerserker'
  | 'frostSovereign';

export type WaveUpgradeId = 'damage' | 'mobility' | 'recovery';

export interface WaveUpgradeDef {
  id: WaveUpgradeId;
  title: string;
  subtitle: string;
  badge: string;
  accent: string;
}

export interface WaveUpgradesState {
  damageStacks: number;
  mobilityStacks: number;
  cooldownStacks: number;
}

export interface HeroAbilityInfo {
  name: string;
  keyLabel: string;
  cooldown: number;
  summary: string;
}

export interface HeroDef {
  id: HeroId;
  keyNum: string;
  name: string;
  codename: string;
  tagline: string;
  accentColor: string;
  secondaryColor: string;
  stats: {power: number; speed: number; vitality: number};
  traversalSummary: string;
  primary: HeroAbilityInfo;
  skill: HeroAbilityInfo;
  ultimate: HeroAbilityInfo;
  special: HeroAbilityInfo;
}

export interface BossWaveDef {
  waveNum: number;
  kind: BossKind;
  name: string;
  title: string;
  accentColor: string;
  baseHp: number;
  summary: string;
}

export type BuildingArchStyle =
  | 'glassTower'
  | 'cyberTower'
  | 'concreteMidrise'
  | 'commercialPlaza'
  | 'twinSpire';

export interface BuildingData {
  id: string;
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  paletteIdx: number;
  archStyle: BuildingArchStyle;
  tierCount: number;
  hasSpire: boolean;
  hasHelipad: boolean;
  roofTrimColor: string;
  hasCrown?: boolean;
  hasBillboard?: boolean;
  billboardIdx?: number;
  billboardSide?: number;
  awningColor?: string;
  podiumHeight?: number;
}

export interface FloatingDamage {
  id: number;
  x: number;
  y: number;
  z: number;
  amount: number;
  label?: string;
  color: string;
  life: number;
  maxLife: number;
}

export interface VillainHudSlot {
  id: number;
  kind: BossKind;
  name: string;
  title: string;
  accentColor: string;
  hp: number;
  maxHp: number;
  level: number;
  alive: boolean;
  superArmor: boolean;
}

export interface HudTelemetry {
  hp: number;
  maxHp: number;
  energy: number;
  score: number;
  heroId: HeroId;
  waveNumber: number;
  endlessCycle: number;
  bossKind: BossKind;
  bossName: string;
  bossTitle: string;
  bossHp: number;
  bossMaxHp: number;
  bossActive: boolean;
  bossEntranceTimer: number; // >0 shows dramatic 2.5s Boss Entrance Banner
  isFlying: boolean;
  isGrappling: boolean;
  leapCharge: number;
  pointerLocked: boolean;
  cdPrimary: number;
  cdSkill: number;
  cdDash: number;
  cdSpecial: number;
  lockedOn: boolean;
  isBlocking: boolean;
  parryPopupTimer: number;
  awakeningGauge: number;
  awakeningActive: boolean;
  awakeningRemaining: number;
  awakeningZoomTimer: number;
  bossPhase2: boolean;
  bossPhase2BannerTimer: number;
  clashActive: boolean;
  clashProgress: number; // 0..100 (50 neutral, 100 win, 0 lose)
  clashTimer: number;
  cinematicTimer: number; // 0.9s Q Ultimate cinematic letterbox & cut-in banner!
  cinematicBannerText: string;
  isPowerCharging: boolean; // Hold V manual power charge
  chromaticFlash: number; // 90ms impact frame flash
  koGraphicTimer: number; // 0.28s signature K.O. flash on Titan Q defeat
  dramaticFinishReady: boolean; // Boss < 15% HP: shows PRESS [X] — DRAMATIC FINISH!
  dramaticKoTimer: number; // >0 during 2.8s Dramatic KO finisher cinematic
  dramaticKoTitle: string;
  dramaticKoBwFlash: number; // 220ms stark B&W high-contrast + huge red K.O.! frame
  dramaticKoWhiteFlash: number; // 120ms stark white impact flash
  dramaticKoEmeraldTint: number; // Deep emerald cinematic tint during Kensai finisher
  // 2-Hero Partner / Ally AI Telemetry
  partnerId: HeroId;
  partnerHp: number;
  partnerMaxHp: number;
  partnerActive: boolean;
  partnerDowned: boolean;
  partnerReviveTimer: number;
  partnerSummonRemaining: number;
  partnerSummonCd: number;
  allyMode: AllyMode;
  hotSwapCd: number;
  tagSwapFlash: number;
  tagUltTimer: number;
  tagUltHero1: HeroId;
  tagUltHero2: HeroId;
  // Multi-Villain Wave Tracker, Left Attack Callouts, Emergency Backup & Dynamic Camera
  villains: VillainHudSlot[];
  waveSquadBanner: string;
  attackCalloutText: string;
  attackCalloutSub: string;
  attackCalloutColor: string;
  attackCalloutTimer: number;
  emergencyBackupOpen: boolean;
  dynamicCamEnabled: boolean;
  // 4.5s Cinematic Movie-Style Hero Intro Cutscene
  introActive: boolean;
  introElapsed: number;
  introLetterboxPct: number; // 0..12% top/bottom cinema bars
  introTitleVisible: boolean;
  // 2.5s Royal Cinematic Villain Entrance
  royalIntroActive: boolean;
  royalIntroTitle: string;
  royalIntroSub: string;
  royalIntroAccent: string;
  royalIntroLetterboxPct: number;
  weatherMode: WeatherMode;
  // Collapsing Skyscrapers + Villain-Side Defeat Replay + Villain Signature Moves
  collapsedBuildingsCount: number;
  defeatReplayPhase: DefeatReplayPhase;
  defeatReplayProgress: number;
  defeatVillainName: string;
  defeatMoveName: string;
  defeatAccentColor: string;
  villainSigWarnTimer: number;
  villainSigWarnText: string;
  villainSigActive: boolean;
  villainSigTitle: string;
  villainSigSub: string;
  villainSigAccent: string;
  // Dynamic Stylized Impact Frame & HUD Ability Cast Pop
  impactFrameTimer: number; // 70-110ms crisp B&W or inverted impact frame
  impactFrameInverted: boolean;
  lastCastKey: string; // 'LMB' | 'E' | 'Q' | 'Shift' | 'RMB' | ''
  lastCastTimer: number;
  hitFlash: number;
  impactFlash: number;
  dodgeFlash: number;
  speedLines: number;
  bannerText: string;
  // 3D Victory Pose Sequence Telemetry
  victoryPoseActive: boolean;
  victoryPoseElapsed: number;
  victoryPoseHeroId: HeroId;
  victoryPoseWave: number;
  victoryPoseFinal: boolean;
}
