# Simplicity Engine

Fluid motion graphics with a low learning curve, built around **Rust → WebAssembly
and Tauri**.

## Direction and current status

- Write new shared engine logic and straightforward conversions in **Rust**, and
  compile it to **WebAssembly (Wasm)**. Keep one implementation across hosts.
- Use **Tauri 2** for application windows and native services. Its native Rust
  host and the Rust code compiled to Wasm are separate build targets.
- Keep JavaScript thin: use Tauri commands for OS integration and keep portable
  geometry in the shared Rust core.
- The Tauri host opens as a small transparent, frameless, draggable window. Its
  supplied SVG button stays above other windows and expands the native window
  to a uniform inset equal to 5% of the current monitor's shorter dimension with
  a white background, then reveals a Mermaid diagram. On macOS, the icon stays
  anchored to the nearest display corner during expansion. Click a flowchart
  node to toggle its disabled styling and save the change to the source file.
  Click-managed nodes are listed together in a commented section at the end of
  the file; an existing `disabled` class definition is reused.
  Click the diagram background to edit the source; Escape saves valid source and
  returns to the diagram. Clicking outside the window or pressing Escape from
  the diagram collapses the window.
  The `WindowOptions` constructor in `src-tauri/src/lib.rs` controls
  `always_on_top` (enabled by default). On macOS, when enabled, the app uses
  accessory mode (no Dock icon) and joins fullscreen Spaces at screen-saver level.
  It can appear above menus. Interaction with fullscreen games may interrupt
  the game.
  On macOS, the first click or drag on the inactive window is handled without
  requiring a separate click to focus it.
  On macOS 15 or later, right-click the compact window and choose **Settings**
  to select a recording folder and a maximum frame rate (24, 30, or 60 fps),
  then **Record Screen** to capture the display
  containing the window and system audio. Right-click again to stop and save
  before the menu opens; a spinner appears while saving, which can take several
  minutes for long recordings. Left-click still expands the diagram. **Close** exits.
  Recording requests macOS screen-recording permission when needed.
- The Rust core is built for native and Wasm targets. The Wasm artifact is tested
  independently; the native window uses the same Rust core for its geometry.
- The existing C++/SDL macOS and iPhone demos, menu API, bookmark probe, and Swift
  Matte Overlay remain available while features migrate. They are not yet ported.

Tauri is the sole planned app host. There is no Electron dependency or build path.
Tauri supports macOS, Windows, Linux, iOS/iPadOS, and Android, but this repository's
new host has been run and visually checked on macOS. GitHub Actions builds
[test installers](docs/test-installers.md) for desktop platforms, Android, and iOS
Simulator. These builds still require testing on target devices; iPhone device
signing in CI and production distribution are not configured. You can test on your
own iPhone/iPad using a **free Apple Account in Xcode**, without a paid membership
or jailbreak. Personal Team provisioning expires after seven days; rebuild and
reinstall to continue testing. See [device setup and signing instructions](docs/test-installers.md#physical-iphoneipad-testing-free-apple-account).

See the [roadmap](docs/platform-targets-todo.md),
[engine definition](docs/engine-definition.md), and
[overlay passthrough direction](docs/overlay-passthrough-direction.md). Earlier platform code is preserved
on [the archive branch](https://github.com/ethereal-esthesia/simplicity-engine/tree/codex/archive-multiplatform-2026-09-15).

## Build and run Tauri

On macOS, install Apple's command-line developer tools, Rust through rustup, and
Node.js 22 or later. See [developer setup](docs/developer-setup.md).

```sh
make setup       # install locked npm dependencies and the Rust Wasm target
make             # build Wasm and the release Tauri executable
make test        # native Rust tests and execution of the compiled Wasm
make run DIAGRAM=/path/to/diagram.mmd  # launch with a Mermaid source file
make bundle      # build the macOS .app
```

The release executable is `target/release/simplicity-app`; the macOS app is
`target/release/bundle/macos/Simplicity Engine.app`. The compact window is placed
at the monitor's top-right corner. Drag it to reposition; click the SVG to
resize the actual native window and reveal the diagram after expansion. A source
path is required; if the file is missing, the terminal asks before creating it.
Empty files open an editor with commented usage hints. Invalid diagrams and
file errors leave the editor open without overwriting the source; external file
changes must be resolved by restarting before saving.
`make test` builds and executes the Rust core's Wasm target. Node is build/test
tooling, not an app runtime dependency. Equivalent npm commands are available in
`package.json`.

To launch without Make, use
`npm run dev -- /path/to/diagram.mmd` or
`target/release/simplicity-app /path/to/diagram.mmd`. The renderer is bundled
locally at build time and does not require network access at runtime.
On macOS, the first build also downloads verified FFmpeg source and builds a
minimal local encoder. Packaged apps include the encoder, its license, source,
and build script; Homebrew or FFmpeg is not needed at runtime.

Recordings target 1920×1080 at up to the selected frame rate (60 fps by default),
H.264 video at 12 Mbps and stereo AAC at 384 kbps in MP4. The maximum keyframe
interval is half the selected frame rate. Actual frame and bit rates vary with
the source. Audio is first stored losslessly in a temporary file in the chosen
folder, then encoded after capture stops; long recordings require extra disk
space and processing time.
If encoding fails, the temporary recording is retained for recovery. YouTube
re-encodes uploads, so upload processing is not lossless.

The reusable `setupWindowInteractions` initializer in
[`web/window-interactions.mjs`](web/window-interactions.mjs) uses the normal
cursor by default. Pass `showDragCursor: true` and include the
`show-drag-cursor` rules from [`web/style.css`](web/style.css) to show grab and
grabbing cursors. Pointer releases less than five screen pixels from the press
activate the control; dragging does not.

The standalone looping video player is kept in `tests/video-player/`, separate
from Hello Pixel. Build it with `npm run video-player:build`, then run:

```sh
target/release/video-player /path/to/video.mp4
```

Video formats depend on the platform webview. Missing or unplayable paths are
reported in the player window.

### Glass sphere experiment

The standalone glass sphere experiment uses Three.js transmission and a local
studio environment to render a refractive glass shell. The reusable renderer can
also display a point-cloud galaxy from host-supplied image data. Drag to
orbit, scroll to zoom, and use **Reset view** to return to the initial camera.
It does not change the main diagram application or require a network connection
at runtime.

Run `npm run sphere:dev` for the Tauri app, or `npm run sphere:build` to build
`target/release/glass-sphere`. For a browser, run `npm run build:sphere`, serve
the repository with `python3 -m http.server`, and open
`http://localhost:8000/demos/glass-sphere/web/`. WebGL is required.
The Three.js scene is provided by the reusable
[`@ethereal-esthesia/glass-sphere-renderer`](packages/glass-sphere-renderer/)
workspace package. Its documented `createGlassSphere(container, options)` API
returns `reset()` and `dispose()` methods; the package and Three.js dependency
are pinned to versions `0.4.0-experimental.2` and `0.180.0`.

## Repository layout

| Path | Purpose |
|---|---|
| `crates/engine-core/` | Portable Rust logic compiled natively for tests and to Wasm |
| `src-tauri/` | Native Tauri application host |
| `web/` | HTML, CSS, and a small Wasm/Canvas adapter |
| `src/`, `include/`, `demos/` | Retained C++/SDL Apple implementation |
| `tools/matte-overlay/` | Standalone Swift macOS utility |
| `tests/video-player/` | Standalone looping video player test app |
| `scripts/`, `tests/`, `docs/` | Build entrypoints, checks, and project references |

## Retained Apple builds

Install CMake 3.25+ and Ninja (`brew install cmake ninja`). Configuration downloads
SDL 3.2.8; these builds are independent of the Tauri app.

```sh
make apple-test
./scripts/run.sh
./scripts/menu_demo.sh test host
```

For the iPhone simulator, install full Xcode and an iOS runtime. The existing
simulator presets target Apple silicon Macs:

```sh
./scripts/dev-setup.sh --target ios
make ios-build
./scripts/menu_demo.sh test ios-phone
```

These commands build the retained SDL iPhone app, not a Tauri mobile package.
See [testing](TESTING.md) and the [menu API](docs/menu.md).

## macOS Matte Overlay

A click-through menu-bar utility adds translucent grey tint and paper-like grain across all connected displays, without taking keyboard focus. Grain remains visible at 0% tint.

Build and launch with Apple's command-line developer tools installed:

```sh
bash tools/matte-overlay/build.sh
open "build/Matte Overlay.app"
```

Open **◐** in the menu bar:

- **Turn Overlay Off / On** controls visibility; the action has no checkmark.
- **Full-resolution grain** switches between display backing resolution (including Retina scaling) and the original 960 × 540 texture.
- **Random (animated grain)** refreshes at 30 fps using a shift/XOR-only RNG that consumes every output bit.
- **Grey tint** adjusts from 0–65%. Tint labels and the slider are greyed out only while the overlay is off.
- **Quit Matte Overlay** removes the overlay and exits.

The compact menu has no redundant heading. Settings persist between launches. Grain uses brightness values 192–255 at 12% opacity, independently of tint. See [Matte Overlay documentation](tools/matte-overlay/README.md) for implementation details and verification commands.

## macOS bookmark probe

```sh
cmake --preset debug
cmake --build --preset debug --target macos_bookmark_probe
./build/debug/macos_bookmark_probe choose
./build/debug/macos_bookmark_probe resolve
./build/debug/macos_bookmark_probe load index.html
```

The probe saves a security-scoped folder bookmark under `data/probe/`.
See [probe documentation](probes/README.md).

## GitHub builds and releases

CI tests the Rust core natively and as Wasm, builds a macOS Tauri app, and retains
the Apple native checks. The separate [Test installers workflow](docs/test-installers.md)
produces desktop installers, Android debug APKs, and iOS Simulator apps as downloadable
artifacts. Tag-driven releases still publish the existing macOS SDL archives; Tauri
production signing and release distribution are not configured yet.

## When requesting a packaged build

Specify the OS, CPU architecture, and whether the build is for personal testing or
distribution. Follow [the packaging checklist](docs/test-installers.md#packaged-build-requests).
For iPhone/iPad, distinguish a simulator download from a physical-device build.
Use the local signing setup below for personal devices; an unsigned simulator app
cannot be installed on an iPhone.

```sh
bash scripts/ios-device.sh setup     # remember your team locally after Xcode login
bash scripts/ios-device.sh init
bash scripts/ios-device.sh dev --open
```

Apple credentials and signing keys stay in Xcode/macOS Keychain. The script stores
only the team ID in ignored `local/` storage for subsequent builds.
