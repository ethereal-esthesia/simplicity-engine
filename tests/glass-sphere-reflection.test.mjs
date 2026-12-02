import test from 'node:test';
import assert from 'node:assert/strict';
import { AdditiveBlending } from 'three';
import { createBaseReflection } from '../packages/glass-sphere-renderer/src/reflection.js';

test('base reflection uses a bounded transparent render target and releases it', () => {
  const reflection = createBaseReflection();
  const target = reflection.getRenderTarget();
  assert.equal(target.width, 256);
  assert.equal(target.height, 256);
  assert.equal(target.samples, 0);
  assert.equal(reflection.material.blending, AdditiveBlending);
  assert.equal(reflection.material.depthWrite, false);
  let targetDisposed = 0;
  let materialDisposed = 0;
  target.addEventListener('dispose', () => targetDisposed++);
  reflection.material.addEventListener('dispose', () => materialDisposed++);
  reflection.dispose();
  reflection.geometry.dispose();
  assert.equal(targetDisposed, 1);
  assert.equal(materialDisposed, 1);
});
