import { OPERATION_POINT_HIT_RADIUS } from "./constants.js";
import {
  affineFromFieldPoint,
  affineKey,
  clamp,
  formatAffinePoint,
  toSubscriptNumber
} from "./math.js";
import { coordinatePeriod } from "./geometry.js";
import { drawGradientDashedGuideSegments } from "./render-utils.js";

let state;
let geometry;
let operationCtx;
let operationCanvas;
let palette;
let operationCanvasWidth = 0;
let operationCanvasHeight = 0;
let operationCanvasDpr = 1;
let currentPrime;
let resizeOperationCanvas;
let isOperationUnavailable;
let getOperationComputation;
let getOperationCanvasMetrics;

function syncOperationRenderContext(context) {
  state = context.state;
  geometry = context.geometry;
  operationCtx = context.operationCtx;
  operationCanvas = context.operationCanvas;
  palette = context.palette;
  operationCanvasWidth = context.operationCanvasWidth;
  operationCanvasHeight = context.operationCanvasHeight;
  operationCanvasDpr = context.operationCanvasDpr;
  currentPrime = context.currentPrime;
  resizeOperationCanvas = context.resizeOperationCanvas;
  isOperationUnavailable = context.isOperationUnavailable;
  getOperationComputation = context.getOperationComputation;
  getOperationCanvasMetrics = context.getOperationCanvasMetrics;
}

function syncOperationCanvasMetrics() {
  const metrics = getOperationCanvasMetrics();
  operationCanvasWidth = metrics.operationCanvasWidth;
  operationCanvasHeight = metrics.operationCanvasHeight;
  operationCanvasDpr = metrics.operationCanvasDpr;
}

function getOperationInsetLayout() {
  const marginX = 28 * operationCanvasDpr;
  const marginTop = 18 * operationCanvasDpr;
  const marginBottom = 30 * operationCanvasDpr;
  const availableWidth = Math.max(1, operationCanvasWidth - (marginX * 2));
  const availableHeight = Math.max(1, operationCanvasHeight - marginTop - marginBottom);
  const size = Math.min(availableWidth, availableHeight);
  const left = marginX + ((availableWidth - size) / 2);
  const top = marginTop + ((availableHeight - size) / 2);
  const denominator = coordinatePeriod(currentPrime());

  return {
    left,
    top,
    width: size,
    height: size,
    right: left + size,
    bottom: top + size,
    cellSize: size / denominator
  };
}

function affineToInset(point, layout) {
  const p = currentPrime();
  const denominator = coordinatePeriod(p);

  return {
    x: layout.left + (point.x / denominator) * layout.width,
    y: layout.bottom - (point.y / denominator) * layout.height
  };
}

export function drawOperationInset(context) {
  syncOperationRenderContext(context);
  if (!resizeOperationCanvas()) {
    return;
  }
  syncOperationCanvasMetrics();

  const layout = getOperationInsetLayout();
  const p = currentPrime();

  operationCtx.clearRect(0, 0, operationCanvasWidth, operationCanvasHeight);
  operationCtx.save();
  operationCtx.fillStyle = palette.panel;
  operationCtx.fillRect(0, 0, operationCanvasWidth, operationCanvasHeight);

  drawOperationInsetGrid(layout, p);

  if (!state.operationOpen) {
    drawOperationInsetPoints(null, layout);
    operationCtx.restore();
    return;
  }

  const operation = state.operationResult || getOperationComputation();

  if (operation.unavailable) {
    drawOperationInsetPoints(null, layout);
    drawOperationInsetMessage(operation.unavailableReason === "empty"
      ? "No rational points"
      : "Group law unavailable on singular curve");
    operationCtx.restore();
    return;
  }

  drawOperationInsetLine(operation, layout);
  drawOperationInsetPoints(operation, layout);
  operationCtx.restore();
}

function drawOperationInsetGrid(layout, p) {
  const majorStep = p <= 13 ? 1 : Math.max(1, Math.ceil((p - 1) / 8));
  const minorAlpha = clamp(28 / p, 0.28, 0.9);
  const minorWidth = clamp(layout.cellSize * 0.16, 0.35 * operationCanvasDpr, 0.75 * operationCanvasDpr);

  operationCtx.save();
  operationCtx.strokeStyle = palette.grid;
  operationCtx.globalAlpha = minorAlpha;
  operationCtx.lineWidth = minorWidth;
  operationCtx.beginPath();

  for (let value = 0; value < p; value += 1) {
    const point = affineToInset({ x: value, y: value }, layout);
    operationCtx.moveTo(point.x, layout.top);
    operationCtx.lineTo(point.x, layout.bottom);
    operationCtx.moveTo(layout.left, point.y);
    operationCtx.lineTo(layout.right, point.y);
  }

  operationCtx.stroke();

  if (majorStep > 1) {
    operationCtx.globalAlpha = 0.85;
    operationCtx.lineWidth = Math.max(0.8, operationCanvasDpr);
    operationCtx.beginPath();

    for (let value = 0; value < p; value += majorStep) {
      const point = affineToInset({ x: value, y: value }, layout);
      operationCtx.moveTo(point.x, layout.top);
      operationCtx.lineTo(point.x, layout.bottom);
      operationCtx.moveTo(layout.left, point.y);
      operationCtx.lineTo(layout.right, point.y);
    }

    operationCtx.stroke();
  }

  operationCtx.globalAlpha = 1;
  operationCtx.strokeStyle = palette.border;
  operationCtx.lineWidth = Math.max(1, operationCanvasDpr);
  operationCtx.strokeRect(layout.left, layout.top, layout.width, layout.height);

  drawOperationInsetAxes(layout, p);
  operationCtx.restore();
}

function getOperationAxisTicks(p, layout) {
  const targetTicks = clamp(Math.floor(layout.width / (42 * operationCanvasDpr)), 4, 8);

  if (p <= 7) {
    return Array.from({ length: p }, (_, value) => value);
  }

  const rawStep = p / targetTicks;
  const magnitude = 10 ** Math.floor(Math.log10(rawStep));
  const step = [1, 2, 5, 10].find((multiple) => rawStep <= multiple * magnitude) * magnitude;
  const ticks = [];

  for (let value = 0; value < p; value += step) {
    if (value === 0 || value <= p - (step * 0.6)) {
      ticks.push(value);
    }
  }

  return ticks;
}

function drawOperationInsetAxes(layout, p) {
  const ticks = getOperationAxisTicks(p, layout);
  const tickLength = 4 * operationCanvasDpr;
  const labelOffset = 8 * operationCanvasDpr;
  const axisExtension = 14 * operationCanvasDpr;
  const arrowSize = 6 * operationCanvasDpr;
  const xAxisEnd = Math.min(operationCanvasWidth - (10 * operationCanvasDpr), layout.right + axisExtension);
  const yAxisEnd = Math.max(8 * operationCanvasDpr, layout.top - axisExtension);

  operationCtx.save();
  operationCtx.strokeStyle = palette.heading;
  operationCtx.fillStyle = palette.heading;
  operationCtx.globalAlpha = 0.92;
  operationCtx.lineWidth = Math.max(1.25 * operationCanvasDpr, 1.25);
  operationCtx.lineCap = "round";
  operationCtx.lineJoin = "round";

  operationCtx.beginPath();
  operationCtx.moveTo(layout.left, layout.bottom);
  operationCtx.lineTo(xAxisEnd, layout.bottom);
  operationCtx.moveTo(layout.left, layout.bottom);
  operationCtx.lineTo(layout.left, yAxisEnd);
  operationCtx.stroke();

  operationCtx.beginPath();
  operationCtx.moveTo(xAxisEnd, layout.bottom);
  operationCtx.lineTo(xAxisEnd - arrowSize, layout.bottom - arrowSize);
  operationCtx.lineTo(xAxisEnd - arrowSize, layout.bottom + arrowSize);
  operationCtx.closePath();
  operationCtx.fill();

  operationCtx.beginPath();
  operationCtx.moveTo(layout.left, yAxisEnd);
  operationCtx.lineTo(layout.left - arrowSize, yAxisEnd + arrowSize);
  operationCtx.lineTo(layout.left + arrowSize, yAxisEnd + arrowSize);
  operationCtx.closePath();
  operationCtx.fill();

  operationCtx.font = `italic ${12 * operationCanvasDpr}px Georgia, 'Times New Roman', serif`;
  operationCtx.textAlign = "center";
  operationCtx.textBaseline = "top";

  for (const value of ticks) {
    const projected = affineToInset({ x: value, y: value }, layout);

    operationCtx.beginPath();
    operationCtx.moveTo(projected.x, layout.bottom - tickLength);
    operationCtx.lineTo(projected.x, layout.bottom + tickLength);
    operationCtx.stroke();
    operationCtx.fillText(String(value), projected.x, layout.bottom + labelOffset);
  }

  operationCtx.fillText("p", xAxisEnd, layout.bottom + labelOffset);
  operationCtx.textAlign = "right";
  operationCtx.textBaseline = "middle";

  for (const value of ticks) {
    const projected = affineToInset({ x: value, y: value }, layout);

    operationCtx.beginPath();
    operationCtx.moveTo(layout.left - tickLength, projected.y);
    operationCtx.lineTo(layout.left + tickLength, projected.y);
    operationCtx.stroke();
    operationCtx.fillText(String(value), layout.left - labelOffset, projected.y);
  }

  operationCtx.restore();
}

function operationTutorialState() {
  if (!state.operationTutorialActive) {
    return null;
  }

  return {
    substep: Math.max(0, Math.floor(state.operationTutorialSubstep || 0)),
    progress: clamp(Number(state.operationTutorialProgress) || 0, 0, 1)
  };
}

function affineSegmentLength(segment) {
  let length = 0;

  for (let index = 1; index < segment.length; index += 1) {
    const previous = segment[index - 1];
    const point = segment[index];
    const dx = point.x - previous.x;
    const dy = point.y - previous.y;
    length += Math.hypot(dx, dy);
  }

  return length;
}

function revealSegment(segment, availableLength) {
  if (availableLength <= 0 || !segment?.length) {
    return [];
  }

  const revealed = [segment[0]];
  let remaining = availableLength;

  for (let index = 1; index < segment.length; index += 1) {
    const previous = segment[index - 1];
    const point = segment[index];
    const dx = point.x - previous.x;
    const dy = point.y - previous.y;
    const length = Math.hypot(dx, dy);

    if (length <= remaining) {
      revealed.push(point);
      remaining -= length;
      continue;
    }

    if (length > 0) {
      const amount = remaining / length;
      revealed.push({
        x: previous.x + (dx * amount),
        y: previous.y + (dy * amount)
      });
    }
    break;
  }

  return revealed.length > 1 ? revealed : [];
}

function revealSegments(segments, progress) {
  const totalLength = segments.reduce((sum, segment) => sum + affineSegmentLength(segment), 0);
  let remaining = totalLength * clamp(progress, 0, 1);
  const revealed = [];

  for (const segment of segments) {
    const length = affineSegmentLength(segment);
    const next = revealSegment(segment, remaining);

    if (next.length > 1) {
      revealed.push(next);
    }

    remaining -= length;
    if (remaining <= 0) {
      break;
    }
  }

  return revealed;
}

function drawOperationInsetLine(operation, layout) {
  const lineSegments = operation.lineSegments?.length
    ? operation.lineSegments
    : [operation.linePoints?.length > 1 ? operation.linePoints : operation.pathPoints].filter((segment) => segment?.length > 1);
  const reflectionSegments = operation.reflectionSegments?.length
    ? operation.reflectionSegments
    : operation.reflectionSegment?.length > 1
      ? [operation.reflectionSegment]
      : [];

  if (lineSegments.length === 0 && reflectionSegments.length === 0) {
    return;
  }

  const tutorial = operationTutorialState();
  const visibleLineSegments = tutorial
    ? tutorial.substep >= 1
      ? revealSegments(lineSegments, tutorial.substep === 1 ? tutorial.progress : 1)
      : []
    : lineSegments;
  const visibleReflectionSegments = tutorial
    ? tutorial.substep >= 3
      ? revealSegments(reflectionSegments, tutorial.substep === 3 ? tutorial.progress : 1)
      : []
    : reflectionSegments;

  const drawSegments = (segments) => {
    operationCtx.beginPath();

    for (const segment of segments) {
      segment.forEach((point, index) => {
        const projected = affineToInset(point, layout);

        if (index === 0) {
          operationCtx.moveTo(projected.x, projected.y);
        } else {
          operationCtx.lineTo(projected.x, projected.y);
        }
      });
    }

    operationCtx.stroke();
  };

  operationCtx.save();

  if (visibleLineSegments.length > 0) {
    drawGradientDashedGuideSegments(operationCtx, visibleLineSegments, {
      alpha: 0.9,
      lineWidth: Math.max(1.4, 2 * operationCanvasDpr),
      dash: [6 * operationCanvasDpr, 6 * operationCanvasDpr],
      dashOffset: -state.operationPulse * 0.035 * operationCanvasDpr,
      getDrawPoint: (point) => affineToInset(point, layout)
    });
  }

  if (visibleReflectionSegments.length > 0) {
    operationCtx.strokeStyle = palette.cyan;
    operationCtx.globalAlpha = 0.78;
    operationCtx.lineWidth = Math.max(1, 1.45 * operationCanvasDpr);
    operationCtx.lineCap = "round";
    operationCtx.lineJoin = "round";
    operationCtx.setLineDash([2.5 * operationCanvasDpr, 4.5 * operationCanvasDpr]);
    operationCtx.lineDashOffset = state.operationPulse * 0.025 * operationCanvasDpr;
    drawSegments(visibleReflectionSegments);
  }

  operationCtx.restore();
}

function drawOperationInsetPoints(operation, layout) {
  const highlights = new Map();
  const hoveredAffine = state.hoveredPoint ? affineFromFieldPoint(state.hoveredPoint) : null;
  const hoveredKey = hoveredAffine ? affineKey(hoveredAffine) : null;
  const tutorial = operationTutorialState();
  const addHighlight = (point, label, color) => {
    if (!point) {
      return;
    }

    const key = affineKey(point);
    const existing = highlights.get(key);

    if (existing) {
      existing.label = `${existing.label}/${label}`;
      existing.color = color;
    } else {
      highlights.set(key, { point, label, color });
    }
  };

  if (operation) {
    addHighlight(operation.p, "P", palette.violet);
    addHighlight(operation.q, "Q", palette.magenta);
    if (!tutorial || tutorial.substep >= 2) {
      addHighlight(operation.negativeResult, "-R", palette.cyan);
    }
    if (!tutorial || tutorial.substep >= 4) {
      addHighlight(operation.result, "R", palette.gold);
    }
  }

  operationCtx.save();

  for (const point of geometry.fieldPoints) {
    const affine = affineFromFieldPoint(point);
    const key = affineKey(affine);
    const isHighlighted = highlights.has(key);
    const isHovered = key === hoveredKey;

    if (isHighlighted) {
      continue;
    }

    const projected = affineToInset(affine, layout);
    const radius = clamp(
      layout.cellSize * (isHovered ? 0.58 : 0.26),
      isHovered ? 4.6 * operationCanvasDpr : 1.55 * operationCanvasDpr,
      isHovered ? 8.2 * operationCanvasDpr : 3.45 * operationCanvasDpr
    );

    if (isHovered) {
      drawOperationInsetPointHoverHalo(projected, radius, palette.cyan);
    }

    drawOperationInsetPointClearance(projected, radius);
    operationCtx.fillStyle = isHovered ? palette.cyan : palette.point;
    operationCtx.globalAlpha = isHovered ? 1 : 0.9;
    operationCtx.beginPath();
    operationCtx.arc(projected.x, projected.y, radius, 0, Math.PI * 2);
    operationCtx.fill();
    operationCtx.globalAlpha = isHovered ? 1 : 0.95;
    operationCtx.lineWidth = (isHovered ? 2.8 : 1.25) * operationCanvasDpr;
    operationCtx.strokeStyle = palette.pointEdge;
    operationCtx.stroke();
  }

  for (const highlight of highlights.values()) {
    const projected = affineToInset(highlight.point, layout);
    const isHovered = affineKey(highlight.point) === hoveredKey;
    const radius = clamp(
      layout.cellSize * (isHovered ? 0.58 : 0.36),
      4.2 * operationCanvasDpr,
      isHovered ? 9.2 * operationCanvasDpr : 6.1 * operationCanvasDpr
    );
    const labelOffset = 7 * operationCanvasDpr;
    const shouldLabelBelow = projected.y - labelOffset - (12 * operationCanvasDpr) < layout.top;

    if (isHovered) {
      drawOperationInsetPointHoverHalo(projected, radius, highlight.color);
    }

    drawOperationInsetPointClearance(projected, radius);
    operationCtx.fillStyle = highlight.color;
    operationCtx.globalAlpha = 1;
    operationCtx.beginPath();
    operationCtx.arc(projected.x, projected.y, radius, 0, Math.PI * 2);
    operationCtx.fill();
    operationCtx.lineWidth = 1.8 * operationCanvasDpr;
    operationCtx.strokeStyle = palette.pointEdge;
    operationCtx.stroke();
    operationCtx.fillStyle = palette.heading;
    operationCtx.font = `${11 * operationCanvasDpr}px Open Sans, sans-serif`;
    operationCtx.textAlign = "center";
    operationCtx.textBaseline = shouldLabelBelow ? "top" : "bottom";
    operationCtx.fillText(
      highlight.label,
      projected.x,
      projected.y + (shouldLabelBelow ? labelOffset : -labelOffset)
    );
  }

  if (hoveredAffine) {
    drawOperationInsetHoverLabel(hoveredAffine, layout);
  }

  operationCtx.restore();
}

function drawOperationInsetPointClearance(projected, radius) {
  operationCtx.save();
  operationCtx.globalAlpha = 0.94;
  operationCtx.fillStyle = palette.panel;
  operationCtx.beginPath();
  operationCtx.arc(
    projected.x,
    projected.y,
    radius + (2.2 * operationCanvasDpr),
    0,
    Math.PI * 2
  );
  operationCtx.fill();
  operationCtx.restore();
}

function drawOperationInsetPointHoverHalo(projected, radius, color) {
  operationCtx.save();
  operationCtx.globalAlpha = 0.22;
  operationCtx.fillStyle = color;
  operationCtx.beginPath();
  operationCtx.arc(
    projected.x,
    projected.y,
    radius + (7 * operationCanvasDpr),
    0,
    Math.PI * 2
  );
  operationCtx.fill();

  operationCtx.globalAlpha = 0.84;
  operationCtx.lineWidth = 1.5 * operationCanvasDpr;
  operationCtx.strokeStyle = color;
  operationCtx.beginPath();
  operationCtx.arc(
    projected.x,
    projected.y,
    radius + (3.4 * operationCanvasDpr),
    0,
    Math.PI * 2
  );
  operationCtx.stroke();
  operationCtx.restore();
}

function drawRoundedRectPath(context, x, y, width, height, radius) {
  const nextRadius = Math.min(radius, width / 2, height / 2);

  context.beginPath();
  context.moveTo(x + nextRadius, y);
  context.lineTo(x + width - nextRadius, y);
  context.quadraticCurveTo(x + width, y, x + width, y + nextRadius);
  context.lineTo(x + width, y + height - nextRadius);
  context.quadraticCurveTo(x + width, y + height, x + width - nextRadius, y + height);
  context.lineTo(x + nextRadius, y + height);
  context.quadraticCurveTo(x, y + height, x, y + height - nextRadius);
  context.lineTo(x, y + nextRadius);
  context.quadraticCurveTo(x, y, x + nextRadius, y);
  context.closePath();
}

function drawOperationInsetHoverLabel(point, layout) {
  const projected = affineToInset(point, layout);
  const title = "Rational point";
  const coordinates = `${formatAffinePoint(point)} in F${toSubscriptNumber(currentPrime())}`;
  const paddingX = 9 * operationCanvasDpr;
  const paddingY = 7 * operationCanvasDpr;
  const gap = 3 * operationCanvasDpr;
  const margin = 8 * operationCanvasDpr;
  const offset = 13 * operationCanvasDpr;
  const radius = 7 * operationCanvasDpr;

  operationCtx.save();
  operationCtx.font = `${10 * operationCanvasDpr}px Open Sans, sans-serif`;
  const titleWidth = operationCtx.measureText(title).width;
  operationCtx.font = `800 ${13 * operationCanvasDpr}px Open Sans, sans-serif`;
  const coordinatesWidth = operationCtx.measureText(coordinates).width;

  const width = Math.max(titleWidth, coordinatesWidth) + (paddingX * 2);
  const height = (10 * operationCanvasDpr) + (13 * operationCanvasDpr) + gap + (paddingY * 2);
  let left = projected.x + offset;
  let top = projected.y - height - offset;

  if (left + width > operationCanvasWidth - margin) {
    left = projected.x - width - offset;
  }

  if (top < margin) {
    top = projected.y + offset;
  }

  left = clamp(left, margin, Math.max(margin, operationCanvasWidth - width - margin));
  top = clamp(top, margin, Math.max(margin, operationCanvasHeight - height - margin));

  operationCtx.shadowBlur = 18 * operationCanvasDpr;
  operationCtx.shadowColor = palette.shadow;
  operationCtx.fillStyle = palette.panel;
  drawRoundedRectPath(operationCtx, left, top, width, height, radius);
  operationCtx.fill();

  operationCtx.shadowBlur = 0;
  operationCtx.lineWidth = Math.max(1, operationCanvasDpr);
  operationCtx.strokeStyle = palette.border;
  operationCtx.stroke();

  operationCtx.fillStyle = palette.muted;
  operationCtx.font = `${10 * operationCanvasDpr}px Open Sans, sans-serif`;
  operationCtx.textAlign = "left";
  operationCtx.textBaseline = "top";
  operationCtx.fillText(title, left + paddingX, top + paddingY);

  operationCtx.fillStyle = palette.heading;
  operationCtx.font = `800 ${13 * operationCanvasDpr}px Open Sans, sans-serif`;
  operationCtx.fillText(coordinates, left + paddingX, top + paddingY + (10 * operationCanvasDpr) + gap);
  operationCtx.restore();
}

function drawOperationInsetMessage(message) {
  operationCtx.save();
  operationCtx.fillStyle = palette.muted;
  operationCtx.font = `${13 * operationCanvasDpr}px Open Sans, sans-serif`;
  operationCtx.textAlign = "center";
  operationCtx.textBaseline = "middle";
  operationCtx.fillText(message, operationCanvasWidth / 2, operationCanvasHeight / 2);
  operationCtx.restore();
}

export function findNearestOperationInsetPoint(context, clientX, clientY) {
  syncOperationRenderContext(context);
  if (isOperationUnavailable() || !resizeOperationCanvas()) {
    return null;
  }
  syncOperationCanvasMetrics();

  const rect = operationCanvas.getBoundingClientRect();
  const x = (clientX - rect.left) * operationCanvasDpr;
  const y = (clientY - rect.top) * operationCanvasDpr;
  const layout = getOperationInsetLayout();
  const hitRadius = OPERATION_POINT_HIT_RADIUS * operationCanvasDpr;
  const hitRadiusSquared = hitRadius * hitRadius;
  let nearest = null;
  let nearestDistanceSquared = hitRadiusSquared;

  for (const point of geometry.fieldPoints) {
    const projected = affineToInset(affineFromFieldPoint(point), layout);
    const dx = projected.x - x;
    const dy = projected.y - y;
    const distanceSquared = (dx * dx) + (dy * dy);

    if (distanceSquared <= nearestDistanceSquared) {
      nearest = {
        point,
        x: projected.x,
        y: projected.y
      };
      nearestDistanceSquared = distanceSquared;
    }
  }

  return nearest;
}
