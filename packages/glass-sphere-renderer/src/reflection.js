import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';

const shader = {
  uniforms: {
    color: { value: null },
    tDiffuse: { value: null },
    textureMatrix: { value: null },
  },
  vertexShader: `
    uniform mat4 textureMatrix;
    varying vec4 reflectionUv;
    void main() {
      reflectionUv = textureMatrix * vec4(position, 1.0);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    varying vec4 reflectionUv;
    void main() {
      vec2 uv = reflectionUv.xy / reflectionUv.w;
      vec3 light = vec3(0.0);
      float weightSum = 0.0;
      for (int x = -2; x <= 2; x++) {
        for (int y = -2; y <= 2; y++) {
          vec2 offset = vec2(float(x), float(y));
          float weight = exp(-dot(offset, offset) / 2.8);
          light += texture2D(tDiffuse, uv + offset / 256.0).rgb * weight;
          weightSum += weight;
        }
      }
      gl_FragColor = vec4(light / weightSum, 0.25);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `,
};

export function createBaseReflection() {
  const reflection = new Reflector(new THREE.PlaneGeometry(2.76, 2.76), {
    textureWidth: 256,
    textureHeight: 256,
    multisample: 0,
    shader,
  });
  reflection.rotation.x = -Math.PI / 2;
  reflection.position.y = -1.339;
  reflection.material.transparent = true;
  reflection.material.depthWrite = false;
  reflection.material.blending = THREE.AdditiveBlending;
  return reflection;
}
