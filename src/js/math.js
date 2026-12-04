export function mod(value, p) {
  return ((value % p) + p) % p;
}

export function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

export function mixNumber(start, end, amount) {
  return start + ((end - start) * amount);
}

export function mixColor(start, end, amount) {
  return {
    r: Math.round(mixNumber(start.r, end.r, amount)),
    g: Math.round(mixNumber(start.g, end.g, amount)),
    b: Math.round(mixNumber(start.b, end.b, amount))
  };
}

export function rgbaColor(color, alpha) {
  return `rgba(${color.r}, ${color.g}, ${color.b}, ${alpha})`;
}

export function rgbColor(color) {
  return `rgb(${color.r}, ${color.g}, ${color.b})`;
}

export function positiveRemainder(value, divisor) {
  return ((value % divisor) + divisor) % divisor;
}

export function pointKey(x, y) {
  return `${x},${y}`;
}

export function affineKey(point) {
  return point ? pointKey(point.x, point.y) : "O";
}

export function affineFromFieldPoint(point) {
  return point ? { x: point.fieldX, y: point.fieldY } : null;
}

export function sameAffinePoint(a, b) {
  return Boolean(a && b && a.x === b.x && a.y === b.y);
}

export function affineDistance(left, right) {
  const dx = left.x - right.x;
  const dy = left.y - right.y;

  return Math.hypot(dx, dy);
}

export function pointDistance(left, right) {
  return Math.hypot(right.x - left.x, right.y - left.y);
}

export function formatAffinePoint(point) {
  return point ? `(${point.x}, ${point.y})` : "O";
}

export function modInverse(value, p) {
  let next = mod(value, p);

  if (next === 0) {
    return null;
  }

  let previous = p;
  let previousCoefficient = 0;
  let nextCoefficient = 1;

  while (next > 1) {
    const quotient = Math.floor(previous / next);
    [previous, next] = [next, previous - (quotient * next)];
    [previousCoefficient, nextCoefficient] = [
      nextCoefficient,
      previousCoefficient - (quotient * nextCoefficient)
    ];
  }

  return mod(nextCoefficient, p);
}

export function toSubscriptNumber(value) {
  const digits = String(value);
  const subscripts = {
    "0": "₀",
    "1": "₁",
    "2": "₂",
    "3": "₃",
    "4": "₄",
    "5": "₅",
    "6": "₆",
    "7": "₇",
    "8": "₈",
    "9": "₉"
  };

  return Array.from(digits, (digit) => subscripts[digit] || digit).join("");
}
