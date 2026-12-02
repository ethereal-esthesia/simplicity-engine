import test from 'node:test';
import assert from 'node:assert/strict';
import { AdditiveBlending, Color, Group, PerspectiveCamera, SRGBColorSpace } from 'three';
import { createGalaxy, separateGalaxyImage } from '../packages/glass-sphere-renderer/src/galaxy.js';
import { depthRange, extractGalaxyDepthProfiles } from '../packages/glass-sphere-renderer/src/galaxy-depth.js';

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
  assert.equal(isolatedResult.bright.length, 0);
});

test('only extended bright regions contribute to the luminous layer', () => {
  const source = image(24, 24, [80, 60, 40]);
  assert.equal(separateGalaxyImage(source).bright.length, 0);
  for (let y = 8; y < 16; y++) {
    for (let x = 8; x < 16; x++) setPixel(source, x, y, [255, 220, 150, 255]);
  }
  const bright = separateGalaxyImage(source).bright;
  assert.ok(bright.length > 0);
  assert.ok(bright.every(tile => tile.r > tile.g && tile.g > tile.b && tile.strength > 0));
  const galaxy = createGalaxy(source);
  const layer = galaxy.points.children[1];
  assert.equal(layer.geometry.attributes.position.count, bright.length);
  assert.equal(layer.material.blending, AdditiveBlending);
  assert.equal(layer.material.depthWrite, false);
  assert.equal(layer.material.map, galaxy.points.material.map);
  const colors = layer.geometry.attributes.color.array;
  assert.ok(colors[0] > colors[1] && colors[1] > colors[2]);
  galaxy.dispose();
});

test('black and transparent pixels produce no stars or diffuse light', () => {
  const source = image(3, 3);
  setPixel(source, 1, 1, [255, 200, 100, 0]);
  const separated = separateGalaxyImage(source);
  assert.equal(separated.stars.length, 0);
  assert.equal(separated.diffuse.length, 0);
  assert.equal(separated.bright.length, 0);
  const galaxy = createGalaxy(source);
  assert.equal(galaxy.points.geometry.attributes.position.count, 0);
  assert.equal(galaxy.points.children[0].geometry.attributes.position.count, 0);
  assert.equal(galaxy.points.children[1].geometry.attributes.position.count, 0);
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
  const accents = a.points.children[2];
  const tiles = separateGalaxyImage(source).diffuse;
  assert.equal(positions.length, 16000 * 3);
  assert.deepEqual(positions, b.points.geometry.attributes.position.array);
  assert.deepEqual(glow.geometry.attributes.position.array, b.points.children[0].geometry.attributes.position.array);
  assert.equal(glow.geometry.attributes.position.count, tiles.length * 4);
  assert.ok(glow.material.opacity * 4 <= 0.42 + 1e-10);
  const glowPositions = glow.geometry.attributes.position.array;
  for (let i = 0; i < tiles.length; i++) {
    const offset = i * 12;
    const depths = [glowPositions[offset + 2], glowPositions[offset + 5], glowPositions[offset + 8], glowPositions[offset + 11]];
    assert.ok(depths[0] < depths[1] && depths[1] < depths[2] && depths[2] < depths[3]);
    assert.ok(depths[3] - depths[0] > 0.1);
    for (let j = 0; j < 4; j++) assert.ok(Math.hypot(...glowPositions.slice(offset + j * 3, offset + j * 3 + 3)) < 1.42);
  }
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
  const bright = galaxy.points.children[1];
  const accents = galaxy.points.children[2];
  camera.position.set(0, 0, 7);
  galaxy.update(camera);
  const faceStarOpacity = galaxy.points.material.opacity;
  const faceGlowOpacity = glow.material.opacity;
  const faceBrightOpacity = bright.material.opacity;
  const accentOpacity = accents.material.opacity;
  camera.position.set(7, 0, 0);
  galaxy.update(camera);
  assert.ok(galaxy.points.material.opacity < faceStarOpacity * 0.3);
  assert.ok(glow.material.opacity < faceGlowOpacity * 0.3);
  assert.ok(bright.material.opacity < faceBrightOpacity * 0.3);
  assert.ok(glow.material.opacity > 0);
  assert.equal(accents.material.opacity, accentOpacity);
  parent.rotation.y = Math.PI / 2;
  galaxy.update(camera);
  assert.ok(Math.abs(galaxy.points.material.opacity - faceStarOpacity) < 1e-10);
  assert.ok(Math.abs(glow.material.opacity - faceGlowOpacity) < 1e-10);
  assert.ok(Math.abs(bright.material.opacity - faceBrightOpacity) < 1e-10);
  galaxy.dispose();
});

test('invalid input throws and both components dispose their resources', () => {
  assert.throws(() => createGalaxy(null), TypeError);
  assert.throws(() => createGalaxy({ width: 2, height: 1, data: new Uint8Array(4) }), TypeError);
  const source = image(4, 4);
  setPixel(source, 1, 1, [255, 255, 255, 255]);
  const galaxy = createGalaxy(source);
  const glow = galaxy.points.children[0];
  const bright = galaxy.points.children[1];
  const accents = galaxy.points.children[2];
  let disposed = 0;
  for (const resource of [galaxy.points.geometry, galaxy.points.material, galaxy.points.material.map, glow.geometry, glow.material, bright.geometry, bright.material, accents.geometry, accents.material]) {
    resource.addEventListener('dispose', () => disposed++);
  }
  galaxy.dispose();
  assert.equal(disposed, 9);
});

function sideReference(thickness = 1) {
  const side = image(128, 64);
  for (let y = 0; y < 64; y++) {
    for (let x = 0; x < 128; x++) {
      const radius = Math.abs(x - 64) / 64;
      const z = Math.abs(y - 32);
      const width = thickness * (3 + 9 * (1 - radius));
      const halo = 75 * Math.exp(-((z / width) ** 2));
      const core = 160 * (1 - radius) ** 3 * Math.exp(-((z / (width * 0.45)) ** 2));
      const lane = z < 2 * thickness ? 0.3 : 1;
      const value = Math.min(255, Math.round((halo + core) * lane));
      setPixel(side, x, y, [value, value, value, 255]);
    }
  }
  return side;
}

test('three distinct radial Gaussian ranges are extracted from a side reference', () => {
  const profiles = extractGalaxyDepthProfiles(sideReference());
  for (const profile of Object.values(profiles)) {
    assert.equal(profile.length, 16);
    assert.ok(profile.every(value => value >= 0.012 && value <= 0.4));
    assert.ok(depthRange(profile, 0.1) !== depthRange(profile, 0.8));
  }
  assert.notDeepEqual(profiles.stars, profiles.halo);
  assert.notDeepEqual(profiles.halo, profiles.bright);
  assert.notDeepEqual(profiles.stars, profiles.bright);
  assert.throws(() => extractGalaxyDepthProfiles(image(16, 8)), /no usable galaxy light/);
  assert.throws(() => extractGalaxyDepthProfiles({ width: 3, height: 3, data: [] }), TypeError);
  const transparent = sideReference();
  for (let i = 3; i < transparent.data.length; i += 4) transparent.data[i] = 0;
  assert.throws(() => extractGalaxyDepthProfiles(transparent), /no usable galaxy light/);
});

test('side image changes only the deterministic depth sampling, not layer counts or colors', () => {
  const top = image(48, 48, [30, 20, 10]);
  for (let y = 18; y < 30; y++) {
    for (let x = 18; x < 30; x++) setPixel(top, x, y, [255, 220, 180, 255]);
  }
  const a = createGalaxy(top, sideReference());
  const repeat = createGalaxy(top, sideReference());
  const b = createGalaxy(top, sideReference(1.6));
  const profiles = extractGalaxyDepthProfiles(sideReference());
  const glowPositions = a.points.children[0].geometry.attributes.position.array;
  for (let i = 0; i < glowPositions.length; i += 27) {
    const radius = Math.hypot(glowPositions[i], glowPositions[i + 1]) / 1.2;
    const range = depthRange(profiles.halo, radius);
    const depths = Array.from({ length: 9 }, (_, j) => glowPositions[i + j * 3 + 2] / range);
    assert.ok(Math.abs(depths[4]) < 1e-7);
    assert.equal(depths.filter(z => Math.abs(z) < 0.6).length, 5);
    assert.equal(depths.filter(z => Math.abs(z) > 1).length, 2);
    assert.ok(Math.abs(depths.reduce((sum, z) => sum + z, 0)) < 1e-6);
    assert.ok(depths.some(z => z < -1) && depths.some(z => z > 1));
    for (let j = 1; j < depths.length; j++) {
      assert.ok(depths[j] > depths[j - 1]);
    }
  }
  assert.ok(Math.abs(a.points.children[0].material.opacity * 9 - 0.42) < 1e-10);
  for (const [layerA, layerRepeat, layerB] of [
    [a.points, repeat.points, b.points],
    [a.points.children[0], repeat.points.children[0], b.points.children[0]],
    [a.points.children[1], repeat.points.children[1], b.points.children[1]],
  ]) {
    const positions = layerA.geometry.attributes.position.array;
    assert.ok(positions.length > 0);
    assert.equal(layerA.geometry.attributes.position.count, layerB.geometry.attributes.position.count);
    assert.deepEqual(layerA.geometry.attributes.color.array, layerB.geometry.attributes.color.array);
    assert.deepEqual(positions, layerRepeat.geometry.attributes.position.array);
    assert.notDeepEqual(positions, layerB.geometry.attributes.position.array);
    assert.equal(layerA.material.opacity, layerB.material.opacity);
    const otherPositions = layerB.geometry.attributes.position.array;
    for (let i = 0; i < positions.length; i += 3) {
      assert.equal(positions[i], otherPositions[i]);
      assert.equal(positions[i + 1], otherPositions[i + 1]);
    }
  }
  let disposed = 0;
  for (const resource of [a.points.geometry, a.points.material, a.points.material.map,
    ...a.points.children.flatMap(child => [child.geometry, child.material])]) {
    resource.addEventListener('dispose', () => disposed++);
  }
  a.dispose();
  assert.equal(disposed, 9);
  repeat.dispose();
  b.dispose();
});
