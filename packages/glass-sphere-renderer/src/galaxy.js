import * as THREE from 'three';
import { createSnowTexture } from './snow.js';

const POINT_COUNT = 24000;
const MAX_SAMPLES = 65536;
const GALAXY_RADIUS = 1.2;

export function createGalaxy(image) {
  const { width, height, data } = image ?? {};
  if (!Number.isSafeInteger(width) || width <= 0 ||
      !Number.isSafeInteger(height) || height <= 0 ||
      !(data instanceof Uint8ClampedArray || data instanceof Uint8Array) ||
      data.length !== width * height * 4) {
    throw new TypeError('galaxyImage must contain valid 8-bit RGBA image data.');
  }

  let stride = Math.max(1, Math.ceil(Math.sqrt(width * height / MAX_SAMPLES)),
    Math.ceil(width / MAX_SAMPLES), Math.ceil(height / MAX_SAMPLES));
  while (Math.ceil(width / stride) * Math.ceil(height / stride) > MAX_SAMPLES) stride++;
  const cumulative = [];
  const pixels = [];
  let total = 0;
  const scale = 2 * GALAXY_RADIUS / Math.max(width, height);
  for (let y = 0; y < height; y += stride) {
    for (let x = 0; x < width; x += stride) {
      const sampleWidth = Math.min(stride, width - x);
      const sampleHeight = Math.min(stride, height - y);
      const centerX = (x + sampleWidth / 2 - width / 2) * scale;
      const centerY = (height / 2 - y - sampleHeight / 2) * scale;
      const distance = Math.hypot(centerX, centerY);
      if (distance > GALAXY_RADIUS) continue;
      const offset = (y * width + x) * 4;
      const luminance = (0.2126 * data[offset] + 0.7152 * data[offset + 1] + 0.0722 * data[offset + 2]) / 255;
      const weight = luminance ** 0.8 * data[offset + 3] / 255;
      if (weight > 0) {
        total += weight;
        cumulative.push(total);
        pixels.push({ x, y, offset, luminance });
      }
    }
  }
  let seed = 0x6d2b79f5;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 0x100000000;
  };
  const normal = () => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
  const count = total > 0 ? POINT_COUNT : 0;
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const color = new THREE.Color();
  for (let i = 0; i < count; i++) {
    const target = random() * total;
    let low = 0;
    let high = cumulative.length - 1;
    while (low < high) {
      const mid = Math.floor((low + high) / 2);
      if (target < cumulative[mid]) high = mid;
      else low = mid + 1;
    }
    const pixel = pixels[low];
    const sampleWidth = Math.min(stride, width - pixel.x);
    const sampleHeight = Math.min(stride, height - pixel.y);
    let x = (pixel.x + random() * sampleWidth - width / 2) * scale;
    let y = (height / 2 - pixel.y - random() * sampleHeight) * scale;
    const halo = random() < 0.2;
    if (halo) {
      x += normal() * 0.11;
      y += normal() * 0.11;
    }
    const radius = Math.hypot(x, y);
    const bulge = Math.max(0, 1 - radius / GALAXY_RADIUS);
    let z = normal() * (halo ? 0.22 + 0.12 * bulge : 0.025 + 0.12 * bulge ** 2);
    const distance = Math.hypot(x, y, z);
    if (distance > 1.26) {
      const factor = 1.26 / distance;
      x *= factor;
      y *= factor;
      z *= factor;
    }
    positions[i * 3] = x;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = z;
    color.setRGB(
      data[pixel.offset] / 255,
      data[pixel.offset + 1] / 255,
      data[pixel.offset + 2] / 255,
      THREE.SRGBColorSpace,
    );
    const gain = 0.18 / Math.sqrt(Math.max(color.r, color.g, color.b));
    colors[i * 3] = color.r * gain;
    colors[i * 3 + 1] = color.g * gain;
    colors[i * 3 + 2] = color.b * gain;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const texture = createSnowTexture();
  const material = new THREE.PointsMaterial({
    size: 0.11,
    map: texture,
    vertexColors: true,
    transparent: true,
    opacity: 0.35,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const points = new THREE.Points(geometry, material);
  return {
    points,
    dispose() {
      geometry.dispose();
      material.dispose();
      texture.dispose();
    },
  };
}
