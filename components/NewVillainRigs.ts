import * as THREE from 'three';

export interface VoltusRig {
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
  teslaWingsGroup: THREE.Group;
  lCoilRing: THREE.Mesh;
  rCoilRing: THREE.Mesh;
  lClawGroup: THREE.Group;
  rClawGroup: THREE.Group;
  armorMat: THREE.MeshStandardMaterial;
  emissiveMat: THREE.MeshStandardMaterial;
  dispose: () => void;
}

export interface IgnisRig {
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
  hammerGroup: THREE.Group;
  chestFurnace: THREE.Mesh;
  ventGlowL: THREE.Mesh;
  ventGlowR: THREE.Mesh;
  armorMat: THREE.MeshStandardMaterial;
  magmaMat: THREE.MeshStandardMaterial;
  dispose: () => void;
}

export interface KryosRig {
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
  crownGroup: THREE.Group;
  spearHaloGroup: THREE.Group;
  scepterCore: THREE.Mesh;
  capeSeg1: THREE.Group;
  capeSeg2: THREE.Group;
  capeSeg3: THREE.Group;
  levitationRingGroup: THREE.Group;
  armorMat: THREE.MeshStandardMaterial;
  iceMat: THREE.MeshStandardMaterial;
  dispose: () => void;
}

function createVillainSurfaceTexture(
  variant: 'storm' | 'magma' | 'frost',
): {map: THREE.CanvasTexture; bump: THREE.CanvasTexture} {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  const cb = document.createElement('canvas');
  cb.width = 256;
  cb.height = 256;
  const bCtx = cb.getContext('2d')!;

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, 256, 256);

  if (variant === 'storm') {
    const gr = ctx.createLinearGradient(0, 0, 256, 256);
    gr.addColorStop(0, '#0f172a');
    gr.addColorStop(0.5, '#1e293b');
    gr.addColorStop(1, '#0c1e35');
    ctx.fillStyle = gr;
    ctx.fillRect(0, 0, 256, 256);

    // Carbon-hex weave & high-voltage cyan circuit veins
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
    ctx.lineWidth = 1.5;
    for (let y = 0; y < 256; y += 18) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(256, y);
      ctx.stroke();
    }
    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 2.5;
    bCtx.strokeStyle = '#d4d4d4';
    bCtx.lineWidth = 3;
    for (let i = 0; i < 6; i++) {
      const y0 = 24 + i * 40;
      ctx.beginPath();
      ctx.moveTo(0, y0);
      ctx.lineTo(74, y0);
      ctx.lineTo(106, y0 + 18);
      ctx.lineTo(192, y0 + 18);
      ctx.lineTo(222, y0);
      ctx.lineTo(256, y0);
      ctx.stroke();

      bCtx.beginPath();
      bCtx.moveTo(0, y0);
      bCtx.lineTo(74, y0);
      bCtx.lineTo(106, y0 + 18);
      bCtx.lineTo(192, y0 + 18);
      bCtx.stroke();
    }
  } else if (variant === 'magma') {
    // Charred basalt-obsidian plates with glowing magma veins
    ctx.fillStyle = '#181414';
    ctx.fillRect(0, 0, 256, 256);

    for (let i = 0; i < 24; i++) {
      const px = (i * 53) % 256;
      const py = (i * 89) % 256;
      ctx.fillStyle = i % 2 === 0 ? '#231c1c' : '#120e0e';
      ctx.fillRect(px, py, 36, 28);
      bCtx.fillStyle = i % 2 === 0 ? '#a8a8a8' : '#585858';
      bCtx.fillRect(px, py, 36, 28);
    }

    // Molten orange-gold tectonic fissures
    ctx.strokeStyle = '#f97316';
    ctx.lineWidth = 4;
    bCtx.strokeStyle = '#202020';
    bCtx.lineWidth = 5;
    for (let i = 0; i < 8; i++) {
      const x0 = 16 + i * 32;
      ctx.beginPath();
      ctx.moveTo(x0, 0);
      ctx.lineTo(x0 + 14, 72);
      ctx.lineTo(x0 - 12, 152);
      ctx.lineTo(x0 + 10, 256);
      ctx.stroke();

      bCtx.beginPath();
      bCtx.moveTo(x0, 0);
      bCtx.lineTo(x0 + 14, 72);
      bCtx.lineTo(x0 - 12, 152);
      bCtx.lineTo(x0 + 10, 256);
      bCtx.stroke();
    }
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 8; i++) {
      const x0 = 16 + i * 32;
      ctx.beginPath();
      ctx.moveTo(x0, 0);
      ctx.lineTo(x0 + 14, 72);
      ctx.lineTo(x0 - 12, 152);
      ctx.lineTo(x0 + 10, 256);
      ctx.stroke();
    }
  } else {
    // Faceted glacial sapphire-silver armor plates
    const gr = ctx.createLinearGradient(0, 0, 256, 256);
    gr.addColorStop(0, '#0f2942');
    gr.addColorStop(0.5, '#1e4b73');
    gr.addColorStop(1, '#0c1f36');
    ctx.fillStyle = gr;
    ctx.fillRect(0, 0, 256, 256);

    for (let i = 0; i < 16; i++) {
      const x = (i * 67) % 220;
      const y = (i * 43) % 220;
      ctx.fillStyle =
        i % 3 === 0 ? 'rgba(186, 230, 253, 0.22)' : 'rgba(56, 189, 248, 0.14)';
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 42, y + 18);
      ctx.lineTo(x + 16, y + 52);
      ctx.closePath();
      ctx.fill();

      bCtx.fillStyle = i % 2 === 0 ? '#b8b8b8' : '#666666';
      bCtx.beginPath();
      bCtx.moveTo(x, y);
      bCtx.lineTo(x + 42, y + 18);
      bCtx.lineTo(x + 16, y + 52);
      bCtx.closePath();
      bCtx.fill();
    }
    ctx.strokeStyle = '#bae6fd';
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 5; i++) {
      const y = 32 + i * 48;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(128, y + 14);
      ctx.lineTo(256, y);
      ctx.stroke();
    }
  }

  const map = new THREE.CanvasTexture(c);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  const bump = new THREE.CanvasTexture(cb);
  bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
  return {map, bump};
}

function makeDisposalTracker() {
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const texs: THREE.Texture[] = [];
  return {
    geo<T extends THREE.BufferGeometry>(g: T): T {
      geos.push(g);
      return g;
    },
    mat<T extends THREE.Material>(m: T): T {
      mats.push(m);
      return m;
    },
    tex<T extends THREE.Texture>(t: T): T {
      texs.push(t);
      return t;
    },
    dispose() {
      for (const g of geos) g.dispose();
      for (const m of mats) m.dispose();
      for (const t of texs) t.dispose();
    },
  };
}

/**
 * Builds VOLTUS (Storm Phantom) — sleek dark-cobalt storm exo-suit,
 * floating Tesla wing-pylons, razor lightning visor, and twin high-voltage plasma claws.
 * Grounded cleanly at y = 0, facing -Z.
 */
export function buildVoltusRig(): VoltusRig {
  const track = makeDisposalTracker();
  const {map, bump} = createVillainSurfaceTexture('storm');
  track.tex(map);
  track.tex(bump);

  const armorMat = track.mat(
    new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      map,
      bumpMap: bump,
      bumpScale: 0.035,
      metalness: 0.72,
      roughness: 0.28,
      emissive: '#083344',
      emissiveIntensity: 0.3,
    }),
  );
  const darkJointMat = track.mat(
    new THREE.MeshStandardMaterial({
      color: '#0f172a',
      metalness: 0.5,
      roughness: 0.45,
    }),
  );
  const emissiveMat = track.mat(
    new THREE.MeshStandardMaterial({
      color: '#67e8f9',
      emissive: '#06b6d4',
      emissiveIntensity: 2.2,
      roughness: 0.15,
      metalness: 0.2,
      toneMapped: false,
    }),
  );
  const copperMat = track.mat(
    new THREE.MeshStandardMaterial({
      color: '#d97706',
      metalness: 0.85,
      roughness: 0.25,
    }),
  );

  const root = new THREE.Group();
  const hips = new THREE.Group();
  hips.position.set(0, 0.96, 0);
  root.add(hips);

  // Pelvis
  const pelvis = new THREE.Mesh(
    track.geo(new THREE.CylinderGeometry(0.22, 0.18, 0.2, 8)),
    armorMat,
  );
  hips.add(pelvis);

  // Torso
  const torso = new THREE.Group();
  torso.position.set(0, 0.1, 0);
  hips.add(torso);

  const abdomen = new THREE.Mesh(
    track.geo(new THREE.CylinderGeometry(0.24, 0.19, 0.3, 8)),
    darkJointMat,
  );
  abdomen.position.y = 0.16;
  torso.add(abdomen);

  const chest = new THREE.Mesh(
    track.geo(new THREE.BoxGeometry(0.58, 0.44, 0.34)),
    armorMat,
  );
  chest.position.y = 0.48;
  torso.add(chest);

  // Glowing Tesla Reactor Core on chest
  const chestCore = new THREE.Mesh(
    track.geo(new THREE.OctahedronGeometry(0.12, 0)),
    emissiveMat,
  );
  chestCore.position.set(0, 0.5, -0.19);
  chestCore.scale.set(1.15, 0.85, 0.6);
  torso.add(chestCore);

  // Swept collar armor
  const collar = new THREE.Mesh(
    track.geo(new THREE.TorusGeometry(0.22, 0.045, 6, 12, Math.PI * 1.4)),
    armorMat,
  );
  collar.position.set(0, 0.72, 0.02);
  collar.rotation.set(Math.PI / 2 - 0.25, 0, Math.PI * 0.8);
  torso.add(collar);

  // Floating Twin Tesla Coil Wing-Pylons behind back
  const teslaWingsGroup = new THREE.Group();
  teslaWingsGroup.position.set(0, 0.62, 0.28);
  torso.add(teslaWingsGroup);

  const pylonGeo = track.geo(new THREE.CylinderGeometry(0.055, 0.08, 0.92, 8));
  const ringGeo = track.geo(new THREE.TorusGeometry(0.14, 0.024, 6, 14));
  const tipGeo = track.geo(new THREE.OctahedronGeometry(0.095, 0));

  const lWing = new THREE.Group();
  lWing.position.set(-0.42, 0.18, 0.08);
  lWing.rotation.z = 0.48;
  lWing.rotation.x = 0.18;
  lWing.add(new THREE.Mesh(pylonGeo, armorMat));
  const lCoilRing = new THREE.Mesh(ringGeo, copperMat);
  lCoilRing.position.y = 0.24;
  lCoilRing.rotation.x = Math.PI / 2;
  lWing.add(lCoilRing);
  const lTip = new THREE.Mesh(tipGeo, emissiveMat);
  lTip.position.y = 0.52;
  lWing.add(lTip);
  teslaWingsGroup.add(lWing);

  const rWing = new THREE.Group();
  rWing.position.set(0.42, 0.18, 0.08);
  rWing.rotation.z = -0.48;
  rWing.rotation.x = 0.18;
  rWing.add(new THREE.Mesh(pylonGeo, armorMat));
  const rCoilRing = new THREE.Mesh(ringGeo, copperMat);
  rCoilRing.position.y = 0.24;
  rCoilRing.rotation.x = Math.PI / 2;
  rWing.add(rCoilRing);
  const rTip = new THREE.Mesh(tipGeo, emissiveMat);
  rTip.position.y = 0.52;
  rWing.add(rTip);
  teslaWingsGroup.add(rWing);

  // Head + Razor Storm Visor + Swept Lightning Fins
  const head = new THREE.Group();
  head.position.set(0, 0.78, 0);
  torso.add(head);

  const helm = new THREE.Mesh(
    track.geo(new THREE.BoxGeometry(0.32, 0.34, 0.34)),
    armorMat,
  );
  helm.position.y = 0.16;
  head.add(helm);

  // V-shaped blazing cyan lightning visor
  const visorL = new THREE.Mesh(
    track.geo(new THREE.BoxGeometry(0.16, 0.065, 0.06)),
    emissiveMat,
  );
  visorL.position.set(-0.065, 0.17, -0.17);
  visorL.rotation.z = -0.22;
  head.add(visorL);

  const visorR = new THREE.Mesh(
    track.geo(new THREE.BoxGeometry(0.16, 0.065, 0.06)),
    emissiveMat,
  );
  visorR.position.set(0.065, 0.17, -0.17);
  visorR.rotation.z = 0.22;
  head.add(visorR);

  // Swept lightning ear-fins
  const finGeo = track.geo(new THREE.ConeGeometry(0.055, 0.36, 4));
  const lFin = new THREE.Mesh(finGeo, emissiveMat);
  lFin.position.set(-0.2, 0.32, 0.08);
  lFin.rotation.set(-0.45, 0, 0.42);
  head.add(lFin);

  const rFin = new THREE.Mesh(finGeo, emissiveMat);
  rFin.position.set(0.2, 0.32, 0.08);
  rFin.rotation.set(-0.45, 0, -0.42);
  head.add(rFin);

  // Arms + High-Voltage Twin Plasma Claws
  const pauldronGeo = track.geo(new THREE.ConeGeometry(0.19, 0.28, 6));
  const upperArmGeo = track.geo(new THREE.CylinderGeometry(0.085, 0.075, 0.34, 8));
  const forearmGeo = track.geo(new THREE.CylinderGeometry(0.082, 0.072, 0.36, 8));
  const clawBladeGeo = track.geo(new THREE.ConeGeometry(0.028, 0.56, 4));

  const buildArm = (side: -1 | 1) => {
    const sh = new THREE.Group();
    sh.position.set(side * 0.38, 0.62, 0);
    torso.add(sh);

    const pauldron = new THREE.Mesh(pauldronGeo, armorMat);
    pauldron.position.set(side * 0.05, 0.06, 0);
    pauldron.rotation.z = -side * 0.65;
    sh.add(pauldron);

    const uArm = new THREE.Mesh(upperArmGeo, darkJointMat);
    uArm.position.y = -0.18;
    sh.add(uArm);

    const el = new THREE.Group();
    el.position.set(0, -0.35, 0);
    sh.add(el);

    const fArm = new THREE.Mesh(forearmGeo, armorMat);
    fArm.position.y = -0.18;
    el.add(fArm);

    const clawGroup = new THREE.Group();
    clawGroup.position.set(0, -0.38, -0.05);
    el.add(clawGroup);

    for (let i = -1; i <= 1; i++) {
      const blade = new THREE.Mesh(clawBladeGeo, emissiveMat);
      blade.position.set(i * 0.055, -0.22, -0.06);
      blade.rotation.x = Math.PI + 0.14;
      clawGroup.add(blade);
    }

    return {sh, el, clawGroup};
  };

  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);

  // Athletic Legs (grounded strictly at y = 0)
  const thighGeo = track.geo(new THREE.CylinderGeometry(0.115, 0.092, 0.44, 8));
  const shinGeo = track.geo(new THREE.CylinderGeometry(0.09, 0.075, 0.46, 8));
  const bootGeo = track.geo(new THREE.BoxGeometry(0.18, 0.12, 0.34));

  const buildLeg = (side: -1 | 1) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.16, -0.04, 0);
    hips.add(hip);

    const thigh = new THREE.Mesh(thighGeo, darkJointMat);
    thigh.position.y = -0.22;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.set(0, -0.44, 0);
    hip.add(knee);

    const shin = new THREE.Mesh(shinGeo, armorMat);
    shin.position.y = -0.22;
    knee.add(shin);

    const boot = new THREE.Mesh(bootGeo, armorMat);
    boot.position.set(0, -0.42, -0.06);
    knee.add(boot);

    return {hip, knee};
  };

  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);

  return {
    root,
    hips,
    torso,
    head,
    lShoulder: leftArm.sh,
    lElbow: leftArm.el,
    rShoulder: rightArm.sh,
    rElbow: rightArm.el,
    lHip: leftLeg.hip,
    lKnee: leftLeg.knee,
    rHip: rightLeg.hip,
    rKnee: rightLeg.knee,
    teslaWingsGroup,
    lCoilRing,
    rCoilRing,
    lClawGroup: leftArm.clawGroup,
    rClawGroup: rightArm.clawGroup,
    armorMat,
    emissiveMat,
    dispose: () => track.dispose(),
  };
}

/**
 * Builds IGNIS (Magma Berserker) — towering obsidian volcanic colossus with
 * blazing molten chest furnace, curved demon horns, shoulder magma vents,
 * and a colossal Molten Great-Hammer. Grounded at y = 0, facing -Z.
 */
export function buildIgnisRig(): IgnisRig {
  const track = makeDisposalTracker();
  const {map, bump} = createVillainSurfaceTexture('magma');
  track.tex(map);
  track.tex(bump);

  const armorMat = track.mat(
    new THREE.MeshStandardMaterial({
      color: '#d6d3d1',
      map,
      bumpMap: bump,
      bumpScale: 0.055,
      metalness: 0.35,
      roughness: 0.68,
      emissive: '#7c2d12',
      emissiveIntensity: 0.42,
    }),
  );
  const obsidianMat = track.mat(
    new THREE.MeshStandardMaterial({
      color: '#1c1917',
      metalness: 0.4,
      roughness: 0.55,
    }),
  );
  const magmaMat = track.mat(
    new THREE.MeshStandardMaterial({
      color: '#fde047',
      emissive: '#f97316',
      emissiveIntensity: 2.35,
      roughness: 0.2,
      metalness: 0.1,
      toneMapped: false,
    }),
  );

  const root = new THREE.Group();
  const hips = new THREE.Group();
  hips.position.set(0, 1.0, 0);
  root.add(hips);

  const pelvis = new THREE.Mesh(
    track.geo(new THREE.BoxGeometry(0.64, 0.24, 0.42)),
    armorMat,
  );
  hips.add(pelvis);

  const torso = new THREE.Group();
  torso.position.set(0, 0.12, 0);
  hips.add(torso);

  // Broad hulking volcanic chest
  const waist = new THREE.Mesh(
    track.geo(new THREE.CylinderGeometry(0.32, 0.28, 0.3, 8)),
    obsidianMat,
  );
  waist.position.y = 0.15;
  torso.add(waist);

  const chest = new THREE.Mesh(
    track.geo(new THREE.BoxGeometry(0.86, 0.58, 0.52)),
    armorMat,
  );
  chest.position.y = 0.54;
  torso.add(chest);

  // Blazing Chest Furnace Core
  const chestFurnace = new THREE.Mesh(
    track.geo(new THREE.DodecahedronGeometry(0.18, 0)),
    magmaMat,
  );
  chestFurnace.position.set(0, 0.56, -0.24);
  chestFurnace.scale.set(1.3, 1.0, 0.55);
  torso.add(chestFurnace);

  // Twin Shoulder Volcanic Exhaust Stacks
  const ventPipeGeo = track.geo(new THREE.CylinderGeometry(0.11, 0.14, 0.38, 7));
  const ventGlowGeo = track.geo(new THREE.CylinderGeometry(0.085, 0.085, 0.08, 7));

  const lVent = new THREE.Mesh(ventPipeGeo, obsidianMat);
  lVent.position.set(-0.34, 0.94, 0.16);
  lVent.rotation.z = 0.28;
  torso.add(lVent);
  const ventGlowL = new THREE.Mesh(ventGlowGeo, magmaMat);
  ventGlowL.position.set(-0.39, 1.12, 0.16);
  ventGlowL.rotation.z = 0.28;
  torso.add(ventGlowL);

  const rVent = new THREE.Mesh(ventPipeGeo, obsidianMat);
  rVent.position.set(0.34, 0.94, 0.16);
  rVent.rotation.z = -0.28;
  torso.add(rVent);
  const ventGlowR = new THREE.Mesh(ventGlowGeo, magmaMat);
  ventGlowR.position.set(0.39, 1.12, 0.16);
  ventGlowR.rotation.z = -0.28;
  torso.add(ventGlowR);

  // Volcanic Horned Helm
  const head = new THREE.Group();
  head.position.set(0, 0.86, -0.04);
  torso.add(head);

  const skull = new THREE.Mesh(
    track.geo(new THREE.BoxGeometry(0.38, 0.36, 0.38)),
    armorMat,
  );
  skull.position.y = 0.18;
  head.add(skull);

  // Fierce ember eyes + molten furnace grill
  const eyeGeo = track.geo(new THREE.BoxGeometry(0.1, 0.055, 0.05));
  const lEye = new THREE.Mesh(eyeGeo, magmaMat);
  lEye.position.set(-0.085, 0.22, -0.19);
  lEye.rotation.z = -0.2;
  head.add(lEye);
  const rEye = new THREE.Mesh(eyeGeo, magmaMat);
  rEye.position.set(0.085, 0.22, -0.19);
  rEye.rotation.z = 0.2;
  head.add(rEye);

  const jawGlow = new THREE.Mesh(
    track.geo(new THREE.BoxGeometry(0.18, 0.05, 0.05)),
    magmaMat,
  );
  jawGlow.position.set(0, 0.09, -0.19);
  head.add(jawGlow);

  // Swept Demon Horns
  const hornGeo = track.geo(new THREE.ConeGeometry(0.075, 0.44, 6));
  const lHorn = new THREE.Mesh(hornGeo, obsidianMat);
  lHorn.position.set(-0.22, 0.42, 0.02);
  lHorn.rotation.set(0.2, 0, 0.58);
  head.add(lHorn);

  const rHorn = new THREE.Mesh(hornGeo, obsidianMat);
  rHorn.position.set(0.22, 0.42, 0.02);
  rHorn.rotation.set(0.2, 0, -0.58);
  head.add(rHorn);

  // Massive Arms + Molten Great-Hammer on Right Hand
  const pauldronGeo = track.geo(new THREE.DodecahedronGeometry(0.26, 0));
  const upperArmGeo = track.geo(new THREE.CylinderGeometry(0.145, 0.125, 0.4, 8));
  const forearmGeo = track.geo(new THREE.BoxGeometry(0.26, 0.44, 0.26));

  const buildArm = (side: -1 | 1) => {
    const sh = new THREE.Group();
    sh.position.set(side * 0.56, 0.72, 0);
    torso.add(sh);

    const pauldron = new THREE.Mesh(pauldronGeo, armorMat);
    pauldron.position.set(side * 0.04, 0.06, 0);
    pauldron.scale.set(1.15, 0.9, 1.05);
    sh.add(pauldron);

    const uArm = new THREE.Mesh(upperArmGeo, obsidianMat);
    uArm.position.y = -0.22;
    sh.add(uArm);

    const el = new THREE.Group();
    el.position.set(0, -0.44, 0);
    sh.add(el);

    const fArm = new THREE.Mesh(forearmGeo, armorMat);
    fArm.position.y = -0.2;
    el.add(fArm);

    const knuckleGlow = new THREE.Mesh(
      track.geo(new THREE.BoxGeometry(0.22, 0.1, 0.28)),
      magmaMat,
    );
    knuckleGlow.position.set(0, -0.39, -0.02);
    el.add(knuckleGlow);

    return {sh, el};
  };

  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);

  // Colossal Molten Great-Hammer held in right hand
  const hammerGroup = new THREE.Group();
  hammerGroup.position.set(0, -0.42, -0.14);
  hammerGroup.rotation.x = Math.PI / 2;
  rightArm.el.add(hammerGroup);

  const haft = new THREE.Mesh(
    track.geo(new THREE.CylinderGeometry(0.045, 0.055, 1.55, 8)),
    obsidianMat,
  );
  haft.position.y = 0.45;
  hammerGroup.add(haft);

  const hammerHead = new THREE.Mesh(
    track.geo(new THREE.BoxGeometry(0.46, 0.42, 0.72)),
    armorMat,
  );
  hammerHead.position.y = 1.24;
  hammerGroup.add(hammerHead);

  const hammerCore = new THREE.Mesh(
    track.geo(new THREE.BoxGeometry(0.5, 0.18, 0.76)),
    magmaMat,
  );
  hammerCore.position.y = 1.24;
  hammerGroup.add(hammerCore);

  // Heavy Pillar Legs (grounded at y = 0)
  const thighGeo = track.geo(new THREE.CylinderGeometry(0.165, 0.14, 0.46, 8));
  const shinGeo = track.geo(new THREE.BoxGeometry(0.26, 0.48, 0.28));
  const bootGeo = track.geo(new THREE.BoxGeometry(0.28, 0.14, 0.4));

  const buildLeg = (side: -1 | 1) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.22, -0.06, 0);
    hips.add(hip);

    const thigh = new THREE.Mesh(thighGeo, obsidianMat);
    thigh.position.y = -0.23;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.set(0, -0.46, 0);
    hip.add(knee);

    const shin = new THREE.Mesh(shinGeo, armorMat);
    shin.position.y = -0.24;
    knee.add(shin);

    const boot = new THREE.Mesh(bootGeo, obsidianMat);
    boot.position.set(0, -0.42, -0.06);
    knee.add(boot);

    return {hip, knee};
  };

  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);

  return {
    root,
    hips,
    torso,
    head,
    lShoulder: leftArm.sh,
    lElbow: leftArm.el,
    rShoulder: rightArm.sh,
    rElbow: rightArm.el,
    lHip: leftLeg.hip,
    lKnee: leftLeg.knee,
    rHip: rightLeg.hip,
    rKnee: rightLeg.knee,
    hammerGroup,
    chestFurnace,
    ventGlowL,
    ventGlowR,
    armorMat,
    magmaMat,
    dispose: () => track.dispose(),
  };
}

/**
 * Builds KRYOS (Frost Sovereign) — levitating glacial monarch in sapphire-silver
 * crystal armor with floating Ice-Crystal Crown, rotating halo of 6 razor icicle
 * spears, 3-segment frost cloak, and Crystalline Frost Scepter. Faces -Z.
 */
export function buildKryosRig(): KryosRig {
  const track = makeDisposalTracker();
  const {map, bump} = createVillainSurfaceTexture('frost');
  track.tex(map);
  track.tex(bump);

  const armorMat = track.mat(
    new THREE.MeshStandardMaterial({
      color: '#e0f2fe',
      map,
      bumpMap: bump,
      bumpScale: 0.04,
      metalness: 0.65,
      roughness: 0.2,
      emissive: '#0c4a6e',
      emissiveIntensity: 0.36,
    }),
  );
  const silverMat = track.mat(
    new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      metalness: 0.88,
      roughness: 0.18,
    }),
  );
  const iceMat = track.mat(
    new THREE.MeshStandardMaterial({
      color: '#bae6fd',
      emissive: '#38bdf8',
      emissiveIntensity: 1.95,
      roughness: 0.08,
      metalness: 0.15,
      transparent: true,
      opacity: 0.92,
      toneMapped: false,
    }),
  );
  const cloakMat = track.mat(
    new THREE.MeshStandardMaterial({
      color: '#0e3a5c',
      emissive: '#0284c7',
      emissiveIntensity: 0.25,
      roughness: 0.4,
      side: THREE.DoubleSide,
    }),
  );

  const root = new THREE.Group();
  const hips = new THREE.Group();
  hips.position.set(0, 1.02, 0);
  root.add(hips);

  const pelvis = new THREE.Mesh(
    track.geo(new THREE.CylinderGeometry(0.22, 0.28, 0.24, 6)),
    armorMat,
  );
  hips.add(pelvis);

  const torso = new THREE.Group();
  torso.position.set(0, 0.12, 0);
  hips.add(torso);

  const chest = new THREE.Mesh(
    track.geo(new THREE.CylinderGeometry(0.32, 0.2, 0.62, 6)),
    armorMat,
  );
  chest.position.y = 0.36;
  torso.add(chest);

  // Faceted Glacial Diamond Core on chest
  const chestGem = new THREE.Mesh(
    track.geo(new THREE.OctahedronGeometry(0.13, 0)),
    iceMat,
  );
  chestGem.position.set(0, 0.44, -0.26);
  chestGem.scale.set(0.85, 1.35, 0.55);
  torso.add(chestGem);

  // High Regal Frost Collar
  const highCollar = new THREE.Mesh(
    track.geo(new THREE.CylinderGeometry(0.32, 0.24, 0.24, 6, 1, true, -0.9, 4.4)),
    silverMat,
  );
  highCollar.position.set(0, 0.72, 0.04);
  torso.add(highCollar);

  // 3-Segment Flowing Frost Cloak
  const capeSeg1 = new THREE.Group();
  capeSeg1.position.set(0, 0.66, 0.22);
  torso.add(capeSeg1);
  const c1 = new THREE.Mesh(track.geo(new THREE.PlaneGeometry(0.72, 0.48)), cloakMat);
  c1.position.y = -0.24;
  capeSeg1.add(c1);

  const capeSeg2 = new THREE.Group();
  capeSeg2.position.set(0, -0.48, 0);
  capeSeg1.add(capeSeg2);
  const c2 = new THREE.Mesh(track.geo(new THREE.PlaneGeometry(0.84, 0.5)), cloakMat);
  c2.position.y = -0.25;
  capeSeg2.add(c2);

  const capeSeg3 = new THREE.Group();
  capeSeg3.position.set(0, -0.5, 0);
  capeSeg2.add(capeSeg3);
  const c3 = new THREE.Mesh(track.geo(new THREE.PlaneGeometry(0.92, 0.52)), cloakMat);
  c3.position.y = -0.26;
  capeSeg3.add(c3);

  // Rotating Rear Halo of 6 Razor Icicle Spears
  const spearHaloGroup = new THREE.Group();
  spearHaloGroup.position.set(0, 0.65, 0.36);
  torso.add(spearHaloGroup);

  const spearGeo = track.geo(new THREE.ConeGeometry(0.065, 0.72, 4));
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2;
    const sp = new THREE.Mesh(spearGeo, iceMat);
    sp.position.set(Math.cos(ang) * 0.68, Math.sin(ang) * 0.68, 0);
    sp.rotation.z = ang - Math.PI / 2;
    spearHaloGroup.add(sp);
  }
  const haloRing = new THREE.Mesh(
    track.geo(new THREE.TorusGeometry(0.56, 0.022, 6, 24)),
    silverMat,
  );
  spearHaloGroup.add(haloRing);

  // Head + Floating Ice-Crystal Crown
  const head = new THREE.Group();
  head.position.set(0, 0.74, 0);
  torso.add(head);

  const helm = new THREE.Mesh(
    track.geo(new THREE.OctahedronGeometry(0.21, 1)),
    armorMat,
  );
  helm.position.y = 0.16;
  helm.scale.set(0.88, 1.08, 0.94);
  head.add(helm);

  const eyeL = new THREE.Mesh(
    track.geo(new THREE.BoxGeometry(0.085, 0.036, 0.05)),
    iceMat,
  );
  eyeL.position.set(-0.065, 0.17, -0.17);
  head.add(eyeL);

  const eyeR = new THREE.Mesh(
    track.geo(new THREE.BoxGeometry(0.085, 0.036, 0.05)),
    iceMat,
  );
  eyeR.position.set(0.065, 0.17, -0.17);
  head.add(eyeR);

  const crownGroup = new THREE.Group();
  crownGroup.position.set(0, 0.38, 0);
  head.add(crownGroup);

  const crownSpikeGeo = track.geo(new THREE.ConeGeometry(0.04, 0.28, 4));
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const spike = new THREE.Mesh(crownSpikeGeo, iceMat);
    spike.position.set(Math.cos(a) * 0.17, i === 0 ? 0.06 : 0, Math.sin(a) * 0.17);
    spike.scale.y = i === 0 ? 1.35 : 0.95;
    crownGroup.add(spike);
  }

  // Arms + Crystalline Frost Scepter
  const pauldronGeo = track.geo(new THREE.ConeGeometry(0.2, 0.34, 4));
  const armGeo = track.geo(new THREE.CylinderGeometry(0.075, 0.065, 0.36, 6));

  const buildArm = (side: -1 | 1) => {
    const sh = new THREE.Group();
    sh.position.set(side * 0.38, 0.62, 0);
    torso.add(sh);

    const pauldron = new THREE.Mesh(pauldronGeo, iceMat);
    pauldron.position.set(side * 0.06, 0.08, 0);
    pauldron.rotation.z = -side * 0.72;
    sh.add(pauldron);

    const uArm = new THREE.Mesh(armGeo, armorMat);
    uArm.position.y = -0.18;
    sh.add(uArm);

    const el = new THREE.Group();
    el.position.set(0, -0.36, 0);
    sh.add(el);

    const fArm = new THREE.Mesh(armGeo, silverMat);
    fArm.position.y = -0.18;
    el.add(fArm);

    return {sh, el};
  };

  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);

  // Crystalline Frost Scepter in right hand
  const scepterGroup = new THREE.Group();
  scepterGroup.position.set(0, -0.36, -0.1);
  scepterGroup.rotation.x = Math.PI / 2 - 0.18;
  rightArm.el.add(scepterGroup);

  const staff = new THREE.Mesh(
    track.geo(new THREE.CylinderGeometry(0.032, 0.026, 1.75, 6)),
    silverMat,
  );
  staff.position.y = 0.42;
  scepterGroup.add(staff);

  const scepterCore = new THREE.Mesh(
    track.geo(new THREE.OctahedronGeometry(0.15, 0)),
    iceMat,
  );
  scepterCore.position.y = 1.38;
  scepterGroup.add(scepterCore);

  // Sleek Floating Legs
  const thighGeo = track.geo(new THREE.CylinderGeometry(0.105, 0.08, 0.44, 6));
  const shinGeo = track.geo(new THREE.ConeGeometry(0.085, 0.52, 6));

  const buildLeg = (side: -1 | 1) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.14, -0.06, 0);
    hips.add(hip);

    const thigh = new THREE.Mesh(thighGeo, armorMat);
    thigh.position.y = -0.22;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.set(0, -0.44, 0);
    hip.add(knee);

    const shin = new THREE.Mesh(shinGeo, silverMat);
    shin.position.y = -0.26;
    shin.rotation.x = Math.PI;
    knee.add(shin);

    return {hip, knee};
  };

  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);

  // Glacial Snowflake Levitation Ring below feet
  const levitationRingGroup = new THREE.Group();
  levitationRingGroup.position.set(0, 0.06, 0);
  root.add(levitationRingGroup);

  const ringOuter = new THREE.Mesh(
    track.geo(new THREE.TorusGeometry(0.72, 0.028, 6, 6)),
    iceMat,
  );
  ringOuter.rotation.x = Math.PI / 2;
  levitationRingGroup.add(ringOuter);

  const ringInner = new THREE.Mesh(
    track.geo(new THREE.TorusGeometry(0.48, 0.02, 6, 6)),
    silverMat,
  );
  ringInner.rotation.x = Math.PI / 2;
  ringInner.rotation.z = Math.PI / 6;
  levitationRingGroup.add(ringInner);

  return {
    root,
    hips,
    torso,
    head,
    lShoulder: leftArm.sh,
    lElbow: leftArm.el,
    rShoulder: rightArm.sh,
    rElbow: rightArm.el,
    lHip: leftLeg.hip,
    lKnee: leftLeg.knee,
    rHip: rightLeg.hip,
    rKnee: rightLeg.knee,
    crownGroup,
    spearHaloGroup,
    scepterCore,
    capeSeg1,
    capeSeg2,
    capeSeg3,
    levitationRingGroup,
    armorMat,
    iceMat,
    dispose: () => track.dispose(),
  };
}
