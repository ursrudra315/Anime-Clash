import {useFrame} from '@react-three/fiber';
import React, {useEffect, useMemo, useRef} from 'react';
import * as THREE from 'three';
import {
  BUILDING_STRUCTURES,
  CITY_LAYOUT,
  createSkyscraperTextures,
  disposeCityTexturePack,
  ROAD_CARVE_QUEUE,
  ROAD_CARVE_STATE,
} from '../cityBuilder';
import {CITY_HALF_EXTENT, STREET_WIDTH} from '../constants';
import type {GraphicsQuality, LightingPreset} from '../types';

const _mDummy = new THREE.Object3D();

const SKY_VERTEX_SHADER = `
  varying vec3 vWorldDir;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldDir = normalize(position);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const SKY_FRAGMENT_SHADER = `
  uniform float uTime;
  uniform float uMode; // 0 = day, 1 = sunset, 2 = neon night
  uniform float uDarken; // 0..1 boss phase 2 / awakening dramatic dark tint
  uniform vec3 uSunDir;
  varying vec3 vWorldDir;

  float hash(vec3 p) {
    p = fract(p * 0.3183099 + 0.1);
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }

  void main() {
    vec3 dir = normalize(vWorldDir);
    float h = clamp(dir.y, 0.0, 1.0);

    vec3 dayHor = vec3(0.68, 0.88, 1.0);
    vec3 dayMid = vec3(0.28, 0.62, 0.96);
    vec3 dayZen = vec3(0.08, 0.28, 0.72);

    vec3 sunHor = vec3(0.96, 0.44, 0.20);
    vec3 sunMid = vec3(0.56, 0.22, 0.48);
    vec3 sunZen = vec3(0.08, 0.06, 0.24);

    vec3 ngtHor = vec3(0.16, 0.06, 0.30);
    vec3 ngtMid = vec3(0.06, 0.04, 0.18);
    vec3 ngtZen = vec3(0.02, 0.02, 0.07);

    float tSun = clamp(uMode, 0.0, 1.0);
    float tNgt = clamp(uMode - 1.0, 0.0, 1.0);

    vec3 cHor = mix(mix(dayHor, sunHor, tSun), ngtHor, tNgt);
    vec3 cMid = mix(mix(dayMid, sunMid, tSun), ngtMid, tNgt);
    vec3 cZen = mix(mix(dayZen, sunZen, tSun), ngtZen, tNgt);

    vec3 col = mix(cHor, cMid, smoothstep(0.0, 0.26, h));
    col = mix(col, cZen, smoothstep(0.20, 0.78, h));

    col = mix(col, col * vec3(0.45, 0.35, 0.62), clamp(uDarken, 0.0, 0.85));

    float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
    col += mix(vec3(1.0, 0.72, 0.38), vec3(0.65, 0.48, 1.0), tNgt) * pow(sunDot, 12.0) * 0.65;
    col = mix(col, vec3(1.35, 1.15, 0.85), smoothstep(0.9965, 0.9992, sunDot));

    float starVis = smoothstep(0.32, 0.82, h) * clamp(tSun * 0.55 + tNgt * 0.55 + uDarken * 0.4, 0.0, 1.0);
    if (starVis > 0.01) {
      vec3 cell = floor(dir * 210.0);
      float n = hash(cell);
      if (n > 0.992) {
        float twinkle = 0.6 + 0.4 * sin(uTime * 2.5 + n * 80.0);
        col += vec3(0.85, 0.9, 1.0) * starVis * twinkle;
      }
    }

    gl_FragColor = vec4(col, 1.0);
  }
`;

export const ProceduralCity = React.memo(function ProceduralCity({
  lightingPreset = 'sunset',
  darkMoodRef,
  playerPosRef,
  graphicsQuality = 'medium',
}: {
  lightingPreset?: LightingPreset;
  darkMoodRef?: React.MutableRefObject<number>;
  playerPosRef?: React.MutableRefObject<THREE.Vector3>;
  graphicsQuality?: GraphicsQuality;
}) {
  const textures = useMemo(() => createSkyscraperTextures(), []);

  // Subdivided 420x420 Vertex-Grid Road Mesh for REAL Sunken 3D Road Holes (1.2-3.0u deep)!
  const roadGeo = useMemo(() => {
    const g = new THREE.PlaneGeometry(420, 420, 168, 168);
    g.rotateX(-Math.PI / 2);
    const posAttr = g.getAttribute('position') as THREE.BufferAttribute;
    const colors = new Float32Array(posAttr.count * 3);
    for (let i = 0; i < posAttr.count; i++) {
      colors[i * 3] = 1;
      colors[i * 3 + 1] = 1;
      colors[i * 3 + 2] = 1;
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return g;
  }, []);
  const lastRoadResetRef = useRef(ROAD_CARVE_STATE.resetNonce);

  useEffect(() => () => {
    roadGeo.dispose();
    disposeCityTexturePack(textures);
  }, [roadGeo, textures]);

  const yellowStripesRef = useRef<THREE.InstancedMesh>(null);
  const dashedLanesRef = useRef<THREE.InstancedMesh>(null);
  const crosswalksRef = useRef<THREE.InstancedMesh>(null);
  const sidewalkCurbsRef = useRef<THREE.InstancedMesh>(null);
  const sidewalkSlabsRef = useRef<THREE.InstancedMesh>(null);
  const lampPolesRef = useRef<THREE.InstancedMesh>(null);
  const lampBulbsRef = useRef<THREE.InstancedMesh>(null);
  const hvacBoxesRef = useRef<THREE.InstancedMesh>(null);
  const dustMotesRef = useRef<THREE.InstancedMesh>(null);
  const beaconMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const buildingGroupRefs = useRef<Array<THREE.Group | null>>([]);
  const buildingTierRefs = useRef<Array<Array<THREE.Group | null>>>(
    CITY_LAYOUT.buildings.map((b) => Array.from({length: b.tierCount}, () => null)),
  );
  const buildingShadowMeshesRef = useRef<Array<Array<THREE.Mesh | null>>>(
    CITY_LAYOUT.buildings.map((b) => Array.from({length: b.tierCount}, () => null)),
  );
  const shadowUpdateTickRef = useRef(0);
  const rubbleMoundRefs = useRef<Array<THREE.Group | null>>([]);

  const cityDustSeeds = useMemo(
    () =>
      Array.from({length: 110}, (_, i) => ({
        x: ((i * 73.1) % 160) - 80,
        y: 0.6 + ((i * 19.7) % 14),
        z: ((i * 47.9) % 160) - 80,
        speed: 0.35 + (i % 5) * 0.14,
        phase: i * 1.13,
        size: 0.065 + (i % 4) * 0.028,
      })),
    [],
  );

  const skyShaderMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: SKY_VERTEX_SHADER,
        fragmentShader: SKY_FRAGMENT_SHADER,
        uniforms: {
          uTime: {value: 0},
          uMode: {value: 1},
          uDarken: {value: 0},
          uSunDir: {value: new THREE.Vector3(0.45, 0.22, -0.86).normalize()},
        },
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
      }),
    [],
  );

  const buildingMaterials = useMemo(
    () =>
      textures.albedos.map(
        (tex, idx) =>
          new THREE.MeshStandardMaterial({
            map: tex,
            emissiveMap: textures.emissives[idx],
            emissive: new THREE.Color('#ffecc4'),
            emissiveIntensity: 1.2,
            roughnessMap: textures.roughnesses[idx],
            roughness: 0.88,
            metalnessMap: textures.metalnesses[idx],
            metalness: 0.78,
            bumpMap: textures.bumps[idx],
            bumpScale: 0.1,
          }),
      ),
    [textures],
  );

  const storefrontMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        map: textures.storefrontAlbedo,
        emissiveMap: textures.storefrontEmissive,
        emissive: new THREE.Color('#ffd980'),
        emissiveIntensity: 1.15,
        roughness: 0.34,
        metalness: 0.36,
      }),
    [textures],
  );

  const billboardMaterials = useMemo(
    () =>
      textures.billboards.map(
        (tex) =>
          new THREE.MeshStandardMaterial({
            map: tex,
            emissiveMap: tex,
            emissive: new THREE.Color('#ffffff'),
            emissiveIntensity: 1.4,
            roughness: 0.22,
            toneMapped: false,
          }),
      ),
    [textures],
  );

  const rooftopHelipadMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        map: textures.rooftopHelipad,
        roughness: 0.85,
        metalness: 0.1,
      }),
    [textures],
  );

  const rooftopGravelMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        map: textures.rooftopGravel,
        roughness: 0.92,
        metalness: 0.05,
      }),
    [textures],
  );

  useEffect(() => () => {
    skyShaderMat.dispose();
    buildingMaterials.forEach((m) => m.dispose());
    storefrontMat.dispose();
    billboardMaterials.forEach((m) => m.dispose());
    rooftopHelipadMat.dispose();
    rooftopGravelMat.dispose();
  }, [
    billboardMaterials,
    buildingMaterials,
    rooftopGravelMat,
    rooftopHelipadMat,
    skyShaderMat,
    storefrontMat,
  ]);

  useFrame(({clock}, delta) => {
    const t = clock.getElapsedTime();
    skyShaderMat.uniforms.uTime.value = t;
    const targetMode =
      lightingPreset === 'day' ? 0 : lightingPreset === 'night' ? 2 : 1;
    skyShaderMat.uniforms.uMode.value = THREE.MathUtils.lerp(
      skyShaderMat.uniforms.uMode.value,
      targetMode,
      Math.min(1, delta * 3.5),
    );
    const targetDark = darkMoodRef ? darkMoodRef.current : 0;
    skyShaderMat.uniforms.uDarken.value = THREE.MathUtils.lerp(
      skyShaderMat.uniforms.uDarken.value,
      targetDark,
      Math.min(1, delta * 3.0),
    );
    const emBoost =
      lightingPreset === 'night' ? 2.1 : lightingPreset === 'day' ? 0.55 : 1.2;
    for (let i = 0; i < buildingMaterials.length; i++) {
      buildingMaterials[i].emissiveIntensity = THREE.MathUtils.lerp(
        buildingMaterials[i].emissiveIntensity,
        emBoost,
        Math.min(1, delta * 3),
      );
    }
    if (beaconMatRef.current) {
      const pulse = 0.65 + 0.35 * Math.sin(t * 3.8);
      beaconMatRef.current.color.setRGB(1.8 * pulse, 0.25 * pulse, 0.42 * pulse);
    }

    // 1. REAL SUNKEN 3D ROAD HOLES: Reset or Carve Vertex Grid from ROAD_CARVE_QUEUE!
    if (lastRoadResetRef.current !== ROAD_CARVE_STATE.resetNonce) {
      lastRoadResetRef.current = ROAD_CARVE_STATE.resetNonce;
      const posAttr = roadGeo.getAttribute('position') as THREE.BufferAttribute;
      const colAttr = roadGeo.getAttribute('color') as THREE.BufferAttribute;
      for (let i = 0; i < posAttr.count; i++) {
        posAttr.setY(i, 0);
        colAttr.setXYZ(i, 1, 1, 1);
      }
      posAttr.needsUpdate = true;
      colAttr.needsUpdate = true;
      roadGeo.computeVertexNormals();
    }
    if (ROAD_CARVE_QUEUE.length > 0) {
      const posAttr = roadGeo.getAttribute('position') as THREE.BufferAttribute;
      const colAttr = roadGeo.getAttribute('color') as THREE.BufferAttribute;
      while (ROAD_CARVE_QUEUE.length > 0) {
        const ev = ROAD_CARVE_QUEUE.shift()!;
        const r = Math.max(2.2, ev.radius);
        const rOuter = r * 1.18;
        const rOuter2 = rOuter * rOuter;
        for (let i = 0; i < posAttr.count; i++) {
          const vx = posAttr.getX(i);
          const vz = posAttr.getZ(i);
          const dx = vx - ev.x;
          const dz = vz - ev.z;
          const d2 = dx * dx + dz * dz;
          if (d2 >= rOuter2) continue;
          const d = Math.sqrt(d2);
          const curY = posAttr.getY(i);
          if (d < r) {
            // Jagged recessed 3D concrete pit bowl (1.2 to 3.0 units deep!)
            const norm = d / r;
            const jag = 0.88 + 0.12 * Math.sin(Math.atan2(dz, dx) * 7 + ev.x);
            const depthHere = -ev.depth * Math.pow(1 - norm * norm, 0.72) * jag;
            if (depthHere < curY) {
              posAttr.setY(i, Math.max(-3.3, depthHere));
            }
            // Darken pit interior & broken concrete walls via vertex color
            const shade = THREE.MathUtils.lerp(0.16, 0.56, norm);
            colAttr.setXYZ(
              i,
              Math.min(colAttr.getX(i), shade),
              Math.min(colAttr.getY(i), shade),
              Math.min(colAttr.getZ(i), shade * 1.05),
            );
          } else if (curY >= -0.05) {
            // Subtle jagged upturned asphalt lip right outside crater edge
            const lipT = 1 - (d - r) / (rOuter - r);
            posAttr.setY(i, Math.min(0.28, curY + lipT * 0.22));
            colAttr.setXYZ(
              i,
              Math.min(colAttr.getX(i), 0.72),
              Math.min(colAttr.getY(i), 0.74),
              Math.min(colAttr.getZ(i), 0.78),
            );
          }
        }
      }
      posAttr.needsUpdate = true;
      colAttr.needsUpdate = true;
      roadGeo.computeVertexNormals();
    }

    // Ambient city dust motes
    if (dustMotesRef.current) {
      for (let i = 0; i < cityDustSeeds.length; i++) {
        const d = cityDustSeeds[i];
        const dx = ((d.x + t * d.speed * 1.8 + 80) % 160) - 80;
        const dy = d.y + Math.sin(t * 0.8 + d.phase) * 0.55;
        const dz = d.z + Math.cos(t * 0.5 + d.phase) * 1.2;
        _mDummy.position.set(dx, dy, dz);
        _mDummy.rotation.set(0, 0, 0);
        _mDummy.scale.set(d.size, d.size, d.size);
        _mDummy.updateMatrix();
        dustMotesRef.current.setMatrixAt(i, _mDummy.matrix);
      }
      dustMotesRef.current.instanceMatrix.needsUpdate = true;
    }

    // 2. MODULAR 5-TO-8 TIER BUILDING SHATTER SYNC + 90-UNIT SHADOW-CASTING CULLING!
    shadowUpdateTickRef.current += delta;
    const refreshShadows = shadowUpdateTickRef.current >= 0.25;
    if (refreshShadows) shadowUpdateTickRef.current = 0;
    const px = playerPosRef?.current ? playerPosRef.current.x : 0;
    const pz = playerPosRef?.current ? playerPosRef.current.z : 0;
    const shadowsEnabled = graphicsQuality !== 'fast';
    const shadowRangeSq = 90 * 90;

    const buildings = CITY_LAYOUT.buildings;
    for (let i = 0; i < buildings.length; i++) {
      const b = buildings[i];
      const st = BUILDING_STRUCTURES[i];
      const bGrp = buildingGroupRefs.current[i];
      const rGrp = rubbleMoundRefs.current[i];
      const tierRefs = buildingTierRefs.current[i];
      if (!st || !bGrp || !rGrp) continue;

      if (st.collapsed) {
        bGrp.visible = false;
        rGrp.visible = true;
        rGrp.scale.set(1, 1, 1);
      } else {
        bGrp.visible = true;
        rGrp.visible = false;
        if (tierRefs) {
          for (let ti = 0; ti < tierRefs.length; ti++) {
            const tm = tierRefs[ti];
            if (tm) tm.visible = st.tierIntact[ti] !== false;
          }
        }
        if (refreshShadows) {
          const dx = b.x - px;
          const dz = b.z - pz;
          const nearCast = shadowsEnabled && dx * dx + dz * dz <= shadowRangeSq;
          const sMeshes = buildingShadowMeshesRef.current[i];
          if (sMeshes) {
            for (let ti = 0; ti < sMeshes.length; ti++) {
              const sm = sMeshes[ti];
              if (sm) sm.castShadow = nearCast;
            }
          }
        }
      }
    }
  });

  const {yellowStripeData, dashedLaneData, crosswalkData} = useMemo(() => {
    const yellows: Array<{x: number; z: number; sx: number; sz: number}> = [];
    const dashes: Array<{x: number; z: number; sx: number; sz: number}> = [];
    const crosses: Array<{x: number; z: number; sx: number; sz: number}> = [];
    const rcs = CITY_LAYOUT.roadCenters;
    const isNearInt = (coord: number) =>
      rcs.some((c) => Math.abs(coord - c) < STREET_WIDTH * 0.6);
    const span = CITY_HALF_EXTENT - 8;

    for (const rc of rcs) {
      for (let z = -span; z <= span; z += 14) {
        if (isNearInt(z)) continue;
        if (Math.abs(rc) < 56 && Math.abs(z) < 56) continue;
        yellows.push({x: rc - 0.26, z, sx: 0.2, sz: 12.2});
        yellows.push({x: rc + 0.26, z, sx: 0.2, sz: 12.2});
        dashes.push({x: rc - 4.0, z, sx: 0.2, sz: 5.0});
        dashes.push({x: rc + 4.0, z, sx: 0.2, sz: 5.0});
      }
      for (let x = -span; x <= span; x += 14) {
        if (isNearInt(x)) continue;
        if (Math.abs(x) < 56 && Math.abs(rc) < 56) continue;
        yellows.push({x, z: rc - 0.26, sx: 12.2, sz: 0.2});
        yellows.push({x, z: rc + 0.26, sx: 12.2, sz: 0.2});
        dashes.push({x, z: rc - 4.0, sx: 5.0, sz: 0.2});
        dashes.push({x, z: rc + 4.0, sx: 5.0, sz: 0.2});
      }
    }

    const crossOff = STREET_WIDTH * 0.56;
    const barOffsets = [-4.8, -2.4, 0, 2.4, 4.8];
    for (let ix = 1; ix < rcs.length - 1; ix++) {
      for (let iz = 1; iz < rcs.length - 1; iz++) {
        const rx = rcs[ix];
        const rz = rcs[iz];
        if (Math.abs(rx) < 56 && Math.abs(rz) < 56) continue;
        for (const side of [-1, 1]) {
          for (const bo of barOffsets) {
            crosses.push({x: rx + bo, z: rz + side * crossOff, sx: 0.85, sz: 2.6});
            crosses.push({x: rx + side * crossOff, z: rz + bo, sx: 2.6, sz: 0.85});
          }
        }
      }
    }
    return {
      yellowStripeData: yellows,
      dashedLaneData: dashes,
      crosswalkData: crosses,
    };
  }, []);

  useEffect(() => {
    const fill = (
      mesh: THREE.InstancedMesh | null,
      list: Array<{x: number; z: number; sx: number; sz: number}>,
      y: number,
    ) => {
      if (!mesh) return;
      list.forEach((it, i) => {
        _mDummy.position.set(it.x, y, it.z);
        _mDummy.rotation.set(0, 0, 0);
        _mDummy.scale.set(it.sx, 1, it.sz);
        _mDummy.updateMatrix();
        mesh.setMatrixAt(i, _mDummy.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    };
    fill(yellowStripesRef.current, yellowStripeData, 0.03);
    fill(dashedLanesRef.current, dashedLaneData, 0.03);
    fill(crosswalksRef.current, crosswalkData, 0.032);

    if (sidewalkCurbsRef.current && sidewalkSlabsRef.current) {
      CITY_LAYOUT.sidewalks.forEach((sw, i) => {
        _mDummy.position.set(sw.x, 0.075, sw.z);
        _mDummy.rotation.set(0, 0, 0);
        _mDummy.scale.set(sw.w + 0.5, 0.15, sw.d + 0.5);
        _mDummy.updateMatrix();
        sidewalkCurbsRef.current!.setMatrixAt(i, _mDummy.matrix);

        _mDummy.position.set(sw.x, 0.12, sw.z);
        _mDummy.scale.set(sw.w, 0.18, sw.d);
        _mDummy.updateMatrix();
        sidewalkSlabsRef.current!.setMatrixAt(i, _mDummy.matrix);
      });
      sidewalkCurbsRef.current.instanceMatrix.needsUpdate = true;
      sidewalkSlabsRef.current.instanceMatrix.needsUpdate = true;
    }

    if (lampPolesRef.current && lampBulbsRef.current) {
      CITY_LAYOUT.lamps.forEach((lamp, i) => {
        _mDummy.position.set(lamp.x, 3.6, lamp.z);
        _mDummy.rotation.set(0, lamp.rotY, 0);
        _mDummy.scale.set(1, 1, 1);
        _mDummy.updateMatrix();
        lampPolesRef.current!.setMatrixAt(i, _mDummy.matrix);

        _mDummy.position.set(
          lamp.x + Math.sin(lamp.rotY) * 1.1,
          7.1,
          lamp.z + Math.cos(lamp.rotY) * 1.1,
        );
        _mDummy.scale.set(1, 1, 1);
        _mDummy.updateMatrix();
        lampBulbsRef.current!.setMatrixAt(i, _mDummy.matrix);
      });
      lampPolesRef.current.instanceMatrix.needsUpdate = true;
      lampBulbsRef.current.instanceMatrix.needsUpdate = true;
    }

    if (hvacBoxesRef.current) {
      CITY_LAYOUT.hvacUnits.forEach((hv, i) => {
        _mDummy.position.set(hv.x, hv.y, hv.z);
        _mDummy.rotation.set(0, hv.rotY, 0);
        _mDummy.scale.set(hv.w, hv.h, hv.d);
        _mDummy.updateMatrix();
        hvacBoxesRef.current!.setMatrixAt(i, _mDummy.matrix);
      });
      hvacBoxesRef.current.instanceMatrix.needsUpdate = true;
    }
  }, [crosswalkData, dashedLaneData, yellowStripeData]);

  const skylineRing = useMemo(() => {
    const items: Array<{x: number; z: number; w: number; h: number; d: number}> = [];
    for (let i = 0; i < 40; i++) {
      const ang = (i / 40) * Math.PI * 2;
      const dist = CITY_HALF_EXTENT + 75 + (i % 3) * 22;
      items.push({
        x: Math.cos(ang) * dist,
        z: Math.sin(ang) * dist,
        w: 22 + (i % 4) * 7,
        h: 40 + ((i * 31) % 85),
        d: 22 + ((i + 2) % 4) * 7,
      });
    }
    return items;
  }, []);

  return (
    <group>
      {/* Sunset-to-Neon-Dusk Gradient Sky Dome */}
      <mesh position={[0, 10, 0]} material={skyShaderMat}>
        <sphereGeometry args={[760, 32, 20]} />
      </mesh>

      {/* REAL SUNKEN 3D ROAD SURFACE: Subdivided 168x168 Vertex-Grid Weathered Wet Asphalt! */}
      <mesh geometry={roadGeo} receiveShadow>
        <meshStandardMaterial
          map={textures.asphalt}
          bumpMap={textures.asphaltBump}
          bumpScale={0.05}
          roughnessMap={textures.asphaltRoughness}
          roughness={0.94}
          metalness={0.22}
          vertexColors
        />
      </mesh>

      {/* Solid Dark Underground Bedrock Backing Beneath Sunken 3D Pits + Outer Ground Skirt */}
      <mesh position={[0, -3.7, 0]} receiveShadow>
        <boxGeometry args={[920, 0.6, 920]} />
        <meshStandardMaterial color="#090c12" roughness={0.98} metalness={0.05} />
      </mesh>
      {/* Outer Horizon Ground Ring Outside 420x420 Carved Arena */}
      <mesh position={[0, -0.02, -335]} receiveShadow>
        <boxGeometry args={[920, 0.1, 250]} />
        <meshStandardMaterial color="#171b24" roughness={0.92} />
      </mesh>
      <mesh position={[0, -0.02, 335]} receiveShadow>
        <boxGeometry args={[920, 0.1, 250]} />
        <meshStandardMaterial color="#171b24" roughness={0.92} />
      </mesh>
      <mesh position={[-335, -0.02, 0]} receiveShadow>
        <boxGeometry args={[250, 0.1, 420]} />
        <meshStandardMaterial color="#171b24" roughness={0.92} />
      </mesh>
      <mesh position={[335, -0.02, 0]} receiveShadow>
        <boxGeometry args={[250, 0.1, 420]} />
        <meshStandardMaterial color="#171b24" roughness={0.92} />
      </mesh>

      {/* Ambient Drifting City Dust Motes Catching Streetlights */}
      <instancedMesh
        ref={dustMotesRef}
        args={[undefined, undefined, cityDustSeeds.length]}
        frustumCulled={false}>
        <sphereGeometry args={[1, 5, 5]} />
        <meshBasicMaterial
          color="#fde68a"
          transparent
          opacity={0.34}
          depthWrite={false}
          toneMapped={false}
        />
      </instancedMesh>

      {/* Instanced Double-Yellow Centerlines, White Dashed Lanes & Crosswalks */}
      <instancedMesh
        ref={yellowStripesRef}
        args={[undefined, undefined, Math.max(1, yellowStripeData.length)]}>
        <boxGeometry args={[1, 0.03, 1]} />
        <meshBasicMaterial color="#fbbf24" />
      </instancedMesh>
      <instancedMesh
        ref={dashedLanesRef}
        args={[undefined, undefined, Math.max(1, dashedLaneData.length)]}>
        <boxGeometry args={[1, 0.03, 1]} />
        <meshBasicMaterial color="#e2e8f0" />
      </instancedMesh>
      <instancedMesh
        ref={crosswalksRef}
        args={[undefined, undefined, Math.max(1, crosswalkData.length)]}>
        <boxGeometry args={[1, 0.03, 1]} />
        <meshBasicMaterial color="#f1f5f9" />
      </instancedMesh>

      {/* Instanced Sidewalks & Curbs */}
      <instancedMesh
        ref={sidewalkCurbsRef}
        args={[undefined, undefined, Math.max(1, CITY_LAYOUT.sidewalks.length)]}
        receiveShadow>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#5c6678" roughness={0.9} />
      </instancedMesh>
      <instancedMesh
        ref={sidewalkSlabsRef}
        args={[undefined, undefined, Math.max(1, CITY_LAYOUT.sidewalks.length)]}
        receiveShadow>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial
          map={textures.sidewalk}
          bumpMap={textures.sidewalkBump}
          bumpScale={0.04}
          roughness={0.82}
          metalness={0.06}
        />
      </instancedMesh>

      {/* Central Boss Battleground Arena Glowing Rings (Open center so sunken 3D road pits carve directly in the arena!) */}
      <group position={[0, 0.045, 0]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[35.5, 37.6, 48]} />
          <meshBasicMaterial color="#38bdf8" toneMapped={false} />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[15.5, 16.4, 36]} />
          <meshBasicMaterial color="#fbbf24" toneMapped={false} />
        </mesh>
      </group>

      {/* 5 DISTINCT CITY ARCHITECTURAL STYLES — MODULAR 5-TO-8 TIER SHATTERABLE BUILDINGS! */}
      {CITY_LAYOUT.buildings.map((b, bIdx) => {
        const rubbleH = BUILDING_STRUCTURES[bIdx]?.rubbleHeight ?? 3.2;
        const tierCount = b.tierCount;
        const tierH = b.h / tierCount;
        const arch = b.archStyle;
        const bbSide = b.billboardSide ?? 0;
        const bbWidth = Math.min(11, (bbSide % 2 === 0 ? b.w : b.d) * 0.72);
        const bbY = Math.min(b.h - 4.5, Math.max(8, b.h * 0.62));
        const bbPos: [number, number, number] =
          bbSide === 0
            ? [0, bbY, b.d / 2 + 0.28]
            : bbSide === 1
              ? [b.w / 2 + 0.28, bbY, 0]
              : bbSide === 2
                ? [0, bbY, -b.d / 2 - 0.28]
                : [-b.w / 2 - 0.28, bbY, 0];
        const bbRotY = (bbSide * Math.PI) / 2;

        return (
          <React.Fragment key={b.id}>
            <group
              ref={(el) => {
                buildingGroupRefs.current[bIdx] = el;
              }}
              position={[b.x, 0, b.z]}>
              {/* TRUE HOLLOW INTERIOR STRUCTURAL SKELETON: Steel I-Beams, Concrete Support Pillars, Story Floor Slabs & Glowing Ceiling Fixtures! */}
              <group>
                {/* 4 Full-Height Perimeter Steel I-Beam Girders + 2 Interior Concrete Support Pillars */}
                {[
                  [-b.w * 0.42, -b.d * 0.42, 0.82],
                  [b.w * 0.42, -b.d * 0.42, 0.82],
                  [-b.w * 0.42, b.d * 0.42, 0.82],
                  [b.w * 0.42, b.d * 0.42, 0.82],
                  [-b.w * 0.18, 0, 1.15],
                  [b.w * 0.18, 0, 1.15],
                ].map(([gx, gz, gw], gi) => (
                  <mesh key={`gcol-${bIdx}-${gi}`} position={[gx, b.h * 0.48, gz]}>
                    <boxGeometry args={[gw, b.h * 0.96, gw]} />
                    <meshStandardMaterial
                      color={gi < 4 ? '#1b2230' : '#475569'}
                      roughness={gi < 4 ? 0.44 : 0.88}
                      metalness={gi < 4 ? 0.84 : 0.14}
                    />
                  </mesh>
                ))}
                {/* Exposed Floor Slabs, Horizontal Cross-Girders & Glowing Interior Ceiling Fixtures at Every Story! */}
                {Array.from({length: tierCount}, (_, si) => {
                  const floorY = si * tierH + 0.32;
                  const ceilY = (si + 1) * tierH - 0.35;
                  return (
                    <group key={`skel-fl-${bIdx}-${si}`}>
                      <mesh position={[0, floorY, 0]} receiveShadow>
                        <boxGeometry args={[b.w * 0.88, 0.56, b.d * 0.88]} />
                        <meshStandardMaterial color="#333c4c" roughness={0.92} metalness={0.12} />
                      </mesh>
                      {/* Glowing Interior Office Light Strip visible inside hollowed breached floors! */}
                      <mesh position={[0, ceilY, 0]}>
                        <boxGeometry args={[b.w * 0.54, 0.16, 0.62]} />
                        <meshBasicMaterial
                          color={si % 2 === 0 ? '#fef3c7' : '#bae6fd'}
                          toneMapped={false}
                        />
                      </mesh>
                    </group>
                  );
                })}
              </group>

              {/* Stack of 5 to 8 Multi-Layered Architectural Exterior Floor Tiers (Protruding Columns, Cornice Ledges & Recessed Glass Panels!) */}
              {Array.from({length: tierCount}, (_, ti) => {
                const yMid = (ti + 0.5) * tierH;
                const isGround = ti === 0;
                const isTop = ti === tierCount - 1;
                const setback =
                  arch === 'cyberTower'
                    ? ti >= tierCount - 2
                      ? 0.72
                      : ti >= Math.floor(tierCount * 0.5)
                        ? 0.86
                        : 1.0
                    : arch === 'twinSpire' && isTop
                      ? 0.88
                      : 1.0;
                const tw = b.w * setback;
                const td = b.d * setback;
                const colColor =
                  arch === 'concreteMidrise'
                    ? '#8d867d'
                    : arch === 'twinSpire'
                      ? '#151926'
                      : '#364357';

                return (
                  <group
                    key={`tier-${bIdx}-${ti}`}
                    ref={(el) => {
                      if (buildingTierRefs.current[bIdx]) {
                        buildingTierRefs.current[bIdx][ti] = el;
                      }
                    }}
                    position={[0, yMid, 0]}>
                    {/* Recessed Dark Reflective Curtain-Wall / Facade Core (shadows culled beyond 90u!) */}
                    <mesh
                      ref={(el) => {
                        if (buildingShadowMeshesRef.current[bIdx]) {
                          buildingShadowMeshesRef.current[bIdx][ti] = el;
                        }
                      }}
                      castShadow={graphicsQuality !== 'fast'}
                      receiveShadow
                      material={
                        isGround
                          ? storefrontMat
                          : buildingMaterials[b.paletteIdx % buildingMaterials.length]
                      }>
                      <boxGeometry args={[tw - 0.55, tierH - 0.52, td - 0.55]} />
                    </mesh>

                    {/* Protruding Concrete / Steel Horizontal Floor Cornice Ledge Between Every Story */}
                    <mesh position={[0, -tierH * 0.5 + 0.28, 0]} receiveShadow>
                      <boxGeometry args={[tw + 0.45, 0.54, td + 0.45]} />
                      <meshStandardMaterial color={colColor} roughness={0.78} metalness={0.28} />
                    </mesh>

                    {/* 4 Protruding Structural Corner Columns on Every Story */}
                    {[
                      [-tw * 0.48, -td * 0.48],
                      [tw * 0.48, -td * 0.48],
                      [-tw * 0.48, td * 0.48],
                      [tw * 0.48, td * 0.48],
                    ].map(([cx, cz], ci) => (
                      <mesh
                        key={`pcol-${ti}-${ci}`}
                        position={[cx, 0, cz]}
                        rotation={[0, arch === 'twinSpire' ? Math.PI / 4 : 0, 0]}>
                        <boxGeometry
                          args={[
                            arch === 'twinSpire' ? 1.65 : 1.15,
                            tierH,
                            arch === 'twinSpire' ? 1.65 : 1.15,
                          ]}
                        />
                        <meshStandardMaterial
                          color={colColor}
                          roughness={arch === 'concreteMidrise' ? 0.86 : 0.36}
                          metalness={arch === 'twinSpire' ? 0.86 : 0.42}
                        />
                      </mesh>
                    ))}

                    {/* Ground-Floor Lobby Portal Frame & Entrance Canopies */}
                    {isGround && (
                      <>
                        <mesh position={[0, tierH * 0.14, td * 0.5 + 1.55]}>
                          <boxGeometry args={[tw * 0.66, 0.42, 3.1]} />
                          <meshStandardMaterial color={b.awningColor ?? '#1d4ed8'} roughness={0.48} />
                        </mesh>
                        <mesh position={[0, tierH * 0.14, -td * 0.5 - 1.55]}>
                          <boxGeometry args={[tw * 0.66, 0.42, 3.1]} />
                          <meshStandardMaterial color={b.awningColor ?? '#1d4ed8'} roughness={0.48} />
                        </mesh>
                      </>
                    )}

                    {/* Architectural Style-Specific Exterior Accents */}
                    {arch === 'glassTower' && !isGround && (
                      <mesh position={[0, -tierH * 0.42, 0]}>
                        <boxGeometry args={[tw + 0.55, 0.22, td + 0.55]} />
                        <meshBasicMaterial color="#38bdf8" transparent opacity={0.62} toneMapped={false} />
                      </mesh>
                    )}

                    {arch === 'cyberTower' && (
                      <>
                        <mesh position={[tw * 0.5 + 0.18, 0, td * 0.3]}>
                          <boxGeometry args={[0.26, tierH * 0.78, 0.9]} />
                          <meshBasicMaterial color={b.roofTrimColor} toneMapped={false} />
                        </mesh>
                        <mesh position={[-tw * 0.5 - 0.18, 0, -td * 0.3]}>
                          <boxGeometry args={[0.26, tierH * 0.78, 0.9]} />
                          <meshBasicMaterial color="#e879f9" toneMapped={false} />
                        </mesh>
                      </>
                    )}

                    {arch === 'concreteMidrise' && !isGround && (
                      <mesh position={[0, -tierH * 0.36, 0]}>
                        <boxGeometry args={[tw + 1.25, 0.44, td + 1.25]} />
                        <meshStandardMaterial color="#64748b" roughness={0.86} metalness={0.18} />
                      </mesh>
                    )}

                    {arch === 'twinSpire' && (
                      <>
                        {[
                          [-tw * 0.51, -td * 0.51],
                          [tw * 0.51, -td * 0.51],
                          [-tw * 0.51, td * 0.51],
                          [tw * 0.51, td * 0.51],
                        ].map(([ex, ez], ei) => (
                          <mesh key={`exst-${ti}-${ei}`} position={[ex, 0, ez]}>
                            <boxGeometry args={[0.24, tierH * 0.92, 0.24]} />
                            <meshBasicMaterial color={b.roofTrimColor} toneMapped={false} />
                          </mesh>
                        ))}
                      </>
                    )}

                    {/* Top-Tier Detailed Rooftop (Raised Parapet Walls, Helipads, Water Towers, Skylights & Antennas!) */}
                    {isTop && (
                      <group position={[0, tierH * 0.5, 0]}>
                        <mesh
                          position={[0, 0.08, 0]}
                          receiveShadow
                          material={b.hasHelipad ? rooftopHelipadMat : rooftopGravelMat}>
                          <boxGeometry args={[tw - 0.45, 0.16, td - 0.45]} />
                        </mesh>
                        {/* 4 Raised Rooftop Parapet Perimeter Walls */}
                        <mesh position={[0, 0.55, td * 0.48]}>
                          <boxGeometry args={[tw + 0.2, 1.0, 0.48]} />
                          <meshStandardMaterial color={colColor} roughness={0.8} />
                        </mesh>
                        <mesh position={[0, 0.55, -td * 0.48]}>
                          <boxGeometry args={[tw + 0.2, 1.0, 0.48]} />
                          <meshStandardMaterial color={colColor} roughness={0.8} />
                        </mesh>
                        <mesh position={[tw * 0.48, 0.55, 0]}>
                          <boxGeometry args={[0.48, 1.0, td + 0.2]} />
                          <meshStandardMaterial color={colColor} roughness={0.8} />
                        </mesh>
                        <mesh position={[-tw * 0.48, 0.55, 0]}>
                          <boxGeometry args={[0.48, 1.0, td + 0.2]} />
                          <meshStandardMaterial color={colColor} roughness={0.8} />
                        </mesh>
                        <mesh position={[0, -0.18, 0]}>
                          <boxGeometry args={[tw + 0.3, 0.32, td + 0.3]} />
                          <meshStandardMaterial
                            color={b.roofTrimColor}
                            emissive={b.roofTrimColor}
                            emissiveIntensity={1.6}
                            toneMapped={false}
                          />
                        </mesh>

                        {arch === 'glassTower' && (
                          <group position={[tw * 0.26, 0.16, td * 0.26]}>
                            <mesh position={[0, 5.4, 0]}>
                              <cylinderGeometry args={[0.08, 0.24, 10.8, 6]} />
                              <meshStandardMaterial color="#cbd5e1" metalness={0.82} roughness={0.25} />
                            </mesh>
                            <mesh position={[0, 11.0, 0]}>
                              <sphereGeometry args={[0.52, 8, 8]} />
                              <meshBasicMaterial ref={beaconMatRef} color="#ff3b5c" toneMapped={false} />
                            </mesh>
                          </group>
                        )}

                        {arch === 'concreteMidrise' && (
                          /* Rooftop Cylindrical Water Tower on Stilts */
                          <group position={[tw * 0.24, 0.16, -td * 0.22]}>
                            <mesh position={[0, 3.6, 0]} castShadow>
                              <cylinderGeometry args={[2.1, 2.1, 3.2, 12]} />
                              <meshStandardMaterial color="#785842" roughness={0.85} />
                            </mesh>
                            <mesh position={[0, 5.7, 0]}>
                              <coneGeometry args={[2.25, 1.4, 12]} />
                              <meshStandardMaterial color="#334155" roughness={0.7} />
                            </mesh>
                            {[-1.2, 1.2].map((lx, li) => (
                              <mesh key={`wtl-${li}`} position={[lx, 1.1, 0]}>
                                <boxGeometry args={[0.26, 2.2, 0.26]} />
                                <meshStandardMaterial color="#1e293b" metalness={0.75} />
                              </mesh>
                            ))}
                          </group>
                        )}

                        {arch === 'commercialPlaza' && (
                          /* Arched Translucent Rooftop Skylight */
                          <mesh position={[0, 1.8, 0]} rotation={[0, 0, Math.PI / 2]}>
                            <cylinderGeometry args={[tw * 0.26, tw * 0.26, td * 0.62, 14, 1, false, 0, Math.PI]} />
                            <meshStandardMaterial
                              color="#bae6fd"
                              emissive="#38bdf8"
                              emissiveIntensity={0.65}
                              transparent
                              opacity={0.74}
                              metalness={0.85}
                              roughness={0.14}
                            />
                          </mesh>
                        )}

                        {arch === 'twinSpire' && (
                          /* Twin Exoskeleton Rooftop Spires */
                          <>
                            {[-tw * 0.24, tw * 0.24].map((sx, si) => (
                              <group key={`tsp-${si}`} position={[sx, 0.16, 0]}>
                                <mesh position={[0, 7.2, 0]}>
                                  <cylinderGeometry args={[0.1, 0.45, 14.4, 6]} />
                                  <meshStandardMaterial color="#94a3b8" metalness={0.86} roughness={0.22} />
                                </mesh>
                                <mesh position={[0, 14.6, 0]}>
                                  <sphereGeometry args={[0.48, 8, 8]} />
                                  <meshBasicMaterial color={b.roofTrimColor} toneMapped={false} />
                                </mesh>
                              </group>
                            ))}
                          </>
                        )}
                      </group>
                    )}
                  </group>
                );
              })}

              {/* Rooftop / Facade Neon Holo-Billboard */}
              {b.hasBillboard && (
                <group position={bbPos} rotation={[0, bbRotY, 0]}>
                  <mesh position={[0, 0, -0.09]}>
                    <boxGeometry args={[bbWidth + 0.35, 3.6, 0.16]} />
                    <meshStandardMaterial color="#1e293b" metalness={0.75} roughness={0.35} />
                  </mesh>
                  <mesh
                    material={
                      billboardMaterials[
                        (b.billboardIdx ?? 0) % billboardMaterials.length
                      ]
                    }>
                    <planeGeometry args={[bbWidth, 3.2]} />
                  </mesh>
                </group>
              )}
            </group>

            {/* Permanent Jagged 3D Rubble Mound, Bent Steel I-Beams & Broken Concrete Slabs (Revealed on Shatter Collapse!) */}
            <group
              ref={(el) => {
                rubbleMoundRefs.current[bIdx] = el;
              }}
              position={[b.x, 0, b.z]}
              visible={false}>
              <mesh position={[0, rubbleH * 0.44, 0]} receiveShadow castShadow>
                <cylinderGeometry
                  args={[
                    Math.min(b.w, b.d) * 0.4,
                    Math.min(b.w, b.d) * 0.58,
                    rubbleH * 0.92,
                    9,
                  ]}
                />
                <meshStandardMaterial color="#2f3744" roughness={0.96} metalness={0.08} />
              </mesh>
              {[
                [-b.w * 0.22, rubbleH * 0.65, -b.d * 0.16, 0.35, 0.4, -0.28, b.w * 0.46, 0.85, b.d * 0.38],
                [b.w * 0.2, rubbleH * 0.58, b.d * 0.18, -0.42, 0.8, 0.32, b.w * 0.44, 0.8, b.d * 0.36],
                [b.w * 0.14, rubbleH * 0.82, -b.d * 0.2, 0.25, -0.6, 0.44, b.w * 0.34, 0.72, b.d * 0.32],
                [-b.w * 0.18, rubbleH * 0.52, b.d * 0.22, -0.28, 1.1, -0.36, b.w * 0.38, 0.78, b.d * 0.34],
              ].map((sl, si) => (
                <mesh
                  key={`rslab-${bIdx}-${si}`}
                  position={[sl[0], sl[1], sl[2]]}
                  rotation={[sl[3], sl[4], sl[5]]}
                  castShadow
                  receiveShadow>
                  <boxGeometry args={[sl[6], sl[7], sl[8]]} />
                  <meshStandardMaterial
                    color={si % 2 === 0 ? '#475569' : '#1e293b'}
                    roughness={0.94}
                    metalness={0.12}
                  />
                </mesh>
              ))}
              {[
                [-b.w * 0.14, rubbleH + 1.5, -b.d * 0.1, 0.42, 0.2, -0.55],
                [b.w * 0.18, rubbleH + 1.9, b.d * 0.12, -0.52, 0.6, 0.38],
                [0, rubbleH + 2.2, -b.d * 0.18, 0.62, -0.3, 0.28],
                [-b.w * 0.2, rubbleH + 1.3, b.d * 0.16, -0.35, 1.0, -0.48],
                [b.w * 0.08, rubbleH + 1.7, 0.08, 0.22, 0.8, 0.64],
              ].map((bm, bi) => (
                <mesh
                  key={`rbeam-${bIdx}-${bi}`}
                  position={[bm[0], bm[1], bm[2]]}
                  rotation={[bm[3], bm[4], bm[5]]}
                  castShadow>
                  <boxGeometry args={[0.45, 6.6, 0.45]} />
                  <meshStandardMaterial color="#181c26" roughness={0.48} metalness={0.84} />
                </mesh>
              ))}
            </group>
          </React.Fragment>
        );
      })}

      {/* Instanced Streetlamps & Rooftop HVAC Units (shadows OFF on small decorative props!) */}
      <instancedMesh
        ref={lampPolesRef}
        args={[undefined, undefined, Math.max(1, CITY_LAYOUT.lamps.length)]}
        castShadow={false}
        receiveShadow={false}>
        <cylinderGeometry args={[0.09, 0.16, 7.2, 8]} />
        <meshStandardMaterial color="#273142" metalness={0.72} roughness={0.35} />
      </instancedMesh>
      <instancedMesh
        ref={lampBulbsRef}
        args={[undefined, undefined, Math.max(1, CITY_LAYOUT.lamps.length)]}
        castShadow={false}
        receiveShadow={false}>
        <sphereGeometry args={[0.36, 8, 8]} />
        <meshBasicMaterial color="#fef08a" toneMapped={false} />
      </instancedMesh>
      <instancedMesh
        ref={hvacBoxesRef}
        args={[undefined, undefined, Math.max(1, CITY_LAYOUT.hvacUnits.length)]}
        castShadow={false}
        receiveShadow={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#64748b" roughness={0.62} metalness={0.48} />
      </instancedMesh>

      {/* Distant Outer Skyline Silhouette Ring */}
      {skylineRing.map((s, idx) => (
        <mesh key={`sky-${idx}`} position={[s.x, s.h / 2, s.z]}>
          <boxGeometry args={[s.w, s.h, s.d]} />
          <meshStandardMaterial color="#352a4d" roughness={0.95} />
        </mesh>
      ))}
    </group>
  );
});
