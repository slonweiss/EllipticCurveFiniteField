import {
  DEFAULT_VIEWPORT_Y_OFFSET,
  POINT_HIT_RADIUS,
  TORUS_LIGHT,
  TORUS_MAJOR_SEGMENTS,
  TORUS_MINOR_SEGMENTS,
  TORUS_SILHOUETTE_MAJOR_SEGMENTS,
  TORUS_SILHOUETTE_MINOR_SEGMENTS
} from "./constants.js";
import {
  affineKey,
  clamp,
  mixColor,
  mixNumber,
  rgbaColor
} from "./math.js";
import {
  mapFieldPoint,
  torusNormal,
  torusPoint
} from "./geometry.js";
import { sampleOperationSurfaceSegments } from "./operation-model.js";
import { drawGradientDashedGuideSegments } from "./render-utils.js";

let state;
let geometry;
let ctx;
let palette;
let canvasWidth = 0;
let canvasHeight = 0;
let canvasDpr = 1;
let visibleCanvasFrame = null;
let currentPrime;
let isOperationUnavailable;
let getOperationComputation;
let fieldPointForAffine;

function syncMainRenderContext(context) {
  state = context.state;
  geometry = context.geometry;
  ctx = context.ctx;
  palette = context.palette;
  canvasWidth = context.canvasWidth;
  canvasHeight = context.canvasHeight;
  canvasDpr = context.canvasDpr;
  visibleCanvasFrame = context.visibleCanvasFrame;
  currentPrime = context.currentPrime;
  isOperationUnavailable = context.isOperationUnavailable;
  getOperationComputation = context.getOperationComputation;
  fieldPointForAffine = context.fieldPointForAffine;
}

export function drawMainScene(context, projection, visibleT) {
  syncMainRenderContext(context);

  if (state.showTorusSurface) {
    drawTorusSurface(projection);
  }

  if (state.showLattice) {
    drawLineGroup(geometry.latticeLines, projection);
  }

  const yZeroCycleLine = geometry.axisLines?.[0];
  const xZeroCycleLine = geometry.axisLines?.[1];
  if (state.showYZeroCycle && yZeroCycleLine) {
    drawLineGroup([yZeroCycleLine], projection);
  }

  if (state.showXZeroCycle && xZeroCycleLine) {
    drawLineGroup([xZeroCycleLine], projection);
  }

  if (state.showTrace) {
    drawCurveTrace(projection, visibleT);
  }

  if (state.showPoints) {
    drawPoints(projection);
  }

  drawOperationOverlay(projection);
}

export function createProjection(context) {
  syncMainRenderContext(context);
  const frameTop = visibleCanvasFrame?.top ?? 0;
  const frameHeight = visibleCanvasFrame?.height ?? canvasHeight;
  const scaleHeight = visibleCanvasFrame?.scaleHeight ?? frameHeight;
  const yawCos = Math.cos(state.yaw);
  const yawSin = Math.sin(state.yaw);
  const pitchCos = Math.cos(state.pitch);
  const pitchSin = Math.sin(state.pitch);
  const distance = 8.8;
  const scale = Math.min(canvasWidth, scaleHeight) * 0.111 * state.zoom;
  const centerX = canvasWidth / 2;
  const centerGuard = Math.min(frameHeight * 0.28, 96 * canvasDpr);
  const preferredCenterY = frameTop + (frameHeight / 2) + (frameHeight * DEFAULT_VIEWPORT_Y_OFFSET);
  const centerY = clamp(
    preferredCenterY,
    frameTop + centerGuard,
    frameTop + frameHeight - centerGuard
  );

  return {
    centerX,
    centerY,
    distance,
    pitchCos,
    pitchSin,
    scale,
    yawCos,
    yawSin
  };
}

export function projectPoint(point, projection, out) {
  const x1 = point.x * projection.yawCos - point.y * projection.yawSin;
  const y1 = point.x * projection.yawSin + point.y * projection.yawCos;
  const z1 = point.z;
  const y2 = y1 * projection.pitchCos - z1 * projection.pitchSin;
  const z2 = y1 * projection.pitchSin + z1 * projection.pitchCos;
  const perspective = projection.distance / Math.max(0.1, projection.distance - z2);

  out.x = projection.centerX + x1 * projection.scale * perspective;
  out.y = projection.centerY - y2 * projection.scale * perspective;
  out.z = z2;
  out.perspective = perspective;
  return out;
}

function rotateVector(vector, projection, out) {
  const x1 = vector.x * projection.yawCos - vector.y * projection.yawSin;
  const y1 = vector.x * projection.yawSin + vector.y * projection.yawCos;
  const y2 = y1 * projection.pitchCos - vector.z * projection.pitchSin;
  const z2 = y1 * projection.pitchSin + vector.z * projection.pitchCos;

  out.x = x1;
  out.y = y2;
  out.z = z2;
  return out;
}

function drawProjectedLine(line, projection, options = {}) {
  const points = line.points;
  const visibleT = options.visibleT ?? Infinity;
  const projected = drawProjectedLine.projected || { x: 0, y: 0, z: 0, perspective: 1 };
  let isDrawing = false;

  drawProjectedLine.projected = projected;
  ctx.beginPath();

  for (const point of points) {
    if (!point || point.t > visibleT) {
      isDrawing = false;
      continue;
    }

    projectPoint(point, projection, projected);

    if (isDrawing) {
      ctx.lineTo(projected.x, projected.y);
    } else {
      ctx.moveTo(projected.x, projected.y);
      isDrawing = true;
    }
  }

  ctx.globalAlpha = options.alpha ?? line.alpha ?? 1;
  ctx.strokeStyle = options.color || line.color;
  ctx.lineWidth = Math.max(0.55, (options.width ?? line.width ?? 1) * canvasDpr);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.stroke();
}

function drawLineGroup(lines, projection) {
  ctx.save();
  for (const line of lines) {
    drawProjectedLine(line, projection);
  }
  ctx.restore();
}

function drawTorusSurface(projection) {
  const facets = [];
  const viewNormal = { x: 0, y: 0, z: 0 };

  for (let majorIndex = 0; majorIndex < TORUS_MAJOR_SEGMENTS; majorIndex += 1) {
    const u0 = (majorIndex / TORUS_MAJOR_SEGMENTS) * Math.PI * 2;
    const u1 = ((majorIndex + 1) / TORUS_MAJOR_SEGMENTS) * Math.PI * 2;

    for (let minorIndex = 0; minorIndex < TORUS_MINOR_SEGMENTS; minorIndex += 1) {
      const v0 = (minorIndex / TORUS_MINOR_SEGMENTS) * Math.PI * 2;
      const v1 = ((minorIndex + 1) / TORUS_MINOR_SEGMENTS) * Math.PI * 2;
      const centerU = (u0 + u1) / 2;
      const centerV = (v0 + v1) / 2;
      const normal = torusNormal(centerU, centerV);
      const lightAmount = clamp(
        (normal.x * TORUS_LIGHT.x) + (normal.y * TORUS_LIGHT.y) + (normal.z * TORUS_LIGHT.z),
        -1,
        1
      );
      const projectedCorners = [
        torusPoint(u0, v0),
        torusPoint(u1, v0),
        torusPoint(u1, v1),
        torusPoint(u0, v1)
      ].map((point) => {
        const next = { x: 0, y: 0, z: 0, perspective: 1 };
        projectPoint(point, projection, next);
        return next;
      });
      const depth = projectedCorners.reduce((sum, point) => sum + point.z, 0) / projectedCorners.length;

      rotateVector(normal, projection, viewNormal);

      const rimAmount = Math.pow(1 - Math.abs(viewNormal.z), 1.8);
      const shadeAmount = clamp(0.46 + (((lightAmount + 1) / 2) * 0.3) + (rimAmount * 0.06), 0, 1);
      const color = mixColor(palette.torusDark, palette.torusLight, shadeAmount);
      const alpha = clamp(palette.torusAlpha + (rimAmount * 0.03), 0, 0.48);

      facets.push({
        corners: projectedCorners,
        depth,
        fill: rgbaColor(color, alpha)
      });
    }
  }

  facets.sort((a, b) => a.depth - b.depth);

  ctx.save();
  for (const facet of facets) {
    ctx.beginPath();
    ctx.moveTo(facet.corners[0].x, facet.corners[0].y);
    ctx.lineTo(facet.corners[1].x, facet.corners[1].y);
    ctx.lineTo(facet.corners[2].x, facet.corners[2].y);
    ctx.lineTo(facet.corners[3].x, facet.corners[3].y);
    ctx.closePath();
    ctx.fillStyle = facet.fill;
    ctx.fill();
  }

  drawTorusSilhouette(projection);
  ctx.restore();
}

function drawTorusSilhouette(projection) {
  const pointA = { x: 0, y: 0, z: 0, perspective: 1 };
  const pointB = { x: 0, y: 0, z: 0, perspective: 1 };
  const viewNormal = { x: 0, y: 0, z: 0 };
  const normalCache = [];

  for (let majorIndex = 0; majorIndex <= TORUS_SILHOUETTE_MAJOR_SEGMENTS; majorIndex += 1) {
    normalCache[majorIndex] = [];
    const u = (majorIndex / TORUS_SILHOUETTE_MAJOR_SEGMENTS) * Math.PI * 2;

    for (let minorIndex = 0; minorIndex <= TORUS_SILHOUETTE_MINOR_SEGMENTS; minorIndex += 1) {
      const v = (minorIndex / TORUS_SILHOUETTE_MINOR_SEGMENTS) * Math.PI * 2;
      rotateVector(torusNormal(u, v), projection, viewNormal);
      normalCache[majorIndex][minorIndex] = viewNormal.z;
    }
  }

  ctx.save();
  ctx.globalAlpha = 1;
  ctx.strokeStyle = palette.torusRim;
  ctx.lineWidth = Math.max(0.85, 1.05 * canvasDpr);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();

  for (let majorIndex = 0; majorIndex < TORUS_SILHOUETTE_MAJOR_SEGMENTS; majorIndex += 1) {
    const u0 = (majorIndex / TORUS_SILHOUETTE_MAJOR_SEGMENTS) * Math.PI * 2;
    const u1 = ((majorIndex + 1) / TORUS_SILHOUETTE_MAJOR_SEGMENTS) * Math.PI * 2;

    for (let minorIndex = 0; minorIndex < TORUS_SILHOUETTE_MINOR_SEGMENTS; minorIndex += 1) {
      const v0 = (minorIndex / TORUS_SILHOUETTE_MINOR_SEGMENTS) * Math.PI * 2;
      const v1 = ((minorIndex + 1) / TORUS_SILHOUETTE_MINOR_SEGMENTS) * Math.PI * 2;
      const crossings = [];

      addSilhouetteCrossing(crossings, u0, v0, normalCache[majorIndex][minorIndex], u1, v0, normalCache[majorIndex + 1][minorIndex]);
      addSilhouetteCrossing(crossings, u1, v0, normalCache[majorIndex + 1][minorIndex], u1, v1, normalCache[majorIndex + 1][minorIndex + 1]);
      addSilhouetteCrossing(crossings, u1, v1, normalCache[majorIndex + 1][minorIndex + 1], u0, v1, normalCache[majorIndex][minorIndex + 1]);
      addSilhouetteCrossing(crossings, u0, v1, normalCache[majorIndex][minorIndex + 1], u0, v0, normalCache[majorIndex][minorIndex]);

      for (let index = 0; index + 1 < crossings.length; index += 2) {
        projectPoint(crossings[index], projection, pointA);
        projectPoint(crossings[index + 1], projection, pointB);
        ctx.moveTo(pointA.x, pointA.y);
        ctx.lineTo(pointB.x, pointB.y);
      }
    }
  }

  ctx.stroke();
  ctx.restore();
}

function addSilhouetteCrossing(crossings, u0, v0, value0, u1, v1, value1) {
  if ((value0 < 0 && value1 < 0) || (value0 > 0 && value1 > 0)) {
    return;
  }

  const denominator = value0 - value1;
  if (Math.abs(denominator) < 0.0001) {
    return;
  }

  const amount = clamp(value0 / denominator, 0, 1);
  crossings.push(torusPoint(
    mixNumber(u0, u1, amount),
    mixNumber(v0, v1, amount)
  ));
}

function drawCurveTrace(projection, visibleT) {
  ctx.save();
  drawProjectedLine({ points: geometry.curveUpper }, projection, {
    alpha: 0.18,
    color: palette.cyanGlow,
    visibleT,
    width: 7
  });
  drawProjectedLine({ points: geometry.curveLower }, projection, {
    alpha: 0.12,
    color: palette.cyanGlow,
    visibleT,
    width: 5
  });
  drawProjectedLine({ points: geometry.curveUpper }, projection, {
    alpha: 0.96,
    color: palette.cyan,
    visibleT,
    width: 2.3
  });
  drawProjectedLine({ points: geometry.curveLower }, projection, {
    alpha: 0.68,
    color: palette.cyan,
    visibleT,
    width: 1.7
  });
  ctx.restore();
}

function drawPoints(projection) {
  const projected = drawPoints.projected || { x: 0, y: 0, z: 0, perspective: 1 };
  drawPoints.projected = projected;

  ctx.save();
  ctx.globalAlpha = 0.96;
  ctx.shadowBlur = 0;

  for (const point of geometry.fieldPoints) {
    projectPoint(point, projection, projected);
    const isHovered = point === state.hoveredPoint;
    const radius = Math.max(2.8 * canvasDpr, 4.1 * projected.perspective * canvasDpr)
      + (isHovered ? 1.5 * canvasDpr : 0);

    ctx.fillStyle = palette.pointEdge;
    ctx.beginPath();
    ctx.arc(projected.x, projected.y, radius + (1.65 * canvasDpr), 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = isHovered ? palette.cyan : palette.point;
    ctx.beginPath();
    ctx.arc(projected.x, projected.y, radius, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawOperationOverlay(projection) {
  if (!state.operationOpen || isOperationUnavailable()) {
    return;
  }

  const operation = state.operationResult || getOperationComputation();
  const surfaceSegments = operation.lineSegments?.length
    ? sampleOperationSurfaceSegments(operation.lineSegments, currentPrime())
    : [];
  const reflectionSegments = operation.reflectionSegments?.length
    ? operation.reflectionSegments
    : operation.reflectionSegment?.length > 1
      ? [operation.reflectionSegment]
      : [];
  const reflectionSurfaceSegments = reflectionSegments.length > 0
    ? sampleOperationSurfaceSegments(reflectionSegments, currentPrime())
    : [];

  if (state.showOperationGuide) {
    if (surfaceSegments.length > 0) {
      drawOperationPathSegments(surfaceSegments, projection);
    } else {
      const pathSource = operation.linePoints.length > 1 ? operation.linePoints : operation.pathPoints;
      drawOperationPath(pathSource, projection);
    }

    if (reflectionSurfaceSegments.length > 0) {
      drawOperationPathSegments(reflectionSurfaceSegments, projection, {
        alpha: 0.78,
        color: palette.cyan,
        dash: [2.5, 4.5],
        dashOffset: state.operationPulse * 0.025,
        minWidth: 1,
        width: 1.45
      });
    }
  }

  drawOperationMarkers(operation, projection);
}

function drawOperationPath(points, projection) {
  const mappedPoints = points
    .map((point) => point ? mapFieldPoint(point.x, point.y, currentPrime()) : null)
    .filter(Boolean);

  if (mappedPoints.length < 2) {
    return;
  }

  drawOperationPathSegments([mappedPoints], projection);
}

function drawOperationPathSegments(segments, projection, options = {}) {
  const projected = drawOperationPathSegments.projected || { x: 0, y: 0, z: 0, perspective: 1 };
  const dash = options.dash || [7, 8];
  const alpha = options.alpha ?? 0.78;
  const lineWidth = Math.max(options.minWidth ?? 1.4, (options.width ?? 2) * canvasDpr);
  const dashOffset = (options.dashOffset ?? (-state.operationPulse * 0.045)) * canvasDpr;

  drawOperationPathSegments.projected = projected;

  if (options.gradient ?? !options.color) {
    drawGradientDashedGuideSegments(ctx, segments, {
      alpha,
      lineWidth,
      dash: dash.map((length) => length * canvasDpr),
      dashOffset,
      getDrawPoint: (point) => {
        projectPoint(point, projection, projected);
        return { x: projected.x, y: projected.y };
      }
    });
    return;
  }

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = options.color || palette.gold;
  ctx.lineWidth = lineWidth;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.setLineDash(dash.map((length) => length * canvasDpr));
  ctx.lineDashOffset = dashOffset;
  ctx.beginPath();

  for (const segment of segments) {
    segment.forEach((point, index) => {
      projectPoint(point, projection, projected);
      if (index === 0) {
        ctx.moveTo(projected.x, projected.y);
      } else {
        ctx.lineTo(projected.x, projected.y);
      }
    });
  }

  ctx.stroke();
  ctx.restore();
}

function drawOperationMarkers(operation, projection) {
  const markers = new Map();
  const addMarker = (point, label, color) => {
    if (!point) {
      return;
    }

    const key = affineKey(point);
    const existing = markers.get(key);

    if (existing) {
      existing.label = `${existing.label}/${label}`;
      existing.color = color;
    } else {
      markers.set(key, {
        point,
        label,
        color
      });
    }
  };

  addMarker(operation.p, "P", palette.violet);
  addMarker(operation.q, "Q", palette.magenta);
  addMarker(operation.negativeResult, "-R", palette.cyan);
  addMarker(operation.result, "R", palette.gold);

  for (const marker of markers.values()) {
    drawOperationMarker(marker.point, marker.label, marker.color, projection);
  }
}

function drawOperationMarker(point, label, color, projection) {
  const fieldPoint = fieldPointForAffine(point);
  const projected = drawOperationMarker.projected || { x: 0, y: 0, z: 0, perspective: 1 };

  drawOperationMarker.projected = projected;

  if (!fieldPoint) {
    return;
  }

  projectPoint(fieldPoint, projection, projected);

  ctx.save();
  ctx.font = `${Math.max(11, 12 * canvasDpr)}px Open Sans, sans-serif`;

  const textWidth = ctx.measureText(label).width;
  const radius = Math.max(
    6 * canvasDpr,
    7.5 * projected.perspective * canvasDpr,
    (textWidth / 2) + (4 * canvasDpr)
  );

  ctx.shadowBlur = 18 * canvasDpr;
  ctx.shadowColor = color;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(projected.x, projected.y, radius, 0, Math.PI * 2);
  ctx.fill();

  ctx.shadowBlur = 0;
  ctx.lineWidth = 2 * canvasDpr;
  ctx.strokeStyle = palette.pointEdge;
  ctx.stroke();

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = palette.panel;
  ctx.fillText(label, projected.x, projected.y);
  ctx.restore();
}

export function findNearestRationalPoint(context, x, y, projection, includeHidden = false) {
  syncMainRenderContext(context);
  if (!state.showPoints && !includeHidden) {
    return null;
  }

  const hitRadius = POINT_HIT_RADIUS * canvasDpr;
  const hitRadiusSquared = hitRadius * hitRadius;
  const projected = findNearestRationalPoint.projected || { x: 0, y: 0, z: 0, perspective: 1 };
  let nearest = null;
  let nearestDistanceSquared = hitRadiusSquared;

  findNearestRationalPoint.projected = projected;

  for (const point of geometry.fieldPoints) {
    projectPoint(point, projection, projected);
    const dx = projected.x - x;
    const dy = projected.y - y;
    const distanceSquared = (dx * dx) + (dy * dy);

    if (
      distanceSquared <= nearestDistanceSquared
      && (!nearest || distanceSquared < nearestDistanceSquared || projected.z > nearest.z)
    ) {
      nearest = {
        point,
        x: projected.x,
        y: projected.y,
        z: projected.z
      };
      nearestDistanceSquared = distanceSquared;
    }
  }

  return nearest;
}
