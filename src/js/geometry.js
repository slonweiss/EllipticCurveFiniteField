import { primes } from "./constants.js";
import { mod, pointKey } from "./math.js";

export function primeForIndex(primeIndex) {
  return primes[primeIndex] || 29;
}

export function coordinatePeriod(p) {
  return Math.max(1, p);
}

export function normalizeCoefficient(value, p) {
  return mod(value, p);
}

export function normalizeCurveParameters(p, a, b) {
  return {
    a: normalizeCoefficient(a, p),
    b: normalizeCoefficient(b, p)
  };
}

export function torusPoint(u, v) {
  const major = 3.55;
  const minor = 1.18;
  const ring = major + minor * Math.cos(v);

  return {
    x: ring * Math.cos(u),
    y: ring * Math.sin(u),
    z: minor * Math.sin(v)
  };
}

export function torusNormal(u, v) {
  return {
    x: Math.cos(u) * Math.cos(v),
    y: Math.sin(u) * Math.cos(v),
    z: Math.sin(v)
  };
}

export function mapFieldPoint(x, y, p) {
  const denominator = coordinatePeriod(p);
  const u = (2 * Math.PI * x) / denominator + Math.PI;
  const v = (2 * Math.PI * y) / denominator;
  return {
    ...torusPoint(u, v),
    fieldX: x,
    fieldY: y
  };
}

export function isFiniteCurvePoint(x, y, p, a, b, curveType) {
  const x2 = mod(x * x, p);
  const y2 = mod(y * y, p);

  if (curveType === "montgomery") {
    return mod((b * y2) - (mod(x2 * x, p) + (a * x2) + x), p) === 0;
  }

  return mod(y2 - (mod(x2 * x, p) + (a * x) + b), p) === 0;
}

export function computeFinitePoints(p, a, b, curveType) {
  const points = [];

  for (let x = 0; x < p; x += 1) {
    for (let y = 0; y < p; y += 1) {
      if (isFiniteCurvePoint(x, y, p, a, b, curveType)) {
        points.push(mapFieldPoint(x, y, p));
      }
    }
  }

  return points;
}

export function computeLatticeLines(p, palette) {
  const lines = [];
  const period = coordinatePeriod(p);

  for (let x = 0; x < p; x += 1) {
    const points = [];
    for (let y = 0; y <= p; y += 1) {
      points.push(mapFieldPoint(x, y, p));
    }
    lines.push({ points, color: palette.grid, width: x === 0 ? 1.25 : 0.75, alpha: x === 0 ? 0.8 : 0.56 });
  }

  for (let y = 0; y < p; y += 1) {
    const points = [];
    for (let x = 0; x <= p; x += 1) {
      points.push(mapFieldPoint(x, y, p));
    }
    lines.push({ points, color: palette.grid, width: y === 0 ? 1.25 : 0.75, alpha: y === 0 ? 0.8 : 0.56 });
  }

  const xAxis = [];
  const yAxis = [];
  for (let i = 0; i <= 120; i += 1) {
    const u = (i / 120) * Math.PI * 2;
    const v = 0;
    xAxis.push(torusPoint(u, v));
  }
  for (let i = 0; i <= 120; i += 1) {
    const y = (i / 120) * period;
    yAxis.push(mapFieldPoint(0, y, p));
  }

  return {
    latticeLines: lines,
    axisLines: [
      { points: xAxis, color: palette.red, width: 1.8, alpha: 0.72 },
      { points: yAxis, color: palette.magenta, width: 1.8, alpha: 0.72 }
    ]
  };
}

export function computeRealYSquared(x, a, b, curveType) {
  if (curveType === "montgomery") {
    if (b === 0) {
      return null;
    }

    return ((x * x * x) + (a * x * x) + x) / b;
  }

  return (x * x * x) + (a * x) + b;
}

export function computeCurveLines(p, a, b, wraps, curveType) {
  const upper = [];
  const lower = [];
  const tMax = Math.max(1, wraps * coordinatePeriod(p));
  const samples = Math.min(2600, Math.max(720, p * wraps * 11));

  for (let i = 0; i <= samples; i += 1) {
    const t = (i / samples) * tMax;
    const ySquared = computeRealYSquared(t, a, b, curveType);
    if (ySquared === null || !Number.isFinite(ySquared) || ySquared < 0) {
      upper.push(null);
      lower.push(null);
      continue;
    }

    const y = Math.sqrt(ySquared);
    upper.push({ ...mapFieldPoint(t, y, p), t });
    lower.push({ ...mapFieldPoint(t, -y, p), t });
  }

  return {
    upper,
    lower,
    tMax
  };
}

export function computeDiscriminant(p, a, b, curveType) {
  if (curveType === "montgomery") {
    return mod(b * ((a * a) - 4), p);
  }

  return mod((4 * a * a * a) + (27 * b * b), p);
}

export function computeGeometry({ p, a, b, wraps, curveType, palette }) {
  const normalized = normalizeCurveParameters(p, a, b);
  const curve = computeCurveLines(p, normalized.a, normalized.b, wraps, curveType);
  const fieldPoints = computeFinitePoints(p, normalized.a, normalized.b, curveType);
  const lattice = computeLatticeLines(p, palette);
  const discriminant = computeDiscriminant(p, normalized.a, normalized.b, curveType);

  return {
    a: normalized.a,
    b: normalized.b,
    fieldPoints,
    pointMap: new Map(
      fieldPoints.map((point) => [pointKey(point.fieldX, point.fieldY), point])
    ),
    curveUpper: curve.upper,
    curveLower: curve.lower,
    tMax: curve.tMax,
    latticeLines: lattice.latticeLines,
    axisLines: lattice.axisLines,
    discriminant,
    groupOrder: fieldPoints.length + 1,
    pointCount: fieldPoints.length
  };
}
