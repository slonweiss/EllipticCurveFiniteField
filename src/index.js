import {
  CURVE_TYPES,
  DEFAULT_PITCH,
  DEFAULT_YAW,
  DEFAULT_ZOOM,
  DIVIDER_KEYBOARD_STEP,
  MAX_CONTROLS_WIDTH,
  MAX_PITCH,
  MAX_ZOOM,
  MIN_CONTROLS_WIDTH,
  MIN_PITCH,
  MIN_STAGE_WIDTH,
  MIN_ZOOM,
  OPERATION_MODES,
  ZOOM_STEP,
  primes
} from "./js/constants.js";
import {
  affineFromFieldPoint,
  clamp,
  formatAffinePoint,
  toSubscriptNumber
} from "./js/math.js";
import {
  computeGeometry,
  normalizeCurveParameters,
  primeForIndex
} from "./js/geometry.js";
import {
  fieldPointForAffine as lookupFieldPointForAffine,
  findDefaultOperationPair as getDefaultOperationPair,
  getOperationComputation as computeOperationComputation,
  isOperationUnavailable as operationIsUnavailable,
  operationUnavailableReason as getOperationUnavailableReason
} from "./js/operation-model.js";
import {
  createProjection as createMainProjection,
  drawMainScene,
  findNearestRationalPoint as findNearestMainRationalPoint,
  projectPoint as projectMainPoint
} from "./js/render-main.js";
import {
  drawOperationInset as renderOperationInset,
  findNearestOperationInsetPoint as findNearestOperationInsetPointInRenderer
} from "./js/render-operation.js";
import {
  LEARNING_ENTRIES,
  LEARNING_REFERENCES,
  LEARNING_TOUR_ID,
  LEARNING_TOUR_STEPS,
  LEARNING_TOUR_VERSION,
  OPERATION_TUTORIAL_SUBSTEPS,
  learningEntryById
} from "./js/learning-content.js";
import {
  appendInlineMath,
  formatInlineMathText
} from "./js/inline-math.js";
import { renderEccVisualizationMarkup } from "./markup.js";

export function mountEccVisualization(container, options = {}) {
  if (!container || typeof container.replaceChildren !== "function" || !container.ownerDocument?.defaultView) {
    throw new TypeError("mountEccVisualization requires a browser DOM container.");
  }

  const document = container.ownerDocument;
  const window = document.defaultView;
  const originalChildren = Array.from(container.childNodes);
  const originalAriaBusy = container.getAttribute("aria-busy");
  const root = document.createElement("div");
  const storageKeyPrefix = typeof options.storageKeyPrefix === "string" ? options.storageKeyPrefix : "";
  const analytics = typeof options.analytics === "function" ? options.analytics : null;
  const cleanupCallbacks = [];
  let destroyed = false;

  root.className = "curve-page";
  root.innerHTML = renderEccVisualizationMarkup();
  container.replaceChildren(root);

  function listen(target, type, listener, listenerOptions) {
    if (!target?.addEventListener) {
      return;
    }

    target.addEventListener(type, listener, listenerOptions);
    cleanupCallbacks.push(() => target.removeEventListener(type, listener, listenerOptions));
  }

  function scopedQuery(selector) {
    return root.querySelector(selector);
  }

  function scopedQueryAll(selector) {
    return Array.from(root.querySelectorAll(selector));
  }

  function scopedId(id) {
    return root.querySelector(`#${id}`);
  }

const STORAGE_KEY = `${storageKeyPrefix}eccVisualizationConfig`;
const STORAGE_VERSION = 1;
const TUTORIAL_PROGRESS_KEY = `${storageKeyPrefix}eccLearningTutorialProgress`;
const OPERATION_TUTORIAL_ANIMATION_MS = 1100;

function createDefaultState() {
  return {
    curveType: "weierstrass",
    primeIndex: 7,
    a: 1,
    b: 1,
    wraps: 4,
    speed: 1,
    showTorusSurface: true,
    showPoints: true,
    showLattice: true,
    showTrace: true,
    showXZeroCycle: true,
    showYZeroCycle: true,
    showOperationGuide: true,
    playing: false,
    progress: 0,
    yaw: DEFAULT_YAW,
    pitch: DEFAULT_PITCH,
    zoom: DEFAULT_ZOOM,
    dragging: false,
    dragX: 0,
    dragY: 0,
    pointerX: null,
    pointerY: null,
    hoveredPoint: null,
    hoverSource: null,
    hoverX: 0,
    hoverY: 0,
    operationOpen: true,
    operationMode: "add",
    operationScalar: 5,
    operationSelectTarget: "p",
    operationP: null,
    operationQ: null,
    operationResult: null,
    operationPulse: 0,
    operationTutorialActive: false,
    operationTutorialSubstep: 0,
    operationTutorialProgress: 1,
    lastTime: null
  };
}

const state = createDefaultState();

const geometry = {
  a: 1,
  b: 1,
  fieldPoints: [],
  pointMap: new Map(),
  curveUpper: [],
  curveLower: [],
  latticeLines: [],
  axisLines: [],
  groupOrder: 0,
  pointCount: 0,
  discriminant: 0
};

const els = {
  page: root,
  workbench: scopedQuery(".curve-workbench"),
  titleRow: scopedQuery(".curve-title-row"),
  controls: scopedQuery(".curve-controls"),
  layoutDivider: scopedId("curve-layout-divider"),
  canvas: scopedId("curve-canvas"),
  legend: scopedQuery(".curve-legend"),
  play: scopedId("curve-play"),
  playbackControls: scopedId("curve-playback-controls"),
  playbackSettings: scopedQueryAll(".curve-stage-setting"),
  equationDropdown: scopedQuery(".equation-dropdown"),
  equation: scopedId("curve-equation"),
  curveTypeFormat: scopedId("curve-type-format"),
  primeControl: scopedId("prime-control"),
  primeValue: scopedId("prime-value"),
  aControl: scopedId("a-control"),
  aControlLabel: scopedId("a-control-label"),
  aValue: scopedId("a-value"),
  bControl: scopedId("b-control"),
  bControlLabel: scopedId("b-control-label"),
  bValue: scopedId("b-value"),
  curveTypeControls: scopedQueryAll("input[name='curve-type']"),
  wrapControl: scopedId("wrap-control"),
  wrapValue: scopedId("wrap-value"),
  speedControl: scopedId("speed-control"),
  speedValue: scopedId("speed-value"),
  torusSurfaceToggle: scopedId("torus-surface-toggle"),
  pointsToggle: scopedId("points-toggle"),
  latticeToggle: scopedId("lattice-toggle"),
  traceToggle: scopedId("trace-toggle"),
  xZeroCycleToggle: scopedId("x-zero-cycle-toggle"),
  yZeroCycleToggle: scopedId("y-zero-cycle-toggle"),
  operationGuideToggle: scopedId("operation-guide-toggle"),
  pointCountLabel: scopedId("point-count-label"),
  pointCount: scopedId("point-count"),
  curveCheckLabel: scopedId("curve-check-label"),
  discriminant: scopedId("discriminant-status"),
  learningToggle: scopedId("learning-toggle"),
  resetView: scopedId("reset-view"),
  pointTooltip: scopedId("point-tooltip"),
  pointTooltipCoordinates: scopedId("point-tooltip-coordinates"),
  pointTooltipField: scopedId("point-tooltip-field"),
  operationPanel: scopedId("operation-panel"),
  operationToggle: scopedId("operation-toggle"),
  operationTitle: scopedId("operation-title"),
  operationStatus: scopedId("operation-status"),
  operationTabs: scopedQueryAll("[data-operation-mode]"),
  scalarControl: scopedId("scalar-control"),
  scalarValue: scopedId("scalar-value"),
  scalarGroup: scopedQuery(".scalar-control"),
  selectPointP: scopedId("select-point-p"),
  selectPointQ: scopedId("select-point-q"),
  operationCanvas: scopedId("operation-canvas"),
  operationFormula: scopedId("operation-formula"),
  operationPointP: scopedId("operation-point-p"),
  operationPointQ: scopedId("operation-point-q"),
  operationLambda: scopedId("operation-lambda"),
  operationResult: scopedId("operation-result")
};

const ctx = els.canvas.getContext("2d", { alpha: true });
const operationCtx = els.operationCanvas.getContext("2d", { alpha: true });
let canvasWidth = 0;
let canvasHeight = 0;
let canvasDpr = 1;
let operationCanvasWidth = 0;
let operationCanvasHeight = 0;
let operationCanvasDpr = 1;
let frameId = null;
let layoutFrameId = null;
let controlsResizeObserver = null;
let themeMutationObserver = null;
let layoutDividerPointerId = null;
let palette = getPalette();
let curveChangeAnalyticsTimer = null;

const reducedMotionQuery = window.matchMedia?.("(prefers-reduced-motion: reduce)") || null;
const learningState = {
  enabled: false,
  activeEntryId: null,
  activeAnchor: null,
  markers: new Map(),
  popover: null,
  dock: null,
  spotlight: null,
  spotlightBox: null,
  tourActive: false,
  tourStepIndex: 0,
  operationSubstep: 0,
  operationAnimationStart: null,
  progressSnapshot: null,
  previousFocus: null
};

function getPalette() {
  const styles = window.getComputedStyle(document.documentElement);
  const getThemeValue = (siteName, packageName, fallback) => (
    styles.getPropertyValue(siteName).trim()
    || styles.getPropertyValue(packageName).trim()
    || fallback
  );
  const theme = document.documentElement.dataset.theme || "light";

  return {
    theme,
    heading: getThemeValue("--site-heading", "--ecc-site-heading", theme === "dark" ? "#ffffff" : "#121a2a"),
    muted: getThemeValue("--site-muted", "--ecc-site-muted", theme === "dark" ? "#b7c0cc" : "#536176"),
    border: getThemeValue("--site-border", "--ecc-site-border", theme === "dark" ? "rgba(255,255,255,.12)" : "rgba(18,31,49,.16)"),
    panel: getThemeValue("--site-panel", "--ecc-site-panel", theme === "dark" ? "#050608" : "#ffffff"),
    link: getThemeValue("--site-link", "--ecc-site-link", theme === "dark" ? "#99e4ff" : "#165ec9"),
    green: getThemeValue("--green", "--ecc-green", theme === "dark" ? "#7be0b1" : "#147a57"),
    cyan: theme === "dark" ? "#2dd4ff" : "#006fbf",
    cyanGlow: theme === "dark" ? "rgba(45, 212, 255, 0.34)" : "rgba(0, 111, 191, 0.22)",
    magenta: theme === "dark" ? "#f472ff" : "#a640bc",
    red: theme === "dark" ? "#ff5f72" : "#d33b4f",
    gold: theme === "dark" ? "#ffd166" : "#b56b00",
    violet: theme === "dark" ? "#b9a4ff" : "#6f55c8",
    grid: theme === "dark" ? "rgba(255, 255, 255, 0.14)" : "rgba(18, 31, 49, 0.16)",
    torusDark: theme === "dark"
      ? { r: 66, g: 82, b: 96 }
      : { r: 190, g: 204, b: 220 },
    torusLight: theme === "dark"
      ? { r: 108, g: 132, b: 148 }
      : { r: 236, g: 242, b: 248 },
    torusAlpha: theme === "dark" ? 0.23 : 0.34,
    torusRim: theme === "dark" ? "rgba(204, 232, 255, 0.2)" : "rgba(33, 56, 86, 0.15)",
    point: theme === "dark" ? "#89f6c2" : "#0b7c54",
    pointEdge: theme === "dark" ? "rgba(1, 8, 10, 0.82)" : "rgba(255, 255, 255, 0.9)",
    shadow: theme === "dark" ? "rgba(0, 0, 0, 0.45)" : "rgba(26, 38, 58, 0.18)"
  };
}

function currentCurveType() {
  return CURVE_TYPES[state.curveType] ? state.curveType : "weierstrass";
}

function currentCurveConfig() {
  return CURVE_TYPES[currentCurveType()];
}

function selectedCurveType() {
  const selected = els.curveTypeControls.find((control) => control.checked)?.value;
  return CURVE_TYPES[selected] ? selected : "weierstrass";
}

function currentPrime() {
  return primeForIndex(state.primeIndex);
}

function trackAnalyticsEvent(name, params = {}) {
  analytics?.(name, params);
}

function curveAnalyticsParams(extra = {}) {
  return {
    curve_type: currentCurveType(),
    prime: currentPrime(),
    a: geometry.a,
    b: geometry.b,
    raw_a: state.a,
    raw_b: state.b,
    wraps: state.wraps,
    group_order: geometry.groupOrder,
    point_count: geometry.pointCount,
    ...extra
  };
}

function scheduleCurveChangeAnalytics(controlId) {
  window.clearTimeout(curveChangeAnalyticsTimer);
  curveChangeAnalyticsTimer = window.setTimeout(() => {
    trackAnalyticsEvent("ecc_curve_change", curveAnalyticsParams({
      control_id: controlId || "unknown"
    }));
  }, 500);
}

function finiteNumber(value, fallback) {
  const next = Number(value);
  return Number.isFinite(next) ? next : fallback;
}

function boundedNumber(value, fallback, min, max) {
  return clamp(finiteNumber(value, fallback), min, max);
}

function boundedInteger(value, fallback, min, max) {
  return Math.round(boundedNumber(value, fallback, min, max));
}

function storedBoolean(value, fallback) {
  return typeof value === "boolean" ? value : fallback;
}

function storedAffinePoint(value, p) {
  if (!value || typeof value !== "object") {
    return null;
  }

  const x = Number(value.x);
  const y = Number(value.y);

  return Number.isInteger(x) && Number.isInteger(y) && x >= 0 && x < p && y >= 0 && y < p
    ? { x, y }
    : null;
}

function snapshotConfig() {
  return {
    version: STORAGE_VERSION,
    curveType: currentCurveType(),
    primeIndex: state.primeIndex,
    a: state.a,
    b: state.b,
    wraps: state.wraps,
    speed: state.speed,
    showTorusSurface: state.showTorusSurface,
    showPoints: state.showPoints,
    showLattice: state.showLattice,
    showTrace: state.showTrace,
    showXZeroCycle: state.showXZeroCycle,
    showYZeroCycle: state.showYZeroCycle,
    showOperationGuide: state.showOperationGuide,
    playing: state.playing,
    progress: state.progress,
    yaw: state.yaw,
    pitch: state.pitch,
    zoom: state.zoom,
    operationOpen: state.operationOpen,
    operationMode: state.operationMode,
    operationScalar: state.operationScalar,
    operationSelectTarget: state.operationSelectTarget,
    operationP: state.operationP,
    operationQ: state.operationQ
  };
}

function readStoredConfig() {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    return stored ? JSON.parse(stored) : null;
  } catch {
    return null;
  }
}

function saveStoredConfig() {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshotConfig()));
  } catch {
    // Storage can be unavailable in private or restricted browsing modes.
  }
}

function clearStoredConfig() {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Storage can be unavailable in private or restricted browsing modes.
  }
}

function readTutorialProgress() {
  try {
    const stored = window.localStorage.getItem(TUTORIAL_PROGRESS_KEY);
    const progress = stored ? JSON.parse(stored) : null;

    if (!progress) {
      return null;
    }

    if (
      progress.version !== LEARNING_TOUR_VERSION
      || progress.tourId !== LEARNING_TOUR_ID
      || !Number.isInteger(progress.stepIndex)
      || progress.stepIndex < 0
      || progress.stepIndex >= LEARNING_TOUR_STEPS.length
      || progress.stepId !== LEARNING_TOUR_STEPS[progress.stepIndex]
    ) {
      window.localStorage.removeItem(TUTORIAL_PROGRESS_KEY);
      return null;
    }

    const maxSubstep = OPERATION_TUTORIAL_SUBSTEPS.length - 1;
    return {
      ...progress,
      operationSubstep: boundedInteger(progress.operationSubstep, 0, 0, maxSubstep),
      completed: progress.completed === true
    };
  } catch {
    return null;
  }
}

function saveTutorialProgress(completed = false) {
  try {
    const stepId = LEARNING_TOUR_STEPS[learningState.tourStepIndex] || LEARNING_TOUR_STEPS[0];
    const progress = {
      version: LEARNING_TOUR_VERSION,
      tourId: LEARNING_TOUR_ID,
      stepId,
      stepIndex: learningState.tourStepIndex,
      operationSubstep: stepId === "operation-walkthrough" ? learningState.operationSubstep : 0,
      completed: Boolean(completed),
      updatedAt: new Date().toISOString()
    };

    window.localStorage.setItem(TUTORIAL_PROGRESS_KEY, JSON.stringify(progress));
  } catch {
    // Storage can be unavailable in private or restricted browsing modes.
  }
}

function clearTutorialProgress() {
  try {
    window.localStorage.removeItem(TUTORIAL_PROGRESS_KEY);
  } catch {
    // Storage can be unavailable in private or restricted browsing modes.
  }
}

function isReducedMotion() {
  return Boolean(reducedMotionQuery?.matches);
}

function createLearningUi() {
  if (learningState.dock) {
    return;
  }

  const dock = document.createElement("div");
  dock.className = "learning-dock";
  dock.hidden = true;
  dock.innerHTML = `
    <div class="learning-dock-copy">
      <strong>Learning mode</strong>
      <span class="learning-dock-status" aria-live="polite"></span>
    </div>
    <div class="learning-dock-actions">
      <button type="button" class="learning-action-button learning-primary" data-learning-action="primary"></button>
      <button type="button" class="learning-action-button" data-learning-action="restart">Restart tutorial</button>
      <button type="button" class="learning-action-button" data-learning-action="hide">Hide</button>
    </div>
  `;

  const popover = document.createElement("section");
  popover.className = "learning-popover";
  popover.id = "learning-popover";
  popover.setAttribute("role", "dialog");
  popover.setAttribute("aria-modal", "false");
  popover.hidden = true;

  const spotlight = document.createElement("div");
  spotlight.className = "learning-spotlight";
  spotlight.hidden = true;
  const spotlightBox = document.createElement("div");
  spotlightBox.className = "learning-spotlight-box";
  spotlight.appendChild(spotlightBox);

  els.titleRow?.after(dock);
  document.body.append(popover, spotlight);

  learningState.dock = dock;
  learningState.popover = popover;
  learningState.spotlight = spotlight;
  learningState.spotlightBox = spotlightBox;

  dock.addEventListener("click", (event) => {
    const action = event.target.closest("[data-learning-action]")?.dataset.learningAction;

    if (action === "primary") {
      const progress = readTutorialProgress();
      if (progress && !progress.completed) {
        continueTutorial();
      } else {
        startTutorial();
      }
    } else if (action === "restart") {
      restartTutorial();
    } else if (action === "hide") {
      setLearningMode(false);
    }
  });
}

function tutorialStepLabel(stepIndex = learningState.tourStepIndex) {
  return `Step ${stepIndex + 1} of ${LEARNING_TOUR_STEPS.length}`;
}

function updateLearningDock() {
  if (!learningState.dock) {
    return;
  }

  const progress = readTutorialProgress();
  const status = learningState.dock.querySelector(".learning-dock-status");
  const primary = learningState.dock.querySelector("[data-learning-action='primary']");
  const restart = learningState.dock.querySelector("[data-learning-action='restart']");

  if (progress?.completed) {
    status.textContent = "Tutorial complete. Restart anytime.";
    primary.textContent = "Start tutorial";
  } else if (progress) {
    status.textContent = `Continue from ${tutorialStepLabel(progress.stepIndex)}.`;
    primary.textContent = "Continue tutorial";
  } else {
    status.textContent = "Use the markers or start a guided walkthrough.";
    primary.textContent = "Start tutorial";
  }

  restart.hidden = !progress;
}

function markerHostForTarget(target) {
  if (!target) {
    return null;
  }

  if (target instanceof window.HTMLCanvasElement) {
    return target.parentElement;
  }

  return target;
}

function createLearningMarkers() {
  for (const entry of LEARNING_ENTRIES) {
    if (entry.id === "overview") {
      continue;
    }

    const target = root.querySelector(entry.anchorSelector);
    const host = markerHostForTarget(target);

    if (!target || !host || learningState.markers.has(entry.id)) {
      continue;
    }

    const marker = document.createElement("button");
    marker.type = "button";
    marker.className = "learning-marker";
    marker.dataset.learningId = entry.id;
    marker.setAttribute("aria-label", `Learn: ${entry.title}`);
    marker.setAttribute("title", entry.title);
    marker.textContent = "i";
    marker.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      openLearningPopover(entry.id, target);
    });

    host.classList.add("has-learning-marker");
    host.appendChild(marker);
    learningState.markers.set(entry.id, { marker, target, host });
  }
}

function setLearningMode(enabled) {
  createLearningUi();
  const wasEnabled = learningState.enabled;
  learningState.enabled = Boolean(enabled);
  els.page?.classList.toggle("is-learning-mode", learningState.enabled);
  document.documentElement.classList.toggle("is-learning-mode", learningState.enabled);

  if (els.learningToggle) {
    const label = learningState.enabled ? "Close learning mode" : "Open learning mode";
    els.learningToggle.setAttribute("aria-label", label);
    els.learningToggle.setAttribute("aria-pressed", learningState.enabled ? "true" : "false");
    els.learningToggle.setAttribute("title", learningState.enabled ? "Close learning mode" : "Learning mode");
  }

  if (learningState.dock) {
    learningState.dock.hidden = !learningState.enabled;
  }

  if (!learningState.enabled) {
    stopTutorial({ saveProgress: true, restoreFocus: false });
    closeLearningPopover();
  } else {
    updateLearningDock();
  }

  if (!wasEnabled && learningState.enabled) {
    trackAnalyticsEvent("learning_mode_open", {
      tour_id: LEARNING_TOUR_ID,
      tour_version: LEARNING_TOUR_VERSION
    });
  }
}

function closeLearningPopover() {
  if (!learningState.popover) {
    return;
  }

  learningState.popover.hidden = true;
  learningState.popover.classList.remove("is-tour-popover");
  learningState.activeEntryId = null;
  learningState.activeAnchor = null;
}

function appendLearningContent(element, content) {
  const chunks = Array.isArray(content) ? content : [content];

  for (const chunk of chunks) {
    if (typeof chunk === "string") {
      element.appendChild(document.createTextNode(chunk));
      continue;
    }

    if (chunk?.math) {
      const math = document.createElement("span");
      math.className = "learning-math";
      math.setAttribute("aria-label", formatInlineMathText(chunk.math));
      appendInlineMath(math, chunk.math);
      element.appendChild(math);
    }
  }
}

function createParagraph(content, className = "") {
  const paragraph = document.createElement("p");
  if (className) {
    paragraph.className = className;
  }
  appendLearningContent(paragraph, content);
  return paragraph;
}

function appendEntryReferences(container, entry) {
  const references = (entry.references || [])
    .map((key) => LEARNING_REFERENCES[key])
    .filter(Boolean);

  if (references.length === 0) {
    return;
  }

  const list = document.createElement("ul");
  list.className = "learning-reference-list";

  for (const reference of references) {
    const item = document.createElement("li");
    const link = document.createElement("a");
    link.href = reference.url;
    link.target = "_blank";
    link.rel = "noreferrer";
    link.textContent = reference.label;
    item.appendChild(link);
    list.appendChild(item);
  }

  container.appendChild(list);
}

function renderOperationSubstep(container) {
  const substep = OPERATION_TUTORIAL_SUBSTEPS[learningState.operationSubstep];

  if (!substep) {
    return;
  }

  const wrapper = document.createElement("div");
  wrapper.className = "learning-substep";
  const label = document.createElement("strong");
  const text = document.createElement("span");

  label.textContent = `${learningState.operationSubstep + 1}/${OPERATION_TUTORIAL_SUBSTEPS.length}: ${substep.label}`;
  text.textContent = substep.text;
  wrapper.append(label, text);
  container.appendChild(wrapper);
}

function renderLearningPopover(entry, { tour = false } = {}) {
  const popover = learningState.popover;
  const header = document.createElement("header");
  const eyebrow = document.createElement("span");
  const closeButton = document.createElement("button");
  const title = document.createElement("h3");
  const body = document.createElement("div");

  eyebrow.className = "learning-eyebrow";
  eyebrow.textContent = tour ? tutorialStepLabel() : "Learn";
  closeButton.type = "button";
  closeButton.className = "learning-popover-close";
  closeButton.setAttribute("aria-label", tour ? "Skip tutorial" : "Close learning popover");
  closeButton.textContent = "x";
  closeButton.addEventListener("click", () => {
    if (tour) {
      stopTutorial({ saveProgress: true });
    } else {
      closeLearningPopover();
    }
  });

  title.id = "learning-popover-title";
  title.textContent = entry.title;
  body.className = "learning-popover-body";
  body.append(
    createParagraph(entry.plainExplanation),
    createParagraph(entry.whyItMatters, "learning-why")
  );

  if (tour && entry.id === "operation-walkthrough") {
    renderOperationSubstep(body);
  }

  const details = document.createElement("details");
  const summary = document.createElement("summary");
  const deeper = document.createElement("div");
  summary.textContent = "Go deeper";
  deeper.className = "learning-deeper";
  deeper.appendChild(createParagraph(entry.deeperExplanation));
  appendEntryReferences(deeper, entry);
  details.append(summary, deeper);
  body.appendChild(details);

  header.append(eyebrow, closeButton);
  popover.replaceChildren(header, title, body);
  popover.setAttribute("aria-labelledby", title.id);
  popover.classList.toggle("is-tour-popover", tour);

  if (tour) {
    const footer = document.createElement("footer");
    const back = document.createElement("button");
    const skip = document.createElement("button");
    const next = document.createElement("button");
    const stepId = LEARNING_TOUR_STEPS[learningState.tourStepIndex];
    const atOperationStep = stepId === "operation-walkthrough";
    const atLastOperationSubstep = learningState.operationSubstep >= OPERATION_TUTORIAL_SUBSTEPS.length - 1;
    const atFinalStep = learningState.tourStepIndex >= LEARNING_TOUR_STEPS.length - 1;

    back.type = "button";
    skip.type = "button";
    next.type = "button";
    back.className = "learning-action-button";
    skip.className = "learning-action-button";
    next.className = "learning-action-button learning-primary";
    back.textContent = "Back";
    skip.textContent = "Skip";
    next.textContent = atFinalStep && (!atOperationStep || atLastOperationSubstep) ? "Finish" : "Next";
    back.disabled = learningState.tourStepIndex === 0 && learningState.operationSubstep === 0;

    back.addEventListener("click", previousTourStep);
    skip.addEventListener("click", () => stopTutorial({ saveProgress: true }));
    next.addEventListener("click", nextTourStep);
    footer.append(back, skip, next);
    popover.appendChild(footer);
  }
}

function getLearningAnchor(entryId) {
  const markerData = learningState.markers.get(entryId);
  if (markerData?.target) {
    return markerData.target;
  }

  const entry = learningEntryById(entryId);
  return entry ? root.querySelector(entry.anchorSelector) : null;
}

function openLearningPopover(entryId, anchor = null, options = {}) {
  createLearningUi();
  const entry = learningEntryById(entryId);

  if (!entry) {
    return;
  }

  learningState.activeEntryId = entryId;
  learningState.activeAnchor = anchor || getLearningAnchor(entryId);
  renderLearningPopover(entry, options);
  learningState.popover.hidden = false;
  positionLearningPopover();
}

function positionLearningPopover() {
  if (!learningState.popover || learningState.popover.hidden) {
    return;
  }

  const anchor = learningState.activeAnchor || getLearningAnchor(learningState.activeEntryId);
  const viewport = window.visualViewport;
  const viewportWidth = viewport?.width || window.innerWidth;
  const viewportHeight = viewport?.height || window.innerHeight;
  const viewportLeft = viewport?.offsetLeft || 0;
  const viewportTop = viewport?.offsetTop || 0;
  const margin = 12;
  const popover = learningState.popover;
  const rect = anchor?.getBoundingClientRect();

  popover.style.maxWidth = `${Math.min(360, viewportWidth - (margin * 2))}px`;
  const popoverRect = popover.getBoundingClientRect();
  let left = viewportLeft + margin;
  let top = viewportTop + margin;

  if (rect) {
    left = viewportLeft + rect.left + (rect.width / 2) - (popoverRect.width / 2);
    top = viewportTop + rect.bottom + margin;

    if (top + popoverRect.height > viewportTop + viewportHeight - margin) {
      top = viewportTop + rect.top - popoverRect.height - margin;
    }
  }

  left = clamp(left, viewportLeft + margin, viewportLeft + viewportWidth - popoverRect.width - margin);
  top = clamp(top, viewportTop + margin, viewportTop + viewportHeight - popoverRect.height - margin);
  popover.style.left = `${Math.round(left)}px`;
  popover.style.top = `${Math.round(top)}px`;
}

function updateTourSpotlight() {
  if (!learningState.spotlight || !learningState.spotlightBox) {
    return;
  }

  if (!learningState.tourActive) {
    learningState.spotlight.hidden = true;
    return;
  }

  const anchor = learningState.activeAnchor || getLearningAnchor(learningState.activeEntryId);
  const rect = anchor?.getBoundingClientRect();

  if (!rect) {
    learningState.spotlight.hidden = true;
    return;
  }

  const inset = 8;
  learningState.spotlight.hidden = false;
  learningState.spotlightBox.style.left = `${Math.max(8, rect.left - inset)}px`;
  learningState.spotlightBox.style.top = `${Math.max(8, rect.top - inset)}px`;
  learningState.spotlightBox.style.width = `${Math.min(window.innerWidth - 16, rect.width + (inset * 2))}px`;
  learningState.spotlightBox.style.height = `${Math.min(window.innerHeight - 16, rect.height + (inset * 2))}px`;
}

function prepareOperationForTutorial() {
  if (isOperationUnavailable()) {
    return;
  }

  const defaults = findDefaultOperationPair();
  state.operationOpen = true;
  state.operationMode = "add";
  state.operationSelectTarget = "p";
  state.operationP = defaults.p;
  state.operationQ = defaults.q;
  state.showPoints = true;
  state.showOperationGuide = true;
  els.pointsToggle.checked = true;
  els.operationGuideToggle.checked = true;
  updateOperationUi();
}

function performTourAction(entry) {
  if (!entry) {
    return;
  }

  if (entry.tourAction !== "openEquation") {
    els.equationDropdown.open = false;
  }

  if (entry.id !== "rational-points" && entry.id !== "torus") {
    closeLegend();
  }

  if (entry.tourAction === "openEquation") {
    els.equationDropdown.open = true;
  } else if (entry.id === "rational-points") {
    state.showPoints = true;
    els.pointsToggle.checked = true;
    els.legend.open = true;
  } else if (entry.id === "torus") {
    state.showTorusSurface = true;
    els.torusSurfaceToggle.checked = true;
  }

  if (["prepareOperation", "operationWalkthrough", "operationLambda"].includes(entry.tourAction)) {
    prepareOperationForTutorial();
  }

  state.operationTutorialActive = entry.tourAction === "operationWalkthrough" || entry.tourAction === "operationLambda";
  if (state.operationTutorialActive) {
    state.operationTutorialSubstep = entry.tourAction === "operationLambda"
      ? OPERATION_TUTORIAL_SUBSTEPS.length - 1
      : learningState.operationSubstep;
    if (entry.tourAction === "operationLambda") {
      state.operationTutorialProgress = 1;
      learningState.operationAnimationStart = null;
    }
  }

  requestLayoutSync();
  requestRender();
}

function showTourStep(stepIndex, operationSubstep = 0, { animateOperation = true } = {}) {
  const nextStepIndex = boundedInteger(stepIndex, 0, 0, LEARNING_TOUR_STEPS.length - 1);
  const stepId = LEARNING_TOUR_STEPS[nextStepIndex];
  const entry = learningEntryById(stepId);

  if (!entry) {
    return;
  }

  learningState.tourActive = true;
  learningState.tourStepIndex = nextStepIndex;
  learningState.operationSubstep = stepId === "operation-walkthrough"
    ? boundedInteger(operationSubstep, 0, 0, OPERATION_TUTORIAL_SUBSTEPS.length - 1)
    : 0;
  learningState.activeEntryId = stepId;
  learningState.activeAnchor = getLearningAnchor(stepId);

  if (stepId === "operation-walkthrough") {
    state.operationTutorialActive = true;
    state.operationTutorialSubstep = learningState.operationSubstep;
    state.operationTutorialProgress = isReducedMotion() || learningState.operationSubstep === 0 || !animateOperation ? 1 : 0;
    learningState.operationAnimationStart = null;
  } else {
    state.operationTutorialActive = false;
    state.operationTutorialProgress = 1;
  }

  performTourAction(entry);
  saveTutorialProgress(false);
  updateLearningDock();

  const anchor = learningState.activeAnchor;
  anchor?.scrollIntoView({
    block: "center",
    inline: "nearest",
    behavior: isReducedMotion() ? "auto" : "smooth"
  });

  window.setTimeout(() => {
    if (destroyed) {
      return;
    }

    learningState.activeAnchor = getLearningAnchor(stepId);
    openLearningPopover(stepId, learningState.activeAnchor, { tour: true });
    updateTourSpotlight();
  }, isReducedMotion() ? 0 : 180);
}

function startTutorial() {
  clearTutorialProgress();
  setLearningMode(true);
  learningState.previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  showTourStep(0, 0, { animateOperation: false });
  trackAnalyticsEvent("learning_tour_start", {
    tour_id: LEARNING_TOUR_ID,
    tour_version: LEARNING_TOUR_VERSION,
    step_count: LEARNING_TOUR_STEPS.length
  });
}

function continueTutorial() {
  const progress = readTutorialProgress();

  if (!progress || progress.completed) {
    startTutorial();
    return;
  }

  setLearningMode(true);
  learningState.previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  showTourStep(progress.stepIndex, progress.operationSubstep, { animateOperation: false });
}

function restartTutorial() {
  clearTutorialProgress();
  startTutorial();
}

function nextTourStep() {
  const stepId = LEARNING_TOUR_STEPS[learningState.tourStepIndex];

  if (
    stepId === "operation-walkthrough"
    && learningState.operationSubstep < OPERATION_TUTORIAL_SUBSTEPS.length - 1
  ) {
    showTourStep(learningState.tourStepIndex, learningState.operationSubstep + 1);
    return;
  }

  if (learningState.tourStepIndex >= LEARNING_TOUR_STEPS.length - 1) {
    finishTutorial();
    return;
  }

  showTourStep(learningState.tourStepIndex + 1, 0);
}

function previousTourStep() {
  const stepId = LEARNING_TOUR_STEPS[learningState.tourStepIndex];

  if (stepId === "operation-walkthrough" && learningState.operationSubstep > 0) {
    showTourStep(learningState.tourStepIndex, learningState.operationSubstep - 1, { animateOperation: false });
    return;
  }

  if (learningState.tourStepIndex <= 0) {
    return;
  }

  showTourStep(learningState.tourStepIndex - 1, 0, { animateOperation: false });
}

function finishTutorial() {
  saveTutorialProgress(true);
  learningState.tourActive = false;
  state.operationTutorialActive = false;
  closeLearningPopover();
  updateTourSpotlight();
  updateLearningDock();
  learningState.previousFocus?.focus?.();
  learningState.previousFocus = null;
  trackAnalyticsEvent("learning_tour_complete", {
    tour_id: LEARNING_TOUR_ID,
    tour_version: LEARNING_TOUR_VERSION,
    step_count: LEARNING_TOUR_STEPS.length
  });
  requestRender();
}

function stopTutorial({ saveProgress = true, restoreFocus = true } = {}) {
  if (learningState.tourActive && saveProgress) {
    saveTutorialProgress(false);
  }

  learningState.tourActive = false;
  state.operationTutorialActive = false;
  closeLearningPopover();
  updateTourSpotlight();
  updateLearningDock();
  if (restoreFocus) {
    learningState.previousFocus?.focus?.();
  }
  learningState.previousFocus = null;
  requestRender();
}

function updateOperationTutorialAnimation(timestamp) {
  if (!state.operationTutorialActive || state.operationTutorialProgress >= 1) {
    return;
  }

  if (isReducedMotion()) {
    state.operationTutorialProgress = 1;
    return;
  }

  if (learningState.operationAnimationStart === null) {
    learningState.operationAnimationStart = timestamp;
  }

  const elapsed = timestamp - learningState.operationAnimationStart;
  state.operationTutorialProgress = clamp(elapsed / OPERATION_TUTORIAL_ANIMATION_MS, 0, 1);
}

function setupLearningMode() {
  createLearningUi();
  createLearningMarkers();
  updateLearningDock();

  els.learningToggle?.addEventListener("click", () => {
    setLearningMode(!learningState.enabled);
  });

  listen(document, "keydown", (event) => {
    if (event.key !== "Escape") {
      return;
    }

    if (learningState.tourActive) {
      stopTutorial({ saveProgress: true });
    } else if (learningState.popover && !learningState.popover.hidden) {
      closeLearningPopover();
    }
  });

  listen(document, "pointerdown", (event) => {
    if (
      learningState.tourActive
      || !learningState.popover
      || learningState.popover.hidden
      || learningState.popover.contains(event.target)
      || event.target.closest(".learning-marker, #learning-toggle, .learning-dock")
    ) {
      return;
    }

    closeLearningPopover();
  });

  listen(window, "resize", () => {
    positionLearningPopover();
    updateTourSpotlight();
  });
  listen(window, "scroll", () => {
    positionLearningPopover();
    updateTourSpotlight();
  }, { passive: true });

  if (window.visualViewport) {
    listen(window.visualViewport, "resize", () => {
      positionLearningPopover();
      updateTourSpotlight();
    });
    listen(window.visualViewport, "scroll", () => {
      positionLearningPopover();
      updateTourSpotlight();
    }, { passive: true });
  }
}

function applyStoredConfig() {
  const stored = readStoredConfig();

  if (!stored || stored.version !== STORAGE_VERSION) {
    return;
  }

  const defaults = createDefaultState();
  const curveType = CURVE_TYPES[stored.curveType] ? stored.curveType : defaults.curveType;
  const primeIndex = boundedInteger(stored.primeIndex, defaults.primeIndex, 0, primes.length - 1);
  const p = primeForIndex(primeIndex);
  const operationMode = OPERATION_MODES[stored.operationMode]
    ? stored.operationMode
    : defaults.operationMode;

  Object.assign(state, {
    curveType,
    primeIndex,
    a: boundedInteger(stored.a, defaults.a, 0, 20),
    b: boundedInteger(stored.b, defaults.b, 0, 20),
    wraps: boundedInteger(stored.wraps, defaults.wraps, 1, 8),
    speed: boundedNumber(stored.speed, defaults.speed, 0.2, 2.4),
    showTorusSurface: storedBoolean(stored.showTorusSurface, defaults.showTorusSurface),
    showPoints: storedBoolean(stored.showPoints, defaults.showPoints),
    showLattice: storedBoolean(stored.showLattice, defaults.showLattice),
    showTrace: storedBoolean(stored.showTrace, defaults.showTrace),
    showXZeroCycle: storedBoolean(stored.showXZeroCycle, defaults.showXZeroCycle),
    showYZeroCycle: storedBoolean(stored.showYZeroCycle, defaults.showYZeroCycle),
    showOperationGuide: storedBoolean(stored.showOperationGuide, defaults.showOperationGuide),
    playing: storedBoolean(stored.playing, defaults.playing),
    progress: boundedNumber(stored.progress, defaults.progress, 0, 1),
    yaw: finiteNumber(stored.yaw, defaults.yaw),
    pitch: boundedNumber(stored.pitch, defaults.pitch, MIN_PITCH, MAX_PITCH),
    zoom: boundedNumber(stored.zoom, defaults.zoom, MIN_ZOOM, MAX_ZOOM),
    operationOpen: storedBoolean(stored.operationOpen, defaults.operationOpen),
    operationMode,
    operationScalar: boundedInteger(stored.operationScalar, defaults.operationScalar, 2, 16),
    operationSelectTarget: stored.operationSelectTarget === "q" && operationMode === "add" ? "q" : "p",
    operationP: storedAffinePoint(stored.operationP, p),
    operationQ: storedAffinePoint(stored.operationQ, p)
  });

  applyCurveTypeDefaults();
}

function isOperationUnavailable() {
  return operationIsUnavailable(geometry);
}

function operationUnavailableReason() {
  return getOperationUnavailableReason(geometry);
}

function fieldPointForAffine(point) {
  return lookupFieldPointForAffine(point, geometry);
}

function currentNormalizedParameters() {
  const p = currentPrime();
  return {
    p,
    ...normalizeCurveParameters(p, state.a, state.b)
  };
}

function findDefaultOperationPair() {
  return getDefaultOperationPair({
    geometry,
    p: currentPrime(),
    curveType: currentCurveType(),
    a: geometry.a,
    b: geometry.b
  });
}

function ensureOperationSelection() {
  const defaults = findDefaultOperationPair();
  const currentP = fieldPointForAffine(state.operationP);
  const currentQ = fieldPointForAffine(state.operationQ);

  state.operationP = currentP ? affineFromFieldPoint(currentP) : defaults.p;
  state.operationQ = currentQ ? affineFromFieldPoint(currentQ) : defaults.q;

  if (state.operationMode !== "add") {
    state.operationSelectTarget = "p";
  } else if (!["p", "q"].includes(state.operationSelectTarget)) {
    state.operationSelectTarget = "p";
  }
}

function getOperationComputation() {
  return computeOperationComputation({
    state,
    geometry,
    p: currentPrime(),
    curveType: currentCurveType()
  });
}

function formatLeadingCoefficient(coefficient, variable) {
  return coefficient === 1 ? variable : `${coefficient}${variable}`;
}

function formatCurveEquation(p) {
  const curveType = currentCurveType();
  const { a, b } = currentNormalizedParameters();

  if (curveType === "montgomery") {
    const left = formatLeadingCoefficient(b, "y²");
    const aTerm = a === 0 ? "" : a === 1 ? " + x²" : ` + ${a}x²`;
    return `${left} = x³${aTerm} + x over F${toSubscriptNumber(p)}`;
  }

  const aTerm = a === 0 ? "" : a === 1 ? " + x" : ` + ${a}x`;
  const bTerm = b === 0 ? "" : ` + ${b}`;
  return `y² = x³${aTerm}${bTerm} over F${toSubscriptNumber(p)}`;
}

function syncCoefficientControls() {
  const config = currentCurveConfig();

  els.aControl.value = String(state.a);
  els.bControl.value = String(state.b);
  els.aControlLabel.textContent = config.aLabel;
  els.bControlLabel.textContent = config.bLabel;
  els.curveTypeFormat.textContent = config.format;

  for (const control of els.curveTypeControls) {
    control.checked = control.value === currentCurveType();
  }
}

function syncControlsFromState() {
  els.primeControl.value = String(state.primeIndex);
  els.wrapControl.value = String(state.wraps);
  els.speedControl.value = String(state.speed);
  els.torusSurfaceToggle.checked = state.showTorusSurface;
  els.pointsToggle.checked = state.showPoints;
  els.latticeToggle.checked = state.showLattice;
  els.traceToggle.checked = state.showTrace;
  els.xZeroCycleToggle.checked = state.showXZeroCycle;
  els.yZeroCycleToggle.checked = state.showYZeroCycle;
  els.operationGuideToggle.checked = state.showOperationGuide;
  els.play.classList.toggle("is-playing", state.playing);
  els.play.setAttribute("aria-label", state.playing ? "Pause real lift trace" : "Play real lift trace");
  els.playbackControls.hidden = !state.playing;

  if (els.operationToggle) {
    els.operationToggle.checked = state.operationOpen;
  }

  if (els.scalarControl) {
    els.scalarControl.value = String(state.operationScalar);
  }

  syncCoefficientControls();
}

function applyCurveTypeDefaults() {
  if (state.curveType === "montgomery" && state.b === 0) {
    state.b = 1;
  }
}

function recomputeGeometry() {
  const p = currentPrime();
  const { a, b } = normalizeCurveParameters(p, state.a, state.b);
  const curveType = currentCurveType();
  const nextGeometry = computeGeometry({
    p,
    a,
    b,
    wraps: state.wraps,
    curveType,
    palette
  });

  Object.assign(geometry, nextGeometry);

  clearHoveredPoint(false);
  ensureOperationSelection();
  updateOperationUi();
  updateStaticLabels();
}

function updateStaticLabels() {
  const p = currentPrime();
  const discriminantLabel = geometry.discriminant === 0 ? "0 singular" : `${geometry.discriminant} mod p`;
  const rawA = state.a;
  const rawB = state.b;
  const normalizedA = geometry.a;
  const normalizedB = geometry.b;
  const formatCoefficientValue = (rawValue, normalizedValue) => rawValue === normalizedValue
    ? String(rawValue)
    : `${rawValue} (${normalizedValue} mod p)`;

  els.equation.textContent = formatCurveEquation(p);
  els.curveCheckLabel.textContent = "Discriminant";
  els.primeValue.textContent = p;
  syncCoefficientControls();
  els.aValue.textContent = formatCoefficientValue(rawA, normalizedA);
  els.bValue.textContent = formatCoefficientValue(rawB, normalizedB);
  els.wrapValue.textContent = state.wraps;
  els.speedValue.textContent = `${state.speed.toFixed(1)}x`;
  if (els.pointCountLabel) {
    els.pointCountLabel.textContent = "Group order";
  }
  els.pointCount.textContent = geometry.groupOrder;
  els.discriminant.textContent = discriminantLabel;
}

function isWideWorkbenchLayout() {
  return window.matchMedia("(min-width: 1081px)").matches;
}

function getResizableWorkbenchBounds() {
  if (!els.workbench || !els.layoutDivider || !els.controls || !isWideWorkbenchLayout()) {
    return null;
  }

  const workbenchRect = els.workbench.getBoundingClientRect();
  const dividerRect = els.layoutDivider.getBoundingClientRect();
  const dividerWidth = dividerRect.width || 12;
  const availableWidth = workbenchRect.width - dividerWidth;

  if (availableWidth <= MIN_CONTROLS_WIDTH) {
    return null;
  }

  const maxControlsWidth = Math.max(
    MIN_CONTROLS_WIDTH,
    Math.min(MAX_CONTROLS_WIDTH, availableWidth - MIN_STAGE_WIDTH)
  );

  return {
    dividerWidth,
    maxControlsWidth,
    minControlsWidth: MIN_CONTROLS_WIDTH,
    workbenchRect
  };
}

function getCurrentControlsWidth() {
  const explicitWidth = Number.parseFloat(els.workbench.style.getPropertyValue("--curve-controls-width"));

  if (Number.isFinite(explicitWidth)) {
    return explicitWidth;
  }

  const controlsRect = els.controls.getBoundingClientRect();

  if (controlsRect.width > 0) {
    return controlsRect.width;
  }

  return 480;
}

function setControlsPanelWidth(width, bounds = getResizableWorkbenchBounds()) {
  if (!bounds) {
    return false;
  }

  const nextWidth = Math.round(clamp(width, bounds.minControlsWidth, bounds.maxControlsWidth));
  const currentWidth = Math.round(getCurrentControlsWidth());

  els.workbench.style.setProperty("--curve-controls-width", `${nextWidth}px`);
  els.layoutDivider.setAttribute("aria-valuemin", String(Math.round(bounds.minControlsWidth)));
  els.layoutDivider.setAttribute("aria-valuemax", String(Math.round(bounds.maxControlsWidth)));
  els.layoutDivider.setAttribute("aria-valuenow", String(nextWidth));

  if (nextWidth !== currentWidth) {
    requestLayoutSync();
    requestRender();
  }

  return nextWidth !== currentWidth;
}

function resizeControlsPanelFromPointer(clientX) {
  const bounds = getResizableWorkbenchBounds();

  if (!bounds) {
    return;
  }

  const width = bounds.workbenchRect.right - clientX - (bounds.dividerWidth / 2);
  setControlsPanelWidth(width, bounds);
}

function normalizeControlsPanelWidth() {
  const bounds = getResizableWorkbenchBounds();

  if (!bounds) {
    return;
  }

  setControlsPanelWidth(getCurrentControlsWidth(), bounds);
}

function measureExpandedControlsHeight() {
  if (!els.page || !els.controls) {
    return 0;
  }

  const rect = els.controls.getBoundingClientRect();

  if (rect.width <= 0) {
    return 0;
  }

  const clone = els.controls.cloneNode(true);

  clone.querySelectorAll("details").forEach((details) => {
    details.open = true;
  });

  clone.setAttribute("aria-hidden", "true");
  clone.style.position = "absolute";
  clone.style.left = "0";
  clone.style.top = "0";
  clone.style.width = `${rect.width}px`;
  clone.style.height = "auto";
  clone.style.maxHeight = "none";
  clone.style.boxSizing = "border-box";
  clone.style.visibility = "hidden";
  clone.style.pointerEvents = "none";
  clone.style.zIndex = "-1";

  els.page.appendChild(clone);
  const height = Math.ceil(clone.getBoundingClientRect().height);
  clone.remove();

  return height;
}

function syncVisualizationHeightFloor() {
  if (!els.page) {
    return false;
  }

  if (!isWideWorkbenchLayout()) {
    const hadFloor = els.page.style.getPropertyValue("--curve-controls-expanded-height");
    els.page.style.removeProperty("--curve-controls-expanded-height");
    return Boolean(hadFloor);
  }

  const controlsHeight = measureExpandedControlsHeight();

  if (controlsHeight <= 0) {
    return false;
  }

  const nextValue = `${controlsHeight}px`;

  if (els.page.style.getPropertyValue("--curve-controls-expanded-height") === nextValue) {
    return false;
  }

  els.page.style.setProperty("--curve-controls-expanded-height", nextValue);
  return true;
}

function requestLayoutSync() {
  if (destroyed) {
    return;
  }

  if (layoutFrameId !== null) {
    return;
  }

  layoutFrameId = window.requestAnimationFrame(() => {
    layoutFrameId = null;

    if (syncVisualizationHeightFloor()) {
      requestRender();
    }
  });
}

function resizeCanvas() {
  const rect = els.canvas.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  const nextWidth = Math.max(1, Math.round(rect.width * dpr));
  const nextHeight = Math.max(1, Math.round(rect.height * dpr));

  canvasDpr = dpr;

  if (nextWidth !== canvasWidth || nextHeight !== canvasHeight) {
    canvasWidth = nextWidth;
    canvasHeight = nextHeight;
    els.canvas.width = canvasWidth;
    els.canvas.height = canvasHeight;
  }
}

function resizeOperationCanvas() {
  if (!els.operationCanvas) {
    return false;
  }

  const rect = els.operationCanvas.getBoundingClientRect();

  if (rect.width <= 0 || rect.height <= 0) {
    return false;
  }

  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  const nextWidth = Math.max(1, Math.round(rect.width * dpr));
  const nextHeight = Math.max(1, Math.round(rect.height * dpr));

  operationCanvasDpr = dpr;

  if (nextWidth !== operationCanvasWidth || nextHeight !== operationCanvasHeight) {
    operationCanvasWidth = nextWidth;
    operationCanvasHeight = nextHeight;
    els.operationCanvas.width = operationCanvasWidth;
    els.operationCanvas.height = operationCanvasHeight;
  }

  return true;
}

function getVisibleCanvasFrame() {
  const rect = els.canvas.getBoundingClientRect();

  if (rect.width <= 0 || rect.height <= 0) {
    return {
      top: 0,
      height: canvasHeight,
      scaleHeight: canvasHeight
    };
  }

  const visualViewport = window.visualViewport;
  const viewportTop = visualViewport ? visualViewport.offsetTop : 0;
  const viewportHeight = visualViewport ? visualViewport.height : window.innerHeight;
  const viewportBottom = viewportTop + viewportHeight;
  const visibleTop = clamp(viewportTop - rect.top, 0, rect.height);
  const visibleBottom = clamp(viewportBottom - rect.top, 0, rect.height);
  const visibleHeight = visibleBottom - visibleTop;
  const scaleHeight = Math.min(rect.height, viewportHeight);

  if (visibleHeight <= 0) {
    return {
      top: 0,
      height: canvasHeight,
      scaleHeight: Math.max(1, Math.round(scaleHeight * canvasDpr))
    };
  }

  return {
    top: Math.round(visibleTop * canvasDpr),
    height: Math.max(1, Math.round(visibleHeight * canvasDpr)),
    scaleHeight: Math.max(1, Math.round(scaleHeight * canvasDpr))
  };
}

function getMainRenderContext() {
  return {
    state,
    geometry,
    ctx,
    palette,
    canvasWidth,
    canvasHeight,
    canvasDpr,
    visibleCanvasFrame: getVisibleCanvasFrame(),
    currentPrime,
    isOperationUnavailable,
    getOperationComputation,
    fieldPointForAffine
  };
}

function getOperationCanvasMetrics() {
  return {
    operationCanvasWidth,
    operationCanvasHeight,
    operationCanvasDpr
  };
}

function getOperationRenderContext() {
  return {
    state,
    geometry,
    operationCtx,
    operationCanvas: els.operationCanvas,
    palette,
    operationCanvasWidth,
    operationCanvasHeight,
    operationCanvasDpr,
    currentPrime,
    resizeOperationCanvas,
    isOperationUnavailable,
    getOperationComputation,
    getOperationCanvasMetrics
  };
}

function createProjection() {
  return createMainProjection(getMainRenderContext());
}

function findNearestRationalPoint(x, y, projection, includeHidden = false) {
  return findNearestMainRationalPoint(getMainRenderContext(), x, y, projection, includeHidden);
}

function drawOperationInset() {
  renderOperationInset(getOperationRenderContext());
}

function findNearestOperationInsetPoint(clientX, clientY) {
  return findNearestOperationInsetPointInRenderer(getOperationRenderContext(), clientX, clientY);
}

function drawScene() {
  resizeCanvas();
  ctx.clearRect(0, 0, canvasWidth, canvasHeight);

  const renderContext = getMainRenderContext();
  const projection = createProjection();
  const visibleT = state.showTrace ? geometry.tMax * state.progress : -1;
  updateHoverFromPointer(projection, false);
  drawMainScene(renderContext, projection, visibleT);
  drawOperationInset();
}

function setHoveredPoint(hit, shouldRequestRender = true, source = "torus") {
  const nextPoint = hit ? hit.point : null;
  const nextSource = hit ? source : null;
  const changed = nextPoint !== state.hoveredPoint || nextSource !== state.hoverSource;

  state.hoveredPoint = nextPoint;
  state.hoverSource = nextSource;

  if (hit) {
    state.hoverX = hit.x;
    state.hoverY = hit.y;
  }

  updatePointTooltip();
  els.canvas.parentElement.classList.toggle("is-point-hovered", Boolean(state.hoveredPoint && state.hoverSource === "torus"));

  if (els.operationCanvas) {
    els.operationCanvas.classList.toggle("is-point-hovered", Boolean(state.hoveredPoint && state.hoverSource === "operation"));
  }

  if (changed && shouldRequestRender) {
    requestRender();
  }
}

function clearHoveredPoint(shouldRequestRender = true) {
  state.pointerX = null;
  state.pointerY = null;
  setHoveredPoint(null, shouldRequestRender);
}

function updateHoverFromPointer(projection, shouldRequestRender = true) {
  if (state.hoverSource === "operation") {
    return;
  }

  if (
    state.pointerX === null
    || state.pointerY === null
    || state.dragging
    || !state.showPoints
  ) {
    setHoveredPoint(null, shouldRequestRender);
    return;
  }

  const hit = findNearestRationalPoint(state.pointerX * canvasDpr, state.pointerY * canvasDpr, projection);
  setHoveredPoint(hit, shouldRequestRender);
}

function updatePointTooltip() {
  if (!els.pointTooltip) {
    return;
  }

  if (!state.hoveredPoint || !state.showPoints || state.dragging) {
    els.pointTooltip.hidden = true;
    return;
  }

  let x = state.hoverX / canvasDpr;
  let y = state.hoverY / canvasDpr;

  if (state.hoverSource !== "torus") {
    resizeCanvas();
    const projected = { x: 0, y: 0, z: 0, perspective: 1 };
    projectMainPoint(state.hoveredPoint, createProjection(), projected);
    x = projected.x / canvasDpr;
    y = projected.y / canvasDpr;
  }

  const shell = els.canvas.parentElement;
  const margin = 8;

  els.pointTooltipCoordinates.textContent = `(${state.hoveredPoint.fieldX}, ${state.hoveredPoint.fieldY})`;
  els.pointTooltipField.textContent = `in F${toSubscriptNumber(currentPrime())}`;
  els.pointTooltip.hidden = false;

  const tooltipWidth = els.pointTooltip.offsetWidth;
  const tooltipHeight = els.pointTooltip.offsetHeight;
  let left = x + 14;
  let top = y - tooltipHeight - 14;

  if (left + tooltipWidth > shell.clientWidth - margin) {
    left = x - tooltipWidth - 14;
  }

  if (top < margin) {
    top = y + 14;
  }

  left = clamp(left, margin, Math.max(margin, shell.clientWidth - tooltipWidth - margin));
  top = clamp(top, margin, Math.max(margin, shell.clientHeight - tooltipHeight - margin));

  els.pointTooltip.style.left = `${left}px`;
  els.pointTooltip.style.top = `${top}px`;
}

function setOperationOpen(open) {
  const nextOpen = Boolean(open);

  if (state.operationOpen === nextOpen) {
    return;
  }

  state.operationOpen = nextOpen;

  if (nextOpen) {
    ensureOperationSelection();
  } else if (state.hoverSource === "operation") {
    clearHoveredPoint(false);
  }

  updateOperationUi();
  saveStoredConfig();
  requestRender();
}

function setOperationMode(mode) {
  if (!OPERATION_MODES[mode] || state.operationMode === mode) {
    return;
  }

  state.operationMode = mode;

  if (mode !== "add") {
    state.operationSelectTarget = "p";
  }

  updateOperationUi();
  saveStoredConfig();
  trackAnalyticsEvent("ecc_operation_mode_change", curveAnalyticsParams({
    operation_mode: state.operationMode
  }));
  requestRender();
}

function setOperationSelectTarget(target) {
  state.operationSelectTarget = target === "q" && state.operationMode === "add" ? "q" : "p";
  updateOperationUi();
  saveStoredConfig();
}

function selectOperationPoint(fieldPoint, source = "unknown") {
  if (!fieldPoint || isOperationUnavailable()) {
    return;
  }

  const affine = affineFromFieldPoint(fieldPoint);
  const selectedTarget = state.operationSelectTarget;

  if (state.operationSelectTarget === "q" && state.operationMode === "add") {
    state.operationQ = affine;
    state.operationSelectTarget = "p";
  } else {
    state.operationP = affine;
    state.operationSelectTarget = state.operationMode === "add" ? "q" : "p";
  }

  updateOperationUi();
  saveStoredConfig();
  trackAnalyticsEvent("ecc_point_select", curveAnalyticsParams({
    source,
    selected_target: selectedTarget,
    operation_mode: state.operationMode,
    point_x: affine.x,
    point_y: affine.y
  }));
  requestRender();
}

function createMathText(value, className = "") {
  const span = document.createElement("span");
  if (className) {
    span.className = className;
  }
  span.textContent = String(value);
  return span;
}

function createInverseTerm(value) {
  const term = document.createElement("span");
  term.className = "lambda-inverse-term";
  const superscript = document.createElement("sup");
  superscript.textContent = "-1";

  term.append(createMathText(value), superscript);
  return term;
}

function createModuloTerm(modulus) {
  const term = document.createElement("span");
  term.className = "lambda-modulo-term";
  term.append(
    createMathText("("),
    createMathText("mod", "lambda-operator"),
    createMathText(modulus),
    createMathText(")")
  );
  return term;
}

function renderOperationLambda(operation) {
  const equation = operation.lambdaEquation;
  els.operationLambda.classList.toggle("operation-lambda-equation", Boolean(equation));
  els.operationLambda.removeAttribute("aria-label");
  els.operationLambda.removeAttribute("title");

  if (!equation) {
    els.operationLambda.textContent = operation.lambdaLabel;
    return;
  }

  const { lambda, numerator, denominator, inverse, modulus } = equation;
  const label = `lambda = ${numerator} times ${denominator}^-1 is congruent to ${lambda} modulo ${modulus}; ${denominator}^-1 is congruent to ${inverse}`;
  const expression = document.createElement("span");
  const inverseNote = document.createElement("span");

  expression.className = "lambda-expression";
  inverseNote.className = "lambda-inverse-note";
  expression.setAttribute("aria-hidden", "true");
  inverseNote.setAttribute("aria-hidden", "true");
  els.operationLambda.setAttribute("aria-label", label);
  els.operationLambda.setAttribute("title", label);

  expression.append(
    createMathText("\u03bb", "lambda-symbol"),
    createMathText("=", "lambda-operator"),
    createMathText(numerator, "lambda-number"),
    createMathText("\u00b7", "lambda-operator"),
    createInverseTerm(denominator),
    createMathText("\u2261", "lambda-operator"),
    createMathText(lambda, "lambda-number"),
    createModuloTerm(modulus)
  );

  inverseNote.append(
    createInverseTerm(denominator),
    createMathText("\u2261", "lambda-operator"),
    createMathText(inverse, "lambda-number")
  );

  els.operationLambda.replaceChildren(expression, inverseNote);
}

function updateOperationUi() {
  if (!els.operationPanel) {
    return;
  }

  const unavailable = isOperationUnavailable();
  const unavailableReason = operationUnavailableReason();
  const operation = getOperationComputation();
  const controlsDisabled = unavailable || !state.operationOpen;
  state.operationResult = operation;

  els.operationPanel.classList.toggle("is-operation-disabled", !state.operationOpen);

  if (els.operationToggle) {
    const toggleLabel = state.operationOpen ? "Hide point operations" : "Show point operations";
    els.operationToggle.checked = state.operationOpen;
    els.operationToggle.setAttribute("title", toggleLabel);
    els.operationToggle.parentElement?.setAttribute("title", toggleLabel);
  }

  els.operationTitle.textContent = operation.title || OPERATION_MODES[state.operationMode];
  if (unavailableReason === "singular") {
    els.operationStatus.textContent = "Singular curve";
  } else if (unavailableReason === "empty") {
    els.operationStatus.textContent = "No rational points";
  } else {
    els.operationStatus.textContent = state.operationOpen
      ? `Selecting ${state.operationSelectTarget.toUpperCase()}`
      : "Operations off";
  }

  for (const tab of els.operationTabs) {
    const isActive = tab.dataset.operationMode === state.operationMode;
    tab.classList.toggle("is-active", isActive);
    tab.setAttribute("aria-pressed", isActive ? "true" : "false");
    tab.disabled = controlsDisabled;
  }

  els.scalarGroup.hidden = state.operationMode !== "multiply";
  els.scalarControl.disabled = controlsDisabled || state.operationMode !== "multiply";
  els.scalarValue.textContent = `${state.operationScalar}P`;
  els.selectPointP.disabled = controlsDisabled;
  els.selectPointQ.disabled = controlsDisabled || state.operationMode !== "add";
  els.selectPointP.classList.toggle("is-active", state.operationSelectTarget === "p");
  els.selectPointQ.classList.toggle("is-active", state.operationSelectTarget === "q" && state.operationMode === "add");
  els.selectPointP.setAttribute("aria-pressed", state.operationSelectTarget === "p" ? "true" : "false");
  els.selectPointQ.setAttribute("aria-pressed", state.operationSelectTarget === "q" && state.operationMode === "add" ? "true" : "false");

  els.operationFormula.textContent = operation.formula;
  els.operationPointP.textContent = formatAffinePoint(operation.p);
  const usesPointQ = Boolean(operation.q);
  els.operationPointQ.textContent = usesPointQ ? formatAffinePoint(operation.q) : "n/a";
  els.operationPointQ.parentElement?.classList.toggle("is-operation-unused", !usesPointQ);
  renderOperationLambda(operation);
  els.operationResult.textContent = formatAffinePoint(operation.result);

  requestLayoutSync();
}

function closePlaybackSettings(except = null) {
  for (const setting of els.playbackSettings) {
    if (setting !== except) {
      setting.open = false;
    }
  }
}

function closeLegend() {
  if (els.legend) {
    els.legend.open = false;
  }
}

function setPlaying(playing) {
  const nextPlaying = Boolean(playing);

  if (state.playing === nextPlaying) {
    return;
  }

  state.playing = nextPlaying;
  state.lastTime = null;
  els.play.classList.toggle("is-playing", state.playing);
  els.play.setAttribute("aria-label", state.playing ? "Pause real lift trace" : "Play real lift trace");
  els.playbackControls.hidden = !state.playing;
  if (!state.playing) {
    closePlaybackSettings();
  }
  saveStoredConfig();
  trackAnalyticsEvent("ecc_trace_play", curveAnalyticsParams({
    trace_state: state.playing ? "play" : "pause",
    speed: state.speed
  }));
  requestRender();
}

function resetConfig() {
  Object.assign(state, createDefaultState());
  clearStoredConfig();
  clearHoveredPoint(false);
  syncControlsFromState();
  recomputeGeometry();
  requestLayoutSync();
  requestRender();
}

function requestRender() {
  if (destroyed) {
    return;
  }

  if (frameId !== null) {
    return;
  }

  frameId = window.requestAnimationFrame(renderFrame);
}

function renderFrame(timestamp) {
  if (destroyed) {
    frameId = null;
    return;
  }

  frameId = null;

  if (state.lastTime === null) {
    state.lastTime = timestamp;
  }

  const delta = Math.min(80, timestamp - state.lastTime);
  state.lastTime = timestamp;

  if (state.playing) {
    state.progress += (delta * state.speed) / 15000;
    if (state.progress > 1) {
      state.progress = 0;
    }
    state.yaw += delta * 0.00009 * state.speed;
  } else {
    state.lastTime = null;
  }

  if (state.operationOpen) {
    state.operationPulse = timestamp;
  }

  updateOperationTutorialAnimation(timestamp);
  drawScene();

  if (state.playing || state.operationOpen || state.operationTutorialActive) {
    requestRender();
  }
}

function handleControlInput(event) {
  const nextCurveType = selectedCurveType();
  const nextPrimeIndex = Number(els.primeControl.value);
  const nextA = Number(els.aControl.value);
  const nextB = Number(els.bControl.value);
  const nextWraps = Number(els.wrapControl.value);
  const curveTypeChanged = nextCurveType !== state.curveType;
  const geometryChanged = curveTypeChanged
    || nextPrimeIndex !== state.primeIndex
    || nextA !== state.a
    || nextB !== state.b
    || nextWraps !== state.wraps;
  const speedChanged = Number(els.speedControl.value) !== state.speed;

  state.curveType = nextCurveType;
  state.primeIndex = nextPrimeIndex;
  state.a = nextA;
  state.b = nextB;
  state.wraps = nextWraps;
  state.speed = Number(els.speedControl.value);
  state.showTorusSurface = els.torusSurfaceToggle.checked;
  state.showPoints = els.pointsToggle.checked;
  state.showLattice = els.latticeToggle.checked;
  state.showTrace = els.traceToggle.checked;
  state.showXZeroCycle = els.xZeroCycleToggle.checked;
  state.showYZeroCycle = els.yZeroCycleToggle.checked;
  state.showOperationGuide = els.operationGuideToggle.checked;

  if (curveTypeChanged) {
    applyCurveTypeDefaults();
    if (event?.target?.name === "curve-type" && els.equationDropdown) {
      els.equationDropdown.open = false;
    }
  }

  if (geometryChanged) {
    state.progress = Math.min(state.progress, 0.985);
    recomputeGeometry();
    scheduleCurveChangeAnalytics(event?.target?.id);
  } else if (speedChanged) {
    els.speedValue.textContent = `${state.speed.toFixed(1)}x`;
  }

  if (!state.showPoints) {
    clearHoveredPoint(false);
  }

  saveStoredConfig();
  requestRender();
}

function setupOperationControls() {
  if (els.operationToggle) {
    els.operationToggle.addEventListener("change", () => {
      setOperationOpen(els.operationToggle.checked);
    });
  }

  for (const tab of els.operationTabs) {
    tab.addEventListener("click", () => {
      setOperationMode(tab.dataset.operationMode);
    });
  }

  els.scalarControl.addEventListener("input", () => {
    state.operationScalar = Number(els.scalarControl.value);
    updateOperationUi();
    saveStoredConfig();
    requestRender();
  });

  els.scalarControl.addEventListener("change", () => {
    state.operationScalar = Number(els.scalarControl.value);
    updateOperationUi();
    saveStoredConfig();
    requestRender();
  });

  els.selectPointP.addEventListener("click", () => {
    setOperationSelectTarget("p");
    requestRender();
  });

  els.selectPointQ.addEventListener("click", () => {
    setOperationSelectTarget("q");
    requestRender();
  });

  els.operationCanvas.addEventListener("pointerdown", (event) => {
    const nearest = findNearestOperationInsetPoint(event.clientX, event.clientY);

    if (nearest) {
      setHoveredPoint(nearest, false, "operation");
      if (state.operationOpen) {
        selectOperationPoint(nearest.point, "operation_inset");
      }
    }
  });

  els.operationCanvas.addEventListener("pointermove", (event) => {
    if (event.pointerType === "touch") {
      if (state.hoverSource === "operation") {
        clearHoveredPoint();
      }
      return;
    }

    const nearest = findNearestOperationInsetPoint(event.clientX, event.clientY);
    setHoveredPoint(nearest, true, "operation");
  });

  els.operationCanvas.addEventListener("pointerleave", () => {
    if (state.hoverSource === "operation") {
      clearHoveredPoint();
    }
  });

  els.operationCanvas.addEventListener("pointercancel", () => {
    if (state.hoverSource === "operation") {
      clearHoveredPoint();
    }
  });
}

function setupPointerControls() {
  const canvasShell = els.canvas.parentElement;
  const isControlTarget = (target) => Boolean(target.closest("button, input, label, a, summary, details"));

  canvasShell.addEventListener("pointerdown", (event) => {
    if (isControlTarget(event.target)) {
      return;
    }

    if (state.operationOpen && !isOperationUnavailable() && event.button === 0) {
      const rect = els.canvas.getBoundingClientRect();
      const x = event.clientX - rect.left;
      const y = event.clientY - rect.top;
      resizeCanvas();
      const hit = findNearestRationalPoint(x * canvasDpr, y * canvasDpr, createProjection(), true);

      if (hit) {
        state.pointerX = x;
        state.pointerY = y;
        setHoveredPoint(hit, false);
        selectOperationPoint(hit.point, "torus");
        return;
      }
    }

    clearHoveredPoint(false);
    state.dragging = true;
    state.dragX = event.clientX;
    state.dragY = event.clientY;
    canvasShell.setPointerCapture(event.pointerId);
  });

  canvasShell.addEventListener("pointermove", (event) => {
    if (!state.dragging) {
      if (isControlTarget(event.target) || event.pointerType === "touch") {
        clearHoveredPoint();
        return;
      }

      const rect = els.canvas.getBoundingClientRect();
      state.pointerX = event.clientX - rect.left;
      state.pointerY = event.clientY - rect.top;
      state.hoverSource = "torus";

      if (
        state.pointerX < 0
        || state.pointerY < 0
        || state.pointerX > rect.width
        || state.pointerY > rect.height
      ) {
        clearHoveredPoint();
        return;
      }

      resizeCanvas();
      updateHoverFromPointer(createProjection());
      return;
    }

    const dx = event.clientX - state.dragX;
    const dy = event.clientY - state.dragY;
    state.dragX = event.clientX;
    state.dragY = event.clientY;
    state.yaw += dx * 0.008;
    state.pitch = clamp(state.pitch + dy * 0.006, MIN_PITCH, MAX_PITCH);
    requestRender();
  });

  canvasShell.addEventListener("pointerup", (event) => {
    const wasDragging = state.dragging;
    state.dragging = false;
    if (canvasShell.hasPointerCapture(event.pointerId)) {
      canvasShell.releasePointerCapture(event.pointerId);
    }
    if (wasDragging) {
      saveStoredConfig();
    }
  });

  canvasShell.addEventListener("pointercancel", () => {
    const wasDragging = state.dragging;
    state.dragging = false;
    clearHoveredPoint();
    if (wasDragging) {
      saveStoredConfig();
    }
  });

  canvasShell.addEventListener("pointerleave", () => {
    if (!state.dragging) {
      clearHoveredPoint();
    }
  });

  canvasShell.addEventListener("wheel", (event) => {
    if (isControlTarget(event.target)) {
      return;
    }

    event.preventDefault();
    const direction = event.deltaY > 0 ? -1 : 1;
    state.zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, state.zoom + direction * ZOOM_STEP));
    saveStoredConfig();
    requestRender();
  }, { passive: false });
}

function setupLayoutDivider() {
  if (!els.layoutDivider || !els.workbench) {
    return;
  }

  const finishResize = (pointerId = layoutDividerPointerId) => {
    if (layoutDividerPointerId === null || (pointerId !== null && layoutDividerPointerId !== pointerId)) {
      return;
    }

    if (pointerId !== null && els.layoutDivider.hasPointerCapture(pointerId)) {
      els.layoutDivider.releasePointerCapture(pointerId);
    }

    layoutDividerPointerId = null;
    els.workbench.classList.remove("is-resizing");
    document.documentElement.classList.remove("is-curve-layout-resizing");
  };

  els.layoutDivider.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) {
      return;
    }

    if (!getResizableWorkbenchBounds()) {
      return;
    }

    event.preventDefault();
    layoutDividerPointerId = event.pointerId;
    els.layoutDivider.setPointerCapture(event.pointerId);
    els.workbench.classList.add("is-resizing");
    document.documentElement.classList.add("is-curve-layout-resizing");
    resizeControlsPanelFromPointer(event.clientX);
  });

  els.layoutDivider.addEventListener("pointermove", (event) => {
    if (layoutDividerPointerId !== event.pointerId) {
      return;
    }

    event.preventDefault();
    resizeControlsPanelFromPointer(event.clientX);
  });

  els.layoutDivider.addEventListener("pointerup", (event) => finishResize(event.pointerId));
  els.layoutDivider.addEventListener("pointercancel", (event) => finishResize(event.pointerId));
  els.layoutDivider.addEventListener("lostpointercapture", () => finishResize(null));
  listen(window, "mousemove", (event) => {
    if (layoutDividerPointerId === null) {
      return;
    }

    event.preventDefault();
    resizeControlsPanelFromPointer(event.clientX);
  });
  listen(window, "mouseup", () => finishResize());
  els.layoutDivider.addEventListener("keydown", (event) => {
    const bounds = getResizableWorkbenchBounds();

    if (!bounds) {
      return;
    }

    const currentWidth = getCurrentControlsWidth();
    let nextWidth = currentWidth;

    if (event.key === "ArrowLeft") {
      nextWidth = currentWidth + DIVIDER_KEYBOARD_STEP;
    } else if (event.key === "ArrowRight") {
      nextWidth = currentWidth - DIVIDER_KEYBOARD_STEP;
    } else if (event.key === "Home") {
      nextWidth = bounds.minControlsWidth;
    } else if (event.key === "End") {
      nextWidth = bounds.maxControlsWidth;
    } else {
      return;
    }

    event.preventDefault();
    setControlsPanelWidth(nextWidth, bounds);
  });

  normalizeControlsPanelWidth();
}

function setupControls() {
  els.primeControl.max = String(primes.length - 1);
  syncControlsFromState();

  [
    ...els.curveTypeControls,
    els.primeControl,
    els.aControl,
    els.bControl,
    els.wrapControl,
    els.speedControl,
    els.torusSurfaceToggle,
    els.pointsToggle,
    els.latticeToggle,
    els.traceToggle,
    els.xZeroCycleToggle,
    els.yZeroCycleToggle,
    els.operationGuideToggle
  ].forEach((control) => {
    control.addEventListener("input", handleControlInput);
    control.addEventListener("change", handleControlInput);
  });

  els.play.addEventListener("click", () => {
    setPlaying(!state.playing);
  });

  for (const setting of els.playbackSettings) {
    setting.addEventListener("toggle", () => {
      if (setting.open) {
        closePlaybackSettings(setting);
        closeLegend();
      }
    });
  }

  els.legend?.addEventListener("toggle", () => {
    if (els.legend.open) {
      closePlaybackSettings();
    }
  });

  els.resetView.addEventListener("click", resetConfig);
}

function setupEquationDropdown() {
  if (!els.equationDropdown) {
    return;
  }

  listen(document, "pointerdown", (event) => {
    if (!els.equationDropdown.open || els.equationDropdown.contains(event.target)) {
      return;
    }

    els.equationDropdown.open = false;
  });
}

function observeThemeChanges() {
  themeMutationObserver = new window.MutationObserver(() => {
    palette = getPalette();
    recomputeGeometry();
    requestLayoutSync();
    requestRender();
  });

  themeMutationObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme", "data-theme-mode"]
  });
}

function observeControlsLayout() {
  if (!els.controls) {
    return;
  }

  if ("ResizeObserver" in window) {
    controlsResizeObserver = new window.ResizeObserver(requestLayoutSync);
    controlsResizeObserver.observe(els.controls);
  }

  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(requestLayoutSync);
  }
}

function observeViewportFrame() {
  listen(window, "scroll", requestRender, { passive: true });

  if (window.visualViewport) {
    listen(window.visualViewport, "scroll", requestRender, { passive: true });
    listen(window.visualViewport, "resize", requestRender);
  }
}

function destroy() {
  if (destroyed) {
    return;
  }

  destroyed = true;
  window.clearTimeout(curveChangeAnalyticsTimer);

  if (frameId !== null) {
    window.cancelAnimationFrame(frameId);
    frameId = null;
  }

  if (layoutFrameId !== null) {
    window.cancelAnimationFrame(layoutFrameId);
    layoutFrameId = null;
  }

  controlsResizeObserver?.disconnect();
  controlsResizeObserver = null;
  themeMutationObserver?.disconnect();
  themeMutationObserver = null;

  for (const cleanup of cleanupCallbacks.splice(0)) {
    cleanup();
  }

  learningState.popover?.remove();
  learningState.spotlight?.remove();
  document.documentElement.classList.remove("is-learning-mode", "is-curve-layout-resizing");
  container.replaceChildren(...originalChildren);

  if (originalAriaBusy === null) {
    container.removeAttribute("aria-busy");
  } else {
    container.setAttribute("aria-busy", originalAriaBusy);
  }
}

applyStoredConfig();
setupControls();
setupLearningMode();
setupEquationDropdown();
setupOperationControls();
setupPointerControls();
setupLayoutDivider();
observeThemeChanges();
observeControlsLayout();
observeViewportFrame();
recomputeGeometry();
requestLayoutSync();
listen(window, "resize", () => {
  normalizeControlsPanelWidth();
  requestLayoutSync();
  requestRender();
});
listen(window, "pagehide", () => {
  if (state.playing) {
    saveStoredConfig();
  }
  if (learningState.tourActive) {
    saveTutorialProgress(false);
  }
});
requestRender();

  return {
    destroy
  };
}
