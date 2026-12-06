import * as THREE from 'three';
import {createSeededRandom} from '../utils';

export interface TitanXRigHandles {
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
  leftCannonPivot: THREE.Group;
  rightCannonPivot: THREE.Group;
  leftCannonBarrel: THREE.Group;
  rightCannonBarrel: THREE.Group;
  cannonTipMat: THREE.MeshBasicMaterial;
  thrusterGroup: THREE.Group;
  thrusterFlameMeshes: THREE.Group[];
  visorMat: THREE.MeshStandardMaterial;
  visorGlareBar: THREE.Mesh;
  coreMat: THREE.MeshStandardMaterial;
  coreInnerMat: THREE.MeshBasicMaterial;
  rGauntletGlow: THREE.Mesh;
  torsoFrontMat: THREE.MeshStandardMaterial;
  torsoBackMat: THREE.MeshStandardMaterial;
  dispose: () => void;
}

class TitanXTracker {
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

/** 512x512 Upright Forward-Facing (-Z) Heavy Mech Visor Helmet CanvasTexture for TITAN-X. */
function createTitanXVisorTexture(tracker: TitanXTracker): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const ctx = c.getContext('2d')!;
  const rng = createSeededRandom(9101);

  // Heavy gunmetal-slate armored mech helmet base (#1E2230)
  ctx.fillStyle = '#1e2230';
  ctx.fillRect(0, 0, 512, 512);

  // Brushed industrial titanium grain
  for (let i = 0; i < 900; i++) {
    ctx.fillStyle = rng() > 0.5 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.09)';
    ctx.fillRect(rng() * 512, rng() * 512, 12, 2);
  }

  // Heavy Angled Forehead Armor Brow Plate
  ctx.fillStyle = '#2a3044';
  ctx.strokeStyle = '#090b12';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(28, 32);
  ctx.lineTo(484, 32);
  ctx.lineTo(458, 178);
  ctx.lineTo(256, 206);
  ctx.lineTo(54, 178);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Subtle Yellow-Black Industrial Hazard Accent Micro-Stripes on Upper Temple Vents
  for (const sx of [64, 384]) {
    ctx.fillStyle = '#facc15';
    ctx.fillRect(sx, 68, 64, 24);
    ctx.fillStyle = '#111827';
    for (let k = 0; k < 4; k++) {
      ctx.beginPath();
      ctx.moveTo(sx + k * 18, 68);
      ctx.lineTo(sx + k * 18 + 10, 68);
      ctx.lineTo(sx + k * 18 + 2, 92);
      ctx.lineTo(sx + k * 18 - 8, 92);
      ctx.closePath();
      ctx.fill();
    }
    ctx.strokeStyle = '#090b12';
    ctx.lineWidth = 4;
    ctx.strokeRect(sx, 68, 64, 24);
  }

  // Deep Recessed Optical Visor Housing
  ctx.fillStyle = '#07060d';
  ctx.beginPath();
  ctx.moveTo(46, 198);
  ctx.lineTo(256, 224);
  ctx.lineTo(466, 198);
  ctx.lineTo(448, 286);
  ctx.lineTo(256, 304);
  ctx.lineTo(64, 286);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#090b12';
  ctx.lineWidth = 8;
  ctx.stroke();

  // Narrow Blazing Electric-Purple Optical Visor Strip (#B026FF -> white-violet core!)
  const vg = ctx.createLinearGradient(0, 218, 0, 284);
  vg.addColorStop(0, '#9333ea');
  vg.addColorStop(0.5, '#d946ef');
  vg.addColorStop(1, '#7e22ce');
  ctx.fillStyle = vg;
  ctx.beginPath();
  ctx.moveTo(64, 218);
  ctx.lineTo(256, 238);
  ctx.lineTo(448, 218);
  ctx.lineTo(436, 270);
  ctx.lineTo(256, 286);
  ctx.lineTo(76, 270);
  ctx.closePath();
  ctx.fill();

  // White-Hot Inner Optical Sensor Band + Central Targeting Divider
  ctx.fillStyle = '#f5d0fe';
  ctx.beginPath();
  ctx.moveTo(88, 236);
  ctx.lineTo(256, 252);
  ctx.lineTo(424, 236);
  ctx.lineTo(418, 256);
  ctx.lineTo(256, 270);
  ctx.lineTo(94, 256);
  ctx.closePath();
  ctx.fill();

  // Reinforced Chamfered Cheek & Heavy Hydraulic Jaw Guard Plates
  ctx.fillStyle = '#252b3d';
  ctx.strokeStyle = '#090b12';
  ctx.lineWidth = 9;
  // Left cheek guard
  ctx.beginPath();
  ctx.moveTo(32, 284);
  ctx.lineTo(186, 314);
  ctx.lineTo(156, 466);
  ctx.lineTo(54, 424);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Right cheek guard
  ctx.beginPath();
  ctx.moveTo(480, 284);
  ctx.lineTo(326, 314);
  ctx.lineTo(356, 466);
  ctx.lineTo(458, 424);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Central Armored Chin Grille & Respirator Slits
  ctx.fillStyle = '#181c28';
  ctx.beginPath();
  ctx.moveTo(176, 326);
  ctx.lineTo(336, 326);
  ctx.lineTo(318, 474);
  ctx.lineTo(256, 492);
  ctx.lineTo(194, 474);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Dark metallic breathing vents + subtle purple chin indicator
  ctx.fillStyle = '#0b0e17';
  for (let row = 0; row < 3; row++) {
    ctx.fillRect(204, 356 + row * 32, 104, 16);
  }
  ctx.fillStyle = '#b026ff';
  ctx.fillRect(236, 456, 40, 10);

  const tex = tracker.tex(new THREE.CanvasTexture(c));
  tex.flipY = true;
  tex.center.set(0.5, 0.5);
  tex.rotation = 0;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/** 512x512 Dark-Titanium Industrial Mech Torso Front & Back CanvasTextures for TITAN-X. */
function createTitanXTorsoTextures(tracker: TitanXTracker): {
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
  const rng = createSeededRandom(9102);

  for (const ctx of [fCtx, bCtx]) {
    ctx.fillStyle = '#23283a';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 1200; i++) {
      ctx.fillStyle = rng() > 0.5 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.1)';
      ctx.fillRect(rng() * 512, rng() * 512, 10, 2);
    }
  }

  // FRONT: Layered Titanium Pectoral Plates + Recessed Circular Reactor Bay + Hazard Stripes
  fCtx.fillStyle = '#2e354c';
  fCtx.strokeStyle = '#0b0e18';
  fCtx.lineWidth = 10;
  // Left & Right heavy chest armor blocks
  fCtx.fillRect(24, 34, 186, 224);
  fCtx.strokeRect(24, 34, 186, 224);
  fCtx.fillRect(302, 34, 186, 224);
  fCtx.strokeRect(302, 34, 186, 224);

  // Industrial corner rivets
  fCtx.fillStyle = '#64748b';
  for (const [rx, ry] of [
    [46, 56],
    [188, 56],
    [46, 236],
    [188, 236],
    [324, 56],
    [466, 56],
    [324, 236],
    [466, 236],
  ]) {
    fCtx.beginPath();
    fCtx.arc(rx, ry, 7, 0, Math.PI * 2);
    fCtx.fill();
  }

  // Recessed Central Electric-Purple Core Reactor Bay
  fCtx.fillStyle = '#090b14';
  fCtx.beginPath();
  fCtx.arc(256, 178, 92, 0, Math.PI * 2);
  fCtx.fill();
  fCtx.strokeStyle = '#475569';
  fCtx.lineWidth = 12;
  fCtx.stroke();

  const rg = fCtx.createRadialGradient(256, 178, 12, 256, 178, 76);
  rg.addColorStop(0, '#ffffff');
  rg.addColorStop(0.35, '#e879f9');
  rg.addColorStop(0.72, '#9333ea');
  rg.addColorStop(1, '#2e1065');
  fCtx.fillStyle = rg;
  fCtx.beginPath();
  fCtx.arc(256, 178, 74, 0, Math.PI * 2);
  fCtx.fill();

  // Glowing purple power conduit channels radiating from chest core
  fCtx.strokeStyle = '#a855f7';
  fCtx.lineWidth = 9;
  fCtx.beginPath();
  fCtx.moveTo(164, 178);
  fCtx.lineTo(36, 178);
  fCtx.moveTo(348, 178);
  fCtx.lineTo(476, 178);
  fCtx.moveTo(256, 270);
  fCtx.lineTo(256, 360);
  fCtx.stroke();

  // Lower Armored Abdomen Segments + Yellow-Black Industrial Hazard Trim Belt
  for (let row = 0; row < 2; row++) {
    const ry = 294 + row * 58;
    fCtx.fillStyle = '#1c2130';
    fCtx.fillRect(68, ry, 376, 46);
    fCtx.strokeStyle = '#090b12';
    fCtx.lineWidth = 8;
    fCtx.strokeRect(68, ry, 376, 46);
  }

  // Bold Yellow-Black Diagonal Hazard Trim across Waist Strip (Front & Back)
  for (const ctx of [fCtx, bCtx]) {
    ctx.fillStyle = '#facc15';
    ctx.fillRect(0, 424, 512, 54);
    ctx.fillStyle = '#111827';
    for (let x = -40; x < 560; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, 424);
      ctx.lineTo(x + 24, 424);
      ctx.lineTo(x + 6, 478);
      ctx.lineTo(x - 18, 478);
      ctx.closePath();
      ctx.fill();
    }
    ctx.strokeStyle = '#090b12';
    ctx.lineWidth = 8;
    ctx.strokeRect(0, 424, 512, 54);
  }

  // BACK: Heavy Spine Thruster Mount Bay + Thermal Cooling Louvers
  bCtx.fillStyle = '#1a1f2e';
  bCtx.strokeStyle = '#090b12';
  bCtx.lineWidth = 10;
  bCtx.fillRect(54, 44, 404, 344);
  bCtx.strokeRect(54, 44, 404, 344);
  bCtx.fillStyle = '#0f1320';
  for (let row = 0; row < 5; row++) {
    bCtx.fillRect(92, 82 + row * 56, 328, 32);
  }
  // Glowing purple spine reactor conduit bar
  bCtx.fillStyle = '#a855f7';
  bCtx.fillRect(242, 62, 28, 304);

  // BUMP MAP for crisp metallic panel seams
  bmCtx.fillStyle = '#808080';
  bmCtx.fillRect(0, 0, 512, 512);
  bmCtx.strokeStyle = '#202020';
  bmCtx.lineWidth = 12;
  bmCtx.strokeRect(24, 34, 186, 224);
  bmCtx.strokeRect(302, 34, 186, 224);
  bmCtx.strokeRect(68, 294, 376, 46);
  bmCtx.strokeRect(68, 352, 376, 46);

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
 * Dedicated Towering High-Detail 3D R15 Heavy Mech Model (`buildTitanXRig`):
 * - Strictly faces -Z forward with feet grounded at local y = 0 and neutral head (0, 0, 0)
 * - 512x512 upright gunmetal-slate visor helmet (#1E2230) with electric-purple optical strip (#B026FF)
 * - Broad dark-titanium torso (#23283A) with yellow-black hazard trim & 3D recessed electric-purple chest reactor
 * - Massive hexagonal armored pauldrons, hydraulic piston forearms, oversized gauntlets, reinforced knees & wide mech boots
 * - Articulated twin shoulder plasma cannons (`leftCannonPivot`/`rightCannonPivot` + recoiling inner barrels)
 * - Armored rear jet-thruster pack (`thrusterGroup` + toggleable bright purple flame cones) mounted on +Z back
 */
export function buildTitanXRig(): TitanXRigHandles {
  const tracker = new TitanXTracker();
  const root = new THREE.Group();

  const visorMap = createTitanXVisorTexture(tracker);
  const torsoTex = createTitanXTorsoTextures(tracker);

  const gunmetalMat = tracker.mat(
    new THREE.MeshStandardMaterial({
      color: '#1e2230',
      roughness: 0.34,
      metalness: 0.78,
    }),
  );
  const titaniumMat = tracker.mat(
    new THREE.MeshStandardMaterial({
      color: '#2d3448',
      roughness: 0.3,
      metalness: 0.84,
    }),
  );
  const darkJointMat = tracker.mat(
    new THREE.MeshStandardMaterial({
      color: '#12151f',
      roughness: 0.48,
      metalness: 0.68,
    }),
  );
  const pistonSteelMat = tracker.mat(
    new THREE.MeshStandardMaterial({
      color: '#94a3b8',
      roughness: 0.2,
      metalness: 0.94,
    }),
  );
  const hazardYellowMat = tracker.mat(
    new THREE.MeshStandardMaterial({
      color: '#eab308',
      roughness: 0.42,
      metalness: 0.4,
    }),
  );
  const purpleTrimMat = tracker.mat(
    new THREE.MeshBasicMaterial({color: '#b026ff', toneMapped: false}),
  );
  const cannonTipMat = tracker.mat(
    new THREE.MeshBasicMaterial({color: '#e879f9', toneMapped: false}),
  );
  const visorMat = tracker.mat(
    new THREE.MeshStandardMaterial({
      map: visorMap,
      emissive: '#b026ff',
      emissiveMap: visorMap,
      emissiveIntensity: 0.72,
      roughness: 0.28,
      metalness: 0.62,
    }),
  );
  const coreMat = tracker.mat(
    new THREE.MeshStandardMaterial({
      color: '#c084fc',
      emissive: '#a855f7',
      emissiveIntensity: 2.2,
      roughness: 0.16,
      metalness: 0.25,
      toneMapped: false,
    }),
  );
  const coreInnerMat = tracker.mat(
    new THREE.MeshBasicMaterial({color: '#f5d0fe', toneMapped: false}),
  );
  const torsoFrontMat = tracker.mat(
    new THREE.MeshStandardMaterial({
      map: torsoTex.frontMap,
      bumpMap: torsoTex.bumpMap,
      bumpScale: 0.035,
      roughness: 0.34,
      metalness: 0.78,
    }),
  );
  const torsoBackMat = tracker.mat(
    new THREE.MeshStandardMaterial({
      map: torsoTex.backMap,
      bumpMap: torsoTex.bumpMap,
      bumpScale: 0.035,
      roughness: 0.34,
      metalness: 0.78,
    }),
  );

  // HIPS PIVOT (wide hydraulic mech boots grounded strictly at local y = 0!)
  const hips = new THREE.Group();
  hips.position.set(0, 1.0, 0);
  root.add(hips);

  hips.add(mkMesh(tracker.geo(new THREE.BoxGeometry(0.86, 0.24, 0.5)), gunmetalMat, [0, 0.02, 0]));
  // Armored groin bumper & side hip skirts
  hips.add(mkMesh(tracker.geo(new THREE.BoxGeometry(0.32, 0.28, 0.54)), titaniumMat, [0, -0.02, -0.02]));
  hips.add(mkMesh(tracker.geo(new THREE.BoxGeometry(0.14, 0.24, 0.44)), titaniumMat, [-0.46, -0.02, 0], [0, 0, 0.16]));
  hips.add(mkMesh(tracker.geo(new THREE.BoxGeometry(0.14, 0.24, 0.44)), titaniumMat, [0.46, -0.02, 0], [0, 0, -0.16]));
  hips.add(mkMesh(tracker.geo(new THREE.BoxGeometry(0.88, 0.045, 0.52)), hazardYellowMat, [0, 0.11, 0]));

  // BROAD ARMORED TORSO PIVOT
  const torso = new THREE.Group();
  torso.position.set(0, 0.14, 0);
  hips.add(torso);

  torso.add(
    mkMesh(
      tracker.geo(new THREE.BoxGeometry(1.04, 0.78, 0.58)),
      [
        gunmetalMat,
        gunmetalMat,
        titaniumMat,
        darkJointMat,
        torsoBackMat, // +Z back
        torsoFrontMat, // -Z front!
      ],
      [0, 0.39, 0],
    ),
  );
  // Heavy angled upper pectoral overhang & armored collar framing the helmet
  torso.add(mkMesh(tracker.geo(new THREE.BoxGeometry(1.12, 0.24, 0.64)), titaniumMat, [0, 0.66, -0.03]));
  torso.add(mkMesh(tracker.geo(new THREE.BoxGeometry(0.68, 0.16, 0.12)), gunmetalMat, [0, 0.82, 0.2]));
  torso.add(mkMesh(tracker.geo(new THREE.BoxGeometry(0.12, 0.18, 0.42)), titaniumMat, [-0.34, 0.82, 0.04]));
  torso.add(mkMesh(tracker.geo(new THREE.BoxGeometry(0.12, 0.18, 0.42)), titaniumMat, [0.34, 0.82, 0.04]));

  // 3D Recessed Glowing Electric-Purple Chest Reactor Ring & Core (-Z front!)
  torso.add(
    mkMesh(
      tracker.geo(new THREE.TorusGeometry(0.18, 0.048, 8, 18)),
      titaniumMat,
      [0, 0.47, -0.3],
    ),
  );
  torso.add(
    mkMesh(
      tracker.geo(new THREE.CylinderGeometry(0.155, 0.155, 0.06, 16)),
      coreMat,
      [0, 0.47, -0.3],
      [Math.PI / 2, 0, 0],
      false,
    ),
  );
  torso.add(
    mkMesh(
      tracker.geo(new THREE.OctahedronGeometry(0.095, 0)),
      coreInnerMat,
      [0, 0.47, -0.33],
      undefined,
      false,
    ),
  );

  // ARTICULATED TWIN SHOULDER PLASMA CANNONS (Mounted directly above both shoulders, aiming -Z forward!)
  // Positive +X rotation on leftCannonPivot/rightCannonPivot pitches barrels UPWARD toward flying heroes!
  const buildCannon = (sideX: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(sideX, 0.88, -0.04);
    torso.add(pivot);

    // Armored articulated turret gimbal mount
    pivot.add(mkMesh(tracker.geo(new THREE.BoxGeometry(0.28, 0.24, 0.42)), gunmetalMat, [0, 0, 0.06]));
    pivot.add(mkMesh(tracker.geo(new THREE.BoxGeometry(0.3, 0.045, 0.36)), hazardYellowMat, [0, 0.12, 0.06]));

    // Recoiling inner heavy twin-rail barrel assembly (moves +Z backward on recoil!)
    const barrel = new THREE.Group();
    pivot.add(barrel);

    // Primary thick plasma barrel pointing strictly along -Z
    barrel.add(
      mkMesh(
        tracker.geo(new THREE.CylinderGeometry(0.115, 0.145, 0.96, 12)),
        titaniumMat,
        [0, 0.02, -0.44],
        [Math.PI / 2, 0, 0],
      ),
    );
    // Armored square rail shroud & hydraulic recoil piston underneath barrel
    barrel.add(mkMesh(tracker.geo(new THREE.BoxGeometry(0.24, 0.12, 0.62)), gunmetalMat, [0, 0.1, -0.34]));
    barrel.add(
      mkMesh(
        tracker.geo(new THREE.CylinderGeometry(0.04, 0.04, 0.56, 8)),
        pistonSteelMat,
        [0, -0.1, -0.32],
        [Math.PI / 2, 0, 0],
      ),
    );
    // Glowing purple plasma side-coils & muzzle aperture at -Z tip
    barrel.add(mkMesh(tracker.geo(new THREE.BoxGeometry(0.26, 0.045, 0.48)), purpleTrimMat, [0, 0.02, -0.44], undefined, false));
    barrel.add(
      mkMesh(
        tracker.geo(new THREE.TorusGeometry(0.11, 0.026, 6, 14)),
        cannonTipMat,
        [0, 0.02, -0.92],
        undefined,
        false,
      ),
    );
    barrel.add(
      mkMesh(
        tracker.geo(new THREE.SphereGeometry(0.088, 10, 10)),
        cannonTipMat,
        [0, 0.02, -0.93],
        undefined,
        false,
      ),
    );
    return {pivot, barrel};
  };

  const leftCannon = buildCannon(-0.56);
  const rightCannon = buildCannon(0.56);

  // ARMORED REAR JET-THRUSTER PACK (Mounted cleanly on rear torso +Z back!)
  const thrusterGroup = new THREE.Group();
  thrusterGroup.position.set(0, 0.44, 0.34);
  torso.add(thrusterGroup);

  // Heavy twin-turbine central housing
  thrusterGroup.add(mkMesh(tracker.geo(new THREE.BoxGeometry(0.76, 0.54, 0.24)), gunmetalMat, [0, 0.04, 0.04]));
  thrusterGroup.add(mkMesh(tracker.geo(new THREE.BoxGeometry(0.18, 0.46, 0.28)), titaniumMat, [0, 0.04, 0.08]));
  thrusterGroup.add(mkMesh(tracker.geo(new THREE.BoxGeometry(0.08, 0.36, 0.04)), purpleTrimMat, [0, 0.04, 0.23], undefined, false));

  const thrusterFlameMeshes: THREE.Group[] = [];
  const outerFlameMat = tracker.mat(
    new THREE.MeshBasicMaterial({
      color: '#a855f7',
      transparent: true,
      opacity: 0.88,
      toneMapped: false,
    }),
  );
  const innerFlameMat = tracker.mat(
    new THREE.MeshBasicMaterial({color: '#f5d0fe', toneMapped: false}),
  );
  for (const sx of [-0.28, 0.28]) {
    const noz = new THREE.Group();
    noz.position.set(sx, -0.04, 0.14);
    noz.rotation.set(-0.22, sx * 0.24, 0);
    // Heavy angled turbine nozzle housing
    noz.add(
      mkMesh(
        tracker.geo(new THREE.CylinderGeometry(0.12, 0.18, 0.3, 10)),
        titaniumMat,
        [0, 0, 0.12],
        [Math.PI / 2, 0, 0],
      ),
    );
    noz.add(
      mkMesh(
        tracker.geo(new THREE.CylinderGeometry(0.11, 0.11, 0.05, 10)),
        purpleTrimMat,
        [0, 0, 0.26],
        [Math.PI / 2, 0, 0],
        false,
      ),
    );
    // Toggleable bright purple plasma jet flame cone shooting out +Z!
    const flame = new THREE.Group();
    flame.position.set(0, 0, 0.28);
    flame.visible = false;
    flame.add(
      mkMesh(
        tracker.geo(new THREE.ConeGeometry(0.22, 1.38, 10)),
        outerFlameMat,
        [0, 0, 0.68],
        [Math.PI / 2, 0, 0],
        false,
      ),
    );
    flame.add(
      mkMesh(
        tracker.geo(new THREE.ConeGeometry(0.11, 0.86, 8)),
        innerFlameMat,
        [0, 0, 0.44],
        [Math.PI / 2, 0, 0],
        false,
      ),
    );
    noz.add(flame);
    thrusterFlameMeshes.push(flame);
    thrusterGroup.add(noz);
  }

  // HEAD PIVOT (Strict neutral rotation 0, 0, 0; upright -Z Visor CanvasTexture on slot 5!)
  const head = new THREE.Group();
  head.position.set(0, 1.0, -0.02);
  head.rotation.set(0, 0, 0);
  torso.add(head);

  // Thick armored hydraulic neck column
  head.add(mkMesh(tracker.geo(new THREE.CylinderGeometry(0.14, 0.17, 0.18, 10)), darkJointMat, [0, -0.18, 0]));
  head.add(
    mkMesh(
      tracker.geo(new THREE.BoxGeometry(0.42, 0.42, 0.44)),
      [
        gunmetalMat,
        gunmetalMat,
        titaniumMat,
        darkJointMat,
        gunmetalMat,
        visorMat, // -Z FRONT VISOR!
      ],
      [0, 0, 0],
    ),
  );
  // Angular armored helmet crown crest & side communication ear pods
  head.add(mkMesh(tracker.geo(new THREE.BoxGeometry(0.2, 0.1, 0.48)), titaniumMat, [0, 0.23, 0.02]));
  head.add(mkMesh(tracker.geo(new THREE.BoxGeometry(0.08, 0.2, 0.22)), titaniumMat, [-0.24, 0.02, 0.02]));
  head.add(mkMesh(tracker.geo(new THREE.BoxGeometry(0.08, 0.2, 0.22)), titaniumMat, [0.24, 0.02, 0.02]));
  // Vertical tactical antenna fin on left side
  head.add(mkMesh(tracker.geo(new THREE.BoxGeometry(0.035, 0.26, 0.05)), pistonSteelMat, [-0.26, 0.2, 0.06], [0.16, 0, 0]));

  // Surging horizontal electric-purple visor glare bar (-Z front, flares on lock-on/telegraph/Royal Entry!)
  const visorGlareBar = mkMesh(
    tracker.geo(new THREE.BoxGeometry(0.56, 0.044, 0.024)),
    tracker.mat(new THREE.MeshBasicMaterial({color: '#e879f9', toneMapped: false})),
    [0, 0.01, -0.232],
    undefined,
    false,
  );
  visorGlareBar.visible = false;
  head.add(visorGlareBar);

  // MASSIVE HEXAGONAL ARMORED PAULDRONS + PISTON-DETAILED ARMS + OVERSIZED GAUNTLETS
  const upperArmGeo = tracker.geo(new THREE.BoxGeometry(0.28, 0.34, 0.28));
  const lowerArmGeo = tracker.geo(new THREE.BoxGeometry(0.32, 0.36, 0.32));
  const pistonGeo = tracker.geo(new THREE.CylinderGeometry(0.038, 0.038, 0.34, 8));
  const gauntletGeo = tracker.geo(new THREE.BoxGeometry(0.34, 0.28, 0.36));

  const addPauldron = (shoulder: THREE.Group, sideSign: number) => {
    // Hexagonal heavy armored pauldron core
    shoulder.add(
      mkMesh(
        tracker.geo(new THREE.CylinderGeometry(0.25, 0.32, 0.34, 6)),
        titaniumMat,
        [sideSign * 0.06, 0.08, 0],
        [0, 0, -sideSign * 0.22],
      ),
    );
    // Outer chamfered armor cap + purple seam trim
    shoulder.add(
      mkMesh(
        tracker.geo(new THREE.BoxGeometry(0.38, 0.26, 0.44)),
        gunmetalMat,
        [sideSign * 0.14, 0.04, 0],
        [0, 0, -sideSign * 0.28],
      ),
    );
    shoulder.add(
      mkMesh(
        tracker.geo(new THREE.BoxGeometry(0.4, 0.04, 0.46)),
        purpleTrimMat,
        [sideSign * 0.14, -0.02, 0],
        [0, 0, -sideSign * 0.28],
        false,
      ),
    );
  };

  const lShoulder = new THREE.Group();
  lShoulder.position.set(-0.74, 0.58, 0);
  torso.add(lShoulder);
  addPauldron(lShoulder, -1);
  lShoulder.add(mkMesh(upperArmGeo, gunmetalMat, [0, -0.18, 0]));
  lShoulder.add(mkMesh(pistonGeo, pistonSteelMat, [-0.15, -0.18, 0.04]));

  const lElbow = new THREE.Group();
  lElbow.position.set(0, -0.36, 0);
  lShoulder.add(lElbow);
  lElbow.add(mkMesh(lowerArmGeo, titaniumMat, [0, -0.18, 0]));
  lElbow.add(mkMesh(pistonGeo, pistonSteelMat, [-0.17, -0.17, -0.04]));
  lElbow.add(mkMesh(gauntletGeo, gunmetalMat, [0, -0.38, -0.02]));
  lElbow.add(mkMesh(tracker.geo(new THREE.BoxGeometry(0.36, 0.055, 0.1)), purpleTrimMat, [0, -0.34, -0.18], undefined, false));

  const rShoulder = new THREE.Group();
  rShoulder.position.set(0.74, 0.58, 0);
  torso.add(rShoulder);
  addPauldron(rShoulder, 1);
  rShoulder.add(mkMesh(upperArmGeo, gunmetalMat, [0, -0.18, 0]));
  rShoulder.add(mkMesh(pistonGeo, pistonSteelMat, [0.15, -0.18, 0.04]));

  const rElbow = new THREE.Group();
  rElbow.position.set(0, -0.36, 0);
  rShoulder.add(rElbow);
  rElbow.add(mkMesh(lowerArmGeo, titaniumMat, [0, -0.18, 0]));
  rElbow.add(mkMesh(pistonGeo, pistonSteelMat, [0.17, -0.17, -0.04]));
  rElbow.add(mkMesh(gauntletGeo, gunmetalMat, [0, -0.38, -0.02]));
  rElbow.add(mkMesh(tracker.geo(new THREE.BoxGeometry(0.36, 0.055, 0.1)), purpleTrimMat, [0, -0.34, -0.18], undefined, false));

  // Toggleable Blazing Violet Right-Gauntlet Shell (flares during Sky-Grab Telegraph & Lunge!)
  const rGauntletGlow = mkMesh(
    tracker.geo(new THREE.BoxGeometry(0.44, 0.38, 0.46)),
    tracker.mat(
      new THREE.MeshBasicMaterial({
        color: '#c084fc',
        transparent: true,
        opacity: 0.55,
        toneMapped: false,
      }),
    ),
    [0, -0.38, -0.02],
    undefined,
    false,
  );
  rGauntletGlow.visible = false;
  rElbow.add(rGauntletGlow);

  // HEAVY HYDRAULIC LEGS WITH REINFORCED KNEE BUMPERS & WIDE MECH BOOTS (Strictly grounded at local y = 0!)
  // Math check: hips.y(1.0) + hip.y(-0.08) + knee.y(-0.44) + bootBottom(-0.48) = 0.00!
  const thighGeo = tracker.geo(new THREE.BoxGeometry(0.34, 0.42, 0.36));
  const shinGeo = tracker.geo(new THREE.BoxGeometry(0.34, 0.36, 0.38));
  const kneeBumperGeo = tracker.geo(new THREE.BoxGeometry(0.36, 0.22, 0.16));
  const bootGeo = tracker.geo(new THREE.BoxGeometry(0.42, 0.2, 0.56));
  const legPistonGeo = tracker.geo(new THREE.CylinderGeometry(0.044, 0.044, 0.38, 8));

  const buildLeg = (sideX: number) => {
    const sideSign = sideX < 0 ? -1 : 1;
    const hip = new THREE.Group();
    hip.position.set(sideX, -0.08, 0);
    hips.add(hip);
    hip.add(mkMesh(thighGeo, gunmetalMat, [0, -0.21, 0]));
    hip.add(mkMesh(legPistonGeo, pistonSteelMat, [sideSign * 0.18, -0.21, 0.06]));

    const knee = new THREE.Group();
    knee.position.set(0, -0.44, 0);
    hip.add(knee);
    // Reinforced armored knee bumper (-Z front)
    knee.add(mkMesh(kneeBumperGeo, titaniumMat, [0, 0.02, -0.22]));
    knee.add(mkMesh(tracker.geo(new THREE.BoxGeometry(0.28, 0.04, 0.04)), hazardYellowMat, [0, 0.08, -0.31]));
    // Heavy hydraulic shin & wide mech boot (center y = -0.38, height = 0.20 -> bottom = -0.48 => local y = 0.0!)
    knee.add(mkMesh(shinGeo, titaniumMat, [0, -0.18, 0]));
    knee.add(mkMesh(legPistonGeo, pistonSteelMat, [sideSign * 0.18, -0.18, 0.12]));
    knee.add(mkMesh(bootGeo, gunmetalMat, [0, -0.38, -0.06]));
    knee.add(mkMesh(tracker.geo(new THREE.BoxGeometry(0.44, 0.05, 0.14)), purpleTrimMat, [0, -0.34, -0.32], undefined, false));
    return {hip, knee};
  };

  const leftLeg = buildLeg(-0.32);
  const rightLeg = buildLeg(0.32);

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
    leftCannonPivot: leftCannon.pivot,
    rightCannonPivot: rightCannon.pivot,
    leftCannonBarrel: leftCannon.barrel,
    rightCannonBarrel: rightCannon.barrel,
    cannonTipMat,
    thrusterGroup,
    thrusterFlameMeshes,
    visorMat,
    visorGlareBar,
    coreMat,
    coreInnerMat,
    rGauntletGlow,
    torsoFrontMat,
    torsoBackMat,
    dispose: () => tracker.dispose(),
  };
}
