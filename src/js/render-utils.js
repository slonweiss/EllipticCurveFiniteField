import { OPERATION_GUIDE_RAINBOW } from "./constants.js";
import {
  mixColor,
  mixNumber,
  pointDistance,
  positiveRemainder,
  rgbColor
} from "./math.js";

export function operationGuideColorAt(amount) {
  const colorCount = OPERATION_GUIDE_RAINBOW.length;
  const scaled = Math.max(0, Math.min(1, amount)) * colorCount;
  const index = Math.floor(scaled);
  const color = mixColor(
    OPERATION_GUIDE_RAINBOW[index % colorCount],
    OPERATION_GUIDE_RAINBOW[(index + 1) % colorCount],
    scaled - index
  );

  return rgbColor(color);
}

export function operationGuideSourcePoint(point) {
  if (!point) {
    return null;
  }

  const x = Number.isFinite(point.fieldX) ? point.fieldX : point.x;
  const y = Number.isFinite(point.fieldY) ? point.fieldY : point.y;

  return Number.isFinite(x) && Number.isFinite(y) ? { x, y } : null;
}

export function buildOperationGuideMetrics(segments, getDrawPoint) {
  const measuredSegments = [];
  let sourceDistance = 0;

  for (const segment of segments || []) {
    const points = [];
    let previousSource = null;
    let previousDraw = null;
    let displayDistance = 0;

    for (const point of segment || []) {
      const source = operationGuideSourcePoint(point);

      if (!source) {
        continue;
      }

      const draw = getDrawPoint(point);

      if (!draw || !Number.isFinite(draw.x) || !Number.isFinite(draw.y)) {
        continue;
      }

      if (previousSource) {
        sourceDistance += pointDistance(previousSource, source);
      }

      if (previousDraw) {
        displayDistance += pointDistance(previousDraw, draw);
      }

      points.push({
        x: draw.x,
        y: draw.y,
        sourceDistance,
        displayDistance
      });

      previousSource = source;
      previousDraw = draw;
    }

    if (points.length > 1 && displayDistance > 0) {
      measuredSegments.push(points);
    }
  }

  return {
    segments: measuredSegments,
    totalSourceDistance: sourceDistance
  };
}

export function interpolateGuidePoint(points, distance) {
  if (distance <= 0) {
    return points[0];
  }

  const last = points[points.length - 1];
  if (distance >= last.displayDistance) {
    return last;
  }

  for (let index = 0; index < points.length - 1; index += 1) {
    const start = points[index];
    const end = points[index + 1];

    if (distance < start.displayDistance || distance > end.displayDistance) {
      continue;
    }

    const span = end.displayDistance - start.displayDistance;
    const amount = span <= 0 ? 0 : (distance - start.displayDistance) / span;

    return {
      x: mixNumber(start.x, end.x, amount),
      y: mixNumber(start.y, end.y, amount),
      sourceDistance: mixNumber(start.sourceDistance, end.sourceDistance, amount),
      displayDistance: distance
    };
  }

  return last;
}

export function guideColorAmount(point, totalSourceDistance) {
  return totalSourceDistance > 0 ? point.sourceDistance / totalSourceDistance : 0;
}

export function drawGradientGuideChunk(context, points, startDistance, endDistance, totalSourceDistance) {
  const start = interpolateGuidePoint(points, startDistance);
  const end = interpolateGuidePoint(points, endDistance);
  const chunkPoints = [start];

  for (const point of points) {
    if (point.displayDistance > startDistance && point.displayDistance < endDistance) {
      chunkPoints.push(point);
    }
  }

  chunkPoints.push(end);

  if (pointDistance(start, end) <= 0.001) {
    return;
  }

  const gradient = context.createLinearGradient(start.x, start.y, end.x, end.y);
  gradient.addColorStop(0, operationGuideColorAt(guideColorAmount(start, totalSourceDistance)));
  gradient.addColorStop(1, operationGuideColorAt(guideColorAmount(end, totalSourceDistance)));

  context.strokeStyle = gradient;
  context.beginPath();
  context.moveTo(chunkPoints[0].x, chunkPoints[0].y);

  for (let index = 1; index < chunkPoints.length; index += 1) {
    context.lineTo(chunkPoints[index].x, chunkPoints[index].y);
  }

  context.stroke();
}

export function drawGradientDashedGuideSegments(context, segments, options) {
  const dashLength = Math.max(0.001, options.dash[0]);
  const gapLength = Math.max(0, options.dash[1] ?? options.dash[0]);
  const cycleLength = dashLength + gapLength;
  const metrics = buildOperationGuideMetrics(segments, options.getDrawPoint);

  if (metrics.segments.length === 0 || cycleLength <= 0) {
    return;
  }

  context.save();
  context.globalAlpha = options.alpha ?? 1;
  context.lineWidth = options.lineWidth;
  context.lineCap = "round";
  context.lineJoin = "round";

  let dashDistance = 0;

  for (const points of metrics.segments) {
    const segmentLength = points[points.length - 1].displayDistance;
    let cursor = 0;

    while (cursor < segmentLength) {
      const patternPosition = positiveRemainder(dashDistance + cursor + options.dashOffset, cycleLength);
      const isDash = patternPosition < dashLength;
      const boundary = isDash ? dashLength : cycleLength;
      const step = Math.min(segmentLength - cursor, boundary - patternPosition);
      const nextCursor = cursor + Math.max(step, 0.001);

      if (isDash) {
        drawGradientGuideChunk(context, points, cursor, nextCursor, metrics.totalSourceDistance);
      }

      cursor = nextCursor;
    }

    dashDistance += segmentLength;
  }

  context.restore();
}
