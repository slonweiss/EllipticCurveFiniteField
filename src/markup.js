export function renderEccVisualizationMarkup() {
  return `
<main class="curve-main">
    <section class="curve-workbench" aria-label="Interactive elliptic curve visualization">
      <div class="curve-title-row">
        <div class="curve-title-heading" data-learning-anchor="overview">
          <h1>Elliptic Curves over Finite Fields</h1>
          <button type="button" class="icon-button curve-learn-button" id="learning-toggle" aria-label="Open learning mode" title="Learning mode" aria-pressed="false">
            <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 16a7 7 0 1 1 0-14 7 7 0 0 1 0 14Zm0-5.25a1 1 0 0 1-1-1v-.35c0-1.22.76-1.82 1.33-2.27.5-.39.79-.65.79-1.13 0-.58-.46-.96-1.12-.96-.6 0-1.02.28-1.37.9a1 1 0 0 1-1.74-.98A3.43 3.43 0 0 1 12 6.05c1.78 0 3.12 1.25 3.12 2.95 0 1.48-.91 2.19-1.56 2.7-.45.35-.56.48-.56.7v.35a1 1 0 0 1-1 1Zm0 1.35a1.15 1.15 0 1 1 0 2.3 1.15 1.15 0 0 1 0-2.3Z"/></svg>
          </button>
          <button type="button" class="icon-button curve-reset-button" id="reset-view" aria-label="Reset configuration" title="Reset configuration">
            <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 5a7 7 0 1 1-6.32 10H8a1 1 0 1 0 0-2H3.5a1 1 0 0 0-1 1V18.5a1 1 0 1 0 2 0v-1.47A9 9 0 1 0 12 3a8.94 8.94 0 0 0-6.36 2.64 1 1 0 1 0 1.42 1.42A6.95 6.95 0 0 1 12 5Z"/></svg>
          </button>
        </div>
        <details class="equation-dropdown" data-learning-anchor="equation">
          <summary class="curve-equation" aria-live="polite" aria-label="Curve equation parameters">
            <span id="curve-equation">y² = x³ + x + 1 over F₂₉</span>
          </summary>
          <div class="equation-parameter-menu">
            <div class="control-group curve-type-control" data-learning-anchor="curve-type">
              <span class="control-label" id="curve-type-label">Curve type</span>
              <div class="segmented-control" role="radiogroup" aria-labelledby="curve-type-label">
                <label class="segmented-option">
                  <input type="radio" name="curve-type" value="weierstrass" checked />
                  <span>Weierstrass</span>
                </label>
                <label class="segmented-option">
                  <input type="radio" name="curve-type" value="montgomery" />
                  <span>Montgomery</span>
                </label>
              </div>
              <span class="equation-format" id="curve-type-format" aria-live="polite">y² = x³ + ax + b</span>
            </div>

            <div class="control-grid">
              <label class="control-group" for="a-control" data-learning-anchor="coefficient-a">
                <span class="control-row">
                  <span id="a-control-label">a coefficient</span>
                  <output id="a-value" for="a-control">1</output>
                </span>
                <input id="a-control" type="range" min="0" max="20" step="1" value="1" />
              </label>

              <label class="control-group" for="b-control" data-learning-anchor="coefficient-b">
                <span class="control-row">
                  <span id="b-control-label">b coefficient</span>
                  <output id="b-value" for="b-control">1</output>
                </span>
                <input id="b-control" type="range" min="0" max="20" step="1" value="1" />
              </label>
            </div>
          </div>
        </details>
        <div class="control-group curve-prime-control" data-learning-anchor="prime-modulus">
          <label class="control-row" for="prime-control">
            <span>Prime modulus</span>
            <output id="prime-value" for="prime-control">29</output>
          </label>
          <input id="prime-control" type="range" min="0" max="23" step="1" value="9" />
        </div>
        <div class="control-group compact curve-title-stats">
          <div data-learning-anchor="group-order">
            <span class="control-label" id="point-count-label">Group order</span>
            <strong id="point-count">0</strong>
          </div>
          <div data-learning-anchor="curve-check">
            <span class="control-label" id="curve-check-label">Discriminant</span>
            <strong id="discriminant-status">0</strong>
          </div>
        </div>
      </div>

      <div class="curve-stage-panel">
        <div class="curve-canvas-shell" data-learning-anchor="torus">
          <canvas id="curve-canvas" aria-label="3D torus visualization of an elliptic curve over a finite field"></canvas>
          <div class="curve-point-tooltip" id="point-tooltip" role="status" aria-live="polite" hidden>
            <span class="curve-point-tooltip-label">Rational point</span>
            <div class="curve-point-tooltip-value">
              <strong id="point-tooltip-coordinates">(0, 0)</strong>
              <span class="curve-point-tooltip-field" id="point-tooltip-field">in F_p</span>
            </div>
          </div>
          <details class="curve-legend" data-learning-anchor="layers">
            <summary aria-label="Layer legend" title="Layer legend">
              <svg class="curve-legend-icon" viewBox="0 0 512 512" aria-hidden="true" focusable="false">
                <path d="M512 176c0 97.2-78.8 176-176 176-11.2 0-22.2-1.1-32.8-3.1l-24 27A24 24 0 0 1 261.2 384H224v40c0 13.3-10.7 24-24 24h-40v40c0 13.3-10.7 24-24 24H24c-13.3 0-24-10.7-24-24v-78.1c0-6.4 2.5-12.5 7-17l161.8-161.8A176 176 0 1 1 512 176ZM384 80a48 48 0 1 0 0 96 48 48 0 0 0 0-96Z" />
              </svg>
              <span class="sr-only">Layer legend</span>
            </summary>
            <div class="curve-legend-items">
              <label class="curve-legend-item curve-legend-toggle" data-learning-anchor="torus-surface">
                <input id="torus-surface-toggle" type="checkbox" checked />
                <span class="legend-swatch legend-swatch-surface" aria-hidden="true"></span>
                <span>Torus surface</span>
                <span class="switch-track" aria-hidden="true"></span>
              </label>
              <label class="curve-legend-item curve-legend-toggle" data-learning-anchor="trace">
                <input id="trace-toggle" type="checkbox" checked />
                <span class="legend-swatch legend-swatch-line legend-swatch-trace" aria-hidden="true"></span>
                <span>Real lift trace</span>
                <span class="switch-track" aria-hidden="true"></span>
              </label>
              <label class="curve-legend-item curve-legend-toggle" data-learning-anchor="lattice">
                <input id="lattice-toggle" type="checkbox" checked />
                <span class="legend-swatch legend-swatch-lattice" aria-hidden="true"></span>
                <span>Finite field lattice</span>
                <span class="switch-track" aria-hidden="true"></span>
              </label>
              <label class="curve-legend-item curve-legend-toggle" data-learning-anchor="x-cycle">
                <input id="x-zero-cycle-toggle" type="checkbox" checked />
                <span class="legend-swatch legend-swatch-line legend-swatch-purple" aria-hidden="true"></span>
                <span>x = 0 coordinate cycle</span>
                <span class="switch-track" aria-hidden="true"></span>
              </label>
              <label class="curve-legend-item curve-legend-toggle" data-learning-anchor="y-cycle">
                <input id="y-zero-cycle-toggle" type="checkbox" checked />
                <span class="legend-swatch legend-swatch-line legend-swatch-red" aria-hidden="true"></span>
                <span>y = 0 coordinate cycle</span>
                <span class="switch-track" aria-hidden="true"></span>
              </label>
              <label class="curve-legend-item curve-legend-toggle" data-learning-anchor="operation-guide">
                <input id="operation-guide-toggle" type="checkbox" checked />
                <span class="legend-swatch legend-swatch-line legend-swatch-rainbow-guide" aria-hidden="true"></span>
                <span>Wrapped operation guide</span>
                <span class="switch-track" aria-hidden="true"></span>
              </label>
              <label class="curve-legend-item curve-legend-toggle" data-learning-anchor="rational-points">
                <input id="points-toggle" type="checkbox" checked />
                <span class="legend-swatch legend-swatch-point" aria-hidden="true"></span>
                <span>Rational points in F<sub>p</sub></span>
                <span class="switch-track" aria-hidden="true"></span>
              </label>
            </div>
          </details>
          <div class="curve-stage-actions">
            <button type="button" class="curve-play-button" id="curve-play" aria-label="Play real lift trace" data-learning-anchor="trace-playback">
              <span class="play-icon" aria-hidden="true"></span>
            </button>
            <div class="curve-playback-controls" id="curve-playback-controls" hidden>
              <details class="curve-stage-setting">
                <summary class="curve-stage-setting-toggle" aria-label="x-period controls" aria-controls="wrap-settings" title="Number of x-periods shown in the real-lift trace">
                  <span class="curve-stage-setting-icon" aria-hidden="true">
                    <svg viewBox="0 0 24 24" focusable="false">
                      <path d="m2 9 3-3 3 3" />
                      <path d="M13 18H7a2 2 0 0 1-2-2V6" />
                      <path d="m22 15-3 3-3-3" />
                      <path d="M11 6h6a2 2 0 0 1 2 2v10" />
                    </svg>
                  </span>
                  <span class="sr-only">x-periods</span>
                </summary>
                <label class="control-group curve-stage-setting-panel" id="wrap-settings" for="wrap-control">
                  <span class="control-row">
                    <span title="Number of x-periods shown in the real-lift trace">x-periods</span>
                    <output id="wrap-value" for="wrap-control">4</output>
                  </span>
                  <input id="wrap-control" type="range" min="1" max="8" step="1" value="4" />
                </label>
              </details>

              <details class="curve-stage-setting">
                <summary class="curve-stage-setting-toggle" aria-label="Speed controls" aria-controls="speed-settings" title="Speed">
                  <span class="curve-stage-setting-icon" aria-hidden="true">
                    <svg viewBox="0 0 24 24" focusable="false">
                      <path d="M4 15a8 8 0 1 1 16 0" />
                      <path d="M12 15l4-5" />
                      <path d="M12 15h.01" />
                    </svg>
                  </span>
                  <span class="sr-only">Speed</span>
                </summary>
                <label class="control-group curve-stage-setting-panel" id="speed-settings" for="speed-control">
                  <span class="control-row">
                    <span>Speed</span>
                    <output id="speed-value" for="speed-control">1.0x</output>
                  </span>
                  <input id="speed-control" type="range" min="0.2" max="2.4" step="0.1" value="1" />
                </label>
              </details>
            </div>
          </div>
        </div>
      </div>

      <div class="curve-layout-divider" id="curve-layout-divider" role="separator" aria-label="Resize visualization and operation panel" aria-orientation="vertical" tabindex="0"></div>

      <aside class="curve-controls" aria-label="Visualization controls">
        <section class="operation-panel" id="operation-panel" aria-label="Point operation visualization" data-learning-anchor="operations">
          <strong class="sr-only" id="operation-title">P + Q</strong>
          <span class="sr-only" id="operation-status" aria-live="polite">Select P or Q</span>

          <div class="operation-panel-body">
            <div class="operation-panel-topline">
              <span class="control-label" id="operation-toggle-label">Point operations</span>
              <label class="switch-control operation-toggle-control" for="operation-toggle" title="Hide point operations">
                <input id="operation-toggle" type="checkbox" checked aria-labelledby="operation-toggle-label" />
                <span class="switch-track" aria-hidden="true"></span>
              </label>
            </div>
            <div class="operation-tabs" role="group" aria-label="Operation type" data-learning-anchor="operation-modes">
              <button type="button" class="operation-tab is-active" data-operation-mode="add" aria-pressed="true">P + Q</button>
              <button type="button" class="operation-tab" data-operation-mode="double" aria-pressed="false">2P</button>
              <button type="button" class="operation-tab" data-operation-mode="negate" aria-pressed="false">-P</button>
              <button type="button" class="operation-tab" data-operation-mode="multiply" aria-pressed="false">kP</button>
            </div>

            <label class="control-group scalar-control" for="scalar-control" data-learning-anchor="scalar">
              <span class="control-row">
                <span>Scalar</span>
                <output id="scalar-value" for="scalar-control">5P</output>
              </span>
              <input id="scalar-control" type="range" min="2" max="16" step="1" value="5" />
            </label>

            <div class="operation-point-picker" role="group" aria-label="Point selector">
              <button type="button" class="operation-select is-active" id="select-point-p" data-operation-select="p" aria-pressed="true">Set P</button>
              <button type="button" class="operation-select" id="select-point-q" data-operation-select="q" aria-pressed="false">Set Q</button>
            </div>

            <canvas id="operation-canvas" class="operation-canvas" width="360" height="260" aria-label="2D finite-field point operation visualization" data-learning-anchor="operation-canvas"></canvas>

            <div class="operation-readout" aria-live="polite">
              <div data-learning-anchor="formula">
                <span>Formula</span>
                <strong id="operation-formula">P + Q</strong>
              </div>
              <div>
                <span>P</span>
                <strong id="operation-point-p">(0, 0)</strong>
              </div>
              <div>
                <span>Q</span>
                <strong id="operation-point-q">(0, 0)</strong>
              </div>
              <div data-learning-anchor="lambda">
                <span>lambda</span>
                <strong id="operation-lambda">-</strong>
              </div>
              <div data-learning-anchor="operation-result">
                <span>Result</span>
                <strong id="operation-result">O</strong>
              </div>
            </div>
          </div>
        </section>

      </aside>
    </section>
</main>
  `;
}
