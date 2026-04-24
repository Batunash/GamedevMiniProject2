// Three JS Modules
import * as THREE from "three";
import { PointerLockControls } from "three/addons/controls/PointerLockControls.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { RGBELoader } from "three/addons/loaders/RGBELoader.js";
import { AnimationMixer } from "three";

// Post Processing
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";

// Debugging Tools
import Stats from "three/examples/jsm/libs/stats.module.js";
import GUI from "three/examples/jsm/libs/lil-gui.module.min.js";

// Particle System
import { getParticleSystem } from "./getParticleSystem.js";

let camera, scene, renderer, composer, controls;
let room;
let isLocked = false;
let currentInteractable = null;
let interactionHintDiv;
window.isDoorOpen = false;
window.doorGroup = null;

const clock = new THREE.Clock();
let deltaTime;

const EYE_HEIGHT = 1.6;

// ==================== FPS MOVEMENT ====================
const moveState = { forward: false, backward: false, left: false, right: false };
const moveSpeed = 2.5;

function onKeyDown(event) {
  switch (event.code) {
    case "KeyW": moveState.forward = true; break;
    case "KeyS": moveState.backward = true; break;
    case "KeyA": moveState.left = true; break;
    case "KeyD": moveState.right = true; break;
    case "KeyE":
      if (event.repeat) return;
      if (currentInteractable) handleInteraction(currentInteractable);
      break;
  }
}

function handleInteraction(object) {
  if (object.name === "fan0") {
    toggleFan(0);
  } else if (object.name === "fan1") {
    toggleFan(1);
  } else if (object.name === "window0") {
    toggleWindow(0);
  } else if (object.name === "window1") {
    toggleWindow(1);
  } else if (object.name === "Door") {
    toggleDoor();
  }
}

function toggleDoor() {
  if (!window.doorGroup) return;
  window.isDoorOpen = !window.isDoorOpen;
  if (window.isDoorOpen) {
    window.doorGroup.rotation.y = -Math.PI / 2;
    showMessage("🚪 Kapı Açıldı", 1000);
  } else {
    window.doorGroup.rotation.y = 0;
    showMessage("🚪 Kapı Kapandı", 1000);
  }
}

function onKeyUp(event) {
  switch (event.code) {
    case "KeyW": moveState.forward = false; break;
    case "KeyS": moveState.backward = false; break;
    case "KeyA": moveState.left = false; break;
    case "KeyD": moveState.right = false; break;
  }
}

function clampInsideRoom(position) {
  const roomHalfSize = 2.4;
  const wallZ = 2.5;
  const outsideLimitZ = 6.0;
  const doorHalfWidth = 0.5;

  if (position.x > roomHalfSize) position.x = roomHalfSize;
  if (position.x < -roomHalfSize) position.x = -roomHalfSize;
  if (position.z < -roomHalfSize) position.z = -roomHalfSize;
  if (position.z > outsideLimitZ) position.z = outsideLimitZ;

  if (position.z > 2.2 && position.z < 2.8) {
    const inDoorway = Math.abs(position.x) < doorHalfWidth;
    if (!inDoorway) {
      if (position.z < wallZ) position.z = 2.2;
      else position.z = 2.8;
    } else {
      if (!window.isDoorOpen) {
        if (position.z < wallZ) position.z = 2.2;
        else position.z = 2.8;
      }
    }
  }
}

function updateFirstPersonMovement(delta) {
  if (!controls.isLocked) return;
  if (!moveState.forward && !moveState.backward && !moveState.left && !moveState.right) return;

  const direction = new THREE.Vector3();
  camera.getWorldDirection(direction);
  direction.y = 0;
  direction.normalize();

  const strafe = new THREE.Vector3();
  strafe.crossVectors(direction, camera.up).normalize();

  const velocity = new THREE.Vector3();
  if (moveState.forward) velocity.add(direction);
  if (moveState.backward) velocity.sub(direction);
  if (moveState.left) velocity.sub(strafe);
  if (moveState.right) velocity.add(strafe);

  if (velocity.lengthSq() === 0) return;
  velocity.normalize().multiplyScalar(moveSpeed * delta);
  camera.position.add(velocity);
  clampInsideRoom(camera.position);
  camera.position.y = EYE_HEIGHT;
}

// ==================== PERFORMANCE SETTINGS ====================
const statsEnable = false;
const guiEnable = false;
const toneMapping = THREE.ACESFilmicToneMapping;
const antialiasing = false;
const SHADOWS_ENABLED = false;
const ENV_REFLECTION_ENABLED = false;

const loader = new GLTFLoader().setPath("/assets/3D/");
const hdriLoader = new RGBELoader().setPath("/assets/hdri/");

// ==================== 3D MODELS (furniture only) ====================
const REALISTIC_MODELS = {
  desk: {
    file: "office_desk.glb",
    position: { x: 0, y: 0, z: -1.5 },
    scale: { x: 1, y: 1, z: 1 },
    rotation: { x: 0, y: 0, z: 0 },
  },
  monitor: {
    file: "computer_monitor.glb",
    position: { x: 0, y: 0.9, z: -2 },
    scale: { x: 0.3, y: 0.3, z: 0.3 },
    rotation: { x: 0, y: 0, z: 0 },
  },
  keyboard: {
    file: "mouse_and_keyboard.glb",
    position: { x: -0.2, y: 1.1, z: -1.45 },
    scale: { x: 0.07, y: 0.07, z: 0.07 },
    rotation: { x: 0, y: 0, z: 0 },
  },
  chair: {
    file: "office_chair.glb",
    position: { x: 0, y: 0, z: -1 },
    scale: { x: 0.8, y: 0.8, z: 0.8 },
    rotation: { x: 0, y: Math.PI, z: 0 },
  },
  guestChair1: {
    file: "chair.glb",
    position: { x: 2.1, y: 0, z: -0.2 },
    scale: { x: 0.8, y: 0.8, z: 0.8 },
    rotation: { x: 0, y: -Math.PI / 2, z: 0 },
  },
  guestChair2: {
    file: "chair.glb",
    position: { x: 2.1, y: 0, z: -0.8 },
    scale: { x: 0.8, y: 0.8, z: 0.8 },
    rotation: { x: 0, y: -Math.PI / 2, z: 0 },
  },
  plant: {
    file: "majesty_palm_plant.glb",
    position: { x: -2.0, y: 0, z: -2.0 },
    scale: { x: 1.2, y: 1.2, z: 1.2 },
    rotation: { x: 0, y: 0, z: 0 },
  },
};

const loadedModels = {};
let modelsLoaded = false;

function loadModel(modelKey) {
  return new Promise((resolve) => {
    const config = REALISTIC_MODELS[modelKey];
    if (!config) { resolve(null); return; }

    loader.load(
      config.file,
      (gltf) => {
        const model = gltf.scene;
        model.position.set(config.position.x, config.position.y, config.position.z);
        model.scale.set(config.scale.x, config.scale.y, config.scale.z);
        model.rotation.set(config.rotation.x, config.rotation.y, config.rotation.z);
        model.traverse((child) => {
          if (child.isMesh) { child.castShadow = true; child.receiveShadow = true; }
        });
        loadedModels[modelKey] = model;
        console.log(`✓ Model: ${modelKey}`);
        resolve(model);
      },
      undefined,
      () => { console.warn(`⚠ Model yüklenemedi: ${modelKey}`); resolve(null); }
    );
  });
}

async function loadAllRealisticModels() {
  const modelKeys = Object.keys(REALISTIC_MODELS);
  await Promise.all(modelKeys.map((key) => loadModel(key)));
  modelsLoaded = true;
}

// ==================== GAS SIMULATION STATE ====================
let gasLeaking = false;
let gasConcentration = 0;       // 0-100%
let maxGasConcentration = 0;    // track peak for results
let gasStage = "none";          // 'none' | 'leaking' | 'warning' | 'danger' | 'safe'
let gasAlarmActive = false;

let timerStarted = false;
let startTime = 0;
let userScore = 0;
let decisionLog = [];
let scenarioEnded = false;
let successPending = false;

// Leak source world position
const leakSourcePosition = new THREE.Vector3(-1.5, 0.35, -2.35);

// Ventilation objects
const fans = [];      // fan state objects
const windows_arr = []; // window state objects

// Gas detector FPS item
let gasDetectorGroup = null;
let gasDetectorScreen = null;
let gasDetectorMat = null;

// Gas particle system
let gasEffect = null;

// Particle emitter mesh (invisible, at leak source)
const _cubeGeo = new THREE.BoxGeometry();
const _cubeMat = new THREE.MeshBasicMaterial({ color: 0x000000 });
const gasSpawn = new THREE.Mesh(_cubeGeo, _cubeMat);
gasSpawn.position.copy(leakSourcePosition);
gasSpawn.scale.set(0.1, 0.1, 0.1);

// Audio
let alarmAudio = null;

// GUI object (minimal)
const guiObject = {
  value3: 1.0,
  pauseBoolean: false,
};

addGUI();
initApp();

async function initApp() {
  await init();
  animate();
}

async function init() {
  const container = document.createElement("div");
  document.body.appendChild(container);

  camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.01, 100);
  camera.position.set(0, 1.6, 2.0);

  scene = new THREE.Scene();

  // ---- Gas particle system ----
  gasEffect = getParticleSystem({
    camera,
    emitter: gasSpawn,
    parent: scene,
    rate: 0,                // starts at 0, activated when leak begins
    texture: "./assets/img/smoke.png",
    radius: 0.12,
    maxLife: 10.0,          // gas lingers for a long time
    maxSize: 2.8,
    maxVelocity: new THREE.Vector3(0, 0.15, 0), // fallback (not used with velocitySpread)
    colorA: new THREE.Color(0x55ff77),           // light green
    colorB: new THREE.Color(0xccff44),           // yellow-green
    alphaMax: 0.38,
    velocitySpread: 0.22,   // randomized spherical dispersal
  });

  // ---- Room creation ----
  await createRoom();

  // ---- Load GLB furniture ----
  const models = await loadAllRealisticModels();
  Object.values(loadedModels).forEach((m) => { if (m) room.add(m); });

  // ---- Build gas-specific props ----
  createGasPipe();
  createFans();
  createWindows();

  // ---- Gas detector (FPS) ----
  createGasDetector();

  // ---- Environment ----
  hdriLoader.load("Env.hdr", (texture) => {
    if (!ENV_REFLECTION_ENABLED) return;
    texture.mapping = THREE.EquirectangularReflectionMapping;
    scene.environment = texture;
  });
  if (!ENV_REFLECTION_ENABLED) scene.environment = null;
  scene.background = new THREE.Color(0x87ceeb);
  scene.fog = new THREE.Fog(0x87ceeb, 8, 20);

  // ---- Renderer ----
  renderer = new THREE.WebGLRenderer({ antialias: antialiasing });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.toneMapping = toneMapping;
  renderer.toneMappingExposure = 1;
  container.appendChild(renderer.domElement);
  renderer.shadowMap.enabled = SHADOWS_ENABLED;

  // ---- Controls ----
  controls = new PointerLockControls(camera, document.body);
  controls.addEventListener("lock", () => { isLocked = true; });
  controls.addEventListener("unlock", () => { isLocked = false; });

  document.addEventListener("click", (event) => {
    const controlsIntro = document.getElementById("controls-intro");
    if (controlsIntro && controlsIntro.style.display !== "none") return;
    if (!timerStarted) return;
    if (!controls.isLocked && event.target.tagName !== "BUTTON") controls.lock();
  });

  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  window.addEventListener("resize", onWindowResize);

  // ---- Lighting (normal office) ----
  window.mainLights = new THREE.Group();
  const ambientLight = new THREE.AmbientLight(0xffffff, 1.35);
  window.mainLights.add(ambientLight);
  const hemiLight = new THREE.HemisphereLight(0xe8f4fc, 0x8b7355, 0.55);
  window.mainLights.add(hemiLight);
  const ceiling1 = new THREE.PointLight(0xffffee, 2.2, 10);
  ceiling1.position.set(-1, 2.8, -1);
  window.mainLights.add(ceiling1);
  const ceiling2 = new THREE.PointLight(0xffffee, 2.2, 10);
  ceiling2.position.set(1, 2.8, 1);
  window.mainLights.add(ceiling2);
  const fillDir = new THREE.DirectionalLight(0xffffff, 0.85);
  fillDir.position.set(2, 4, 2);
  window.mainLights.add(fillDir);
  scene.add(window.mainLights);

  // Danger lighting group (activated at high concentration)
  window.dangerLights = new THREE.Group();
  const dangerAmbient = new THREE.AmbientLight(0x441100, 0.4);
  window.dangerLights.add(dangerAmbient);
  [[-2, 2.9, -2], [2, 2.9, -2], [-2, 2.9, 2], [2, 2.9, 2]].forEach((pos, i) => {
    const light = new THREE.PointLight(0xff4400, 0.8, 6);
    light.position.set(...pos);
    window.dangerLights.add(light);
  });
  window.dangerLights.visible = false;
  scene.add(window.dangerLights);

  // ---- Post-processing ----
  composer = new EffectComposer(renderer);
  composer.setPixelRatio(1);
  composer.addPass(new RenderPass(scene, camera));
  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(window.innerWidth, window.innerHeight),
    0.04, 0.5, 0.4
  );
  composer.addPass(bloomPass);
}

function onWindowResize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  composer.setSize(window.innerWidth, window.innerHeight);
}

// ==================== ROOM CREATION ====================
async function createRoom() {
  room = new THREE.Group();

  const roomSize = 5;
  const wallHeight = 3;
  const wallThickness = 0.1;

  const wallMaterial = new THREE.MeshStandardMaterial({ color: 0xf5f5f0, roughness: 0.9, metalness: 0.05 });
  const floorMaterial = new THREE.MeshStandardMaterial({ color: 0x8b6914, roughness: 0.8, metalness: 0.05 });
  const ceilingMaterial = new THREE.MeshStandardMaterial({ color: 0xfafafa, roughness: 0.95, metalness: 0.02 });

  // Floor
  const floor = new THREE.Mesh(new THREE.BoxGeometry(roomSize, wallThickness, roomSize), floorMaterial);
  floor.position.y = -wallThickness / 2;
  floor.receiveShadow = true;
  room.add(floor);

  // Ceiling
  const ceiling = new THREE.Mesh(new THREE.BoxGeometry(roomSize, wallThickness, roomSize), ceilingMaterial);
  ceiling.position.y = wallHeight;
  ceiling.receiveShadow = true;
  room.add(ceiling);

  // Back wall
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(roomSize, wallHeight, wallThickness), wallMaterial);
  backWall.position.set(0, wallHeight / 2, -roomSize / 2);
  backWall.receiveShadow = true; backWall.castShadow = true;
  room.add(backWall);

  // Left wall
  const leftWall = new THREE.Mesh(new THREE.BoxGeometry(wallThickness, wallHeight, roomSize), wallMaterial);
  leftWall.position.set(-roomSize / 2, wallHeight / 2, 0);
  leftWall.receiveShadow = true; leftWall.castShadow = true;
  room.add(leftWall);

  // Right wall
  const rightWall = new THREE.Mesh(new THREE.BoxGeometry(wallThickness, wallHeight, roomSize), wallMaterial);
  rightWall.position.set(roomSize / 2, wallHeight / 2, 0);
  rightWall.receiveShadow = true; rightWall.castShadow = true;
  room.add(rightWall);

  // Front wall with door opening
  const frontRightGeo = new THREE.BoxGeometry(2.0, wallHeight, wallThickness);
  const frontRight = new THREE.Mesh(frontRightGeo, wallMaterial);
  frontRight.position.set(1.5, wallHeight / 2, roomSize / 2);
  room.add(frontRight);

  const frontLeftGeo = new THREE.BoxGeometry(2.0, wallHeight, wallThickness);
  const frontLeft = new THREE.Mesh(frontLeftGeo, wallMaterial);
  frontLeft.position.set(-1.5, wallHeight / 2, roomSize / 2);
  room.add(frontLeft);

  const doorHeight = 2.2;
  const frontTopGeo = new THREE.BoxGeometry(1.0, wallHeight - doorHeight, wallThickness);
  const frontTop = new THREE.Mesh(frontTopGeo, wallMaterial);
  frontTop.position.set(0, doorHeight + (wallHeight - doorHeight) / 2, roomSize / 2);
  room.add(frontTop);

  // Door
  const doorGeo = new THREE.BoxGeometry(1.0, doorHeight, 0.05);
  const doorMat = new THREE.MeshStandardMaterial({ color: 0x442200, roughness: 0.6 });
  const doorMesh = new THREE.Mesh(doorGeo, doorMat);
  const doorGroup = new THREE.Group();
  doorGroup.position.set(-0.5, doorHeight / 2, roomSize / 2);
  doorMesh.position.set(0.5, 0, 0);
  doorMesh.name = "Door";
  doorGroup.add(doorMesh);

  const handleMat = new THREE.MeshStandardMaterial({ color: 0xaaaaaa, metalness: 0.8 });
  const handleGeo = new THREE.SphereGeometry(0.05);
  const handle = new THREE.Mesh(handleGeo, handleMat);
  handle.position.set(0.9, 0, 0.05);
  handle.name = "Door";
  doorGroup.add(handle);
  const handleInside = new THREE.Mesh(handleGeo, handleMat);
  handleInside.position.set(0.9, 0, -0.05);
  handleInside.name = "Door";
  doorGroup.add(handleInside);

  doorGroup.name = "DoorGroup";
  room.add(doorGroup);
  window.doorGroup = doorGroup;

  // Exit sign
  loader.load("exit_box.glb", (gltf) => {
    const exitSign = gltf.scene;
    exitSign.position.set(0, doorHeight + 0.15, roomSize / 2 - wallThickness / 2 - 0.01);
    exitSign.scale.set(0.65, 0.65, 0.65);
    exitSign.rotation.y = Math.PI / 2;
    room.add(exitSign);
  }, undefined, () => {});

  // Outdoor floor
  const outFloor = new THREE.Mesh(
    new THREE.BoxGeometry(roomSize, wallThickness, 4.0),
    new THREE.MeshStandardMaterial({ color: 0x333333 })
  );
  outFloor.position.set(0, -wallThickness / 2, 4.5);
  room.add(outFloor);

  // Exit path markings
  const pathMat = new THREE.MeshBasicMaterial({ color: 0x009900, side: THREE.DoubleSide });
  const borderMat = new THREE.MeshBasicMaterial({ color: 0xffcc00, side: THREE.DoubleSide });
  const pathY = 0.02;

  const vGreen = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 2.9), pathMat);
  vGreen.rotation.x = -Math.PI / 2;
  vGreen.position.set(0, pathY, 2.5 + 1.45);
  room.add(vGreen);

  const hGreen = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.8), pathMat);
  hGreen.rotation.x = -Math.PI / 2;
  hGreen.position.set(-1.3, pathY, 5.0);
  room.add(hGreen);

  // Ceiling light fixtures
  const lightFixtureMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xffffee,
    emissiveIntensity: 0.6,
  });
  [[-1, 2.95, -1], [1, 2.95, 1]].forEach((pos) => {
    const fixture = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.05, 0.2), lightFixtureMat);
    fixture.position.set(...pos);
    room.add(fixture);
  });

  scene.add(room);
}

// ==================== GAS PIPE (LEAK SOURCE) ====================
function createGasPipe() {
  const pipeGroup = new THREE.Group();
  const pipeMat = new THREE.MeshStandardMaterial({ color: 0x888888, metalness: 0.7, roughness: 0.3 });

  // Horizontal pipe along back wall
  const hPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.7, 10), pipeMat);
  hPipe.rotation.z = Math.PI / 2;
  pipeGroup.add(hPipe);

  // Vertical drop pipe
  const vPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.25, 10), pipeMat);
  vPipe.position.set(0.15, -0.12, 0);
  pipeGroup.add(vPipe);

  // Valve wheel (red)
  const valveWheel = new THREE.Mesh(
    new THREE.TorusGeometry(0.09, 0.015, 8, 14),
    new THREE.MeshStandardMaterial({ color: 0xff3300, metalness: 0.5, roughness: 0.4 })
  );
  valveWheel.rotation.x = Math.PI / 2;
  valveWheel.position.set(0.15, 0, 0);
  pipeGroup.add(valveWheel);

  // Crack / leak indicator (yellow-green glow)
  const crackMat = new THREE.MeshStandardMaterial({
    color: 0xaaff00,
    emissive: 0x44aa00,
    emissiveIntensity: 0.8,
  });
  const crack = new THREE.Mesh(new THREE.SphereGeometry(0.05, 7, 5), crackMat);
  crack.position.set(0.2, 0, 0);
  crack.name = "gas-valve";
  pipeGroup.add(crack);

  // Warning label
  const labelMat = new THREE.MeshStandardMaterial({ color: 0xffdd00, emissive: 0x443300, emissiveIntensity: 0.5 });
  const label = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 0.01), labelMat);
  label.position.set(-0.15, 0.08, 0);
  label.name = "gas-valve";
  pipeGroup.add(label);

  // Hitbox for interaction
  const hitbox = new THREE.Mesh(
    new THREE.BoxGeometry(0.8, 0.5, 0.4),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitbox.name = "gas-valve";
  pipeGroup.add(hitbox);

  pipeGroup.position.copy(leakSourcePosition);
  pipeGroup.position.z = -2.35; // push to back wall
  room.add(pipeGroup);
}

// ==================== FANS ====================
function createFanMesh(position, direction, index) {
  const fanGroup = new THREE.Group();

  const housingMat = new THREE.MeshStandardMaterial({ color: 0x555555, metalness: 0.5, roughness: 0.5 });
  const housing = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.05, 8, 20), housingMat);
  fanGroup.add(housing);

  // Center hub
  const hub = new THREE.Mesh(
    new THREE.CylinderGeometry(0.055, 0.055, 0.08, 8),
    new THREE.MeshStandardMaterial({ color: 0x333333, metalness: 0.8 })
  );
  hub.rotation.x = Math.PI / 2;
  fanGroup.add(hub);

  // Spinning blades group
  const bladesGroup = new THREE.Group();
  bladesGroup.userData.spindown = 0;
  const bladeMat = new THREE.MeshStandardMaterial({ color: 0x999999, metalness: 0.4 });
  for (let i = 0; i < 4; i++) {
    const angle = (i / 4) * Math.PI * 2;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.04, 0.035), bladeMat);
    blade.rotation.z = angle;
    blade.position.set(Math.cos(angle) * 0.1, Math.sin(angle) * 0.1, 0);
    bladesGroup.add(blade);
  }
  fanGroup.add(bladesGroup);

  // Guard grille (decorative bars)
  const grilleMat = new THREE.MeshStandardMaterial({ color: 0x444444, metalness: 0.6 });
  for (let i = 0; i < 3; i++) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.02, 0.01), grilleMat);
    bar.position.set(0, (i - 1) * 0.12, 0.03);
    fanGroup.add(bar);
  }

  // Interaction hitbox
  const hitbox = new THREE.Mesh(
    new THREE.BoxGeometry(0.7, 0.7, 0.3),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitbox.name = `fan${index}`;
  fanGroup.add(hitbox);

  // Orient fan face toward room interior
  fanGroup.position.copy(position);
  if (Math.abs(direction.x) > 0.5) {
    fanGroup.rotation.y = direction.x > 0 ? 0 : Math.PI;
  } else if (Math.abs(direction.z) > 0.5) {
    fanGroup.rotation.y = direction.z > 0 ? -Math.PI / 2 : Math.PI / 2;
  }

  // Wall mount bracket
  const bracket = new THREE.Mesh(
    new THREE.BoxGeometry(0.1, 0.6, 0.1),
    new THREE.MeshStandardMaterial({ color: 0x333333, metalness: 0.7 })
  );
  bracket.position.set(0, 0, -0.18);
  fanGroup.add(bracket);

  room.add(fanGroup);

  return {
    group: fanGroup,
    blades: bladesGroup,
    active: false,
    position: position.clone(),
    direction: direction.clone().normalize(),
    strength: 1.6,
    radius: 5.2,
  };
}

function createFans() {
  // Fan 1 – right wall, blows left across room
  const fan1 = createFanMesh(
    new THREE.Vector3(2.35, 1.85, -0.4),
    new THREE.Vector3(-1, 0, 0),
    0
  );
  // Fan 2 – back wall LEFT side, blows toward door
  const fan2 = createFanMesh(
    new THREE.Vector3(-0.6, 2.1, -2.35),
    new THREE.Vector3(0, 0, 1),
    1
  );
  fans.push(fan1, fan2);
}

// ==================== WINDOWS ====================
function createWindowMesh(position, direction, index) {
  const winGroup = new THREE.Group();
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x6b4f2a, roughness: 0.6 });

  // Frame bars
  const hBar = new THREE.BoxGeometry(1.0, 0.07, 0.07);
  const vBar = new THREE.BoxGeometry(0.07, 1.0, 0.07);

  const topBar = new THREE.Mesh(hBar, frameMat);   topBar.position.y = 0.5;  winGroup.add(topBar);
  const botBar = new THREE.Mesh(hBar, frameMat);   botBar.position.y = -0.5; winGroup.add(botBar);
  const leftBar = new THREE.Mesh(vBar, frameMat);  leftBar.position.x = -0.5; winGroup.add(leftBar);
  const rightBar = new THREE.Mesh(vBar, frameMat); rightBar.position.x = 0.5;  winGroup.add(rightBar);

  // Glass pane (openable)
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x88ccff,
    transparent: true,
    opacity: 0.35,
    metalness: 0.1,
    roughness: 0.05,
  });
  const glassGeo = new THREE.BoxGeometry(0.88, 0.88, 0.02);
  const glassMesh = new THREE.Mesh(glassGeo, glassMat);

  // Pivot group: rotate around left edge to open
  const glassPivot = new THREE.Group();
  glassPivot.position.x = -0.44;
  glassMesh.position.x = 0.44;
  glassPivot.add(glassMesh);
  winGroup.add(glassPivot);

  // Interaction hitbox
  const hitbox = new THREE.Mesh(
    new THREE.BoxGeometry(1.2, 1.2, 0.4),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitbox.name = `window${index}`;
  winGroup.add(hitbox);

  // Window sill
  const sill = new THREE.Mesh(
    new THREE.BoxGeometry(1.1, 0.06, 0.12),
    new THREE.MeshStandardMaterial({ color: 0xddddcc, roughness: 0.7 })
  );
  sill.position.set(0, -0.53, 0.06);
  winGroup.add(sill);

  winGroup.position.copy(position);
  // Rotate so window faces into room
  if (Math.abs(direction.x) > 0.5) {
    winGroup.rotation.y = Math.PI / 2;
  }

  room.add(winGroup);

  return {
    group: winGroup,
    glassPivot: glassPivot,
    open: false,
    position: position.clone(),
    direction: direction.clone().normalize(),
    ventRadius: 3.8,
    ventRate: 14,
  };
}

function createWindows() {
  // Window 1 – left wall
  const win1 = createWindowMesh(
    new THREE.Vector3(-2.4, 1.7, -1.2),
    new THREE.Vector3(-1, 0, 0),
    0
  );
  // Window 2 – back wall RIGHT side
  const win2 = createWindowMesh(
    new THREE.Vector3(1.5, 1.7, -2.4),
    new THREE.Vector3(0, 0, -1),
    1
  );
  windows_arr.push(win1, win2);
}

// ==================== GAS DETECTOR (FPS ITEM) ====================
function createGasDetector() {
  const detectorGroup = new THREE.Group();

  // Body
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(0.07, 0.17, 0.035),
    new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 0.5 })
  );
  detectorGroup.add(body);

  // Screen / LED indicator – color changes with proximity
  gasDetectorMat = new THREE.MeshStandardMaterial({
    color: 0x00ff00,
    emissive: 0x00ff00,
    emissiveIntensity: 0.9,
  });
  gasDetectorScreen = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.035, 0.01), gasDetectorMat);
  gasDetectorScreen.position.set(0, 0.04, 0.023);
  detectorGroup.add(gasDetectorScreen);

  // Probe tip
  const probe = new THREE.Mesh(
    new THREE.CylinderGeometry(0.006, 0.006, 0.09, 6),
    new THREE.MeshStandardMaterial({ color: 0x888888, metalness: 0.8 })
  );
  probe.position.set(0, 0.13, 0);
  detectorGroup.add(probe);

  // Grip ridges (decorative)
  const ridgeMat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.9 });
  for (let i = 0; i < 3; i++) {
    const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.008, 0.038), ridgeMat);
    ridge.position.set(0, -0.04 - i * 0.025, 0);
    detectorGroup.add(ridge);
  }

  // Position in FPS view (bottom-right of camera)
  detectorGroup.position.set(0.22, -0.19, -0.32);
  detectorGroup.rotation.set(-0.15, 0.25, 0.08);

  camera.add(detectorGroup);
  gasDetectorGroup = detectorGroup;
  scene.add(camera);
}

// ==================== GAS CONTROL FUNCTIONS ====================

function startGasLeak() {
  gasLeaking = true;
  gasConcentration = 0;
  gasStage = "leaking";
  gasEffect.setRate(4);
  updateAirSources();

  decisionLog.push({
    time: 0,
    action: "gas_leak_started",
    description: "Gaz sızıntısı başladı!",
  });
  console.log("💨 Gaz sızıntısı başladı!");
}

function toggleFan(index) {
  if (!gasLeaking) {
    showMessage("⚠️ Henüz gaz sızıntısı başlamadı!", 2000);
    return;
  }
  const fan = fans[index];
  fan.active = !fan.active;

  if (fan.active) {
    userScore += 15;
    showMessage(`✅ Vantilatör ${index + 1} açıldı! Hava dolaşımı başlıyor...`, 2500);
    decisionLog.push({
      time: Date.now() - startTime,
      action: `fan${index + 1}_on`,
      description: `Vantilatör ${index + 1} açıldı`,
    });
  } else {
    showMessage(`🛑 Vantilatör ${index + 1} kapatıldı.`, 2000);
    decisionLog.push({
      time: Date.now() - startTime,
      action: `fan${index + 1}_off`,
      description: `Vantilatör ${index + 1} kapatıldı`,
    });
  }

  updateAirSources();
  updateVentilationUI();
}

function toggleWindow(index) {
  if (!gasLeaking) {
    showMessage("⚠️ Henüz gaz sızıntısı başlamadı!", 2000);
    return;
  }
  const win = windows_arr[index];
  win.open = !win.open;

  if (win.open) {
    userScore += 20;
    win.glassPivot.rotation.y = -Math.PI / 2;
    showMessage(`✅ Pencere ${index + 1} açıldı! Taze hava giriyor...`, 2500);
    decisionLog.push({
      time: Date.now() - startTime,
      action: `window${index + 1}_open`,
      description: `Pencere ${index + 1} açıldı`,
    });
  } else {
    win.glassPivot.rotation.y = 0;
    showMessage(`🛑 Pencere ${index + 1} kapatıldı.`, 2000);
    decisionLog.push({
      time: Date.now() - startTime,
      action: `window${index + 1}_close`,
      description: `Pencere ${index + 1} kapatıldı`,
    });
  }

  updateAirSources();
  updateVentilationUI();
}

function updateAirSources() {
  const sources = [];

  fans.forEach((fan) => {
    sources.push({
      position: fan.position,
      direction: fan.direction,
      strength: fan.strength,
      radius: fan.radius,
      active: fan.active,
    });
  });

  windows_arr.forEach((win) => {
    sources.push({
      position: win.position,
      direction: win.direction,
      strength: 2.8,
      radius: win.ventRadius,
      active: win.open,
    });
  });

  gasEffect.setAirSources(sources);
}

function updateGasConcentration(dt) {
  if (!gasLeaking || scenarioEnded) return;

  const leakRate = 2.5; // % per second
  gasConcentration = Math.min(100, gasConcentration + leakRate * dt);

  // Fans reduce concentration
  fans.forEach((fan) => {
    if (fan.active) gasConcentration = Math.max(0, gasConcentration - 8.0 * dt);
  });

  // Open windows vent gas
  windows_arr.forEach((win) => {
    if (win.open) gasConcentration = Math.max(0, gasConcentration - win.ventRate * dt);
  });

  // Track peak concentration
  if (gasConcentration > maxGasConcentration) maxGasConcentration = gasConcentration;

  // Update gas particle emission rate proportional to concentration
  const gasRate = Math.max(2, gasConcentration * 0.18);
  gasEffect.setRate(gasRate);

  updateHazardState();
  updateConcentrationUI();

  // Success condition: concentration drops to safe level after meaningful accumulation
  const ventsActive =
    fans.some((f) => f.active) || windows_arr.some((w) => w.open);
  const peakReached = maxGasConcentration >= 10;
  const safeNow = gasConcentration <= 6;
  if (peakReached && safeNow && ventsActive && !successPending && !scenarioEnded) {
    successPending = true;
    showMessage("✅ Konsantrasyon güvenli seviyeye düştü! Oda temizleniyor...", 1500);
    setTimeout(() => {
      if (!scenarioEnded) endScenario("success");
    }, 1500);
  }

  // Failure condition
  if (gasConcentration >= 100 && !scenarioEnded) {
    endScenario("failure_maxed");
  }
}

function updateHazardState() {
  const prev = gasStage;

  if (gasConcentration < 30) {
    gasStage = "leaking";
  } else if (gasConcentration < 60) {
    gasStage = "warning";
  } else {
    gasStage = "danger";
  }

  if (gasStage !== prev) {
    if (gasStage === "warning") {
      showMessage("⚠️ Gaz konsantrasyonu yükseliyor! Vantilatörleri ve pencereleri açın!", 4000);
    } else if (gasStage === "danger" && !gasAlarmActive) {
      triggerGasAlarm();
    }

    // Toggle danger lighting
    if (window.dangerLights) {
      window.dangerLights.visible = (gasStage === "danger");
    }
    if (gasStage === "danger" && window.mainLights) {
      window.mainLights.children.forEach((light) => {
        if (light.isAmbientLight) light.intensity = 0.4;
      });
    } else if (gasStage !== "danger" && window.mainLights) {
      window.mainLights.children.forEach((light) => {
        if (light.isAmbientLight) light.intensity = 1.35;
      });
    }
  }

  // Danger overlay color
  const overlay = document.getElementById("danger-overlay");
  if (overlay) {
    const t = gasConcentration / 100;
    if (gasStage === "danger") {
      overlay.style.background = `rgba(200, 60, 0, ${t * 0.28})`;
    } else if (gasStage === "warning") {
      overlay.style.background = `rgba(200, 160, 0, ${t * 0.18})`;
    } else {
      overlay.style.background = `rgba(50, 200, 50, ${t * 0.12})`;
    }
  }
}

function triggerGasAlarm() {
  if (gasAlarmActive) return;
  gasAlarmActive = true;

  decisionLog.push({
    time: Date.now() - startTime,
    action: "alarm_triggered",
    description: "Gaz alarmı tetiklendi! Konsantrasyon %60 eşiğini aştı.",
  });

  showMessage("🚨 ALARM! Gaz konsantrasyonu TEHLİKELİ SEVİYEDE! Havalandırmayı açın!", 6000);

  try {
    if (!alarmAudio) {
      alarmAudio = new Audio("assets/audio/alarm.mp3");
      alarmAudio.loop = true;
      alarmAudio.volume = 0.65;
    }
    alarmAudio.currentTime = 0;
    alarmAudio.play().catch((e) => console.warn("Audio play failed:", e));
  } catch (e) {
    console.warn("Audio error:", e);
  }
}

function updateGasDetector() {
  if (!gasDetectorScreen || !gasLeaking) return;

  const dist = camera.position.distanceTo(leakSourcePosition);
  const maxRange = 3.2;
  const t = THREE.MathUtils.clamp(1.0 - dist / maxRange, 0, 1);

  // Three-stop linear lerp: green(0,1,0) → yellow(1,1,0) → red(1,0,0)
  const r = Math.min(1, t * 2);
  const g = Math.min(1, (1 - t) * 2);

  // Match the PPM text ratio (g scaled to ~0.78) so the LED reads the same
  // hue on-screen instead of being blown out by bloom.
  const lr = r;
  const lg = g * (200 / 255);
  gasDetectorMat.color.setRGB(lr, lg, 0);
  gasDetectorMat.emissive.setRGB(lr, lg, 0);
  gasDetectorMat.emissiveIntensity = 0.35;

  const reading = Math.round(t * 100);
  const readingEl = document.getElementById("detector-reading");
  if (readingEl) {
    readingEl.textContent = reading + " ppm";
    readingEl.style.color = `rgb(${Math.round(r * 255)}, ${Math.round(g * 200)}, 0)`;
    readingEl.style.textShadow = `0 0 10px rgb(${Math.round(r * 255)}, ${Math.round(g * 200)}, 0)`;
  }

  const panel = document.getElementById("detector-panel");
  if (panel) {
    panel.style.borderColor = `rgb(${Math.round(r * 255)}, ${Math.round(g * 200)}, 0)`;
  }
}

function updateConcentrationUI() {
  const pct = gasConcentration;

  const bar = document.getElementById("concentration-bar");
  const pctText = document.getElementById("concentration-text");
  const gauge = document.getElementById("gas-gauge");
  const statusDiv = document.getElementById("gasStatus");

  if (bar) bar.style.width = pct + "%";
  if (pctText) pctText.textContent = Math.round(pct) + "%";

  // Color coding by stage
  if (pct < 30) {
    if (bar) bar.style.backgroundColor = "#00cc00";
    if (gauge) gauge.style.borderColor = "#00cc00";
    if (pctText) pctText.style.color = "#00ff00";
  } else if (pct < 60) {
    if (bar) bar.style.backgroundColor = "#ffaa00";
    if (gauge) gauge.style.borderColor = "#ffaa00";
    if (pctText) pctText.style.color = "#ffaa00";
  } else {
    if (bar) bar.style.backgroundColor = "#ff2200";
    if (gauge) gauge.style.borderColor = "#ff2200";
    if (pctText) pctText.style.color = "#ff4400";
  }

  if (!statusDiv) return;
  if (gasStage === "danger") {
    statusDiv.textContent = "🚨 TEHLİKE! Gaz konsantrasyonu kritik! Havalandırın!";
    statusDiv.style.color = "#ff2200";
    statusDiv.style.borderColor = "#ff2200";
    statusDiv.style.animation = "pulse 0.4s infinite";
  } else if (gasStage === "warning") {
    statusDiv.textContent = `⚠️ UYARI! Gaz seviyesi yükseliyor! (${Math.round(pct)}%)`;
    statusDiv.style.color = "#ffaa00";
    statusDiv.style.borderColor = "#ffaa00";
    statusDiv.style.animation = "none";
  } else if (gasLeaking) {
    statusDiv.textContent = `💨 Gaz sızıntısı devam ediyor... Konsantrasyon: ${Math.round(pct)}%`;
    statusDiv.style.color = "#ffff00";
    statusDiv.style.borderColor = "#ffff00";
    statusDiv.style.animation = "none";
  }
}

function updateVentilationUI() {
  const labels = [
    { id: "fan1-status", state: fans[0]?.active, label: "Vantilatör 1" },
    { id: "fan2-status", state: fans[1]?.active, label: "Vantilatör 2" },
    { id: "win1-status", state: windows_arr[0]?.open, label: "Pencere 1" },
    { id: "win2-status", state: windows_arr[1]?.open, label: "Pencere 2" },
  ];

  labels.forEach(({ id, state, label }) => {
    const el = document.getElementById(id);
    if (!el) return;
    const statusText = state
      ? `<span class="vent-on">AÇIK</span>`
      : `<span class="vent-off">KAPALI</span>`;
    el.innerHTML = `${label}: ${statusText}`;
  });
}

// ==================== SCENARIO FLOW ====================

function showMessage(message, duration = 4000) {
  const messageDiv = document.getElementById("messageBox");
  if (messageDiv) {
    messageDiv.textContent = message;
    messageDiv.style.display = "block";
    setTimeout(() => { messageDiv.style.display = "none"; }, duration);
  }
}

function startScenario() {
  const startBtn = document.getElementById("startScenarioBtn");
  if (startBtn) startBtn.style.display = "none";

  const instructionsDiv = document.getElementById("instructions");
  if (instructionsDiv && !instructionsDiv.classList.contains("collapsed")) {
    instructionsDiv.classList.add("collapsed");
  }

  const statusDiv = document.getElementById("gasStatus");
  if (statusDiv) {
    statusDiv.textContent = "🏢 Ofise giriyorsunuz...";
    statusDiv.style.color = "#ffffff";
    statusDiv.style.borderColor = "#ffffff";
  }

  setTimeout(() => {
    if (statusDiv) {
      statusDiv.textContent = "⚠️ GAZ SIZINTISI TESPİT EDİLDİ! Havalandırmayı açın!";
      statusDiv.style.color = "#ffff00";
      statusDiv.style.borderColor = "#ffff00";
    }

    startGasLeak();
    timerStarted = true;
    startTime = Date.now();

    const timerDiv = document.getElementById("timer");
    if (timerDiv) timerDiv.style.display = "block";

    if (controls && !controls.isLocked) controls.lock();

    const crosshair = document.getElementById("crosshair");
    if (crosshair) crosshair.style.display = "block";
  }, 2000);
}

function endScenario(result) {
  if (scenarioEnded) return;
  scenarioEnded = true;
  timerStarted = false;

  const totalTime = ((Date.now() - startTime) / 1000).toFixed(1);

  gasLeaking = false;
  gasEffect.setRate(0);

  if (alarmAudio) { alarmAudio.pause(); alarmAudio.currentTime = 0; }
  if (window.dangerLights) window.dangerLights.visible = false;
  if (window.mainLights) {
    window.mainLights.children.forEach((l) => { if (l.isAmbientLight) l.intensity = 1.35; });
  }

  const timerDiv = document.getElementById("timer");
  if (timerDiv) timerDiv.style.display = "none";

  const overlay = document.getElementById("danger-overlay");
  if (overlay) overlay.style.background = "rgba(0,0,0,0)";

  const resultDiv = document.getElementById("resultScreen");
  const resultTitle = document.getElementById("resultTitle");
  const resultText = document.getElementById("resultText");
  const scoreText = document.getElementById("scoreText");
  const timeText = document.getElementById("timeText");
  const maxConcText = document.getElementById("maxConcText");
  const logText = document.getElementById("decisionLog");

  if (!resultDiv) return;
  resultDiv.style.display = "block";

  let title, text, color;

  switch (result) {
    case "success":
      title = "✅ TEBRİKLER! Oda güvenli hale getirildi!";
      text = "Havalandırma sistemini başarıyla kullandınız ve gaz konsantrasyonunu güvenli seviyeye düşürdünüz. Ortam artık nefes alınabilir!";
      color = "#00ff88";
      userScore += 50;
      break;
    case "failure_maxed":
      title = "❌ BAŞARISIZ: Gaz konsantrasyonu kritik seviyeye ulaştı!";
      text = "Gaz konsantrasyonu %100'e ulaştı. Acil tahliye gerekiyor! Bir sonraki denemede vantilatörleri ve pencereleri daha erken açın.";
      color = "#ff4400";
      break;
    default:
      title = "Senaryo Sona Erdi";
      text = "Simülasyon tamamlandı.";
      color = "#ffffff";
  }

  resultTitle.textContent = title;
  resultTitle.style.color = color;
  resultText.textContent = text;
  scoreText.textContent = `Toplam Puan: ${userScore} / 200`;
  timeText.textContent = `Toplam Süre: ${totalTime} saniye`;
  if (maxConcText) maxConcText.textContent = `${Math.round(maxGasConcentration)}%`;

  let logHTML = "<h4>Karar Geçmişi:</h4><ul>";
  decisionLog.forEach((log) => {
    logHTML += `<li>[${(log.time / 1000).toFixed(1)}s] ${log.description}</li>`;
  });
  logHTML += "</ul>";
  logText.innerHTML = logHTML;

  if (controls) controls.unlock();

  setTimeout(() => {
    try { exportToCSV(totalTime, userScore, title + " - " + text); } catch (e) {}
  }, 500);
}

// ==================== INTERACTION ====================

function updateInteraction() {
  if (!controls.isLocked) {
    if (interactionHintDiv) interactionHintDiv.style.display = "none";
    return;
  }

  const raycaster = new THREE.Raycaster();
  raycaster.setFromCamera(new THREE.Vector2(0, 0), camera);

  let foundInteractable = null;
  let hintText = "";

  if (room) {
    const intersects = raycaster.intersectObjects(room.children, true);
    if (intersects.length > 0) {
      const object = intersects[0].object;
      const dist = intersects[0].distance;

      if (dist < 3.5) {
        if (object.name === "fan0" || object.name === "fan1") {
          const idx = parseInt(object.name.charAt(3));
          foundInteractable = object;
          const isOn = fans[idx]?.active;
          hintText = isOn
            ? `🌀 VANTİLATÖR ${idx + 1} KAPATMAK İÇİN [E]`
            : `🌀 VANTİLATÖR ${idx + 1} AÇMAK İÇİN [E]`;
        } else if (object.name === "window0" || object.name === "window1") {
          const idx = parseInt(object.name.charAt(6));
          foundInteractable = object;
          const isOpen = windows_arr[idx]?.open;
          hintText = isOpen
            ? `🪟 PENCERE ${idx + 1} KAPATMAK İÇİN [E]`
            : `🪟 PENCERE ${idx + 1} AÇMAK İÇİN [E]`;
        } else if (object.name === "gas-valve") {
          foundInteractable = object;
          hintText = "⚠️ GAZ SIZINTISI KAYNAGI";
        } else if (object.name === "Door") {
          foundInteractable = object;
          hintText = window.isDoorOpen ? "🚪 KAPIYI KAPATMAK İÇİN [E]" : "🚪 KAPIYI AÇMAK İÇİN [E]";
        }
      }
    }
  }

  currentInteractable = foundInteractable;

  if (!interactionHintDiv) {
    interactionHintDiv = document.createElement("div");
    interactionHintDiv.style.cssText = `
      position: fixed; top: 55%; left: 50%;
      transform: translate(-50%, -50%);
      color: #ffffff; font-family: Arial, sans-serif;
      font-size: 18px; font-weight: bold;
      text-shadow: 0px 0px 5px #000000;
      pointer-events: none; display: none; z-index: 1000;
    `;
    document.body.appendChild(interactionHintDiv);
  }

  const crosshair = document.getElementById("crosshair");
  if (currentInteractable) {
    interactionHintDiv.textContent = hintText;
    interactionHintDiv.style.display = "block";
    if (crosshair) crosshair.style.backgroundColor = "rgba(100, 255, 150, 0.9)";
  } else {
    interactionHintDiv.style.display = "none";
    if (crosshair) crosshair.style.backgroundColor = "rgba(255, 255, 255, 0.8)";
  }
}

// ==================== ROOM TOUR ====================
let tourOverlay;

function showTourMessage(text) {
  if (!tourOverlay) {
    tourOverlay = document.createElement("div");
    tourOverlay.style.cssText = `
      position: fixed; bottom: 20%; left: 50%;
      transform: translate(-50%, 0);
      background: rgba(0,0,0,0.85);
      color: #00ffaa; padding: 18px 36px;
      font-size: 20px; font-weight: bold;
      border-radius: 12px; border: 2px solid #00cc88;
      text-align: center; z-index: 10000;
      transition: opacity 0.5s; pointer-events: none;
    `;
    document.body.appendChild(tourOverlay);
  }
  tourOverlay.textContent = text;
  tourOverlay.style.opacity = "1";
}

function hideTourMessage() {
  if (tourOverlay) tourOverlay.style.opacity = "0";
}

function tweenCameraLookAt(targetPos, targetLookAt, duration) {
  return new Promise((resolve) => {
    const startPos = camera.position.clone();
    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    const startLookAt = startPos.clone().add(forward.multiplyScalar(2));
    const t0 = Date.now();

    function update() {
      const now = Date.now();
      let prog = (now - t0) / duration;
      if (prog > 1) prog = 1;
      const ease = prog < 0.5 ? 2 * prog * prog : 1 - Math.pow(-2 * prog + 2, 2) / 2;
      camera.position.lerpVectors(startPos, targetPos, ease);
      const look = new THREE.Vector3().lerpVectors(startLookAt, targetLookAt, ease);
      camera.lookAt(look);
      if (prog < 1) requestAnimationFrame(update);
      else resolve();
    }
    update();
  });
}

function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

async function runRoomTour() {
  console.log("🎬 Oda turu başlıyor...");
  if (controls) controls.unlock();

  const initialPos = new THREE.Vector3(0, 1.6, 2.0);
  const centerPos = new THREE.Vector3(0, 1.6, 0.5);

  const targets = [
    {
      pos: centerPos,
      look: leakSourcePosition.clone(),
      text: "💨 Gaz sızıntısı arka duvardan başlayacak (boru vanası).",
      wait: 2200,
    },
    {
      pos: centerPos,
      look: new THREE.Vector3(2.3, 1.85, -0.4),
      text: "🌀 Vantilatör 1 – sağ duvar. [E] ile açıp kapatın.",
      wait: 2500,
    },
    {
      pos: centerPos,
      look: new THREE.Vector3(-2.4, 1.7, -1.2),
      text: "🪟 Pencere 1 – sol duvar. Açarak gazı dışarı atın.",
      wait: 2500,
    },
    {
      pos: new THREE.Vector3(0, 1.6, 0),
      look: new THREE.Vector3(0, 1.5, 3.0),
      text: "🚪 Acil Çıkış – konsantrasyon kritik olursa buradan tahliye edin.",
      wait: 2000,
    },
  ];

  for (const target of targets) {
    showTourMessage(target.text);
    await tweenCameraLookAt(target.pos, target.look, 1500);
    await sleep(target.wait);
  }

  hideTourMessage();
  showTourMessage("✅ Simülasyon Başlıyor! Hazır olun...");
  await tweenCameraLookAt(initialPos, new THREE.Vector3(0, 1.6, -2.0), 1500);
  await sleep(1000);
  hideTourMessage();

  const startBtn = document.getElementById("startScenarioBtn");
  if (startBtn) {
    startBtn.style.display = "block";
    startBtn.style.transform = "translate(-50%, -50%) scale(1.1)";
    startBtn.style.transition = "transform 0.5s";
    setTimeout(() => { startBtn.style.transform = "translate(-50%, -50%) scale(1.0)"; }, 500);
  }
}

// ==================== ANIMATE LOOP ====================
function animate() {
  requestAnimationFrame(animate);

  deltaTime = clock.getDelta();

  controls.update();
  updateFirstPersonMovement(deltaTime);
  updateInteraction();

  if (!guiObject.pauseBoolean) {
    // Gas system updates
    if (gasLeaking && !scenarioEnded) {
      updateGasConcentration(deltaTime);
      updateGasDetector();
      gasEffect.update(deltaTime);

      // Spin active fans (spin-down when turned off)
      fans.forEach((fan) => {
        if (!fan.blades) return;
        if (fan.active) {
          fan.blades.userData.spindown = 4.5;
          fan.blades.rotation.z += 5.0 * deltaTime;
        } else if (fan.blades.userData.spindown > 0) {
          fan.blades.userData.spindown = Math.max(0, fan.blades.userData.spindown - deltaTime * 1.8);
          fan.blades.rotation.z += fan.blades.userData.spindown * deltaTime;
        }
      });
    } else if (!gasLeaking && gasEffect) {
      // Keep updating particles even after leak stops (let them dissipate)
      gasEffect.update(deltaTime);
    }
  }

  // Timer display
  if (timerStarted && !scenarioEnded) {
    const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
    const timerDiv = document.getElementById("timer");
    if (timerDiv) {
      timerDiv.textContent = `⏱️ Geçen Süre: ${elapsed}s`;
      if (gasStage === "danger") timerDiv.style.color = "#ff4400";
      else if (gasStage === "warning") timerDiv.style.color = "#ffaa00";
      else timerDiv.style.color = "#00ff88";
    }
  }

  if (composer) {
    composer.render();
  } else {
    renderer.render(scene, camera);
  }

  renderer.toneMappingExposure = guiObject.value3;
}

// ==================== CSV EXPORT ====================
function exportToCSV(totalTime, score, resultText) {
  const user = window.userData || { name: "Bilinmeyen", surname: "Kullanıcı", startTime: new Date().toLocaleString() };

  function fmtTime(seconds) {
    const s = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
    const m = Math.floor(s / 60);
    const sec = Math.floor(s % 60);
    const t = Math.floor((s - Math.floor(s)) * 10);
    return `${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}.${t}`;
  }

  let csv = "﻿";
  csv += "Gaz Sızıntısı Simülasyon Raporu\n";
  csv += "--------------------------------\n";
  csv += `Ad Soyad;${user.name} ${user.surname}\n`;
  csv += `Tarih;${user.startTime}\n`;
  csv += `Toplam Süre;${totalTime} saniye\n`;
  csv += `Puan;${score}\n`;
  csv += `Maks. Konsantrasyon;${Math.round(maxGasConcentration)}%\n`;
  csv += `Sonuç;${resultText.replace(/\n/g, " ")}\n\n`;
  csv += "KARAR DÖKÜMÜ\nZaman;Eylem;Açıklama\n";
  decisionLog.forEach((log) => {
    const t = typeof log.time === "number" ? log.time / 1000 : 0;
    csv += `'${fmtTime(t)};${log.action};${log.description.replace(/;/g, ",")}\n`;
  });

  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  const dateStr = new Date().toISOString().slice(0, 10);
  link.setAttribute("href", url);
  link.setAttribute("download", `GazSizintisi_${user.name}_${user.surname}_${dateStr}.csv`);
  link.style.visibility = "hidden";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

// ==================== GUI ====================
function addGUI() {
  if (guiEnable) {
    const gui = new GUI();
    const folder = gui.addFolder("Gas Sim");
    folder.add(guiObject, "value3", 0, 3).name("Brightness");
    folder.add(guiObject, "pauseBoolean").name("Pause");
  }
}

// ==================== STATS ====================
const stats = () => {
  if (statsEnable) {
    const s1 = new Stats(); s1.showPanel(0);
    const s2 = new Stats(); s2.showPanel(1); s2.dom.style.cssText = "position:absolute;top:0;left:80px;";
    document.body.appendChild(s1.dom);
    document.body.appendChild(s2.dom);
    function su() { requestAnimationFrame(su); s1.update(); s2.update(); }
    su();
  }
};
stats();

// ==================== EXPORTS ====================
window.gasSimulation = {
  startScenario: startScenario,
  startGasLeak: startGasLeak,
  toggleFan: toggleFan,
  toggleWindow: toggleWindow,
  runRoomTour: runRoomTour,
};

// On page load: show controls intro after 1s
window.addEventListener("load", () => {
  setTimeout(() => {
    if (controls) controls.unlock();
    const controlsIntro = document.getElementById("controls-intro");
    if (controlsIntro) controlsIntro.style.display = "block";
  }, 1000);
});
