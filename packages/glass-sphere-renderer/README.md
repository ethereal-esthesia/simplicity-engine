# Glass Sphere Renderer

Reusable browser renderer for the glass-sphere experiment. It owns the Three.js
scene, renderer, controls, animation loop, and resize observer; the host supplies
an element to render into and owns any page controls or error UI.

## Install

The package is kept in this repository and is not published to a registry.
From this repository it is available as an npm workspace. To create a
versioned package archive for another app, run:

```sh
npm pack ./packages/glass-sphere-renderer --pack-destination ./dist
```

The checked-in archive at `artifacts/ethereal-esthesia-glass-sphere-renderer-0.1.1.tgz`
is the cross-repository distribution. Install it from a raw GitHub URL pinned
to the exact engine commit, then commit the consuming app's lockfile:

```sh
npm install https://raw.githubusercontent.com/ethereal-esthesia/simplicity-engine/<commit-sha>/packages/glass-sphere-renderer/artifacts/ethereal-esthesia-glass-sphere-renderer-0.1.1.tgz
```

This keeps the package installable without publishing it to a package registry.
The package pins Three.js to `0.180.0`.

## API

```js
import { createGlassSphere } from '@ethereal-esthesia/glass-sphere-renderer';

const sphere = createGlassSphere(document.querySelector('#scene'), {
  snow: true,
  reducedMotion: matchMedia('(prefers-reduced-motion: reduce)'),
  onContextLost() {
    // Show host-owned graphics context error UI.
  },
});

document.querySelector('#reset').addEventListener('click', sphere.reset);

// When the host removes the scene:
sphere.dispose();
```

`createGlassSphere(container, options)` appends and manages a WebGL canvas. The
container must have a measurable width and height. It throws initialization
errors for the host to report. `reducedMotion` is an optional `MediaQueryList`;
when omitted, the system preference is observed. `onContextLost` is an optional
callback invoked if the WebGL context is lost.
Set `snow: true` to add animated white flurries inside the glass sphere; the
default is `false`, preserving the original scene. Snow sprites use a
pixel-area sampled Gaussian with a circular cutoff, as described in
[`docs/palette-mapping.md`](../../docs/palette-mapping.md). Snow animation
pauses when `reducedMotion.matches` is true.

The returned `reset()` restores the initial orbit controls state.
`dispose()` stops rendering, disconnects observers and listeners, disposes
Three.js resources, and removes the canvas. Call it when the host tears down the
scene.
