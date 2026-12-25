import * as THREE from 'three';
import {
  createBrushedRoughnessTexture,
  createContactShadowTexture,
  createFrontPlaqueTexture,
  createLabelPlateTexture,
  createScaleTagTexture,
  createStudioFloorTexture,
} from './textures';
import type { Visual3DCameraPreset, Visual3DDataset, Visual3DItem, Visual3DSelectionInfo } from './types';

export const STAGE_TOP_Y = 0.44;
export const ZERO_PLANE_Y = 2.0;
export const MAX_COMP_HEIGHT = 3.6;
export const MAX_NET_POS_HEIGHT = 2.85;
export const MAX_NET_NEG_HEIGHT = 1.32;

const _tempColor = new THREE.Color();

export interface AnimatedBarHandle {
  shaft: THREE.Mesh;
  crown: THREE.Group;
  direction: 1 | -1;
  currentHeight: number;
  targetHeight: number;
  baseY: number;
  minHeight: number;
}

export interface StationHandle {
  id: string;
  item: Visual3DItem;
  hitBox: THREE.Mesh;
  selectionRing: THREE.Mesh;
  labelMesh: THREE.Mesh;
  labelTextureDefault: THREE.CanvasTexture;
  labelTextureActive: THREE.CanvasTexture;
  accentHex: string;
  animatedBars: AnimatedBarHandle[];
}

export interface BuiltDataRig {
  group: THREE.Group;
  stations: StationHandle[];
  hitBoxes: THREE.Mesh[];
  stageWidth: number;
  dispose: () => void;
}

function formatCompactAxisINR(rupees: number): string {
  const abs = Math.abs(rupees);
  const sign = rupees < 0 ? '-' : '';
  if (abs >= 10000000) return `${sign}₹${(abs / 10000000).toFixed(1)}Cr`;
  if (abs >= 100000) return `${sign}₹${(abs / 100000).toFixed(abs >= 1000000 ? 1 : 2)}L`;
  if (abs >= 1000) return `${sign}₹${(abs / 1000).toFixed(abs >= 10000 ? 0 : 1)}k`;
  return `${sign}₹${Math.round(abs)}`;
}

/**
 * Creates a rounded rectangle THREE.Shape centered around (0, 0).
 */
function createRoundedRectShape(w: number, h: number, r: number): THREE.Shape {
  const s = new THREE.Shape();
  const x = -w / 2;
  const y = -h / 2;
  const rad = Math.min(r, w / 2, h / 2);
  s.moveTo(x + rad, y);
  s.lineTo(x + w - rad, y);
  s.quadraticCurveTo(x + w, y, x + w, y + rad);
  s.lineTo(x + w, y + h - rad);
  s.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  s.lineTo(x + rad, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - rad);
  s.lineTo(x, y + rad);
  s.quadraticCurveTo(x, y, x + rad, y);
  return s;
}

/**
 * Creates a unit-height (0 -> 1 along +Y) chamfered architectural column geometry.
 * Bottom-center pivot sits cleanly at y = 0.
 */
function createBeveledColumnGeometry(width: number, depth: number): THREE.ExtrudeGeometry {
  const shape = createRoundedRectShape(width * 0.88, depth * 0.88, Math.min(width, depth) * 0.14);
  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: 1,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: width * 0.06,
    bevelSegments: 2,
    curveSegments: 6,
  });
  // Extrude goes along +Z; rotate so it extrudes vertically along +Y from 0..1
  geom.rotateX(-Math.PI / 2);
  geom.computeBoundingBox();
  if (geom.boundingBox) {
    const minY = geom.boundingBox.min.y;
    const height = geom.boundingBox.max.y - minY;
    geom.translate(0, -minY, 0);
    if (height > 0) geom.scale(1, 1 / height, 1);
  }
  geom.computeVertexNormals();
  return geom;
}

export interface StudioRig {
  floorGroup: THREE.Group;
  keyLight: THREE.DirectionalLight;
  dispose: () => void;
}

/**
 * Builds the permanent studio environment: horizon-matched fog, warm/cool 3-point lights,
 * architectural floor grid, and soft contact shadow.
 */
export function buildStudioEnvironment(
  scene: THREE.Scene,
  isSoftwareGl: boolean,
  maxAnisotropy: number
): StudioRig {
  const bgColor = 0x06231d;
  scene.background = new THREE.Color(bgColor);
  scene.fog = new THREE.FogExp2(bgColor, 0.018);

  // Balanced warm/cool 3-point lighting rig (identical intensities across GPU and software WebGL)
  const hemi = new THREE.HemisphereLight(0xa7e0cc, 0x051a15, 0.68);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight(0xfff1d6, 1.95);
  keyLight.position.set(11, 16, 12);
  keyLight.castShadow = !isSoftwareGl;
  keyLight.shadow.mapSize.width = 2048;
  keyLight.shadow.mapSize.height = 2048;
  keyLight.shadow.camera.near = 2;
  keyLight.shadow.camera.far = 48;
  const d = 14;
  keyLight.shadow.camera.left = -d;
  keyLight.shadow.camera.right = d;
  keyLight.shadow.camera.top = d;
  keyLight.shadow.camera.bottom = -d;
  keyLight.shadow.bias = -0.0005;
  keyLight.shadow.normalBias = 0.025;
  keyLight.shadow.radius = 3;
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0x6ee7b7, 1.15);
  rimLight.position.set(-12, 9, -11);
  scene.add(rimLight);

  const fillLight = new THREE.DirectionalLight(0xd8f69b, 0.42);
  fillLight.position.set(-8, 5, 10);
  scene.add(fillLight);

  const floorGroup = new THREE.Group();
  const floorTex = createStudioFloorTexture(maxAnisotropy);
  const floorMat = new THREE.MeshStandardMaterial({
    map: floorTex,
    roughness: 0.86,
    metalness: 0.08,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
  });
  const floorGeom = new THREE.CircleGeometry(46, 64);
  floorGeom.rotateX(-Math.PI / 2);
  const floorMesh = new THREE.Mesh(floorGeom, floorMat);
  floorMesh.position.y = 0;
  floorMesh.receiveShadow = true;
  floorGroup.add(floorMesh);

  // Outer brass horizon inlay ring on studio floor
  const ringGeom = new THREE.RingGeometry(10.6, 10.72, 96);
  ringGeom.rotateX(-Math.PI / 2);
  const ringMat = new THREE.MeshStandardMaterial({
    color: 0xc9a45c,
    metalness: 0.88,
    roughness: 0.28,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const ringMesh = new THREE.Mesh(ringGeom, ringMat);
  ringMesh.position.y = 0.015;
  floorGroup.add(ringMesh);

  scene.add(floorGroup);

  return {
    floorGroup,
    keyLight,
    dispose: () => {
      floorGeom.dispose();
      floorMat.dispose();
      floorTex.dispose();
      ringGeom.dispose();
      ringMat.dispose();
      scene.remove(floorGroup);
      scene.remove(hemi);
      scene.remove(keyLight);
      scene.remove(rimLight);
      scene.remove(fillLight);
    },
  };
}

/**
 * Helper to create a multi-part architectural PBR tower (base pedestal collar, brass ring,
 * beveled shaft, brass crown collar, and glowing top crest).
 */
function createCompositeTower(
  parent: THREE.Group,
  x: number,
  z: number,
  baseY: number,
  direction: 1 | -1,
  width: number,
  depth: number,
  targetHeight: number,
  shared: {
    shaftGeom: THREE.BufferGeometry;
    shaftMat: THREE.MeshStandardMaterial;
    collarBaseMat: THREE.MeshStandardMaterial;
    brassMat: THREE.MeshStandardMaterial;
    capMat: THREE.MeshStandardMaterial;
    disposables: Array<{ dispose: () => void }>;
  },
  isSoftwareGl: boolean,
  instantSettle: boolean
): AnimatedBarHandle {
  const towerGroup = new THREE.Group();
  towerGroup.position.set(x, baseY, z);

  // 1) Dark chamfered anchor collar (flush at baseY)
  const anchorGeom = new THREE.BoxGeometry(width * 1.12, 0.07, depth * 1.12);
  shared.disposables.push(anchorGeom);
  const anchorMesh = new THREE.Mesh(anchorGeom, shared.collarBaseMat);
  anchorMesh.position.y = direction * 0.035;
  anchorMesh.castShadow = !isSoftwareGl;
  anchorMesh.receiveShadow = true;
  towerGroup.add(anchorMesh);

  // 2) Brushed brass base inlay ring (metallic contrast >= 0.25 vs shaft)
  const baseRingGeom = new THREE.BoxGeometry(width * 1.06, 0.03, depth * 1.06);
  shared.disposables.push(baseRingGeom);
  const baseRing = new THREE.Mesh(baseRingGeom, shared.brassMat);
  baseRing.position.y = direction * 0.085;
  towerGroup.add(baseRing);

  // 3) Beveled main column shaft (scaled cleanly on Y from baseY + offset)
  const shaftOffset = direction * 0.095;
  const minHeight = 0.06;
  const clampedTarget = Math.max(minHeight, targetHeight);
  const initialHeight = instantSettle ? clampedTarget : minHeight;

  const shaft = new THREE.Mesh(shared.shaftGeom, shared.shaftMat);
  shaft.position.y = shaftOffset;
  shaft.scale.y = direction * initialHeight;
  shaft.castShadow = !isSoftwareGl;
  shaft.receiveShadow = true;
  towerGroup.add(shaft);

  // 4+5) Crown assembly: brushed brass collar + glowing beveled cap plate
  const crown = new THREE.Group();
  crown.position.y = shaftOffset + direction * initialHeight;

  const crownCollarGeom = new THREE.BoxGeometry(width * 1.05, 0.032, depth * 1.05);
  shared.disposables.push(crownCollarGeom);
  const crownCollar = new THREE.Mesh(crownCollarGeom, shared.brassMat);
  crownCollar.position.y = direction * 0.016;
  crown.add(crownCollar);

  const capGeom = new THREE.BoxGeometry(width * 0.96, 0.048, depth * 0.96);
  shared.disposables.push(capGeom);
  const capMesh = new THREE.Mesh(capGeom, shared.capMat);
  capMesh.position.y = direction * 0.056;
  crown.add(capMesh);

  towerGroup.add(crown);
  parent.add(towerGroup);

  return {
    shaft,
    crown,
    direction,
    currentHeight: initialHeight,
    targetHeight: clampedTarget,
    baseY: shaftOffset,
    minHeight,
  };
}

/**
 * Builds the complete dataset-driven 3D diorama rig (plinth, rails, zero-datum glass plane,
 * composite multi-part towers, angled label plates, and raycast proxies).
 */
export function buildDataRig(
  dataset: Visual3DDataset,
  isSoftwareGl: boolean,
  maxAnisotropy: number,
  instantSettle: boolean
): BuiltDataRig {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const textures: THREE.Texture[] = [];

  const count = Math.max(1, dataset.items.length);
  const spacing = dataset.mode === 'pnl_comparison' ? 1.24 : dataset.mode === 'categories' ? 1.48 : 1.06;
  const stageWidth = Math.max(9.2, count * spacing + 2.4);
  const stageDepth = dataset.mode === 'pnl_comparison' ? 5.6 : 5.2;

  const brushedRoughness = createBrushedRoughnessTexture();
  textures.push(brushedRoughness);

  // Shared PBR material palette (strong roughness/metalness contrast between adjacent parts)
  const plinthDarkMat = new THREE.MeshStandardMaterial({
    color: 0x07201b,
    roughness: 0.68,
    metalness: 0.22,
  });
  const deckMat = new THREE.MeshStandardMaterial({
    color: 0x0a2c24,
    roughness: 0.84,
    metalness: 0.08,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xc9a45c,
    roughness: 0.24,
    roughnessMap: brushedRoughness,
    metalness: 0.92,
  });
  const collarBaseMat = new THREE.MeshStandardMaterial({
    color: 0x041410,
    roughness: 0.6,
    metalness: 0.36,
  });
  const salesMat = new THREE.MeshStandardMaterial({
    color: 0x0b5e56,
    roughness: 0.4,
    metalness: 0.24,
  });
  const salesCapMat = new THREE.MeshStandardMaterial({
    color: 0x2dd4bf,
    emissive: 0x0f766e,
    emissiveIntensity: 0.28,
    roughness: 0.24,
    metalness: 0.42,
  });
  const profitMat = new THREE.MeshStandardMaterial({
    color: 0x059669,
    roughness: 0.34,
    metalness: 0.2,
  });
  const profitCapMat = new THREE.MeshStandardMaterial({
    color: 0xd8f69b,
    emissive: 0x4d7c0f,
    emissiveIntensity: 0.34,
    roughness: 0.2,
    metalness: 0.35,
  });
  const expenseMat = new THREE.MeshStandardMaterial({
    color: 0xd97706,
    roughness: 0.42,
    metalness: 0.22,
  });
  const expenseCapMat = new THREE.MeshStandardMaterial({
    color: 0xfcd34d,
    emissive: 0xb45309,
    emissiveIntensity: 0.3,
    roughness: 0.24,
    metalness: 0.36,
  });
  const lossMat = new THREE.MeshStandardMaterial({
    color: 0xbe123c,
    roughness: 0.36,
    metalness: 0.18,
  });
  const lossCapMat = new THREE.MeshStandardMaterial({
    color: 0xfda4af,
    emissive: 0x9f1239,
    emissiveIntensity: 0.38,
    roughness: 0.24,
    metalness: 0.32,
  });
  const railLineMat = new THREE.MeshStandardMaterial({
    color: 0x6ee7b7,
    emissive: 0x10b981,
    emissiveIntensity: 0.25,
    roughness: 0.3,
    metalness: 0.7,
    transparent: true,
    opacity: 0.45,
  });
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });

  disposables.push(
    plinthDarkMat,
    deckMat,
    brassMat,
    collarBaseMat,
    salesMat,
    salesCapMat,
    profitMat,
    profitCapMat,
    expenseMat,
    expenseCapMat,
    lossMat,
    lossCapMat,
    railLineMat,
    hitMat
  );

  // --- 1. Soft radial contact shadow beneath plinth ---
  const shadowTex = createContactShadowTexture();
  textures.push(shadowTex);
  const contactGeom = new THREE.PlaneGeometry(stageWidth * 1.38, stageDepth * 1.72);
  contactGeom.rotateX(-Math.PI / 2);
  const contactMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.75,
  });
  disposables.push(contactGeom, contactMat);
  const contactMesh = new THREE.Mesh(contactGeom, contactMat);
  contactMesh.position.y = 0.02;
  group.add(contactMesh);

  // --- 2. Tiered Architectural Beveled Plinth (y = 0.04 -> 0.44) ---
  const baseShape = createRoundedRectShape(stageWidth, stageDepth, 0.36);
  const baseGeom = new THREE.ExtrudeGeometry(baseShape, {
    depth: 0.26,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.14,
    bevelSegments: 2,
  });
  baseGeom.rotateX(-Math.PI / 2);
  disposables.push(baseGeom);
  const baseMesh = new THREE.Mesh(baseGeom, plinthDarkMat);
  baseMesh.position.y = 0.08;
  baseMesh.castShadow = !isSoftwareGl;
  baseMesh.receiveShadow = true;
  group.add(baseMesh);

  // Brass inlay trim collar between lower base and top deck
  const trimShape = createRoundedRectShape(stageWidth - 0.14, stageDepth - 0.14, 0.3);
  const trimGeom = new THREE.ExtrudeGeometry(trimShape, {
    depth: 0.04,
    bevelEnabled: true,
    bevelThickness: 0.01,
    bevelSize: 0.04,
    bevelSegments: 1,
  });
  trimGeom.rotateX(-Math.PI / 2);
  disposables.push(trimGeom);
  const trimMesh = new THREE.Mesh(trimGeom, brassMat);
  trimMesh.position.y = 0.34;
  group.add(trimMesh);

  // Matte recessed deck plate (top flush at STAGE_TOP_Y = 0.44)
  const deckGeom = new THREE.BoxGeometry(stageWidth - 0.48, 0.06, stageDepth - 0.48);
  disposables.push(deckGeom);
  const deckMesh = new THREE.Mesh(deckGeom, deckMat);
  deckMesh.position.y = STAGE_TOP_Y - 0.03;
  deckMesh.receiveShadow = true;
  group.add(deckMesh);

  // Corner architectural brass bollard pins
  const bollardGeom = new THREE.CylinderGeometry(0.065, 0.09, 0.16, 12);
  disposables.push(bollardGeom);
  const bx = stageWidth / 2 - 0.28;
  const bz = stageDepth / 2 - 0.28;
  for (const [sx, sz] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ]) {
    const pin = new THREE.Mesh(bollardGeom, brassMat);
    pin.position.set(sx * bx, STAGE_TOP_Y + 0.08, sz * bz);
    group.add(pin);
  }

  // Front plinth inscribed brass plaque + legend strip
  const modeTitle =
    dataset.mode === 'pnl_comparison'
      ? 'Sales · Gross Profit · Expenses'
      : dataset.mode === 'net_pnl'
        ? 'Net Profit & Loss · Zero-Datum Sculpture'
        : dataset.isInventoryFallback
          ? 'Inventory Retail Value vs Margin'
          : 'Category Revenue & Profit Skyline';
  const plaqueTex = createFrontPlaqueTexture(
    modeTitle,
    `${dataset.periodLabel} · ${dataset.dateRangeLabel}${dataset.isSamplePreview ? ' · 12M Sample Preview' : ''}`,
    maxAnisotropy
  );
  textures.push(plaqueTex);
  const plaqueGeom = new THREE.PlaneGeometry(Math.min(stageWidth - 1.2, 6.2), 0.78);
  const plaqueMat = new THREE.MeshStandardMaterial({
    map: plaqueTex,
    roughness: 0.45,
    metalness: 0.2,
  });
  disposables.push(plaqueGeom, plaqueMat);
  const plaqueMesh = new THREE.Mesh(plaqueGeom, plaqueMat);
  plaqueMesh.position.set(0, STAGE_TOP_Y + 0.02, stageDepth / 2 - 0.24);
  plaqueMesh.rotation.x = -Math.PI * 0.43;
  group.add(plaqueMesh);

  // Front plaque sits cleanly centered along the front apron (legend is shown unobscured in top-left HUD badge)

  // --- 3. Back Rail Architectural Scale Frame & INR Guide Plaques ---
  const backZ = -stageDepth / 2 + 0.92;
  const maxRailY =
    dataset.mode === 'net_pnl' ? ZERO_PLANE_Y + MAX_NET_POS_HEIGHT + 0.12 : STAGE_TOP_Y + MAX_COMP_HEIGHT + 0.12;
  const postGeom = new THREE.CylinderGeometry(0.04, 0.048, maxRailY - STAGE_TOP_Y, 10);
  disposables.push(postGeom);
  for (const sx of [-1, 1]) {
    const post = new THREE.Mesh(postGeom, brassMat);
    post.position.set(sx * (stageWidth / 2 - 0.55), STAGE_TOP_Y + (maxRailY - STAGE_TOP_Y) / 2, backZ);
    group.add(post);
  }

  const addScaleTick = (yPos: number, label: string, hexColor: string) => {
    const lineGeom = new THREE.BoxGeometry(stageWidth - 1.15, 0.018, 0.018);
    disposables.push(lineGeom);
    const line = new THREE.Mesh(lineGeom, railLineMat);
    line.position.set(0, yPos, backZ);
    group.add(line);

    const tagTex = createScaleTagTexture(label, hexColor, maxAnisotropy);
    textures.push(tagTex);
    const tagGeom = new THREE.PlaneGeometry(1.16, 0.34);
    const tagMat = new THREE.MeshBasicMaterial({ map: tagTex, transparent: true });
    disposables.push(tagGeom, tagMat);

    const leftTag = new THREE.Mesh(tagGeom, tagMat);
    leftTag.position.set(-stageWidth / 2 + 0.52, yPos, backZ + 0.06);
    group.add(leftTag);

    const rightTag = new THREE.Mesh(tagGeom, tagMat);
    rightTag.position.set(stageWidth / 2 - 0.52, yPos, backZ + 0.06);
    group.add(rightTag);
  };

  if (dataset.mode === 'net_pnl') {
    const absMax = Math.max(dataset.maxPositiveRupees, dataset.maxNegativeRupees, 1000);
    addScaleTick(ZERO_PLANE_Y, '₹0', '#FDE68A');
    addScaleTick(ZERO_PLANE_Y + MAX_NET_POS_HEIGHT, `+${formatCompactAxisINR(absMax)}`, '#6EE7B7');
    addScaleTick(ZERO_PLANE_Y + MAX_NET_POS_HEIGHT * 0.5, `+${formatCompactAxisINR(absMax * 0.5)}`, '#A7F3D0');
    if (dataset.maxNegativeRupees > 0) {
      addScaleTick(ZERO_PLANE_Y - MAX_NET_NEG_HEIGHT * 0.65, `-${formatCompactAxisINR(absMax * 0.35)}`, '#FDA4AF');
    }

    // Elevated Frosted Zero-Datum Glass Plane + brass frame & 4 corner stanchions
    const glassW = stageWidth - 1.1;
    const glassD = stageDepth - 1.9;
    const glassGeom = new THREE.BoxGeometry(glassW, 0.04, glassD);
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0xbbe9d8,
      roughness: 0.14,
      metalness: 0.05,
      transparent: true,
      opacity: isSoftwareGl ? 0.22 : 0.2,
      transmission: 0, // Keep fast & clean across all devices with crisp frosted depthWrite:false
      depthWrite: false,
      clearcoat: 1.0,
    });
    disposables.push(glassGeom, glassMat);
    const glassSlab = new THREE.Mesh(glassGeom, glassMat);
    glassSlab.position.set(0, ZERO_PLANE_Y, -0.02);
    glassSlab.renderOrder = 2;
    group.add(glassSlab);

    // Thin brass perimeter frame rails around the glass slab
    const frontBackRail = new THREE.BoxGeometry(glassW + 0.08, 0.045, 0.045);
    const sideRail = new THREE.BoxGeometry(0.045, 0.045, glassD + 0.08);
    disposables.push(frontBackRail, sideRail);
    for (const sz of [-1, 1]) {
      const r = new THREE.Mesh(frontBackRail, brassMat);
      r.position.set(0, ZERO_PLANE_Y, -0.02 + sz * (glassD / 2));
      group.add(r);
    }
    for (const sx of [-1, 1]) {
      const r = new THREE.Mesh(sideRail, brassMat);
      r.position.set(sx * (glassW / 2), ZERO_PLANE_Y, -0.02);
      group.add(r);
    }

    // 4 slender brushed-brass support stanchions from plinth deck to zero plane
    const legH = ZERO_PLANE_Y - STAGE_TOP_Y;
    const legGeom = new THREE.CylinderGeometry(0.032, 0.04, legH, 10);
    disposables.push(legGeom);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const leg = new THREE.Mesh(legGeom, brassMat);
        leg.position.set(sx * (glassW / 2), STAGE_TOP_Y + legH / 2, -0.02 + sz * (glassD / 2));
        group.add(leg);
      }
    }
  } else {
    const maxR = Math.max(dataset.maxPositiveRupees, 1000);
    addScaleTick(STAGE_TOP_Y + MAX_COMP_HEIGHT, formatCompactAxisINR(maxR), '#D8F69B');
    addScaleTick(STAGE_TOP_Y + MAX_COMP_HEIGHT * 0.5, formatCompactAxisINR(maxR * 0.5), '#A7F3D0');
    addScaleTick(STAGE_TOP_Y + 0.04, '₹0', '#A7C4BB');
  }

  // --- 4. Data Stations & Multi-Part Composite 3D Towers ---
  const stations: StationHandle[] = [];
  const hitBoxes: THREE.Mesh[] = [];

  const totalSpan = (count - 1) * spacing;
  const startX = -totalSpan / 2;

  // Shared beveled unit column geometries per mode
  const singleTowerW = dataset.mode === 'pnl_comparison' ? 0.29 : dataset.mode === 'categories' ? 0.42 : 0.56;
  const singleTowerD = dataset.mode === 'pnl_comparison' ? 0.48 : dataset.mode === 'categories' ? 0.54 : 0.62;
  const shaftGeom = createBeveledColumnGeometry(singleTowerW, singleTowerD);
  disposables.push(shaftGeom);

  const labelPlateW = Math.min(spacing * 0.94, 1.18);
  const labelPlateGeom = new THREE.PlaneGeometry(labelPlateW, labelPlateW * 0.34);
  disposables.push(labelPlateGeom);

  const ringBaseGeom = new THREE.RingGeometry(spacing * 0.35, spacing * 0.42, 32);
  ringBaseGeom.rotateX(-Math.PI / 2);
  disposables.push(ringBaseGeom);

  dataset.items.forEach((item, idx) => {
    const x = count === 1 ? 0 : startX + idx * spacing;
    const accentHex =
      dataset.mode === 'net_pnl'
        ? item.isLoss
          ? '#F43F5E'
          : '#10B981'
        : dataset.mode === 'categories'
          ? '#D8F69B'
          : '#10B981';

    const animatedBars: AnimatedBarHandle[] = [];

    if (dataset.mode === 'pnl_comparison') {
      // 3 grouped composite towers per station: Net Sales | Gross Profit | Expenses
      const offsetX = 0.33;
      animatedBars.push(
        createCompositeTower(
          group,
          x - offsetX,
          -0.12,
          STAGE_TOP_Y,
          1,
          singleTowerW,
          singleTowerD,
          Math.max(0.08, item.primaryNorm * MAX_COMP_HEIGHT),
          { shaftGeom, shaftMat: salesMat, collarBaseMat, brassMat, capMat: salesCapMat, disposables },
          isSoftwareGl,
          instantSettle
        ),
        createCompositeTower(
          group,
          x,
          0.12,
          STAGE_TOP_Y,
          1,
          singleTowerW,
          singleTowerD,
          Math.max(0.08, item.secondaryNorm * MAX_COMP_HEIGHT),
          { shaftGeom, shaftMat: profitMat, collarBaseMat, brassMat, capMat: profitCapMat, disposables },
          isSoftwareGl,
          instantSettle
        ),
        createCompositeTower(
          group,
          x + offsetX,
          -0.12,
          STAGE_TOP_Y,
          1,
          singleTowerW,
          singleTowerD,
          Math.max(0.08, item.tertiaryNorm * MAX_COMP_HEIGHT),
          { shaftGeom, shaftMat: expenseMat, collarBaseMat, brassMat, capMat: expenseCapMat, disposables },
          isSoftwareGl,
          instantSettle
        )
      );
    } else if (dataset.mode === 'net_pnl') {
      // Diverging sculpture from frosted Zero-Datum Glass Plane
      const isLoss = item.netProfitPaise < 0;
      const heightMag = isLoss
        ? Math.max(0.18, Math.abs(item.signedNorm) * MAX_NET_NEG_HEIGHT)
        : Math.max(0.08, item.signedNorm * MAX_NET_POS_HEIGHT);
      // Scale negative bars proportionally against actual maxNegative so Jul '26 dip stands out clearly!
      const calibratedHeight =
        isLoss && dataset.maxNegativeRupees > 0
          ? Math.max(0.28, (Math.abs(item.netProfitPaise) / 100 / dataset.maxNegativeRupees) * (MAX_NET_NEG_HEIGHT - 0.14))
          : heightMag;

      animatedBars.push(
        createCompositeTower(
          group,
          x,
          -0.02,
          ZERO_PLANE_Y,
          isLoss ? -1 : 1,
          singleTowerW,
          singleTowerD,
          calibratedHeight,
          {
            shaftGeom,
            shaftMat: isLoss ? lossMat : profitMat,
            collarBaseMat,
            brassMat,
            capMat: isLoss ? lossCapMat : profitCapMat,
            disposables,
          },
          isSoftwareGl,
          instantSettle
        )
      );
    } else {
      // Categories skyline: circular pedestal pad + dual towers (Revenue / Profit)
      const padGeom = new THREE.CylinderGeometry(spacing * 0.4, spacing * 0.45, 0.08, 24);
      disposables.push(padGeom);
      const pad = new THREE.Mesh(padGeom, collarBaseMat);
      pad.position.set(x, STAGE_TOP_Y + 0.04, 0);
      group.add(pad);

      animatedBars.push(
        createCompositeTower(
          group,
          x - 0.24,
          -0.08,
          STAGE_TOP_Y + 0.08,
          1,
          singleTowerW,
          singleTowerD,
          Math.max(0.1, item.primaryNorm * (MAX_COMP_HEIGHT - 0.12)),
          { shaftGeom, shaftMat: salesMat, collarBaseMat, brassMat, capMat: salesCapMat, disposables },
          isSoftwareGl,
          instantSettle
        ),
        createCompositeTower(
          group,
          x + 0.24,
          0.16,
          STAGE_TOP_Y + 0.08,
          1,
          singleTowerW,
          singleTowerD,
          Math.max(0.1, item.secondaryNorm * (MAX_COMP_HEIGHT - 0.12)),
          { shaftGeom, shaftMat: profitMat, collarBaseMat, brassMat, capMat: profitCapMat, disposables },
          isSoftwareGl,
          instantSettle
        )
      );
    }

    // Angled crisp CanvasTexture station label plate in front of the column stack
    const labelDefault = createLabelPlateTexture(item.shortLabel, accentHex, maxAnisotropy, false);
    const labelActive = createLabelPlateTexture(item.shortLabel, '#D8F69B', maxAnisotropy, true);
    textures.push(labelDefault, labelActive);
    const labelMat = new THREE.MeshBasicMaterial({ map: labelDefault, transparent: true });
    disposables.push(labelMat);
    const labelMesh = new THREE.Mesh(labelPlateGeom, labelMat);
    labelMesh.position.set(x, STAGE_TOP_Y + 0.14, stageDepth / 2 - 1.18);
    labelMesh.rotation.x = -Math.PI * 0.24;
    group.add(labelMesh);

    // Subtle selection/hover floor halo ring
    const ringMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(accentHex),
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    disposables.push(ringMat);
    const selectionRing = new THREE.Mesh(ringBaseGeom, ringMat);
    selectionRing.position.set(x, dataset.mode === 'net_pnl' ? ZERO_PLANE_Y + 0.032 : STAGE_TOP_Y + 0.025, 0);
    group.add(selectionRing);

    // Simplified invisible raycasting proxy box covering the station on Layer 1
    const hitH = dataset.mode === 'net_pnl' ? MAX_NET_POS_HEIGHT + MAX_NET_NEG_HEIGHT + 0.6 : MAX_COMP_HEIGHT + 0.8;
    const hitGeom = new THREE.BoxGeometry(spacing * 0.9, hitH, 2.2);
    disposables.push(hitGeom);
    const hitBox = new THREE.Mesh(hitGeom, hitMat);
    hitBox.position.set(
      x,
      dataset.mode === 'net_pnl' ? ZERO_PLANE_Y + (MAX_NET_POS_HEIGHT - MAX_NET_NEG_HEIGHT) * 0.4 : STAGE_TOP_Y + hitH / 2,
      0
    );
    hitBox.layers.set(1);
    hitBox.userData = { stationIndex: idx };
    group.add(hitBox);
    hitBoxes.push(hitBox);

    stations.push({
      id: item.id,
      item,
      hitBox,
      selectionRing,
      labelMesh,
      labelTextureDefault: labelDefault,
      labelTextureActive: labelActive,
      accentHex,
      animatedBars,
    });
  });

  // Fallback empty state centerpiece podium if live workspace has 0 items
  if (dataset.items.length === 0) {
    const emptyTex = createFrontPlaqueTexture('No Data In Period', 'Switch to 12M Demo or record a sale', maxAnisotropy);
    textures.push(emptyTex);
    const emptyGeom = new THREE.PlaneGeometry(4.6, 0.72);
    const emptyMat = new THREE.MeshBasicMaterial({ map: emptyTex, transparent: true });
    disposables.push(emptyGeom, emptyMat);
    const emptyBoard = new THREE.Mesh(emptyGeom, emptyMat);
    emptyBoard.position.set(0, STAGE_TOP_Y + 1.4, 0);
    group.add(emptyBoard);
  }

  return {
    group,
    stations,
    hitBoxes,
    stageWidth,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}

/**
 * Returns ideal camera position & look-at target for a given preset, stage width, and viewport aspect.
 */
export function getCameraPresetPose(
  preset: Visual3DCameraPreset,
  stageWidth: number,
  aspect: number
): { position: THREE.Vector3; target: THREE.Vector3 } {
  // Pull back cleanly on portrait/narrow screens so every tower & scale plaque stays inside frame
  const aspectBoost = aspect < 1 ? Math.min(2.35, 1.18 / Math.max(aspect, 0.44)) : aspect < 1.35 ? 1.24 : 1.08;
  const dist = Math.max(13.6, stageWidth * 1.16) * aspectBoost;
  const target = new THREE.Vector3(0, 1.65, 0.1);

  if (preset === 'front') {
    return {
      position: new THREE.Vector3(0, 3.3, dist * 1.06),
      target: new THREE.Vector3(0, 1.8, 0),
    };
  }
  if (preset === 'top') {
    return {
      position: new THREE.Vector3(0, dist * 1.14, 3.8),
      target: new THREE.Vector3(0, 0.5, 0.1),
    };
  }
  if (preset === 'side') {
    return {
      position: new THREE.Vector3(dist * 0.88, 4.4, dist * 0.46),
      target: new THREE.Vector3(0, 1.7, 0),
    };
  }
  // 'iso' balanced gallery framing keeping both rails and all 12 months unclipped
  return {
    position: new THREE.Vector3(dist * 0.34, dist * 0.42, dist * 0.96),
    target,
  };
}

/**
 * Updates hover/selection visuals on all station handles without reallocating geometry.
 */
export function applyStationHighlight(
  stations: StationHandle[],
  activeId: string | null
): void {
  stations.forEach((st) => {
    const isActive = st.id === activeId;
    const ringMat = st.selectionRing.material as THREE.MeshBasicMaterial;
    ringMat.opacity = isActive ? 0.85 : 0;
    _tempColor.set(isActive ? '#D8F69B' : st.accentHex);
    ringMat.color.copy(_tempColor);

    const lblMat = st.labelMesh.material as THREE.MeshBasicMaterial;
    lblMat.map = isActive ? st.labelTextureActive : st.labelTextureDefault;
    lblMat.needsUpdate = true;
  });
}

export function toSelectionInfo(
  item: Visual3DItem,
  dataset: Visual3DDataset
): Visual3DSelectionInfo {
  return {
    id: item.id,
    label: item.label,
    revenuePaise: item.revenuePaise,
    cogsPaise: item.cogsPaise,
    grossProfitPaise: item.grossProfitPaise,
    expensesPaise: item.expensesPaise,
    netProfitPaise: item.netProfitPaise,
    txCount: item.txCount,
    marginPct: item.marginPct,
    isLoss: item.isLoss,
    mode: dataset.mode,
    isInventoryFallback: dataset.isInventoryFallback,
  };
}
