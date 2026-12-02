import { createGlassSphere } from '@ethereal-esthesia/glass-sphere-renderer';

const container = document.querySelector('#scene');
const errorMessage = document.querySelector('#scene-error');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

try {
  const sphere = createGlassSphere(container, {
    reducedMotion,
    onContextLost() {
      errorMessage.textContent = 'The graphics context was lost. Reload to try again.';
      errorMessage.hidden = false;
    },
  });
  document.querySelector('#reset').addEventListener('click', sphere.reset);
} catch (error) {
  errorMessage.textContent = 'Unable to start the 3D scene. Please check that WebGL is available.';
  errorMessage.hidden = false;
  console.error('Unable to start the 3D scene:', error);
}
