import * as THREE from 'three';
import {createSeededRandom} from '../utils';

export interface KairoRigHandles {
  root: THREE.Group;
  hips: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  lShoulder: THREE.Group;
  lElbow: THREE.Group;
  rShoulder: THREE.Group;
  rElbow: THREE.Group;
  lHip: THREE.Group;
  lKnee: THREE.Group;
  rHip: THREE.Group;
  rKnee: THREE.Group;
  batonMesh: THREE.Group;
  batonShaftMat: THREE.MeshBasicMaterial;
  scannerBar: THREE.Mesh;
  scannerBarMat: THREE.MeshBasicMaterial;
  visorMat: THREE.MeshStandardMaterial;
  torsoFrontMat: THREE.MeshStandardMaterial;
  torsoBackMat: THREE.MeshStandardMaterial;
  coreStripMat: THREE.MeshStandardMaterial;
  setBatonVisible: (visible: boolean) => void;
  dispose: () => void;
}

class KairoTracker {
  private geos: THREE.BufferGeometry[] = [];
  private mats: THREE.Material[] = [];
  private texs: THREE.Texture[] = [];
  geo<T extends THREE.BufferGeometry>(g: T): T {
    this.geos.push(g);
    return g;
  }
  mat<T extends THREE.Material>(m: T): T {
    this.mats.push(m);
    return m;
  }
  tex<T extends THREE.Texture>(t: T): T {
    this.texs.push(t);
    return t;
  }
  dispose() {
    for (const g of this.geos) g.dispose();
    for (const m of this.mats) m.dispose();
    for (const t of this.texs) t.dispose();
    this.geos.length = 0;
    this.mats.length = 0;
    this.texs.length = 0;
  }
}

function mkMesh(
  geo: THREE.BufferGeometry,
  mat: THREE.Material | THREE.Material[],
  pos?: [number, number, number],
  rot?: [number, number, number],
  castShadow = true,
): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  if (pos) m.position.set(pos[0], pos[1], pos[2]);
  if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
  m.castShadow = castShadow;
  m.receiveShadow = true;
  return m;
}

/** 512x512 upright forward-facing (-Z) Panoramic Cyber-Visor CanvasTexture for KAIRO. */
function createKairoVisorTexture(tracker: KairoTracker): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  // Matte-charcoal angular cyber-helmet face shell (#1A1E29)
  ctx.fillStyle = '#1a1e29';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle metallic bevel armor paneling & jaw vent ribs
  ctx.strokeStyle = '#090b10';
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 10, 492, 492);
  ctx.fillStyle = '#11141c';
  ctx.beginPath();
  ctx.moveTo(72, 340);
  ctx.lineTo(440, 340);
  ctx.lineTo(396, 484);
  ctx.lineTo(116, 484);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Jaw respirator metallic grille slots
  ctx.fillStyle = '#2b3242';
  for (let y = 368; y <= 452; y += 26) {
    ctx.fillRect(166, y, 180, 12);
  }
  // Brow helmet ridge highlight
  ctx.fillStyle = '#2d3446';
  ctx.fillRect(36, 42, 440, 62);
  ctx.strokeStyle = '#ff2442';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(96, 114);
  ctx.lineTo(416, 114);
  ctx.stroke();

  // Panoramic Glowing Neon-Red Cyber Visor (#FF1E3C) across upper-mid face!
  ctx.fillStyle = '#180409';
  ctx.beginPath();
  ctx.moveTo(22, 160);
  ctx.lineTo(490, 160);
  ctx.lineTo(462, 304);
  ctx.lineTo(256, 322);
  ctx.lineTo(50, 304);
  ctx.closePath();
  ctx.fill();

  const vGrad = ctx.createLinearGradient(0, 165, 0, 315);
  vGrad.addColorStop(0, '#ff1e3c');
  vGrad.addColorStop(0.45, '#ff4d6a');
  vGrad.addColorStop(0.65, '#ff1e3c');
  vGrad.addColorStop(1, '#7f0a1d');
  ctx.fillStyle = vGrad;
  ctx.beginPath();
  ctx.moveTo(34, 170);
  ctx.lineTo(478, 170);
  ctx.lineTo(454, 294);
  ctx.lineTo(256, 310);
  ctx.lineTo(58, 294);
  ctx.closePath();
  ctx.fill();

  // Crisp holographic scanline grid & tactical reticle notches inside visor
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.lineWidth = 2;
  for (let y = 180; y < 300; y += 14) {
    ctx.beginPath();
    ctx.moveTo(48, y);
    ctx.lineTo(464, y);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(255, 240, 245, 0.72)';
  ctx.lineWidth = 4;
  // Left & right angular HUD brackets
  ctx.beginPath();
  ctx.moveTo(104, 206);
  ctx.lineTo(84, 206);
  ctx.lineTo(84, 272);
  ctx.lineTo(104, 272);
  ctx.moveTo(408, 206);
  ctx.lineTo(428, 206);
  ctx.lineTo(428, 272);
  ctx.lineTo(408, 272);
  ctx.stroke();

  // Specular top glass sheen across visor
  ctx.fillStyle = 'rgba(255, 255, 255, 0.32)';
  ctx.fillRect(54, 178, 404, 16);

  const tex = tracker.tex(new THREE.CanvasTexture(c));
  tex.flipY = true;
  tex.center.set(0.5, 0.5);
  tex.rotation = 0;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/** 512x512 segmented carbon-titanium Front & Back torso armor CanvasTextures for KAIRO. */
function createKairoTorsoTextures(tracker: KairoTracker): {
  frontMap: THREE.CanvasTexture;
  backMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const mkC = () => {
    const c = document.createElement('canvas');
    c.width = c.height = 512;
    return c;
  };
  const cf = mkC();
  const fCtx = cf.getContext('2d')!;
  const cb = mkC();
  const bCtx = cb.getContext('2d')!;
  const cbm = mkC();
  const bmCtx = cbm.getContext('2d')!;

  const rng = createSeededRandom(9001);
  for (const ctx of [fCtx, bCtx]) {
    ctx.fillStyle = '#181c26';
    ctx.fillRect(0, 0, 512, 512);
    // Carbon-titanium crosshatch grain
    for (let y = 0; y < 512; y += 8) {
      ctx.fillStyle = y % 16 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.08)';
      ctx.fillRect(0, y, 512, 4);
    }
    for (let i = 0; i < 1200; i++) {
      ctx.fillStyle = rng() > 0.5 ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.09)';
      ctx.fillRect(rng() * 512, rng() * 512, 6, 2);
    }
  }

  // FRONT: Segmented heavy chest armor plates + glowing crimson power core strip + tactical belt
  fCtx.strokeStyle = '#07090e';
  fCtx.lineWidth = 10;
  fCtx.fillStyle = '#242a38';
  // Left & right sculpted pec armor plates
  fCtx.beginPath();
  fCtx.moveTo(28, 34);
  fCtx.lineTo(232, 34);
  fCtx.lineTo(222, 212);
  fCtx.lineTo(48, 224);
  fCtx.closePath();
  fCtx.fill();
  fCtx.stroke();

  fCtx.beginPath();
  fCtx.moveTo(280, 34);
  fCtx.lineTo(484, 34);
  fCtx.lineTo(464, 224);
  fCtx.lineTo(290, 212);
  fCtx.closePath();
  fCtx.fill();
  fCtx.stroke();

  // Segmented abdominal armor ribs
  for (const ay of [244, 312]) {
    fCtx.fillStyle = '#1f2533';
    fCtx.fillRect(88, ay, 336, 54);
    fCtx.strokeRect(88, ay, 336, 54);
  }

  // Central glowing crimson power core strip!
  fCtx.fillStyle = '#ff1e3c';
  fCtx.fillRect(236, 48, 40, 232);
  fCtx.fillStyle = '#ffd1d9';
  fCtx.fillRect(248, 62, 16, 204);
  fCtx.strokeStyle = '#07090e';
  fCtx.lineWidth = 6;
  fCtx.strokeRect(236, 48, 40, 232);

  // Crimson chest trim vents
  fCtx.fillStyle = '#ff2442';
  fCtx.fillRect(62, 184, 124, 14);
  fCtx.fillRect(326, 184, 124, 14);

  // Tactical Utility Belt along waist
  for (const ctx of [fCtx, bCtx]) {
    ctx.fillStyle = '#10131b';
    ctx.fillRect(0, 396, 512, 92);
    ctx.strokeStyle = '#06080d';
    ctx.lineWidth = 8;
    ctx.strokeRect(0, 396, 512, 92);
    ctx.fillStyle = '#334155';
    for (let px = 32; px <= 424; px += 98) {
      ctx.fillRect(px, 412, 62, 58);
      ctx.strokeRect(px, 412, 62, 58);
    }
  }
  // Glowing red tactical belt clasp on front
  fCtx.fillStyle = '#ff2442';
  fCtx.fillRect(228, 420, 56, 42);

  // BACK: Segmented spine armor + exhaust vent grilles
  bCtx.strokeStyle = '#07090e';
  bCtx.lineWidth = 10;
  bCtx.fillStyle = '#202634';
  bCtx.fillRect(54, 42, 404, 320);
  bCtx.strokeRect(54, 42, 404, 320);
  bCtx.fillStyle = '#11151f';
  bCtx.fillRect(224, 52, 64, 300);
  bCtx.strokeRect(224, 52, 64, 300);
  bCtx.fillStyle = '#ff2442';
  for (let vy = 84; vy <= 294; vy += 54) {
    bCtx.fillRect(238, vy, 36, 16);
  }

  // Armor panel seam bump map
  bmCtx.fillStyle = '#808080';
  bmCtx.fillRect(0, 0, 512, 512);
  bmCtx.strokeStyle = '#262626';
  bmCtx.lineWidth = 12;
  bmCtx.strokeRect(28, 34, 204, 184);
  bmCtx.strokeRect(280, 34, 204, 184);
  bmCtx.strokeRect(88, 244, 336, 54);
  bmCtx.strokeRect(88, 312, 336, 54);

  const frontMap = tracker.tex(new THREE.CanvasTexture(cf));
  frontMap.flipY = true;
  frontMap.center.set(0.5, 0.5);
  frontMap.rotation = 0;
  frontMap.colorSpace = THREE.SRGBColorSpace;
  frontMap.anisotropy = 4;
  frontMap.needsUpdate = true;

  const backMap = tracker.tex(new THREE.CanvasTexture(cb));
  backMap.flipY = true;
  backMap.center.set(0.5, 0.5);
  backMap.rotation = 0;
  backMap.colorSpace = THREE.SRGBColorSpace;
  backMap.anisotropy = 4;
  backMap.needsUpdate = true;

  const bumpMap = tracker.tex(new THREE.CanvasTexture(cbm));
  return {frontMap, backMap, bumpMap};
}

/**
 * Dedicated High-Detail 3D R15 Armored Cyber-Enforcer Model (`buildKairoRig`):
 * - Strictly faces -Z forward with feet grounded at local y = 0 and neutral head rotation (0, 0, 0)
 * - 512x512 animated crimson panoramic visor + sweeping bright red scanner bar
 * - Wide-shouldered bulky angular pauldrons with glowing crimson trim (#FF2442)
 * - Segmented carbon-titanium torso (chest core front -Z, twin armored thruster vents rear +Z)
 * - Crackling Plasma Baton mounted in right hand pivot with twin glowing neon-red energy coils
 */
export function buildKairoRig(): KairoRigHandles {
  const tracker = new KairoTracker();
  const root = new THREE.Group();

  const visorMap = createKairoVisorTexture(tracker);
  const torsoTex = createKairoTorsoTextures(tracker);

  const charcoalMat = tracker.mat(
    new THREE.MeshStandardMaterial({
      color: '#1a1e29',
      roughness: 0.34,
      metalness: 0.72,
    }),
  );
  const darkArmorMat = tracker.mat(
    new THREE.MeshStandardMaterial({
      color: '#111520',
      roughness: 0.38,
      metalness: 0.74,
    }),
  );
  const titaniumMat = tracker.mat(
    new THREE.MeshStandardMaterial({
      color: '#334155',
      roughness: 0.28,
      metalness: 0.85,
    }),
  );
  const crimsonTrimMat = tracker.mat(
    new THREE.MeshBasicMaterial({color: '#ff2442', toneMapped: false}),
  );
  const coreStripMat = tracker.mat(
    new THREE.MeshStandardMaterial({
      color: '#ff1e3c',
      emissive: '#ff1e3c',
      emissiveIntensity: 2.2,
      toneMapped: false,
    }),
  );
  const torsoFrontMat = tracker.mat(
    new THREE.MeshStandardMaterial({
      map: torsoTex.frontMap,
      bumpMap: torsoTex.bumpMap,
      bumpScale: 0.035,
      roughness: 0.36,
      metalness: 0.68,
    }),
  );
  const torsoBackMat = tracker.mat(
    new THREE.MeshStandardMaterial({
      map: torsoTex.backMap,
      bumpMap: torsoTex.bumpMap,
      bumpScale: 0.035,
      roughness: 0.36,
      metalness: 0.68,
    }),
  );
  const visorMat = tracker.mat(
    new THREE.MeshStandardMaterial({
      map: visorMap,
      emissive: '#ff1e3c',
      emissiveMap: visorMap,
      emissiveIntensity: 0.65,
      roughness: 0.22,
      metalness: 0.6,
    }),
  );

  // HIPS PIVOT (grounded boots strictly at y = 0!)
  const hips = new THREE.Group();
  hips.position.set(0, 0.96, 0);
  root.add(hips);

  // Armored pelvis & tactical utility belt with pouches
  hips.add(mkMesh(tracker.geo(new THREE.BoxGeometry(0.66, 0.22, 0.38)), darkArmorMat, [0, 0.02, 0]));
  hips.add(mkMesh(tracker.geo(new THREE.BoxGeometry(0.7, 0.12, 0.42)), titaniumMat, [0, 0.1, 0]));
  hips.add(mkMesh(tracker.geo(new THREE.BoxGeometry(0.14, 0.09, 0.05)), crimsonTrimMat, [0, 0.1, -0.22], undefined, false));

  // TORSO PIVOT
  const torso = new THREE.Group();
  torso.position.set(0, 0.14, 0);
  hips.add(torso);

  // Wide-shouldered segmented carbon-titanium chest block (slot 5 = -Z front, slot 4 = +Z back!)
  const torsoGeo = tracker.geo(new THREE.BoxGeometry(0.74, 0.72, 0.4));
  torso.add(
    mkMesh(
      torsoGeo,
      [
        charcoalMat,
        charcoalMat,
        charcoalMat,
        charcoalMat,
        torsoBackMat, // +Z back
        torsoFrontMat, // -Z front!
      ],
      [0, 0.36, 0],
    ),
  );
  // Sculpted front glowing red power core strip (-Z front)
  torso.add(mkMesh(tracker.geo(new THREE.BoxGeometry(0.1, 0.32, 0.04)), coreStripMat, [0, 0.42, -0.21], undefined, false));
  // Raised armored collar guard
  torso.add(mkMesh(tracker.geo(new THREE.BoxGeometry(0.46, 0.12, 0.34)), titaniumMat, [0, 0.74, 0.04]));

  // Twin Armored Back Thruster Vents cleanly on rear torso (+Z back!)
  for (const vx of [-0.18, 0.18]) {
    torso.add(
      mkMesh(
        tracker.geo(new THREE.BoxGeometry(0.18, 0.28, 0.14)),
        titaniumMat,
        [vx, 0.44, 0.25],
        [0.14, 0, 0],
      ),
    );
    torso.add(
      mkMesh(
        tracker.geo(new THREE.BoxGeometry(0.11, 0.06, 0.04)),
        crimsonTrimMat,
        [vx, 0.35, 0.32],
        undefined,
        false,
      ),
    );
  }

  // HEAD PIVOT (Strict neutral rotation 0, 0, 0; -Z panoramic visor face!)
  const head = new THREE.Group();
  head.position.set(0, 0.96, 0);
  head.rotation.set(0, 0, 0);
  torso.add(head);

  // Armored cyber-neck
  head.add(mkMesh(tracker.geo(new THREE.CylinderGeometry(0.11, 0.13, 0.16, 10)), darkArmorMat, [0, -0.2, 0]));

  // Angular Cyber-Helmet Head Block (Slot 5 = -Z Panoramic Red Visor CanvasTexture!)
  const headGeo = tracker.geo(new THREE.BoxGeometry(0.46, 0.46, 0.46));
  head.add(
    mkMesh(
      headGeo,
      [
        charcoalMat,
        charcoalMat,
        charcoalMat,
        charcoalMat,
        charcoalMat,
        visorMat, // -Z FORWARD FACE!
      ],
      [0, 0, 0],
    ),
  );
  // Angular crown helmet crest
  head.add(mkMesh(tracker.geo(new THREE.BoxGeometry(0.42, 0.09, 0.48)), titaniumMat, [0, 0.24, 0.01]));
  // Twin metallic side ear-comms + short antenna fin
  for (const sx of [-1, 1]) {
    head.add(
      mkMesh(
        tracker.geo(new THREE.CylinderGeometry(0.09, 0.09, 0.07, 10)),
        titaniumMat,
        [sx * 0.25, 0.01, 0.0],
        [0, 0, Math.PI / 2],
      ),
    );
    head.add(
      mkMesh(
        tracker.geo(new THREE.BoxGeometry(0.03, 0.18, 0.05)),
        crimsonTrimMat,
        [sx * 0.27, 0.12, 0.06],
        [-0.25, 0, 0],
        false,
      ),
    );
  }

  // Animated Bright Red Horizontal Scanner Bar sweeping across the front panoramic visor (-Z)!
  const scannerBarMat = tracker.mat(
    new THREE.MeshBasicMaterial({color: '#ffffff', toneMapped: false}),
  );
  const scannerBar = mkMesh(
    tracker.geo(new THREE.BoxGeometry(0.11, 0.11, 0.024)),
    scannerBarMat,
    [0, 0.02, -0.242],
    undefined,
    false,
  );
  head.add(scannerBar);

  // WIDE-SHOULDERED BULKY ANGULAR PAULDRONS + ARTICULATED ARMS
  const upperArmGeo = tracker.geo(new THREE.BoxGeometry(0.24, 0.34, 0.24));
  const lowerArmGeo = tracker.geo(new THREE.BoxGeometry(0.22, 0.34, 0.23));
  const fistGeo = tracker.geo(new THREE.BoxGeometry(0.24, 0.22, 0.24));
  const pauldronGeo = tracker.geo(new THREE.BoxGeometry(0.36, 0.24, 0.38));
  const pauldronTrimGeo = tracker.geo(new THREE.BoxGeometry(0.38, 0.045, 0.4));

  const lShoulder = new THREE.Group();
  lShoulder.position.set(-0.54, 0.62, 0);
  torso.add(lShoulder);
  lShoulder.add(mkMesh(pauldronGeo, charcoalMat, [-0.04, 0.05, 0], [0, 0, 0.18]));
  lShoulder.add(mkMesh(pauldronTrimGeo, crimsonTrimMat, [-0.04, 0.09, 0], [0, 0, 0.18], false));
  lShoulder.add(mkMesh(upperArmGeo, darkArmorMat, [0, -0.17, 0]));

  const lElbow = new THREE.Group();
  lElbow.position.set(0, -0.34, 0);
  lShoulder.add(lElbow);
  lElbow.add(mkMesh(lowerArmGeo, titaniumMat, [0, -0.16, 0]));
  lElbow.add(mkMesh(fistGeo, charcoalMat, [0, -0.34, 0]));

  const rShoulder = new THREE.Group();
  rShoulder.position.set(0.54, 0.62, 0);
  torso.add(rShoulder);
  rShoulder.add(mkMesh(pauldronGeo, charcoalMat, [0.04, 0.05, 0], [0, 0, -0.18]));
  rShoulder.add(mkMesh(pauldronTrimGeo, crimsonTrimMat, [0.04, 0.09, 0], [0, 0, -0.18], false));
  rShoulder.add(mkMesh(upperArmGeo, darkArmorMat, [0, -0.17, 0]));

  const rElbow = new THREE.Group();
  rElbow.position.set(0, -0.34, 0);
  rShoulder.add(rElbow);
  rElbow.add(mkMesh(lowerArmGeo, titaniumMat, [0, -0.16, 0]));
  rElbow.add(mkMesh(fistGeo, charcoalMat, [0, -0.34, 0]));

  // CRACKLING PLASMA BATON (`batonMesh`, mounted in right hand pivot!)
  // Metallic cyber-hilt + twin glowing neon-red energy coils + glowing plasma shaft & emitter tip!
  const batonMesh = new THREE.Group();
  batonMesh.position.set(0, -0.35, -0.12);
  batonMesh.rotation.set(Math.PI / 2, 0, 0);
  const batonShaftMat = tracker.mat(
    new THREE.MeshBasicMaterial({color: '#ff1e3c', toneMapped: false}),
  );
  const batonCoilMat = tracker.mat(
    new THREE.MeshBasicMaterial({color: '#ffffff', toneMapped: false}),
  );
  // Metallic hilt + guard collar
  batonMesh.add(mkMesh(tracker.geo(new THREE.CylinderGeometry(0.045, 0.052, 0.36, 8)), titaniumMat, [0, -0.2, 0]));
  batonMesh.add(mkMesh(tracker.geo(new THREE.CylinderGeometry(0.085, 0.085, 0.055, 10)), charcoalMat, [0, -0.02, 0]));
  // Emissive plasma shaft
  batonMesh.add(mkMesh(tracker.geo(new THREE.CylinderGeometry(0.052, 0.056, 0.96, 10)), batonShaftMat, [0, 0.48, 0], undefined, false));
  // Twin glowing neon-red energy coils wrapping shaft
  batonMesh.add(mkMesh(tracker.geo(new THREE.TorusGeometry(0.074, 0.016, 6, 14)), batonCoilMat, [0, 0.24, 0], [Math.PI / 2, 0, 0], false));
  batonMesh.add(mkMesh(tracker.geo(new THREE.TorusGeometry(0.074, 0.016, 6, 14)), batonCoilMat, [0, 0.56, 0], [Math.PI / 2, 0, 0], false));
  // Overcharged emitter tip cap
  batonMesh.add(mkMesh(tracker.geo(new THREE.SphereGeometry(0.068, 10, 8)), batonCoilMat, [0, 0.98, 0], undefined, false));
  rElbow.add(batonMesh);

  // ARTICULATED LEGS WITH REINFORCED KNEE GUARDS & HEAVY CYBER-GREAVE BOOTS (Bottom strictly at y = 0!)
  const thighGeo = tracker.geo(new THREE.BoxGeometry(0.27, 0.42, 0.28));
  const kneeGuardGeo = tracker.geo(new THREE.BoxGeometry(0.29, 0.14, 0.1));
  const shinGeo = tracker.geo(new THREE.BoxGeometry(0.25, 0.36, 0.27));
  const bootGeo = tracker.geo(new THREE.BoxGeometry(0.28, 0.18, 0.4));

  const buildLeg = (sideX: number) => {
    const hip = new THREE.Group();
    hip.position.set(sideX, -0.06, 0);
    hips.add(hip);
    hip.add(mkMesh(thighGeo, darkArmorMat, [0, -0.21, 0]));

    const knee = new THREE.Group();
    knee.position.set(0, -0.43, 0);
    hip.add(knee);
    knee.add(mkMesh(kneeGuardGeo, titaniumMat, [0, 0.0, -0.15]));
    knee.add(mkMesh(tracker.geo(new THREE.BoxGeometry(0.18, 0.035, 0.04)), crimsonTrimMat, [0, 0.0, -0.21], undefined, false));
    knee.add(mkMesh(shinGeo, charcoalMat, [0, -0.18, 0]));
    knee.add(mkMesh(bootGeo, titaniumMat, [0, -0.38, -0.05]));
    return {hip, knee};
  };

  const leftLeg = buildLeg(-0.22);
  const rightLeg = buildLeg(0.22);

  return {
    root,
    hips,
    torso,
    head,
    lShoulder,
    lElbow,
    rShoulder,
    rElbow,
    lHip: leftLeg.hip,
    lKnee: leftLeg.knee,
    rHip: rightLeg.hip,
    rKnee: rightLeg.knee,
    batonMesh,
    batonShaftMat,
    scannerBar,
    scannerBarMat,
    visorMat,
    torsoFrontMat,
    torsoBackMat,
    coreStripMat,
    setBatonVisible: (visible: boolean) => {
      batonMesh.visible = visible;
    },
    dispose: () => tracker.dispose(),
  };
}
