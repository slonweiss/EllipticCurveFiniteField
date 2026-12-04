import {
  OPERATION_GUIDE_MAX_SAMPLES,
  OPERATION_GUIDE_MIN_SAMPLES,
  OPERATION_GUIDE_SAMPLES_PER_AFFINE_UNIT,
  OPERATION_MODES
} from "./constants.js";
import {
  affineDistance,
  affineFromFieldPoint,
  affineKey,
  clamp,
  formatAffinePoint,
  mixNumber,
  mod,
  sameAffinePoint
} from "./math.js";
import {
  addAffinePoints,
  isInverseAffinePoint,
  multiplyAffinePoint,
  negateAffinePoint
} from "./curve-math.js";
import {
  coordinatePeriod,
  mapFieldPoint
} from "./geometry.js";

export function operationUnavailableReason(geometry) {
  if (geometry.discriminant === 0) {
    return "singular";
  }

  if (geometry.fieldPoints.length === 0) {
    return "empty";
  }

  return null;
}

export function isOperationUnavailable(geometry) {
  return operationUnavailableReason(geometry) !== null;
}

export function fieldPointForAffine(point, geometry) {
  return point ? geometry.pointMap.get(affineKey(point)) || null : null;
}

function minAffineEdgeDistance(points, p) {
  return points.reduce((minimum, point) => Math.min(
    minimum,
    point.x,
    p - 1 - point.x,
    point.y,
    p - 1 - point.y
  ), Number.POSITIVE_INFINITY);
}

function minAffinePairDistance(points) {
  let minimum = Number.POSITIVE_INFINITY;

  for (let index = 0; index < points.length; index += 1) {
    for (let nextIndex = index + 1; nextIndex < points.length; nextIndex += 1) {
      minimum = Math.min(minimum, affineDistance(points[index], points[nextIndex]));
    }
  }

  return minimum;
}

function scoreDefaultOperationPair(left, right, p, curveType, a, b) {
  if (
    sameAffinePoint(left, right)
    || isInverseAffinePoint(left, right, p, curveType)
    || left.x === right.x
  ) {
    return null;
  }

  const operation = addAffinePoints(left, right, p, a, curveType, b);

  if (!operation.result) {
    return null;
  }

  const negativeResult = negateAffinePoint(operation.result, p, curveType);
  const constructionPoints = [left, right, operation.result, negativeResult].filter(Boolean);
  const guidePoint = negativeResult || operation.result;
  const minEdgeDistance = minAffineEdgeDistance(constructionPoints, p);
  const minPointDistance = minAffinePairDistance(constructionPoints);

  if (minEdgeDistance < Math.max(1, Math.ceil(p * 0.1)) || minPointDistance < p * 0.18) {
    return null;
  }

  return (
    (left.x < right.x ? 4 : 0)
    + (right.x < guidePoint.x ? 4 : 0)
    + (negativeResult && negativeResult.y > operation.result.y ? 4 : 0)
    + Math.min(minPointDistance, p / 2)
    + (minEdgeDistance * 0.8)
    - (Math.abs(left.x - (p * 0.38)) * 0.15)
    - (Math.abs(right.x - (p * 0.55)) * 0.15)
    - (Math.abs(operation.result.x - (p * 0.86)) * 0.15)
    - (Math.abs(operation.result.y - (p * 0.24)) * 0.12)
    - (Math.abs(guidePoint.y - (p * 0.76)) * 0.12)
  );
}

export function findDefaultOperationPair({ geometry, p, curveType, a, b }) {
  let bestPair = null;
  let bestScore = Number.NEGATIVE_INFINITY;

  if (geometry.fieldPoints.length === 0) {
    return { p: null, q: null };
  }

  for (const leftPoint of geometry.fieldPoints) {
    const left = affineFromFieldPoint(leftPoint);

    for (const rightPoint of geometry.fieldPoints) {
      const right = affineFromFieldPoint(rightPoint);
      const score = scoreDefaultOperationPair(left, right, p, curveType, a, b);

      if (score !== null && score > bestScore) {
        bestScore = score;
        bestPair = { p: left, q: right };
      }
    }
  }

  if (bestPair) {
    return bestPair;
  }

  const first = geometry.fieldPoints.find((point) => point.fieldY !== 0) || geometry.fieldPoints[0] || null;
  const firstAffine = affineFromFieldPoint(first);
  const second = geometry.fieldPoints.find((point) => (
    point !== first
    && point.fieldX !== first.fieldX
    && !isInverseAffinePoint(firstAffine, affineFromFieldPoint(point), p, curveType)
  )) || geometry.fieldPoints.find((point) => point !== first) || first;

  return {
    p: firstAffine,
    q: affineFromFieldPoint(second)
  };
}

export function getOperationComputation({ state, geometry, p, curveType }) {
  const P = state.operationP;
  const Q = state.operationQ;
  const unavailableReason = operationUnavailableReason(geometry);
  const a = geometry.a ?? state.a;
  const b = geometry.b ?? state.b;

  if (unavailableReason || !P) {
    return {
      unavailable: true,
      unavailableReason,
      title: OPERATION_MODES[state.operationMode],
      formula: unavailableReason === "empty"
        ? "No rational points"
        : "Group law unavailable",
      p: P,
      q: Q,
      result: null,
      lambdaLabel: "-",
      linePoints: [],
      pathPoints: []
    };
  }

  if (state.operationMode === "negate") {
    const result = negateAffinePoint(P, p, curveType);
    const lineSegments = computeNegationGuideSegments(P, result, p);
    return {
      title: "-P",
      formula: `-${formatAffinePoint(P)}`,
      p: P,
      q: null,
      result,
      lambdaLabel: "not used",
      linePoints: [P, result],
      lineSegments,
      pathPoints: [P, result]
    };
  }

  if (state.operationMode === "multiply") {
    const multiplied = multiplyAffinePoint(P, state.operationScalar, p, a, curveType, b);
    const pathPoints = [P];
    const lineSegments = [];

    for (const step of multiplied.steps) {
      lineSegments.push(...computeOperationGuideSegments(step.operation, p));

      if (step.result && !pathPoints.some((point) => sameAffinePoint(point, step.result))) {
        pathPoints.push(step.result);
      }
    }

    return {
      title: `${state.operationScalar}P`,
      formula: `${state.operationScalar}${formatAffinePoint(P)} by double-and-add`,
      p: P,
      q: null,
      result: multiplied.result,
      lambdaLabel: "double-and-add",
      linePoints: [],
      lineSegments,
      pathPoints,
      steps: multiplied.steps
    };
  }

  const right = state.operationMode === "double" ? P : Q;
  const operation = addAffinePoints(P, right, p, a, curveType, b);
  const linePoints = operation.lambda === null
    ? [P, right].filter(Boolean)
    : computeOperationLinePoints(operation, p);
  const lineSegments = computeOperationGuideSegments(operation, p);
  const negativeResult = negateAffinePoint(operation.result, p, curveType);
  const reflectionSegments = negativeResult && operation.result && !sameAffinePoint(negativeResult, operation.result)
    ? computeNegationGuideSegments(negativeResult, operation.result, p)
    : [];
  const pathPoints = [P, right, negativeResult, operation.result].filter(Boolean);

  return {
    title: state.operationMode === "double" ? "2P" : "P + Q",
    formula: state.operationMode === "double"
      ? `${formatAffinePoint(P)} + ${formatAffinePoint(P)}`
      : `${formatAffinePoint(P)} + ${formatAffinePoint(Q)}`,
    p: P,
    q: state.operationMode === "double" ? null : Q,
    result: operation.result,
    negativeResult,
    operation,
    lambdaLabel: operation.lambdaLabel || formatLambda(operation, p),
    lambdaEquation: formatLambdaEquation(operation, p),
    linePoints,
    lineSegments,
    reflectionSegment: reflectionSegments.length === 1 ? reflectionSegments[0] : [],
    reflectionSegments,
    pathPoints
  };
}

function computeOperationLinePoints(operation, p) {
  const points = [];

  if (!operation.base || operation.lambda === null) {
    return points;
  }

  for (let x = 0; x < p; x += 1) {
    points.push({
      x,
      y: mod((operation.lambda * (x - operation.base.x)) + operation.base.y, p)
    });
  }

  return points;
}

function signedOperationSlope(lambda, p) {
  return lambda > p / 2 ? lambda - p : lambda;
}

function clipOperationLineSegment(start, end, p) {
  const period = coordinatePeriod(p);
  const bounds = {
    left: 0,
    right: period,
    bottom: 0,
    top: period
  };
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  let entry = 0;
  let exit = 1;
  const clip = (edge, distance) => {
    if (edge === 0) {
      return distance >= 0;
    }

    const amount = distance / edge;

    if (edge < 0) {
      if (amount > exit) {
        return false;
      }
      entry = Math.max(entry, amount);
    } else {
      if (amount < entry) {
        return false;
      }
      exit = Math.min(exit, amount);
    }

    return true;
  };

  if (
    !clip(-dx, start.x - bounds.left)
    || !clip(dx, bounds.right - start.x)
    || !clip(-dy, start.y - bounds.bottom)
    || !clip(dy, bounds.top - start.y)
  ) {
    return null;
  }

  return [
    {
      x: start.x + (dx * entry),
      y: start.y + (dy * entry)
    },
    {
      x: start.x + (dx * exit),
      y: start.y + (dy * exit)
    }
  ];
}

function computeOperationLineSegments(operation, p) {
  const segments = [];
  const slope = signedOperationSlope(operation.lambda, p);
  const period = coordinatePeriod(p);
  const xMin = 0;
  const xMax = period;

  if (!operation.base || operation.lambda === null) {
    return segments;
  }

  if (slope === 0) {
    return [[
      { x: xMin, y: operation.base.y },
      { x: xMax, y: operation.base.y }
    ]];
  }

  const yAt = (x) => operation.base.y + (slope * (x - operation.base.x));
  const breakpoints = [xMin, xMax];
  const minY = Math.min(yAt(xMin), yAt(xMax));
  const maxY = Math.max(yAt(xMin), yAt(xMax));
  const firstWrap = Math.ceil(minY / p);
  const lastWrap = Math.floor(maxY / p);

  for (let wrap = firstWrap; wrap <= lastWrap; wrap += 1) {
    const x = operation.base.x + (((wrap * p) - operation.base.y) / slope);

    if (x > xMin && x < xMax) {
      breakpoints.push(x);
    }
  }

  breakpoints.sort((left, right) => left - right);

  for (let index = 0; index < breakpoints.length - 1; index += 1) {
    const startX = breakpoints[index];
    const endX = breakpoints[index + 1];

    if (endX - startX <= Number.EPSILON) {
      continue;
    }

    const midpointX = (startX + endX) / 2;
    const wrapOffset = Math.floor(yAt(midpointX) / p) * p;
    const clipped = clipOperationLineSegment(
      { x: startX, y: yAt(startX) - wrapOffset },
      { x: endX, y: yAt(endX) - wrapOffset },
      p
    );

    if (clipped) {
      segments.push(clipped);
    }
  }

  return segments;
}

function isYBoundary(point, y) {
  const epsilon = 0.000001;

  return Boolean(point && Math.abs(point.y - y) <= epsilon);
}

function reverseOperationGuideSegment(segment) {
  return [...segment].reverse();
}

function orientOperationGuideSegments(segments, slope) {
  if (slope === 0) {
    return segments;
  }

  if (slope > 0) {
    const startIndex = segments.findIndex((segment) => isYBoundary(segment?.[0], 0));

    if (startIndex <= 0) {
      return segments;
    }

    return [
      ...segments.slice(startIndex),
      ...segments.slice(0, startIndex)
    ];
  }

  const endIndex = segments.findIndex((segment) => isYBoundary(segment?.[segment.length - 1], 0));

  if (endIndex < 0) {
    return segments;
  }

  const oriented = [];
  for (let offset = 0; offset < segments.length; offset += 1) {
    const index = (endIndex - offset + segments.length) % segments.length;
    const segment = segments[index];
    oriented.push(reverseOperationGuideSegment(segment));
  }

  return oriented;
}

function computeVerticalOperationLineSegments(operation, p) {
  if (!operation.base) {
    return [];
  }

  return [[
    { x: operation.base.x, y: 0 },
    { x: operation.base.x, y: coordinatePeriod(p) }
  ]];
}

function computeWrappedAxisGuideSegments(start, end, p, axis) {
  if (!start || !end || sameAffinePoint(start, end)) {
    return [];
  }

  const period = coordinatePeriod(p);
  const otherAxis = axis === "x" ? "y" : "x";
  const startCoordinate = start[axis];
  const endCoordinate = end[axis];
  const forwardDistance = mod(endCoordinate - startCoordinate, period);
  const backwardDistance = mod(startCoordinate - endCoordinate, period);
  const direction = forwardDistance <= backwardDistance ? 1 : -1;
  const distance = direction > 0 ? forwardDistance : backwardDistance;
  const fixedCoordinate = start[otherAxis];
  const makePoint = (coordinate) => axis === "x"
    ? { x: coordinate, y: fixedCoordinate }
    : { x: fixedCoordinate, y: coordinate };

  if (distance <= Number.EPSILON) {
    return [];
  }

  if (direction > 0) {
    if (startCoordinate + distance <= period) {
      return [[start, end]];
    }

    return [
      [makePoint(startCoordinate), makePoint(period)],
      [makePoint(0), makePoint(endCoordinate)]
    ];
  }

  if (startCoordinate - distance >= 0) {
    return [[start, end]];
  }

  return [
    [makePoint(startCoordinate), makePoint(0)],
    [makePoint(period), makePoint(endCoordinate)]
  ];
}

function computeNegationGuideSegments(point, result, p) {
  return computeWrappedAxisGuideSegments(
    point,
    result,
    p,
    "y"
  );
}

export function computeOperationGuideSegments(operation, p) {
  if (!operation || !operation.base) {
    return [];
  }

  if (operation.lambda !== null) {
    const slope = signedOperationSlope(operation.lambda, p);
    return orientOperationGuideSegments(computeOperationLineSegments(operation, p), slope);
  }

  if (operation.reason === "vertical" || operation.reason === "no-inverse") {
    return computeVerticalOperationLineSegments(operation, p);
  }

  return [];
}

export function sampleOperationSurfaceSegments(lineSegments, p) {
  const surfaceSegments = [];

  for (const segment of lineSegments || []) {
    if (!Array.isArray(segment) || segment.length < 2) {
      continue;
    }

    const start = segment[0];
    const end = segment[segment.length - 1];

    if (!start || !end) {
      continue;
    }

    const sampleCount = Math.round(clamp(
      Math.ceil(affineDistance(start, end) * OPERATION_GUIDE_SAMPLES_PER_AFFINE_UNIT),
      OPERATION_GUIDE_MIN_SAMPLES,
      OPERATION_GUIDE_MAX_SAMPLES
    ));
    const denominator = Math.max(1, sampleCount - 1);
    const mappedSegment = [];

    for (let index = 0; index < sampleCount; index += 1) {
      const amount = index / denominator;
      const mappedPoint = mapFieldPoint(
        mixNumber(start.x, end.x, amount),
        mixNumber(start.y, end.y, amount),
        p
      );

      if (mappedPoint) {
        mappedSegment.push(mappedPoint);
      }
    }

    if (mappedSegment.length > 1) {
      surfaceSegments.push(mappedSegment);
    }
  }

  return surfaceSegments;
}

function formatLambda(operation, p) {
  if (!operation || operation.lambda === null) {
    return "not defined";
  }

  return `${operation.lambda} = ${operation.numerator} * ${operation.denominator}^-1 (${operation.inverse}) mod ${p}`;
}

function formatLambdaEquation(operation, p) {
  if (!operation || operation.lambda === null || operation.inverse === null) {
    return null;
  }

  return {
    lambda: operation.lambda,
    numerator: operation.numerator,
    denominator: operation.denominator,
    inverse: operation.inverse,
    modulus: p
  };
}
