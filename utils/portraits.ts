import type {BossKind, HeroId} from '../types';

const portraitCache = new Map<string, string>();

/**
 * Generates crisp stylized heroic portrait data URLs on HTML Canvas
 * for Hero Select cards and Boss Entrance Banners (100% self-contained, zero network).
 */
export function getHeroPortraitUrl(heroId: HeroId): string {
  const key = `hero-${heroId}`;
  const cached = portraitCache.get(key);
  if (cached) return cached;
  if (typeof document === 'undefined') return '';

  const c = document.createElement('canvas');
  c.width = 200;
  c.height = 200;
  const ctx = c.getContext('2d')!;

  const cfg =
    heroId === 'titan'
      ? {
          bg1: '#0f172a',
          bg2: '#1d4ed8',
          glow: '#fbbf24',
          skin: '#ffe0c2',
          suit: '#2563eb',
          trim: '#f59e0b',
          eye: '#38bdf8',
        }
      : heroId === 'solaris'
        ? {
            bg1: '#1e1b4b',
            bg2: '#4c1d95',
            glow: '#34d399',
            skin: '#ffdec0',
            suit: '#f8fafc',
            trim: '#10b981',
            eye: '#34d399',
          }
        : heroId === 'kaze'
          ? {
              bg1: '#042f2e',
              bg2: '#0f766e',
              glow: '#22d3ee',
              skin: '#ffe0c4',
              suit: '#0d9488',
              trim: '#22d3ee',
              eye: '#06b6d4',
            }
          : heroId === 'vector'
            ? {
                bg1: '#4c0519',
                bg2: '#be123c',
                glow: '#facc15',
                skin: '#ffd7b5',
                suit: '#f43f5e',
                trim: '#facc15',
                eye: '#f59e0b',
              }
            : heroId === 'aether'
              ? {
                  bg1: '#160b34',
                  bg2: '#0e3c6b',
                  glow: '#c084fc',
                  skin: '#f6dcc8',
                  suit: '#1e1b4b',
                  trim: '#38bdf8',
                  eye: '#38bdf8',
                }
              : {
                  bg1: '#022c22',
                  bg2: '#065f46',
                  glow: '#34d399',
                  skin: '#f1caa8',
                  suit: '#064e3b',
                  trim: '#34d399',
                  eye: '#10b981',
                };

  // Dramatic diagonal speed-burst backdrop
  const bg = ctx.createLinearGradient(0, 0, 200, 200);
  bg.addColorStop(0, cfg.bg1);
  bg.addColorStop(1, cfg.bg2);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 200, 200);

  // Radial heroic aura burst behind head
  const rad = ctx.createRadialGradient(100, 108, 12, 100, 108, 92);
  rad.addColorStop(0, cfg.glow);
  rad.addColorStop(0.5, 'rgba(255,255,255,0.12)');
  rad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, 200, 200);

  // Speedlines
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(100 + Math.cos(a) * 52, 100 + Math.sin(a) * 52);
    ctx.lineTo(100 + Math.cos(a) * 125, 100 + Math.sin(a) * 125);
    ctx.stroke();
  }

  // Chunky block shoulders & collar
  ctx.fillStyle = cfg.suit;
  ctx.strokeStyle = '#0b0816';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.roundRect(38, 146, 124, 62, 12);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = cfg.trim;
  ctx.fillRect(76, 148, 48, 16);

  // Chunky rounded block head
  ctx.fillStyle = cfg.skin;
  ctx.beginPath();
  ctx.roundRect(58, 58, 84, 86, 18);
  ctx.fill();
  ctx.stroke();

  if (heroId === 'titan') {
    // Sleek silver hero helm + glowing cyan cyber visor + gold crest
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.roundRect(54, 48, 92, 46, 18);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.roundRect(66, 84, 68, 22, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.moveTo(100, 24);
    ctx.lineTo(114, 62);
    ctx.lineTo(86, 62);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    // Expressive stylized eyes (Kensai features closed scarred left eye + intense right eye!)
    for (const ex of [80, 120]) {
      if (heroId === 'kensai' && ex === 80) {
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(ex - 12, 102);
        ctx.lineTo(ex + 12, 102);
        ctx.stroke();
        ctx.strokeStyle = '#7f1d1d';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(ex, 86);
        ctx.lineTo(ex, 118);
        ctx.stroke();
      } else {
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.ellipse(ex, 102, 12, 10, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = cfg.eye;
        ctx.beginPath();
        ctx.arc(ex, 102, 6.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#090d1a';
        ctx.beginPath();
        ctx.arc(ex, 102, 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(ex - 3, 98, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
      // Eyebrow
      ctx.strokeStyle = '#0b0816';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(ex - 12, 87);
      ctx.lineTo(ex + 12, ex < 100 ? 90 : 84);
      ctx.stroke();
    }

    // Confident heroic grin / smirk
    ctx.strokeStyle = '#1e1018';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(86, 126);
    ctx.quadraticCurveTo(100, 136, 115, 125);
    ctx.stroke();

    if (heroId === 'solaris') {
      // Spiky crystalline silver-indigo hair crown
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.moveTo(52, 72);
      ctx.lineTo(44, 34);
      ctx.lineTo(74, 52);
      ctx.lineTo(100, 18);
      ctx.lineTo(126, 52);
      ctx.lineTo(156, 34);
      ctx.lineTo(148, 72);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (heroId === 'kaze') {
      // Swept indigo spikes + glowing cyan visor goggles
      ctx.fillStyle = '#312e81';
      ctx.beginPath();
      ctx.moveTo(54, 70);
      ctx.lineTo(50, 36);
      ctx.lineTo(80, 52);
      ctx.lineTo(104, 24);
      ctx.lineTo(128, 52);
      ctx.lineTo(152, 38);
      ctx.lineTo(146, 70);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#22d3ee';
      ctx.beginPath();
      ctx.roundRect(62, 62, 76, 18, 5);
      ctx.fill();
      ctx.stroke();
    } else if (heroId === 'vector') {
      // Sculpted gold tech-cap + crimson rim
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.roundRect(52, 42, 96, 34, 14);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#f43f5e';
      ctx.fillRect(54, 62, 92, 12);
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.roundRect(42, 70, 116, 10, 4);
      ctx.fill();
      ctx.stroke();
    } else if (heroId === 'aether') {
      // Layered spiky platinum-silver crystalline hair + translucent indigo prism visor band!
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.moveTo(48, 76);
      ctx.lineTo(38, 36);
      ctx.lineTo(68, 52);
      ctx.lineTo(82, 18);
      ctx.lineTo(104, 46);
      ctx.lineTo(124, 16);
      ctx.lineTo(138, 52);
      ctx.lineTo(164, 38);
      ctx.lineTo(152, 76);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Sleek indigo prismatic eye-visor band with glowing cyan-violet trim
      ctx.fillStyle = '#1e1b4b';
      ctx.beginPath();
      ctx.roundRect(55, 86, 90, 28, 6);
      ctx.fill();
      ctx.stroke();
      const vGrad = ctx.createLinearGradient(58, 96, 142, 104);
      vGrad.addColorStop(0, '#38bdf8');
      vGrad.addColorStop(0.5, '#c084fc');
      vGrad.addColorStop(1, '#38bdf8');
      ctx.fillStyle = vGrad;
      ctx.fillRect(60, 96, 80, 7);
    } else if (heroId === 'kensai') {
      // Short spiky emerald-jade hair + pearl-hilted third katana across jaw!
      ctx.fillStyle = '#10b981';
      ctx.beginPath();
      ctx.moveTo(50, 78);
      ctx.lineTo(44, 48);
      ctx.lineTo(66, 56);
      ctx.lineTo(76, 30);
      ctx.lineTo(96, 50);
      ctx.lineTo(110, 28);
      ctx.lineTo(126, 50);
      ctx.lineTo(148, 38);
      ctx.lineTo(156, 58);
      ctx.lineTo(150, 78);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Stylized pearl-hilted third blade gleaming horizontally
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(138, 121, 34, 8);
      ctx.strokeRect(138, 121, 34, 8);
      ctx.fillStyle = '#34d399';
      ctx.fillRect(18, 122, 56, 6);
    }
  }

  // Crisp comic border frame
  ctx.strokeStyle = cfg.glow;
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, 194, 194);

  const url = c.toDataURL('image/png');
  portraitCache.set(key, url);
  return url;
}

/** Generates crisp procedural stylized Boss Entrance Banner portraits. */
export function getBossPortraitUrl(bossKind: BossKind): string {
  const key = `boss-${bossKind}`;
  const cached = portraitCache.get(key);
  if (cached) return cached;
  if (typeof document === 'undefined') return '';

  const c = document.createElement('canvas');
  c.width = 200;
  c.height = 200;
  const ctx = c.getContext('2d')!;

  const cfg =
    bossKind === 'cyberBruiser'
      ? {bg1: '#18181b', bg2: '#7f1d1d', glow: '#ef4444', armor: '#1f2937', accent: '#ff2442'}
      : bossKind === 'cyberSamurai'
        ? {bg1: '#09090b', bg2: '#991b1b', glow: '#ff2a55', armor: '#991b1b', accent: '#fbbf24'}
        : bossKind === 'titanMech'
          ? {bg1: '#1e1b4b', bg2: '#581c87', glow: '#c084fc', armor: '#475569', accent: '#d946ef'}
          : {bg1: '#05020f', bg2: '#3b0764', glow: '#a855f7', armor: '#0f0a24', accent: '#ffffff'};

  const bg = ctx.createLinearGradient(0, 0, 200, 200);
  bg.addColorStop(0, cfg.bg1);
  bg.addColorStop(1, cfg.bg2);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 200, 200);

  const rad = ctx.createRadialGradient(100, 105, 10, 100, 105, 92);
  rad.addColorStop(0, cfg.glow);
  rad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, 200, 200);

  ctx.strokeStyle = '#05040a';
  ctx.lineWidth = 5;

  // Armored Boss Shoulders
  ctx.fillStyle = cfg.armor;
  ctx.beginPath();
  ctx.roundRect(26, 144, 148, 60, 12);
  ctx.fill();
  ctx.stroke();

  // Boss Blocky Helmet
  ctx.beginPath();
  ctx.roundRect(54, 56, 92, 88, 16);
  ctx.fill();
  ctx.stroke();

  if (bossKind === 'cyberBruiser') {
    ctx.fillStyle = '#ff2442';
    ctx.beginPath();
    ctx.roundRect(66, 88, 68, 22, 5);
    ctx.fill();
    ctx.stroke();
  } else if (bossKind === 'cyberSamurai') {
    // Red oni horns + fierce crimson eyes
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.moveTo(62, 64);
    ctx.lineTo(36, 22);
    ctx.lineTo(80, 56);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(138, 64);
    ctx.lineTo(164, 22);
    ctx.lineTo(120, 56);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ff2a55';
    ctx.fillRect(68, 92, 24, 11);
    ctx.fillRect(108, 92, 24, 11);
  } else if (bossKind === 'titanMech') {
    // Twin shoulder cannon silhouettes + purple visor & core
    ctx.fillStyle = '#334155';
    ctx.fillRect(28, 38, 22, 110);
    ctx.fillRect(150, 38, 22, 110);
    ctx.fillStyle = '#e879f9';
    ctx.beginPath();
    ctx.roundRect(68, 86, 64, 18, 4);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(100, 174, 18, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Cosmic Void Overlord: galaxy speckles + curved horns + glowing white eyes
    for (let i = 0; i < 24; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#e879f9' : '#ffffff';
      ctx.fillRect(60 + ((i * 29) % 80), 62 + ((i * 19) % 76), 2.5, 2.5);
    }
    ctx.fillStyle = '#7e22ce';
    ctx.beginPath();
    ctx.moveTo(64, 60);
    ctx.lineTo(30, 18);
    ctx.lineTo(84, 56);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(136, 60);
    ctx.lineTo(170, 18);
    ctx.lineTo(116, 56);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(80, 96, 11, 6, 0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(120, 96, 11, 6, -0.25, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.strokeStyle = cfg.glow;
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, 194, 194);

  const url = c.toDataURL('image/png');
  portraitCache.set(key, url);
  return url;
}
