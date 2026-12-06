import {MusicTrack} from './utils/helper';
import type {BossKind, BossWaveDef, HeroDef, HeroId, WaveUpgradeDef} from './types';

/** Stylized Sunset-to-Neon-Dusk Metropolis Boss Rush Theme. */
export const THEME = {
  fontFamily: "'Rajdhani', 'Orbitron', system-ui, sans-serif",
  displayFont: "'Orbitron', 'Rajdhani', system-ui, sans-serif",
  skyHex: '#23174d',
  fogHex: '#d97a54',
  accentGold: '#fbbf24',
  accentCyan: '#22d3ee',
  accentCoral: '#fb7185',
  accentViolet: '#c084fc',
  panelBg: '#0b1020',
  panelBorder: '#334155',
} as const;

/** Game configuration schema. */
export const CONFIG = {
  title: {
    value: 'ANIME LEGENDS: CLASH',
    type: 'string',
    label: 'Game Title',
    group: 'Game',
  },
  baseCanvasWidth: {
    value: 1280,
    type: 'number',
    label: 'Base Canvas Width',
    group: 'Game',
  },
  baseCanvasHeight: {
    value: 720,
    type: 'number',
    label: 'Base Canvas Height',
    group: 'Game',
  },
  fov: {
    value: 62,
    type: 'number',
    label: 'Field of View',
    group: 'Camera',
    min: 45,
    max: 90,
    step: 1,
  },
  cameraX: {value: 0, type: 'number', label: 'Camera X', group: 'Camera'},
  cameraY: {value: 5.5, type: 'number', label: 'Camera Y', group: 'Camera'},
  cameraZ: {value: 10.5, type: 'number', label: 'Camera Z', group: 'Camera'},
  backgroundColor: {
    value: '#23174d',
    type: 'color',
    label: 'Background Color',
    group: 'Visuals',
  },
  primaryColor: {
    value: '#fbbf24',
    type: 'color',
    label: 'Primary Color',
    group: 'Visuals',
  },
  fontFamily: {
    value: "'Rajdhani', system-ui, sans-serif",
    type: 'string',
    label: 'Font Family',
    group: 'Visuals',
  },
  ambientColor: {
    value: '#d8c8f8',
    type: 'color',
    label: 'Ambient Light Color',
    group: 'Visuals',
  },
  ambientIntensity: {
    value: 1.6,
    type: 'number',
    label: 'Ambient Intensity',
    group: 'Visuals',
    min: 0.5,
    max: 4,
    step: 0.1,
  },
  sunColor: {
    value: '#ffd28e',
    type: 'color',
    label: 'Sun Color',
    group: 'Visuals',
  },
  sunIntensity: {
    value: 4.8,
    type: 'number',
    label: 'Sun Intensity',
    group: 'Visuals',
    min: 1,
    max: 8,
    step: 0.2,
  },
  hemiSkyColor: {
    value: '#5b6ce6',
    type: 'color',
    label: 'Hemisphere Sky Color',
    group: 'Visuals',
  },
  hemiGroundColor: {
    value: '#874c3b',
    type: 'color',
    label: 'Hemisphere Ground Color',
    group: 'Visuals',
  },
  hemiIntensity: {
    value: 1.4,
    type: 'number',
    label: 'Hemisphere Intensity',
    group: 'Visuals',
    min: 0.2,
    max: 2.5,
    step: 0.1,
  },
  gravity: {
    value: -28,
    type: 'number',
    label: 'Gravity',
    group: 'Physics',
    min: -45,
    max: -12,
    step: 1,
  },
  moveSpeed: {
    value: 28.5,
    type: 'number',
    label: 'Hero Sprint Speed',
    group: 'Physics',
    min: 10,
    max: 48,
    step: 0.5,
  },
  jumpPower: {
    value: 16.5,
    type: 'number',
    label: 'Base Jump Impulse',
    group: 'Physics',
    min: 10,
    max: 28,
    step: 1,
  },
  playerMaxHealth: {
    value: 220,
    type: 'number',
    label: 'Hero Max Health',
    group: 'Rules',
    min: 100,
    max: 400,
    step: 20,
  },
  ultimateChargeRate: {
    value: 1.15,
    type: 'number',
    label: 'Ultimate Charge Rate',
    group: 'Rules',
    min: 0.5,
    max: 2.5,
    step: 0.1,
  },
  enemyDamageScale: {
    value: 1.0,
    type: 'number',
    label: 'Boss Damage Scale',
    group: 'Rules',
    min: 0.4,
    max: 2.0,
    step: 0.1,
  },
  trafficCount: {
    value: 18,
    type: 'number',
    label: 'Physics Parked Cars',
    group: 'World',
    min: 8,
    max: 28,
    step: 2,
  },
  touchDeadZone: {value: 0.14, type: 'number', label: 'Touch Stick Dead Zone', group: 'CONTROLS'},
  touchSteerExpo: {value: 1.5, type: 'number', label: 'Touch Stick Curve', group: 'CONTROLS'},
  steerRate: {value: 13, type: 'number', label: 'Turn Response Rate', group: 'CONTROLS'},
  steerReturnRate: {value: 18, type: 'number', label: 'Turn Return Rate', group: 'CONTROLS'},
  stickRadiusPx: {value: 58, type: 'number', label: 'Touch Stick Radius', group: 'CONTROLS'},
  autoAccelerateOnTouch: {value: false, type: 'boolean', label: 'Auto Sprint On Touch', group: 'CONTROLS'},
  aimAssistDegrees: {value: 14, type: 'number', label: 'Aim Assist Cone', group: 'CONTROLS'},
  targetFPS: {value: 60, type: 'number', label: 'Target FPS', group: 'System'},
  stepMs: {value: 1000 / 60, type: 'number', label: 'Step MS', group: 'System'},
  maxSubSteps: {value: 5, type: 'number', label: 'Max Sub Steps', group: 'System'},
  defaultMusicVolume: {value: 0.18, type: 'number', label: 'Default Music Volume', group: 'Audio'},
  defaultSfxVolume: {value: 0.65, type: 'number', label: 'Default SFX Volume', group: 'Audio'},
  backgroundMusicUrl: {value: '', type: 'string', label: 'Background Music URL', group: 'Audio'},
};

const {playgroundConfig} = globalThis as {
  playgroundConfig?: Record<string, unknown>;
};
if (playgroundConfig) {
  for (const [key, value] of Object.entries(playgroundConfig)) {
    if (key in CONFIG) {
      Object.assign(CONFIG[key as keyof typeof CONFIG], {value});
    }
  }
}

export type ConfigKey = keyof typeof CONFIG;

export function getConfig<K extends ConfigKey>(
  key: K,
): (typeof CONFIG)[K]['value'] {
  return CONFIG[key].value;
}

export const PRESETS = {};

/** 6 Iconic Anime Battle Heroes. */
export const HERO_LIST: readonly HeroDef[] = [
  {
    id: 'titan',
    keyNum: '1',
    name: 'SAITAMA',
    codename: 'Caped Baldy',
    tagline: 'Charged super-leaps & city-shaking serious shockwave fists.',
    accentColor: '#facc15',
    secondaryColor: '#dc2626',
    stats: {power: 99, speed: 92, vitality: 98},
    traversalSummary: 'Fast Sprint + Hold Space for Charged Super-Leap',
    primary: {
      name: 'Normal Punches',
      keyLabel: 'LMB',
      cooldown: 0.34,
      summary: '4-hit animated punch combo with white shockwave rings.',
    },
    skill: {
      name: 'Consecutive Punches',
      keyLabel: 'E',
      cooldown: 3.4,
      summary: 'Rapid arm oscillation + flickering afterimage fists.',
    },
    ultimate: {
      name: 'Serious Punch',
      keyLabel: 'Q',
      cooldown: 0,
      summary: 'Shadowed windup -> lunging punch, hit-stop & massive golden cone.',
    },
    special: {
      name: 'Serious Sidestep',
      keyLabel: 'Shift',
      cooldown: 1.4,
      summary: 'Invulnerable dash-dodge leaving glowing afterimage.',
    },
  },
  {
    id: 'solaris',
    keyNum: '2',
    name: 'GOKU',
    codename: 'Saiyan Warrior',
    tagline: 'Supersonic 3D flight, Instant Transmission & Kamehameha waves.',
    accentColor: '#f97316',
    secondaryColor: '#2563eb',
    stats: {power: 96, speed: 96, vitality: 90},
    traversalSummary: 'Double-Tap Space 3D Flight + RMB Instant Transmission',
    primary: {
      name: 'Ki Blasts',
      keyLabel: 'LMB',
      cooldown: 0.2,
      summary: 'Alternating open-palm high-velocity energy blasts.',
    },
    skill: {
      name: 'Meteor Rush',
      keyLabel: 'E',
      cooldown: 3.2,
      summary: 'Leans horizontally forward wrapped in a glowing golden ki cone.',
    },
    ultimate: {
      name: 'Kamehameha',
      keyLabel: 'Q',
      cooldown: 0,
      summary: 'Hip-cupped blue ki orb charge -> snaps forward firing thick beam.',
    },
    special: {
      name: 'Instant Transmission',
      keyLabel: 'RMB',
      cooldown: 1.5,
      summary: 'Instant short-range teleport dash along aim vector.',
    },
  },
  {
    id: 'kaze',
    keyNum: '3',
    name: 'NARUTO',
    codename: 'Seventh Shinobi',
    tagline: 'Shadow Clone squads, high double-jumps & spiraling Rasengans.',
    accentColor: '#fb923c',
    secondaryColor: '#22d3ee',
    stats: {power: 91, speed: 96, vitality: 88},
    traversalSummary: 'Fast Shinobi Sprint + High Double-Jump',
    primary: {
      name: 'Shinobi Combo',
      keyLabel: 'LMB',
      cooldown: 0.26,
      summary: '4-hit martial arts & glowing chakra kunai fan combo.',
    },
    skill: {
      name: 'Shadow Clones',
      keyLabel: 'E',
      cooldown: 4.8,
      summary: 'Crossed-arm seal -> smoke burst spawning 3 AI shadow clones.',
    },
    ultimate: {
      name: 'Rasenshuriken',
      keyLabel: 'Q',
      cooldown: 0,
      summary: 'Raises spinning cyan wind vortex overhead -> overhand blast throw.',
    },
    special: {
      name: 'Body Flicker',
      keyLabel: 'Shift',
      cooldown: 1.3,
      summary: 'High-speed invulnerable dash leaving cyan afterimage.',
    },
  },
  {
    id: 'vector',
    keyNum: '4',
    name: 'LUFFY',
    codename: 'Straw Hat Captain',
    tagline: 'Rubber rocket zips, 6x stretch punches & fiery Gear slams.',
    accentColor: '#ef4444',
    secondaryColor: '#eab308',
    stats: {power: 94, speed: 92, vitality: 94},
    traversalSummary: 'RMB Rubber Rocket Zip toward buildings or Boss',
    primary: {
      name: 'Gum-Gum Pistol',
      keyLabel: 'LMB',
      cooldown: 0.36,
      summary: 'Right forearm pulls back then shoots 6x forward elastically.',
    },
    skill: {
      name: 'Gum-Gum Gatling',
      keyLabel: 'E',
      cooldown: 3.6,
      summary: 'Rapid barrage of stretched glowing fist meshes in a cone.',
    },
    ultimate: {
      name: 'Red Roc Slam',
      keyLabel: 'Q',
      cooldown: 0,
      summary: 'Leaps up, scales right fist 4x in flames & slams crater wave.',
    },
    special: {
      name: 'Rubber Rocket',
      keyLabel: 'RMB',
      cooldown: 0.9,
      summary: 'Zips straight toward skyscrapers or the active boss.',
    },
  },
  {
    id: 'aether',
    keyNum: '5',
    name: 'GOJO',
    codename: 'Limitless Sorcerer',
    tagline: 'Infinity barriers, Lapse Blue vortices & Hollow Purple spheres.',
    accentColor: '#a855f7',
    secondaryColor: '#38bdf8',
    stats: {power: 98, speed: 95, vitality: 92},
    traversalSummary: 'Infinity Barrier (F/Shift pauses orbs) + Lapse Blue Pull',
    primary: {
      name: 'Limitless Strikes',
      keyLabel: 'LMB',
      cooldown: 0.24,
      summary: 'Fast 4-hit relaxed-stance palm strikes & kicks with cyan arcs.',
    },
    skill: {
      name: 'Lapse: Blue',
      keyLabel: 'E',
      cooldown: 3.8,
      summary: 'Swirling neon-blue gravity orb pulling boss, cars & rubble up.',
    },
    ultimate: {
      name: 'Hollow Purple',
      keyLabel: 'Q',
      cooldown: 0,
      summary: 'Fuses Red & Blue orbs into a 6-unit violet annihilation sphere.',
    },
    special: {
      name: 'Reversal: Red',
      keyLabel: 'RMB',
      cooldown: 1.4,
      summary: 'Dense glowing crimson force orb bursting with massive knockback.',
    },
  },
  {
    id: 'kensai',
    keyNum: '6',
    name: 'ZORO',
    codename: 'Pirate Hunter',
    tagline: 'Three-Sword Style katanas, Oni Giri X-dashes & Nine-Sword Asura.',
    accentColor: '#16a34a',
    secondaryColor: '#a855f7',
    stats: {power: 97, speed: 93, vitality: 93},
    traversalSummary: 'Oni Giri Blitz (E) + 1080 Pound Phoenix Waves (RMB)',
    primary: {
      name: 'Three-Sword Style',
      keyLabel: 'LMB',
      cooldown: 0.24,
      summary: 'Fast 4-hit spinning sword combo with emerald & violet arcs.',
    },
    skill: {
      name: 'Oni Giri',
      keyLabel: 'E',
      cooldown: 3.4,
      summary: '0.25s green eye glint -> blitz dash leaving delayed emerald X-arc.',
    },
    ultimate: {
      name: 'Dragon Twister',
      keyLabel: 'Q',
      cooldown: 0,
      summary: 'Ignites all 3 blades & unleashes a spiraling emerald scorch wave.',
    },
    special: {
      name: '1080 Pound Phoenix',
      keyLabel: 'RMB',
      cooldown: 1.5,
      summary: '360-deg spin launching 3 curved neon-green wind-arc waves.',
    },
  },
];

export const HERO_MAP: Record<HeroId, HeroDef> = {
  titan: HERO_LIST[0],
  solaris: HERO_LIST[1],
  kaze: HERO_LIST[2],
  vector: HERO_LIST[3],
  aether: HERO_LIST[4],
  kensai: HERO_LIST[5],
};

/** 3 Unique Dramatic Finishing Moves per Playable Hero (Key [X] Random/Cycle or [1/2/3] Choose!). */
export const HERO_FINISHERS: Record<HeroId, readonly [string, string, string]> = {
  titan: [
    'SERIOUS PUNCH!',
    'SERIOUS TABLE FLIP!',
    'OMNI-DIRECTIONAL SERIOUS PUNCH!',
  ],
  solaris: [
    'SUPER KAMEHAMEHA!',
    'DRAGON FIST!',
    'SPIRIT BOMB!',
  ],
  kaze: [
    'CLONE BARRAGE RASENGAN!',
    'TAILED BEAST BOMB!',
    'MULTI-SHADOW CLONE ASSAULT!',
  ],
  vector: [
    'BAJRANG GUN!',
    'RED HAWK GATLING!',
    'GUM-GUM WHITE STAMP!',
  ],
  aether: [
    'UNLIMITED VOID!',
    'HOLLOW PURPLE 200%!',
    'INFINITY COLLAPSE!',
  ],
  kensai: [
    'NINE-SWORD ASURA!',
    'KING OF HELL TORNADO!',
    'PURGATORY ONI GIRI!',
  ],
};

/** Total structured campaign levels before Endless Mode begins. */
export const TOTAL_CAMPAIGN_WAVES = 10;

/** 7 Distinct Villain Archetypes with Official Names, Ranks & Accent Colors. */
export const BOSS_WAVES: readonly BossWaveDef[] = [
  {
    waveNum: 1,
    kind: 'cyberBruiser',
    name: 'KAIRO',
    title: 'Cyber Enforcer',
    accentColor: '#ff2e4c',
    baseHp: 460,
    summary: 'High-speed melee rush with plasma baton combos & jump-slams.',
  },
  {
    waveNum: 2,
    kind: 'cyberSamurai',
    name: 'RYUJIN',
    title: 'Crimson Blade',
    accentColor: '#e11d48',
    baseHp: 620,
    summary: 'Flash-dash assassin firing crescent slash waves (triple fan Wave 3+).',
  },
  {
    waveNum: 3,
    kind: 'stormPhantom',
    name: 'VOLTUS',
    title: 'Storm Phantom',
    accentColor: '#06b6d4',
    baseHp: 740,
    summary: 'Supersonic lightning-blink striker summoning crackling thunderclap bolts.',
  },
  {
    waveNum: 4,
    kind: 'titanMech',
    name: 'TITAN-X',
    title: 'Heavy Juggernaut',
    accentColor: '#a855f7',
    baseHp: 880,
    summary: 'Armored tank with Super-Armor stomps & dual sweeping purple beams.',
  },
  {
    waveNum: 5,
    kind: 'magmaBerserker',
    name: 'IGNIS',
    title: 'Magma Berserker',
    accentColor: '#f97316',
    baseHp: 980,
    summary: 'Volcanic titan unleashing molten craters, lava meteor volleys & magma slams.',
  },
  {
    waveNum: 6,
    kind: 'voidOverlord',
    name: 'VEXUS',
    title: 'Cosmic Overlord',
    accentColor: '#7c3aed',
    baseHp: 1080,
    summary: 'Levitation tyrant summoning 5 sequential sprint-tracking lightning rings.',
  },
  {
    waveNum: 7,
    kind: 'frostSovereign',
    name: 'KRYOS',
    title: 'Frost Sovereign',
    accentColor: '#38bdf8',
    baseHp: 1180,
    summary: 'Levitating glacial monarch firing crystalline ice spears & Absolute Zero novas.',
  },
];

export const VILLAIN_DEF_MAP: Record<BossKind, BossWaveDef> = {
  cyberBruiser: BOSS_WAVES[0],
  cyberSamurai: BOSS_WAVES[1],
  stormPhantom: BOSS_WAVES[2],
  titanMech: BOSS_WAVES[3],
  magmaBerserker: BOSS_WAVES[4],
  voidOverlord: BOSS_WAVES[5],
  frostSovereign: BOSS_WAVES[6],
};

/**
 * Escalating 10-Level Multi-Villain Campaign + Endless 11+:
 * Wave 1: 2x KAIRO
 * Wave 2: 1x RYUJIN + 2x KAIRO
 * Wave 3: 1x VOLTUS + 2x KAIRO (Storm Phantom debut!)
 * Wave 4: 1x TITAN-X + 1x RYUJIN
 * Wave 5: 1x IGNIS + 1x VOLTUS (Fire & Lightning duo!)
 * Wave 6: 1x VEXUS + 2x KAIRO
 * Wave 7: 1x KRYOS + 1x RYUJIN + 1x VOLTUS (Frost Sovereign debut!)
 * Wave 8: 1x IGNIS + 1x TITAN-X + 1x KAIRO (Colossal Siege Crushers!)
 * Wave 9: 1x KRYOS + 1x IGNIS + 1x VEXUS (Elemental Apocalypse Trio!)
 * Wave 10 (FINAL GAUNTLET): 1x VEXUS + 1x KRYOS + 1x IGNIS + 1x VOLTUS
 * Wave 11+ (ENDLESS): Procedurally generated 3-to-4 villain squads across all 7 villains!
 */
export function getWaveSquad(waveNumber: number): BossKind[] {
  if (waveNumber <= 1) return ['cyberBruiser', 'cyberBruiser'];
  if (waveNumber === 2) return ['cyberSamurai', 'cyberBruiser', 'cyberBruiser'];
  if (waveNumber === 3) return ['stormPhantom', 'cyberBruiser', 'cyberBruiser'];
  if (waveNumber === 4) return ['titanMech', 'cyberSamurai'];
  if (waveNumber === 5) return ['magmaBerserker', 'stormPhantom'];
  if (waveNumber === 6) return ['voidOverlord', 'cyberBruiser', 'cyberBruiser'];
  if (waveNumber === 7) return ['frostSovereign', 'cyberSamurai', 'stormPhantom'];
  if (waveNumber === 8) return ['magmaBerserker', 'titanMech', 'cyberBruiser'];
  if (waveNumber === 9) return ['frostSovereign', 'magmaBerserker', 'voidOverlord'];
  if (waveNumber === 10) return ['voidOverlord', 'frostSovereign', 'magmaBerserker', 'stormPhantom'];
  const pool: BossKind[] = [
    'voidOverlord',
    'frostSovereign',
    'magmaBerserker',
    'titanMech',
    'stormPhantom',
    'cyberSamurai',
    'cyberBruiser',
  ];
  const count = waveNumber % 2 === 1 ? 3 : 4;
  const squad: BossKind[] = [];
  for (let i = 0; i < count; i++) {
    squad.push(pool[(waveNumber + i * 2) % pool.length]);
  }
  return squad;
}

export function getWaveLevelTheme(waveNumber: number): string {
  if (waveNumber <= 1) return 'DOWNTOWN BREACH';
  if (waveNumber === 2) return 'CRIMSON AMBUSH';
  if (waveNumber === 3) return 'HIGH-VOLTAGE STORM';
  if (waveNumber === 4) return 'HEAVY SIEGE';
  if (waveNumber === 5) return 'MAGMA & THUNDER';
  if (waveNumber === 6) return 'COSMIC DESCENT';
  if (waveNumber === 7) return 'ABSOLUTE ZERO';
  if (waveNumber === 8) return 'COLOSSAL CRUSH';
  if (waveNumber === 9) return 'ELEMENTAL APOCALYPSE';
  if (waveNumber === 10) return 'FINAL GAUNTLET';
  return `ENDLESS OVERDRIVE ${waveNumber - TOTAL_CAMPAIGN_WAVES}`;
}

export function getWaveSquadTitle(waveNumber: number): string {
  const squad = getWaveSquad(waveNumber);
  const counts = new Map<BossKind, number>();
  for (const k of squad) counts.set(k, (counts.get(k) ?? 0) + 1);
  return Array.from(counts.entries())
    .map(([k, n]) => `${n}× ${VILLAIN_DEF_MAP[k].name}`)
    .join(' + ');
}

/** 3 Between-Wave Upgrade Cards offered after every Boss KO. */
export const WAVE_UPGRADES: readonly WaveUpgradeDef[] = [
  {
    id: 'damage',
    title: '+25% Attack Damage',
    subtitle: 'Amplify all combos, skills, and ultimates against tougher bosses.',
    badge: 'DMG+',
    accent: '#fb7185',
  },
  {
    id: 'mobility',
    title: '+20% Speed & Jump',
    subtitle: 'Faster sprint, flight, higher jumps & longer dash distance.',
    badge: 'SPD+',
    accent: '#22d3ee',
  },
  {
    id: 'recovery',
    title: 'Full Heal + 30% Cooldowns',
    subtitle: 'Restore 100% HP immediately and recharge skills 30% faster.',
    badge: 'CDR+',
    accent: '#34d399',
  },
];

/** 400 x 400 Open Downtown Battleground Constants (-200 to +200 on X & Z). */
export const CITY_GRID_COUNT = 6;
export const STREET_WIDTH = 16;
export const CELL_STRIDE = 66;
export const BLOCK_SIZE = CELL_STRIDE - STREET_WIDTH; // 50 units
export const CITY_HALF_EXTENT = 200; // Spacious 400 x 400 unit open downtown arena!

export const AVAILABLE_MUSIC_TRACKS: readonly MusicTrack[] = [];
