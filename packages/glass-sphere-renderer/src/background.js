import * as THREE from 'three';

export function validateBackground(mode) {
  if (mode !== 'black' && mode !== 'ocean') {
    throw new TypeError("background must be 'black' or 'ocean'.");
  }
}

export function createSceneBackground(scene, hemisphere, rim, initial) {
  validateBackground(initial);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Unable to create the background canvas.');
  const gradient = context.createRadialGradient(256, 256, 0, 256, 256, 360);
  gradient.addColorStop(0, '#0c2229');
  gradient.addColorStop(0.52, '#163b45');
  gradient.addColorStop(1, '#83cbd5');
  context.fillStyle = gradient;
  context.fillRect(0, 0, 512, 512);
  const ocean = new THREE.CanvasTexture(canvas);
  ocean.colorSpace = THREE.SRGBColorSpace;
  const black = new THREE.Color(0x000000);
  let disposed = false;

  function setBackground(mode) {
    if (disposed) throw new Error('Cannot change the background of a disposed sphere.');
    validateBackground(mode);
    const isOcean = mode === 'ocean';
    scene.background = isOcean ? ocean : black;
    hemisphere.color.set(isOcean ? 0xc9f0f3 : 0xffffff);
    hemisphere.groundColor.set(isOcean ? 0x24414a : 0x303030);
    rim.color.set(isOcean ? 0xc2ecf3 : 0xffffff);
  }

  setBackground(initial);
  return {
    setBackground,
    dispose() {
      if (disposed) return;
      disposed = true;
      scene.background = null;
      ocean.dispose();
    },
  };
}
