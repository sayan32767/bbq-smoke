import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TERRACE, LAYOUT } from '../terrace/terraceConfig.js';

function standard(color, extra = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.78, metalness: 0.04, ...extra });
}

// Builds the 3D terrace: barbecue grill, sauce table, speaker, and string lights.
// Drag to orbit, scroll to zoom. Sizes and positions come from terraceConfig.js.
export default function TerraceScene() {
  const mountRef = useRef(null);
  const navigate = useNavigate();
  const [hoverTip, setHoverTip] = useState(null);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return undefined;

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true });
    } catch {
      mount.innerHTML = '';
      const note = document.createElement('p');
      note.className = 'room-fallback';
      note.textContent = 'This browser cannot show the 3D terrace. Try another browser.';
      mount.appendChild(note);
      return undefined;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.domElement.className = 'room-webgl';
    renderer.domElement.setAttribute('aria-hidden', 'true');
    mount.innerHTML = '';
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#f7ddb4');

    const camera = new THREE.PerspectiveCamera(72, 1, 0.1, 120);
    camera.position.set(1.6, 1.8, 1.9);

    // Lights: warm evening sun and a soft fill.
    scene.add(new THREE.HemisphereLight(0xfff2da, 0x7a5c3e, 1.05));
    const sun = new THREE.DirectionalLight(0xffe2b8, 1.65);
    sun.position.set(5, 8, 6);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -8;
    sun.shadow.camera.right = 8;
    sun.shadow.camera.top = 8;
    sun.shadow.camera.bottom = -8;
    sun.shadow.camera.near = 0.5;
    sun.shadow.camera.far = 25;
    scene.add(sun);

    const halfW = TERRACE.width / 2;
    const halfD = TERRACE.depth / 2;

    function addBox(parent, size, material, position, rotation = null) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(size[0], size[1], size[2]), material);
      mesh.position.set(position[0], position[1], position[2]);
      if (rotation) mesh.rotation.set(rotation[0], rotation[1], rotation[2]);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      parent.add(mesh);
      return mesh;
    }

    function addCylinder(parent, radiusTop, radiusBottom, height, material, position, rotation = null, segments = 20) {
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radiusTop, radiusBottom, height, segments), material);
      mesh.position.set(position[0], position[1], position[2]);
      if (rotation) mesh.rotation.set(rotation[0], rotation[1], rotation[2]);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      parent.add(mesh);
      return mesh;
    }

    function addSphere(parent, radius, material, position, segments = 16) {
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, segments, segments), material);
      mesh.position.set(position[0], position[1], position[2]);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      parent.add(mesh);
      return mesh;
    }

    /* ---------------------------- Terrace shell ---------------------------- */
    // Under-slab and tiled floor.
    addBox(scene, [TERRACE.width + 0.3, 0.12, TERRACE.depth + 0.3], standard(0x6b3f28), [0, -0.08, 0]);
    const tileA = standard(0xd9a273);
    const tileB = standard(0xc98c5c);
    const cols = Math.round(TERRACE.width / TERRACE.tile);
    const rows = Math.round(TERRACE.depth / TERRACE.tile);
    for (let ix = 0; ix < cols; ix += 1) {
      for (let iz = 0; iz < rows; iz += 1) {
        const px = -halfW + (ix + 0.5) * (TERRACE.width / cols);
        const pz = -halfD + (iz + 0.5) * (TERRACE.depth / rows);
        addBox(scene, [TERRACE.width / cols - 0.02, 0.04, TERRACE.depth / rows - 0.02], (ix + iz) % 2 === 0 ? tileA : tileB, [px, 0.0, pz]);
      }
    }

    // Back wall of the house (single-sided plane facing the terrace).
    const wallMat = standard(0xf0dfc4);
    const backWall = new THREE.Mesh(new THREE.PlaneGeometry(TERRACE.width, TERRACE.height), wallMat);
    backWall.position.set(0, TERRACE.height / 2, -halfD);
    backWall.receiveShadow = true;
    scene.add(backWall);

    // Door on the back wall.
    const doorX = -2.45;
    addBox(scene, [1.0, 2.12, 0.06], standard(0x7a4a2c), [doorX, 1.06, -halfD + 0.04]);
    addBox(scene, [0.82, 1.02, 0.03], standard(0x865334), [doorX, 1.52, -halfD + 0.08]);
    addBox(scene, [0.82, 0.9, 0.03], standard(0x865334), [doorX, 0.49, -halfD + 0.08]);
    addCylinder(scene, 0.035, 0.035, 0.12, standard(0xd8b25a, { metalness: 0.5, roughness: 0.35 }), [doorX + 0.33, 1.04, -halfD + 0.13], [Math.PI / 2, 0, 0]);

    // Warm glowing window on the back wall.
    addBox(scene, [1.55, 1.15, 0.05], standard(0x5c3b22), [1.15, 1.85, -halfD + 0.04]);
    addBox(
      scene,
      [1.4, 1.0, 0.04],
      standard(0xffd98a, { emissive: 0xffc766, emissiveIntensity: 0.75 }),
      [1.15, 1.85, -halfD + 0.08]
    );
    addBox(scene, [0.05, 1.0, 0.05], standard(0x5c3b22), [1.15, 1.85, -halfD + 0.1]);
    addBox(scene, [1.4, 0.05, 0.05], standard(0x5c3b22), [1.15, 1.85, -halfD + 0.1]);

    // Low side and front walls (parapets) with a dark top rail.
    const parapetMat = standard(0xe6d6b8);
    const railMat = standard(0x2b2f3a, { metalness: 0.45, roughness: 0.45 });
    const p = TERRACE.parapet;
    addBox(scene, [0.14, p, TERRACE.depth], parapetMat, [-halfW, p / 2, 0]);
    addBox(scene, [0.14, p, TERRACE.depth], parapetMat, [halfW, p / 2, 0]);
    addBox(scene, [TERRACE.width, p, 0.14], parapetMat, [0, p / 2, halfD]);
    addBox(scene, [0.2, 0.06, TERRACE.depth + 0.2], railMat, [-halfW, p + 0.03, 0]);
    addBox(scene, [0.2, 0.06, TERRACE.depth + 0.2], railMat, [halfW, p + 0.03, 0]);
    addBox(scene, [TERRACE.width + 0.2, 0.06, 0.2], railMat, [0, p + 0.03, halfD]);

    /* ------------------------------ Barbecue grill ------------------------ */
    const grill = new THREE.Group();
    grill.position.set(LAYOUT.grill.x, 0, LAYOUT.grill.z);
    scene.add(grill);

    const darkMetal = standard(0x272b33, { metalness: 0.45, roughness: 0.5 });
    addBox(grill, [1.4, 0.74, 0.62], darkMetal, [0, 0.37, 0]);
    addBox(grill, [0.36, 0.05, 0.56], standard(0x3a3f47, { metalness: 0.4, roughness: 0.5 }), [-0.88, 0.78, 0]);
    addBox(grill, [0.36, 0.05, 0.56], standard(0x3a3f47, { metalness: 0.4, roughness: 0.5 }), [0.88, 0.78, 0]);
    // Drawer handle and knobs.
    addBox(grill, [0.9, 0.04, 0.05], standard(0x8a9099, { metalness: 0.6, roughness: 0.35 }), [0, 0.56, 0.34]);
    addCylinder(grill, 0.045, 0.045, 0.05, standard(0xd9342b), [-0.32, 0.28, 0.34], [Math.PI / 2, 0, 0]);
    addCylinder(grill, 0.045, 0.045, 0.05, standard(0x8a9099, { metalness: 0.6, roughness: 0.35 }), [-0.05, 0.28, 0.34], [Math.PI / 2, 0, 0]);

    // Charcoal bed and glowing coals.
    addBox(grill, [1.2, 0.14, 0.46], standard(0x181818, { roughness: 0.95 }), [0, 0.81, 0]);
    const coals = [];
    const coalMat = standard(0x2a1a14, { emissive: 0xff5a1f, emissiveIntensity: 1.0, roughness: 0.9 });
    for (let i = 0; i < 12; i += 1) {
      const cx = -0.48 + (i % 6) * 0.19 + ((i % 2) * 0.04);
      const cz = i < 6 ? -0.1 : 0.1;
      const coal = addBox(grill, [0.11, 0.06, 0.1], coalMat.clone(), [cx, 0.9, cz], [0.2 * (i % 3), i * 0.6, 0.1]);
      coals.push(coal);
    }

    // Grate bars.
    const grateMat = standard(0x9aa1ab, { metalness: 0.7, roughness: 0.35 });
    for (let i = 0; i < 11; i += 1) {
      addBox(grill, [0.025, 0.02, 0.5], grateMat, [-0.55 + i * 0.11, 0.98, 0]);
    }
    addBox(grill, [1.24, 0.03, 0.03], grateMat, [0, 0.98, 0.25]);
    addBox(grill, [1.24, 0.03, 0.03], grateMat, [0, 0.98, -0.25]);

    // Skewers and a patty on the grate.
    for (const [sx, sz] of [
      [-0.28, 0.06],
      [0.02, -0.04],
      [0.3, 0.07],
    ]) {
      addCylinder(grill, 0.008, 0.008, 0.56, standard(0xd9b98a), [sx, 1.02, sz], [Math.PI / 2, 0, 0], 8);
      addBox(grill, [0.1, 0.05, 0.09], standard(0x9c4a2a), [sx, 1.03, sz - 0.08]);
      addBox(grill, [0.08, 0.05, 0.08], standard(0x4f8f3a), [sx, 1.03, sz + 0.04]);
      addBox(grill, [0.09, 0.05, 0.09], standard(0xd8a13c), [sx, 1.03, sz + 0.15]);
    }
    addCylinder(grill, 0.13, 0.13, 0.045, standard(0x6b3a22), [-0.05, 1.02, 0.16]);

    // Smoke puffs rising from the grill.
    const smokePuffs = [];
    for (let i = 0; i < 6; i += 1) {
      const puffMat = new THREE.MeshStandardMaterial({
        color: 0xf7f1e4,
        transparent: true,
        opacity: 0.4,
        roughness: 1,
        depthWrite: false,
      });
      const puff = addSphere(grill, 0.16, puffMat, [0, 1.0, 0], 12);
      puff.castShadow = false;
      puff.userData = { phase: i / 6, drift: (i % 3 - 1) * 0.18 };
      smokePuffs.push(puff);
    }

    /* ------------------------------ Sauce table --------------------------- */
    const prep = new THREE.Group();
    prep.position.set(LAYOUT.prepTable.x, 0, LAYOUT.prepTable.z);
    scene.add(prep);

    const woodMat = standard(0x9a623d);
    addBox(prep, [1.75, 0.07, 0.72], woodMat, [0, 0.87, 0]);
    for (const [lx, lz] of [
      [-0.78, -0.28],
      [0.78, -0.28],
      [-0.78, 0.28],
      [0.78, 0.28],
    ]) {
      addBox(prep, [0.07, 0.84, 0.07], woodMat, [lx, 0.42, lz]);
    }
    // Lower shelf with spare plates.
    addBox(prep, [1.6, 0.04, 0.55], standard(0x865334), [0, 0.28, 0]);
    for (let i = 0; i < 4; i += 1) {
      addCylinder(prep, 0.14, 0.14, 0.025, standard(0xf5efe2), [-0.45, 0.32 + i * 0.027, 0.05]);
    }

    // Sauce bowls.
    const bowls = [
      { x: -0.55, color: 0xc0392b },
      { x: -0.2, color: 0xd9a13c },
      { x: 0.15, color: 0x4f8f3a },
      { x: 0.48, color: 0x7a3b1f },
    ];
    for (const bowl of bowls) {
      addCylinder(prep, 0.15, 0.11, 0.1, standard(0xf2e6cf), [bowl.x, 0.96, 0.06]);
      addCylinder(prep, 0.125, 0.125, 0.025, standard(bowl.color, { roughness: 0.3 }), [bowl.x, 1.005, 0.06]);
    }
    // Sauce bottles and a cutting board on the right.
    const bottleColors = [0xc0392b, 0xe0a52c, 0x2f6e4f];
    bottleColors.forEach((color, i) => {
      addCylinder(prep, 0.055, 0.065, 0.28, standard(color, { roughness: 0.35 }), [0.72, 1.05, -0.16 + i * 0.16]);
      addCylinder(prep, 0.025, 0.035, 0.07, standard(0xf5efe2), [0.72, 1.22, -0.16 + i * 0.16]);
    });
    addBox(prep, [0.46, 0.04, 0.32], standard(0xc89a6a), [-0.72, 0.925, -0.12]);
    addCylinder(prep, 0.03, 0.03, 0.3, standard(0x8a9099, { metalness: 0.6, roughness: 0.3 }), [-0.46, 0.94, -0.12], [0, 0, Math.PI / 2]);

    /* --------------------------------- Speaker ---------------------------- */
    const speaker = new THREE.Group();
    speaker.position.set(LAYOUT.speaker.x, 0, LAYOUT.speaker.z);
    speaker.rotation.y = -0.5;
    scene.add(speaker);

    addCylinder(speaker, 0.3, 0.34, 0.06, darkMetal, [0, 0.03, 0]);
    addCylinder(speaker, 0.035, 0.035, 1.1, darkMetal, [0, 0.58, 0]);
    addBox(speaker, [0.5, 0.78, 0.42], standard(0x1c2028, { roughness: 0.6 }), [0, 1.5, 0]);
    const speakerMat = standard(0x3b4250, { metalness: 0.3, roughness: 0.5 });
    addCylinder(speaker, 0.16, 0.16, 0.06, speakerMat, [0, 1.68, 0.22], [Math.PI / 2, 0, 0]);
    addCylinder(speaker, 0.16, 0.16, 0.06, speakerMat, [0, 1.32, 0.22], [Math.PI / 2, 0, 0]);
    addCylinder(speaker, 0.09, 0.09, 0.07, standard(0x111318), [0, 1.68, 0.24], [Math.PI / 2, 0, 0]);
    addCylinder(speaker, 0.09, 0.09, 0.07, standard(0x111318), [0, 1.32, 0.24], [Math.PI / 2, 0, 0]);
    const ledMat = standard(0x33e0ff, { emissive: 0x33e0ff, emissiveIntensity: 1.2 });
    addBox(speaker, [0.34, 0.035, 0.03], ledMat, [0, 1.97, 0.19]);

    /* --------------------------- Dining table + stools -------------------- */
    const dining = new THREE.Group();
    dining.position.set(LAYOUT.dining.x, 0, LAYOUT.dining.z);
    scene.add(dining);

    addCylinder(dining, 0.62, 0.62, 0.05, standard(0xa9774c), [0, 0.76, 0]);
    addCylinder(dining, 0.06, 0.06, 0.72, standard(0x4a3828), [0, 0.38, 0]);
    addCylinder(dining, 0.34, 0.38, 0.05, standard(0x4a3828), [0, 0.025, 0]);
    for (const [sx, sz] of [
      [-0.85, 0.1],
      [0.85, 0.1],
      [0, -0.85],
    ]) {
      addCylinder(dining, 0.2, 0.2, 0.05, standard(0xd9342b), [sx, 0.47, sz]);
      addCylinder(dining, 0.035, 0.045, 0.45, standard(0x2b2f33, { metalness: 0.4 }), [sx, 0.24, sz]);
    }
    // Plates and cups on the table.
    for (const [px, pz] of [
      [-0.25, 0.12],
      [0.24, -0.14],
    ]) {
      addCylinder(dining, 0.14, 0.14, 0.02, standard(0xf5efe2), [px, 0.795, pz]);
      addCylinder(dining, 0.045, 0.04, 0.11, standard(0xd9a13c), [px + 0.22, 0.85, pz + 0.08]);
    }

    /* ------------------------------- Plants ------------------------------- */
    for (const [px, pz, scale] of [
      [-halfW + 0.45, halfD - 0.5, 1],
      [halfW - 0.45, halfD - 0.45, 0.85],
    ]) {
      const plant = new THREE.Group();
      plant.position.set(px, 0, pz);
      scene.add(plant);
      addCylinder(plant, 0.2 * scale, 0.15 * scale, 0.36 * scale, standard(0xb5653a), [0, 0.18 * scale, 0]);
      addSphere(plant, 0.3 * scale, standard(0x3f7a3c), [0, 0.62 * scale, 0]);
      addSphere(plant, 0.24 * scale, standard(0x4c8f46), [0.15 * scale, 0.8 * scale, 0.05 * scale]);
      addSphere(plant, 0.22 * scale, standard(0x356b33), [-0.14 * scale, 0.78 * scale, -0.04 * scale]);
    }

    /* ----------------------------- String lights -------------------------- */
    const bulbMat = standard(0xffe08a, { emissive: 0xffc94d, emissiveIntensity: 1.1 });
    const bulbs = [];
    function addStringLights(a, b, sag) {
      const count = 13;
      for (let i = 0; i <= count; i += 1) {
        const t = i / count;
        const x = a[0] + (b[0] - a[0]) * t;
        const z = a[2] + (b[2] - a[2]) * t;
        const y = a[1] + (b[1] - a[1]) * t - Math.sin(Math.PI * t) * sag;
        const bulb = addSphere(scene, 0.055, bulbMat.clone(), [x, y, z], 10);
        bulb.castShadow = false;
        bulbs.push(bulb);
      }
    }
    addStringLights([-halfW + 0.05, 2.35, -halfD + 0.05], [halfW - 0.05, 2.3, halfD - 0.05], 0.4);
    addStringLights([halfW - 0.05, 2.35, -halfD + 0.05], [-halfW + 0.05, 2.3, halfD - 0.05], 0.35);

    /* ----------------------------- Controls ------------------------------ */
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 1.05, -0.15);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.enablePan = false;
    controls.minDistance = 0.5;
    controls.maxDistance = 4.2;
    controls.minPolarAngle = 0.5;
    controls.maxPolarAngle = Math.PI / 2 - 0.05;
    controls.minAzimuthAngle = -Math.PI;
    controls.maxAzimuthAngle = Math.PI;
    controls.update();

    function resize() {
      const width = mount.clientWidth || 640;
      const height = mount.clientHeight || 440;
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    }
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(mount);

    const clock = new THREE.Clock();
    renderer.setAnimationLoop(() => {
      const t = clock.getElapsedTime();

      // Coal glow flicker.
      coals.forEach((coal, i) => {
        coal.material.emissiveIntensity = 0.85 + 0.35 * Math.sin(t * 3 + i * 1.7);
      });

      // Speaker light pulse.
      ledMat.emissiveIntensity = 0.7 + 0.6 * Math.abs(Math.sin(t * 2.4));

      // String lights gently twinkle.
      bulbs.forEach((bulb, i) => {
        bulb.material.emissiveIntensity = 0.9 + 0.25 * Math.sin(t * 1.8 + i * 0.7);
      });

      // Smoke rises, fades, and resets.
      smokePuffs.forEach((puff) => {
        const frac = (t * 0.28 + puff.userData.phase) % 1;
        puff.position.set(puff.userData.drift * frac, 1.05 + frac * 1.5, 0.05 + puff.userData.drift * 0.4 * frac);
        const scale = 0.55 + frac * 1.1;
        puff.scale.set(scale, scale, scale);
        puff.material.opacity = 0.42 * (1 - frac);
      });

      controls.update();
      const insideX = halfW - 0.25;
      const insideZMin = -halfD + 0.25;
      const insideZMax = halfD - 0.25;
      camera.position.x = Math.min(insideX, Math.max(-insideX, camera.position.x));
      camera.position.z = Math.min(insideZMax, Math.max(insideZMin, camera.position.z));
      camera.position.y = Math.min(TERRACE.height - 0.2, Math.max(0.5, camera.position.y));
      renderer.render(scene, camera);
    });

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downPos = null;

    function hitTarget(clientX, clientY) {
      const rect = renderer.domElement.getBoundingClientRect();
      if (!rect.width || !rect.height) return null;
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects([grill, speaker], true);
      if (hits.length === 0) return null;
      let node = hits[0].object;
      let kind = 'grill';
      while (node) {
        if (node === speaker) {
          kind = 'speaker';
          break;
        }
        if (node === grill) break;
        node = node.parent;
      }
      return {
        kind,
        x: Math.min(rect.width - 16, Math.max(16, clientX - rect.left)),
        y: Math.max(44, clientY - rect.top - 14),
      };
    }

    function onPointerMove(e) {
      const hit = hitTarget(e.clientX, e.clientY);
      if (hit) {
        renderer.domElement.style.cursor = 'pointer';
        setHoverTip(hit);
      } else {
        renderer.domElement.style.cursor = '';
        setHoverTip(null);
      }
    }

    function onPointerDown(e) {
      downPos = { x: e.clientX, y: e.clientY };
    }

    function onPointerUp(e) {
      if (!downPos) return;
      const dx = e.clientX - downPos.x;
      const dy = e.clientY - downPos.y;
      downPos = null;
      if (Math.hypot(dx, dy) > 6) return;
      const hit = hitTarget(e.clientX, e.clientY);
      if (!hit) return;
      if (hit.kind === 'speaker') navigate('/songs');
      else navigate('/order');
    }

    function onPointerLeave() {
      downPos = null;
      renderer.domElement.style.cursor = '';
      setHoverTip(null);
    }

    const dom = renderer.domElement;
    dom.addEventListener('pointermove', onPointerMove);
    dom.addEventListener('pointerdown', onPointerDown);
    dom.addEventListener('pointerup', onPointerUp);
    dom.addEventListener('pointerleave', onPointerLeave);

    return () => {
      dom.removeEventListener('pointermove', onPointerMove);
      dom.removeEventListener('pointerdown', onPointerDown);
      dom.removeEventListener('pointerup', onPointerUp);
      dom.removeEventListener('pointerleave', onPointerLeave);
      renderer.setAnimationLoop(null);
      observer.disconnect();
      controls.dispose();
      scene.traverse((object) => {
        if (object.isMesh) {
          object.geometry?.dispose();
          const materials = Array.isArray(object.material) ? object.material : [object.material];
          materials.forEach((material) => material?.dispose());
        }
      });
      renderer.dispose();
      if (renderer.domElement.parentNode === mount) mount.removeChild(renderer.domElement);
    };
  }, []);

  return (
    <div className="room-canvas" ref={mountRef} role="img" aria-label="3D view of the host's terrace">
      {hoverTip ? (
        <div className="room-tooltip" style={{ left: `${hoverTip.x}px`, top: `${hoverTip.y}px` }}>
          {hoverTip.kind === 'speaker' ? 'Click to request songs' : 'Click to order BBQ items'}
        </div>
      ) : null}
    </div>
  );
}
