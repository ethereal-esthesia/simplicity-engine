import * as THREE from 'three';

const RADIUS = 1.28;
const COUNT = 180;
const TEXTURE_SIZE = 32;
const GRANULARITY = 4;

export function gaussianPixelArea(x, y, center, radius, granularity) {
  let sum = 0;
  for (let gy = 0; gy < granularity; gy++) {
    for (let gx = 0; gx < granularity; gx++) {
      const dx = x + (gx + 0.5) / granularity - center;
      const dy = y + (gy + 0.5) / granularity - center;
      const distanceSquared = dx * dx + dy * dy;
      if (distanceSquared <= radius * radius) {
        sum += Math.exp(-9 * distanceSquared / (2 * radius * radius)) / Math.sqrt(2 * Math.PI);
      }
    }
  }
  return sum / (granularity * granularity * 4);
}

export function createSnowTexture() {
  const data = new Uint8Array(TEXTURE_SIZE * TEXTURE_SIZE * 4);
  const center = TEXTURE_SIZE / 2;
  // Normalize the Gaussian peak for sprite alpha; the profile and cutoff remain unchanged.
  const peak = gaussianPixelArea(center - 1, center - 1, center, center, GRANULARITY);
  for (let y = 0; y < TEXTURE_SIZE; y++) {
    for (let x = 0; x < TEXTURE_SIZE; x++) {
      const offset = (y * TEXTURE_SIZE + x) * 4;
      data[offset] = data[offset + 1] = data[offset + 2] = 255;
      data[offset + 3] = Math.round(255 * gaussianPixelArea(x, y, center, center, GRANULARITY) / peak);
    }
  }
  const texture = new THREE.DataTexture(data, TEXTURE_SIZE, TEXTURE_SIZE);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

export function createSnow(random = Math.random) {
  const positions = new Float32Array(COUNT * 3);
  const flakes = [];
  for (let i = 0; i < COUNT; i++) {
    const radialDistance = Math.sqrt(random()) * (RADIUS - 0.12);
    const angle = random() * Math.PI * 2;
    flakes.push({
      x: radialDistance * Math.cos(angle),
      z: radialDistance * Math.sin(angle),
      phase: random(),
      speed: 0.045 + random() * 0.04,
      drift: random() * Math.PI * 2,
    });
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const texture = createSnowTexture();
  const material = new THREE.PointsMaterial({
    color: 0xf6fbff,
    size: 0.055,
    map: texture,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  let elapsed = 0;

  function update(deltaSeconds) {
    elapsed += deltaSeconds;
    flakes.forEach((flake, i) => {
      const x = flake.x + 0.06 * Math.sin(elapsed * 0.7 + flake.drift);
      const z = flake.z + 0.06 * Math.cos(elapsed * 0.5 + flake.drift);
      const halfHeight = Math.sqrt(Math.max(0, RADIUS * RADIUS - x * x - z * z));
      const progress = (flake.phase + elapsed * flake.speed) % 1;
      positions[i * 3] = x;
      positions[i * 3 + 1] = halfHeight * (1 - 2 * progress);
      positions[i * 3 + 2] = z;
    });
    geometry.attributes.position.needsUpdate = true;
  }

  update(0);
  return {
    points,
    update,
    dispose() {
      geometry.dispose();
      material.dispose();
      texture.dispose();
    },
  };
}
