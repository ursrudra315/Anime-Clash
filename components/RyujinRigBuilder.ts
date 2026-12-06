import * as THREE from 'three';
import {createSeededRandom} from '../utils';

export interface RyujinRigHandles {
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
  katanaMesh: THREE.Group;
  katanaEdgeMat: THREE.MeshBasicMaterial;
  scarfSeg1: THREE.Group;
  scarfSeg2: THREE.Group;
  scarfSeg3: THREE.Group;
  haoriBack: THREE.Group;
  haoriL: THREE.Group;
  haoriR: THREE.Group;
  eyeTrailGroup: THREE.Group;
  maskMat: THREE.MeshStandardMaterial;
  torsoFrontMat: THREE.MeshStandardMaterial;
  torsoBackMat: THREE.MeshStandardMaterial;
  setMistOpacity: (opacity: number) => void;
  dispose: () => void;
}

class RyujinTracker {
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

/** 512x512 upright forward-facing (-Z) Cyber-Oni Mask CanvasTexture for RYUJIN. */
function createRyujinOniMaskTexture(tracker: RyujinTracker): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const ctx = c.getContext('2d')!;

  // Dark obsidian helmet brow & under-shell (#14121A)
  ctx.fillStyle = '#14121a';
  ctx.fillRect(0, 0, 512, 512);

  // Sculpted Matte Bone-White & Charcoal Geometric Oni Mask Faceplate
  ctx.fillStyle = '#f1efe8';
  ctx.strokeStyle = '#09080d';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(64, 92);
  ctx.lineTo(256, 56);
  ctx.lineTo(448, 92);
  ctx.lineTo(472, 286);
  ctx.lineTo(398, 456);
  ctx.lineTo(256, 488);
  ctx.lineTo(114, 456);
  ctx.lineTo(40, 286);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Angular Charcoal Cheek & Nose Bridge Tactical Plates
  ctx.fillStyle = '#1e1b26';
  ctx.beginPath();
  ctx.moveTo(46, 260);
  ctx.lineTo(164, 294);
  ctx.lineTo(138, 444);
  ctx.lineTo(74, 384);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(466, 260);
  ctx.lineTo(348, 294);
  ctx.lineTo(374, 444);
  ctx.lineTo(438, 384);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Sharp Crimson Ceremonial Forehead Diamond & Cheek Stripes (#E11D48)
  ctx.fillStyle = '#e11d48';
  ctx.beginPath();
  ctx.moveTo(256, 80);
  ctx.lineTo(292, 132);
  ctx.lineTo(256, 174);
  ctx.lineTo(220, 132);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = '#e11d48';
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.moveTo(88, 168);
  ctx.lineTo(168, 198);
  ctx.moveTo(424, 168);
  ctx.lineTo(344, 198);
  ctx.stroke();

  // Dark Eye Sockets + Intensely Glowing Narrow Hot-Crimson Cyber-Oni Eyes (#FF1744)!
  ctx.fillStyle = '#0a070f';
  ctx.beginPath();
  ctx.moveTo(78, 206);
  ctx.lineTo(220, 232);
  ctx.lineTo(204, 268);
  ctx.lineTo(94, 252);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(434, 206);
  ctx.lineTo(292, 232);
  ctx.lineTo(308, 268);
  ctx.lineTo(418, 252);
  ctx.closePath();
  ctx.fill();

  // Narrow blazing crimson eye slits with white-hot core
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#ff1744';
    ctx.beginPath();
    if (side < 0) {
      ctx.moveTo(96, 222);
      ctx.lineTo(208, 240);
      ctx.lineTo(198, 258);
      ctx.lineTo(106, 244);
    } else {
      ctx.moveTo(416, 222);
      ctx.lineTo(304, 240);
      ctx.lineTo(314, 258);
      ctx.lineTo(406, 244);
    }
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#ffd6de';
    ctx.beginPath();
    if (side < 0) {
      ctx.moveTo(126, 232);
      ctx.lineTo(192, 244);
      ctx.lineTo(188, 251);
      ctx.lineTo(124, 240);
    } else {
      ctx.moveTo(386, 232);
      ctx.lineTo(320, 244);
      ctx.lineTo(324, 251);
      ctx.lineTo(388, 240);
    }
    ctx.closePath();
    ctx.fill();
  }

  // Stylized Fanged Cyber-Oni Jaw Guard Plate
  ctx.fillStyle = '#18141f';
  ctx.strokeStyle = '#09080d';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(156, 338);
  ctx.lineTo(256, 318);
  ctx.lineTo(356, 338);
  ctx.lineTo(334, 448);
  ctx.lineTo(256, 470);
  ctx.lineTo(178, 448);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Sharp metallic bone-white oni fangs & crimson jaw seam
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.moveTo(180, 356);
  ctx.lineTo(206, 412);
  ctx.lineTo(222, 362);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(332, 356);
  ctx.lineTo(306, 412);
  ctx.lineTo(290, 362);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = '#ff1744';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(212, 386);
  ctx.lineTo(300, 386);
  ctx.moveTo(224, 416);
  ctx.lineTo(288, 416);
  ctx.stroke();

  const tex = tracker.tex(new THREE.CanvasTexture(c));
  tex.flipY = true;
  tex.center.set(0.5, 0.5);
  tex.rotation = 0;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/** 512x512 Segmented Cyber-Samurai Chest Armor over Crimson-Lined Tactical Robe CanvasTextures. */
function createRyujinTorsoTextures(tracker: RyujinTracker): {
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
  const rng = createSeededRandom(7702);

  for (const ctx of [fCtx, bCtx]) {
    ctx.fillStyle = '#14121a';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 1100; i++) {
      ctx.fillStyle = rng() > 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.09)';
      ctx.fillRect(rng() * 512, rng() * 512, 5, 2);
    }
  }

  // FRONT: Overlapping dark crimson-lined kimono collar + segmented lamellar chest armor + metallic waist sash
  fCtx.fillStyle = '#7f1d1d';
  fCtx.strokeStyle = '#09080d';
  fCtx.lineWidth = 8;
  fCtx.beginPath();
  fCtx.moveTo(148, 0);
  fCtx.lineTo(256, 152);
  fCtx.lineTo(364, 0);
  fCtx.closePath();
  fCtx.fill();
  fCtx.stroke();

  // Layered segmented dark-steel lamellar breastplate lames with crimson energy seams!
  for (let row = 0; row < 4; row++) {
    const ry = 92 + row * 72;
    fCtx.fillStyle = row % 2 === 0 ? '#1e1b26' : '#272332';
    fCtx.fillRect(58, ry, 396, 58);
    fCtx.strokeStyle = '#09080d';
    fCtx.lineWidth = 8;
    fCtx.strokeRect(58, ry, 396, 58);
    // Glowing crimson energy seam between lamellar plates
    fCtx.fillStyle = '#e11d48';
    fCtx.fillRect(72, ry + 54, 368, 8);
  }

  // Central crimson-gold samurai chest diamond crest
  fCtx.fillStyle = '#ff1e4d';
  fCtx.strokeStyle = '#09080d';
  fCtx.lineWidth = 6;
  fCtx.beginPath();
  fCtx.moveTo(256, 124);
  fCtx.lineTo(294, 174);
  fCtx.lineTo(256, 224);
  fCtx.lineTo(218, 174);
  ctxPolygonFinish(fCtx);

  // Metallic crimson-trimmed waist sash (obi)
  for (const ctx of [fCtx, bCtx]) {
    ctx.fillStyle = '#262130';
    ctx.fillRect(0, 392, 512, 102);
    ctx.fillStyle = '#e11d48';
    ctx.fillRect(0, 412, 512, 18);
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(0, 464, 512, 10);
    ctx.strokeStyle = '#09080d';
    ctx.lineWidth = 8;
    ctx.strokeRect(0, 392, 512, 102);
  }

  // BACK: Segmented dark lamellar back armor + glowing crimson crescent blade crest
  for (let row = 0; row < 4; row++) {
    const ry = 76 + row * 74;
    bCtx.fillStyle = '#1c1824';
    bCtx.fillRect(62, ry, 388, 60);
    bCtx.strokeStyle = '#09080d';
    bCtx.lineWidth = 8;
    bCtx.strokeRect(62, ry, 388, 60);
  }
  bCtx.strokeStyle = '#ff1e4d';
  bCtx.lineWidth = 10;
  bCtx.beginPath();
  bCtx.arc(256, 214, 72, Math.PI * 0.15, Math.PI * 1.45);
  bCtx.stroke();

  bmCtx.fillStyle = '#808080';
  bmCtx.fillRect(0, 0, 512, 512);
  bmCtx.strokeStyle = '#252525';
  bmCtx.lineWidth = 10;
  for (let row = 0; row < 4; row++) {
    bmCtx.strokeRect(58, 92 + row * 72, 396, 58);
  }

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

function ctxPolygonFinish(ctx: CanvasRenderingContext2D) {
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

/**
 * Dedicated High-Detail 3D R15 Cyber-Samurai Model (`buildRyujinRig`):
 * - Strictly faces -Z forward with feet grounded at local y = 0 and neutral head (0, 0, 0)
 * - 512x512 upright matte bone-white & charcoal oni mask with hot-crimson eyes (#FF1744)
 * - Obsidian kabuto helmet (#14121A) + twin swept-back metallic crimson crescent horns (#E11D48)
 * - Layered lamellar shoulder guards (sode) with crimson energy seams + split haori coat-tails + 3-segment neck scarf
 * - Blazing curved crimson plasma katana (#FF1E4D) in right hand + angled dark scabbard at left hip
 */
export function buildRyujinRig(): RyujinRigHandles {
  const tracker = new RyujinTracker();
  const root = new THREE.Group();

  const maskMap = createRyujinOniMaskTexture(tracker);
  const torsoTex = createRyujinTorsoTextures(tracker);

  const fadeableMats: THREE.Material[] = [];
  const regMat = <T extends THREE.Material>(m: T): T => {
    tracker.mat(m);
    fadeableMats.push(m);
    return m;
  };

  const obsidianMat = regMat(
    new THREE.MeshStandardMaterial({color: '#14121a', roughness: 0.34, metalness: 0.72}),
  );
  const darkSteelMat = regMat(
    new THREE.MeshStandardMaterial({color: '#252130', roughness: 0.3, metalness: 0.8}),
  );
  const crimsonClothMat = regMat(
    new THREE.MeshStandardMaterial({
      color: '#7f1d1d',
      roughness: 0.68,
      metalness: 0.14,
      side: THREE.DoubleSide,
    }),
  );
  const hornMat = regMat(
    new THREE.MeshStandardMaterial({
      color: '#e11d48',
      emissive: '#be123c',
      emissiveIntensity: 0.75,
      metalness: 0.82,
      roughness: 0.22,
    }),
  );
  const crimsonSeamMat = regMat(
    new THREE.MeshBasicMaterial({color: '#ff1e4d', toneMapped: false}),
  );
  const maskMat = regMat(
    new THREE.MeshStandardMaterial({
      map: maskMap,
      emissive: '#ff1744',
      emissiveMap: maskMap,
      emissiveIntensity: 0.48,
      roughness: 0.32,
      metalness: 0.42,
    }),
  );
  const torsoFrontMat = regMat(
    new THREE.MeshStandardMaterial({
      map: torsoTex.frontMap,
      bumpMap: torsoTex.bumpMap,
      bumpScale: 0.03,
      roughness: 0.36,
      metalness: 0.65,
    }),
  );
  const torsoBackMat = regMat(
    new THREE.MeshStandardMaterial({
      map: torsoTex.backMap,
      bumpMap: torsoTex.bumpMap,
      bumpScale: 0.03,
      roughness: 0.36,
      metalness: 0.65,
    }),
  );

  // HIPS PIVOT (grounded armored shin greaves & boots strictly at y = 0!)
  const hips = new THREE.Group();
  hips.position.set(0, 0.95, 0);
  root.add(hips);

  hips.add(mkMesh(tracker.geo(new THREE.BoxGeometry(0.6, 0.2, 0.36)), obsidianMat, [0, 0.02, 0]));
  // Metallic crimson-trimmed waist sash
  hips.add(mkMesh(tracker.geo(new THREE.BoxGeometry(0.64, 0.14, 0.4)), darkSteelMat, [0, 0.1, 0]));
  hips.add(mkMesh(tracker.geo(new THREE.BoxGeometry(0.66, 0.035, 0.42)), crimsonSeamMat, [0, 0.1, 0], undefined, false));

  // Articulated Split Crimson Haori Coat-Tails at Back/Sides (negative X rotation whips cleanly backward +Z!)
  const haoriBack = new THREE.Group();
  haoriBack.position.set(0, 0.04, 0.21);
  haoriBack.add(mkMesh(tracker.geo(new THREE.BoxGeometry(0.56, 0.68, 0.055)), crimsonClothMat, [0, -0.34, 0.01]));
  haoriBack.add(mkMesh(tracker.geo(new THREE.BoxGeometry(0.57, 0.05, 0.06)), crimsonSeamMat, [0, -0.66, 0.01], undefined, false));
  hips.add(haoriBack);

  const haoriL = new THREE.Group();
  haoriL.position.set(-0.31, 0.04, 0.04);
  haoriL.add(mkMesh(tracker.geo(new THREE.BoxGeometry(0.1, 0.62, 0.32)), crimsonClothMat, [0, -0.31, 0], [0, 0, 0.14]));
  hips.add(haoriL);

  const haoriR = new THREE.Group();
  haoriR.position.set(0.31, 0.04, 0.04);
  haoriR.add(mkMesh(tracker.geo(new THREE.BoxGeometry(0.1, 0.62, 0.32)), crimsonClothMat, [0, -0.31, 0], [0, 0, -0.14]));
  hips.add(haoriR);

  // Matching Angled Dark Katana Scabbard strapped visibly to his LEFT hip!
  const scabbard = new THREE.Group();
  scabbard.position.set(-0.38, 0.05, 0.06);
  scabbard.rotation.set(Math.PI / 2 + 0.44, -0.16, 0.12);
  scabbard.add(mkMesh(tracker.geo(new THREE.BoxGeometry(0.052, 1.38, 0.085)), obsidianMat, [0, 0.32, 0]));
  scabbard.add(mkMesh(tracker.geo(new THREE.BoxGeometry(0.06, 0.09, 0.092)), hornMat, [0, -0.34, 0]));
  scabbard.add(mkMesh(tracker.geo(new THREE.BoxGeometry(0.058, 0.09, 0.09)), hornMat, [0, 0.98, 0]));
  hips.add(scabbard);

  // TORSO PIVOT
  const torso = new THREE.Group();
  torso.position.set(0, 0.14, 0);
  hips.add(torso);

  const torsoGeo = tracker.geo(new THREE.BoxGeometry(0.66, 0.68, 0.36));
  torso.add(
    mkMesh(
      torsoGeo,
      [
        obsidianMat,
        obsidianMat,
        obsidianMat,
        obsidianMat,
        torsoBackMat, // +Z back
        torsoFrontMat, // -Z front!
      ],
      [0, 0.34, 0],
    ),
  );
  // High dark crimson scarf collar wrap around neck
  torso.add(mkMesh(tracker.geo(new THREE.CylinderGeometry(0.21, 0.24, 0.14, 12)), crimsonClothMat, [0, 0.68, 0]));

  // Articulated 3-Segment Glowing-Trimmed Dark Crimson Neck Scarf trailing behind his LEFT shoulder (+Z back!)
  const scarfSeg1 = new THREE.Group();
  scarfSeg1.position.set(-0.22, 0.66, 0.2);
  scarfSeg1.add(mkMesh(tracker.geo(new THREE.BoxGeometry(0.22, 0.42, 0.04)), crimsonClothMat, [0, -0.21, 0.02]));
  scarfSeg1.add(mkMesh(tracker.geo(new THREE.BoxGeometry(0.23, 0.42, 0.018)), crimsonSeamMat, [0, -0.21, 0.042], undefined, false));
  torso.add(scarfSeg1);

  const scarfSeg2 = new THREE.Group();
  scarfSeg2.position.set(0, -0.42, 0.02);
  scarfSeg2.add(mkMesh(tracker.geo(new THREE.BoxGeometry(0.19, 0.42, 0.036)), crimsonClothMat, [0, -0.21, 0.015]));
  scarfSeg1.add(scarfSeg2);

  const scarfSeg3 = new THREE.Group();
  scarfSeg3.position.set(0, -0.42, 0.015);
  scarfSeg3.add(mkMesh(tracker.geo(new THREE.BoxGeometry(0.15, 0.38, 0.03)), crimsonClothMat, [0, -0.19, 0.015]));
  scarfSeg3.add(mkMesh(tracker.geo(new THREE.BoxGeometry(0.16, 0.06, 0.036)), crimsonSeamMat, [0, -0.36, 0.015], undefined, false));
  scarfSeg2.add(scarfSeg3);

  // HEAD PIVOT (Strict neutral rotation 0, 0, 0; -Z forward Oni Mask CanvasTexture!)
  const head = new THREE.Group();
  head.position.set(0, 0.92, 0);
  head.rotation.set(0, 0, 0);
  torso.add(head);

  head.add(mkMesh(tracker.geo(new THREE.CylinderGeometry(0.1, 0.115, 0.16, 10)), obsidianMat, [0, -0.19, 0]));
  head.add(
    mkMesh(
      tracker.geo(new THREE.BoxGeometry(0.45, 0.46, 0.44)),
      [
        obsidianMat,
        obsidianMat,
        obsidianMat,
        obsidianMat,
        obsidianMat,
        maskMat, // -Z FORWARD ONI MASK FACE!
      ],
      [0, 0, 0],
    ),
  );

  // Sleek Dark Obsidian Samurai Kabuto Dome + Flared Back/Side Shikoro Neck Guard
  head.add(
    mkMesh(
      tracker.geo(new THREE.SphereGeometry(0.275, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56)),
      obsidianMat,
      [0, 0.12, 0.01],
    ),
  );
  head.add(mkMesh(tracker.geo(new THREE.BoxGeometry(0.54, 0.07, 0.16)), darkSteelMat, [0, 0.19, -0.18], [0.22, 0, 0]));
  // Rear & side kabuto neck plates (+Z back)
  head.add(mkMesh(tracker.geo(new THREE.BoxGeometry(0.54, 0.22, 0.08)), darkSteelMat, [0, -0.04, 0.26], [0.26, 0, 0]));
  head.add(mkMesh(tracker.geo(new THREE.BoxGeometry(0.08, 0.22, 0.34)), darkSteelMat, [-0.27, -0.02, 0.08], [0, 0, -0.22]));
  head.add(mkMesh(tracker.geo(new THREE.BoxGeometry(0.08, 0.22, 0.34)), darkSteelMat, [0.27, -0.02, 0.08], [0, 0, 0.22]));

  // Twin Swept-Back Metallic Crimson Crescent Kabuto Horns (#E11D48) + Central Crest Stud!
  head.add(mkMesh(tracker.geo(new THREE.OctahedronGeometry(0.065, 0)), hornMat, [0, 0.24, -0.24]));
  for (const sx of [-1, 1]) {
    const hornBase = new THREE.Group();
    hornBase.position.set(sx * 0.08, 0.26, -0.21);
    hornBase.rotation.set(0.32, sx * -0.18, sx * -0.58);
    hornBase.add(mkMesh(tracker.geo(new THREE.ConeGeometry(0.055, 0.42, 6)), hornMat, [0, 0.2, 0]));
    // Upper swept-back crescent tip segment
    hornBase.add(
      mkMesh(
        tracker.geo(new THREE.ConeGeometry(0.036, 0.34, 6)),
        hornMat,
        [sx * 0.06, 0.44, 0.08],
        [0.42, 0, sx * -0.24],
      ),
    );
    head.add(hornBase);
  }

  // Blazing Horizontal Crimson Eye-Glint & Dash Light Trail Group (-Z front)
  const eyeTrailGroup = new THREE.Group();
  eyeTrailGroup.position.set(0, 0.02, -0.245);
  eyeTrailGroup.visible = false;
  eyeTrailGroup.add(mkMesh(tracker.geo(new THREE.BoxGeometry(0.76, 0.034, 0.02)), crimsonSeamMat, [0, 0, 0], undefined, false));
  eyeTrailGroup.add(
    mkMesh(
      tracker.geo(new THREE.BoxGeometry(0.32, 0.06, 0.024)),
      tracker.mat(new THREE.MeshBasicMaterial({color: '#ffffff', toneMapped: false})),
      [0, 0, -0.005],
      undefined,
      false,
    ),
  );
  head.add(eyeTrailGroup);

  // LAYERED ANGULAR DARK-STEEL LAMELLAR SHOULDER GUARDS (SODE) + ARTICULATED ARMS
  const upperArmGeo = tracker.geo(new THREE.BoxGeometry(0.21, 0.32, 0.22));
  const lowerArmGeo = tracker.geo(new THREE.BoxGeometry(0.195, 0.32, 0.2));
  const fistGeo = tracker.geo(new THREE.BoxGeometry(0.21, 0.2, 0.21));
  const sodeLayerGeo = tracker.geo(new THREE.BoxGeometry(0.32, 0.08, 0.34));
  const sodeSeamGeo = tracker.geo(new THREE.BoxGeometry(0.335, 0.022, 0.355));

  const addSode = (shoulder: THREE.Group, sideSign: number) => {
    for (let li = 0; li < 3; li++) {
      const yOff = 0.08 - li * 0.085;
      const xOff = sideSign * (0.04 + li * 0.025);
      shoulder.add(
        mkMesh(sodeLayerGeo, li === 0 ? obsidianMat : darkSteelMat, [xOff, yOff, 0], [0, 0, -sideSign * 0.26]),
      );
      if (li < 2) {
        shoulder.add(
          mkMesh(sodeSeamGeo, crimsonSeamMat, [xOff, yOff - 0.042, 0], [0, 0, -sideSign * 0.26], false),
        );
      }
    }
  };

  const lShoulder = new THREE.Group();
  lShoulder.position.set(-0.48, 0.58, 0);
  torso.add(lShoulder);
  addSode(lShoulder, -1);
  lShoulder.add(mkMesh(upperArmGeo, obsidianMat, [0, -0.16, 0]));

  const lElbow = new THREE.Group();
  lElbow.position.set(0, -0.32, 0);
  lShoulder.add(lElbow);
  lElbow.add(mkMesh(lowerArmGeo, darkSteelMat, [0, -0.16, 0]));
  lElbow.add(mkMesh(fistGeo, obsidianMat, [0, -0.33, 0]));

  const rShoulder = new THREE.Group();
  rShoulder.position.set(0.48, 0.58, 0);
  torso.add(rShoulder);
  addSode(rShoulder, 1);
  rShoulder.add(mkMesh(upperArmGeo, obsidianMat, [0, -0.16, 0]));

  const rElbow = new THREE.Group();
  rElbow.position.set(0, -0.32, 0);
  rShoulder.add(rElbow);
  rElbow.add(mkMesh(lowerArmGeo, darkSteelMat, [0, -0.16, 0]));
  rElbow.add(mkMesh(fistGeo, obsidianMat, [0, -0.33, 0]));

  // BLAZING CRIMSON CURVED KATANA (`katanaMesh`, mounted in right hand pivot!)
  const katanaMesh = new THREE.Group();
  katanaMesh.position.set(0, -0.34, -0.12);
  katanaMesh.rotation.set(Math.PI / 2, 0, 0);

  const katanaBladeMat = regMat(
    new THREE.MeshStandardMaterial({
      color: '#20222e',
      emissive: '#9f1239',
      emissiveIntensity: 0.42,
      metalness: 0.92,
      roughness: 0.14,
    }),
  );
  const katanaEdgeMat = regMat(
    new THREE.MeshBasicMaterial({color: '#ff1e4d', toneMapped: false}),
  );
  const tsubaMat = regMat(
    new THREE.MeshStandardMaterial({color: '#b45309', emissive: '#991b1b', emissiveIntensity: 0.35, metalness: 0.9, roughness: 0.2}),
  );

  // Wrapped hilt + ornate circular bronze-red handguard (tsuba)
  katanaMesh.add(mkMesh(tracker.geo(new THREE.CylinderGeometry(0.032, 0.034, 0.42, 8)), obsidianMat, [0, -0.25, 0]));
  katanaMesh.add(mkMesh(tracker.geo(new THREE.CylinderGeometry(0.11, 0.11, 0.032, 14)), tsubaMat, [0, -0.04, 0]));

  // 3-Segment Sleek Gently Curved Dark-Steel Katana Blade with Emissive Hot-Crimson Plasma Edge (#FF1E4D)!
  const bSeg1 = new THREE.Group();
  bSeg1.position.set(0, -0.03, 0);
  bSeg1.rotation.x = 0.04;
  bSeg1.add(mkMesh(tracker.geo(new THREE.BoxGeometry(0.034, 0.62, 0.092)), katanaBladeMat, [0, 0.31, 0]));
  bSeg1.add(mkMesh(tracker.geo(new THREE.BoxGeometry(0.018, 0.62, 0.028)), katanaEdgeMat, [0, 0.31, -0.048], undefined, false));
  katanaMesh.add(bSeg1);

  const bSeg2 = new THREE.Group();
  bSeg2.position.set(0, 0.61, 0);
  bSeg2.rotation.x = 0.065;
  bSeg2.add(mkMesh(tracker.geo(new THREE.BoxGeometry(0.03, 0.62, 0.084)), katanaBladeMat, [0, 0.31, 0]));
  bSeg2.add(mkMesh(tracker.geo(new THREE.BoxGeometry(0.016, 0.62, 0.025)), katanaEdgeMat, [0, 0.31, -0.044], undefined, false));
  bSeg1.add(bSeg2);

  const bSeg3 = new THREE.Group();
  bSeg3.position.set(0, 0.61, 0);
  bSeg3.rotation.x = 0.085;
  bSeg3.add(mkMesh(tracker.geo(new THREE.BoxGeometry(0.026, 0.56, 0.072)), katanaBladeMat, [0, 0.28, 0]));
  bSeg3.add(mkMesh(tracker.geo(new THREE.ConeGeometry(0.042, 0.18, 4)), katanaBladeMat, [0, 0.64, 0], [0, Math.PI / 4, 0]));
  bSeg3.add(mkMesh(tracker.geo(new THREE.BoxGeometry(0.014, 0.6, 0.022)), katanaEdgeMat, [0, 0.3, -0.038], undefined, false));
  bSeg2.add(bSeg3);
  rElbow.add(katanaMesh);

  // ARTICULATED LEGS WITH ARMORED SHIN GREAVES & BOOTS (Bottom strictly at y = 0!)
  const thighGeo = tracker.geo(new THREE.BoxGeometry(0.25, 0.42, 0.26));
  const greaveGeo = tracker.geo(new THREE.BoxGeometry(0.24, 0.38, 0.26));
  const bootGeo = tracker.geo(new THREE.BoxGeometry(0.26, 0.16, 0.38));

  const buildLeg = (sideX: number) => {
    const hip = new THREE.Group();
    hip.position.set(sideX, -0.06, 0);
    hips.add(hip);
    hip.add(mkMesh(thighGeo, obsidianMat, [0, -0.21, 0]));

    const knee = new THREE.Group();
    knee.position.set(0, -0.43, 0);
    hip.add(knee);
    knee.add(mkMesh(greaveGeo, darkSteelMat, [0, -0.19, 0]));
    knee.add(mkMesh(tracker.geo(new THREE.BoxGeometry(0.045, 0.32, 0.04)), crimsonSeamMat, [0, -0.18, -0.14], undefined, false));
    knee.add(mkMesh(bootGeo, obsidianMat, [0, -0.38, -0.05]));
    return {hip, knee};
  };

  const leftLeg = buildLeg(-0.2);
  const rightLeg = buildLeg(0.2);

  let lastOpacity = 1.0;
  const setMistOpacity = (opacity: number) => {
    const clamped = Math.max(0.15, Math.min(1.0, opacity));
    if (Math.abs(clamped - lastOpacity) < 0.02) return;
    lastOpacity = clamped;
    const isTrans = clamped < 0.99;
    for (const m of fadeableMats) {
      if (m.transparent !== isTrans) {
        m.transparent = isTrans;
        m.needsUpdate = true;
      }
      m.opacity = clamped;
    }
  };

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
    katanaMesh,
    katanaEdgeMat,
    scarfSeg1,
    scarfSeg2,
    scarfSeg3,
    haoriBack,
    haoriL,
    haoriR,
    eyeTrailGroup,
    maskMat,
    torsoFrontMat,
    torsoBackMat,
    setMistOpacity,
    dispose: () => tracker.dispose(),
  };
}
