import test from 'node:test';
import assert from 'node:assert/strict';
import { Color, DirectionalLight, HemisphereLight, Scene } from 'three';
import { createSceneBackground, validateBackground } from '../packages/glass-sphere-renderer/src/background.js';
import { createGlassSphere } from '../packages/glass-sphere-renderer/src/index.js';

test('invalid initial background is rejected before creating a renderer', () => {
  assert.throws(() => createGlassSphere({ append() {} }, {
    background: 'invalid',
    reducedMotion: { matches: true },
  }), TypeError);
});

test('a side image cannot be supplied without a top image', () => {
  assert.throws(() => createGlassSphere({ append() {} }, {
    galaxySideImage: {}, reducedMotion: { matches: true },
  }), /requires galaxyImage/);
});

test('background switching reuses the ocean texture, changes lighting, and disposes once', () => {
  const previousDocument = globalThis.document;
  const stops = [];
  globalThis.document = {
    createElement() {
      return { getContext: () => ({
        createRadialGradient: () => ({ addColorStop: (...args) => stops.push(args) }),
        fillRect() {},
      }) };
    },
  };
  try {
    const scene = new Scene();
    const hemisphere = new HemisphereLight();
    const rim = new DirectionalLight();
    const background = createSceneBackground(scene, hemisphere, rim, 'black');
    assert.ok(scene.background instanceof Color);
    assert.equal(scene.background.getHex(), 0);
    assert.equal(hemisphere.color.getHex(), 0xffffff);
    background.setBackground('ocean');
    const ocean = scene.background;
    assert.equal(ocean.isCanvasTexture, true);
    assert.notEqual(hemisphere.color.getHex(), 0xffffff);
    assert.notEqual(rim.color.getHex(), 0xffffff);
    assert.equal(stops.length, 3);
    assert.throws(() => background.setBackground('invalid'), TypeError);
    assert.equal(scene.background, ocean);
    background.setBackground('black');
    assert.equal(scene.background.getHex(), 0);
    assert.equal(rim.color.getHex(), 0xffffff);
    background.setBackground('ocean');
    assert.equal(scene.background, ocean);
    let disposed = 0;
    ocean.addEventListener('dispose', () => disposed++);
    background.dispose();
    background.dispose();
    assert.equal(disposed, 1);
    assert.equal(scene.background, null);
    assert.throws(() => background.setBackground('black'), /disposed/);
    assert.throws(() => validateBackground('other'), TypeError);
  } finally {
    globalThis.document = previousDocument;
  }
});
