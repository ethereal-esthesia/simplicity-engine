import test from 'node:test';
import assert from 'node:assert/strict';
import { Color, SRGBColorSpace } from 'three';
import { createGalaxy } from '../packages/glass-sphere-renderer/src/galaxy.js';

test('galaxy points are deterministic, retain color, and remain within the glass', () => {
  const image = { width: 2, height: 2, data: new Uint8ClampedArray([
    255, 0, 0, 255, 0, 255, 0, 255,
    0, 0, 255, 255, 255, 255, 255, 255,
  ]) };
  const a = createGalaxy(image);
  const b = createGalaxy(image);
  const positions = a.points.geometry.attributes.position.array;
  const colors = a.points.geometry.attributes.color.array;
  assert.equal(positions.length, 24000 * 3);
  assert.deepEqual(positions, b.points.geometry.attributes.position.array);
  assert.deepEqual(colors, b.points.geometry.attributes.color.array);
  const seen = new Set();
  for (let i = 0; i < positions.length; i += 3) {
    assert.ok(Math.hypot(positions[i], positions[i + 1], positions[i + 2]) < 1.42);
    seen.add(`${colors[i]},${colors[i + 1]},${colors[i + 2]}`);
  }
  const primary = Math.fround(0.18);
  assert.ok(seen.has(`${primary},0,0`));
  assert.ok(seen.has(`0,${primary},0`));
  assert.ok(seen.has(`0,0,${primary}`));
  assert.equal(a.points.children.length, 0);
  a.dispose();
  b.dispose();
});

test('luminance weights samples and excludes transparent and black pixels', () => {
  const image = { width: 4, height: 1, data: new Uint8Array([
    255, 255, 255, 255, 64, 64, 64, 255,
    255, 0, 0, 0, 0, 0, 0, 255,
  ]) };
  const galaxy = createGalaxy(image);
  const colors = galaxy.points.geometry.attributes.color.array;
  let bright = 0;
  let dim = 0;
  for (let i = 0; i < colors.length; i += 3) {
    if (colors[i] === Math.fround(0.18)) bright++;
    else if (colors[i] > 0) dim++;
    else assert.fail('black and transparent pixels must not produce points');
  }
  assert.ok(bright > dim * 2.8 && bright < dim * 3.3);
  galaxy.dispose();
  const empty = createGalaxy({ width: 1, height: 1, data: new Uint8Array([0, 0, 0, 255]) });
  assert.equal(empty.points.geometry.attributes.position.count, 0);
  empty.dispose();
});

test('the galaxy fills the sphere without square image corners', () => {
  const image = { width: 16, height: 16, data: new Uint8Array(16 * 16 * 4).fill(255) };
  const galaxy = createGalaxy(image);
  const positions = galaxy.points.geometry.attributes.position.array;
  assert.ok(Math.max(...positions.filter((_, i) => i % 3 === 0)) > 1.1);
  assert.ok(Math.max(...positions.filter((_, i) => i % 3 === 1)) > 1.1);
  let disc = 0;
  let halo = 0;
  for (let i = 2; i < positions.length; i += 3) {
    if (Math.abs(positions[i]) < 0.05) disc++;
    if (Math.abs(positions[i]) > 0.2) halo++;
  }
  assert.ok(disc > 10000);
  assert.ok(halo > 1000);
  galaxy.dispose();
});

test('black image pixels produce no stars while faint detail is retained', () => {
  const image = { width: 3, height: 1, data: new Uint8Array([
    0, 0, 0, 255, 12, 12, 12, 255, 255, 255, 255, 255,
  ]) };
  const galaxy = createGalaxy(image);
  const colors = galaxy.points.geometry.attributes.color.array;
  assert.ok(colors.some(c => c > 0 && c < 0.1));
  assert.ok(colors.every((c, i) => i % 3 !== 0 || c > 0));
  const data = galaxy.points.material.map.image.data;
  assert.equal(data[3], 0);
  assert.equal(data[(15 * 32 + 15) * 4 + 3], 255);
  galaxy.dispose();
});

test('star color retains the sampled image hue', () => {
  const galaxy = createGalaxy({ width: 1, height: 1, data: new Uint8Array([200, 80, 40, 255]) });
  const colors = galaxy.points.geometry.attributes.color.array;
  const expected = new Color().setRGB(200 / 255, 80 / 255, 40 / 255, SRGBColorSpace);
  assert.ok(Math.abs(colors[1] / colors[0] - expected.g / expected.r) < 1e-6);
  assert.ok(Math.abs(colors[2] / colors[0] - expected.b / expected.r) < 1e-6);
  assert.ok(galaxy.points.material.size > 0.055);
  galaxy.dispose();
});

test('invalid input throws and galaxy resources are disposed', () => {
  assert.throws(() => createGalaxy(null), TypeError);
  assert.throws(() => createGalaxy({ width: 2, height: 1, data: new Uint8Array(4) }), TypeError);
  const galaxy = createGalaxy({ width: 1, height: 1, data: new Uint8Array([255, 255, 255, 255]) });
  let disposed = 0;
  const resources = [galaxy.points.geometry, galaxy.points.material, galaxy.points.material.map];
  for (const resource of resources) {
    resource.addEventListener('dispose', () => disposed++);
  }
  galaxy.dispose();
  assert.equal(disposed, 3);
});
