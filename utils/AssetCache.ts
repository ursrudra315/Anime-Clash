import * as THREE from 'three';
import {
  createChiseledRockGeometry,
  createFracturedSlabGeometry,
  createJaggedRubbleMoundGeometry,
  createRealisticRockTexturePack,
} from './realisticRocks';

function createSoftFlameWispTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);

  // Outer crimson-orange curling flame aura
  const outer = ctx.createRadialGradient(128, 168, 12, 128, 134, 118);
  outer.addColorStop(0, 'rgba(255, 252, 224, 1)');
  outer.addColorStop(0.28, 'rgba(255, 206, 66, 0.96)');
  outer.addColorStop(0.58, 'rgba(249, 115, 22, 0.84)');
  outer.addColorStop(0.84, 'rgba(220, 38, 38, 0.36)');
  outer.addColorStop(1, 'rgba(127, 29, 29, 0)');

  ctx.fillStyle = outer;
  ctx.beginPath();
  ctx.moveTo(128, 12);
  ctx.bezierCurveTo(192, 68, 224, 136, 196, 198);
  ctx.bezierCurveTo(174, 242, 82, 242, 60, 198);
  ctx.bezierCurveTo(32, 136, 64, 68, 128, 12);
  ctx.closePath();
  ctx.fill();

  // Organic side flame tongues
  ctx.fillStyle = 'rgba(251, 146, 60, 0.65)';
  ctx.beginPath();
  ctx.moveTo(74, 62);
  ctx.quadraticCurveTo(32, 138, 70, 206);
  ctx.quadraticCurveTo(108, 168, 74, 62);
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(182, 66);
  ctx.quadraticCurveTo(224, 142, 186, 208);
  ctx.quadraticCurveTo(148, 168, 182, 66);
  ctx.fill();

  // Blinding white-yellow incandescent inner flame core
  const inner = ctx.createRadialGradient(128, 186, 4, 128, 174, 64);
  inner.addColorStop(0, 'rgba(255, 255, 255, 1)');
  inner.addColorStop(0.48, 'rgba(254, 240, 138, 0.94)');
  inner.addColorStop(1, 'rgba(251, 191, 36, 0)');
  ctx.fillStyle = inner;
  ctx.beginPath();
  ctx.arc(128, 180, 64, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.flipY = true;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createTurbulentCloudPuffTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);

  // Soft multi-lobed organic cloud puff (white tintable so instanceColor colors dark smoke, white steam, or ozone!)
  const lobes: Array<[number, number, number, number]> = [
    [128, 128, 86, 0.56],
    [92, 112, 62, 0.48],
    [164, 116, 58, 0.46],
    [110, 160, 56, 0.44],
    [154, 158, 52, 0.42],
    [128, 88, 50, 0.44],
    [76, 142, 42, 0.34],
    [182, 142, 40, 0.32],
  ];
  for (const [px, py, r, a] of lobes) {
    const gr = ctx.createRadialGradient(px, py, 4, px, py, r);
    gr.addColorStop(0, `rgba(255, 255, 255, ${a})`);
    gr.addColorStop(0.55, `rgba(242, 246, 252, ${a * 0.54})`);
    gr.addColorStop(1, 'rgba(230, 236, 246, 0)');
    ctx.fillStyle = gr;
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.flipY = true;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createSharpEmberSparkTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);

  // Luminous elongated hot ember / molten spark streak
  const gr = ctx.createRadialGradient(128, 128, 2, 128, 128, 118);
  gr.addColorStop(0, 'rgba(255, 255, 255, 1)');
  gr.addColorStop(0.24, 'rgba(255, 244, 196, 0.94)');
  gr.addColorStop(0.56, 'rgba(255, 180, 80, 0.45)');
  gr.addColorStop(1, 'rgba(255, 120, 20, 0)');
  ctx.save();
  ctx.translate(128, 128);
  ctx.scale(0.32, 1.0);
  ctx.fillStyle = gr;
  ctx.beginPath();
  ctx.arc(0, 0, 118, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Sharp white incandescent heart
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.ellipse(128, 128, 12, 54, 0, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.flipY = true;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createShockwaveRingTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);

  // Outer razor-sharp supersonic Mach leading-edge ring + secondary inner compression ripple!
  const gr = ctx.createRadialGradient(128, 128, 36, 128, 128, 126);
  gr.addColorStop(0, 'rgba(255, 255, 255, 0)');
  gr.addColorStop(0.42, 'rgba(255, 255, 255, 0.08)');
  gr.addColorStop(0.56, 'rgba(255, 255, 255, 0.42)');
  gr.addColorStop(0.66, 'rgba(255, 255, 255, 0.12)');
  gr.addColorStop(0.8, 'rgba(255, 255, 255, 0.62)');
  gr.addColorStop(0.91, 'rgba(255, 255, 255, 1)');
  gr.addColorStop(0.96, 'rgba(255, 255, 255, 0.88)');
  gr.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = gr;
  ctx.beginPath();
  ctx.arc(128, 128, 126, 0, Math.PI * 2);
  ctx.fill();

  // Crisp anime radial sonic burst streaks emanating inward from the shock rim
  ctx.save();
  ctx.translate(128, 128);
  for (let i = 0; i < 36; i++) {
    const ang = (i / 36) * Math.PI * 2;
    const innerR = 64 + (i % 3) * 14;
    const outerR = 118 + (i % 2) * 5;
    ctx.strokeStyle = i % 3 === 0 ? 'rgba(255,255,255,0.52)' : 'rgba(255,255,255,0.24)';
    ctx.lineWidth = i % 3 === 0 ? 2.2 : 1.1;
    ctx.beginPath();
    ctx.moveTo(Math.cos(ang) * innerR, Math.sin(ang) * innerR);
    ctx.lineTo(Math.cos(ang) * outerR, Math.sin(ang) * outerR);
    ctx.stroke();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.flipY = true;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createMachConeTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);

  // Bright leading Mach rim at top feathering into translucent vapor streaks behind it!
  const gr = ctx.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, 'rgba(255, 255, 255, 0)');
  gr.addColorStop(0.12, 'rgba(255, 255, 255, 1)');
  gr.addColorStop(0.28, 'rgba(255, 255, 255, 0.72)');
  gr.addColorStop(0.68, 'rgba(235, 248, 255, 0.24)');
  gr.addColorStop(1, 'rgba(220, 240, 255, 0)');
  ctx.fillStyle = gr;
  ctx.fillRect(0, 0, 256, 256);

  // Fine high-speed longitudinal air-pressure vapor lines
  for (let x = 0; x < 256; x += 14) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.fillRect(x, 18, 4, 175 + ((x * 13) % 55));
  }

  const tex = new THREE.CanvasTexture(c);
  tex.flipY = true;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createStarLensFlareTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);

  const glow = ctx.createRadialGradient(128, 128, 4, 128, 128, 118);
  glow.addColorStop(0, 'rgba(255, 255, 255, 1)');
  glow.addColorStop(0.24, 'rgba(255, 255, 255, 0.85)');
  glow.addColorStop(0.55, 'rgba(255, 255, 255, 0.28)');
  glow.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 256, 256);

  // Crisp 8-ray additive star lens-flare spikes
  ctx.save();
  ctx.translate(128, 128);
  for (let i = 0; i < 4; i++) {
    ctx.save();
    ctx.rotate((i * Math.PI) / 4);
    const len = i < 2 ? 124 : 84;
    const w = i < 2 ? 9 : 5;
    const sg = ctx.createLinearGradient(-len, 0, len, 0);
    sg.addColorStop(0, 'rgba(255,255,255,0)');
    sg.addColorStop(0.46, 'rgba(255,255,255,0.92)');
    sg.addColorStop(0.5, 'rgba(255,255,255,1)');
    sg.addColorStop(0.54, 'rgba(255,255,255,0.92)');
    sg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = sg;
    ctx.fillRect(-len, -w * 0.5, len * 2, w);
    ctx.restore();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.flipY = true;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createBeamNoiseTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#202020';
  ctx.fillRect(0, 0, 256, 256);

  // High-speed longitudinal plasma filaments (seamless tiling along U and V)
  for (let i = 0; i < 42; i++) {
    const x = (i * 37) % 256;
    const w = 4 + (i % 5) * 3;
    const gr = ctx.createLinearGradient(0, 0, 0, 256);
    const phase = (i % 4) * 0.25;
    gr.addColorStop(0, 'rgba(255,255,255,0.12)');
    gr.addColorStop((phase + 0.18) % 1, 'rgba(255,255,255,0.95)');
    gr.addColorStop((phase + 0.42) % 1, 'rgba(255,255,255,0.25)');
    gr.addColorStop(1, 'rgba(255,255,255,0.12)');
    ctx.fillStyle = gr;
    ctx.fillRect(x, 0, w, 256);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createBeamSheathShaderMaterial(
  noiseTex: THREE.CanvasTexture,
  hexColor: string,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: {value: 0},
      uColor: {value: new THREE.Color(hexColor)},
      uNoiseTex: {value: noiseTex},
      uOpacity: {value: 0.82},
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormalDir;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormalDir = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uColor;
      uniform sampler2D uNoiseTex;
      uniform float uOpacity;
      varying vec2 vUv;
      varying vec3 vNormalDir;
      varying vec3 vViewDir;
      void main() {
        vec2 uv1 = vec2(vUv.x * 2.0 + uTime * 0.6, vUv.y * 3.5 - uTime * 7.8);
        vec2 uv2 = vec2(vUv.x * 3.0 - uTime * 0.9, vUv.y * 2.2 - uTime * 5.2);
        float n1 = texture2D(uNoiseTex, uv1).r;
        float n2 = texture2D(uNoiseTex, uv2).r;
        float streak = clamp(n1 * 0.65 + n2 * 0.55, 0.0, 1.0);
        float fresnel = pow(1.0 - abs(dot(normalize(vNormalDir), normalize(vViewDir))), 1.35);
        float endFade = smoothstep(0.0, 0.04, vUv.y) * smoothstep(1.0, 0.95, vUv.y);
        vec3 col = mix(uColor, vec3(1.0), streak * 0.52 + fresnel * 0.28);
        float alpha = (0.34 + streak * 0.58 + fresnel * 0.3) * endFade * uOpacity;
        gl_FragColor = vec4(col * 1.45, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
}

/**
 * Shared Global AssetCache:
 * Pre-allocates reusable primitive geometries, procedural elemental CanvasTextures,
 * pooled UV-scrolling plasma beam ShaderMaterials, scratch math objects, and shared materials
 * ONCE at startup so attack functions and useFrame loops perform ZERO runtime GPU/GC allocations.
 */
class SharedAssetCache {
  // Reusable unit primitive geometries (scale via mesh.scale / InstancedMesh matrix)
  public readonly unitBox = new THREE.BoxGeometry(1, 1, 1);
  public readonly unitSphere = new THREE.SphereGeometry(1, 12, 10);
  public readonly unitCylinder = new THREE.CylinderGeometry(1, 1, 1, 10);
  public readonly unitOpenCylinder = new THREE.CylinderGeometry(1, 1, 1, 16, 1, true);
  public readonly unitPlane = new THREE.PlaneGeometry(1, 1);
  public readonly unitDodeca = new THREE.DodecahedronGeometry(0.5, 0);
  public readonly unitIcosa = new THREE.IcosahedronGeometry(0.74, 1);
  public readonly chiseledRockGeo = createChiseledRockGeometry(17, 0.56, 1);
  public readonly fracturedSlabGeo = createFracturedSlabGeometry(41);
  public readonly jaggedRubbleMoundGeo = createJaggedRubbleMoundGeometry(73);
  public readonly unitRing = new THREE.RingGeometry(0.76, 1.0, 24);
  public readonly contactShadowGeo = new THREE.CircleGeometry(1.0, 16);

  // Pre-generated Procedural Elemental VFX & PBR Rock CanvasTextures (created ONCE at startup!)
  public readonly rockTextures = createRealisticRockTexturePack();
  public readonly flameWispTex = createSoftFlameWispTexture();
  public readonly cloudPuffTex = createTurbulentCloudPuffTexture();
  public readonly emberSparkTex = createSharpEmberSparkTexture();
  public readonly shockwaveRingTex = createShockwaveRingTexture();
  public readonly machConeTex = createMachConeTexture();
  public readonly lensFlareTex = createStarLensFlareTexture();
  public readonly beamNoiseTex = createBeamNoiseTexture();

  // Pre-allocated Pooled UV-Scrolling Volumetric Plasma Beam ShaderMaterials (zero runtime allocations!)
  public readonly heroBeamSheathMat = createBeamSheathShaderMaterial(this.beamNoiseTex, '#38bdf8');
  public readonly titanBeamSheathMat = createBeamSheathShaderMaterial(this.beamNoiseTex, '#b026ff');
  public readonly titanSweepSheathMat = createBeamSheathShaderMaterial(this.beamNoiseTex, '#d946ef');

  // Reusable shared materials
  public readonly contactShadowMat = new THREE.MeshBasicMaterial({
    color: '#04060b',
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
  });

  // Reusable scratch math objects (NEVER allocate inside useFrame!)
  public readonly vecA = new THREE.Vector3();
  public readonly vecB = new THREE.Vector3();
  public readonly vecC = new THREE.Vector3();
  public readonly upVec = new THREE.Vector3(0, 1, 0);
  public readonly mat4 = new THREE.Matrix4();
  public readonly quat = new THREE.Quaternion();
  public readonly color = new THREE.Color();
  public readonly dummy = new THREE.Object3D();
}

export const AssetCache = new SharedAssetCache();
