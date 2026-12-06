import type {HeroId} from '../types';

export const VICTORY_POSE_DURATION = 3.8;
export const VICTORY_POSE_SKIP_MIN_ELAPSED = 0.55;

export interface VictoryPoseProfile {
  heroId: HeroId;
  heroName: string;
  poseTitle: string;
  quote: string;
  accentColor: string;
  secondaryColor: string;
  /** Initial camera offset angle relative to hero facing (radians) */
  startAngleOffset: number;
  /** Total camera sweep angle across the sequence (radians) */
  orbitSweep: number;
  /** Closest hero-framing camera distance */
  closeDistance: number;
  /** Final heroic camera distance */
  settleDistance: number;
  /** Look-at target height on hero */
  lookHeight: number;
}

export const VICTORY_POSE_PROFILES: Record<HeroId, VictoryPoseProfile> = {
  titan: {
    heroId: 'titan',
    heroName: 'SAITAMA',
    poseTitle: 'ONE PUNCH — JOB DONE',
    quote: '"One punch was all it took. Now where\'s that supermarket sale?"',
    accentColor: '#facc15',
    secondaryColor: '#dc2626',
    startAngleOffset: -0.42,
    orbitSweep: 0.72,
    closeDistance: 4.1,
    settleDistance: 4.8,
    lookHeight: 1.55,
  },
  solaris: {
    heroId: 'solaris',
    heroName: 'GOKU',
    poseTitle: 'SUPER SAIYAN TRIUMPH',
    quote: '"Whew, that was a real workout! Ready for another round anytime!"',
    accentColor: '#f97316',
    secondaryColor: '#fde047',
    startAngleOffset: 0.45,
    orbitSweep: -0.82,
    closeDistance: 4.3,
    settleDistance: 5.1,
    lookHeight: 1.65,
  },
  kaze: {
    heroId: 'kaze',
    heroName: 'NARUTO',
    poseTitle: 'HOKAGE RASENGAN SALUTE',
    quote: '"Believe it! I never go back on my word — that\'s my ninja way!"',
    accentColor: '#fb923c',
    secondaryColor: '#38bdf8',
    startAngleOffset: -0.5,
    orbitSweep: 0.85,
    closeDistance: 4.2,
    settleDistance: 4.9,
    lookHeight: 1.55,
  },
  vector: {
    heroId: 'vector',
    heroName: 'LUFFY',
    poseTitle: 'FUTURE PIRATE KING ROAR',
    quote: '"Shishishi! That was awesome — now bring on the meat!"',
    accentColor: '#ef4444',
    secondaryColor: '#facc15',
    startAngleOffset: 0.38,
    orbitSweep: -0.78,
    closeDistance: 4.2,
    settleDistance: 5.0,
    lookHeight: 1.58,
  },
  aether: {
    heroId: 'aether',
    heroName: 'GOJO',
    poseTitle: 'HONORED ONE — LIMITLESS',
    quote: '"Throughout heaven and earth, I alone am the honored one."',
    accentColor: '#38bdf8',
    secondaryColor: '#a855f7',
    startAngleOffset: -0.36,
    orbitSweep: 0.76,
    closeDistance: 4.0,
    settleDistance: 4.9,
    lookHeight: 1.82,
  },
  kensai: {
    heroId: 'kensai',
    heroName: 'ZORO',
    poseTitle: 'THREE-SWORD SHEATHE',
    quote: '"Nothing happened. Just another step toward the world\'s greatest."',
    accentColor: '#10b981',
    secondaryColor: '#34d399',
    startAngleOffset: 0.52,
    orbitSweep: -0.88,
    closeDistance: 4.1,
    settleDistance: 4.9,
    lookHeight: 1.56,
  },
};

export interface VictoryCameraFrame {
  camX: number;
  camY: number;
  camZ: number;
  lookX: number;
  lookY: number;
  lookZ: number;
  fov: number;
}

/**
 * Computes deterministic cinematic low-angle hero-orbit camera framing for a 3D victory pose.
 * Hero forward direction follows Three.js rig convention: facing -Z at yaw=0,
 * i.e. forward vector = (-sin(yaw), 0, -cos(yaw)).
 */
export function computeVictoryCameraFrame(
  heroId: HeroId,
  elapsed: number,
  anchorX: number,
  anchorY: number,
  anchorZ: number,
  heroYaw: number,
  duration = VICTORY_POSE_DURATION,
): VictoryCameraFrame {
  const profile = VICTORY_POSE_PROFILES[heroId];
  const t = Math.max(0, elapsed);
  const norm = Math.min(1, t / Math.max(0.1, duration));
  // Smooth cubic ease-out for the initial dramatic sweep, then gentle continuous idle orbit if held past duration
  const eased = 1 - Math.pow(1 - norm, 3);
  const extraOrbit = t > duration ? (t - duration) * 0.24 : 0;

  // Front of hero in world space is (-sin(heroYaw), -cos(heroYaw)), so camera stands in front of hero
  const baseFrontAngle = Math.atan2(-Math.sin(heroYaw), -Math.cos(heroYaw));
  const angle =
    baseFrontAngle +
    profile.startAngleOffset +
    profile.orbitSweep * eased +
    extraOrbit;

  // Dramatic low-angle push-in at start, settling into crisp full-body + face hero portrait
  const dist =
    profile.closeDistance +
    (profile.settleDistance - profile.closeDistance) * eased;
  const camHeight = anchorY + 1.08 + 0.62 * eased;

  return {
    camX: anchorX + Math.sin(angle) * dist,
    camY: camHeight,
    camZ: anchorZ + Math.cos(angle) * dist,
    lookX: anchorX,
    lookY: anchorY + profile.lookHeight,
    lookZ: anchorZ,
    fov: 44 + 6 * eased,
  };
}

export function canSkipVictoryPose(elapsed: number): boolean {
  return elapsed >= VICTORY_POSE_SKIP_MIN_ELAPSED;
}

export function isVictoryPoseComplete(
  elapsed: number,
  duration = VICTORY_POSE_DURATION,
): boolean {
  return elapsed >= duration;
}
