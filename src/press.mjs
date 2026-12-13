export const PROOF_EDGE = 1000;
export const EXPORT_EDGE = 3000;

export function fit(width, height, longEdge) {
  const scale = longEdge / Math.max(width, height);
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const TAU = 2 * Math.PI;

// Each entry sums the lightness of the rectangle above and to its left.
// A screen cell can then sample any rectangular area with four lookups.
export function sampleImage({ data, width, height }) {
  const stride = width + 1;
  const light = new Float64Array(stride * (height + 1));

  for (let y = 0; y < height; y++) {
    let row = 0;
    for (let x = 0; x < width; x++) {
      const index = (x + y * width) * 4;
      const alpha = data[index + 3] / 255;
      const luma = (0.2126 * data[index] + 0.7152 * data[index + 1] + 0.0722 * data[index + 2]) / 255;

      row += (1 - luma) * alpha;
      light[x + 1 + (y + 1) * stride] = light[x + 1 + y * stride] + row;
    }
  }

  return (x, y, radius) => {
    const left = clamp(Math.floor(x - radius), 0, width - 1);
    const top = clamp(Math.floor(y - radius), 0, height - 1);
    const right = clamp(Math.ceil(x + radius), left + 1, width);
    const bottom = clamp(Math.ceil(y + radius), top + 1, height);
    const sum = light[right + bottom * stride] - light[left + bottom * stride]
      - light[right + top * stride] + light[left + top * stride];
    return sum / ((right - left) * (bottom - top));
  };
}

function rotatedGrid(width, height, angle) {
  const sine = Math.sin(angle);
  const cosine = Math.cos(angle);
  const horizontal = (Math.abs(width * cosine) + Math.abs(height * sine)) / 2;
  const vertical = (Math.abs(width * sine) + Math.abs(height * cosine)) / 2;
  return {
    horizontal,
    vertical,
    point(u, v) {
      return [width / 2 + u * cosine - v * sine, height / 2 + u * sine + v * cosine];
    },
  };
}

function dotScreen(width, height, spacing, shade) {
  const grid = rotatedGrid(width, height, Math.PI / 12);
  const marks = [];
  const rows = Math.ceil(grid.vertical / spacing);
  const columns = Math.ceil(grid.horizontal / spacing);

  for (let row = -rows; row <= rows; row++) {
    for (let column = -columns; column <= columns; column++) {
      const [x, y] = grid.point(column * spacing, row * spacing);
      if (x < -spacing || x > width + spacing || y < -spacing || y > height + spacing) continue;

      const darkness = shade(x, y, spacing * 0.46);
      // Dot area follows tone until the circles begin to meet in the shadows.
      const radius = spacing * (darkness > 0.76
        ? 0.492 + (darkness - 0.76) * 0.94
        : Math.sqrt(darkness / Math.PI));
      if (radius > 0.12) marks.push([x, y, radius]);
    }
  }

  return { circles: marks };
}

function lineScreen(width, height, spacing, shade) {
  const grid = rotatedGrid(width, height, -Math.PI / 4);
  const strokes = [];
  const rows = Math.ceil(grid.vertical / spacing);
  const length = grid.horizontal + spacing;
  const step = spacing / 2;

  for (let row = -rows; row <= rows; row++) {
    const upper = [];
    const lower = [];

    for (let u = -length; u <= length; u += step) {
      const v = row * spacing;
      const [x, y] = grid.point(u, v);
      const half = shade(x, y, step * 0.75) * spacing / 2;
      upper.push(grid.point(u, v - half));
      lower.push(grid.point(u, v + half));
    }

    strokes.push(upper.concat(lower.reverse()));
  }

  return { polygons: strokes };
}

function noise(column, row, channel) {
  let value = Math.imul(column + 13, 73856093) ^ Math.imul(row + 17, 19349663) ^ Math.imul(channel, 83492791);
  value = Math.imul(value ^ (value >>> 16), 0x45d9f3b);
  value = Math.imul(value ^ (value >>> 16), 0x45d9f3b);
  return ((value ^ (value >>> 16)) >>> 0) / 4294967296;
}

function stippleScreen(width, height, spacing, shade) {
  const step = spacing * 0.62;
  const marks = [];

  for (let row = 0; row * step < height + step; row++) {
    for (let column = 0; column * step < width + step; column++) {
      const x = (column + noise(column, row, 1) * 0.92) * step;
      const y = (row + noise(column, row, 2) * 0.92) * step;
      const darkness = shade(x, y, step * 0.4);
      if (noise(column, row, 3) >= Math.sqrt(darkness)) continue;

      const radius = step * (0.17 + darkness * 0.48) * (0.8 + noise(column, row, 4) * 0.4);
      marks.push([x, y, radius]);
    }
  }

  return { circles: marks };
}

const screens = { dots: dotScreen, lines: lineScreen, stipple: stippleScreen };

export function makePrint(sample, width, height, { screen, spacing, contrast }) {
  const gain = 2 ** (contrast / 48);
  const shade = (x, y, radius) => clamp((sample(x, y, radius) - 0.5) * gain + 0.5, 0, 1);
  return { width, height, ...screens[screen](width, height, spacing, shade) };
}

export function paint(canvas, print, { ink, paper }, longEdge) {
  const { width, height, circles = [], polygons = [] } = print;
  const size = fit(width, height, longEdge);
  canvas.width = size.width;
  canvas.height = size.height;

  const context = canvas.getContext("2d");
  context.scale(size.width / width, size.height / height);
  if (paper !== "transparent") {
    context.fillStyle = paper;
    context.fillRect(0, 0, width, height);
  }
  context.fillStyle = ink;

  context.beginPath();
  for (const [x, y, radius] of circles) {
    context.moveTo(x + radius, y);
    context.arc(x, y, radius, 0, TAU);
  }
  for (const [first, ...rest] of polygons) {
    context.moveTo(...first);
    for (const point of rest) context.lineTo(...point);
    context.closePath();
  }
  context.fill();
}

function number(value) {
  return Number(value.toFixed(3));
}

export function vectorFile(print, { ink, paper }) {
  const { width, height, circles = [], polygons = [] } = print;
  const background = paper === "transparent" ? "" : `  <rect width="${width}" height="${height}" fill="${paper}"/>\n`;
  const dots = circles.map(([x, y, radius]) => `    <circle cx="${number(x)}" cy="${number(y)}" r="${number(radius)}"/>`);
  const lines = polygons.map(points => {
    const path = points.map(point => point.map(number).join(" ")).join("L");
    return `    <path d="M${path}Z"/>`;
  });

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" overflow="hidden">`,
    `  <title>Imprint halftone print</title>`,
    `${background}  <g fill="${ink}">`,
    ...dots, ...lines,
    "  </g>",
    "</svg>",
  ].join("\n");
}
