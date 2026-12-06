import type {AttackAnimId} from '../components/HeroModels';

export interface ReplayVillainSnap {
  active: boolean;
  x: number;
  y: number;
  z: number;
  rotX: number;
  rotY: number;
  rotZ: number;
  speed: number;
  attackKind:
    | 'idle'
    | 'swing1'
    | 'swing2'
    | 'swing3'
    | 'slam'
    | 'dash'
    | 'laser'
    | 'lightning'
    | 'boomerangCharge'
    | 'crescentCharge'
    | 'kick'
    | 'stompCharge'
    | 'throw'
    | 'voidBarrage'
    | 'meteorSnap'
    | 'palmSpike';
  attackTimer: number;
  hitFlash: number;
}

export interface ReplaySnapshot {
  time: number;
  px: number;
  py: number;
  pz: number;
  pRotY: number;
  pSpeed: number;
  pAtkId: AttackAnimId;
  pAtkPhase: 'none' | 'windup' | 'active' | 'recovery';
  pAtkProg: number;
  pHurt: number;
  partnerActive: boolean;
  ax: number;
  ay: number;
  az: number;
  aRotY: number;
  aSpeed: number;
  aAtkId: AttackAnimId;
  aAtkPhase: 'none' | 'windup' | 'active' | 'recovery';
  aAtkProg: number;
  burstActive: boolean;
  burstX: number;
  burstY: number;
  burstZ: number;
  burstColor: string;
  attackerIdx: number;
  attackerName: string;
  attackerMoveName: string;
  attackerAccent: string;
  villains: ReplayVillainSnap[];
}

const MAX_SNAPSHOTS = 68; // 4.5 seconds @ 15 Hz (lightweight numeric snapshots + smooth interpolation!)
const RECORD_INTERVAL = 1 / 15;
const VILLAIN_COUNT = 4;

function lerpNum(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpAngle(a: number, b: number, t: number): number {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

function createEmptySnap(): ReplaySnapshot {
  return {
    time: 0,
    px: 0,
    py: 0,
    pz: 26,
    pRotY: 0,
    pSpeed: 0,
    pAtkId: 'none',
    pAtkPhase: 'none',
    pAtkProg: 0,
    pHurt: 0,
    partnerActive: false,
    ax: -4,
    ay: 0,
    az: 24,
    aRotY: 0,
    aSpeed: 0,
    aAtkId: 'none',
    aAtkPhase: 'none',
    aAtkProg: 0,
    burstActive: false,
    burstX: 0,
    burstY: 1,
    burstZ: 0,
    burstColor: '#fbbf24',
    attackerIdx: 0,
    attackerName: 'KAIRO',
    attackerMoveName: 'PLASMA STRIKE',
    attackerAccent: '#ff2e4c',
    villains: Array.from({length: VILLAIN_COUNT}, () => ({
      active: false,
      x: 0,
      y: 0,
      z: -22,
      rotX: 0,
      rotY: Math.PI,
      rotZ: 0,
      speed: 0,
      attackKind: 'idle',
      attackTimer: 0,
      hitFlash: 0,
    })),
  };
}

/**
 * Lightweight 15 Hz circular ReplayBuffer recording the last 4.5 seconds of gameplay
 * using plain numeric slots (zero Three.js object clones) with smooth frame-to-frame
 * interpolation during slow-mo rewind & Villain-Side Defeat Replay!
 */
export class ReplayBuffer {
  private readonly buffer: ReplaySnapshot[] = [];
  private readonly interpOut: ReplaySnapshot = createEmptySnap();
  private head = 0;
  private count = 0;
  private accum = 0;
  private ordered: ReplaySnapshot[] = [];

  constructor() {
    for (let i = 0; i < MAX_SNAPSHOTS; i++) {
      this.buffer.push(createEmptySnap());
    }
  }

  public clear(): void {
    this.head = 0;
    this.count = 0;
    this.accum = 0;
    this.ordered.length = 0;
  }

  public shouldSample(dt: number): boolean {
    this.accum += dt;
    if (this.accum >= RECORD_INTERVAL) {
      this.accum -= RECORD_INTERVAL;
      if (this.accum > RECORD_INTERVAL * 2) this.accum = 0;
      return true;
    }
    return false;
  }

  public acquireWriteSlot(): ReplaySnapshot {
    const slot = this.buffer[this.head];
    this.head = (this.head + 1) % MAX_SNAPSHOTS;
    if (this.count < MAX_SNAPSHOTS) this.count++;
    return slot;
  }

  /** Freezes the ring buffer into chronological order (oldest -> newest) for rewind/replay playback. */
  public freezeForPlayback(): number {
    this.ordered.length = 0;
    const start = (this.head - this.count + MAX_SNAPSHOTS) % MAX_SNAPSHOTS;
    for (let i = 0; i < this.count; i++) {
      this.ordered.push(this.buffer[(start + i) % MAX_SNAPSHOTS]);
    }
    return this.ordered.length;
  }

  public getLength(): number {
    return this.ordered.length;
  }

  /**
   * Returns a smoothly interpolated snapshot at normalized progress 0..1 (0 = oldest, 1 = KO moment)
   * using a single pre-allocated scratch object (zero GC allocations!).
   */
  public sampleAtNormalized(u: number): ReplaySnapshot | null {
    const len = this.ordered.length;
    if (len === 0) return null;
    if (len === 1) return this.ordered[0];

    const clamped = Math.max(0, Math.min(1, u));
    const fIdx = clamped * (len - 1);
    const i0 = Math.min(len - 1, Math.floor(fIdx));
    const i1 = Math.min(len - 1, i0 + 1);
    const frac = fIdx - i0;

    const a = this.ordered[i0];
    const b = this.ordered[i1];
    const out = this.interpOut;

    out.time = lerpNum(a.time, b.time, frac);
    out.px = lerpNum(a.px, b.px, frac);
    out.py = lerpNum(a.py, b.py, frac);
    out.pz = lerpNum(a.pz, b.pz, frac);
    out.pRotY = lerpAngle(a.pRotY, b.pRotY, frac);
    out.pSpeed = lerpNum(a.pSpeed, b.pSpeed, frac);
    out.pAtkId = frac < 0.5 ? a.pAtkId : b.pAtkId;
    out.pAtkPhase = frac < 0.5 ? a.pAtkPhase : b.pAtkPhase;
    out.pAtkProg = lerpNum(a.pAtkProg, b.pAtkProg, frac);
    out.pHurt = lerpNum(a.pHurt, b.pHurt, frac);

    out.partnerActive = frac < 0.5 ? a.partnerActive : b.partnerActive;
    out.ax = lerpNum(a.ax, b.ax, frac);
    out.ay = lerpNum(a.ay, b.ay, frac);
    out.az = lerpNum(a.az, b.az, frac);
    out.aRotY = lerpAngle(a.aRotY, b.aRotY, frac);
    out.aSpeed = lerpNum(a.aSpeed, b.aSpeed, frac);
    out.aAtkId = frac < 0.5 ? a.aAtkId : b.aAtkId;
    out.aAtkPhase = frac < 0.5 ? a.aAtkPhase : b.aAtkPhase;
    out.aAtkProg = lerpNum(a.aAtkProg, b.aAtkProg, frac);

    out.burstActive = a.burstActive || b.burstActive;
    out.burstX = lerpNum(a.burstX, b.burstX, frac);
    out.burstY = lerpNum(a.burstY, b.burstY, frac);
    out.burstZ = lerpNum(a.burstZ, b.burstZ, frac);
    out.burstColor = frac < 0.5 ? a.burstColor : b.burstColor;

    out.attackerIdx = b.attackerIdx;
    out.attackerName = b.attackerName;
    out.attackerMoveName = b.attackerMoveName;
    out.attackerAccent = b.attackerAccent;

    for (let vi = 0; vi < VILLAIN_COUNT; vi++) {
      const va = a.villains[vi];
      const vb = b.villains[vi];
      const vo = out.villains[vi];
      vo.active = frac < 0.5 ? va.active : vb.active;
      vo.x = lerpNum(va.x, vb.x, frac);
      vo.y = lerpNum(va.y, vb.y, frac);
      vo.z = lerpNum(va.z, vb.z, frac);
      vo.rotX = lerpAngle(va.rotX, vb.rotX, frac);
      vo.rotY = lerpAngle(va.rotY, vb.rotY, frac);
      vo.rotZ = lerpAngle(va.rotZ, vb.rotZ, frac);
      vo.speed = lerpNum(va.speed, vb.speed, frac);
      vo.attackKind = frac < 0.5 ? va.attackKind : vb.attackKind;
      vo.attackTimer = lerpNum(va.attackTimer, vb.attackTimer, frac);
      vo.hitFlash = lerpNum(va.hitFlash, vb.hitFlash, frac);
    }

    return out;
  }
}
