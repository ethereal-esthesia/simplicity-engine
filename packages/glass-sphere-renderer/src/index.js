import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createSnow } from './snow.js';
import { createGalaxy } from './galaxy.js';
import { createBaseReflection } from './reflection.js';
import { createSceneBackground, validateBackground } from './background.js';

export function createGlassSphere(container, {
  reducedMotion = matchMedia('(prefers-reduced-motion: reduce)'),
  onContextLost,
  snow = false,
  galaxyImage,
  galaxySideImage,
  background = 'black',
} = {}) {
  if (!container || typeof container.append !== 'function') {
    throw new TypeError('createGlassSphere requires a container element.');
  }

  validateBackground(background);
  if (galaxySideImage !== undefined && galaxyImage === undefined) {
    throw new TypeError('galaxySideImage requires galaxyImage.');
  }
  const galaxy = galaxyImage === undefined ? null : createGalaxy(galaxyImage, galaxySideImage);
  const scene = new THREE.Scene();
  const hemisphere = new THREE.HemisphereLight(0xffffff, 0x303030, 1.3);
  const rim = new THREE.DirectionalLight(0xffffff, 2);
  const sceneBackground = createSceneBackground(scene, hemisphere, rim, background);
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  container.append(renderer.domElement);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const environment = pmrem.fromScene(room, 0.04);
  scene.environment = environment.texture;
  if (galaxy) scene.environmentIntensity = 0.08;
  room.dispose();
  pmrem.dispose();

  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 100);
  camera.position.set(0, 1.25, 8.3);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 0.05, 0);
  controls.enableDamping = true;
  controls.enablePan = false;
  controls.minDistance = 4.7;
  controls.maxDistance = 10;
  controls.minPolarAngle = Math.PI * 0.25;
  controls.maxPolarAngle = Math.PI * 0.54;
  controls.update();
  controls.saveState();

  scene.add(hemisphere);
  const key = new THREE.DirectionalLight(0xffffff, 3.2);
  key.position.set(-3, 6, 4);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.left = -4;
  key.shadow.camera.right = 4;
  key.shadow.camera.top = 4;
  key.shadow.camera.bottom = -4;
  key.shadow.bias = -0.0002;
  scene.add(key);
  rim.position.set(4, 2, -3);
  scene.add(rim);

  const baseMaterial = new THREE.MeshStandardMaterial({ color: '#101318', roughness: 0.55, metalness: 0.3 });
  const plinth = new THREE.Mesh(new RoundedBoxGeometry(3.04, 0.38, 3.04, 4, 0.055), baseMaterial);
  plinth.position.y = -1.58;
  plinth.receiveShadow = true;
  scene.add(plinth);
  const top = new THREE.Mesh(new RoundedBoxGeometry(2.84, 0.1, 2.84, 4, 0.04), baseMaterial);
  top.position.y = -1.39;
  top.receiveShadow = true;
  scene.add(top);
  const reflection = createBaseReflection();
  scene.add(reflection);

  const glass = new THREE.Mesh(
    new THREE.SphereGeometry(1.42, 96, 64),
    new THREE.MeshPhysicalMaterial({
      color: '#ffffff',
      metalness: 0,
      roughness: 0.025,
      transmission: 1,
      thickness: 0.55,
      ior: 1.5,
      attenuationColor: '#ffffff',
      attenuationDistance: 6,
      envMapIntensity: 1,
    }),
  );
  glass.castShadow = false;
  if (snow || galaxy) glass.material.depthWrite = false;
  scene.add(glass);

  const forms = new THREE.Group();
  scene.add(forms);
  if (galaxy) forms.add(galaxy.points);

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
      forms.rotation.z = time * 0.000035;
      if (previousTime !== undefined) flurries?.update(Math.min((time - previousTime) / 1000, 0.1));
    }
    previousTime = time;
    controls.update();
    galaxy?.update(camera);
    renderer.render(scene, camera);
  });

  let disposed = false;
  return {
    setBackground: sceneBackground.setBackground,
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
      if (galaxy) {
        forms.remove(galaxy.points);
        galaxy.dispose();
      }
      if (flurries) {
        scene.remove(flurries.points);
        flurries.dispose();
      }
      scene.remove(reflection);
      reflection.geometry.dispose();
      reflection.dispose();
      const geometries = new Set();
      const materials = new Set();
      scene.traverse(object => {
        if (object.geometry) geometries.add(object.geometry);
        if (Array.isArray(object.material)) object.material.forEach(material => materials.add(material));
        else if (object.material) materials.add(object.material);
      });
      geometries.forEach(geometry => geometry.dispose());
      materials.forEach(material => material.dispose());
      sceneBackground.dispose();
      environment.texture.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
