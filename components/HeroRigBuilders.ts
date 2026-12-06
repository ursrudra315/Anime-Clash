import * as THREE from 'three';
import type {HeroId} from '../types';
import {createSeededRandom} from '../utils';

export interface FaceExpressionPack {
  normal: THREE.CanvasTexture;
  attack: THREE.CanvasTexture;
  hurt: THREE.CanvasTexture;
  awakened?: THREE.CanvasTexture;
}

export interface HeroRigHandles {
  heroId: HeroId;
  root: THREE.Group;
  baseHipY: number;
  baseHipsScale: [number, number, number];
  hips: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  hairPivot: THREE.Group;
  lShoulder: THREE.Group;
  lElbow: THREE.Group;
  rShoulder: THREE.Group;
  rElbow: THREE.Group;
  rFistGroup: THREE.Group;
  lHip: THREE.Group;
  lKnee: THREE.Group;
  rHip: THREE.Group;
  rKnee: THREE.Group;
  // Articulated cloth & accessory pivots
  capeSeg1?: THREE.Group;
  capeSeg2?: THREE.Group;
  capeSeg3?: THREE.Group;
  capeSeg4?: THREE.Group;
  kazeRibbon1?: THREE.Group;
  kazeRibbon2?: THREE.Group;
  kazeEnergyTailsGroup?: THREE.Group;
  kazeEnergyTailPivots?: THREE.Group[];
  solarisSash1?: THREE.Group;
  solarisSash2?: THREE.Group;
  vectorCloudRing?: THREE.Group;
  prismOrbsGroup?: THREE.Group;
  kensaiCoatBack?: THREE.Group;
  kensaiCoatL?: THREE.Group;
  kensaiCoatR?: THREE.Group;
  kensaiBandTie1?: THREE.Group;
  kensaiBandTie2?: THREE.Group;
  phantomBladesGroup?: THREE.Group;
  phantomSwingArms?: THREE.Group[];
  halo?: THREE.Group;
  // Live material & toggle handles
  faceMat: THREE.MeshStandardMaterial;
  facePack: FaceExpressionPack;
  torsoFrontMat: THREE.MeshStandardMaterial;
  torsoBackMat: THREE.MeshStandardMaterial;
  setSeriousShadow?: (visible: boolean, flashEye?: boolean, crimson?: boolean) => void;
  setHairAwakened?: (golden: boolean) => void;
  setGoldenHair?: (enabled: boolean) => void;
  setBlindfold?: (visible: boolean) => void;
  setVisor?: (visible: boolean) => void;
  tiltVisor?: (tilted: boolean) => void;
  setHeadband?: (visible: boolean) => void;
  setMouthBlade?: (visible: boolean) => void;
  setSuitAwakened?: (awakened: boolean) => void;
  setRadiantForm?: (enabled: boolean) => void;
  setWhiteFlash?: (flashing: boolean) => void;
  dispose: () => void;
}

// Track created GPU resources per rig for leak-free disposal
class RigResourceTracker {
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

function makeMesh(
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

// ============================================================================
// 512x512 FORWARD-FACING (-Z) ANIME FACE CANVAS TEXTURE GENERATOR
// Drawn right-side-up for Three.js BoxGeometry material index 5 (-Z face):
//   x = 0..512 maps left-to-right when viewing the hero from the front (-Z).
// ============================================================================
function createHeroFacePack(
  heroId: HeroId,
  tracker: RigResourceTracker,
): FaceExpressionPack {
  const buildExpr = (
    expr: 'normal' | 'attack' | 'hurt' | 'awakened',
  ): THREE.CanvasTexture => {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 512;
    const ctx = c.getContext('2d')!;

    // Warm anime cel-shaded skin base with soft forehead/chin vignette
    const skinBase =
      heroId === 'vector'
        ? '#edbe96'
        : heroId === 'aether'
          ? '#f8dec9'
          : '#f5c7a3';
    const skinShade =
      heroId === 'vector'
        ? '#cf946b'
        : heroId === 'aether'
          ? '#dfb99d'
          : '#d79e79';
    const bgGrad = ctx.createRadialGradient(256, 232, 48, 256, 256, 310);
    bgGrad.addColorStop(0, skinBase);
    bgGrad.addColorStop(0.7, skinBase);
    bgGrad.addColorStop(1, skinShade);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, 512, 512);

    // Subtle soft anime cheek tone
    ctx.fillStyle = 'rgba(218, 112, 92, 0.14)';
    ctx.beginPath();
    ctx.ellipse(144, 304, 48, 22, 0, 0, Math.PI * 2);
    ctx.ellipse(368, 304, 48, 22, 0, 0, Math.PI * 2);
    ctx.fill();

    // Subtle brow shadow
    ctx.fillStyle = 'rgba(128, 70, 46, 0.12)';
    ctx.fillRect(0, 158, 512, 34);

    // Eye styling per hero
    const irisMain =
      heroId === 'titan'
        ? expr === 'attack'
          ? '#dc2626'
          : '#1e293b'
        : heroId === 'solaris'
          ? expr === 'attack'
            ? '#facc15'
            : '#059669'
          : heroId === 'kaze'
            ? expr === 'awakened'
              ? '#f59e0b'
              : '#0ea5e9'
            : heroId === 'vector'
              ? expr === 'awakened'
                ? '#f43f5e'
                : '#b45309'
              : heroId === 'aether'
                ? '#38bdf8'
                : expr === 'attack'
                  ? '#00ff88'
                  : '#065f46';

    const browColor =
      heroId === 'titan'
        ? '#334155'
        : heroId === 'solaris'
          ? '#1e1b4b'
          : heroId === 'kaze'
            ? '#0f766e'
            : heroId === 'vector'
              ? '#271710'
              : heroId === 'aether'
                ? '#e2e8f0'
                : '#065f46';

    // Draw an expressive anime eye at (ex, ey). side = -1 (viewer left), +1 (viewer right)
    const drawAnimeEye = (ex: number, ey: number, side: number) => {
      if (expr === 'hurt') {
        ctx.strokeStyle = '#14111c';
        ctx.lineWidth = 14;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        if (side < 0) {
          ctx.moveTo(ex - 42, ey - 26);
          ctx.lineTo(ex + 32, ey);
          ctx.lineTo(ex - 42, ey + 26);
        } else {
          ctx.moveTo(ex + 42, ey - 26);
          ctx.lineTo(ex - 32, ey);
          ctx.lineTo(ex + 42, ey + 26);
        }
        ctx.stroke();

        // Wincing brows
        ctx.strokeStyle = browColor;
        ctx.lineWidth = 12;
        ctx.beginPath();
        ctx.moveTo(ex - 44, ey - 58 - side * 14);
        ctx.lineTo(ex + 44, ey - 58 + side * 14);
        ctx.stroke();
        return;
      }

      // Kensai fierce cyber-scar ridge on viewer's right eye (hero's left eye)
      const isKensaiScarEye = heroId === 'kensai' && side > 0;
      if (isKensaiScarEye) {
        // Sharp closed eye crease + battle scar line
        ctx.strokeStyle = '#111827';
        ctx.lineWidth = 12;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(ex - 44, ey + 2);
        ctx.quadraticCurveTo(ex, ey + 14, ex + 44, ey - 4);
        ctx.stroke();

        ctx.strokeStyle = '#991b1b';
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.moveTo(ex - 8, ey - 68);
        ctx.lineTo(ex + 10, ey + 72);
        ctx.stroke();

        ctx.strokeStyle = '#fda4af';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(ex - 4, ey - 64);
        ctx.lineTo(ex + 14, ey + 68);
        ctx.stroke();

        ctx.strokeStyle = browColor;
        ctx.lineWidth = expr === 'attack' ? 15 : 12;
        ctx.beginPath();
        ctx.moveTo(ex - 48, ey - 46);
        ctx.lineTo(ex + 48, ey - 66);
        ctx.stroke();
        return;
      }

      const eyeW =
        heroId === 'vector' || heroId === 'kaze'
          ? 48
          : heroId === 'titan'
            ? 44
            : 46;
      const eyeH =
        expr === 'attack' || expr === 'awakened'
          ? heroId === 'titan'
            ? 19
            : 24
          : heroId === 'titan'
            ? 21
            : heroId === 'vector' || heroId === 'kaze'
              ? 38
              : 32;

      // Upper eyelid crease
      ctx.strokeStyle = 'rgba(110, 62, 42, 0.55)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(ex, ey - 8, eyeW + 2, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();

      // Sclera with top shadow band
      const scGrad = ctx.createLinearGradient(ex, ey - eyeH, ex, ey + eyeH);
      scGrad.addColorStop(0, '#cbd5e1');
      scGrad.addColorStop(0.32, '#ffffff');
      scGrad.addColorStop(1, '#f8fafc');
      ctx.fillStyle = scGrad;
      ctx.beginPath();
      ctx.ellipse(ex, ey, eyeW, eyeH, 0, 0, Math.PI * 2);
      ctx.fill();

      // Iris
      const irisR =
        heroId === 'aether'
          ? 27
          : heroId === 'vector' || heroId === 'kaze'
            ? 28
            : heroId === 'titan'
              ? 20
              : 24;
      const iGrad = ctx.createRadialGradient(ex, ey + 4, 3, ex, ey, irisR);
      if (heroId === 'aether') {
        // Luminous crystalline neon-cyan (#38F6FF) starlight iris (extra bright prism ring when Focused/Awakened!)
        iGrad.addColorStop(0, '#ffffff');
        iGrad.addColorStop(0.32, '#cffafe');
        iGrad.addColorStop(0.66, '#38f6ff');
        iGrad.addColorStop(1, expr === 'attack' ? '#0ea5e9' : '#0284c7');
      } else if (heroId === 'kensai' && expr === 'attack') {
        // KENSAI Battle/Focused: Sharp glowing emerald glint on his right eye!
        iGrad.addColorStop(0, '#ffffff');
        iGrad.addColorStop(0.34, '#6ee7b7');
        iGrad.addColorStop(0.7, '#00ff88');
        iGrad.addColorStop(1, '#065f46');
      } else {
        iGrad.addColorStop(0, '#0f172a');
        iGrad.addColorStop(0.42, irisMain);
        iGrad.addColorStop(0.85, irisMain);
        iGrad.addColorStop(1, '#090d1a');
      }
      ctx.fillStyle = iGrad;
      ctx.beginPath();
      ctx.arc(ex, ey, irisR, 0, Math.PI * 2);
      ctx.fill();

      // Crystalline outer prism ring & bright white lashes for Aether-Six
      if (heroId === 'aether') {
        ctx.strokeStyle = expr === 'attack' ? '#ffffff' : '#e0f2fe';
        ctx.lineWidth = expr === 'attack' ? 4.5 : 3.5;
        ctx.beginPath();
        ctx.arc(ex, ey, irisR - 2.5, 0, Math.PI * 2);
        ctx.stroke();
        if (expr === 'attack') {
          ctx.strokeStyle = 'rgba(56, 246, 255, 0.72)';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(ex, ey, irisR + 4, 0, Math.PI * 2);
          ctx.stroke();
        }

        ctx.fillStyle = '#0369a1';
        ctx.beginPath();
        ctx.arc(ex, ey, 8.5, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Sharp pupil
        ctx.fillStyle = '#05070e';
        ctx.beginPath();
        ctx.arc(ex, ey, heroId === 'titan' ? 9 : 11, 0, Math.PI * 2);
        ctx.fill();
      }

      // Crisp Anime White Specular Eye Highlights!
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ex - irisR * 0.36, ey - irisR * 0.34, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(ex + irisR * 0.32, ey + irisR * 0.32, 3.8, 0, Math.PI * 2);
      ctx.fill();

      // Upper & lower anime eyeliner strokes
      ctx.strokeStyle = heroId === 'aether' ? '#f8fafc' : '#100c18';
      ctx.lineWidth = expr === 'attack' || expr === 'awakened' ? 13 : 10.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      const tilt = expr === 'attack' || expr === 'awakened' ? 12 : heroId === 'titan' ? 4 : 6;
      ctx.moveTo(ex - eyeW - 4, ey - eyeH * 0.3 - side * tilt);
      ctx.quadraticCurveTo(ex, ey - eyeH - 6, ex + eyeW + 4, ey - eyeH * 0.3 + side * tilt);
      ctx.stroke();

      // Extra dark inner outline for Aether-Six so bright silver lashes pop cleanly!
      if (heroId === 'aether') {
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(ex - eyeW, ey - eyeH * 0.25);
        ctx.quadraticCurveTo(ex, ey - eyeH - 1, ex + eyeW, ey - eyeH * 0.25);
        ctx.stroke();
      }

      // Subtle lower lash line
      ctx.strokeStyle = 'rgba(18, 16, 26, 0.7)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(ex - eyeW * 0.65, ey + eyeH * 0.85);
      ctx.quadraticCurveTo(ex, ey + eyeH + 2, ex + eyeW * 0.65, ey + eyeH * 0.85);
      ctx.stroke();

      // Sculpted anime eyebrow
      ctx.strokeStyle = browColor;
      ctx.lineWidth =
        expr === 'attack' || expr === 'awakened'
          ? heroId === 'titan'
            ? 16
            : 14
          : 11;
      ctx.lineCap = 'round';
      ctx.beginPath();
      if (expr === 'attack' && heroId === 'titan') {
        // High-contrast sharp furrowed focused brows + intense eye-socket shade!
        ctx.fillStyle = 'rgba(15, 23, 42, 0.34)';
        ctx.fillRect(ex - 52, ey - eyeH - 28, 104, 24);
        ctx.moveTo(ex - 50, ey - eyeH - 22 + side * 24);
        ctx.lineTo(ex + 50, ey - eyeH - 22 - side * 24);
      } else if (expr === 'attack' || expr === 'awakened') {
        ctx.moveTo(ex - 48, ey - eyeH - 36 + side * 20);
        ctx.lineTo(ex + 48, ey - eyeH - 36 - side * 20);
      } else if (heroId === 'titan') {
        // Calm minimalist deadpan brows
        ctx.moveTo(ex - 42, ey - eyeH - 24);
        ctx.lineTo(ex + 42, ey - eyeH - 24);
      } else if (heroId === 'solaris' || heroId === 'kensai') {
        // Fierce angled warrior brows
        ctx.moveTo(ex - 48, ey - eyeH - 28 + side * 16);
        ctx.lineTo(ex + 48, ey - eyeH - 28 - side * 16);
      } else {
        ctx.moveTo(ex - 46, ey - eyeH - 28 + side * 8);
        ctx.quadraticCurveTo(ex, ey - eyeH - 36, ex + 46, ey - eyeH - 28 - side * 8);
      }
      ctx.stroke();
    };

    drawAnimeEye(162, 246, -1);
    drawAnimeEye(350, 246, 1);

    // Sculpted Anime Nose Highlight + Crisp Shadow Triangle
    ctx.fillStyle = 'rgba(255, 244, 232, 0.48)';
    ctx.fillRect(250, 250, 10, 56);
    ctx.fillStyle = 'rgba(138, 78, 52, 0.45)';
    ctx.beginPath();
    ctx.moveTo(246, 312);
    ctx.lineTo(256, 326);
    ctx.lineTo(268, 312);
    ctx.closePath();
    ctx.fill();

    // Hero-Specific Cheek Details (Original Clean-Room Accents!)
    if (heroId === 'kaze') {
      // Twin cyan aero-tech cheek chevron decals (no whiskers!)
      ctx.strokeStyle = '#0891b2';
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      ctx.beginPath();
      // Left cheek chevrons
      ctx.moveTo(76, 304);
      ctx.lineTo(126, 312);
      ctx.moveTo(86, 328);
      ctx.lineTo(128, 334);
      // Right cheek chevrons
      ctx.moveTo(436, 304);
      ctx.lineTo(386, 312);
      ctx.moveTo(426, 328);
      ctx.lineTo(384, 334);
      ctx.stroke();
    } else if (heroId === 'vector') {
      // Crisp diagonal white athletic bandage strip on right cheek!
      ctx.save();
      ctx.translate(364, 318);
      ctx.rotate(-0.24);
      ctx.fillStyle = '#faf5ef';
      ctx.strokeStyle = '#92400e';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.roundRect(-34, -13, 68, 26, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(-10, -10, 20, 20);
      ctx.restore();
    }

    // Expressive Anime Mouth
    ctx.strokeStyle = '#431a18';
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (expr === 'attack' && heroId === 'titan') {
      // TITAN-ZERO Focused Expression: Sharp determined straight-set warrior mouth + strong jaw shade
      ctx.fillStyle = 'rgba(15, 23, 42, 0.16)';
      ctx.fillRect(198, 392, 116, 12);
      ctx.beginPath();
      ctx.moveTo(194, 386);
      ctx.quadraticCurveTo(256, 376, 318, 386);
      ctx.stroke();
    } else if (expr === 'attack' && heroId === 'aether') {
      // AETHER-SIX Focused / Awakened Expression: Cool, unbothered confident anime smirk!
      ctx.beginPath();
      ctx.moveTo(200, 382);
      ctx.quadraticCurveTo(258, 394, 318, 364);
      ctx.stroke();
    } else if (expr === 'attack' && heroId === 'kensai') {
      // KENSAI Battle/Focused: Intense clenched swordsman scowl!
      ctx.beginPath();
      ctx.moveTo(192, 388);
      ctx.quadraticCurveTo(256, 370, 320, 388);
      ctx.stroke();
    } else if (expr === 'attack' || expr === 'awakened') {
      // Fierce shouting gritted teeth
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.roundRect(184, 358, 144, 52, 14);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(190, 384);
      ctx.lineTo(322, 384);
      for (const tx of [218, 256, 294]) {
        ctx.moveTo(tx, 362);
        ctx.lineTo(tx, 406);
      }
      ctx.stroke();
    } else if (expr === 'hurt') {
      // Clenched wincing mouth
      ctx.fillStyle = '#fff1f2';
      ctx.beginPath();
      ctx.moveTo(194, 386);
      ctx.quadraticCurveTo(256, 356, 318, 386);
      ctx.quadraticCurveTo(256, 404, 194, 386);
      ctx.fill();
      ctx.stroke();
    } else if (heroId === 'vector') {
      // Wide cheerful toothy anime grin!
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(166, 364);
      ctx.quadraticCurveTo(256, 424, 346, 364);
      ctx.quadraticCurveTo(256, 378, 166, 364);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (const tx of [212, 256, 300]) {
        ctx.moveTo(tx, 370);
        ctx.lineTo(tx, 396);
      }
      ctx.stroke();
    } else if (heroId === 'kaze') {
      // Energetic confident grin
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(188, 368);
      ctx.quadraticCurveTo(256, 412, 324, 368);
      ctx.quadraticCurveTo(256, 380, 188, 368);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (heroId === 'solaris' || heroId === 'aether') {
      // Confident anime warrior / tactician smirk
      ctx.beginPath();
      ctx.moveTo(206, 380);
      ctx.quadraticCurveTo(260, 390, 310, 368);
      ctx.stroke();
    } else if (heroId === 'kensai') {
      // Focused intense scowl
      ctx.beginPath();
      ctx.moveTo(204, 388);
      ctx.quadraticCurveTo(256, 374, 308, 386);
      ctx.stroke();
    } else {
      // Titan-Zero: Deadpan-confident calm line
      ctx.beginPath();
      ctx.moveTo(214, 382);
      ctx.quadraticCurveTo(256, 388, 298, 380);
      ctx.stroke();
    }

    // Subtle chin highlight shadow
    ctx.fillStyle = 'rgba(130, 72, 48, 0.25)';
    ctx.beginPath();
    ctx.ellipse(256, 424, 24, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    const tex = tracker.tex(new THREE.CanvasTexture(c));
    tex.flipY = true;
    tex.center.set(0.5, 0.5);
    tex.rotation = 0;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    return tex;
  };

  return {
    normal: buildExpr('normal'),
    attack: buildExpr('attack'),
    hurt: buildExpr('hurt'),
    awakened:
      heroId === 'kaze' || heroId === 'vector'
        ? buildExpr('awakened')
        : undefined,
  };
}

// ============================================================================
// 512x512 FRONT & BACK TORSO OUTFIT CANVAS TEXTURES (CRISP ANIME LINEWORK)
// ============================================================================
function createOutfitTextures(
  heroId: HeroId,
  tracker: RigResourceTracker,
): {
  frontMap: THREE.CanvasTexture;
  backMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const mkCanvas = () => {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 512;
    return c;
  };

  const cf = mkCanvas();
  const fCtx = cf.getContext('2d')!;
  const cb = mkCanvas();
  const bCtx = cb.getContext('2d')!;
  const cbump = mkCanvas();
  const bmCtx = cbump.getContext('2d')!;

  const addFabricGrain = (ctx: CanvasRenderingContext2D, seed: number) => {
    const rng = createSeededRandom(seed);
    for (let y = 0; y < 512; y += 8) {
      ctx.fillStyle = y % 16 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.05)';
      ctx.fillRect(0, y, 512, 4);
    }
    for (let i = 0; i < 900; i++) {
      ctx.fillStyle = rng() > 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.04)';
      ctx.fillRect(rng() * 512, rng() * 512, 3, 3);
    }
  };

  const addCelShading = (ctx: CanvasRenderingContext2D) => {
    // Crisp side shadow folds for anime depth
    const lg = ctx.createLinearGradient(0, 0, 512, 0);
    lg.addColorStop(0, 'rgba(6, 10, 22, 0.34)');
    lg.addColorStop(0.14, 'rgba(6, 10, 22, 0)');
    lg.addColorStop(0.86, 'rgba(6, 10, 22, 0)');
    lg.addColorStop(1, 'rgba(6, 10, 22, 0.34)');
    ctx.fillStyle = lg;
    ctx.fillRect(0, 0, 512, 512);
  };

  bmCtx.fillStyle = '#808080';
  bmCtx.fillRect(0, 0, 512, 512);

  if (heroId === 'titan') {
    // TITAN-ZERO: Rich saturated electric-cobalt compression jumpsuit + crisp white collar & dark center zipper + matte black belt & glossy gold buckle
    for (const ctx of [fCtx, bCtx]) {
      ctx.fillStyle = '#2563eb';
      ctx.fillRect(0, 0, 512, 512);
      addFabricGrain(ctx, 101);
      addCelShading(ctx);
    }

    // FRONT: Crisp arctic-white folded V-collar trim + clean dark vertical center zipper line
    fCtx.strokeStyle = '#090d16';
    fCtx.lineWidth = 9;
    fCtx.fillStyle = '#ffffff';
    fCtx.beginPath();
    fCtx.moveTo(150, 0);
    fCtx.lineTo(256, 174);
    fCtx.lineTo(362, 0);
    fCtx.closePath();
    fCtx.fill();
    fCtx.stroke();

    // Crisp electric-cyan inner collar trim & dark center zipper seam
    fCtx.strokeStyle = '#38bdf8';
    fCtx.lineWidth = 6;
    fCtx.beginPath();
    fCtx.moveTo(182, 0);
    fCtx.lineTo(256, 132);
    fCtx.lineTo(330, 0);
    fCtx.stroke();

    fCtx.strokeStyle = '#141418';
    fCtx.lineWidth = 10;
    fCtx.beginPath();
    fCtx.moveTo(256, 172);
    fCtx.lineTo(256, 404);
    fCtx.stroke();
    // Crisp metallic zipper teeth ticks
    fCtx.strokeStyle = '#f8fafc';
    fCtx.lineWidth = 4;
    for (let zy = 192; zy < 396; zy += 16) {
      fCtx.beginPath();
      fCtx.moveTo(247, zy);
      fCtx.lineTo(265, zy);
      fCtx.stroke();
    }

    // High-contrast cel chest & core contour seams
    fCtx.strokeStyle = '#1e3a8a';
    fCtx.lineWidth = 7;
    fCtx.beginPath();
    fCtx.moveTo(62, 152);
    fCtx.quadraticCurveTo(162, 224, 240, 212);
    fCtx.moveTo(450, 152);
    fCtx.quadraticCurveTo(350, 224, 272, 212);
    fCtx.moveTo(146, 286);
    fCtx.quadraticCurveTo(202, 298, 242, 288);
    fCtx.moveTo(366, 286);
    fCtx.quadraticCurveTo(310, 298, 270, 288);
    fCtx.stroke();

    // Solid matte black waist belt (#141418) + glossy metallic gold buckle (#F5B800)
    for (const ctx of [fCtx, bCtx]) {
      ctx.fillStyle = '#141418';
      ctx.fillRect(0, 404, 512, 82);
      ctx.strokeStyle = '#09090b';
      ctx.lineWidth = 8;
      ctx.strokeRect(0, 404, 512, 82);
    }
    fCtx.fillStyle = '#f5b800';
    fCtx.strokeStyle = '#09090b';
    fCtx.lineWidth = 8;
    fCtx.beginPath();
    fCtx.arc(256, 445, 40, 0, Math.PI * 2);
    fCtx.fill();
    fCtx.stroke();
    fCtx.fillStyle = '#fef08a';
    fCtx.beginPath();
    fCtx.arc(245, 434, 13, 0, Math.PI * 2);
    fCtx.fill();

    // BACK: Crisp white shoulder chevron yoke + deep cobalt spine seam
    bCtx.strokeStyle = '#090d16';
    bCtx.lineWidth = 8;
    bCtx.fillStyle = '#f8fafc';
    bCtx.beginPath();
    bCtx.moveTo(84, 0);
    bCtx.lineTo(256, 128);
    bCtx.lineTo(428, 0);
    bCtx.closePath();
    bCtx.fill();
    bCtx.stroke();
    bCtx.strokeStyle = '#1e3a8a';
    bCtx.beginPath();
    bCtx.moveTo(256, 128);
    bCtx.lineTo(256, 404);
    bCtx.stroke();
  } else if (heroId === 'solaris') {
    // SOLARIS: Crisp celestial pearl-white & deep starlight-indigo martial tunic + radiant emerald-teal undershirt/sash + 4-point Solar Star Crest!
    for (const ctx of [fCtx, bCtx]) {
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, 0, 512, 512);
      addFabricGrain(ctx, 202);
      addCelShading(ctx);
      // Deep starlight-indigo side armor panels
      ctx.fillStyle = '#1e1b4b';
      ctx.fillRect(0, 0, 72, 402);
      ctx.fillRect(440, 0, 72, 402);
    }

    // FRONT: Vivid radiant emerald-teal undershirt V-neck (#10B981) + bold overlapping tunic lapels
    fCtx.strokeStyle = '#090d16';
    fCtx.lineWidth = 9;
    fCtx.fillStyle = '#10b981';
    fCtx.beginPath();
    fCtx.moveTo(152, 0);
    fCtx.lineTo(256, 214);
    fCtx.lineTo(360, 0);
    fCtx.closePath();
    fCtx.fill();
    fCtx.stroke();

    // Thick overlapping starlight-indigo trimmed tunic lapels
    fCtx.fillStyle = '#312e81';
    fCtx.beginPath();
    fCtx.moveTo(124, 0);
    fCtx.lineTo(156, 0);
    fCtx.lineTo(286, 268);
    fCtx.lineTo(256, 286);
    fCtx.closePath();
    fCtx.fill();
    fCtx.stroke();

    fCtx.beginPath();
    fCtx.moveTo(388, 0);
    fCtx.lineTo(356, 0);
    fCtx.lineTo(256, 212);
    fCtx.lineTo(278, 238);
    fCtx.closePath();
    fCtx.fill();
    fCtx.stroke();

    // Crisp cel-shaded cloth fold lines
    fCtx.strokeStyle = '#4338ca';
    fCtx.lineWidth = 6;
    fCtx.beginPath();
    fCtx.moveTo(118, 236);
    fCtx.quadraticCurveTo(186, 308, 218, 386);
    fCtx.moveTo(394, 230);
    fCtx.quadraticCurveTo(326, 304, 294, 386);
    fCtx.stroke();

    // Crisp 4-point Solar Star Crest on front chest & center back
    const drawSolarCrest = (ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) => {
      ctx.fillStyle = '#1e1b4b';
      ctx.strokeStyle = '#090d16';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(cx, cy, r - 9, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.moveTo(cx, cy - r * 0.7);
      ctx.lineTo(cx + r * 0.22, cy - r * 0.22);
      ctx.lineTo(cx + r * 0.7, cy);
      ctx.lineTo(cx + r * 0.22, cy + r * 0.22);
      ctx.lineTo(cx, cy + r * 0.7);
      ctx.lineTo(cx - r * 0.22, cy + r * 0.22);
      ctx.lineTo(cx - r * 0.7, cy);
      ctx.lineTo(cx - r * 0.22, cy - r * 0.22);
      ctx.closePath();
      ctx.fill();
    };
    drawSolarCrest(fCtx, 356, 174, 44);
    drawSolarCrest(bCtx, 256, 194, 80);

    // Layered starlight-indigo & radiant emerald-teal waist sash with golden edge trim
    for (const ctx of [fCtx, bCtx]) {
      ctx.fillStyle = '#1e1b4b';
      ctx.fillRect(0, 396, 512, 94);
      ctx.fillStyle = '#10b981';
      ctx.fillRect(0, 412, 512, 26);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(0, 456, 512, 12);
      ctx.strokeStyle = '#090d16';
      ctx.lineWidth = 8;
      ctx.strokeRect(0, 396, 512, 94);
    }
  } else if (heroId === 'kaze') {
    // KAZE: Matte charcoal black upper yoke (#161820) + hyper-vivid storm-teal lower track jacket (#0D9488) + crisp white zipper + amber cyclone crest!
    for (const ctx of [fCtx, bCtx]) {
      ctx.fillStyle = '#0d9488';
      ctx.fillRect(0, 0, 512, 512);
      addFabricGrain(ctx, 303);
      addCelShading(ctx);

      // Matte charcoal black top panel (collar, shoulders, upper chest yoke above chest seam)
      ctx.fillStyle = '#161820';
      ctx.fillRect(0, 0, 512, 148);
      // Thin crisp white inner collar trim at top edge + electric-cyan chest seam
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(156, 0, 200, 20);
      ctx.fillStyle = '#22d3ee';
      ctx.fillRect(0, 142, 512, 16);
      ctx.strokeStyle = '#090d16';
      ctx.lineWidth = 8;
      ctx.strokeRect(0, 0, 512, 148);

      // Matte charcoal tapered waist hem
      ctx.fillStyle = '#161820';
      ctx.fillRect(0, 412, 512, 100);
      ctx.strokeRect(0, 412, 512, 100);
    }

    // FRONT: Crisp white center vertical zipper stripe (#FFFFFF) + metallic gold pull tab
    fCtx.fillStyle = '#ffffff';
    fCtx.fillRect(242, 0, 28, 416);
    fCtx.strokeStyle = '#090d16';
    fCtx.lineWidth = 8;
    fCtx.strokeRect(242, 0, 28, 416);
    fCtx.fillStyle = '#facc15';
    fCtx.fillRect(246, 58, 20, 34);
    fCtx.strokeRect(246, 58, 20, 34);

    // Sculpted charcoal side track panels
    fCtx.strokeStyle = '#090d16';
    fCtx.lineWidth = 7;
    fCtx.fillStyle = '#161820';
    fCtx.beginPath();
    fCtx.moveTo(62, 158);
    fCtx.lineTo(132, 412);
    fCtx.lineTo(62, 412);
    fCtx.closePath();
    fCtx.fill();
    fCtx.stroke();
    fCtx.beginPath();
    fCtx.moveTo(450, 158);
    fCtx.lineTo(380, 412);
    fCtx.lineTo(450, 412);
    fCtx.closePath();
    fCtx.fill();
    fCtx.stroke();

    // BACK: Large vibrant Solar-Amber Cyclone Wind Crest!
    bCtx.strokeStyle = '#090d16';
    bCtx.lineWidth = 10;
    bCtx.fillStyle = '#f59e0b';
    bCtx.beginPath();
    bCtx.arc(256, 276, 78, 0, Math.PI * 2);
    bCtx.fill();
    bCtx.stroke();
    bCtx.strokeStyle = '#161820';
    bCtx.lineWidth = 10;
    bCtx.beginPath();
    bCtx.arc(256, 276, 48, 0.2, Math.PI * 1.45);
    bCtx.stroke();
    bCtx.beginPath();
    bCtx.arc(256, 276, 22, Math.PI * 0.9, Math.PI * 2.2);
    bCtx.stroke();
  } else if (heroId === 'vector') {
    // VECTOR: Sleeveless open deep-burgundy armored vest with brass buttons over charcoal compression tank + amber lightning-coil emblem!
    for (const ctx of [fCtx, bCtx]) {
      ctx.fillStyle = '#be123c';
      ctx.fillRect(0, 0, 512, 512);
      addFabricGrain(ctx, 404);
      addCelShading(ctx);
    }

    // FRONT: Open vest cutout revealing charcoal compression tank with glowing amber coil-bolt emblem
    fCtx.fillStyle = '#1e293b';
    fCtx.fillRect(172, 0, 168, 402);
    fCtx.strokeStyle = '#090d16';
    fCtx.lineWidth = 9;
    fCtx.strokeRect(172, 0, 168, 402);

    // Charcoal tank neck trim & athletic muscle linework
    fCtx.strokeStyle = '#38bdf8';
    fCtx.lineWidth = 5;
    fCtx.beginPath();
    fCtx.arc(256, 18, 66, 0.12, Math.PI - 0.12);
    fCtx.stroke();

    // Original Glowing Amber Lightning-Coil Emblem on compression tank
    fCtx.fillStyle = '#facc15';
    fCtx.strokeStyle = '#090d16';
    fCtx.lineWidth = 6;
    fCtx.beginPath();
    fCtx.moveTo(272, 118);
    fCtx.lineTo(220, 214);
    fCtx.lineTo(260, 214);
    fCtx.lineTo(238, 312);
    fCtx.lineTo(298, 198);
    fCtx.lineTo(258, 198);
    fCtx.closePath();
    fCtx.fill();
    fCtx.stroke();

    // Brass vest buttons & folded collar trim
    fCtx.fillStyle = '#fbbf24';
    fCtx.strokeStyle = '#090d16';
    fCtx.lineWidth = 5;
    for (const by of [96, 188, 282]) {
      fCtx.beginPath();
      fCtx.arc(140, by, 16, 0, Math.PI * 2);
      fCtx.fill();
      fCtx.stroke();
      fCtx.beginPath();
      fCtx.arc(372, by, 16, 0, Math.PI * 2);
      fCtx.fill();
      fCtx.stroke();
    }

    // Braided metallic-gold coil waist sash
    for (const ctx of [fCtx, bCtx]) {
      ctx.fillStyle = '#facc15';
      ctx.fillRect(0, 402, 512, 86);
      ctx.strokeStyle = '#090d16';
      ctx.lineWidth = 8;
      ctx.strokeRect(0, 402, 512, 86);
      ctx.strokeStyle = '#b45309';
      ctx.lineWidth = 5;
      for (let x = 24; x < 512; x += 48) {
        ctx.beginPath();
        ctx.moveTo(x, 406);
        ctx.lineTo(x + 28, 484);
        ctx.stroke();
      }
    }

    // BACK: Bold armored vest back seam + golden wing-bolt stencil
    bCtx.strokeStyle = '#090d16';
    bCtx.lineWidth = 8;
    bCtx.strokeRect(72, 48, 368, 326);
    bCtx.fillStyle = '#fbbf24';
    bCtx.beginPath();
    bCtx.moveTo(256, 118);
    bCtx.lineTo(318, 210);
    bCtx.lineTo(256, 302);
    bCtx.lineTo(194, 210);
    bCtx.closePath();
    bCtx.fill();
    bCtx.stroke();
  } else if (heroId === 'aether') {
    // AETHER-SIX: Sleek obsidian-indigo & royal-violet high-collar sovereign coat with platinum diamond clasp!
    for (const ctx of [fCtx, bCtx]) {
      ctx.fillStyle = '#14132d';
      ctx.fillRect(0, 0, 512, 512);
      addFabricGrain(ctx, 505);
      addCelShading(ctx);
    }

    // FRONT: Asymmetric diagonal coat closure + glowing lavender seam piping + platinum collar diamond pin
    fCtx.fillStyle = '#1e1b4b';
    fCtx.beginPath();
    fCtx.moveTo(196, 0);
    fCtx.lineTo(512, 0);
    fCtx.lineTo(512, 512);
    fCtx.lineTo(226, 512);
    fCtx.closePath();
    fCtx.fill();

    fCtx.strokeStyle = '#090d16';
    fCtx.lineWidth = 9;
    fCtx.beginPath();
    fCtx.moveTo(196, 0);
    fCtx.lineTo(226, 512);
    fCtx.stroke();

    // Glowing lavender/cyan prism seam piping
    fCtx.strokeStyle = '#a855f7';
    fCtx.lineWidth = 5;
    fCtx.beginPath();
    fCtx.moveTo(212, 0);
    fCtx.lineTo(242, 512);
    fCtx.stroke();

    // Platinum diamond collar clasp + twin sleeve shoulder straps
    fCtx.fillStyle = '#e2e8f0';
    fCtx.strokeStyle = '#090d16';
    fCtx.lineWidth = 6;
    fCtx.beginPath();
    fCtx.moveTo(224, 34);
    fCtx.lineTo(252, 62);
    fCtx.lineTo(224, 90);
    fCtx.lineTo(196, 62);
    fCtx.closePath();
    fCtx.fill();
    fCtx.stroke();

    // Waist trim belt
    for (const ctx of [fCtx, bCtx]) {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 414, 512, 62);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 4;
      ctx.strokeRect(0, 414, 512, 62);
    }

    // BACK: Crisp sovereign prism geometric emblem
    bCtx.strokeStyle = '#a855f7';
    bCtx.lineWidth = 7;
    bCtx.beginPath();
    bCtx.moveTo(256, 108);
    bCtx.lineTo(334, 224);
    bCtx.lineTo(256, 340);
    bCtx.lineTo(178, 224);
    bCtx.closePath();
    bCtx.stroke();
    bCtx.strokeStyle = '#38bdf8';
    bCtx.lineWidth = 4;
    bCtx.beginPath();
    bCtx.arc(256, 224, 40, 0, Math.PI * 2);
    bCtx.stroke();
  } else {
    // KENSAI: Open midnight-pine armored ronin haori coat over dark-charcoal under-tunic + ribbed jade-emerald & gold obi sash!
    for (const ctx of [fCtx, bCtx]) {
      ctx.fillStyle = '#064e3b';
      ctx.fillRect(0, 0, 512, 512);
      addFabricGrain(ctx, 606);
      addCelShading(ctx);
    }

    // FRONT: Open coat lapels revealing dark-charcoal armored under-tunic with diagonal emerald energy seam
    fCtx.fillStyle = '#111827';
    fCtx.beginPath();
    fCtx.moveTo(156, 0);
    fCtx.lineTo(356, 0);
    fCtx.lineTo(298, 372);
    fCtx.lineTo(214, 372);
    fCtx.closePath();
    fCtx.fill();
    fCtx.strokeStyle = '#090d16';
    fCtx.lineWidth = 8;
    fCtx.stroke();

    // Diagonal silver-emerald chest strap across armored under-tunic
    fCtx.strokeStyle = '#34d399';
    fCtx.lineWidth = 10;
    fCtx.beginPath();
    fCtx.moveTo(174, 34);
    fCtx.lineTo(314, 342);
    fCtx.stroke();
    fCtx.strokeStyle = '#090d16';
    fCtx.lineWidth = 4;
    fCtx.beginPath();
    fCtx.moveTo(166, 34);
    fCtx.lineTo(306, 342);
    fCtx.stroke();

    // Folded silver-lined emerald coat lapels
    fCtx.fillStyle = '#047857';
    fCtx.strokeStyle = '#090d16';
    fCtx.lineWidth = 8;
    fCtx.beginPath();
    fCtx.moveTo(116, 0);
    fCtx.lineTo(156, 0);
    fCtx.lineTo(214, 372);
    fCtx.lineTo(170, 372);
    fCtx.closePath();
    fCtx.fill();
    fCtx.stroke();
    fCtx.beginPath();
    fCtx.moveTo(396, 0);
    fCtx.lineTo(356, 0);
    fCtx.lineTo(298, 372);
    fCtx.lineTo(342, 372);
    fCtx.closePath();
    fCtx.fill();
    fCtx.stroke();

    // Thick ribbed jade-emerald & gold geometric obi waist belt
    for (const ctx of [fCtx, bCtx]) {
      ctx.fillStyle = '#10b981';
      ctx.fillRect(0, 372, 512, 124);
      ctx.strokeStyle = '#065f46';
      ctx.lineWidth = 6;
      for (let ry = 392; ry < 490; ry += 20) {
        ctx.beginPath();
        ctx.moveTo(0, ry);
        ctx.lineTo(512, ry);
        ctx.stroke();
      }
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(0, 424, 512, 14);
      ctx.strokeStyle = '#090d16';
      ctx.lineWidth = 8;
      ctx.strokeRect(0, 372, 512, 124);
    }

    // BACK: Three-blade geometric ronin crest in jade & gold
    bCtx.strokeStyle = '#34d399';
    bCtx.lineWidth = 8;
    bCtx.beginPath();
    bCtx.arc(256, 204, 78, 0, Math.PI * 2);
    bCtx.stroke();
    for (const ang of [-0.52, 0, 0.52]) {
      bCtx.save();
      bCtx.translate(256, 204);
      bCtx.rotate(ang);
      bCtx.fillStyle = '#e2e8f0';
      bCtx.fillRect(-6, -64, 12, 128);
      bCtx.restore();
    }
  }

  // Subtle fabric weave bump map
  for (let y = 0; y < 512; y += 6) {
    bmCtx.fillStyle = y % 12 === 0 ? '#929292' : '#707070';
    bmCtx.fillRect(0, y, 512, 3);
  }

  const frontMap = tracker.tex(new THREE.CanvasTexture(cf));
  frontMap.colorSpace = THREE.SRGBColorSpace;
  frontMap.anisotropy = 4;
  frontMap.needsUpdate = true;

  const backMap = tracker.tex(new THREE.CanvasTexture(cb));
  backMap.colorSpace = THREE.SRGBColorSpace;
  backMap.anisotropy = 4;
  backMap.needsUpdate = true;

  const bumpMap = tracker.tex(new THREE.CanvasTexture(cbump));
  bumpMap.needsUpdate = true;
  return {frontMap, backMap, bumpMap};
}

// Helper to build a crisp sculpted chunky block-rig torso + limbs base
interface BlockSkeletonConfig {
  heroId: HeroId;
  suitColor: string;
  pantsColor: string;
  sleeveUpperColor: string;
  sleeveLowerColor: string;
  gloveColor: string;
  gloveSize?: [number, number, number];
  gloveRoughness?: number;
  bootColor: string;
  bootSoleColor?: string;
  bootRoughness?: number;
  bootTrimColor?: string;
  skinColor: string;
  beltColor: string;
  nightFabricLift?: boolean;
  torsoSize?: [number, number, number];
  baseHipY?: number;
  baseHipsScale?: [number, number, number];
  cuffColor?: string;
  kneePadColor?: string;
  shortsCuffColor?: string;
}

function buildCoreBlockSkeleton(
  cfg: BlockSkeletonConfig,
  tracker: RigResourceTracker,
): {
  root: THREE.Group;
  hips: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  hairPivot: THREE.Group;
  lShoulder: THREE.Group;
  lElbow: THREE.Group;
  rShoulder: THREE.Group;
  rElbow: THREE.Group;
  rFistGroup: THREE.Group;
  lHip: THREE.Group;
  lKnee: THREE.Group;
  rHip: THREE.Group;
  rKnee: THREE.Group;
  faceMat: THREE.MeshStandardMaterial;
  facePack: FaceExpressionPack;
  torsoFrontMat: THREE.MeshStandardMaterial;
  torsoBackMat: THREE.MeshStandardMaterial;
  sideSuitMat: THREE.MeshStandardMaterial;
  upperArmMat: THREE.MeshStandardMaterial;
  lowerArmMat: THREE.MeshStandardMaterial;
  pantsMat: THREE.MeshStandardMaterial;
} {
  const root = new THREE.Group();
  const baseHipY = cfg.baseHipY ?? 0.92;
  const hips = new THREE.Group();
  hips.position.set(0, baseHipY, 0);
  if (cfg.baseHipsScale) {
    hips.scale.set(cfg.baseHipsScale[0], cfg.baseHipsScale[1], cfg.baseHipsScale[2]);
  }
  root.add(hips);

  const facePack = createHeroFacePack(cfg.heroId, tracker);
  const outfitTex = createOutfitTextures(cfg.heroId, tracker);

  const skinMat = tracker.mat(
    new THREE.MeshStandardMaterial({color: cfg.skinColor, roughness: 0.56, metalness: 0.04}),
  );
  const faceMat = tracker.mat(
    new THREE.MeshStandardMaterial({
      map: facePack.normal,
      roughness: 0.52,
      metalness: 0.04,
    }),
  );
  const lift = Boolean(cfg.nightFabricLift);
  const fabricRough = lift ? 0.62 : 0.54;
  const fabricMetal = lift ? 0.08 : 0.15;

  const torsoFrontMat = tracker.mat(
    new THREE.MeshStandardMaterial({
      map: outfitTex.frontMap,
      emissive: lift ? '#ffffff' : '#000000',
      emissiveMap: lift ? outfitTex.frontMap : undefined,
      emissiveIntensity: lift ? 0.12 : 0,
      bumpMap: outfitTex.bumpMap,
      bumpScale: 0.025,
      roughness: lift ? 0.62 : 0.52,
      metalness: lift ? 0.08 : 0.16,
    }),
  );
  const torsoBackMat = tracker.mat(
    new THREE.MeshStandardMaterial({
      map: outfitTex.backMap,
      emissive: lift ? '#ffffff' : '#000000',
      emissiveMap: lift ? outfitTex.backMap : undefined,
      emissiveIntensity: lift ? 0.12 : 0,
      bumpMap: outfitTex.bumpMap,
      bumpScale: 0.025,
      roughness: lift ? 0.62 : 0.52,
      metalness: lift ? 0.08 : 0.16,
    }),
  );
  const sideSuitMat = tracker.mat(
    new THREE.MeshStandardMaterial({
      color: cfg.suitColor,
      emissive: lift ? cfg.suitColor : '#000000',
      emissiveIntensity: lift ? 0.12 : 0,
      bumpMap: outfitTex.bumpMap,
      bumpScale: 0.02,
      roughness: fabricRough,
      metalness: fabricMetal,
    }),
  );
  const upperArmMat = tracker.mat(
    new THREE.MeshStandardMaterial({
      color: cfg.sleeveUpperColor,
      emissive: lift ? cfg.sleeveUpperColor : '#000000',
      emissiveIntensity: lift ? 0.12 : 0,
      roughness: fabricRough,
      metalness: fabricMetal,
    }),
  );
  const lowerArmMat = tracker.mat(
    new THREE.MeshStandardMaterial({
      color: cfg.sleeveLowerColor,
      emissive: lift && cfg.sleeveLowerColor !== cfg.skinColor ? cfg.sleeveLowerColor : '#000000',
      emissiveIntensity: lift && cfg.sleeveLowerColor !== cfg.skinColor ? 0.12 : 0,
      roughness: cfg.sleeveLowerColor === cfg.skinColor ? 0.56 : fabricRough,
      metalness: cfg.sleeveLowerColor === cfg.skinColor ? 0.04 : fabricMetal,
    }),
  );
  const gloveMat = tracker.mat(
    new THREE.MeshStandardMaterial({
      color: cfg.gloveColor,
      emissive: lift && cfg.gloveColor !== cfg.skinColor ? cfg.gloveColor : '#000000',
      emissiveIntensity: lift && cfg.gloveColor !== cfg.skinColor ? 0.12 : 0,
      roughness: cfg.gloveRoughness ?? 0.34,
      metalness: lift && cfg.gloveColor !== cfg.skinColor ? 0.12 : 0.28,
    }),
  );
  const pantsMat = tracker.mat(
    new THREE.MeshStandardMaterial({
      color: cfg.pantsColor,
      emissive: lift ? cfg.pantsColor : '#000000',
      emissiveIntensity: lift ? 0.12 : 0,
      roughness: lift ? 0.62 : 0.66,
      metalness: lift ? 0.08 : 0.12,
    }),
  );
  const bootMat = tracker.mat(
    new THREE.MeshStandardMaterial({
      color: cfg.bootColor,
      emissive: lift ? cfg.bootColor : '#000000',
      emissiveIntensity: lift ? 0.12 : 0,
      roughness: cfg.bootRoughness ?? 0.36,
      metalness: lift ? 0.14 : 0.32,
    }),
  );
  const bootSoleMat = cfg.bootSoleColor
    ? tracker.mat(
        new THREE.MeshStandardMaterial({
          color: cfg.bootSoleColor,
          roughness: 0.78,
          metalness: 0.08,
        }),
      )
    : null;
  const beltMat = tracker.mat(
    new THREE.MeshStandardMaterial({
      color: cfg.beltColor,
      emissive: lift ? cfg.beltColor : '#000000',
      emissiveIntensity: lift ? 0.12 : 0,
      roughness: lift ? 0.62 : 0.4,
      metalness: lift ? 0.08 : 0.36,
    }),
  );

  const tW = cfg.torsoSize ? cfg.torsoSize[0] : 0.62;
  const tH = cfg.torsoSize ? cfg.torsoSize[1] : 0.64;
  const tD = cfg.torsoSize ? cfg.torsoSize[2] : 0.34;

  // Pelvis / Hip Block
  hips.add(
    makeMesh(
      tracker.geo(new THREE.BoxGeometry(tW * 0.92, 0.19, tD * 0.94)),
      pantsMat,
      [0, 0.01, 0],
    ),
  );
  // Sculpted Waist Belt Band
  hips.add(
    makeMesh(
      tracker.geo(new THREE.BoxGeometry(tW * 0.98, 0.11, tD * 1.04)),
      beltMat,
      [0, 0.09, 0],
    ),
  );

  // TORSO PIVOT
  const torso = new THREE.Group();
  torso.position.set(0, 0.14, 0);
  hips.add(torso);

  // Sculpted Block-Rig Torso: material slot 5 = FRONT (-Z), slot 4 = BACK (+Z)
  const torsoGeo = tracker.geo(new THREE.BoxGeometry(tW, tH, tD));
  torso.add(
    makeMesh(
      torsoGeo,
      [
        sideSuitMat, // +X
        sideSuitMat, // -X
        sideSuitMat, // +Y
        sideSuitMat, // -Y
        torsoBackMat, // +Z (back)
        torsoFrontMat, // -Z (front!)
      ],
      [0, tH * 0.5, 0],
    ),
  );

  // HEAD PIVOT (Strict Forward -Z Face Material on Slot 5, guaranteed upright neutral rotation!)
  const head = new THREE.Group();
  head.position.set(0, tH + 0.24, 0);
  head.rotation.set(0, 0, 0);
  torso.add(head);

  // Sculpted Neck
  head.add(
    makeMesh(
      tracker.geo(new THREE.CylinderGeometry(0.09, 0.105, 0.16, 12)),
      skinMat,
      [0, -0.2, 0],
    ),
  );

  // Crisp Chunky Rounded-Feel Block Head:
  // Slot 5 (-Z) receives the 512x512 Anime Face CanvasTexture strictly aligned with chest & forward movement!
  const headGeo = tracker.geo(new THREE.BoxGeometry(0.45, 0.46, 0.43));
  head.add(
    makeMesh(
      headGeo,
      [
        skinMat, // +X
        skinMat, // -X
        skinMat, // +Y
        skinMat, // -Y
        skinMat, // +Z (back)
        faceMat, // -Z (FRONT FACE!)
      ],
      [0, 0, 0],
    ),
  );
  // Subtle rounded cranium top dome & side ears so silhouette reads smooth & stylized (never clips -Z face!)
  head.add(
    makeMesh(
      tracker.geo(new THREE.SphereGeometry(0.225, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.46)),
      skinMat,
      [0, 0.13, 0.01],
    ),
  );
  const earGeo = tracker.geo(new THREE.BoxGeometry(0.055, 0.11, 0.08));
  head.add(makeMesh(earGeo, skinMat, [-0.24, -0.02, 0.01]));
  head.add(makeMesh(earGeo, skinMat, [0.24, -0.02, 0.01]));

  const hairPivot = new THREE.Group();
  head.add(hairPivot);

  // ARTICULATED ARMS (Top-Joint Shoulders & Elbows!)
  const armX = tW * 0.5 + 0.125;
  const shY = tH - 0.1;
  const upperArmGeo = tracker.geo(new THREE.BoxGeometry(0.21, 0.31, 0.22));
  const lowerArmGeo = tracker.geo(new THREE.BoxGeometry(0.19, 0.3, 0.2));
  const jointCapGeo = tracker.geo(new THREE.SphereGeometry(0.115, 12, 10));
  const gSz = cfg.gloveSize ?? [0.21, 0.21, 0.21];
  const fistGeo = tracker.geo(new THREE.BoxGeometry(gSz[0], gSz[1], gSz[2]));
  const cuffMat = cfg.cuffColor
    ? tracker.mat(
        new THREE.MeshStandardMaterial({
          color: cfg.cuffColor,
          emissive: lift ? cfg.cuffColor : '#000000',
          emissiveIntensity: lift ? 0.12 : 0,
          roughness: lift ? 0.62 : 0.45,
          metalness: lift ? 0.08 : 0.2,
        }),
      )
    : null;
  const cuffGeo = cuffMat ? tracker.geo(new THREE.BoxGeometry(0.215, 0.095, 0.225)) : null;

  const lShoulder = new THREE.Group();
  lShoulder.position.set(-armX, shY, 0);
  torso.add(lShoulder);
  lShoulder.add(makeMesh(jointCapGeo, upperArmMat, [0, -0.02, 0]));
  lShoulder.add(makeMesh(upperArmGeo, upperArmMat, [0, -0.15, 0]));

  const lElbow = new THREE.Group();
  lElbow.position.set(0, -0.31, 0);
  lShoulder.add(lElbow);
  lElbow.add(makeMesh(lowerArmGeo, lowerArmMat, [0, -0.15, 0]));
  if (cuffMat && cuffGeo) lElbow.add(makeMesh(cuffGeo, cuffMat, [0, -0.24, 0]));
  lElbow.add(makeMesh(fistGeo, gloveMat, [0, -0.33, 0]));

  const rShoulder = new THREE.Group();
  rShoulder.position.set(armX, shY, 0);
  torso.add(rShoulder);
  rShoulder.add(makeMesh(jointCapGeo, upperArmMat, [0, -0.02, 0]));
  rShoulder.add(makeMesh(upperArmGeo, upperArmMat, [0, -0.15, 0]));

  const rElbow = new THREE.Group();
  rElbow.position.set(0, -0.31, 0);
  rShoulder.add(rElbow);
  rElbow.add(makeMesh(lowerArmGeo, lowerArmMat, [0, -0.15, 0]));
  if (cuffMat && cuffGeo) rElbow.add(makeMesh(cuffGeo, cuffMat, [0, -0.24, 0]));

  const rFistGroup = new THREE.Group();
  rFistGroup.position.set(0, -0.33, 0);
  rElbow.add(rFistGroup);
  rFistGroup.add(makeMesh(fistGeo, gloveMat, [0, 0, 0]));

  // ARTICULATED LEGS (Top-Joint Hips & Knees; Boots rest strictly at Y = 0!)
  const legX = tW * 0.26;
  const upperLegGeo = tracker.geo(new THREE.BoxGeometry(0.24, 0.4, 0.26));
  const lowerLegGeo = tracker.geo(new THREE.BoxGeometry(0.225, 0.36, 0.25));
  const bootGeo = tracker.geo(new THREE.BoxGeometry(0.25, 0.16, 0.34));
  const bootTrimMat = cfg.bootTrimColor
    ? tracker.mat(
        new THREE.MeshStandardMaterial({
          color: cfg.bootTrimColor,
          emissive: lift ? cfg.bootTrimColor : '#000000',
          emissiveIntensity: lift ? 0.12 : 0,
          roughness: lift ? 0.48 : 0.35,
          metalness: lift ? 0.12 : 0.3,
        }),
      )
    : null;
  const bootTrimGeo = bootTrimMat ? tracker.geo(new THREE.BoxGeometry(0.255, 0.065, 0.275)) : null;
  const shortsCuffMat = cfg.shortsCuffColor
    ? tracker.mat(new THREE.MeshStandardMaterial({color: cfg.shortsCuffColor, roughness: 0.85}))
    : null;
  const shortsCuffGeo = shortsCuffMat ? tracker.geo(new THREE.BoxGeometry(0.265, 0.085, 0.285)) : null;

  const buildLeg = (sideX: number) => {
    const hip = new THREE.Group();
    hip.position.set(sideX, -0.06, 0);
    hips.add(hip);
    hip.add(makeMesh(upperLegGeo, pantsMat, [0, -0.2, 0]));
    if (shortsCuffMat && shortsCuffGeo) {
      hip.add(makeMesh(shortsCuffGeo, shortsCuffMat, [0, -0.36, 0]));
    }

    const knee = new THREE.Group();
    knee.position.set(0, -0.41, 0);
    hip.add(knee);
    // Lower leg uses skin for Vector's shorts, pants otherwise
    const calfMat = cfg.heroId === 'vector' ? skinMat : pantsMat;
    knee.add(makeMesh(lowerLegGeo, calfMat, [0, -0.18, 0]));
    if (bootTrimMat && bootTrimGeo) {
      knee.add(makeMesh(bootTrimGeo, bootTrimMat, [0, -0.24, 0]));
    }
    const bootMats = bootSoleMat
      ? [bootMat, bootMat, bootMat, bootSoleMat, bootMat, bootMat]
      : bootMat;
    knee.add(makeMesh(bootGeo, bootMats, [0, -0.37, -0.03]));
    return {hip, knee};
  };

  const leftLeg = buildLeg(-legX);
  const rightLeg = buildLeg(legX);

  return {
    root,
    hips,
    torso,
    head,
    hairPivot,
    lShoulder,
    lElbow,
    rShoulder,
    rElbow,
    rFistGroup,
    lHip: leftLeg.hip,
    lKnee: leftLeg.knee,
    rHip: rightLeg.hip,
    rKnee: rightLeg.knee,
    faceMat,
    facePack,
    torsoFrontMat,
    torsoBackMat,
    sideSuitMat,
    upperArmMat,
    lowerArmMat,
    pantsMat,
  };
}

// Helper to build a genuine 3-segment CURVED Katana mesh (+ optional flame sheath ref)
function createCurvedKatana(
  tracker: RigResourceTracker,
  hiltColor: string,
  guardColor: string,
  bladeColor: string,
  edgeGlowColor: string,
): THREE.Group {
  const grp = new THREE.Group();
  const hiltMat = tracker.mat(
    new THREE.MeshStandardMaterial({color: hiltColor, roughness: 0.45, metalness: 0.2}),
  );
  const wrapMat = tracker.mat(
    new THREE.MeshStandardMaterial({color: '#0f172a', roughness: 0.7}),
  );
  const guardMat = tracker.mat(
    new THREE.MeshStandardMaterial({color: guardColor, metalness: 0.88, roughness: 0.2}),
  );
  const bladeMat = tracker.mat(
    new THREE.MeshStandardMaterial({
      color: bladeColor,
      emissive: edgeGlowColor,
      emissiveIntensity: 0.32,
      metalness: 0.92,
      roughness: 0.12,
    }),
  );
  const edgeMat = tracker.mat(
    new THREE.MeshBasicMaterial({color: edgeGlowColor, toneMapped: false}),
  );

  // Wrapped hilt + diamond cord ribs + pommel cap
  grp.add(makeMesh(tracker.geo(new THREE.CylinderGeometry(0.026, 0.028, 0.34, 8)), hiltMat, [0, -0.22, 0]));
  for (let wy = -0.34; wy <= -0.1; wy += 0.06) {
    grp.add(makeMesh(tracker.geo(new THREE.TorusGeometry(0.027, 0.006, 5, 8)), wrapMat, [0, wy, 0], [Math.PI / 2, 0, 0], false));
  }
  grp.add(makeMesh(tracker.geo(new THREE.CylinderGeometry(0.032, 0.032, 0.03, 8)), guardMat, [0, -0.39, 0]));

  // Round sculpted handguard (tsuba)
  grp.add(makeMesh(tracker.geo(new THREE.CylinderGeometry(0.072, 0.072, 0.022, 14)), guardMat, [0, -0.04, 0]));

  // 3-Segment Gently Curved Metallic Katana Blade!
  const seg1 = new THREE.Group();
  seg1.position.set(0, -0.03, 0);
  seg1.rotation.x = 0.04;
  seg1.add(makeMesh(tracker.geo(new THREE.BoxGeometry(0.026, 0.5, 0.072)), bladeMat, [0, 0.25, 0]));
  seg1.add(makeMesh(tracker.geo(new THREE.BoxGeometry(0.012, 0.5, 0.018)), edgeMat, [0, 0.25, -0.038], undefined, false));
  grp.add(seg1);

  const seg2 = new THREE.Group();
  seg2.position.set(0, 0.49, 0);
  seg2.rotation.x = 0.065;
  seg2.add(makeMesh(tracker.geo(new THREE.BoxGeometry(0.024, 0.5, 0.066)), bladeMat, [0, 0.25, 0]));
  seg2.add(makeMesh(tracker.geo(new THREE.BoxGeometry(0.011, 0.5, 0.016)), edgeMat, [0, 0.25, -0.035], undefined, false));
  seg1.add(seg2);

  const seg3 = new THREE.Group();
  seg3.position.set(0, 0.49, 0);
  seg3.rotation.x = 0.085;
  // Tapered curved tip
  seg3.add(makeMesh(tracker.geo(new THREE.BoxGeometry(0.02, 0.42, 0.056)), bladeMat, [0, 0.21, 0]));
  seg3.add(makeMesh(tracker.geo(new THREE.ConeGeometry(0.032, 0.14, 4)), bladeMat, [0, 0.48, 0], [0, Math.PI / 4, 0]));
  seg3.add(makeMesh(tracker.geo(new THREE.BoxGeometry(0.01, 0.44, 0.015)), edgeMat, [0, 0.22, -0.03], undefined, false));
  seg2.add(seg3);

  return grp;
}

// ============================================================================
// 1. TITAN-ZERO — Electric Cobalt & Pearl-Silver Caped Striker
// ============================================================================
export function buildTitanZeroRig(): HeroRigHandles {
  const tracker = new RigResourceTracker();
  const sk = buildCoreBlockSkeleton(
    {
      heroId: 'titan',
      suitColor: '#2563eb',
      pantsColor: '#1d4ed8',
      sleeveUpperColor: '#2563eb',
      sleeveLowerColor: '#df1e26',
      gloveColor: '#df1e26',
      gloveSize: [0.27, 0.27, 0.27], // Oversized vivid crimson gauntlets!
      gloveRoughness: 0.38,
      bootColor: '#df1e26',
      bootSoleColor: '#18181b',
      bootRoughness: 0.38,
      bootTrimColor: '#ffffff', // Tall crimson boots with crisp arctic-white cuffs
      skinColor: '#f5c7a3',
      beltColor: '#141418',
      nightFabricLift: true,
      cuffColor: '#df1e26',
    },
    tracker,
  );

  // Sleek brushed-titanium brow crown + short cropped silver-white hero flattop (clean-room silhouette!)
  const silverHairMat = tracker.mat(
    new THREE.MeshStandardMaterial({color: '#e2e8f0', roughness: 0.35, metalness: 0.25}),
  );
  const browTrimMat = tracker.mat(
    new THREE.MeshStandardMaterial({color: '#94a3b8', metalness: 0.85, roughness: 0.2}),
  );
  const goldAccentMat = tracker.mat(
    new THREE.MeshStandardMaterial({color: '#f5b800', metalness: 0.7, roughness: 0.25}),
  );
  sk.hairPivot.add(
    makeMesh(tracker.geo(new THREE.BoxGeometry(0.46, 0.11, 0.44)), silverHairMat, [0, 0.24, 0.01]),
  );
  sk.hairPivot.add(
    makeMesh(tracker.geo(new THREE.BoxGeometry(0.47, 0.055, 0.46)), browTrimMat, [0, 0.17, 0]),
  );
  sk.hairPivot.add(
    makeMesh(tracker.geo(new THREE.BoxGeometry(0.08, 0.14, 0.06)), goldAccentMat, [0, 0.24, -0.23]),
  );

  // Toggleable dark gradient "Serious Shadow" plane right across upper forehead & eyes for Q/R/X/Intro!
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 128;
  shadowCanvas.height = 128;
  const sCtx = shadowCanvas.getContext('2d')!;
  const sg = sCtx.createLinearGradient(0, 0, 0, 128);
  sg.addColorStop(0, 'rgba(6, 7, 16, 0.96)');
  sg.addColorStop(0.62, 'rgba(8, 10, 22, 0.84)');
  sg.addColorStop(1, 'rgba(8, 10, 22, 0.0)');
  sCtx.fillStyle = sg;
  sCtx.fillRect(0, 0, 128, 128);
  const shadowTex = tracker.tex(new THREE.CanvasTexture(shadowCanvas));
  shadowTex.flipY = true;
  shadowTex.center.set(0.5, 0.5);
  shadowTex.rotation = 0;
  shadowTex.needsUpdate = true;
  const seriousShadowMat = tracker.mat(
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
    }),
  );
  const seriousShadowPlane = makeMesh(
    tracker.geo(new THREE.PlaneGeometry(0.46, 0.24)),
    seriousShadowMat,
    [0, 0.095, -0.222],
    [0, Math.PI, 0],
    false,
  );
  seriousShadowPlane.visible = false;
  sk.head.add(seriousShadowPlane);

  // Glowing intensity eye glint dots that flare inside the Serious Shadow during Awakening/Intro!
  const eyeGlintMat = tracker.mat(
    new THREE.MeshBasicMaterial({color: '#ff2442', toneMapped: false}),
  );
  const seriousEyeGlint = new THREE.Group();
  seriousEyeGlint.position.set(0, 0.01, -0.226);
  seriousEyeGlint.add(makeMesh(tracker.geo(new THREE.BoxGeometry(0.09, 0.024, 0.01)), eyeGlintMat, [-0.095, 0, 0], undefined, false));
  seriousEyeGlint.add(makeMesh(tracker.geo(new THREE.BoxGeometry(0.09, 0.024, 0.01)), eyeGlintMat, [0.095, 0, 0], undefined, false));
  seriousEyeGlint.visible = false;
  sk.head.add(seriousEyeGlint);

  // Chunky metallic gold octagon belt buckle
  sk.hips.add(
    makeMesh(
      tracker.geo(new THREE.CylinderGeometry(0.105, 0.105, 0.06, 8)),
      goldAccentMat,
      [0, 0.09, -0.19],
      [Math.PI / 2, 0, 0],
    ),
  );

  // Raised crisp white hero collar rim + glossy crimson knuckle plates on oversized gloves
  const whiteMat = tracker.mat(
    new THREE.MeshStandardMaterial({
      color: '#ffffff',
      emissive: '#ffffff',
      emissiveIntensity: 0.12,
      roughness: 0.62,
      metalness: 0.08,
    }),
  );
  sk.torso.add(makeMesh(tracker.geo(new THREE.CylinderGeometry(0.18, 0.22, 0.08, 12)), whiteMat, [0, 0.66, 0]));
  const knuckleMat = tracker.mat(
    new THREE.MeshStandardMaterial({
      color: '#b91c1c',
      emissive: '#df1e26',
      emissiveIntensity: 0.12,
      metalness: 0.35,
      roughness: 0.36,
    }),
  );
  sk.lElbow.add(makeMesh(tracker.geo(new THREE.BoxGeometry(0.285, 0.1, 0.09)), knuckleMat, [0, -0.35, -0.11]));
  sk.rFistGroup.add(makeMesh(tracker.geo(new THREE.BoxGeometry(0.285, 0.1, 0.09)), knuckleMat, [0, -0.02, -0.11]));

  // Prominent Dual Solid Glossy Black Shoulder Cape Clasp Buttons (#111114)
  const claspMat = tracker.mat(
    new THREE.MeshStandardMaterial({color: '#111114', metalness: 0.72, roughness: 0.22}),
  );
  const claspGeo = tracker.geo(new THREE.CylinderGeometry(0.072, 0.072, 0.055, 16));
  sk.torso.add(makeMesh(claspGeo, claspMat, [-0.24, 0.56, -0.19], [Math.PI / 2, 0, 0]));
  sk.torso.add(makeMesh(claspGeo, claspMat, [0.24, 0.56, -0.19], [Math.PI / 2, 0, 0]));

  // Clean Bright White 4-Segment Cape (#F8FAFC outer face, #DCE3EC shaded underside) with Electric-Cobalt Hem Trim!
  // Strictly anchored to the UPPER BACK (+Z, opposite the -Z face/V-collar/buckle/clasp buttons)!
  const capeOuterMat = tracker.mat(
    new THREE.MeshStandardMaterial({
      color: '#f8fafc',
      emissive: '#f8fafc',
      emissiveIntensity: 0.12,
      roughness: 0.62,
      metalness: 0.08,
      side: THREE.DoubleSide,
    }),
  );
  const capeUnderMat = tracker.mat(
    new THREE.MeshStandardMaterial({
      color: '#dce3ec',
      emissive: '#dce3ec',
      emissiveIntensity: 0.1,
      roughness: 0.66,
      metalness: 0.08,
      side: THREE.DoubleSide,
    }),
  );
  const capeSegMats = [capeOuterMat, capeOuterMat, capeOuterMat, capeOuterMat, capeOuterMat, capeUnderMat];
  const capeTrimMat = tracker.mat(
    new THREE.MeshStandardMaterial({
      color: '#2563eb',
      emissive: '#2563eb',
      emissiveIntensity: 0.12,
      roughness: 0.62,
      metalness: 0.08,
      side: THREE.DoubleSide,
    }),
  );

  const capeSeg1 = new THREE.Group();
  capeSeg1.position.set(0, 0.61, 0.22); // Cleanly behind torso rear face (z = +0.17)!
  capeSeg1.add(makeMesh(tracker.geo(new THREE.BoxGeometry(0.72, 0.36, 0.045)), capeSegMats, [0, -0.18, 0.025]));
  sk.torso.add(capeSeg1);

  const capeSeg2 = new THREE.Group();
  capeSeg2.position.set(0, -0.36, 0.025);
  capeSeg2.add(makeMesh(tracker.geo(new THREE.BoxGeometry(0.78, 0.36, 0.04)), capeSegMats, [0, -0.18, 0.015]));
  capeSeg1.add(capeSeg2);

  const capeSeg3 = new THREE.Group();
  capeSeg3.position.set(0, -0.36, 0.015);
  capeSeg3.add(makeMesh(tracker.geo(new THREE.BoxGeometry(0.84, 0.36, 0.038)), capeSegMats, [0, -0.18, 0.015]));
  capeSeg2.add(capeSeg3);

  const capeSeg4 = new THREE.Group();
  capeSeg4.position.set(0, -0.36, 0.015);
  capeSeg4.add(makeMesh(tracker.geo(new THREE.BoxGeometry(0.9, 0.34, 0.034)), capeSegMats, [0, -0.17, 0.015]));
  capeSeg4.add(makeMesh(tracker.geo(new THREE.BoxGeometry(0.91, 0.06, 0.038)), capeTrimMat, [0, -0.32, 0.015]));
  capeSeg3.add(capeSeg4);

  return {
    heroId: 'titan',
    root: sk.root,
    baseHipY: 0.92,
    baseHipsScale: [1, 1, 1],
    hips: sk.hips,
    torso: sk.torso,
    head: sk.head,
    hairPivot: sk.hairPivot,
    lShoulder: sk.lShoulder,
    lElbow: sk.lElbow,
    rShoulder: sk.rShoulder,
    rElbow: sk.rElbow,
    rFistGroup: sk.rFistGroup,
    lHip: sk.lHip,
    lKnee: sk.lKnee,
    rHip: sk.rHip,
    rKnee: sk.rKnee,
    capeSeg1,
    capeSeg2,
    capeSeg3,
    capeSeg4,
    faceMat: sk.faceMat,
    facePack: sk.facePack,
    torsoFrontMat: sk.torsoFrontMat,
    torsoBackMat: sk.torsoBackMat,
    setSeriousShadow: (visible: boolean, flashEye = false, crimson = false) => {
      seriousShadowPlane.visible = visible;
      seriousEyeGlint.visible = visible && (flashEye || crimson);
      eyeGlintMat.color.set(flashEye ? '#fef08a' : '#ff2442');
    },
    setWhiteFlash: (flashing: boolean) => {
      const inten = flashing ? 2.4 : 0.12;
      sk.torsoFrontMat.emissive.set('#ffffff');
      sk.torsoFrontMat.emissiveIntensity = inten;
      sk.torsoBackMat.emissive.set('#ffffff');
      sk.torsoBackMat.emissiveIntensity = inten;
    },
    dispose: () => tracker.dispose(),
  };
}

// ============================================================================
// 2. SOLARIS — Starborn Martial Artist (Pearl-Indigo Tunic + 10-Spike Solar Crown!)
// ============================================================================
export function buildSolarisRig(): HeroRigHandles {
  const tracker = new RigResourceTracker();
  const sk = buildCoreBlockSkeleton(
    {
      heroId: 'solaris',
      suitColor: '#f8fafc',
      pantsColor: '#1e1b4b',
      sleeveUpperColor: '#f8fafc',
      sleeveLowerColor: '#f5c7a3',
      gloveColor: '#f5c7a3',
      bootColor: '#1e1b4b',
      bootSoleColor: '#e2e8f0',
      bootRoughness: 0.42,
      bootTrimColor: '#facc15',
      skinColor: '#f5c7a3',
      beltColor: '#1e1b4b',
      nightFabricLift: true,
      cuffColor: '#10b981', // Radiant emerald-teal martial wrist wraps!
    },
    tracker,
  );

  // Crisp vertical electric-cyan boot center stripe detail
  const stripeMat = tracker.mat(
    new THREE.MeshStandardMaterial({
      color: '#22d3ee',
      emissive: '#06b6d4',
      emissiveIntensity: 0.42,
      roughness: 0.48,
      metalness: 0.08,
    }),
  );
  sk.lKnee.add(makeMesh(tracker.geo(new THREE.BoxGeometry(0.055, 0.17, 0.04)), stripeMat, [0, -0.35, -0.19]));
  sk.rKnee.add(makeMesh(tracker.geo(new THREE.BoxGeometry(0.055, 0.17, 0.04)), stripeMat, [0, -0.35, -0.19]));

  // Thick Sculpted Emerald-Indigo Waist Sash + 2 Articulated Dangling Cloth Ends at his rear-side hip!
  const sashMat = tracker.mat(
    new THREE.MeshStandardMaterial({
      color: '#10b981',
      emissive: '#10b981',
      emissiveIntensity: 0.12,
      roughness: 0.62,
      metalness: 0.08,
    }),
  );
  const sashKnotMat = tracker.mat(
    new THREE.MeshStandardMaterial({
      color: '#312e81',
      emissive: '#312e81',
      emissiveIntensity: 0.12,
      roughness: 0.62,
      metalness: 0.08,
    }),
  );
  sk.hips.add(makeMesh(tracker.geo(new THREE.BoxGeometry(0.64, 0.13, 0.39)), sashKnotMat, [0, 0.11, 0]));
  sk.hips.add(makeMesh(tracker.geo(new THREE.BoxGeometry(0.14, 0.12, 0.1)), sashMat, [-0.28, 0.1, 0.08]));

  const solarisSash1 = new THREE.Group();
  solarisSash1.position.set(-0.31, 0.07, 0.1);
  solarisSash1.add(makeMesh(tracker.geo(new THREE.BoxGeometry(0.088, 0.46, 0.036)), sashMat, [0, -0.23, 0], [0, 0, 0.12]));
  sk.hips.add(solarisSash1);

  const solarisSash2 = new THREE.Group();
  solarisSash2.position.set(-0.22, 0.07, 0.14);
  solarisSash2.add(makeMesh(tracker.geo(new THREE.BoxGeometry(0.076, 0.38, 0.036)), sashKnotMat, [0, -0.19, 0], [0, 0, -0.1]));
  sk.hips.add(solarisSash2);

  // Dedicated hairGroup: 10-Cluster Sculpted Sweeping Star-Crest Spiky Hair Crown
  // Exposes setGoldenHair(enabled) switching cleanly to bright emissive gold (#FFE033, emissiveIntensity 1.4)!
  const hairGroup = new THREE.Group();
  sk.hairPivot.add(hairGroup);
  const hairMats: THREE.MeshStandardMaterial[] = [];
  const hairCapMat = tracker.mat(
    new THREE.MeshStandardMaterial({
      color: '#1e1b4b',
      emissive: '#312e81',
      emissiveIntensity: 0.2,
      roughness: 0.38,
      metalness: 0.22,
    }),
  );
  hairMats.push(hairCapMat);
  hairGroup.add(
    makeMesh(
      tracker.geo(new THREE.SphereGeometry(0.245, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56)),
      hairCapMat,
      [0, 0.11, 0.02],
    ),
  );

  // 10 distinct tapered curved spike clusters (swept-back celestial star-crown silhouette)
  const spikeDefs: Array<[number, number, number, number, number, number, number, number]> = [
    // Center rising solar crown spikes
    [0, 0.42, 0.04, 0.26, 0, 0, 0.13, 0.56],
    [0, 0.34, 0.2, 0.84, 0, 0, 0.122, 0.52],
    // Left sweeping wing locks
    [-0.21, 0.36, 0.04, 0.22, 0, 0.62, 0.118, 0.52],
    [-0.32, 0.23, 0.06, 0.28, 0, 1.08, 0.112, 0.48],
    [-0.26, 0.09, 0.12, 0.38, 0, 1.32, 0.098, 0.44],
    // Right sweeping wing locks
    [0.21, 0.36, 0.04, 0.22, 0, -0.62, 0.118, 0.52],
    [0.32, 0.23, 0.06, 0.28, 0, -1.08, 0.112, 0.48],
    [0.26, 0.09, 0.12, 0.38, 0, -1.32, 0.098, 0.44],
    // 2 Sharp curved bangs framing the forehead cleanly above eyes
    [-0.1, 0.22, -0.22, -0.78, 0, 0.26, 0.072, 0.28],
    [0.1, 0.22, -0.22, -0.78, 0, -0.26, 0.072, 0.28],
  ];

  for (const s of spikeDefs) {
    const m = tracker.mat(
      new THREE.MeshStandardMaterial({
        color: '#1e1b4b',
        emissive: '#312e81',
        emissiveIntensity: 0.22,
        roughness: 0.36,
        metalness: 0.26,
      }),
    );
    hairMats.push(m);
    hairGroup.add(
      makeMesh(
        tracker.geo(new THREE.ConeGeometry(s[6], s[7], 7)),
        m,
        [s[0], s[1], s[2]],
        [s[3], s[4], s[5]],
      ),
    );
  }

  // Floating Emerald Starborn Halo Ring behind Solaris's shoulders (+Z back)
  const halo = new THREE.Group();
  halo.position.set(0, 0.46, 0.32);
  const haloMat = tracker.mat(
    new THREE.MeshStandardMaterial({
      color: '#34d399',
      emissive: '#34d399',
      emissiveIntensity: 1.9,
      toneMapped: false,
    }),
  );
  halo.add(makeMesh(tracker.geo(new THREE.TorusGeometry(0.4, 0.04, 10, 28)), haloMat, [0, 0, 0], undefined, false));
  sk.torso.add(halo);

  const setGoldenHair = (enabled: boolean) => {
    for (const hm of hairMats) {
      if (enabled) {
        hm.color.set('#ffe033');
        hm.emissive.set('#ffe033');
        hm.emissiveIntensity = 1.4;
      } else {
        hm.color.set('#1e1b4b');
        hm.emissive.set('#312e81');
        hm.emissiveIntensity = 0.22;
      }
    }
    haloMat.color.set(enabled ? '#ffe033' : '#34d399');
    haloMat.emissive.set(enabled ? '#f59e0b' : '#34d399');
  };

  return {
    heroId: 'solaris',
    root: sk.root,
    baseHipY: 0.92,
    baseHipsScale: [1, 1, 1],
    hips: sk.hips,
    torso: sk.torso,
    head: sk.head,
    hairPivot: sk.hairPivot,
    lShoulder: sk.lShoulder,
    lElbow: sk.lElbow,
    rShoulder: sk.rShoulder,
    rElbow: sk.rElbow,
    rFistGroup: sk.rFistGroup,
    lHip: sk.lHip,
    lKnee: sk.lKnee,
    rHip: sk.rHip,
    rKnee: sk.rKnee,
    solarisSash1,
    solarisSash2,
    halo,
    faceMat: sk.faceMat,
    facePack: sk.facePack,
    torsoFrontMat: sk.torsoFrontMat,
    torsoBackMat: sk.torsoBackMat,
    setHairAwakened: setGoldenHair,
    setGoldenHair,
    setWhiteFlash: (flashing: boolean) => {
      const inten = flashing ? 2.4 : 0.12;
      sk.torsoFrontMat.emissive.set('#ffffff');
      sk.torsoFrontMat.emissiveIntensity = inten;
      sk.torsoBackMat.emissive.set('#ffffff');
      sk.torsoBackMat.emissiveIntensity = inten;
    },
    dispose: () => tracker.dispose(),
  };
}

// ============================================================================
// 3. KAZE — Tempest Cyber-Runner (14 Spiky Teal Tufts + Engraved Cyclone Band!)
// ============================================================================
export function buildKazeRig(): HeroRigHandles {
  const tracker = new RigResourceTracker();
  const sk = buildCoreBlockSkeleton(
    {
      heroId: 'kaze',
      suitColor: '#0d9488',
      pantsColor: '#1e293b',
      sleeveUpperColor: '#161820', // Matte charcoal black outer shoulder/upper sleeve
      sleeveLowerColor: '#0d9488', // Vivid storm-teal lower sleeve
      gloveColor: '#0e7490',
      gloveRoughness: 0.42,
      bootColor: '#18223a',
      bootSoleColor: '#e2e8f0',
      bootRoughness: 0.44,
      bootTrimColor: '#22d3ee',
      skinColor: '#f5c7a3',
      beltColor: '#161820',
      nightFabricLift: true,
      cuffColor: '#22d3ee',
    },
    tracker,
  );

  // High-collar track jacket neck rim + crisp white inner collar trim + amber cyclone shoulder patch on left arm
  const collarMat = tracker.mat(
    new THREE.MeshStandardMaterial({
      color: '#161820',
      emissive: '#161820',
      emissiveIntensity: 0.12,
      roughness: 0.62,
      metalness: 0.08,
    }),
  );
  const cyanTrimMat = tracker.mat(
    new THREE.MeshStandardMaterial({
      color: '#22d3ee',
      emissive: '#22d3ee',
      emissiveIntensity: 0.35,
      roughness: 0.52,
      metalness: 0.08,
    }),
  );
  const collarWhiteTrimMat = tracker.mat(
    new THREE.MeshStandardMaterial({
      color: '#ffffff',
      emissive: '#ffffff',
      emissiveIntensity: 0.14,
      roughness: 0.62,
      metalness: 0.08,
    }),
  );
  const patchMat = tracker.mat(
    new THREE.MeshStandardMaterial({
      color: '#f59e0b',
      emissive: '#f59e0b',
      emissiveIntensity: 0.16,
      roughness: 0.5,
      metalness: 0.08,
    }),
  );
  sk.torso.add(makeMesh(tracker.geo(new THREE.CylinderGeometry(0.19, 0.22, 0.13, 12)), collarMat, [0, 0.67, 0]));
  sk.torso.add(makeMesh(tracker.geo(new THREE.TorusGeometry(0.19, 0.02, 6, 16)), collarWhiteTrimMat, [0, 0.73, 0], [Math.PI / 2, 0, 0]));
  sk.lShoulder.add(makeMesh(tracker.geo(new THREE.CylinderGeometry(0.062, 0.062, 0.025, 14)), patchMat, [-0.11, -0.14, 0], [0, 0, Math.PI / 2]));

  // Crisp white fabric wrap + dark charcoal utility pouch (#1F2430) mounted cleanly on RIGHT thigh!
  const wrapMat = tracker.mat(
    new THREE.MeshStandardMaterial({
      color: '#f8fafc',
      emissive: '#f8fafc',
      emissiveIntensity: 0.12,
      roughness: 0.62,
      metalness: 0.08,
    }),
  );
  const pouchMat = tracker.mat(
    new THREE.MeshStandardMaterial({
      color: '#1f2430',
      emissive: '#1f2430',
      emissiveIntensity: 0.12,
      metalness: 0.2,
      roughness: 0.52,
    }),
  );
  sk.rHip.add(makeMesh(tracker.geo(new THREE.BoxGeometry(0.258, 0.14, 0.278)), wrapMat, [0, -0.2, 0]));
  sk.rHip.add(makeMesh(tracker.geo(new THREE.BoxGeometry(0.09, 0.15, 0.13)), pouchMat, [0.15, -0.2, 0]));

  // Deep Navy-Black Forehead Aero-Band (#18223A) + Brushed Metallic Silver Front Plate (#CBD5E1, metalness 0.75, roughness 0.25)!
  const bandMat = tracker.mat(
    new THREE.MeshStandardMaterial({
      color: '#18223a',
      emissive: '#18223a',
      emissiveIntensity: 0.12,
      roughness: 0.62,
      metalness: 0.08,
    }),
  );
  const plateCanvas = document.createElement('canvas');
  plateCanvas.width = 256;
  plateCanvas.height = 128;
  const pCtx = plateCanvas.getContext('2d')!;
  const pg = pCtx.createLinearGradient(0, 0, 256, 128);
  pg.addColorStop(0, '#cbd5e1');
  pg.addColorStop(0.5, '#f8fafc');
  pg.addColorStop(1, '#94a3b8');
  pCtx.fillStyle = pg;
  pCtx.fillRect(0, 0, 256, 128);
  pCtx.strokeStyle = '#334155';
  pCtx.lineWidth = 8;
  pCtx.strokeRect(6, 6, 244, 116);
  // Engraved original twin-arc wind cyclone mark
  pCtx.strokeStyle = '#0f172a';
  pCtx.lineWidth = 10;
  pCtx.lineCap = 'round';
  pCtx.beginPath();
  pCtx.arc(128, 64, 34, 0.25, Math.PI * 1.35);
  pCtx.stroke();
  pCtx.beginPath();
  pCtx.arc(128, 64, 18, Math.PI * 0.9, Math.PI * 2.15);
  pCtx.stroke();
  pCtx.fillStyle = '#0891b2';
  pCtx.beginPath();
  pCtx.arc(128, 64, 7, 0, Math.PI * 2);
  pCtx.fill();
  const plateTex = tracker.tex(new THREE.CanvasTexture(plateCanvas));
  plateTex.flipY = true;
  plateTex.center.set(0.5, 0.5);
  plateTex.rotation = 0;
  plateTex.colorSpace = THREE.SRGBColorSpace;
  plateTex.needsUpdate = true;
  const plateMat = tracker.mat(
    new THREE.MeshStandardMaterial({map: plateTex, metalness: 0.75, roughness: 0.25}),
  );
  const silverSideMat = tracker.mat(
    new THREE.MeshStandardMaterial({color: '#cbd5e1', metalness: 0.75, roughness: 0.25}),
  );

  sk.hairPivot.add(makeMesh(tracker.geo(new THREE.BoxGeometry(0.475, 0.105, 0.455)), bandMat, [0, 0.155, 0]));
  sk.hairPivot.add(
    makeMesh(
      tracker.geo(new THREE.BoxGeometry(0.28, 0.095, 0.04)),
      [silverSideMat, silverSideMat, silverSideMat, silverSideMat, silverSideMat, plateMat],
      [0, 0.155, -0.232],
    ),
  );

  // 2 Top-Hinged Articulated Cloth Ribbon Tails Rigged Strictly to the BACK (+Z) of the Head!
  const kazeRibbon1 = new THREE.Group();
  kazeRibbon1.position.set(-0.08, 0.155, 0.24);
  kazeRibbon1.rotation.set(-0.32, 0, 0.16);
  kazeRibbon1.add(
    makeMesh(tracker.geo(new THREE.BoxGeometry(0.068, 0.48, 0.026)), bandMat, [0, -0.24, 0.01]),
  );
  const kazeRibbon2 = new THREE.Group();
  kazeRibbon2.position.set(0.08, 0.155, 0.24);
  kazeRibbon2.rotation.set(-0.36, 0, -0.16);
  kazeRibbon2.add(
    makeMesh(tracker.geo(new THREE.BoxGeometry(0.068, 0.44, 0.026)), cyanTrimMat, [0, -0.22, 0.01]),
  );
  sk.hairPivot.add(kazeRibbon1, kazeRibbon2);

  // 14 Layered Frosty-Teal & Pale-Cyan Spiky Hair Tufts Bursting Around the Forehead Band!
  const hairTealMat = tracker.mat(
    new THREE.MeshStandardMaterial({color: '#2dd4bf', emissive: '#0f766e', emissiveIntensity: 0.18, roughness: 0.42}),
  );
  const hairTipMat = tracker.mat(
    new THREE.MeshStandardMaterial({color: '#a5f3fc', emissive: '#06b6d4', emissiveIntensity: 0.2, roughness: 0.36}),
  );
  const kazeTufts: Array<[number, number, number, number, number, number, number, number]> = [
    [0, 0.36, -0.02, -0.1, 0, 0, 0.1, 0.36],
    [-0.12, 0.34, -0.05, -0.2, 0, 0.42, 0.095, 0.34],
    [0.12, 0.34, -0.05, -0.2, 0, -0.42, 0.095, 0.34],
    [-0.22, 0.28, 0.02, 0.08, 0, 0.82, 0.09, 0.32],
    [0.22, 0.28, 0.02, 0.08, 0, -0.82, 0.09, 0.32],
    [-0.25, 0.17, 0.06, 0.2, 0, 1.12, 0.085, 0.3],
    [0.25, 0.17, 0.06, 0.2, 0, -1.12, 0.085, 0.3],
    [0, 0.32, 0.14, 0.56, 0, 0, 0.105, 0.36],
    [-0.15, 0.28, 0.15, 0.52, 0, 0.5, 0.092, 0.33],
    [0.15, 0.28, 0.15, 0.52, 0, -0.5, 0.092, 0.33],
    [-0.18, 0.18, 0.18, 0.78, 0, 0.62, 0.088, 0.3],
    [0.18, 0.18, 0.18, 0.78, 0, -0.62, 0.088, 0.3],
    [-0.12, 0.24, -0.18, -0.68, 0, 0.34, 0.075, 0.26],
    [0.12, 0.24, -0.18, -0.68, 0, -0.34, 0.075, 0.26],
  ];
  kazeTufts.forEach((s, idx) => {
    sk.hairPivot.add(
      makeMesh(
        tracker.geo(new THREE.ConeGeometry(s[6], s[7], 7)),
        idx % 3 === 0 ? hairTipMat : hairTealMat,
        [s[0], s[1], s[2]],
        [s[3], s[4], s[5]],
      ),
    );
  });

  // 3-Segment Fluttering Cyan Aero-Scarf strictly behind Kaze's Upper Back (+Z)
  const scarfMat = tracker.mat(
    new THREE.MeshStandardMaterial({
      color: '#06b6d4',
      emissive: '#06b6d4',
      emissiveIntensity: 0.12,
      roughness: 0.62,
      metalness: 0.08,
      side: THREE.DoubleSide,
    }),
  );
  const capeSeg1 = new THREE.Group();
  capeSeg1.position.set(0, 0.62, 0.21);
  capeSeg1.add(makeMesh(tracker.geo(new THREE.BoxGeometry(0.28, 0.4, 0.04)), scarfMat, [0, -0.2, 0.025]));
  sk.torso.add(capeSeg1);
  const capeSeg2 = new THREE.Group();
  capeSeg2.position.set(0, -0.4, 0.025);
  capeSeg2.add(makeMesh(tracker.geo(new THREE.BoxGeometry(0.22, 0.38, 0.036)), scarfMat, [0, -0.19, 0.015]));
  capeSeg1.add(capeSeg2);
  const capeSeg3 = new THREE.Group();
  capeSeg3.position.set(0, -0.38, 0.015);
  capeSeg3.add(makeMesh(tracker.geo(new THREE.BoxGeometry(0.16, 0.34, 0.032)), scarfMat, [0, -0.17, 0.015]));
  capeSeg2.add(capeSeg3);

  // 3 Articulated Translucent Amber-Orange Energy Tails Attached Smoothly to Lower Back (+Z)!
  // Hidden until R Awakening / G Aura Flex / Finisher 2!
  const kazeEnergyTailsGroup = new THREE.Group();
  kazeEnergyTailsGroup.position.set(0, 0.08, 0.22);
  kazeEnergyTailsGroup.visible = false;
  const tailOuterMat = tracker.mat(
    new THREE.MeshBasicMaterial({
      color: '#fb923c',
      transparent: true,
      opacity: 0.76,
      toneMapped: false,
    }),
  );
  const tailCoreMat = tracker.mat(
    new THREE.MeshBasicMaterial({
      color: '#fef08a',
      transparent: true,
      opacity: 0.88,
      toneMapped: false,
    }),
  );
  const kazeEnergyTailPivots: THREE.Group[] = [];
  for (let ti = 0; ti < 3; ti++) {
    const spreadX = (ti - 1) * 0.22;
    const pivot = new THREE.Group();
    pivot.position.set(spreadX, 0, 0);
    // Point tails smoothly backward (+Z) & upward (+Y)
    pivot.add(
      makeMesh(
        tracker.geo(new THREE.ConeGeometry(0.15, 0.95, 7)),
        ti === 1 ? tailCoreMat : tailOuterMat,
        [0, 0.12, 0.48],
        [Math.PI / 2 - 0.26, 0, 0],
        false,
      ),
    );
    pivot.add(
      makeMesh(
        tracker.geo(new THREE.ConeGeometry(0.11, 1.05, 7)),
        ti === 1 ? tailOuterMat : tailCoreMat,
        [0, 0.36, 1.18],
        [Math.PI / 2 - 0.45, 0, 0],
        false,
      ),
    );
    kazeEnergyTailsGroup.add(pivot);
    kazeEnergyTailPivots.push(pivot);
  }
  sk.hips.add(kazeEnergyTailsGroup);

  return {
    heroId: 'kaze',
    root: sk.root,
    baseHipY: 0.92,
    baseHipsScale: [1, 1, 1],
    hips: sk.hips,
    torso: sk.torso,
    head: sk.head,
    hairPivot: sk.hairPivot,
    lShoulder: sk.lShoulder,
    lElbow: sk.lElbow,
    rShoulder: sk.rShoulder,
    rElbow: sk.rElbow,
    rFistGroup: sk.rFistGroup,
    lHip: sk.lHip,
    lKnee: sk.lKnee,
    rHip: sk.rHip,
    rKnee: sk.rKnee,
    capeSeg1,
    capeSeg2,
    capeSeg3,
    kazeRibbon1,
    kazeRibbon2,
    kazeEnergyTailsGroup,
    kazeEnergyTailPivots,
    faceMat: sk.faceMat,
    facePack: sk.facePack,
    torsoFrontMat: sk.torsoFrontMat,
    torsoBackMat: sk.torsoBackMat,
    setWhiteFlash: (flashing: boolean) => {
      const inten = flashing ? 2.4 : 0.12;
      sk.torsoFrontMat.emissive.set('#ffffff');
      sk.torsoFrontMat.emissiveIntensity = inten;
      sk.torsoBackMat.emissive.set('#ffffff');
      sk.torsoBackMat.emissiveIntensity = inten;
    },
    dispose: () => tracker.dispose(),
  };
}

// ============================================================================
// 4. VECTOR — Coil Captain (Aviator Cap + Goggles, Burgundy Vest, Slate Cargo Shorts!)
// ============================================================================
export function buildVectorRig(): HeroRigHandles {
  const tracker = new RigResourceTracker();
  const sk = buildCoreBlockSkeleton(
    {
      heroId: 'vector',
      suitColor: '#be123c',
      pantsColor: '#0f4c5c', // Slate-teal cargo shorts
      sleeveUpperColor: '#edbe96', // Sleeveless open vest!
      sleeveLowerColor: '#edbe96',
      gloveColor: '#ea580c', // Elastic bronze-orange brawler wraps
      bootColor: '#451a03',
      bootTrimColor: '#facc15',
      skinColor: '#edbe96',
      beltColor: '#facc15',
      cuffColor: '#ea580c',
      shortsCuffColor: '#f8fafc', // Ribbed white-silver cuffs on shorts!
    },
    tracker,
  );

  // Sculpted open vest shoulder flaps so the sleeveless silhouette reads cleanly in 3D
  const vestFlapMat = tracker.mat(
    new THREE.MeshStandardMaterial({color: '#be123c', roughness: 0.52, metalness: 0.16}),
  );
  sk.torso.add(makeMesh(tracker.geo(new THREE.BoxGeometry(0.18, 0.64, 0.07)), vestFlapMat, [-0.23, 0.32, -0.17]));
  sk.torso.add(makeMesh(tracker.geo(new THREE.BoxGeometry(0.18, 0.64, 0.07)), vestFlapMat, [0.23, 0.32, -0.17]));

  // Retro-Futuristic Brass-and-Cobalt Aviator Cap + Pushed-Up Glowing Amber Flight Goggles tilted slightly back!
  const capGroup = new THREE.Group();
  capGroup.position.set(0, 0.21, 0.02);
  capGroup.rotation.x = 0.16; // Tilted slightly back!
  const capMat = tracker.mat(
    new THREE.MeshStandardMaterial({color: '#d97706', roughness: 0.48, metalness: 0.25}),
  );
  const capBandMat = tracker.mat(
    new THREE.MeshStandardMaterial({color: '#1d4ed8', roughness: 0.42, metalness: 0.28}),
  );
  const goggleFrameMat = tracker.mat(
    new THREE.MeshStandardMaterial({color: '#334155', metalness: 0.85, roughness: 0.22}),
  );
  const goggleLensMat = tracker.mat(
    new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#0284c7',
      emissiveIntensity: 0.9,
      metalness: 0.6,
      roughness: 0.12,
    }),
  );

  // Aviator dome + angled front visor bill + cobalt strap
  capGroup.add(
    makeMesh(
      tracker.geo(new THREE.SphereGeometry(0.275, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.58)),
      capMat,
      [0, -0.02, 0],
    ),
  );
  capGroup.add(
    makeMesh(tracker.geo(new THREE.BoxGeometry(0.46, 0.045, 0.24)), capMat, [0, 0.0, -0.24], [0.12, 0, 0]),
  );
  capGroup.add(
    makeMesh(tracker.geo(new THREE.CylinderGeometry(0.278, 0.278, 0.072, 18)), capBandMat, [0, 0.04, 0]),
  );
  // Twin pushed-up brass/cyan flight goggles on front of aviator cap
  for (const gx of [-0.105, 0.105]) {
    capGroup.add(makeMesh(tracker.geo(new THREE.TorusGeometry(0.068, 0.018, 8, 16)), goggleFrameMat, [gx, 0.08, -0.25]));
    capGroup.add(makeMesh(tracker.geo(new THREE.CircleGeometry(0.056, 14)), goggleLensMat, [gx, 0.08, -0.255], [0, Math.PI, 0], false));
  }
  sk.hairPivot.add(capGroup);

  // Messy Spiky Dark-Espresso Hair Bangs Peeking Across Forehead & Sides
  const espressoHairMat = tracker.mat(
    new THREE.MeshStandardMaterial({color: '#231712', roughness: 0.62}),
  );
  const bangs: Array<[number, number, number, number, number, number]> = [
    [-0.16, 0.16, -0.22, -0.7, 0, 0.38],
    [-0.05, 0.17, -0.23, -0.78, 0, 0.12],
    [0.06, 0.17, -0.23, -0.78, 0, -0.14],
    [0.16, 0.16, -0.22, -0.7, 0, -0.38],
    [-0.24, 0.12, -0.04, 0.12, 0, 0.92],
    [0.24, 0.12, -0.04, 0.12, 0, -0.92],
    [-0.14, 0.12, 0.21, 0.65, 0, 0.28],
    [0.14, 0.12, 0.21, 0.65, 0, -0.28],
  ];
  for (const b of bangs) {
    sk.hairPivot.add(
      makeMesh(
        tracker.geo(new THREE.ConeGeometry(0.064, 0.19, 6)),
        espressoHairMat,
        [b[0], b[1], b[2]],
        [b[3], b[4], b[5]],
      ),
    );
  }

  // Pre-built Translucent Glowing White Floating Shoulder Cloud-Vapor Ring (hidden until setRadiantForm(true)!)
  const vectorCloudRing = new THREE.Group();
  vectorCloudRing.position.set(0, 0.68, 0.08);
  vectorCloudRing.visible = false;
  const cloudVaporMat = tracker.mat(
    new THREE.MeshBasicMaterial({
      color: '#f8faff',
      transparent: true,
      opacity: 0.86,
      toneMapped: false,
    }),
  );
  const cloudPuffGeo = tracker.geo(new THREE.SphereGeometry(0.165, 10, 10));
  for (let ci = 0; ci < 10; ci++) {
    const a = (ci / 10) * Math.PI * 2;
    vectorCloudRing.add(
      makeMesh(
        cloudPuffGeo,
        cloudVaporMat,
        [Math.cos(a) * 0.62, Math.sin(a * 2) * 0.11, Math.sin(a) * 0.48],
        undefined,
        false,
      ),
    );
  }
  sk.torso.add(vectorCloudRing);

  let isAwake = false;
  const setRadiantForm = (enabled: boolean) => {
    isAwake = enabled;
    vectorCloudRing.visible = enabled;
    sk.torsoFrontMat.color.set(enabled ? '#f8faff' : '#ffffff');
    sk.torsoFrontMat.emissive.set(enabled ? '#e0f2fe' : '#000000');
    sk.torsoFrontMat.emissiveIntensity = enabled ? 0.6 : 0;
    sk.torsoBackMat.emissive.set(enabled ? '#e0f2fe' : '#000000');
    sk.torsoBackMat.emissiveIntensity = enabled ? 0.55 : 0;
    vestFlapMat.color.set(enabled ? '#f8faff' : '#be123c');
    vestFlapMat.emissive.set(enabled ? '#bae6fd' : '#000000');
    vestFlapMat.emissiveIntensity = enabled ? 0.52 : 0;
    sk.pantsMat.color.set(enabled ? '#f8faff' : '#0f4c5c');
    sk.pantsMat.emissive.set(enabled ? '#e0f2fe' : '#000000');
    sk.pantsMat.emissiveIntensity = enabled ? 0.42 : 0;
    capMat.color.set(enabled ? '#f8faff' : '#d97706');
    capMat.emissive.set(enabled ? '#f0f9ff' : '#000000');
    capMat.emissiveIntensity = enabled ? 0.68 : 0;
    espressoHairMat.color.set(enabled ? '#f8faff' : '#231712');
    espressoHairMat.emissive.set(enabled ? '#e0f2fe' : '#000000');
    espressoHairMat.emissiveIntensity = enabled ? 0.55 : 0;
  };

  return {
    heroId: 'vector',
    root: sk.root,
    baseHipY: 0.92,
    baseHipsScale: [1, 1, 1],
    hips: sk.hips,
    torso: sk.torso,
    head: sk.head,
    hairPivot: sk.hairPivot,
    lShoulder: sk.lShoulder,
    lElbow: sk.lElbow,
    rShoulder: sk.rShoulder,
    rElbow: sk.rElbow,
    rFistGroup: sk.rFistGroup,
    lHip: sk.lHip,
    lKnee: sk.lKnee,
    rHip: sk.rHip,
    rKnee: sk.rKnee,
    vectorCloudRing,
    faceMat: sk.faceMat,
    facePack: sk.facePack,
    torsoFrontMat: sk.torsoFrontMat,
    torsoBackMat: sk.torsoBackMat,
    setSuitAwakened: setRadiantForm,
    setRadiantForm,
    setWhiteFlash: (flashing: boolean) => {
      if (flashing) {
        sk.torsoFrontMat.emissive.set('#ffffff');
        sk.torsoFrontMat.emissiveIntensity = 2.4;
      } else if (!isAwake) {
        sk.torsoFrontMat.emissive.set('#000000');
        sk.torsoFrontMat.emissiveIntensity = 0;
      }
    },
    dispose: () => tracker.dispose(),
  };
}

// ============================================================================
// 5. AETHER-SIX — The Sovereign Prism (Taller Sleek Build + Prism Visor Reveal!)
// ============================================================================
export function buildAetherSixRig(): HeroRigHandles {
  const tracker = new RigResourceTracker();
  const baseHipsScale: [number, number, number] = [0.94, 1.05, 0.94];
  const baseHipY = 0.92 * 1.05; // Boots rest strictly at Y = 0.00!
  const sk = buildCoreBlockSkeleton(
    {
      heroId: 'aether',
      suitColor: '#14132d',
      pantsColor: '#0f172a',
      sleeveUpperColor: '#14132d',
      sleeveLowerColor: '#14132d',
      gloveColor: '#f8dec9',
      bootColor: '#09090b',
      bootTrimColor: '#a855f7',
      skinColor: '#f8dec9',
      beltColor: '#1e1b4b',
      torsoSize: [0.58, 0.66, 0.32],
      baseHipY,
      baseHipsScale,
    },
    tracker,
  );

  // Tall Sleek High-Collar Sovereign Coat Collar + Metallic Platinum Diamond Clasp!
  const collarMat = tracker.mat(
    new THREE.MeshStandardMaterial({color: '#1e1b4b', roughness: 0.42, metalness: 0.25}),
  );
  const platinumMat = tracker.mat(
    new THREE.MeshStandardMaterial({color: '#e2e8f0', metalness: 0.92, roughness: 0.14}),
  );
  const violetPipingMat = tracker.mat(
    new THREE.MeshStandardMaterial({color: '#a855f7', emissive: '#9333ea', emissiveIntensity: 0.75}),
  );
  sk.torso.add(makeMesh(tracker.geo(new THREE.CylinderGeometry(0.215, 0.225, 0.22, 14)), collarMat, [0, 0.71, 0]));
  sk.torso.add(makeMesh(tracker.geo(new THREE.TorusGeometry(0.215, 0.016, 6, 18)), violetPipingMat, [0, 0.81, 0], [Math.PI / 2, 0, 0]));
  sk.torso.add(makeMesh(tracker.geo(new THREE.OctahedronGeometry(0.055, 0)), platinumMat, [-0.04, 0.67, -0.215]));

  // Sleek Angular Dark-Obsidian Holographic Prism Visor covering the glowing cyan eyes underneath!
  // Exposes setBlindfold(visible) & tiltVisor(tilted) so Q, R, X, and Intro reveal his radiant eyes!
  const visorGroup = new THREE.Group();
  visorGroup.position.set(0, 0.03, 0);
  const visorBodyMat = tracker.mat(
    new THREE.MeshStandardMaterial({color: '#0f1024', roughness: 0.34, metalness: 0.55}),
  );
  const visorSlitMat = tracker.mat(
    new THREE.MeshBasicMaterial({color: '#38bdf8', toneMapped: false}),
  );
  visorGroup.add(makeMesh(tracker.geo(new THREE.BoxGeometry(0.475, 0.145, 0.46)), visorBodyMat, [0, 0, 0]));
  visorGroup.add(makeMesh(tracker.geo(new THREE.BoxGeometry(0.38, 0.026, 0.025)), visorSlitMat, [0, 0, -0.236], undefined, false));
  sk.hairPivot.add(visorGroup);

  // Swept-Up Voluminous Crystalline Lavender-Silver Spiky Hair (12 sculpted swept-up layers!)
  const prismHairMat = tracker.mat(
    new THREE.MeshStandardMaterial({
      color: '#f3e8ff',
      emissive: '#a855f7',
      emissiveIntensity: 0.16,
      roughness: 0.3,
      metalness: 0.22,
    }),
  );
  const silverLockMat = tracker.mat(
    new THREE.MeshStandardMaterial({
      color: '#f8fafc',
      emissive: '#38bdf8',
      emissiveIntensity: 0.12,
      roughness: 0.28,
      metalness: 0.28,
    }),
  );
  sk.hairPivot.add(
    makeMesh(
      tracker.geo(new THREE.CylinderGeometry(0.24, 0.23, 0.18, 12)),
      prismHairMat,
      [0, 0.24, 0.01],
    ),
  );
  const aetherSpikes: Array<[number, number, number, number, number, number, number, number]> = [
    [0, 0.44, -0.02, -0.08, 0, 0, 0.115, 0.44],
    [-0.12, 0.41, -0.04, -0.14, 0, 0.3, 0.105, 0.4],
    [0.12, 0.41, -0.04, -0.14, 0, -0.3, 0.105, 0.4],
    [-0.21, 0.34, 0.02, 0.06, 0, 0.58, 0.095, 0.36],
    [0.21, 0.34, 0.02, 0.06, 0, -0.58, 0.095, 0.36],
    [0, 0.38, 0.12, 0.42, 0, 0, 0.11, 0.4],
    [-0.14, 0.33, 0.14, 0.45, 0, 0.38, 0.095, 0.35],
    [0.14, 0.33, 0.14, 0.45, 0, -0.38, 0.095, 0.35],
    [-0.18, 0.22, 0.18, 0.68, 0, 0.48, 0.085, 0.3],
    [0.18, 0.22, 0.18, 0.68, 0, -0.48, 0.085, 0.3],
    [-0.08, 0.36, -0.14, -0.35, 0, 0.18, 0.085, 0.32],
    [0.08, 0.36, -0.14, -0.35, 0, -0.18, 0.085, 0.32],
  ];
  aetherSpikes.forEach((s, idx) => {
    sk.hairPivot.add(
      makeMesh(
        tracker.geo(new THREE.ConeGeometry(s[6], s[7], 7)),
        idx % 2 === 0 ? silverLockMat : prismHairMat,
        [s[0], s[1], s[2]],
        [s[3], s[4], s[5]],
      ),
    );
  });

  // Pre-built Awakening Orbiting Spheres (prismOrbsGroup): 1 neon azure (#00BFFF) + 1 deep crimson (#FF2A4B), hidden until R Awakening!
  const prismOrbsGroup = new THREE.Group();
  prismOrbsGroup.position.set(0, 0.48, 0);
  prismOrbsGroup.visible = false;
  const azureOrbMat = tracker.mat(
    new THREE.MeshBasicMaterial({color: '#00bfff', toneMapped: false}),
  );
  const crimsonOrbMat = tracker.mat(
    new THREE.MeshBasicMaterial({color: '#ff2a4b', toneMapped: false}),
  );
  const orbGeo = tracker.geo(new THREE.SphereGeometry(0.155, 12, 10));
  prismOrbsGroup.add(makeMesh(orbGeo, azureOrbMat, [0.92, 0.08, 0], undefined, false));
  prismOrbsGroup.add(makeMesh(orbGeo, crimsonOrbMat, [-0.92, -0.06, 0], undefined, false));
  sk.torso.add(prismOrbsGroup);

  const setVisor = (visible: boolean) => {
    visorGroup.visible = visible;
  };

  return {
    heroId: 'aether',
    root: sk.root,
    baseHipY,
    baseHipsScale,
    hips: sk.hips,
    torso: sk.torso,
    head: sk.head,
    hairPivot: sk.hairPivot,
    lShoulder: sk.lShoulder,
    lElbow: sk.lElbow,
    rShoulder: sk.rShoulder,
    rElbow: sk.rElbow,
    rFistGroup: sk.rFistGroup,
    lHip: sk.lHip,
    lKnee: sk.lKnee,
    rHip: sk.rHip,
    rKnee: sk.rKnee,
    prismOrbsGroup,
    faceMat: sk.faceMat,
    facePack: sk.facePack,
    torsoFrontMat: sk.torsoFrontMat,
    torsoBackMat: sk.torsoBackMat,
    setBlindfold: setVisor,
    setVisor,
    tiltVisor: (tilted: boolean) => {
      visorGroup.position.y = THREE.MathUtils.lerp(visorGroup.position.y, tilted ? 0.115 : 0.03, 0.25);
      visorGroup.rotation.z = THREE.MathUtils.lerp(visorGroup.rotation.z, tilted ? 0.34 : 0, 0.25);
    },
    setWhiteFlash: (flashing: boolean) => {
      const em = flashing ? '#ffffff' : '#000000';
      const inten = flashing ? 2.4 : 0;
      sk.torsoFrontMat.emissive.set(em);
      sk.torsoFrontMat.emissiveIntensity = inten;
      sk.torsoBackMat.emissive.set(em);
      sk.torsoBackMat.emissiveIntensity = inten;
    },
    dispose: () => tracker.dispose(),
  };
}

// ============================================================================
// 6. KENSAI — Tri-Blade Master (Midnight-Pine Coat, 3 Curved Katanas + 3 Hip Scabbards!)
// ============================================================================
export function buildKensaiRig(): HeroRigHandles {
  const tracker = new RigResourceTracker();
  const sk = buildCoreBlockSkeleton(
    {
      heroId: 'kensai',
      suitColor: '#064e3b',
      pantsColor: '#0f172a',
      sleeveUpperColor: '#064e3b',
      sleeveLowerColor: '#064e3b',
      gloveColor: '#f5c7a3',
      bootColor: '#09090b',
      bootTrimColor: '#10b981',
      skinColor: '#f5c7a3',
      beltColor: '#10b981',
      cuffColor: '#022c22',
    },
    tracker,
  );

  // Thick Ribbed Jade-Emerald & Gold Obi Waist Belt + Open Midnight-Pine Long Coat Tails!
  const obiMat = tracker.mat(new THREE.MeshStandardMaterial({color: '#10b981', roughness: 0.62}));
  const coatMat = tracker.mat(new THREE.MeshStandardMaterial({color: '#064e3b', roughness: 0.72}));
  const coatDarkMat = tracker.mat(new THREE.MeshStandardMaterial({color: '#022c22', roughness: 0.76}));
  const lapelTrimMat = tracker.mat(new THREE.MeshStandardMaterial({color: '#34d399', roughness: 0.45}));

  sk.hips.add(makeMesh(tracker.geo(new THREE.BoxGeometry(0.65, 0.21, 0.4)), obiMat, [0, 0.09, 0]));
  // Articulated Top-Hinged Long-Coat Lower Split Tail Panels (drape & sway cleanly backward +Z!)
  const kensaiCoatL = new THREE.Group();
  kensaiCoatL.position.set(-0.29, 0.02, 0.05);
  kensaiCoatL.add(makeMesh(tracker.geo(new THREE.BoxGeometry(0.14, 0.62, 0.34)), coatMat, [0, -0.31, 0], [0, 0, 0.12]));
  sk.hips.add(kensaiCoatL);

  const kensaiCoatR = new THREE.Group();
  kensaiCoatR.position.set(0.29, 0.02, 0.05);
  kensaiCoatR.add(makeMesh(tracker.geo(new THREE.BoxGeometry(0.14, 0.62, 0.34)), coatMat, [0, -0.31, 0], [0, 0, -0.12]));
  sk.hips.add(kensaiCoatR);

  const kensaiCoatBack = new THREE.Group();
  kensaiCoatBack.position.set(0, 0.02, 0.21);
  kensaiCoatBack.add(makeMesh(tracker.geo(new THREE.BoxGeometry(0.58, 0.66, 0.075)), coatDarkMat, [0, -0.33, 0.01]));
  sk.hips.add(kensaiCoatBack);
  // Folded coat lapels along front torso edges
  sk.torso.add(makeMesh(tracker.geo(new THREE.BoxGeometry(0.11, 0.56, 0.06)), coatMat, [-0.21, 0.36, -0.175], [0, 0, -0.12]));
  sk.torso.add(makeMesh(tracker.geo(new THREE.BoxGeometry(0.11, 0.56, 0.06)), coatMat, [0.21, 0.36, -0.175], [0, 0, 0.12]));
  sk.torso.add(makeMesh(tracker.geo(new THREE.BoxGeometry(0.025, 0.56, 0.065)), lapelTrimMat, [-0.155, 0.36, -0.178], [0, 0, -0.12]));
  sk.torso.add(makeMesh(tracker.geo(new THREE.BoxGeometry(0.025, 0.56, 0.065)), lapelTrimMat, [0.155, 0.36, -0.178], [0, 0, 0.12]));

  // Short Layered Spiky Deep-Jade & Seafoam-Tipped Hair (10 sculpted layers!)
  const jadeHairMat = tracker.mat(new THREE.MeshStandardMaterial({color: '#059669', roughness: 0.48}));
  const seafoamHairMat = tracker.mat(new THREE.MeshStandardMaterial({color: '#34d399', roughness: 0.42}));
  sk.hairPivot.add(
    makeMesh(
      tracker.geo(new THREE.SphereGeometry(0.245, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55)),
      jadeHairMat,
      [0, 0.1, 0.01],
    ),
  );
  const kensaiSpikes: Array<[number, number, number, number, number, number, number, number]> = [
    [0, 0.32, -0.02, -0.1, 0, 0, 0.11, 0.28],
    [-0.14, 0.28, -0.02, -0.08, 0, 0.45, 0.1, 0.26],
    [0.14, 0.28, -0.02, -0.08, 0, -0.45, 0.1, 0.26],
    [-0.22, 0.2, 0.05, 0.18, 0, 0.85, 0.09, 0.23],
    [0.22, 0.2, 0.05, 0.18, 0, -0.85, 0.09, 0.23],
    [0, 0.25, 0.16, 0.58, 0, 0, 0.11, 0.27],
    [-0.12, 0.2, 0.18, 0.65, 0, 0.36, 0.09, 0.24],
    [0.12, 0.2, 0.18, 0.65, 0, -0.36, 0.09, 0.24],
    [-0.08, 0.23, -0.17, -0.62, 0, 0.22, 0.075, 0.21],
    [0.08, 0.23, -0.17, -0.62, 0, -0.22, 0.075, 0.21],
  ];
  kensaiSpikes.forEach((s, idx) => {
    sk.hairPivot.add(
      makeMesh(
        tracker.geo(new THREE.ConeGeometry(s[6], s[7], 7)),
        idx % 3 === 0 ? seafoamHairMat : jadeHairMat,
        [s[0], s[1], s[2]],
        [s[3], s[4], s[5]],
      ),
    );
  });

  // Toggleable Dark Charcoal Forehead Headband (`setHeadband(visible)`) with 2 Top-Hinged Fluttering Back Ribbon Ties!
  const headbandGroup = new THREE.Group();
  headbandGroup.position.set(0, 0.16, 0);
  headbandGroup.visible = false;
  const bandDarkMat = tracker.mat(new THREE.MeshStandardMaterial({color: '#111318', roughness: 0.65}));
  headbandGroup.add(makeMesh(tracker.geo(new THREE.BoxGeometry(0.475, 0.1, 0.455)), bandDarkMat, [0, 0, 0]));

  const kensaiBandTie1 = new THREE.Group();
  kensaiBandTie1.position.set(-0.06, 0, 0.235);
  kensaiBandTie1.rotation.set(-0.4, 0, 0.2);
  kensaiBandTie1.add(makeMesh(tracker.geo(new THREE.BoxGeometry(0.058, 0.36, 0.024)), bandDarkMat, [0, -0.18, 0.01]));
  headbandGroup.add(kensaiBandTie1);

  const kensaiBandTie2 = new THREE.Group();
  kensaiBandTie2.position.set(0.06, 0, 0.235);
  kensaiBandTie2.rotation.set(-0.46, 0, -0.2);
  kensaiBandTie2.add(makeMesh(tracker.geo(new THREE.BoxGeometry(0.058, 0.32, 0.024)), bandDarkMat, [0, -0.16, 0.01]));
  headbandGroup.add(kensaiBandTie2);
  sk.hairPivot.add(headbandGroup);

  // THREE GENUINE CURVED KATANAS:
  // 1) White Pearl-Hilted curved blade (`mouthBlade`) mounted horizontally cleanly in front of jaw/head pivot!
  const mouthBlade = createCurvedKatana(tracker, '#f8fafc', '#fbbf24', '#e2e8f0', '#00ff88');
  mouthBlade.position.set(0.06, -0.11, -0.25);
  mouthBlade.rotation.set(0, 0, Math.PI / 2);
  sk.head.add(mouthBlade);

  // 2) Amethyst & Gold hilted curved blade in his LEFT hand with glowing violet-emerald edge (#A855F7)!
  const leftKatana = createCurvedKatana(tracker, '#4c1d95', '#f59e0b', '#cbd5e1', '#a855f7');
  leftKatana.position.set(0, -0.34, -0.1);
  leftKatana.rotation.set(Math.PI / 2 + 0.14, 0, 0);
  sk.lElbow.add(leftKatana);

  // 3) Dark-Red & Black hilted curved blade in his RIGHT hand with glowing emerald edge (#00FF88)!
  const rightKatana = createCurvedKatana(tracker, '#111827', '#ef4444', '#cbd5e1', '#00ff88');
  rightKatana.position.set(0, -0.02, -0.1);
  rightKatana.rotation.set(Math.PI / 2 + 0.14, 0, 0);
  sk.rFistGroup.add(rightKatana);

  // 3 MATCHING ANGLED LACQUERED HIP SCABBARDS STRAPPED VISIBLY AT HIS RIGHT HIP!
  const scabbardGroup = new THREE.Group();
  scabbardGroup.position.set(0.36, 0.06, 0.04);
  const scabbardSpecs: Array<{color: string; yOff: number; zOff: number; rotX: number}> = [
    {color: '#f8fafc', yOff: 0.06, zOff: -0.03, rotX: 0.38}, // Pearl-ivory scabbard
    {color: '#4c1d95', yOff: 0.0, zOff: 0.0, rotX: 0.46}, // Amethyst scabbard
    {color: '#111827', yOff: -0.06, zOff: 0.03, rotX: 0.54}, // Obsidian-crimson scabbard
  ];
  const capGoldMat = tracker.mat(new THREE.MeshStandardMaterial({color: '#fbbf24', metalness: 0.88, roughness: 0.2}));
  for (const sc of scabbardSpecs) {
    const sMat = tracker.mat(new THREE.MeshStandardMaterial({color: sc.color, roughness: 0.35, metalness: 0.3}));
    const scWrap = new THREE.Group();
    scWrap.position.set(0, sc.yOff, sc.zOff);
    scWrap.rotation.set(Math.PI / 2 + sc.rotX, 0.14, -0.12);
    scWrap.add(makeMesh(tracker.geo(new THREE.BoxGeometry(0.044, 1.15, 0.072)), sMat, [0, 0.28, 0]));
    scWrap.add(makeMesh(tracker.geo(new THREE.BoxGeometry(0.052, 0.08, 0.08)), capGoldMat, [0, -0.3, 0]));
    scWrap.add(makeMesh(tracker.geo(new THREE.BoxGeometry(0.05, 0.08, 0.078)), capGoldMat, [0, 0.85, 0]));
    scabbardGroup.add(scWrap);
  }
  sk.hips.add(scabbardGroup);

  // AWAKENING PHANTOM ARMS (`phantomBladesGroup`, hidden until R Awakening / Finisher 1 -> 9 glowing blades total!)
  const phantomBladesGroup = new THREE.Group();
  phantomBladesGroup.position.set(0, 0.38, 0.16);
  phantomBladesGroup.visible = false;
  const phEmeraldBodyMat = tracker.mat(
    new THREE.MeshBasicMaterial({color: '#00ff88', transparent: true, opacity: 0.32, toneMapped: false}),
  );
  const phVioletBodyMat = tracker.mat(
    new THREE.MeshBasicMaterial({color: '#a855f7', transparent: true, opacity: 0.32, toneMapped: false}),
  );
  const phEmeraldBladeMat = tracker.mat(
    new THREE.MeshBasicMaterial({color: '#6ee7b7', transparent: true, opacity: 0.86, toneMapped: false}),
  );
  const phVioletBladeMat = tracker.mat(
    new THREE.MeshBasicMaterial({color: '#c084fc', transparent: true, opacity: 0.86, toneMapped: false}),
  );
  const phTorsoGeo = tracker.geo(new THREE.CylinderGeometry(0.22, 0.16, 0.56, 8));
  const phHeadGeo = tracker.geo(new THREE.SphereGeometry(0.17, 10, 10));
  const phMouthBladeGeo = tracker.geo(new THREE.BoxGeometry(0.045, 1.44, 0.032));
  const phArmGeo = tracker.geo(new THREE.BoxGeometry(0.11, 0.44, 0.11));
  const phBladeGeo = tracker.geo(new THREE.BoxGeometry(0.045, 1.45, 0.075));
  const phantomSwingArms: THREE.Group[] = [];

  for (const side of [-1, 1]) {
    const fig = new THREE.Group();
    fig.position.set(side * 0.82, 0.14, 0.08);
    fig.rotation.set(0, side * -0.24, side * -0.08);
    fig.add(makeMesh(phTorsoGeo, side < 0 ? phEmeraldBodyMat : phVioletBodyMat, [0, 0, 0], undefined, false));
    fig.add(makeMesh(phHeadGeo, side < 0 ? phEmeraldBodyMat : phVioletBodyMat, [0, 0.44, 0], undefined, false));
    // Phantom mouth blade
    fig.add(makeMesh(phMouthBladeGeo, side < 0 ? phEmeraldBladeMat : phVioletBladeMat, [0, 0.34, -0.18], [0, 0, Math.PI / 2], false));
    for (const armIdx of [-1, 1]) {
      const armPivot = new THREE.Group();
      armPivot.position.set(side * 0.26, armIdx * 0.14, -0.12);
      armPivot.rotation.set(1.22, side * -0.18, side * armIdx * 0.34);
      armPivot.add(makeMesh(phArmGeo, armIdx > 0 ? phEmeraldBodyMat : phVioletBodyMat, [0, -0.22, 0], undefined, false));
      armPivot.add(makeMesh(phBladeGeo, armIdx > 0 ? phEmeraldBladeMat : phVioletBladeMat, [0, -0.96, -0.12], [-0.14, 0, 0], false));
      fig.add(armPivot);
      phantomSwingArms.push(armPivot);
    }
    phantomBladesGroup.add(fig);
  }
  sk.torso.add(phantomBladesGroup);

  return {
    heroId: 'kensai',
    root: sk.root,
    baseHipY: 0.92,
    baseHipsScale: [1, 1, 1],
    hips: sk.hips,
    torso: sk.torso,
    head: sk.head,
    hairPivot: sk.hairPivot,
    lShoulder: sk.lShoulder,
    lElbow: sk.lElbow,
    rShoulder: sk.rShoulder,
    rElbow: sk.rElbow,
    rFistGroup: sk.rFistGroup,
    lHip: sk.lHip,
    lKnee: sk.lKnee,
    rHip: sk.rHip,
    rKnee: sk.rKnee,
    kensaiCoatBack,
    kensaiCoatL,
    kensaiCoatR,
    kensaiBandTie1,
    kensaiBandTie2,
    phantomBladesGroup,
    phantomSwingArms,
    faceMat: sk.faceMat,
    facePack: sk.facePack,
    torsoFrontMat: sk.torsoFrontMat,
    torsoBackMat: sk.torsoBackMat,
    setHeadband: (visible: boolean) => {
      headbandGroup.visible = visible;
    },
    setMouthBlade: (visible: boolean) => {
      mouthBlade.visible = visible;
    },
    setWhiteFlash: (flashing: boolean) => {
      const em = flashing ? '#ffffff' : '#000000';
      const inten = flashing ? 2.4 : 0;
      sk.torsoFrontMat.emissive.set(em);
      sk.torsoFrontMat.emissiveIntensity = inten;
      sk.torsoBackMat.emissive.set(em);
      sk.torsoBackMat.emissiveIntensity = inten;
    },
    dispose: () => tracker.dispose(),
  };
}

export function buildHeroRig(heroId: HeroId): HeroRigHandles {
  switch (heroId) {
    case 'titan':
      return buildTitanZeroRig();
    case 'solaris':
      return buildSolarisRig();
    case 'kaze':
      return buildKazeRig();
    case 'vector':
      return buildVectorRig();
    case 'aether':
      return buildAetherSixRig();
    case 'kensai':
      return buildKensaiRig();
  }
}
