import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createSnow } from './snow.js';

export function createGlassSphere(container, {
  reducedMotion = matchMedia('(prefers-reduced-motion: reduce)'),
  onContextLost,
  snow = false,
} = {}) {
  if (!container || typeof container.append !== 'function') {
    throw new TypeError('createGlassSphere requires a container element.');
  }

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  container.append(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#263028');
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const environment = pmrem.fromScene(room, 0.04);
  scene.environment = environment.texture;
  room.dispose();
  pmrem.dispose();

  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 100);
  camera.position.set(0, 1.25, 7.3);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 0.25, 0);
  controls.enableDamping = true;
  controls.enablePan = false;
  controls.minDistance = 4.7;
  controls.maxDistance = 10;
  controls.minPolarAngle = Math.PI * 0.25;
  controls.maxPolarAngle = Math.PI * 0.54;
  controls.update();
  controls.saveState();

  scene.add(new THREE.HemisphereLight(0xe4f6db, 0x303828, 1.3));
  const key = new THREE.DirectionalLight(0xfff5dd, 3.2);
  key.position.set(-3, 6, 4);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.left = -4;
  key.shadow.camera.right = 4;
  key.shadow.camera.top = 4;
  key.shadow.camera.bottom = -4;
  key.shadow.bias = -0.0002;
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xc5e9bb, 2);
  rim.position.set(4, 2, -3);
  scene.add(rim);

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(200, 200),
    new THREE.MeshStandardMaterial({ color: '#303b30', roughness: 0.88 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -1.52;
  floor.receiveShadow = true;
  scene.add(floor);

  const plinth = new THREE.Mesh(
    new THREE.CylinderGeometry(1.48, 1.52, 0.18, 96),
    new THREE.MeshStandardMaterial({ color: '#a6ad91', roughness: 0.5, metalness: 0.18 }),
  );
  plinth.position.y = -1.43;
  plinth.receiveShadow = true;
  scene.add(plinth);
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(1.38, 0.012, 8, 128),
    new THREE.MeshStandardMaterial({ color: '#d9e8c1', metalness: 0.72, roughness: 0.25 }),
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = -1.33;
  scene.add(ring);

  const glass = new THREE.Mesh(
    new THREE.SphereGeometry(1.42, 96, 64),
    new THREE.MeshPhysicalMaterial({
      color: '#f5fff0',
      metalness: 0,
      roughness: 0.025,
      transmission: 1,
      thickness: 0.55,
      ior: 1.5,
      attenuationColor: '#c4e5c4',
      attenuationDistance: 6,
      envMapIntensity: 1,
    }),
  );
  glass.castShadow = false;
  if (snow) glass.material.depthWrite = false;
  scene.add(glass);

  const forms = new THREE.Group();
  scene.add(forms);
  const leafMaterial = new THREE.MeshPhysicalMaterial({
    color: '#c4e7a4', roughness: 0.28, metalness: 0.12, side: THREE.DoubleSide,
  });
  const darkMaterial = new THREE.MeshStandardMaterial({ color: '#597f66', roughness: 0.4, metalness: 0.15, side: THREE.DoubleSide });
  const leafGeometry = new THREE.SphereGeometry(1, 48, 32);
  for (let i = 0; i < 7; i++) {
    const leaf = new THREE.Mesh(leafGeometry, i % 3 === 0 ? darkMaterial : leafMaterial);
    const angle = i * Math.PI * 2 / 7;
    leaf.scale.set(0.23, 0.62, 0.08);
    leaf.position.set(Math.sin(angle) * 0.38, -0.12 + (i % 3) * 0.14, Math.cos(angle) * 0.24);
    leaf.rotation.set(Math.cos(angle) * 0.55, angle, -Math.sin(angle) * 0.68);
    forms.add(leaf);
  }
  const center = new THREE.Mesh(
    new THREE.SphereGeometry(0.22, 32, 24),
    new THREE.MeshStandardMaterial({ color: '#eddaaa', metalness: 0.5, roughness: 0.23 }),
  );
  forms.add(center);
  const stem = new THREE.Mesh(
    new THREE.CylinderGeometry(0.025, 0.035, 0.8, 16),
    new THREE.MeshStandardMaterial({ color: '#a8be8b', metalness: 0.25, roughness: 0.4 }),
  );
  stem.position.y = -0.72;
  forms.add(stem);

  const flurries = snow ? createSnow() : null;
  if (flurries) scene.add(flurries.points);

  const resize = () => {
    const width = container.clientWidth;
    const height = container.clientHeight;
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(container);
  resize();
  const handleContextLost = event => {
    event.preventDefault();
    onContextLost?.();
  };
  renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
  let previousTime;
  renderer.setAnimationLoop(time => {
    if (!reducedMotion.matches) {
      forms.rotation.y = time * 0.00012;
      if (previousTime !== undefined) flurries?.update(Math.min((time - previousTime) / 1000, 0.1));
    }
    previousTime = time;
    controls.update();
    renderer.render(scene, camera);
  });

  let disposed = false;
  return {
    reset() {
      controls.reset();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      renderer.setAnimationLoop(null);
      observer.disconnect();
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      controls.dispose();
      if (flurries) {
        scene.remove(flurries.points);
        flurries.dispose();
      }
      const geometries = new Set();
      const materials = new Set();
      scene.traverse(object => {
        if (object.geometry) geometries.add(object.geometry);
        if (Array.isArray(object.material)) object.material.forEach(material => materials.add(material));
        else if (object.material) materials.add(object.material);
      });
      geometries.forEach(geometry => geometry.dispose());
      materials.forEach(material => material.dispose());
      environment.texture.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
