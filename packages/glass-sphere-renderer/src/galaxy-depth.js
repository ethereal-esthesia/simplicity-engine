const BINS = 16;
const MAX_SAMPLES = 65536;
const RADIUS = 1.2;

export function extractGalaxyDepthProfiles(image) {
  const { width, height, data } = image ?? {};
  if (!Number.isSafeInteger(width) || width <= 0 ||
      !Number.isSafeInteger(height) || height <= 0 ||
      !(data instanceof Uint8ClampedArray || data instanceof Uint8Array) ||
      data.length !== width * height * 4) {
    throw new TypeError('galaxySideImage must contain valid 8-bit RGBA image data.');
  }
  const stride = Math.max(1, Math.ceil(Math.sqrt(width * height / MAX_SAMPLES)),
    Math.ceil(width / 256), Math.ceil(height / 256));
  const columns = Math.ceil(width / stride);
  const rows = Math.ceil(height / stride);
  if (columns < 5 || rows < 5) throw new TypeError('galaxySideImage is too small to extract depth profiles.');
  const luminance = new Float32Array(columns * rows);
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < columns; x++) {
      const offset = (y * stride * width + x * stride) * 4;
      luminance[y * columns + x] = (0.2126 * data[offset] + 0.7152 * data[offset + 1] +
        0.0722 * data[offset + 2]) * data[offset + 3] / 65025;
    }
  }
  const samples = [];
  const radialPeak = new Float32Array(BINS);
  let peak = 0;
  for (let y = 1; y < rows - 1; y++) {
    for (let x = 1; x < columns - 1; x++) {
      const offset = (y * stride * width + x * stride) * 4;
      if (data[offset + 3] < 128) continue;
      const values = [];
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) values.push(luminance[(y + dy) * columns + x + dx]);
      }
      values.sort((a, b) => a - b);
      const light = values[4];
      const radius = Math.abs((x + 0.5) * stride / width * 2 - 1);
      const z = ((y + 0.5) * stride / height * 2 - 1) * RADIUS * height / width;
      if (radius >= 1 || Math.abs(z) > 0.55) continue;
      const bin = Math.min(BINS - 1, Math.floor(radius * BINS));
      if (Math.abs(z) < 0.16) radialPeak[bin] = Math.max(radialPeak[bin], light);
      peak = Math.max(peak, light);
      samples.push({ bin, z, light });
    }
  }
  if (peak <= 0.05) throw new TypeError('galaxySideImage contains no usable galaxy light.');
  const moments = Array.from({ length: 3 }, () =>
    Array.from({ length: BINS }, () => ({ weight: 0, squared: 0 })));
  for (const { bin, z, light } of samples) {
    const weights = [
      Math.abs(z) < 0.09 && light > 0.025 && radialPeak[bin] > 0.06
        ? Math.max(0, radialPeak[bin] - light) : 0,
      Math.max(0, Math.min(light, peak * 0.45) - 0.025),
      Math.max(0, light - peak * 0.55),
    ];
    for (let i = 0; i < weights.length; i++) {
      moments[i][bin].weight += weights[i];
      moments[i][bin].squared += weights[i] * z * z;
    }
  }
  const profiles = moments.map(layer => layer.map((_, bin) => {
    let weight = 0;
    let squared = 0;
    for (let neighbor = Math.max(0, bin - 1); neighbor <= Math.min(BINS - 1, bin + 1); neighbor++) {
      weight += layer[neighbor].weight;
      squared += layer[neighbor].squared;
    }
    return weight ? Math.max(0.012, Math.min(0.4, Math.sqrt(squared / weight))) : null;
  }));
  if (profiles.some(profile => profile.every(value => value === null))) {
    throw new TypeError('galaxySideImage must contain visible dark lane, halo, and bright core regions.');
  }
  for (const profile of profiles) {
    const observed = profile.slice();
    for (let bin = 0; bin < BINS; bin++) {
      if (profile[bin] !== null) continue;
      for (let distance = 1; distance < BINS; distance++) {
        const value = observed[bin - distance] ?? observed[bin + distance];
        if (value != null) {
          profile[bin] = value;
          break;
        }
      }
    }
  }
  return { stars: profiles[0], halo: profiles[1], bright: profiles[2] };
}

export function depthRange(profile, radius) {
  const position = Math.max(0, Math.min(BINS - 1, radius * BINS - 0.5));
  const lower = Math.floor(position);
  const upper = Math.min(BINS - 1, lower + 1);
  return profile[lower] + (profile[upper] - profile[lower]) * (position - lower);
}
