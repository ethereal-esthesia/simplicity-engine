# Glass Sphere Renderer

Reusable browser renderer for the glass-sphere experiment. It owns the Three.js
scene, renderer, controls, animation loop, and resize observer; the host supplies
an element to render into and owns any page controls or error UI. The globe
rests on a taller matte black square base with a recessed outer edge and a
softened live scene reflection, against a black or ocean-blue background. The
reflection uses an additional scene render at a fixed 256 by 256 resolution.

## Install

The package is kept in this repository and is not published to a registry.
From this repository it is available as an npm workspace. To create a
versioned package archive for another app, run:

```sh
npm pack ./packages/glass-sphere-renderer --pack-destination ./dist
```

The archive at `artifacts/ethereal-esthesia-glass-sphere-renderer-0.3.8.tgz`
is the cross-repository distribution. Once the archive is committed and pushed,
install it from a raw GitHub URL pinned to the exact engine commit, then commit
the consuming app's lockfile:

```sh
npm install https://raw.githubusercontent.com/ethereal-esthesia/simplicity-engine/<commit-sha>/packages/glass-sphere-renderer/artifacts/ethereal-esthesia-glass-sphere-renderer-0.3.8.tgz
```

This keeps the package installable without publishing it to a package registry.
The package pins Three.js to `0.180.0`.

## API

```js
import { createGlassSphere } from '@ethereal-esthesia/glass-sphere-renderer';

const sphere = createGlassSphere(document.querySelector('#scene'), {
  galaxyImage: imageData, // ImageData from a host-owned, decoded image
  snow: true,
  background: 'black',
  reducedMotion: matchMedia('(prefers-reduced-motion: reduce)'),
  onContextLost() {
    // Show host-owned graphics context error UI.
  },
});

document.querySelector('#reset').addEventListener('click', sphere.reset);
sphere.setBackground('ocean');

// When the host removes the scene:
sphere.dispose();
```

`createGlassSphere(container, options)` appends and manages a WebGL canvas. The
container must have a measurable width and height. It throws initialization
errors for the host to report. `reducedMotion` is an optional `MediaQueryList`;
when omitted, the system preference is observed. `onContextLost` is an optional
callback invoked if the WebGL context is lost.

`background` defaults to `'black'`; set it to `'ocean'` for the ocean-blue
background and lighting. Call `sphere.setBackground('black')` or
`sphere.setBackground('ocean')` to switch an existing scene, including while
reduced motion is enabled. Invalid values throw `TypeError`; calling after
`dispose()` throws an error. The glass material itself is neutral in both modes.

`galaxyImage` is optional 8-bit RGBA `ImageData` (or an object with `width`,
`height`, and a `Uint8ClampedArray` or `Uint8Array` of RGBA bytes). It produces
a deterministic rotating 3D point cloud. Local brightness peaks seed compact
stars, while the remaining diffuse light is approximated by a bounded grid of
larger, image-colored Gaussian glows distributed across bounded depth samples
for smoother side views. A separate additive glow layer emphasizes
extended bright areas such as a central bulge, rather than isolated stars.
A sparse set of compact accents remains visible as disc and glow exposure
adapts to the viewing angle. Most stars
lie in a thin disc with a thicker central bulge; a smaller fraction form a 3D
halo. The result is an artistic approximation, not reconstructed star positions
or a mathematical best fit. A small brightness floor suppresses background
noise, so very faint diffuse light may not appear. Black and transparent pixels
generate no light, and the scene is dimmed when an image is supplied.
There is no image plane or photographic backing. The galaxy rotates in its own
plane rather than turning edge-on. The approach
adapts LModL's `ImagePlot` (Shane Reilly et al., GPL-3.0-or-later). When no
image is supplied, the sphere has no central object; this replaces the former
flower. Black or fully transparent images produce an empty cloud. Invalid image
data throws synchronously. The host owns image loading, CORS handling, and
attribution. For detailed sampling with bounded memory, resize the image to at
most 256 pixels on its longest side before reading its pixels. The renderer
otherwise samples a regular grid of at most 65,536 locations.
Galaxy rotation pauses when `reducedMotion.matches` is true.

### Future galaxy depth profiles

This is a design note, not current renderer behavior. Use the
[NOIRLab NGC 891 edge-on image](https://noirlab.edu/public/images/iotw2023a/)
as a reference for three separate 2D radius-versus-Gaussian-range profiles:

- Stars: the dark central region.
- Diffuse halo: the bright outer region.
- Bright inner halo: the brightest inner region.

For each component, its profile guides the Gaussian distribution along the
third axis at a given radius. The top-down image alone determines each type's
brightness and total; the edge-on profiles determine depth range, not intensity
or count. This is an artistic modeling assumption: the dark dust lane does not
establish the presence or absence of stars, and the result is not a scientific
reconstruction. Range extraction, units, and normalization remain to be
specified.

Reference credit: KPNO/NOIRLab/NSF/AURA. Acknowledgments: PI M.T. Patterson
(New Mexico State University); image processing Travis Rector (University of
Alaska Anchorage), Mahdi Zamani & Davide de Martin. NOIRLab's
[usage policy](https://noirlab.edu/public/copyright/) licenses images under
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) unless otherwise noted.

Set `snow: true` to add animated white flurries inside the glass sphere; the
default is `false`. Snow sprites use a
pixel-area sampled Gaussian with a circular cutoff, as described in
[`docs/palette-mapping.md`](../../docs/palette-mapping.md). Snow animation
pauses when `reducedMotion.matches` is true.

The returned `reset()` restores the initial orbit controls state.
`dispose()` stops rendering, disconnects observers and listeners, disposes
Three.js resources, and removes the canvas. Call it when the host tears down the
scene.
