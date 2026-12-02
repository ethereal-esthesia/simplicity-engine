import * as THREE from 'three';
import { createSnowTexture } from './snow.js';
import { depthRange, extractGalaxyDepthProfiles } from './galaxy-depth.js';

const POINT_COUNT = 16000;
const MAX_SAMPLES = 65536;
const GALAXY_RADIUS = 1.2;
const TILE_SIZE = 12;
const BRIGHT_THRESHOLD = 0.6;
const GLOW_DEPTH_SAMPLES = [-1.4, -0.45, 0.45, 1.4];
// Midpoints of nine equal-probability strata of a standard normal distribution.
const PROFILE_GLOW_DEPTH_SAMPLES = [-1.593, -0.967, -0.589, -0.282, 0, 0.282, 0.589, 0.967, 1.593];

export function separateGalaxyImage(image) {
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
  const columns = Math.ceil(width / stride);
  const rows = Math.ceil(height / stride);
  const scale = 2 * GALAXY_RADIUS / Math.max(width, height);
  const samples = new Array(columns * rows);
  const luminance = new Float32Array(samples.length);
  const diffuseLuminance = new Float32Array(samples.length);
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const x = column * stride;
      const y = row * stride;
      const sampleWidth = Math.min(stride, width - x);
      const sampleHeight = Math.min(stride, height - y);
      const centerX = (x + sampleWidth / 2 - width / 2) * scale;
      const centerY = (height / 2 - y - sampleHeight / 2) * scale;
      if (Math.hypot(centerX, centerY) > GALAXY_RADIUS) continue;
      const offset = (y * width + x) * 4;
      const alpha = data[offset + 3] / 255;
      const value = (0.2126 * data[offset] + 0.7152 * data[offset + 1] + 0.0722 * data[offset + 2]) / 255 * alpha;
      const index = row * columns + column;
      samples[index] = { x, y, sampleWidth, sampleHeight, offset, alpha };
      luminance[index] = value;
    }
  }

  const stars = [];
  const cumulative = [];
  let total = 0;
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const index = row * columns + column;
      if (!samples[index] || !luminance[index]) continue;
      let sum = 0;
      let neighbors = 0;
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          const x = column + dx;
          const y = row + dy;
          if (x >= 0 && x < columns && y >= 0 && y < rows && samples[y * columns + x]) {
            sum += luminance[y * columns + x];
            neighbors++;
          }
        }
      }
      const compact = Math.max(0, luminance[index] - sum / neighbors - 1 / 255);
      diffuseLuminance[index] = luminance[index] - compact;
      if (compact > 0) {
        total += Math.sqrt(compact);
        stars.push(samples[index]);
        cumulative.push(total);
      }
    }
  }

  const diffuse = [];
  const bright = [];
  for (let row = 0; row < rows; row += TILE_SIZE) {
    for (let column = 0; column < columns; column += TILE_SIZE) {
      let r = 0;
      let g = 0;
      let b = 0;
      let weight = 0;
      let x = 0;
      let y = 0;
      let count = 0;
      let brightR = 0;
      let brightG = 0;
      let brightB = 0;
      let brightX = 0;
      let brightY = 0;
      let brightWeight = 0;
      for (let dy = 0; dy < TILE_SIZE && row + dy < rows; dy++) {
        for (let dx = 0; dx < TILE_SIZE && column + dx < columns; dx++) {
          const sample = samples[(row + dy) * columns + column + dx];
          if (!sample) continue;
          count++;
          const index = (row + dy) * columns + column + dx;
          const intensity = luminance[index];
          const brightW = Math.max(0, diffuseLuminance[index] - BRIGHT_THRESHOLD);
          if (brightW) {
            const fraction = diffuseLuminance[index] / intensity;
            brightR += data[sample.offset] * sample.alpha * fraction * brightW;
            brightG += data[sample.offset + 1] * sample.alpha * fraction * brightW;
            brightB += data[sample.offset + 2] * sample.alpha * fraction * brightW;
            brightX += (sample.x + sample.sampleWidth / 2) * brightW;
            brightY += (sample.y + sample.sampleHeight / 2) * brightW;
            brightWeight += brightW;
          }
          const w = Math.max(0, diffuseLuminance[index] - 0.03);
          if (!w) continue;
          const diffuseFraction = diffuseLuminance[index] / intensity;
          r += data[sample.offset] * w * sample.alpha * diffuseFraction;
          g += data[sample.offset + 1] * w * sample.alpha * diffuseFraction;
          b += data[sample.offset + 2] * w * sample.alpha * diffuseFraction;
          x += (sample.x + sample.sampleWidth / 2) * w;
          y += (sample.y + sample.sampleHeight / 2) * w;
          weight += w;
        }
      }
      if (weight > 0) diffuse.push({ x: x / weight, y: y / weight, r: r / weight, g: g / weight, b: b / weight, strength: weight / count });
      if (brightWeight > 0) bright.push({
        x: brightX / brightWeight, y: brightY / brightWeight,
        r: brightR / brightWeight, g: brightG / brightWeight, b: brightB / brightWeight,
        strength: brightWeight / count,
      });
    }
  }
  return { stars, cumulative, total, diffuse, bright, width, height, scale, data };
}

export function createGalaxy(image, sideImage) {
  const { stars, cumulative, total, diffuse, bright, width, height, scale, data } = separateGalaxyImage(image);
  const profiles = sideImage === undefined ? null : extractGalaxyDepthProfiles(sideImage);
  let seed = 0x6d2b79f5;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 0x100000000;
  };
  const normal = () => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
  const positions = new Float32Array((total > 0 ? POINT_COUNT : 0) * 3);
  const colors = new Float32Array(positions.length);
  const color = new THREE.Color();
  for (let i = 0; i < positions.length / 3; i++) {
    const target = random() * total;
    let low = 0;
    let high = cumulative.length - 1;
    while (low < high) {
      const mid = Math.floor((low + high) / 2);
      if (target < cumulative[mid]) high = mid;
      else low = mid + 1;
    }
    const pixel = stars[low];
    let x = (pixel.x + random() * pixel.sampleWidth - width / 2) * scale;
    let y = (height / 2 - pixel.y - random() * pixel.sampleHeight) * scale;
    const halo = random() < 0.2;
    if (halo) {
      x += normal() * 0.11;
      y += normal() * 0.11;
    }
    const bulge = Math.max(0, 1 - Math.hypot(x, y) / GALAXY_RADIUS);
    let z = normal() * (profiles
      ? depthRange(profiles.stars, Math.hypot(x, y) / GALAXY_RADIUS)
      : halo ? 0.22 + 0.12 * bulge : 0.025 + 0.12 * bulge ** 2);
    if (profiles) {
      const radialDistance = Math.hypot(x, y);
      if (radialDistance > 1.26) {
        x *= 1.26 / radialDistance;
        y *= 1.26 / radialDistance;
      }
      const limit = Math.sqrt(Math.max(0, 1.26 ** 2 - x * x - y * y));
      z = Math.max(-limit, Math.min(limit, z));
    } else {
      const distance = Math.hypot(x, y, z);
      if (distance > 1.26) {
        const factor = 1.26 / distance;
        x *= factor;
        y *= factor;
        z *= factor;
      }
    }
    positions.set([x, y, z], i * 3);
    color.setRGB(data[pixel.offset] / 255, data[pixel.offset + 1] / 255, data[pixel.offset + 2] / 255, THREE.SRGBColorSpace);
    const gain = 0.18 / Math.sqrt(Math.max(color.r, color.g, color.b));
    colors.set([color.r * gain, color.g * gain, color.b * gain], i * 3);
  }
  const texture = createSnowTexture();
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const material = new THREE.PointsMaterial({
    size: 0.11, map: texture, vertexColors: true, transparent: true,
    opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const points = new THREE.Points(geometry, material);

  const accentCount = Math.ceil(positions.length / 3 / 20);
  const accentPositions = new Float32Array(accentCount * 3);
  const accentColors = new Float32Array(accentPositions.length);
  for (let i = 0; i < accentCount; i++) {
    const source = i * 20 * 3;
    for (let channel = 0; channel < 3; channel++) {
      accentPositions[i * 3 + channel] = positions[source + channel];
      accentColors[i * 3 + channel] = colors[source + channel] * 2.5;
    }
  }
  const accentGeometry = new THREE.BufferGeometry();
  accentGeometry.setAttribute('position', new THREE.BufferAttribute(accentPositions, 3));
  accentGeometry.setAttribute('color', new THREE.BufferAttribute(accentColors, 3));
  const accentMaterial = new THREE.PointsMaterial({
    size: 0.045, map: texture, vertexColors: true, transparent: true,
    opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const accents = new THREE.Points(accentGeometry, accentMaterial);

  const glowDepths = profiles ? PROFILE_GLOW_DEPTH_SAMPLES : GLOW_DEPTH_SAMPLES;
  const glowPositions = new Float32Array(diffuse.length * glowDepths.length * 3);
  const glowColors = new Float32Array(glowPositions.length);
  diffuse.forEach((tile, i) => {
    const x = (tile.x - width / 2) * scale;
    const y = (height / 2 - tile.y) * scale;
    const bulge = Math.max(0, 1 - Math.hypot(x, y) / GALAXY_RADIUS);
    const centerZ = Math.max(-0.02, Math.min(0.02, normal() * 0.02));
    color.setRGB(tile.r / 255, tile.g / 255, tile.b / 255, THREE.SRGBColorSpace);
    const gain = 0.8 * tile.strength / Math.max(color.r, color.g, color.b);
    glowDepths.forEach((depth, j) => {
      const offset = (i * glowDepths.length + j) * 3;
      glowPositions.set([x, y, profiles
        ? depth * depthRange(profiles.halo, Math.hypot(x, y) / GALAXY_RADIUS)
        : centerZ + depth * (0.04 + 0.12 * bulge)], offset);
      glowColors.set([color.r * gain, color.g * gain, color.b * gain], offset);
    });
  });
  const glowGeometry = new THREE.BufferGeometry();
  glowGeometry.setAttribute('position', new THREE.BufferAttribute(glowPositions, 3));
  glowGeometry.setAttribute('color', new THREE.BufferAttribute(glowColors, 3));
  const glowMaterial = new THREE.PointsMaterial({
    size: 1.0, map: texture, vertexColors: true, transparent: true,
    opacity: 0.42 / glowDepths.length, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const glow = new THREE.Points(glowGeometry, glowMaterial);
  points.add(glow);

  const brightPositions = new Float32Array(bright.length * 3);
  const brightColors = new Float32Array(brightPositions.length);
  bright.forEach((tile, i) => {
    const x = (tile.x - width / 2) * scale;
    const y = (height / 2 - tile.y) * scale;
    const brightRange = profiles ? depthRange(profiles.bright, Math.hypot(x, y) / GALAXY_RADIUS) : 0.08;
    const limit = profiles ? 0.4 : 0.2;
    brightPositions.set([x, y, Math.max(-limit, Math.min(limit, normal() * brightRange))], i * 3);
    color.setRGB(tile.r / 255, tile.g / 255, tile.b / 255, THREE.SRGBColorSpace);
    const gain = 1.4 * Math.sqrt(tile.strength) / Math.max(color.r, color.g, color.b);
    brightColors.set([color.r * gain, color.g * gain, color.b * gain], i * 3);
  });
  const brightGeometry = new THREE.BufferGeometry();
  brightGeometry.setAttribute('position', new THREE.BufferAttribute(brightPositions, 3));
  brightGeometry.setAttribute('color', new THREE.BufferAttribute(brightColors, 3));
  const brightMaterial = new THREE.PointsMaterial({
    size: 0.8, map: texture, vertexColors: true, transparent: true,
    opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  points.add(new THREE.Points(brightGeometry, brightMaterial));
  points.add(accents);

  const normalDirection = new THREE.Vector3();
  const cameraDirection = new THREE.Vector3();
  const center = new THREE.Vector3();
  return {
    points,
    update(camera) {
      points.updateWorldMatrix(true, false);
      points.getWorldPosition(center);
      camera.getWorldPosition(cameraDirection).sub(center).normalize();
      normalDirection.set(0, 0, 1).transformDirection(points.matrixWorld);
      const projection = Math.abs(normalDirection.dot(cameraDirection));
      // Reduce accumulated disc light edge-on without dimming the sparse accents.
      const exposure = 0.22 + 0.78 * projection;
      material.opacity = 0.35 * exposure;
      glowMaterial.opacity = 0.42 * exposure / glowDepths.length;
      brightMaterial.opacity = 0.5 * exposure;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
      accentGeometry.dispose();
      accentMaterial.dispose();
      glowGeometry.dispose();
      glowMaterial.dispose();
      brightGeometry.dispose();
      brightMaterial.dispose();
      texture.dispose();
    },
  };
}
