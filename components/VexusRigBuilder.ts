import * as THREE from 'three';
import {createSeededRandom} from '../utils';

export interface VexusRigHandles {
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
  haloGroup: THREE.Group;
  haloOuterMat: THREE.MeshBasicMaterial;
  haloGoldMat: THREE.MeshBasicMaterial;
  lFloatShoulder: THREE.Group;
  rFloatShoulder: THREE.Group;
  lWristRing: THREE.Mesh;
  rWristRing: THREE.Mesh;
  galaxyCapeGroup: THREE.Group;
  capeSeg1: THREE.Group;
  capeSeg2: THREE.Group;
  capeSeg3: THREE.Group;
  capeSeg4: THREE.Group;
  barrageOrbGroup: THREE.Group;
  barrageOrbs: THREE.Group[];
  eyeGlareGroup: THREE.Group;
  levitationRingGroup: THREE.Group;
  faceMat: THREE.MeshStandardMaterial;
  torsoFrontMat: THREE.MeshStandardMaterial;
  torsoBackMat: THREE.MeshStandardMaterial;
  setBlinkOpacity: (alpha: number) => void;
  dispose: () => void;
}

class VexusTracker {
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

/** 512x512 Upright Forward-Facing (-Z) Cosmic Overlord Face CanvasTexture for VEXUS. */
function createVexusFaceTexture(tracker: VexusTracker): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const ctx = c.getContext('2d')!;

  // Pale cosmic-slate noble complexion with subtle obsidian crown shadow along brow
  const bg = ctx.createLinearGradient(0, 0, 0, 512);
  bg.addColorStop(0, '#4a4368');
  bg.addColorStop(0.24, '#8b92b2');
  bg.addColorStop(0.75, '#9ea5c4');
  bg.addColorStop(1, '#717896');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 512);

  // Sculpted Dark-Obsidian Helm Brow Framing Upper Forehead (#120B24)
  ctx.fillStyle = '#120b24';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(512, 0);
  ctx.lineTo(512, 162);
  ctx.lineTo(440, 146);
  ctx.lineTo(256, 188);
  ctx.lineTo(72, 146);
  ctx.lineTo(0, 162);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#a855f7';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(0, 162);
  ctx.lineTo(72, 146);
  ctx.lineTo(256, 188);
  ctx.lineTo(440, 146);
  ctx.lineTo(512, 162);
  ctx.stroke();

  // Sharp, cold aristocratic eyebrows
  ctx.strokeStyle = '#140c29';
  ctx.lineWidth = 14;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(86, 206);
  ctx.lineTo(212, 224);
  ctx.moveTo(426, 206);
  ctx.lineTo(300, 224);
  ctx.stroke();

  // Piercing Glowing Void-Violet Eyes (#D946EF) with dark shadowed sockets & bright magenta-white cores
  for (const dir of [-1, 1]) {
    const cx = 256 + dir * 102;
    const cy = 266;
    // Deep shadowed eye socket
    ctx.fillStyle = '#130726';
    ctx.beginPath();
    ctx.moveTo(cx - dir * 64, cy - 2);
    ctx.lineTo(cx, cy - 26);
    ctx.lineTo(cx + dir * 68, cy - 16);
    ctx.lineTo(cx + dir * 48, cy + 20);
    ctx.lineTo(cx - dir * 48, cy + 18);
    ctx.closePath();
    ctx.fill();

    // Glowing void-violet iris flare
    const eg = ctx.createRadialGradient(cx, cy - 2, 4, cx, cy - 2, 46);
    eg.addColorStop(0, '#ffffff');
    eg.addColorStop(0.32, '#f0abfc');
    eg.addColorStop(0.68, '#d946ef');
    eg.addColorStop(1, 'rgba(168,85,247,0)');
    ctx.fillStyle = eg;
    ctx.beginPath();
    ctx.ellipse(cx, cy - 2, 46, 20, dir * -0.1, 0, Math.PI * 2);
    ctx.fill();

    // Crisp luminous inner pupil slit
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(cx, cy - 2, 16, 8, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Glowing Hairline Violet Rune Marks along both cheekbones
  ctx.strokeStyle = '#d946ef';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  for (const dir of [-1, 1]) {
    const sx = 256 + dir * 170;
    ctx.beginPath();
    ctx.moveTo(sx, 316);
    ctx.lineTo(256 + dir * 116, 336);
    ctx.lineTo(256 + dir * 96, 376);
    ctx.moveTo(256 + dir * 144, 326);
    ctx.lineTo(256 + dir * 134, 358);
    ctx.stroke();

    // Luminous star-dot node on cheekbone rune
    ctx.fillStyle = '#f5d0fe';
    ctx.beginPath();
    ctx.arc(256 + dir * 116, 336, 5.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle sharp nose ridge shadow
  ctx.strokeStyle = 'rgba(20, 12, 40, 0.42)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(256, 260);
  ctx.lineTo(248, 342);
  ctx.lineTo(264, 346);
  ctx.stroke();

  // Cold, composed sovereign expression (calm thin line with slight imperious tilt)
  ctx.strokeStyle = '#1e1538';
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.moveTo(206, 408);
  ctx.quadraticCurveTo(256, 402, 308, 406);
  ctx.stroke();

  // Subtle chin highlight & dark obsidian jaw trim
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(234, 434);
  ctx.lineTo(278, 434);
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

/** 512x512 Midnight-Indigo & Obsidian Cosmic Robe Armor CanvasTextures with Neon-Violet Constellation Lines. */
function createVexusArmorTextures(tracker: VexusTracker): {
  frontMap: THREE.CanvasTexture;
  backMap: THREE.CanvasTexture;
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
  const rng = createSeededRandom(9401);

  for (const ctx of [fCtx, bCtx]) {
    // Deep midnight-indigo & obsidian cosmic armor base (#0F0A1F)
    const gr = ctx.createLinearGradient(0, 0, 0, 512);
    gr.addColorStop(0, '#160d2e');
    gr.addColorStop(0.5, '#0f0a1f');
    gr.addColorStop(1, '#090514');
    ctx.fillStyle = gr;
    ctx.fillRect(0, 0, 512, 512);

    // Faint stardust shimmer baked into cosmic obsidian plates
    for (let i = 0; i < 160; i++) {
      ctx.fillStyle = i % 3 === 0 ? 'rgba(217,70,239,0.34)' : 'rgba(255,255,255,0.25)';
      ctx.beginPath();
      ctx.arc(rng() * 512, rng() * 512, 0.8 + rng() * 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // FRONT: Sculpted Obsidian Chest Armor Plates + Neon-Violet Constellation Lines (#A855F7) + Gold Sovereign Trim
  fCtx.strokeStyle = '#291b4d';
  fCtx.lineWidth = 8;
  fCtx.beginPath();
  fCtx.moveTo(46, 32);
  fCtx.lineTo(256, 132);
  fCtx.lineTo(466, 32);
  fCtx.lineTo(432, 340);
  fCtx.lineTo(256, 462);
  fCtx.lineTo(80, 340);
  fCtx.closePath();
  fCtx.stroke();

  // Glowing Neon-Violet Constellation Geometry across chest
  const nodes: [number, number][] = [
    [256, 168],
    [138, 128],
    [374, 128],
    [116, 256],
    [396, 256],
    [256, 314],
    [176, 384],
    [336, 384],
  ];
  const edges: [number, number][] = [
    [0, 1],
    [0, 2],
    [1, 3],
    [2, 4],
    [0, 5],
    [3, 5],
    [4, 5],
    [5, 6],
    [5, 7],
    [1, 2],
  ];
  fCtx.strokeStyle = '#a855f7';
  fCtx.lineWidth = 6;
  for (const [a, b] of edges) {
    fCtx.beginPath();
    fCtx.moveTo(nodes[a][0], nodes[a][1]);
    fCtx.lineTo(nodes[b][0], nodes[b][1]);
    fCtx.stroke();
  }
  for (const [nx, ny] of nodes) {
    const ng = fCtx.createRadialGradient(nx, ny, 2, nx, ny, 18);
    ng.addColorStop(0, '#ffffff');
    ng.addColorStop(0.45, '#e879f9');
    ng.addColorStop(1, 'rgba(168,85,247,0)');
    fCtx.fillStyle = ng;
    fCtx.beginPath();
    fCtx.arc(nx, ny, 18, 0, Math.PI * 2);
    fCtx.fill();
  }

  // Regal Gold-and-Violet Waist Sash Trim
  for (const ctx of [fCtx, bCtx]) {
    ctx.fillStyle = '#1b1038';
    ctx.fillRect(0, 428, 512, 60);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(0, 428, 512, 8);
    ctx.fillRect(0, 480, 512, 8);
    ctx.fillStyle = '#c084fc';
    ctx.fillRect(0, 450, 512, 14);
  }

  // BACK: Glowing Vertical Spine Constellation Sigil
  bCtx.strokeStyle = '#a855f7';
  bCtx.lineWidth = 6;
  bCtx.beginPath();
  bCtx.moveTo(256, 60);
  bCtx.lineTo(256, 412);
  bCtx.moveTo(156, 150);
  bCtx.lineTo(256, 210);
  bCtx.lineTo(356, 150);
  bCtx.moveTo(176, 290);
  bCtx.lineTo(256, 240);
  bCtx.lineTo(336, 290);
  bCtx.stroke();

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

  return {frontMap, backMap};
}

/** 512x512 Deep-Space Nebula & Starlight CanvasTexture with Glowing Violet Hem Rim for Tattered Galaxy Cape. */
function createGalaxyCapeTexture(tracker: VexusTracker): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const ctx = c.getContext('2d')!;
  const rng = createSeededRandom(9402);

  // Deep cosmic void base
  const bg = ctx.createLinearGradient(0, 0, 0, 512);
  bg.addColorStop(0, '#070312');
  bg.addColorStop(0.55, '#13072b');
  bg.addColorStop(1, '#240b4c');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 512);

  // Swirling violet, magenta & deep-indigo nebula clouds
  for (let i = 0; i < 14; i++) {
    const nx = rng() * 512;
    const ny = rng() * 440;
    const nr = 65 + rng() * 110;
    const ng = ctx.createRadialGradient(nx, ny, 8, nx, ny, nr);
    ng.addColorStop(
      0,
      i % 3 === 0
        ? 'rgba(217, 70, 239, 0.36)'
        : i % 2 === 0
          ? 'rgba(139, 92, 246, 0.32)'
          : 'rgba(56, 189, 248, 0.2)',
    );
    ng.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = ng;
    ctx.fillRect(0, 0, 512, 512);
  }

  // Crisp starlight pinpoints & tiny 4-point star sparkles
  for (let i = 0; i < 320; i++) {
    const sx = rng() * 512;
    const sy = rng() * 490;
    const r = i % 15 === 0 ? 2.8 : i % 5 === 0 ? 1.6 : 0.9;
    ctx.fillStyle = i % 8 === 0 ? '#f0abfc' : i % 6 === 0 ? '#7dd3fc' : '#ffffff';
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Glowing Neon-Violet Jagged Rim along bottom hem!
  const hemGrad = ctx.createLinearGradient(0, 444, 0, 512);
  hemGrad.addColorStop(0, 'rgba(168, 85, 247, 0)');
  hemGrad.addColorStop(0.65, 'rgba(217, 70, 239, 0.82)');
  hemGrad.addColorStop(1, '#f5d0fe');
  ctx.fillStyle = hemGrad;
  ctx.fillRect(0, 444, 512, 68);

  const tex = tracker.tex(new THREE.CanvasTexture(c));
  tex.flipY = true;
  tex.center.set(0.5, 0.5);
  tex.rotation = 0;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Dedicated Regal 3D R15 Cosmic Overlord Model (`buildVexusRig`):
 * - Strictly faces -Z forward with neutral head (0, 0, 0) & boots at local y = 0
 * - 512x512 upright cosmic-slate face CanvasTexture with glowing void-violet eyes (#D946EF) & cheekbone runes
 * - Sculpted dark-obsidian helm crest (#120B24) + rotating floating violet-and-gold crown halo cleanly behind head (+Z)
 * - 512x512 deep midnight-indigo & obsidian cosmic armor (#0F0A1F) with neon-violet constellation lines (#A855F7)
 * - Floating segmented angular shoulder plates + 2 spinning violet wrist orbital rings
 * - 4-segment hinged tattered zero-gravity galaxy cape (`galaxyCapeGroup`) billowing upward & backward (+Z)
 * - Pre-built 4-orb `barrageOrbGroup` beside shoulders (zero runtime allocations!)
 */
export function buildVexusRig(): VexusRigHandles {
  const tracker = new VexusTracker();
  const root = new THREE.Group();

  const faceMap = createVexusFaceTexture(tracker);
  const armorTex = createVexusArmorTextures(tracker);
  const capeMap = createGalaxyCapeTexture(tracker);

  const obsidianMat = tracker.mat(
    new THREE.MeshStandardMaterial({
      color: '#120b24',
      roughness: 0.26,
      metalness: 0.78,
    }),
  );
  const midnightMat = tracker.mat(
    new THREE.MeshStandardMaterial({
      color: '#0f0a1f',
      roughness: 0.34,
      metalness: 0.65,
    }),
  );
  const goldTrimMat = tracker.mat(
    new THREE.MeshStandardMaterial({
      color: '#facc15',
      emissive: '#a16207',
      emissiveIntensity: 0.45,
      roughness: 0.22,
      metalness: 0.9,
    }),
  );
  const violetGlowMat = tracker.mat(
    new THREE.MeshBasicMaterial({color: '#a855f7', toneMapped: false}),
  );
  const magentaCoreMat = tracker.mat(
    new THREE.MeshBasicMaterial({color: '#f0abfc', toneMapped: false}),
  );
  const haloOuterMat = tracker.mat(
    new THREE.MeshBasicMaterial({color: '#c084fc', toneMapped: false}),
  );
  const haloGoldMat = tracker.mat(
    new THREE.MeshBasicMaterial({color: '#fde047', toneMapped: false}),
  );
  const faceMat = tracker.mat(
    new THREE.MeshStandardMaterial({
      map: faceMap,
      emissive: '#d946ef',
      emissiveMap: faceMap,
      emissiveIntensity: 0.42,
      roughness: 0.36,
      metalness: 0.18,
    }),
  );
  const torsoFrontMat = tracker.mat(
    new THREE.MeshStandardMaterial({
      map: armorTex.frontMap,
      emissive: '#581c87',
      emissiveIntensity: 0.35,
      roughness: 0.3,
      metalness: 0.7,
    }),
  );
  const torsoBackMat = tracker.mat(
    new THREE.MeshStandardMaterial({
      map: armorTex.backMap,
      emissive: '#581c87',
      emissiveIntensity: 0.35,
      roughness: 0.3,
      metalness: 0.7,
    }),
  );
  const capeMat = tracker.mat(
    new THREE.MeshStandardMaterial({
      map: capeMap,
      emissive: '#7e22ce',
      emissiveMap: capeMap,
      emissiveIntensity: 0.62,
      roughness: 0.55,
      metalness: 0.22,
      side: THREE.DoubleSide,
    }),
  );

  const fadeableMats: THREE.Material[] = [
    obsidianMat,
    midnightMat,
    goldTrimMat,
    faceMat,
    torsoFrontMat,
    torsoBackMat,
    capeMat,
  ];
  const setBlinkOpacity = (alpha: number) => {
    const trans = alpha < 0.99;
    for (const m of fadeableMats) {
      m.transparent = trans;
      m.opacity = alpha;
    }
  };

  // HIPS PIVOT (Sleek sovereign proportions grounded at local y = 0)
  const hips = new THREE.Group();
  hips.position.set(0, 1.0, 0);
  root.add(hips);

  // Regal Armored Pelvis & Flowing Split Cosmic Robe Tassets
  hips.add(mkMesh(tracker.geo(new THREE.BoxGeometry(0.58, 0.2, 0.34)), obsidianMat, [0, 0.02, 0]));
  hips.add(mkMesh(tracker.geo(new THREE.BoxGeometry(0.62, 0.04, 0.38)), goldTrimMat, [0, 0.1, 0]));
  // Front & side armored robe skirts
  hips.add(mkMesh(tracker.geo(new THREE.BoxGeometry(0.24, 0.54, 0.05)), midnightMat, [0, -0.22, -0.18], [0.1, 0, 0]));
  hips.add(mkMesh(tracker.geo(new THREE.BoxGeometry(0.22, 0.04, 0.06)), violetGlowMat, [0, -0.47, -0.21], [0.1, 0, 0], false));
  hips.add(mkMesh(tracker.geo(new THREE.BoxGeometry(0.06, 0.5, 0.32)), midnightMat, [-0.31, -0.18, 0], [0, 0, 0.14]));
  hips.add(mkMesh(tracker.geo(new THREE.BoxGeometry(0.06, 0.5, 0.32)), midnightMat, [0.31, -0.18, 0], [0, 0, -0.14]));

  // Subtle Glowing Violet Levitation Ring hovering beneath boots
  const levitationRingGroup = new THREE.Group();
  levitationRingGroup.position.set(0, -0.96, 0);
  hips.add(levitationRingGroup);
  levitationRingGroup.add(
    mkMesh(
      tracker.geo(new THREE.RingGeometry(0.46, 0.62, 24)),
      tracker.mat(
        new THREE.MeshBasicMaterial({
          color: '#a855f7',
          transparent: true,
          opacity: 0.72,
          side: THREE.DoubleSide,
          toneMapped: false,
        }),
      ),
      [0, 0, 0],
      [-Math.PI / 2, 0, 0],
      false,
    ),
  );
  levitationRingGroup.add(
    mkMesh(
      tracker.geo(new THREE.RingGeometry(0.22, 0.32, 6)),
      tracker.mat(
        new THREE.MeshBasicMaterial({
          color: '#e879f9',
          transparent: true,
          opacity: 0.66,
          side: THREE.DoubleSide,
          toneMapped: false,
        }),
      ),
      [0, -0.08, 0],
      [-Math.PI / 2, 0, 0],
      false,
    ),
  );

  // SLEEK IMPOSING SOVEREIGN TORSO PIVOT
  const torso = new THREE.Group();
  torso.position.set(0, 0.12, 0);
  hips.add(torso);

  torso.add(
    mkMesh(
      tracker.geo(new THREE.BoxGeometry(0.68, 0.78, 0.38)),
      [
        midnightMat,
        midnightMat,
        obsidianMat,
        obsidianMat,
        torsoBackMat, // +Z back
        torsoFrontMat, // -Z front!
      ],
      [0, 0.39, 0],
    ),
  );
  // High Sculpted Sovereign Cosmic Collar framing the neck & jawline
  torso.add(mkMesh(tracker.geo(new THREE.BoxGeometry(0.58, 0.24, 0.08)), obsidianMat, [0, 0.84, 0.18], [-0.18, 0, 0]));
  torso.add(mkMesh(tracker.geo(new THREE.BoxGeometry(0.6, 0.04, 0.1)), goldTrimMat, [0, 0.96, 0.2], [-0.18, 0, 0]));
  torso.add(mkMesh(tracker.geo(new THREE.BoxGeometry(0.08, 0.22, 0.28)), obsidianMat, [-0.32, 0.82, 0.08], [0, 0, 0.24]));
  torso.add(mkMesh(tracker.geo(new THREE.BoxGeometry(0.08, 0.22, 0.28)), obsidianMat, [0.32, 0.82, 0.08], [0, 0, -0.24]));
  // Central Glowing Violet Constellation Medallion on Chest (-Z front)
  torso.add(
    mkMesh(
      tracker.geo(new THREE.OctahedronGeometry(0.095, 0)),
      magentaCoreMat,
      [0, 0.52, -0.21],
      undefined,
      false,
    ),
  );
  torso.add(
    mkMesh(
      tracker.geo(new THREE.TorusGeometry(0.13, 0.018, 6, 16)),
      goldTrimMat,
      [0, 0.52, -0.2],
      undefined,
      false,
    ),
  );

  // FLOATING SEGMENTED ANGULAR SHOULDER PLATES (Hover slightly detached above shoulders!)
  const buildFloatShoulder = (sideSign: number) => {
    const grp = new THREE.Group();
    grp.position.set(sideSign * 0.56, 0.78, 0);
    torso.add(grp);
    // Primary sharp angular obsidian hover-plate
    grp.add(
      mkMesh(
        tracker.geo(new THREE.BoxGeometry(0.32, 0.09, 0.38)),
        obsidianMat,
        [sideSign * 0.04, 0.06, 0],
        [0, 0, -sideSign * 0.36],
      ),
    );
    // Secondary outer levitating wing-plate + violet underside glow
    grp.add(
      mkMesh(
        tracker.geo(new THREE.BoxGeometry(0.24, 0.06, 0.3)),
        midnightMat,
        [sideSign * 0.22, 0.18, 0.02],
        [0, 0, -sideSign * 0.56],
      ),
    );
    grp.add(
      mkMesh(
        tracker.geo(new THREE.BoxGeometry(0.28, 0.025, 0.34)),
        violetGlowMat,
        [sideSign * 0.04, 0.01, 0],
        [0, 0, -sideSign * 0.36],
        false,
      ),
    );
    grp.add(
      mkMesh(
        tracker.geo(new THREE.BoxGeometry(0.34, 0.025, 0.4)),
        goldTrimMat,
        [sideSign * 0.04, 0.11, 0],
        [0, 0, -sideSign * 0.36],
      ),
    );
    return grp;
  };
  const lFloatShoulder = buildFloatShoulder(-1);
  const rFloatShoulder = buildFloatShoulder(1);

  // TATTERED ZERO-GRAVITY GALAXY CAPE (`galaxyCapeGroup` — 4 Hinged Cloth Segments mounted cleanly behind torso +Z!)
  const galaxyCapeGroup = new THREE.Group();
  galaxyCapeGroup.position.set(0, 0.74, 0.21);
  torso.add(galaxyCapeGroup);

  const capeSeg1 = new THREE.Group();
  galaxyCapeGroup.add(capeSeg1);
  capeSeg1.add(mkMesh(tracker.geo(new THREE.BoxGeometry(0.76, 0.42, 0.035)), capeMat, [0, -0.21, 0.02], undefined, true));
  capeSeg1.add(mkMesh(tracker.geo(new THREE.BoxGeometry(0.78, 0.035, 0.045)), goldTrimMat, [0, -0.02, 0.025]));

  const capeSeg2 = new THREE.Group();
  capeSeg2.position.set(0, -0.42, 0);
  capeSeg1.add(capeSeg2);
  capeSeg2.add(mkMesh(tracker.geo(new THREE.BoxGeometry(0.88, 0.42, 0.03)), capeMat, [0, -0.21, 0.02], undefined, true));

  const capeSeg3 = new THREE.Group();
  capeSeg3.position.set(0, -0.42, 0);
  capeSeg2.add(capeSeg3);
  capeSeg3.add(mkMesh(tracker.geo(new THREE.BoxGeometry(1.0, 0.4, 0.028)), capeMat, [0, -0.2, 0.02], undefined, true));

  // Segment 4: Jagged tattered cosmic hem strips with glowing violet rim!
  const capeSeg4 = new THREE.Group();
  capeSeg4.position.set(0, -0.4, 0);
  capeSeg3.add(capeSeg4);
  for (const [tx, tw, th] of [
    [-0.36, 0.24, 0.34],
    [-0.12, 0.22, 0.44],
    [0.12, 0.22, 0.38],
    [0.36, 0.24, 0.46],
  ]) {
    capeSeg4.add(mkMesh(tracker.geo(new THREE.BoxGeometry(tw, th, 0.024)), capeMat, [tx, -th * 0.5, 0.02], undefined, false));
    capeSeg4.add(
      mkMesh(
        tracker.geo(new THREE.BoxGeometry(tw + 0.01, 0.032, 0.03)),
        violetGlowMat,
        [tx, -th + 0.015, 0.022],
        undefined,
        false,
      ),
    );
  }

  // PRE-BUILT 4-ORB VOID BARRAGE ARC BESIDE SHOULDERS (Visible during Phase A 0.35s summon!)
  const barrageOrbGroup = new THREE.Group();
  barrageOrbGroup.position.set(0, 0.65, -0.18);
  barrageOrbGroup.visible = false;
  torso.add(barrageOrbGroup);
  const barrageOrbs: THREE.Group[] = [];
  const orbOuterMat = tracker.mat(
    new THREE.MeshBasicMaterial({
      color: '#6b21a8',
      transparent: true,
      opacity: 0.78,
      toneMapped: false,
    }),
  );
  const orbPositions: [number, number, number][] = [
    [-0.95, 0.36, -0.1],
    [-0.58, 0.72, -0.18],
    [0.58, 0.72, -0.18],
    [0.95, 0.36, -0.1],
  ];
  for (const [ox, oy, oz] of orbPositions) {
    const og = new THREE.Group();
    og.position.set(ox, oy, oz);
    og.add(mkMesh(tracker.geo(new THREE.SphereGeometry(0.11, 10, 10)), magentaCoreMat, undefined, undefined, false));
    og.add(mkMesh(tracker.geo(new THREE.IcosahedronGeometry(0.19, 1)), orbOuterMat, undefined, undefined, false));
    barrageOrbs.push(og);
    barrageOrbGroup.add(og);
  }

  // HEAD PIVOT (Strict neutral rotation 0, 0, 0; upright -Z Cosmic Face on slot 5!)
  const head = new THREE.Group();
  head.position.set(0, 1.0, 0);
  head.rotation.set(0, 0, 0);
  torso.add(head);

  head.add(mkMesh(tracker.geo(new THREE.CylinderGeometry(0.09, 0.11, 0.14, 10)), obsidianMat, [0, -0.18, 0]));
  head.add(
    mkMesh(
      tracker.geo(new THREE.BoxGeometry(0.38, 0.42, 0.38)),
      [
        obsidianMat,
        obsidianMat,
        obsidianMat,
        obsidianMat,
        obsidianMat,
        faceMat, // -Z FRONT FACE!
      ],
      [0, 0, 0],
    ),
  );

  // Sculpted Dark-Obsidian Cosmic Helm Crest (#120B24) with swept sovereign horns & gold filigree
  head.add(mkMesh(tracker.geo(new THREE.BoxGeometry(0.42, 0.12, 0.42)), obsidianMat, [0, 0.22, 0.01]));
  head.add(mkMesh(tracker.geo(new THREE.ConeGeometry(0.08, 0.36, 5)), obsidianMat, [0, 0.4, -0.1], [-0.28, 0, 0]));
  head.add(mkMesh(tracker.geo(new THREE.ConeGeometry(0.045, 0.24, 5)), goldTrimMat, [0, 0.38, -0.14], [-0.28, 0, 0]));
  // Twin swept obsidian-violet crown fins
  head.add(mkMesh(tracker.geo(new THREE.ConeGeometry(0.075, 0.5, 6)), obsidianMat, [-0.24, 0.36, 0.04], [-0.36, 0, 0.44]));
  head.add(mkMesh(tracker.geo(new THREE.ConeGeometry(0.075, 0.5, 6)), obsidianMat, [0.24, 0.36, 0.04], [-0.36, 0, -0.44]));
  head.add(mkMesh(tracker.geo(new THREE.BoxGeometry(0.025, 0.36, 0.025)), violetGlowMat, [-0.28, 0.36, 0.01], [-0.36, 0, 0.44], false));
  head.add(mkMesh(tracker.geo(new THREE.BoxGeometry(0.025, 0.36, 0.025)), violetGlowMat, [0.28, 0.36, 0.01], [-0.36, 0, -0.44], false));

  // FLOATING ROTATING COSMIC CROWN HALO (Hovering cleanly behind head at +Z!)
  const haloGroup = new THREE.Group();
  haloGroup.position.set(0, 0.22, 0.34);
  head.add(haloGroup);
  haloGroup.add(
    mkMesh(
      tracker.geo(new THREE.TorusGeometry(0.56, 0.026, 8, 32)),
      haloOuterMat,
      undefined,
      undefined,
      false,
    ),
  );
  haloGroup.add(
    mkMesh(
      tracker.geo(new THREE.TorusGeometry(0.42, 0.018, 6, 24)),
      haloGoldMat,
      undefined,
      undefined,
      false,
    ),
  );
  // 8 radiant starlight spikes orbiting on the crown halo ring
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    haloGroup.add(
      mkMesh(
        tracker.geo(new THREE.OctahedronGeometry(i % 2 === 0 ? 0.055 : 0.036, 0)),
        i % 2 === 0 ? haloGoldMat : haloOuterMat,
        [Math.cos(a) * 0.56, Math.sin(a) * 0.56, 0],
        undefined,
        false,
      ),
    );
  }

  // Piercing Violet-White Eye Glare Flare (-Z front, flares on Royal Entry Shot 2 & spell casts!)
  const eyeGlareGroup = new THREE.Group();
  eyeGlareGroup.position.set(0, 0.0, -0.215);
  eyeGlareGroup.visible = false;
  head.add(eyeGlareGroup);
  eyeGlareGroup.add(mkMesh(tracker.geo(new THREE.BoxGeometry(0.84, 0.032, 0.015)), haloOuterMat, undefined, undefined, false));
  eyeGlareGroup.add(mkMesh(tracker.geo(new THREE.BoxGeometry(0.36, 0.06, 0.02)), magentaCoreMat, undefined, undefined, false));

  // SLEEK ARTICULATED ARMS WITH CONSTELLATION SLEEVES & SPINNING WRIST ORBITAL RINGS
  const upperArmGeo = tracker.geo(new THREE.BoxGeometry(0.18, 0.34, 0.18));
  const lowerArmGeo = tracker.geo(new THREE.BoxGeometry(0.16, 0.34, 0.16));
  const handGeo = tracker.geo(new THREE.BoxGeometry(0.14, 0.16, 0.14));
  const wristRingGeo = tracker.geo(new THREE.TorusGeometry(0.145, 0.018, 6, 18));

  const lShoulder = new THREE.Group();
  lShoulder.position.set(-0.46, 0.62, 0);
  torso.add(lShoulder);
  lShoulder.add(mkMesh(upperArmGeo, midnightMat, [0, -0.17, 0]));
  lShoulder.add(mkMesh(tracker.geo(new THREE.BoxGeometry(0.025, 0.28, 0.03)), violetGlowMat, [-0.095, -0.17, 0], undefined, false));

  const lElbow = new THREE.Group();
  lElbow.position.set(0, -0.34, 0);
  lShoulder.add(lElbow);
  lElbow.add(mkMesh(lowerArmGeo, obsidianMat, [0, -0.17, 0]));
  lElbow.add(mkMesh(handGeo, obsidianMat, [0, -0.38, 0]));
  const lWristRing = mkMesh(wristRingGeo, violetGlowMat, [0, -0.31, 0], [Math.PI / 2, 0, 0], false);
  lElbow.add(lWristRing);

  const rShoulder = new THREE.Group();
  rShoulder.position.set(0.46, 0.62, 0);
  torso.add(rShoulder);
  rShoulder.add(mkMesh(upperArmGeo, midnightMat, [0, -0.17, 0]));
  rShoulder.add(mkMesh(tracker.geo(new THREE.BoxGeometry(0.025, 0.28, 0.03)), violetGlowMat, [0.095, -0.17, 0], undefined, false));

  const rElbow = new THREE.Group();
  rElbow.position.set(0, -0.34, 0);
  rShoulder.add(rElbow);
  rElbow.add(mkMesh(lowerArmGeo, obsidianMat, [0, -0.17, 0]));
  rElbow.add(mkMesh(handGeo, obsidianMat, [0, -0.38, 0]));
  const rWristRing = mkMesh(wristRingGeo, violetGlowMat, [0, -0.31, 0], [Math.PI / 2, 0, 0], false);
  rElbow.add(rWristRing);

  // SLEEK ARMORED SOVEREIGN LEGS (Grounded at local y = 0: hips.y(1.0) + hip.y(-0.08) + knee.y(-0.44) + bootBottom(-0.48) = 0.00!)
  const thighGeo = tracker.geo(new THREE.BoxGeometry(0.21, 0.42, 0.22));
  const shinGeo = tracker.geo(new THREE.BoxGeometry(0.19, 0.36, 0.2));
  const bootGeo = tracker.geo(new THREE.BoxGeometry(0.22, 0.16, 0.34));

  const buildLeg = (sideX: number) => {
    const hip = new THREE.Group();
    hip.position.set(sideX, -0.08, 0);
    hips.add(hip);
    hip.add(mkMesh(thighGeo, midnightMat, [0, -0.21, 0]));

    const knee = new THREE.Group();
    knee.position.set(0, -0.44, 0);
    hip.add(knee);
    knee.add(mkMesh(shinGeo, obsidianMat, [0, -0.18, 0]));
    knee.add(mkMesh(tracker.geo(new THREE.BoxGeometry(0.04, 0.3, 0.04)), violetGlowMat, [0, -0.18, -0.105], undefined, false));
    knee.add(mkMesh(bootGeo, obsidianMat, [0, -0.4, -0.04]));
    knee.add(mkMesh(tracker.geo(new THREE.BoxGeometry(0.23, 0.035, 0.35)), goldTrimMat, [0, -0.33, -0.04]));
    return {hip, knee};
  };

  const leftLeg = buildLeg(-0.18);
  const rightLeg = buildLeg(0.18);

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
    haloGroup,
    haloOuterMat,
    haloGoldMat,
    lFloatShoulder,
    rFloatShoulder,
    lWristRing,
    rWristRing,
    galaxyCapeGroup,
    capeSeg1,
    capeSeg2,
    capeSeg3,
    capeSeg4,
    barrageOrbGroup,
    barrageOrbs,
    eyeGlareGroup,
    levitationRingGroup,
    faceMat,
    torsoFrontMat,
    torsoBackMat,
    setBlinkOpacity,
    dispose: () => tracker.dispose(),
  };
}
