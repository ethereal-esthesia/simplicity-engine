import test from 'node:test';
import assert from 'node:assert/strict';
import { AdditiveBlending, Color, Group, PerspectiveCamera, SRGBColorSpace } from 'three';
import { createGalaxy, separateGalaxyImage } from '../packages/glass-sphere-renderer/src/galaxy.js';

function image(width, height, rgb = [0, 0, 0]) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < data.length; i += 4) data.set([...rgb, 255], i);
  return { width, height, data };
}

function setPixel(value, x, y, rgba) {
  value.data.set(rgba, (y * value.width + x) * 4);
}

test('isolated compact sources are separated from smooth diffuse light', () => {
  const source = image(24, 24, [30, 30, 30]);
  setPixel(source, 12, 12, [200, 80, 40, 255]);
  const result = separateGalaxyImage(source);
  assert.equal(result.stars.length, 1);
  assert.equal(result.stars[0].x, 12);
  assert.equal(result.stars[0].y, 12);
  assert.ok(result.diffuse.length > 0);
  const smooth = separateGalaxyImage(image(24, 24, [30, 30, 30]));
  assert.equal(smooth.stars.length, 0);
  assert.ok(smooth.diffuse.length > 0);
  const isolated = image(24, 24);
  setPixel(isolated, 12, 12, [255, 255, 255, 255]);
  const isolatedResult = separateGalaxyImage(isolated);
  assert.equal(isolatedResult.stars.length, 1);
  assert.ok(isolatedResult.diffuse.every(tile => tile.strength < 0.001));
});

test('black and transparent pixels produce no stars or diffuse light', () => {
  const source = image(3, 3);
  setPixel(source, 1, 1, [255, 200, 100, 0]);
  const separated = separateGalaxyImage(source);
  assert.equal(separated.stars.length, 0);
  assert.equal(separated.diffuse.length, 0);
  const galaxy = createGalaxy(source);
  assert.equal(galaxy.points.geometry.attributes.position.count, 0);
  assert.equal(galaxy.points.children[0].geometry.attributes.position.count, 0);
  galaxy.dispose();
});

test('3D stars and diffuse glows are deterministic, image colored, and additive', () => {
  const source = image(48, 48, [20, 10, 5]);
  setPixel(source, 24, 24, [200, 80, 40, 255]);
  const a = createGalaxy(source);
  const b = createGalaxy(source);
  const positions = a.points.geometry.attributes.position.array;
  const colors = a.points.geometry.attributes.color.array;
  const glow = a.points.children[0];
  const accents = a.points.children[1];
  assert.equal(positions.length, 16000 * 3);
  assert.deepEqual(positions, b.points.geometry.attributes.position.array);
  assert.deepEqual(glow.geometry.attributes.position.array, b.points.children[0].geometry.attributes.position.array);
  const expected = new Color().setRGB(200 / 255, 80 / 255, 40 / 255, SRGBColorSpace);
  assert.ok(Math.abs(colors[1] / colors[0] - expected.g / expected.r) < 1e-6);
  assert.ok(Math.abs(colors[2] / colors[0] - expected.b / expected.r) < 1e-6);
  let disc = 0;
  let halo = 0;
  for (let i = 0; i < positions.length; i += 3) {
    assert.ok(Math.hypot(positions[i], positions[i + 1], positions[i + 2]) <= 1.260001);
    if (Math.abs(positions[i + 2]) < 0.05) disc++;
    if (Math.abs(positions[i + 2]) > 0.2) halo++;
  }
  assert.ok(disc > 3000 && halo > 1000);
  assert.equal(a.points.material.blending, AdditiveBlending);
  assert.equal(glow.material.blending, AdditiveBlending);
  assert.equal(a.points.material.depthWrite, false);
  assert.equal(glow.material.depthWrite, false);
  assert.equal(accents.material.blending, AdditiveBlending);
  assert.equal(accents.material.depthWrite, false);
  assert.ok(accents.geometry.attributes.position.count < a.points.geometry.attributes.position.count);
  assert.ok(accents.material.size < a.points.material.size);
  assert.equal(accents.material.map, a.points.material.map);
  assert.ok(glow.material.size > a.points.material.size * 3);
  assert.equal(glow.material.map, a.points.material.map);
  assert.equal(glow.material.map.image.data[3], 0);
  const glowColors = glow.geometry.attributes.color.array;
  assert.ok(glowColors[0] > glowColors[1] && glowColors[1] > glowColors[2]);
  a.dispose();
  b.dispose();
});

test('exposure adapts to the galaxy plane while distinct star accents stay visible', () => {
  const galaxy = createGalaxy(image(8, 8, [80, 60, 40]));
  const parent = new Group();
  parent.add(galaxy.points);
  const camera = new PerspectiveCamera();
  const glow = galaxy.points.children[0];
  const accents = galaxy.points.children[1];
  camera.position.set(0, 0, 7);
  galaxy.update(camera);
  const faceStarOpacity = galaxy.points.material.opacity;
  const faceGlowOpacity = glow.material.opacity;
  const accentOpacity = accents.material.opacity;
  camera.position.set(7, 0, 0);
  galaxy.update(camera);
  assert.ok(galaxy.points.material.opacity < faceStarOpacity * 0.3);
  assert.ok(glow.material.opacity < faceGlowOpacity * 0.3);
  assert.ok(glow.material.opacity > 0);
  assert.equal(accents.material.opacity, accentOpacity);
  parent.rotation.y = Math.PI / 2;
  galaxy.update(camera);
  assert.ok(Math.abs(galaxy.points.material.opacity - faceStarOpacity) < 1e-10);
  assert.ok(Math.abs(glow.material.opacity - faceGlowOpacity) < 1e-10);
  galaxy.dispose();
});

test('invalid input throws and both components dispose their resources', () => {
  assert.throws(() => createGalaxy(null), TypeError);
  assert.throws(() => createGalaxy({ width: 2, height: 1, data: new Uint8Array(4) }), TypeError);
  const source = image(4, 4);
  setPixel(source, 1, 1, [255, 255, 255, 255]);
  const galaxy = createGalaxy(source);
  const glow = galaxy.points.children[0];
  const accents = galaxy.points.children[1];
  let disposed = 0;
  for (const resource of [galaxy.points.geometry, galaxy.points.material, galaxy.points.material.map, glow.geometry, glow.material, accents.geometry, accents.material]) {
    resource.addEventListener('dispose', () => disposed++);
  }
  galaxy.dispose();
  assert.equal(disposed, 7);
});
