import type {BossKind, HeroId} from '../types';

const portraitCache = new Map<string, string>();

/**
 * Generates crisp anime cel-shaded portrait data URLs on HTML Canvas
 * matching each hero's exact 3D model (Saitama, Goku, Naruto, Luffy, Gojo, Zoro)
 * and Boss Entrance Banners (100% self-contained, zero network 404s).
 */
export function getHeroPortraitUrl(heroId: HeroId): string {
  const key = `hero-v2-${heroId}`;
  const cached = portraitCache.get(key);
  if (cached) return cached;
  if (typeof document === 'undefined') return '';

  const c = document.createElement('canvas');
  c.width = 240;
  c.height = 240;
  const ctx = c.getContext('2d')!;
  ctx.scale(1.2, 1.2); // Draw in crisp 200x200 logical space at 240px resolution

  const cfg =
    heroId === 'titan'
      ? {
          // SAITAMA
          bg1: '#7f1d1d',
          bg2: '#eab308',
          glow: '#facc15',
          skin: '#ffe0c2',
          suit: '#facc15',
          trim: '#ffffff',
          eye: '#1e293b',
        }
      : heroId === 'solaris'
        ? {
            // GOKU
            bg1: '#1e3a8a',
            bg2: '#ea580c',
            glow: '#f97316',
            skin: '#ffdec0',
            suit: '#f97316',
            trim: '#1d4ed8',
            eye: '#111827',
          }
        : heroId === 'kaze'
          ? {
              // NARUTO
              bg1: '#0f172a',
              bg2: '#ea580c',
              glow: '#fb923c',
              skin: '#ffe0c4',
              suit: '#f97316',
              trim: '#161820',
              eye: '#0ea5e9',
            }
          : heroId === 'vector'
            ? {
                // LUFFY
                bg1: '#7f1d1d',
                bg2: '#dc2626',
                glow: '#facc15',
                skin: '#f2c59f',
                suit: '#dc2626',
                trim: '#facc15',
                eye: '#1c1917',
              }
            : heroId === 'aether'
              ? {
                  // GOJO
                  bg1: '#0f172a',
                  bg2: '#4c1d95',
                  glow: '#38bdf8',
                  skin: '#f8e2cf',
                  suit: '#111827',
                  trim: '#1e293b',
                  eye: '#38bdf8',
                }
              : {
                  // ZORO
                  bg1: '#022c22',
                  bg2: '#15803d',
                  glow: '#22c55e',
                  skin: '#f1caa8',
                  suit: '#064e3b',
                  trim: '#16a34a',
                  eye: '#166534',
                };

  // Dramatic diagonal anime backdrop
  const bg = ctx.createLinearGradient(0, 0, 200, 200);
  bg.addColorStop(0, cfg.bg1);
  bg.addColorStop(1, cfg.bg2);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 200, 200);

  // Radial aura burst behind head
  const rad = ctx.createRadialGradient(100, 108, 10, 100, 108, 96);
  rad.addColorStop(0, cfg.glow);
  rad.addColorStop(0.45, 'rgba(255,255,255,0.16)');
  rad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, 200, 200);

  // Crisp anime speedlines
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(100 + Math.cos(a) * 52, 100 + Math.sin(a) * 52);
    ctx.lineTo(100 + Math.cos(a) * 128, 100 + Math.sin(a) * 128);
    ctx.stroke();
  }

  // Shoulders & outfit collar
  ctx.fillStyle = cfg.suit;
  ctx.strokeStyle = '#09090b';
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.roundRect(36, 146, 128, 62, 12);
  ctx.fill();
  ctx.stroke();

  if (heroId === 'titan') {
    // Saitama: White flowing cape behind shoulders + white V-collar + dark cape clasps
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(28, 152);
    ctx.lineTo(54, 144);
    ctx.lineTo(44, 204);
    ctx.lineTo(22, 204);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(172, 152);
    ctx.lineTo(146, 144);
    ctx.lineTo(156, 204);
    ctx.lineTo(178, 204);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // White V-collar
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(74, 146);
    ctx.lineTo(100, 178);
    ctx.lineTo(126, 146);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Black clasps
    ctx.fillStyle = '#111827';
    ctx.beginPath();
    ctx.arc(62, 160, 7, 0, Math.PI * 2);
    ctx.arc(138, 160, 7, 0, Math.PI * 2);
    ctx.fill();
  } else if (heroId === 'solaris') {
    // Goku: Royal blue undershirt V-neck
    ctx.fillStyle = '#1d4ed8';
    ctx.beginPath();
    ctx.moveTo(72, 146);
    ctx.lineTo(100, 184);
    ctx.lineTo(128, 146);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (heroId === 'kaze') {
    // Naruto: Matte black upper jacket yoke + crisp white zipper
    ctx.fillStyle = '#161820';
    ctx.beginPath();
    ctx.roundRect(38, 146, 124, 26, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(96, 146, 8, 56);
  } else if (heroId === 'vector') {
    // Luffy: Open red vest revealing chest + yellow straw hat cord
    ctx.fillStyle = cfg.skin;
    ctx.fillRect(82, 148, 36, 54);
    ctx.strokeRect(82, 148, 36, 54);
  } else if (heroId === 'aether') {
    // Gojo: High-collar dark Jujutsu uniform
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.roundRect(70, 134, 60, 30, 6);
    ctx.fill();
    ctx.stroke();
  } else {
    // Zoro: Open dark green coat lapels
    ctx.fillStyle = '#111827';
    ctx.beginPath();
    ctx.moveTo(78, 146);
    ctx.lineTo(100, 192);
    ctx.lineTo(122, 146);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Stylized Anime Head
  ctx.fillStyle = cfg.skin;
  ctx.strokeStyle = '#09090b';
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  if (heroId === 'titan') {
    // Smooth iconic oval/rounded bald head for Saitama!
    ctx.roundRect(58, 48, 84, 98, 38);
  } else {
    ctx.roundRect(58, 58, 84, 88, 22);
  }
  ctx.fill();
  ctx.stroke();

  if (heroId === 'titan') {
    // Saitama: Crisp shiny bald dome specular highlight + classic deadpan/sharp eyes!
    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.beginPath();
    ctx.ellipse(84, 68, 14, 7, -0.42, 0, Math.PI * 2);
    ctx.fill();
    for (const ex of [82, 118]) {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(ex, 102, 11, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#111827';
      ctx.lineWidth = 2.6;
      ctx.stroke();
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(ex, 102, 3.6, 0, Math.PI * 2);
      ctx.fill();
      // Calm deadpan brows
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(ex - 11, 88);
      ctx.lineTo(ex + 11, 88);
      ctx.stroke();
    }
    // Classic deadpan mouth
    ctx.strokeStyle = '#1e1018';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(90, 126);
    ctx.lineTo(110, 126);
    ctx.stroke();
  } else {
    // Expressive stylized eyes for Goku, Naruto, Luffy, Gojo (under blindfold), Zoro
    if (heroId !== 'aether') {
      for (const ex of [80, 120]) {
        if (heroId === 'kensai' && ex === 80) {
          // Zoro scarred closed left eye
          ctx.strokeStyle = '#1e293b';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.moveTo(ex - 12, 102);
          ctx.lineTo(ex + 12, 102);
          ctx.stroke();
          ctx.strokeStyle = '#7f1d1d';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.moveTo(ex, 84);
          ctx.lineTo(ex, 120);
          ctx.stroke();
        } else {
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.ellipse(ex, 102, 12, 9.5, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = cfg.eye;
          ctx.beginPath();
          ctx.arc(ex, 102, 6.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#090d1a';
          ctx.beginPath();
          ctx.arc(ex, 102, 3.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(ex - 2.8, 98.5, 2.3, 0, Math.PI * 2);
          ctx.fill();
        }
        // Eyebrow
        ctx.strokeStyle = heroId === 'kaze' ? '#ca8a04' : '#09090b';
        ctx.lineWidth = 3.8;
        ctx.beginPath();
        ctx.moveTo(ex - 12, 87);
        ctx.lineTo(ex + 12, ex < 100 ? 90 : 84);
        ctx.stroke();
      }
    }

    // Hero-specific cheek marks & mouth
    if (heroId === 'kaze') {
      // Naruto's 3 signature whiskers on each cheek
      ctx.strokeStyle = '#472814';
      ctx.lineWidth = 2.2;
      for (const wy of [112, 118, 124]) {
        ctx.beginPath();
        ctx.moveTo(64, wy);
        ctx.lineTo(78, wy + 1);
        ctx.moveTo(136, wy);
        ctx.lineTo(122, wy + 1);
        ctx.stroke();
      }
    } else if (heroId === 'vector') {
      // Luffy's iconic stitched scar under left eye
      ctx.strokeStyle = '#7f1d1d';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(111, 116);
      ctx.quadraticCurveTo(120, 119, 129, 115);
      ctx.stroke();
      for (const sx of [116, 123]) {
        ctx.beginPath();
        ctx.moveTo(sx, 114);
        ctx.lineTo(sx, 120);
        ctx.stroke();
      }
    }

    // Mouth
    if (heroId === 'vector') {
      // Luffy big fearless white toothy grin
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#09090b';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(80, 123);
      ctx.quadraticCurveTo(100, 140, 120, 123);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.strokeStyle = '#1e1018';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(86, 126);
      ctx.quadraticCurveTo(100, 134, 115, 124);
      ctx.stroke();
    }

    // Hair & Headgear matching exact 3D hero models
    ctx.strokeStyle = '#09090b';
    ctx.lineWidth = 4;

    if (heroId === 'solaris') {
      // GOKU: Iconic jet-black wild asymmetrical Saiyan spiky hair!
      ctx.fillStyle = '#11131a';
      ctx.beginPath();
      ctx.moveTo(52, 76);
      ctx.lineTo(28, 56);
      ctx.lineTo(54, 52);
      ctx.lineTo(36, 26);
      ctx.lineTo(74, 44);
      ctx.lineTo(100, 14);
      ctx.lineTo(122, 42);
      ctx.lineTo(164, 24);
      ctx.lineTo(146, 52);
      ctx.lineTo(174, 56);
      ctx.lineTo(148, 76);
      ctx.lineTo(132, 66);
      ctx.lineTo(116, 80);
      ctx.lineTo(100, 62);
      ctx.lineTo(84, 80);
      ctx.lineTo(68, 66);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (heroId === 'kaze') {
      // NARUTO: Bright spiky golden-blonde hair + iconic forehead protector headband!
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.moveTo(50, 74);
      ctx.lineTo(38, 42);
      ctx.lineTo(66, 50);
      ctx.lineTo(76, 18);
      ctx.lineTo(98, 42);
      ctx.lineTo(116, 16);
      ctx.lineTo(132, 46);
      ctx.lineTo(162, 38);
      ctx.lineTo(150, 74);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Navy headband + silver metal plate
      ctx.fillStyle = '#18223a';
      ctx.beginPath();
      ctx.roundRect(54, 62, 92, 18, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#cbd5e1';
      ctx.beginPath();
      ctx.roundRect(72, 64, 56, 14, 3);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(100, 71, 4, 0, Math.PI * 1.5);
      ctx.stroke();
    } else if (heroId === 'vector') {
      // LUFFY: Messy black bangs + iconic golden Straw Hat with vivid red band!
      ctx.fillStyle = '#11131a';
      ctx.beginPath();
      ctx.moveTo(56, 76);
      ctx.lineTo(66, 90);
      ctx.lineTo(78, 74);
      ctx.lineTo(92, 88);
      ctx.lineTo(106, 74);
      ctx.lineTo(120, 89);
      ctx.lineTo(134, 74);
      ctx.lineTo(144, 86);
      ctx.lineTo(144, 64);
      ctx.lineTo(56, 64);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Straw hat crown
      ctx.fillStyle = '#eab308';
      ctx.beginPath();
      ctx.arc(100, 62, 44, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Vivid crimson red ribbon band
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(56, 52, 88, 12);
      ctx.strokeRect(56, 52, 88, 12);
      // Wide straw hat brim
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.ellipse(100, 66, 66, 11, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (heroId === 'aether') {
      // GOJO: Snowy-white swept-up spiky hair + sleek matte-black fabric blindfold!
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.moveTo(48, 80);
      ctx.lineTo(36, 38);
      ctx.lineTo(64, 52);
      ctx.lineTo(78, 16);
      ctx.lineTo(100, 44);
      ctx.lineTo(122, 14);
      ctx.lineTo(138, 50);
      ctx.lineTo(164, 36);
      ctx.lineTo(152, 80);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Sleek matte-black blindfold across eyes
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.roundRect(54, 84, 92, 26, 5);
      ctx.fill();
      ctx.stroke();
      // Subtle sapphire Six-Eyes aura glint peeking at edge
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(62, 97);
      ctx.lineTo(138, 97);
      ctx.stroke();
    } else if (heroId === 'kensai') {
      // ZORO: Short spiky moss-green hair + white-hilted Wado Ichimonji across jaw!
      ctx.fillStyle = '#15803d';
      ctx.beginPath();
      ctx.moveTo(50, 78);
      ctx.lineTo(44, 48);
      ctx.lineTo(66, 56);
      ctx.lineTo(76, 28);
      ctx.lineTo(96, 48);
      ctx.lineTo(110, 26);
      ctx.lineTo(126, 48);
      ctx.lineTo(148, 38);
      ctx.lineTo(156, 58);
      ctx.lineTo(150, 78);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // White-hilted katana across mouth
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(136, 121, 36, 8);
      ctx.strokeRect(136, 121, 36, 8);
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(18, 122, 56, 6);
      ctx.strokeRect(18, 122, 56, 6);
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
          : bossKind === 'stormPhantom'
            ? {bg1: '#082f49', bg2: '#155e75', glow: '#22d3ee', armor: '#0f172a', accent: '#67e8f9'}
            : bossKind === 'magmaBerserker'
              ? {bg1: '#1c1917', bg2: '#9a3412', glow: '#f97316', armor: '#292524', accent: '#fde047'}
              : bossKind === 'frostSovereign'
                ? {bg1: '#0c2340', bg2: '#0369a1', glow: '#38bdf8', armor: '#1e3a5f', accent: '#e0f2fe'}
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
  } else if (bossKind === 'stormPhantom') {
    // Swept electric cyan lightning ear-fins & V-visor
    ctx.fillStyle = '#22d3ee';
    ctx.beginPath();
    ctx.moveTo(56, 74);
    ctx.lineTo(24, 30);
    ctx.lineTo(70, 58);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(144, 74);
    ctx.lineTo(176, 30);
    ctx.lineTo(130, 58);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#67e8f9';
    ctx.beginPath();
    ctx.moveTo(64, 86);
    ctx.lineTo(100, 106);
    ctx.lineTo(136, 86);
    ctx.lineTo(136, 102);
    ctx.lineTo(100, 118);
    ctx.lineTo(64, 102);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (bossKind === 'magmaBerserker') {
    // Curved obsidian volcanic demon horns + glowing molten eyes & chest furnace
    ctx.fillStyle = '#1c1917';
    ctx.beginPath();
    ctx.moveTo(60, 62);
    ctx.lineTo(28, 20);
    ctx.lineTo(78, 56);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(140, 62);
    ctx.lineTo(172, 20);
    ctx.lineTo(122, 56);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fde047';
    ctx.fillRect(66, 90, 26, 12);
    ctx.fillRect(108, 90, 26, 12);
    ctx.fillStyle = '#f97316';
    ctx.beginPath();
    ctx.arc(100, 174, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (bossKind === 'frostSovereign') {
    // Ice-crystal crown spires + piercing glacial eyes
    ctx.fillStyle = '#bae6fd';
    const crownPts = [
      [64, 58, 54, 24, 78, 56],
      [86, 56, 100, 14, 114, 56],
      [122, 56, 146, 24, 136, 58],
    ];
    for (const [x1, y1, tx, ty, x2, y2] of crownPts) {
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(tx, ty);
      ctx.lineTo(x2, y2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.fillStyle = '#e0f2fe';
    ctx.beginPath();
    ctx.ellipse(78, 96, 13, 6, 0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(122, 96, 13, 6, -0.15, 0, Math.PI * 2);
    ctx.fill();
  } else {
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
