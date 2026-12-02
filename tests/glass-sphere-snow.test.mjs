import test from 'node:test';
import assert from 'node:assert/strict';
import { createSnow, createSnowTexture, gaussianPixelArea } from '../packages/glass-sphere-renderer/src/snow.js';

test('Gaussian pixel area averages samples and clips outside the circle', () => {
  const centerSample = Math.exp(-9 * 0.5 / (2 * 4)) / Math.sqrt(2 * Math.PI) / 4;
  assert.ok(Math.abs(gaussianPixelArea(0, 0, 0, 2, 1) - centerSample) < 1e-12);
  assert.equal(gaussianPixelArea(2, 2, 0, 2, 4), 0);
  const clipped = Math.exp(-9 * 3.125 / 8) / Math.sqrt(2 * Math.PI) / 16;
  assert.ok(Math.abs(gaussianPixelArea(1, 1, 0, 2, 2) - clipped) < 1e-12);
  assert.ok(gaussianPixelArea(1, 0, 0, 2, 4) > 0);
  assert.ok(gaussianPixelArea(1, 0, 0, 2, 4) < gaussianPixelArea(0, 0, 0, 2, 4));
});

test('snow texture has a bright center and transparent corners', () => {
  const texture = createSnowTexture();
  const { data, width } = texture.image;
  const alpha = (x, y) => data[(y * width + x) * 4 + 3];
  assert.equal(alpha(15, 15), 255);
  assert.equal(alpha(0, 0), 0);
  assert.equal(alpha(15, 15), alpha(16, 16));
  texture.dispose();
});

test('flurries move inside the sphere and dispose their resources', () => {
  let seed = 12;
  const random = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
  const snow = createSnow(random);
  const geometry = snow.points.geometry;
  const material = snow.points.material;
  const texture = material.map;
  const positions = geometry.attributes.position.array;
  const initial = positions.slice();
  let disposed = 0;
  for (const resource of [geometry, material, texture]) {
    resource.addEventListener('dispose', () => disposed++);
  }
  snow.update(3);
  assert.notDeepEqual(positions, initial);
  for (let i = 0; i < positions.length; i += 3) {
    assert.ok(Math.hypot(positions[i], positions[i + 1], positions[i + 2]) <= 1.280001);
  }
  snow.dispose();
  assert.equal(disposed, 3);
});
