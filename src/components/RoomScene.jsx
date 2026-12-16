import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { ROOM, COLORS, LAYOUT } from '../room/roomConfig.js';

function standard(color, extra = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.78, metalness: 0.04, ...extra });
}

// Draw on a 2D canvas and return a Three.js texture.
function canvasTexture(width, height, draw, repeatX = 1, repeatY = 1) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  draw(ctx, width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeatX, repeatY);
  texture.anisotropy = 4;
  return texture;
}

// White marble with soft grey veins.
function marbleTexture() {
  return canvasTexture(
    512,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = '#ece9e3';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 26; i += 1) {
        const baseY = (i / 26) * h * 1.4 - h * 0.2;
        ctx.strokeStyle = i % 3 === 0 ? 'rgba(150,150,150,0.35)' : 'rgba(178,178,176,0.28)';
        ctx.lineWidth = 1 + (i % 3);
        ctx.beginPath();
        for (let x = 0; x <= w; x += 16) {
          const y = baseY + Math.sin((x / w) * Math.PI * 2 + i * 1.7) * 34 + Math.sin(x * 0.07 + i) * 8;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      // Tile joints.
      ctx.strokeStyle = 'rgba(160,160,158,0.55)';
      ctx.lineWidth = 2;
      ctx.strokeRect(1, 1, w - 2, h - 2);
    },
    3,
    3
  );
}

// Bed sheet: white base with small red flowers.
function sheetTexture() {
  return canvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    // Red flower, drawn with five petals.
    const flower = (cx, cy, r) => {
      ctx.fillStyle = '#c9282a';
      for (let p = 0; p < 5; p += 1) {
        const a = (p / 5) * Math.PI * 2 - Math.PI / 2;
        ctx.beginPath();
        ctx.ellipse(cx + Math.cos(a) * r, cy + Math.sin(a) * r, r * 0.72, r * 0.72, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#e8833a';
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.45, 0, Math.PI * 2);
      ctx.fill();
    };
    for (let y = 16; y < h; y += 32) {
      for (let x = 16; x < w; x += 32) {
        const ox = (Math.floor(y / 32) % 2) * 16;
        flower(x + ox, y, 4.2);
      }
    }
  });
}

// Red curtain with soft vertical folds.
function curtainTexture() {
  return canvasTexture(256, 256, (ctx, w, h) => {
    for (let x = 0; x < w; x += 1) {
      const fold = 0.5 + 0.5 * Math.sin((x / w) * Math.PI * 12);
      const shade = 120 + fold * 70;
      ctx.fillStyle = `rgb(${shade + 60}, ${shade * 0.28}, ${shade * 0.26})`;
      ctx.fillRect(x, 0, 1, h);
    }
  });
}

// Blue game wallpaper for the monitor.
function screenTexture() {
  return canvasTexture(256, 144, (ctx, w, h) => {
    const grad = ctx.createRadialGradient(w * 0.5, h * 0.45, 8, w * 0.5, h * 0.5, w * 0.6);
    grad.addColorStop(0, '#5fd2ff');
    grad.addColorStop(0.45, '#1a64c8');
    grad.addColorStop(1, '#071633');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath();
    ctx.arc(w * 0.55, h * 0.48, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0a1b3d';
    ctx.fillRect(0, h - 26, w, 26);
    ctx.fillStyle = '#7fd6ff';
    ctx.fillRect(16, h - 20, 60, 12);
    ctx.fillRect(88, h - 20, 46, 12);
  });
}

// Small photo above the door.
function photoTexture() {
  return canvasTexture(96, 128, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#dfe7ee');
    grad.addColorStop(1, '#b9c6d4');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#d9a382';
    ctx.beginPath();
    ctx.arc(w / 2, h * 0.42, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2b2b3a';
    ctx.beginPath();
    ctx.arc(w / 2, h * 0.34, 18, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#c95c6a';
    ctx.fillRect(w / 2 - 26, h * 0.6, 52, 40);
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, h - 10, w, 10);
  });
}

// Printed cloth cover with delicate wavy lines and soft fabric grain on the cabinet.
function coverTexture() {
  return canvasTexture(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#f3ede0';
      ctx.fillRect(0, 0, w, h);
      // Subtle linen weave.
      ctx.strokeStyle = 'rgba(180, 168, 145, 0.14)';
      ctx.lineWidth = 1;
      for (let i = 0; i < w; i += 6) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i, h);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, i);
        ctx.lineTo(w, i);
        ctx.stroke();
      }
      const colours = ['rgba(77, 138, 46, 0.55)', 'rgba(216, 174, 42, 0.55)', 'rgba(63, 122, 54, 0.55)'];
      for (let row = 0; row < 10; row += 1) {
        ctx.strokeStyle = colours[row % colours.length];
        ctx.lineWidth = 3;
        ctx.beginPath();
        for (let x = 0; x <= w; x += 8) {
          const y = row * 25.6 + 12 + Math.sin((x / w) * Math.PI * 4 + row * 1.3) * 5.5;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    },
    3,
    3
  );
}

// Builds the 3D bedroom. Drag to orbit, scroll to zoom.
// The scene reads sizes and positions from roomConfig.js.
export default function RoomScene() {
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
      note.textContent = 'This browser cannot show the 3D room. Try another browser.';
      mount.appendChild(note);
      return undefined;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.domElement.className = 'room-webgl';
    renderer.domElement.setAttribute('aria-hidden', 'true');
    mount.innerHTML = '';
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#f4ead2');

    const camera = new THREE.PerspectiveCamera(72, 1, 0.1, 100);
    camera.position.set(0.7, 1.75, 1.45);

    // Lights.
    scene.add(new THREE.HemisphereLight(0xfff8e6, 0x8a7a66, 1.25));
    const sun = new THREE.DirectionalLight(0xfff1d6, 1.45);
    sun.position.set(2.5, 7, 5.5);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -6;
    sun.shadow.camera.right = 6;
    sun.shadow.camera.top = 6;
    sun.shadow.camera.bottom = -6;
    sun.shadow.camera.near = 0.5;
    sun.shadow.camera.far = 20;
    scene.add(sun);
    // White tube light glow.
    const tube = new THREE.PointLight(0xf2f6ff, 22, 11, 2);
    tube.position.set(LAYOUT.tubeLight.x + 0.45, LAYOUT.tubeLight.y, LAYOUT.tubeLight.z);
    scene.add(tube);
    // Warm room lamp.
    const lamp = new THREE.PointLight(0xffcf8a, 10, 9, 2);
    lamp.position.set(0.2, 2.2, 1.2);
    scene.add(lamp);

    const pickables = [];

    function addBox(parent, size, material, position, id = null) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(size[0], size[1], size[2]), material);
      mesh.position.set(position[0], position[1], position[2]);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      if (id) {
        mesh.userData.furnitureId = id;
        pickables.push(mesh);
      }
      parent.add(mesh);
      return mesh;
    }

    function addCylinder(parent, radiusTop, radiusBottom, height, material, position, id = null, radial = 20) {
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radiusTop, radiusBottom, height, radial), material);
      mesh.position.set(position[0], position[1], position[2]);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      if (id) {
        mesh.userData.furnitureId = id;
        pickables.push(mesh);
      }
      parent.add(mesh);
      return mesh;
    }

    // A flat panel with rounded corners, used for the bed and the cornice.
    function roundedSlab(parent, width, depth, height, radius, material, position) {
      const shape = new THREE.Shape();
      const x = -width / 2;
      const y = -depth / 2;
      shape.moveTo(x + radius, y);
      shape.lineTo(x + width - radius, y);
      shape.quadraticCurveTo(x + width, y, x + width, y + radius);
      shape.lineTo(x + width, y + depth - radius);
      shape.quadraticCurveTo(x + width, y + depth, x + width - radius, y + depth);
      shape.lineTo(x + radius, y + depth);
      shape.quadraticCurveTo(x, y + depth, x, y + depth - radius);
      shape.lineTo(x, y + radius);
      shape.quadraticCurveTo(x, y, x + radius, y);
      const mesh = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false }), material);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(position[0], position[1], position[2]);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      parent.add(mesh);
      return mesh;
    }

    function furniture(id) {
      const group = new THREE.Group();
      scene.add(group);
      return group;
    }

    /* ----------------------------- Room shell ----------------------------- */
    const W = ROOM.width;
    const D = ROOM.depth;
    const H = ROOM.height;
    const halfW = W / 2;
    const halfD = D / 2;
    const cz = ROOM.zCenter;
    const backZ = cz - halfD;
    const frontZ = cz + halfD;

    // Marble floor.
    const floorMat = new THREE.MeshStandardMaterial({
      map: marbleTexture(),
      roughness: 0.28,
      metalness: 0.08,
    });
    addBox(scene, [W, 0.12, D], floorMat, [0, -0.06, cz]);

    // Walls are single-sided planes that face into the room. From outside they are
    // invisible, so no wall blocks the camera or the furniture.
    const backWallMat = standard(COLORS.greenWall, { roughness: 0.9 });
    const backWall = new THREE.Mesh(new THREE.PlaneGeometry(W, H), backWallMat);
    backWall.position.set(0, H / 2, backZ);
    backWall.receiveShadow = true;
    scene.add(backWall);

    const leftWallMat = standard(COLORS.yellowWall, { roughness: 0.9 });
    const leftWall = new THREE.Mesh(new THREE.PlaneGeometry(D, H), leftWallMat);
    leftWall.rotation.y = Math.PI / 2;
    leftWall.position.set(-halfW, H / 2, cz);
    leftWall.receiveShadow = true;
    scene.add(leftWall);

    const rightWallMat = standard(COLORS.rightWall, { roughness: 0.9 });
    const rightWall = new THREE.Mesh(new THREE.PlaneGeometry(D, H), rightWallMat);
    rightWall.rotation.y = -Math.PI / 2;
    rightWall.position.set(halfW, H / 2, cz);
    rightWall.receiveShadow = true;
    scene.add(rightWall);

    // White ceiling with a soft pink trim line.
    const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(W, D), standard(COLORS.ceiling, { roughness: 0.95 }));
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.set(0, H, cz);
    scene.add(ceiling);
    const trimMat = standard(COLORS.trim);
    addBox(scene, [W, 0.1, 0.05], trimMat, [0, H - 0.08, backZ + 0.03]);
    addBox(scene, [0.05, 0.1, D], trimMat, [-halfW + 0.03, H - 0.08, cz]);
    addBox(scene, [W, 0.05, 0.03], standard(0xf7e9e4), [0, H - 0.02, backZ + 0.08]);

    // Fourth wall at the front, facing into the room.
    const frontWall = new THREE.Mesh(
      new THREE.PlaneGeometry(W, H),
      standard(COLORS.yellowWall, { roughness: 0.9 })
    );
    frontWall.rotation.y = Math.PI;
    frontWall.position.set(0, H / 2, frontZ);
    frontWall.receiveShadow = true;
    scene.add(frontWall);
    addBox(scene, [W, 0.1, 0.05], trimMat, [0, H - 0.08, frontZ - 0.03]);
    addBox(scene, [0.05, 0.1, D], trimMat, [halfW - 0.03, H - 0.08, cz]);

    // Big window on the front wall, opposite the computer.
    const fWinX = -0.5;
    const fWinY = 1.5;
    const fWinW = 1.3;
    const fWinH = 1.1;
    const fFrameMat = standard(0x8c6a3a);
    addBox(scene, [fWinW + 0.12, 0.07, 0.06], fFrameMat, [fWinX, fWinY + fWinH / 2 + 0.035, frontZ - 0.04]);
    addBox(scene, [fWinW + 0.12, 0.07, 0.06], fFrameMat, [fWinX, fWinY - fWinH / 2 - 0.035, frontZ - 0.04]);
    addBox(scene, [0.07, fWinH + 0.14, 0.06], fFrameMat, [fWinX - fWinW / 2 - 0.035, fWinY, frontZ - 0.04]);
    addBox(scene, [0.07, fWinH + 0.14, 0.06], fFrameMat, [fWinX + fWinW / 2 + 0.035, fWinY, frontZ - 0.04]);
    addBox(
      scene,
      [fWinW, fWinH, 0.02],
      standard(0xdff0fb, { emissive: 0xbfe0f2, emissiveIntensity: 0.55, roughness: 0.15, metalness: 0.2 }),
      [fWinX, fWinY, frontZ - 0.025]
    );
    addBox(scene, [0.05, fWinH, 0.04], fFrameMat, [fWinX, fWinY, frontZ - 0.03]);
    addBox(scene, [0.04, fWinH, 0.035], fFrameMat, [fWinX - fWinW / 4, fWinY, frontZ - 0.03]);
    addBox(scene, [0.04, fWinH, 0.035], fFrameMat, [fWinX + fWinW / 4, fWinY, frontZ - 0.03]);
    addBox(scene, [fWinW, 0.04, 0.035], fFrameMat, [fWinX, fWinY, frontZ - 0.03]);

    // Exit door on the front wall, near the dressing unit with the arch mirror.
    const exitX = 1.15;
    const exitFrameMat = standard(0xf1ead8);
    addBox(scene, [1.0, 2.12, 0.06], exitFrameMat, [exitX, 1.06, frontZ - 0.04]);
    addBox(scene, [0.86, 2.02, 0.06], standard(COLORS.doorYellow, { roughness: 0.62 }), [exitX, 1.01, frontZ - 0.08]);
    addBox(scene, [0.62, 0.72, 0.02], standard(0xd2ab3c, { roughness: 0.68 }), [exitX, 1.5, frontZ - 0.115]);
    addBox(scene, [0.62, 0.5, 0.02], standard(0xd2ab3c, { roughness: 0.68 }), [exitX, 0.55, frontZ - 0.115]);
    addBox(scene, [0.04, 0.14, 0.06], standard(0x3a2c1c, { metalness: 0.5, roughness: 0.4 }), [exitX - 0.34, 1.0, frontZ - 0.12]);

    /* --------------------------- Left wall: AC, tube light --------------------------- */
    // Air conditioner high on the left wall, above the bed.
    const acMat = standard(0xf4f4f0, { roughness: 0.5 });
    addBox(scene, [0.22, 0.3, 0.95], acMat, [-halfW + 0.12, LAYOUT.ac.y, LAYOUT.ac.z]);
    addBox(scene, [0.03, 0.05, 0.82], standard(0xd7d7d2), [-halfW + 0.24, LAYOUT.ac.y - 0.11, LAYOUT.ac.z]);
    addBox(scene, [0.03, 0.09, 0.9], standard(0xe6e6e1), [-halfW + 0.24, LAYOUT.ac.y + 0.04, LAYOUT.ac.z]);

    // Tube light on the yellow wall, beside the AC.
    const tubeGlow = standard(0xffffff, { emissive: 0xf4f8ff, emissiveIntensity: 1.6 });
    const tubeLight = addBox(
      scene,
      [0.06, 0.06, 0.9],
      tubeGlow,
      [LAYOUT.tubeLight.x, LAYOUT.tubeLight.y, LAYOUT.tubeLight.z]
    );
    tubeLight.castShadow = false;
    addBox(scene, [0.04, 0.1, 1.0], standard(0xdcdcd6), [
      LAYOUT.tubeLight.x - 0.03,
      LAYOUT.tubeLight.y,
      LAYOUT.tubeLight.z,
    ]);


    /* --------------------------- Window and curtains --------------------------- */
    const winZ = LAYOUT.window.z;
    const winY = LAYOUT.window.y;
    const winWidth = 1.64; // extends along z behind the arch of the bed headboard
    const winHeight = 1.06;
    const xWall = -halfW + 0.02;

    // Window frame (wooden) on the yellow left wall.
    const frameMat = standard(0x8c6a3a);
    addBox(scene, [0.06, 0.07, winWidth + 0.12], frameMat, [xWall + 0.02, winY + winHeight / 2 + 0.035, winZ]);
    addBox(scene, [0.06, 0.07, winWidth + 0.12], frameMat, [xWall + 0.02, winY - winHeight / 2 - 0.035, winZ]);
    addBox(scene, [0.06, winHeight + 0.14, 0.07], frameMat, [xWall + 0.02, winY, winZ - winWidth / 2 - 0.035]);
    addBox(scene, [0.06, winHeight + 0.14, 0.07], frameMat, [xWall + 0.02, winY, winZ + winWidth / 2 + 0.035]);
    // Glass with daylight behind it.
    const windowGlassMat = standard(0xdff0fb, {
      emissive: 0xbfe0f2,
      emissiveIntensity: 0.55,
      roughness: 0.15,
      metalness: 0.2,
    });
    addBox(scene, [0.02, winHeight, winWidth], windowGlassMat, [xWall, winY, winZ]);
    // Minimal window: two windows side by side, each split into two opening panes.
    addBox(scene, [0.06, winHeight, 0.06], frameMat, [xWall + 0.025, winY, winZ]);
    for (const dz of [-winWidth / 4, winWidth / 4]) {
      addBox(scene, [0.045, winHeight, 0.03], frameMat, [xWall + 0.02, winY, winZ + dz]);
    }

    // Curtain rod across the wall, below the AC and slightly wider than the window on both sides.
    const rodMat = standard(COLORS.curtainRod, { metalness: 0.55, roughness: 0.35 });
    const rodY = winY + winHeight / 2 + 0.15;
    const rodStart = winZ - winWidth / 2 - 0.16;
    const rodEnd = winZ + winWidth / 2 + 0.18;
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, rodEnd - rodStart, 12), rodMat);
    rod.rotation.x = Math.PI / 2;
    rod.position.set(-halfW + 0.09, rodY, (rodStart + rodEnd) / 2);
    scene.add(rod);
    addCylinder(scene, 0.035, 0.035, 0.06, rodMat, [-halfW + 0.09, rodY, rodEnd], null, 12).rotation.x = Math.PI / 2;
    addCylinder(scene, 0.035, 0.035, 0.06, rodMat, [-halfW + 0.09, rodY, rodStart], null, 12).rotation.x = Math.PI / 2;

    // Curtain: single full-width red drape covering the lower window in front of the mullions and behind the headboard.
    const curtainX = -halfW + 0.09;
    const curtainZ = winZ;
    const curtainWidth = winWidth + 0.12; // matches the outer window frame
    const drapeBottom = 0.5;
    // The curtain starts one fourth down from the top of the window.
    const drapeTop = winY + winHeight / 2 - winHeight / 4;
    const drapeHeight = drapeTop - drapeBottom;
    const drape = new THREE.Mesh(
      new THREE.PlaneGeometry(curtainWidth, drapeHeight),
      standard(0xffffff, { map: curtainTexture(), roughness: 0.95, side: THREE.DoubleSide })
    );
    drape.rotation.y = Math.PI / 2;
    drape.position.set(curtainX, drapeBottom + drapeHeight / 2, curtainZ);
    drape.castShadow = true;
    drape.receiveShadow = true;
    scene.add(drape);

    /* -------------------------------- Bed -------------------------------- */
    // Headboard on the left wall. The bed runs along +x almost to the exit door.
    const bed = furniture('bed');
    bed.position.set(LAYOUT.bed.x, 0, LAYOUT.bed.z);
    const bedWood = standard(COLORS.bedWood);
    // Bed base: 2.22 long (x, left to right) by 1.54 wide (z).
    const bedBase = roundedSlab(bed, 2.22, 1.54, 0.33, 0.22, bedWood, [0, 0, 0]);
    bedBase.userData.furnitureId = 'bed';
    pickables.push(bedBase);
    // Headboard against the left wall, in front of the red curtain.
    const headShape = new THREE.Shape();
    headShape.moveTo(-0.74, 0);
    headShape.lineTo(0.74, 0);
    headShape.lineTo(0.74, 0.6);
    headShape.quadraticCurveTo(0.56, 1.06, 0, 1.06);
    headShape.quadraticCurveTo(-0.56, 1.06, -0.74, 0.6);
    const headboard = new THREE.Mesh(
      new THREE.ExtrudeGeometry(headShape, { depth: 0.08, bevelEnabled: false }),
      bedWood
    );
    headboard.rotation.y = Math.PI / 2;
    headboard.position.set(-1.135, 0, 0);
    headboard.castShadow = true;
    headboard.userData.furnitureId = 'bed';
    pickables.push(headboard);
    bed.add(headboard);

    // Clean bed with one white sheet and red flowers.
    const sheetMat = standard(0xffffff, { map: sheetTexture(), roughness: 0.9 });
    const sheet = roundedSlab(bed, 2.2, 1.52, 0.24, 0.22, sheetMat, [0, 0.33, 0]);
    sheet.userData.furnitureId = 'bed';
    pickables.push(sheet);

    /* ------------------ Blue and pink cabinet with cloth cover ------------------ */
    // Sits against the left wall between the bed and the temple.
    const sideCab = new THREE.Group();
    sideCab.position.set(LAYOUT.sideCabinet.x, 0, LAYOUT.sideCabinet.z);
    scene.add(sideCab);
    const blueMat = standard(COLORS.cabinetBlue, { roughness: 0.7 });
    const pinkMat = standard(COLORS.cabinetPink, { roughness: 0.75 });
    // Cabinet height is 0.56 m; width along z is 1.36 m, flush with the bed.
    addBox(sideCab, [0.62, 0.54, 1.36], blueMat, [0, 0.27, 0]);
    // Four tall pink panels in a row across the front (+x face), each with a thicker blue border.
    for (const pz of [-0.495, -0.165, 0.165, 0.495]) {
      addBox(sideCab, [0.02, 0.44, 0.29], blueMat, [0.32, 0.27, pz]);
      addBox(sideCab, [0.02, 0.43, 0.28], standard(0x1f3f7a), [0.322, 0.27, pz]);
      addBox(sideCab, [0.025, 0.36, 0.2], pinkMat, [0.326, 0.27, pz]);
    }
    // Thin draped cloth cover over the top with soft rippled skirts hanging over the front and sides.
    const coverMat = standard(0xffffff, { map: coverTexture(), roughness: 0.96, side: THREE.DoubleSide });
    const clothTop = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 1.39), coverMat);
    clothTop.rotation.x = -Math.PI / 2;
    clothTop.position.set(0.015, 0.544, 0);
    clothTop.receiveShadow = true;
    sideCab.add(clothTop);

    function addClothFlap(width, height, x, y, z, rotY) {
      const geo = new THREE.PlaneGeometry(width, height, 24, 4);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i += 1) {
        const px = pos.getX(i);
        const py = pos.getY(i);
        // Keep the top edge flush with the cabinet top, and ripple softly toward the bottom hem.
        const t = Math.max(0, 0.5 - py / height);
        const ripple = Math.sin((px / width) * Math.PI * 7) * 0.009 * t;
        pos.setZ(i, ripple + 0.004 * t);
      }
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, coverMat);
      mesh.position.set(x, y, z);
      mesh.rotation.y = rotY;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      sideCab.add(mesh);
    }

    addClothFlap(1.39, 0.1, 0.345, 0.494, 0, Math.PI / 2);
    addClothFlap(0.66, 0.1, 0.015, 0.494, 0.695, 0);
    addClothFlap(0.66, 0.1, 0.015, 0.494, -0.695, Math.PI);

    /* ---------------------------- Temple cabinet ---------------------------- */
    // Fills the full corner width between the back wall and the blue-pink cabinet; top peak matches drapeTop (~1.34 m).
    const temple = furniture('temple');
    temple.position.set(LAYOUT.temple.x, 0, LAYOUT.temple.z);
    temple.rotation.y = Math.PI / 2; // front faces the room from the yellow wall
    const templeWood = standard(0x7c4a26, { roughness: 0.65 });
    const templeDark = standard(0x522e15, { roughness: 0.7 });
    const templeDomeMat = standard(0x9a592b, { metalness: 0.22, roughness: 0.48 });
    const brassMat = standard(COLORS.brass, { metalness: 0.65, roughness: 0.3 });

    const templeW = 1.02;
    const legX = templeW / 2 - 0.04; // ±0.47

    // Lower wooden stand (0 to 0.58 m) with legs, lower shelf, and upper apron box.
    for (const lx of [-legX, legX]) {
      for (const lz of [-0.2, 0.2]) {
        addBox(temple, [0.05, 0.54, 0.05], templeDark, [lx, 0.27, lz], 'temple');
      }
    }
    addBox(temple, [templeW - 0.06, 0.035, 0.44], templeWood, [0, 0.12, 0], 'temple');
    addBox(temple, [templeW - 0.06, 0.14, 0.42], templeWood, [0, 0.46, 0], 'temple');
    addBox(temple, [templeW, 0.04, 0.5], templeDark, [0, 0.56, 0.01], 'temple');

    // Open sanctum (0.58 to 0.94 m) with four slim pillars and back panel.
    for (const px of [-legX, legX]) {
      addBox(temple, [0.036, 0.36, 0.036], templeWood, [px, 0.76, -0.2], 'temple');
      addBox(temple, [0.036, 0.36, 0.036], templeWood, [px, 0.76, 0.22], 'temple');
    }
    addBox(temple, [templeW - 0.08, 0.36, 0.025], templeWood, [0, 0.76, -0.21], 'temple');
    // Canopy cornice above the pillars.
    addBox(temple, [templeW, 0.045, 0.5], templeDark, [0, 0.96, 0.01], 'temple');

    // Stepped shikhara base, curved dome, and small brass finial (top at ~1.34 m, matching drapeTop).
    addBox(temple, [0.68, 0.04, 0.38], templeWood, [0, 1.0, 0], 'temple');
    addBox(temple, [0.44, 0.035, 0.28], templeDark, [0, 1.038, 0], 'temple');
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.62),
      templeDomeMat
    );
    dome.scale.set(1, 1.12, 0.9);
    dome.position.set(0, 1.05, 0);
    dome.castShadow = true;
    dome.receiveShadow = true;
    dome.userData.furnitureId = 'temple';
    pickables.push(dome);
    temple.add(dome);
    addCylinder(temple, 0.022, 0.032, 0.035, brassMat, [0, 1.245, 0], 'temple', 12);
    addCylinder(temple, 0.004, 0.016, 0.075, brassMat, [0, 1.3, 0], 'temple', 12);

    /* --------------------------- Gaming station -------------------------- */
    // Desk against the green back wall. The chair faces the desk from the room side.
    const gaming = new THREE.Group();
    gaming.position.set(LAYOUT.gamingDesk.x, 0, LAYOUT.gamingDesk.z);
    scene.add(gaming);

    const deskWood = standard(COLORS.deskTop, { roughness: 0.55 });
    const darkMat = standard(COLORS.dark, { roughness: 0.5 });
    const metalMat = standard(0x6b6e76, { metalness: 0.5, roughness: 0.4 });

    // Short desk: 1.05 wide, 0.5 deep, 0.74 high. More space to the temple, small gap to the chair.
    addBox(gaming, [1.05, 0.055, 0.52], deskWood, [0, 0.73, 0], 'gaming-desk');
    for (const lx of [-0.49, 0.49]) {
      for (const lz of [-0.22, 0.22]) {
        addBox(gaming, [0.055, 0.7, 0.055], darkMat, [lx, 0.35, lz], 'gaming-desk');
      }
    }
    addBox(gaming, [0.95, 0.04, 0.04], darkMat, [0, 0.28, -0.2], 'gaming-desk');

    // Keyboard and mouse.
    addBox(gaming, [0.42, 0.028, 0.15], standard(0x15171c), [-0.12, 0.77, 0.1], 'gaming-desk');
    addBox(gaming, [0.06, 0.028, 0.1], standard(0x15171c), [0.16, 0.77, 0.1], 'gaming-desk');
    // Desk mat.
    addBox(gaming, [0.68, 0.006, 0.28], standard(0x24262c), [-0.05, 0.761, 0.08], 'gaming-desk');

    // Monitor with blue game wallpaper.
    addBox(gaming, [0.22, 0.02, 0.14], darkMat, [-0.1, 0.765, -0.18], 'gaming-desk');
    addBox(gaming, [0.05, 0.18, 0.04], darkMat, [-0.1, 0.86, -0.2], 'gaming-desk');
    addBox(gaming, [0.64, 0.38, 0.035], darkMat, [-0.1, 1.1, -0.18], 'gaming-desk');
    const screen = addBox(
      gaming,
      [0.59, 0.33, 0.012],
      new THREE.MeshStandardMaterial({
        map: screenTexture(),
        emissive: 0xffffff,
        emissiveMap: screenTexture(),
        emissiveIntensity: 0.9,
        roughness: 0.3,
      }),
      [-0.1, 1.1, -0.158],
      'gaming-desk'
    );
    screen.castShadow = false;

    // Two small speakers, left and right of the monitor.
    for (const lx of [-0.44, 0.24]) {
      addBox(gaming, [0.11, 0.19, 0.11], standard(0x3a2420), [lx, 0.85, -0.12], 'gaming-desk');
      addBox(gaming, [0.07, 0.07, 0.01], standard(0x15171c), [lx, 0.87, -0.06], 'gaming-desk');
      addBox(gaming, [0.07, 0.07, 0.01], standard(0x15171c), [lx, 0.78, -0.06], 'gaming-desk');
    }

    // Router near the right end of the desk, with antennas.
    addBox(gaming, [0.17, 0.035, 0.12], standard(0x1c1f26), [0.38, 0.78, -0.12], 'gaming-desk');
    for (const ax of [0.32, 0.44]) {
      const antenna = addCylinder(gaming, 0.008, 0.008, 0.2, darkMat, [ax, 0.89, -0.14], 'gaming-desk', 8);
      antenna.rotation.z = ax < 0.38 ? 0.25 : -0.25;
    }
    // Power cord from the router to the wall socket.
    const cordCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.39, 0.74, -0.24),
      new THREE.Vector3(0.44, 0.5, -0.25),
      new THREE.Vector3(0.48, 0.36, -0.25),
    ]);
    const cord = new THREE.Mesh(new THREE.TubeGeometry(cordCurve, 12, 0.008, 6), darkMat);
    gaming.add(cord);
    addBox(gaming, [0.09, 0.09, 0.02], standard(0xf1efe8), [0.48, 0.36, -0.25], 'gaming-desk');

    // PC tower sits on top of the wooden chair, near the door. Plain black box with one vertical bar.
    const pcX = LAYOUT.sideChair.x - 0.02;
    const pcZ = LAYOUT.sideChair.z;
    addBox(scene, [0.22, 0.42, 0.22], standard(0x14171e, { metalness: 0.35, roughness: 0.4 }), [pcX, 0.6925, pcZ], 'gaming-pc');
    addBox(scene, [0.014, 0.34, 0.01], standard(0x3a3e47), [pcX, 0.6925, pcZ + 0.112], 'gaming-pc');
    // Cable from the wall socket, along the floor, up to the PC on the chair.
    const pcCableCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.155, 0.33, backZ + 0.01),
      new THREE.Vector3(0.2, 0.08, backZ + 0.08),
      new THREE.Vector3(0.36, 0.03, pcZ - 0.26),
      new THREE.Vector3(pcX, 0.56, pcZ - 0.11),
    ]);
    scene.add(new THREE.Mesh(new THREE.TubeGeometry(pcCableCurve, 24, 0.008, 6), darkMat));

    // Gaming chair: black with red accents and wheels. Faces the desk (-z).
    const gamingChair = new THREE.Group();
    gamingChair.position.set(LAYOUT.gamingChair.x, 0, LAYOUT.gamingChair.z);
    gamingChair.rotation.y = -0.32;
    scene.add(gamingChair);
    const chairBlack = standard(0x1c1d22, { roughness: 0.55 });
    const chairRed = standard(COLORS.red, { roughness: 0.55 });
    // Star base with five wheels (central hub avoids coplanar overlap between arms).
    addCylinder(gamingChair, 0.055, 0.055, 0.052, chairBlack, [0, 0.092, 0], 'gaming-desk', 12);
    for (let i = 0; i < 5; i += 1) {
      const angle = (i / 5) * Math.PI * 2;
      const arm = addBox(gamingChair, [0.06, 0.04, 0.24], chairBlack, [Math.sin(angle) * 0.17, 0.09, Math.cos(angle) * 0.17], 'gaming-desk');
      arm.rotation.y = angle;
      addCylinder(gamingChair, 0.035, 0.035, 0.05, chairBlack, [Math.sin(angle) * 0.28, 0.05, Math.cos(angle) * 0.28], 'gaming-desk', 10).rotation.z = Math.PI / 2;
    }
    addCylinder(gamingChair, 0.04, 0.04, 0.32, darkMat, [0, 0.27, 0], 'gaming-desk', 12);
    // Seat with red side bolsters (non-coplanar bounds to prevent z-fighting).
    addBox(gamingChair, [0.42, 0.1, 0.48], chairBlack, [0, 0.47, 0], 'gaming-desk');
    addBox(gamingChair, [0.08, 0.12, 0.49], chairRed, [-0.24, 0.48, 0], 'gaming-desk');
    addBox(gamingChair, [0.08, 0.12, 0.49], chairRed, [0.24, 0.48, 0], 'gaming-desk');
    // Backrest with red sides and forward lumbar pad (non-coplanar bounds).
    addBox(gamingChair, [0.4, 0.66, 0.09], chairBlack, [0, 0.86, 0.23], 'gaming-desk');
    addBox(gamingChair, [0.085, 0.67, 0.105], chairRed, [-0.235, 0.86, 0.23], 'gaming-desk');
    addBox(gamingChair, [0.085, 0.67, 0.105], chairRed, [0.235, 0.86, 0.23], 'gaming-desk');
    addBox(gamingChair, [0.24, 0.11, 0.035], chairRed, [0, 0.66, 0.175], 'gaming-desk');
    // Armrests.
    for (const ax of [-0.28, 0.28]) {
      addBox(gamingChair, [0.05, 0.2, 0.05], chairBlack, [ax, 0.58, 0.02], 'gaming-desk');
      addBox(gamingChair, [0.07, 0.04, 0.26], chairBlack, [ax, 0.69, 0.02], 'gaming-desk');
    }

    // Wooden side chair next to the desk, turned toward the room.
    const sideChair = new THREE.Group();
    sideChair.position.set(LAYOUT.sideChair.x, 0, LAYOUT.sideChair.z);
    sideChair.rotation.y = Math.PI / 2; // faces the desk, back toward the door
    scene.add(sideChair);
    const chairWood = standard(0x6f4526);
    addBox(sideChair, [0.42, 0.045, 0.42], chairWood, [0, 0.46, 0]);
    for (const lx of [-0.18, 0.18]) {
      for (const lz of [-0.18, 0.18]) {
        addBox(sideChair, [0.045, 0.46, 0.045], chairWood, [lx, 0.23, lz]);
      }
    }
    addBox(sideChair, [0.42, 0.62, 0.04], chairWood, [0, 0.79, 0.19]);
    addBox(sideChair, [0.34, 0.5, 0.02], standard(0xb79a6a), [0, 0.79, 0.17]);

    /* --------------------------- Yellow door --------------------------- */
    const door = new THREE.Group();
    door.position.set(LAYOUT.door.x, 0, LAYOUT.door.z + 0.05);
    scene.add(door);
    const doorMat = standard(COLORS.doorYellow, { roughness: 0.62 });
    const doorPanel = standard(0xd2ab3c, { roughness: 0.68 });
    const doorFrameMat = standard(0xf1ead8);
    // Frame.
    addBox(door, [1.02, 2.12, 0.06], doorFrameMat, [0, 1.06, 0.0]);
    // Door leaf.
    addBox(door, [0.86, 2.02, 0.06], doorMat, [0, 1.01, 0.04]);
    // Raised panels.
    addBox(door, [0.62, 0.72, 0.02], doorPanel, [0, 1.5, 0.075]);
    addBox(door, [0.62, 0.5, 0.02], doorPanel, [0, 0.55, 0.075]);
    // Handle.
    addBox(door, [0.04, 0.14, 0.06], standard(0x3a2c1c, { metalness: 0.5, roughness: 0.4 }), [0.34, 1.0, 0.09]);

    // Photo above the door.
    addBox(scene, [0.34, 0.42, 0.04], standard(0x1f1b18), [LAYOUT.photo.x, LAYOUT.photo.y, LAYOUT.photo.z + 0.06]);
    addBox(
      scene,
      [0.28, 0.36, 0.01],
      standard(0xffffff, { map: photoTexture(), roughness: 0.6 }),
      [LAYOUT.photo.x, LAYOUT.photo.y, LAYOUT.photo.z + 0.085]
    );

    // Small dark switchboard on the green wall.
    addBox(scene, [0.26, 0.1, 0.03], standard(0xd8d8d2), [-0.04, 1.62, backZ + 0.03]);
    for (let i = 0; i < 6; i += 1) {
      addBox(scene, [0.03, 0.05, 0.01], standard(0x6d6d68), [-0.14 + i * 0.04, 1.62, backZ + 0.05]);
    }
    // Cable coming down from the switchboard to the desk.
    const cableCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.04, 1.58, backZ + 0.04),
      new THREE.Vector3(0.0, 1.2, backZ + 0.05),
      new THREE.Vector3(0.01, 0.9, backZ + 0.05),
      new THREE.Vector3(0.0, 0.74, backZ + 0.07),
    ]);
    scene.add(new THREE.Mesh(new THREE.TubeGeometry(cableCurve, 16, 0.006, 6), darkMat));

    /* ------------------- Right wall: red cupboard + dressing ------------------- */
    // Red shelving cupboard, open shelves facing into the room (-x).
    const cupboard = furniture('wardrobe');
    cupboard.position.set(LAYOUT.cupboard.x, 0, LAYOUT.cupboard.z);
    const redWood = standard(COLORS.cupboardRed, { roughness: 0.62 });
    const redDark = standard(0x6a1622, { roughness: 0.7 });
    addBox(cupboard, [0.46, 2.05, 0.92], redWood, [0, 1.025, 0], 'wardrobe');
    // One vertical door on the room side (-x face). The two halves meet in the middle.
    addBox(cupboard, [0.03, 1.95, 0.44], standard(0x9a2636, { roughness: 0.6 }), [-0.235, 1.025, -0.225], 'wardrobe');
    addBox(cupboard, [0.03, 1.95, 0.44], standard(0x9a2636, { roughness: 0.6 }), [-0.235, 1.025, 0.225], 'wardrobe');
    // Middle seam and two handles near the middle.
    addBox(cupboard, [0.035, 1.95, 0.016], redDark, [-0.24, 1.025, 0], 'wardrobe');
    addBox(cupboard, [0.035, 0.2, 0.03], standard(0xc79a3a, { metalness: 0.6, roughness: 0.35 }), [-0.26, 1.05, -0.05], 'wardrobe');
    addBox(cupboard, [0.035, 0.2, 0.03], standard(0xc79a3a, { metalness: 0.6, roughness: 0.35 }), [-0.26, 1.05, 0.05], 'wardrobe');

    // Bengali-style showcase: wide left glass-slider section + original-width right arch mirror.
    const dressing = furniture('wardrobe');
    dressing.position.set(LAYOUT.dressing.x, 0, LAYOUT.dressing.z);
    const dressWood = standard(0x7a4c2a, { roughness: 0.55 });
    const dressWoodDark = standard(0x4f2e17, { roughness: 0.6 });
    const glassMat = standard(0xbcd6da, {
      roughness: 0.12,
      metalness: 0.25,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const mirrorMat = standard(0xcfe4e8, {
      roughness: 0.05,
      metalness: 0.85,
      emissive: 0x7aa2b8,
      emissiveIntensity: 0.25,
    });

    const glassW = 1.06;
    const mirrorW = 0.48;
    const showcaseW = glassW + mirrorW; // 1.54 m total width along z
    const leftEdge = -showcaseW / 2; // -0.77
    const splitZ = leftEdge + glassW; // +0.29
    const rightEdge = showcaseW / 2; // +0.77

    // Recessed wooden back panel (creates real shelf cavity behind the glass), plus top/bottom plinths.
    addBox(dressing, [0.14, 1.9, showcaseW], dressWood, [0.08, 0.95, 0], 'wardrobe');
    addBox(dressing, [0.36, 0.1, showcaseW + 0.04], dressWoodDark, [-0.01, 1.92, 0], 'wardrobe');
    addBox(dressing, [0.36, 0.12, showcaseW + 0.04], dressWoodDark, [-0.01, 0.06, 0], 'wardrobe');

    // Left section (-0.77 to +0.29): wider glass-slider showcase bays.
    // Full-depth side walls and continuous front rails meet the top/bottom plinths cleanly.
    const leftZ = leftEdge + glassW / 2; // -0.24
    addBox(dressing, [0.32, 1.76, 0.035], dressWoodDark, [-0.02, 1.0, leftEdge], 'wardrobe');
    addBox(dressing, [0.32, 1.76, 0.035], dressWoodDark, [-0.02, 1.0, splitZ], 'wardrobe');
    // Solid lower wooden cabinet base below the glass sliders (y = 0.12 to 0.36).
    addBox(dressing, [0.3, 0.24, glassW - 0.02], dressWood, [-0.01, 0.24, leftZ], 'wardrobe');
    addBox(dressing, [0.04, 0.24, 0.022], dressWoodDark, [-0.16, 0.24, leftZ], 'wardrobe');
    // Continuous shelf boards & front rails connecting cleanly from leftEdge to splitZ.
    for (const sy of [0.36, 0.675, 0.99, 1.305, 1.62]) {
      addBox(dressing, [0.19, 0.035, glassW], dressWoodDark, [-0.085, sy, leftZ], 'wardrobe');
    }
    // Center vertical slider divider flush with the horizontal rails and lower seam.
    addBox(dressing, [0.04, 1.26, 0.022], dressWoodDark, [-0.16, 0.99, leftZ], 'wardrobe');
    // Non-overlapping glass slider panes set cleanly in front of the shelf cavity (no z-fighting).
    const paneW = glassW / 2 - 0.03;
    const glassGeo = new THREE.PlaneGeometry(paneW, 0.28);
    for (const sy of [0.52, 0.835, 1.15, 1.4625]) {
      for (const [gx, gz] of [
        [-0.152, leftEdge + glassW * 0.25],
        [-0.158, leftEdge + glassW * 0.75],
      ]) {
        const pane = new THREE.Mesh(glassGeo, glassMat);
        pane.rotation.y = -Math.PI / 2;
        pane.position.set(gx, sy, gz);
        pane.userData.furnitureId = 'wardrobe';
        pickables.push(pane);
        dressing.add(pane);
      }
    }
    // Small items sitting on the shelves behind the glass.
    addBox(dressing, [0.09, 0.12, 0.14], standard(0xd8d2c2), [-0.06, 0.45, leftZ - 0.28], 'wardrobe');
    addBox(dressing, [0.08, 0.1, 0.1], standard(0x8a3a3a), [-0.06, 0.79, leftZ + 0.24], 'wardrobe');
    addBox(dressing, [0.09, 0.11, 0.11], standard(0xc79a3a), [-0.06, 1.1, leftZ - 0.06], 'wardrobe');

    // Right section (+0.29 to +0.77): solid backing with arch mirror (no line above the mirror arch).
    const mirrorZ = splitZ + mirrorW / 2; // +0.53
    addBox(dressing, [0.3, 1.76, mirrorW - 0.02], dressWood, [-0.01, 1.0, mirrorZ], 'wardrobe');
    addBox(dressing, [0.32, 1.76, 0.035], dressWoodDark, [-0.02, 1.0, rightEdge], 'wardrobe');
    const mirrorBottom = 0.62;
    const archBase = 1.46;
    const mirrorHalf = 0.16;
    addBox(dressing, [0.02, archBase - mirrorBottom, mirrorHalf * 2], mirrorMat, [-0.162, (archBase + mirrorBottom) / 2, mirrorZ], 'wardrobe');
    const archMirror = new THREE.Mesh(new THREE.CircleGeometry(mirrorHalf, 24, 0, Math.PI), mirrorMat);
    archMirror.rotation.y = -Math.PI / 2;
    archMirror.position.set(-0.162, archBase, mirrorZ);
    archMirror.userData.furnitureId = 'wardrobe';
    pickables.push(archMirror);
    dressing.add(archMirror);
    // Wooden arch frame: torus center and vertical/bottom bars aligned at mirrorZ ± mirrorHalf and x = -0.172.
    const archFrame = new THREE.Mesh(new THREE.TorusGeometry(mirrorHalf, 0.02, 8, 24, Math.PI), dressWoodDark);
    archFrame.rotation.y = Math.PI / 2;
    archFrame.position.set(-0.172, archBase, mirrorZ);
    dressing.add(archFrame);
    addBox(dressing, [0.036, archBase - mirrorBottom, 0.04], dressWoodDark, [-0.172, (archBase + mirrorBottom) / 2, mirrorZ - mirrorHalf], 'wardrobe');
    addBox(dressing, [0.036, archBase - mirrorBottom, 0.04], dressWoodDark, [-0.172, (archBase + mirrorBottom) / 2, mirrorZ + mirrorHalf], 'wardrobe');
    addBox(dressing, [0.036, 0.04, mirrorHalf * 2 + 0.04], dressWoodDark, [-0.172, mirrorBottom, mirrorZ], 'wardrobe');

    /* ----------------------------- Controls ------------------------------ */
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(-0.45, 1.05, -1.6);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.enablePan = false;
    // Limits keep the camera inside the side walls, so the wall backs stay hidden.
    controls.minDistance = 0.3;
    controls.maxDistance = 3.5;
    controls.minPolarAngle = 0.5;
    controls.maxPolarAngle = Math.PI / 2 - 0.03;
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

    // Keep the camera inside the room walls and above the floor.
    const insideX = halfW - 0.2;
    const insideZMin = backZ + 0.25;
    const insideZMax = frontZ - 0.2;
    renderer.setAnimationLoop(() => {
      controls.update();
      camera.position.x = Math.min(insideX, Math.max(-insideX, camera.position.x));
      camera.position.z = Math.min(insideZMax, Math.max(insideZMin, camera.position.z));
      camera.position.y = Math.min(H - 0.2, Math.max(0.4, camera.position.y));
      renderer.render(scene, camera);
    });

    const gamingPickables = pickables.filter(
      (mesh) => mesh.userData.furnitureId === 'gaming-desk' || mesh.userData.furnitureId === 'gaming-pc'
    );
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downPos = null;

    function hitGaming(clientX, clientY) {
      const rect = renderer.domElement.getBoundingClientRect();
      if (!rect.width || !rect.height) return null;
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(gamingPickables, false);
      if (hits.length === 0) return null;
      return {
        x: Math.min(rect.width - 16, Math.max(16, clientX - rect.left)),
        y: Math.max(44, clientY - rect.top - 14),
      };
    }

    function onPointerMove(e) {
      const hit = hitGaming(e.clientX, e.clientY);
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
      if (hitGaming(e.clientX, e.clientY)) {
        navigate('/gaming');
      }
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
          materials.forEach((material) => {
            if (material) {
              material.map?.dispose();
              material.emissiveMap?.dispose();
              material.dispose();
            }
          });
        }
      });
      renderer.dispose();
      if (renderer.domElement.parentNode === mount) mount.removeChild(renderer.domElement);
    };
  }, []);

  return (
    <div className="room-canvas" ref={mountRef} role="img" aria-label="3D view of the host's bedroom">
      {hoverTip ? (
        <div className="room-tooltip" style={{ left: `${hoverTip.x}px`, top: `${hoverTip.y}px` }}>
          Click to book a gaming slot
        </div>
      ) : null}
    </div>
  );
}
