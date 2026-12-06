export const COLLAPSE_DURATION = 3.1;

export type CollapsePhase =
  | 'buckling'
  | 'toppling'
  | 'slamming'
  | 'settling'
  | 'done';

export interface TierFallPose {
  yOffset: number;
  slideX: number;
  slideZ: number;
  rotX: number;
  rotY: number;
  rotZ: number;
  scaleX: number;
  scaleY: number;
  scaleZ: number;
  visible: boolean;
}

export interface TowerFallPose {
  phase: CollapsePhase;
  progress: number;
  offsetX: number;
  offsetY: number;
  offsetZ: number;
  rotX: number;
  rotZ: number;
  tiltAngleRad: number;
  skelScaleY: number;
  skelVisible: boolean;
  rubbleScaleY: number;
  rubbleVisible: boolean;
  towerVisible: boolean;
  tiers: TierFallPose[];
}

export interface CollapseEvents {
  faultBurst: boolean;
  implosionFlash: boolean;
  midShear: boolean;
  secondaryCollapse: boolean;
  lateCrush: boolean;
  groundSlam: boolean;
  finished: boolean;
}

export interface FallImpactPoint {
  x: number;
  z: number;
  midX: number;
  midZ: number;
  reach: number;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / Math.max(0.0001, edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/**
 * Computes the world-space impact center where a toppling skyscraper's upper mass slams into the street.
 */
export function computeFallImpactPoint(
  bx: number,
  bz: number,
  bh: number,
  tiltDirX: number,
  tiltDirZ: number,
): FallImpactPoint {
  const len = Math.hypot(tiltDirX, tiltDirZ) || 1;
  const tx = tiltDirX / len;
  const tz = tiltDirZ / len;
  const reach = Math.max(10, Math.min(44, bh * 0.56));
  return {
    x: bx + tx * reach,
    z: bz + tz * reach,
    midX: bx + tx * (reach * 0.5),
    midZ: bz + tz * (reach * 0.5),
    reach,
  };
}

/**
 * Deterministic one-shot milestone detector for the 3.1s multi-stage building fall.
 * Fires each beat exactly once regardless of frame rate or dt jitter.
 */
export function computeCollapseEventStep(
  prevElapsed: number,
  currElapsed: number,
): CollapseEvents {
  const crossed = (t: number) => prevElapsed < t && currElapsed >= t;
  return {
    faultBurst: crossed(0.22),
    implosionFlash: crossed(0.58),
    midShear: crossed(1.02),
    secondaryCollapse: crossed(1.42),
    lateCrush: crossed(1.68),
    groundSlam: crossed(2.05),
    finished: crossed(COLLAPSE_DURATION),
  };
}

/**
 * Evaluates the full 4-stage articulated 3D skyscraper fall kinematics:
 * 1. Buckling & Seismic Groan (0.00s - 0.55s): shudder, lower-tier compression, initial 7° lean.
 * 2. Accelerating Topple & Mid-Air Shear (0.55s - 1.95s): gravity-driven tilt to ~64° while upper tiers
 *    shear along the diagonal break plane, whip outward, twist, and separate from crushed lower stories.
 * 3. Ground Slam & Pyroclastic Shatter (1.95s - 2.55s): violent crash to ~84° into the street while
 *    tiers disintegrate bottom-to-top inside the billowing dust cloud and the 3D rubble mound rises.
 * 4. Settling (2.55s - 3.10s): remaining top fragments dissolve into settled smoking wreckage.
 */
export function evaluateTowerFallPose(
  elapsed: number,
  height: number,
  tierCount: number,
  breakTierIdx: number,
  tiltDirX: number,
  tiltDirZ: number,
): TowerFallPose {
  const t = Math.max(0, elapsed);
  const progress = clamp01(t / COLLAPSE_DURATION);
  const len = Math.hypot(tiltDirX, tiltDirZ) || 1;
  const tx = tiltDirX / len;
  const tz = tiltDirZ / len;
  const safeTiers = Math.max(1, tierCount);
  const tierH = height / safeTiers;
  const faultTier = Math.max(0, Math.min(safeTiers - 1, breakTierIdx));

  let phase: CollapsePhase = 'buckling';
  if (t >= COLLAPSE_DURATION) phase = 'done';
  else if (t >= 2.55) phase = 'settling';
  else if (t >= 1.95) phase = 'slamming';
  else if (t >= 0.55) phase = 'toppling';

  // Gravity-accelerated lean angle (radians): 0 -> 7° buckle -> 64° topple -> 84° ground slam
  const buckleP = smoothstep(0.0, 0.55, t);
  const toppleP = clamp01((t - 0.55) / 1.4);
  const slamP = smoothstep(1.95, 2.38, t);

  const tiltAngleRad =
    buckleP * 0.125 + // ~7.2° initial structural give
    Math.pow(toppleP, 2.05) * 0.995 + // accelerates via gravity to ~64°
    slamP * 0.345; // final whip slam to ~84°

  // High-frequency seismic shudder strongest during buckling & ground impact
  const buckleShake = (1 - smoothstep(0.45, 1.35, t)) * 0.55;
  const slamBounce = t >= 1.95 && t <= 2.45 ? Math.sin((t - 1.95) * 34) * (1 - (t - 1.95) / 0.5) * 0.65 : 0;
  const shudderX = Math.sin(t * 58) * buckleShake + tz * slamBounce;
  const shudderZ = Math.cos(t * 63 + 1.1) * buckleShake - tx * slamBounce;

  // Root translation: slight forward slip along tilt vector + downward pancake drop into impact zone
  const forwardSlip = Math.pow(toppleP, 1.8) * Math.min(9.5, height * 0.16) + slamP * Math.min(7.5, height * 0.12);
  const rootDrop =
    buckleP * 0.85 +
    Math.pow(toppleP, 2.3) * (height * 0.14) +
    smoothstep(1.92, 2.85, t) * (height * 0.42);

  // Hinge rotation axis is perpendicular to (tx, tz):
  // Rotating around +X tilts +Y toward +Z; rotating around -Z tilts +Y toward +X.
  const rotX = tz * tiltAngleRad;
  const rotZ = -tx * tiltAngleRad;

  // Exposed interior steel skeleton compresses as tower pancakes
  const skelScaleY = Math.max(0.12, 1 - buckleP * 0.08 - Math.pow(toppleP, 2.0) * 0.35 - slamP * 0.48);
  const skelVisible = t < 2.42;

  // Permanent 3D rubble mound emerges smoothly out of the pyroclastic dust cloud during slam
  const rubbleGrow = smoothstep(1.88, 2.48, t);
  const rubbleVisible = t >= 1.88;
  const rubbleScaleY = rubbleVisible ? 0.12 + rubbleGrow * 0.88 : 0.01;

  // Individual articulated tier transforms: lower tiers crush/pancake; upper tiers shear & whip apart!
  const tiers: TierFallPose[] = [];
  let anyTierVisible = false;

  for (let ti = 0; ti < safeTiers; ti++) {
    const hFrac = safeTiers > 1 ? ti / (safeTiers - 1) : 0;
    const isUpper = ti > faultTier;
    const distAboveFault = Math.max(0, ti - faultTier);
    const shearP = smoothstep(0.45 + distAboveFault * 0.07, 1.85, t);
    const crushP = smoothstep(0.2 + ti * 0.08, 1.95, t);

    // Lower tiers pancake & buckle downward; upper tiers slide diagonally off the shear fault
    let yOffset = 0;
    let slideAlong = 0;
    let sideSlip = 0;
    let localRotTilt = 0;
    let rotY = 0;
    let scaleX = 1;
    let scaleY = 1;
    let scaleZ = 1;

    if (!isUpper) {
      // Crushed base/lower tiers compress downward and splay slightly outward
      yOffset = -crushP * tierH * (0.42 + (faultTier - ti) * 0.08);
      slideAlong = crushP * (0.65 + (ti % 2 === 0 ? 0.45 : -0.35));
      sideSlip = ((ti % 2 === 0 ? 1 : -1) * crushP * 0.85);
      scaleY = Math.max(0.42, 1 - crushP * 0.45);
      scaleX = 1 + crushP * 0.06;
      scaleZ = 1 + crushP * 0.06;
      localRotTilt = crushP * 0.12 * (ti % 2 === 0 ? 1 : -1);
    } else {
      // Upper tiers shear cleanly along the fault plane, open dramatic vertical fracture gaps, and whip ahead
      const whip = Math.pow(shearP, 1.45);
      slideAlong = whip * (2.6 + distAboveFault * 2.1);
      sideSlip = Math.sin(ti * 2.1) * whip * (0.95 + distAboveFault * 0.48);
      // Visible mid-air structural separation before crushing into the street on ground slam
      const midGap = Math.sin(Math.min(1, shearP) * Math.PI) * (1.1 + distAboveFault * 0.38);
      const slamDrop = smoothstep(1.98, 2.75, t) * (3.2 + distAboveFault * 2.2);
      yOffset = midGap - slamDrop;
      localRotTilt = whip * (0.12 + distAboveFault * 0.075);
      rotY = ((ti % 2 === 0 ? 1 : -1) * whip * (0.12 + hFrac * 0.18));
    }

    // Disintegrate tiers sequentially bottom-to-top inside the pyroclastic ground-slam dust cloud
    const vanishStart = 2.02 + hFrac * 0.62;
    const vanishEnd = vanishStart + 0.32;
    const vanishP = smoothstep(vanishStart, vanishEnd, t);
    const visible = t < vanishEnd && t < COLLAPSE_DURATION;
    if (visible) anyTierVisible = true;

    const shrink = 1 - vanishP * 0.65;
    // Perpendicular vector (-tz, tx) for slight asymmetric lateral fracture offset
    const slideX = tx * slideAlong - tz * sideSlip;
    const slideZ = tz * slideAlong + tx * sideSlip;

    tiers.push({
      yOffset,
      slideX,
      slideZ,
      rotX: tz * localRotTilt,
      rotY,
      rotZ: -tx * localRotTilt,
      scaleX: scaleX * shrink,
      scaleY: scaleY * shrink,
      scaleZ: scaleZ * shrink,
      visible,
    });
  }

  return {
    phase,
    progress,
    offsetX: tx * forwardSlip + shudderX,
    offsetY: -rootDrop,
    offsetZ: tz * forwardSlip + shudderZ,
    rotX,
    rotZ,
    tiltAngleRad,
    skelScaleY,
    skelVisible,
    rubbleScaleY,
    rubbleVisible,
    towerVisible: anyTierVisible || skelVisible,
    tiers,
  };
}
