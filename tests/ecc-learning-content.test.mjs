import assert from "node:assert/strict";

import {
  LEARNING_ENTRIES,
  LEARNING_REFERENCES,
  LEARNING_TOUR_ID,
  LEARNING_TOUR_STEPS,
  LEARNING_TOUR_VERSION,
  OPERATION_TUTORIAL_SUBSTEPS,
  learningEntryById
} from "../src/js/learning-content.js";
import { formatInlineMathText } from "../src/js/inline-math.js";

assert.equal(LEARNING_TOUR_ID, "ecc-learning-tour");
assert.equal(LEARNING_TOUR_VERSION, 1);
assert.ok(LEARNING_ENTRIES.length >= 10);
assert.ok(LEARNING_TOUR_STEPS.length >= 10);
assert.ok(OPERATION_TUTORIAL_SUBSTEPS.length >= 5);

const entryIds = new Set();
for (const entry of LEARNING_ENTRIES) {
  assert.ok(entry.id, "entry should have an id");
  assert.ok(!entryIds.has(entry.id), `duplicate learning entry id: ${entry.id}`);
  entryIds.add(entry.id);

  assert.ok(entry.anchorSelector, `${entry.id} should have an anchor selector`);
  assert.ok(entry.title, `${entry.id} should have a title`);
  assert.ok(entry.plainExplanation, `${entry.id} should have a plain explanation`);
  assert.ok(entry.whyItMatters, `${entry.id} should explain why it matters`);
  assert.ok(entry.deeperExplanation, `${entry.id} should have deeper explanation copy`);

  for (const referenceKey of entry.references || []) {
    assert.ok(LEARNING_REFERENCES[referenceKey], `${entry.id} references missing key ${referenceKey}`);
  }
}

for (const stepId of LEARNING_TOUR_STEPS) {
  assert.ok(entryIds.has(stepId), `tour step ${stepId} should map to a learning entry`);
  assert.equal(learningEntryById(stepId).id, stepId);
}

const substepIds = new Set();
for (const substep of OPERATION_TUTORIAL_SUBSTEPS) {
  assert.ok(substep.id, "operation tutorial substep should have an id");
  assert.ok(!substepIds.has(substep.id), `duplicate operation substep id: ${substep.id}`);
  substepIds.add(substep.id);
  assert.ok(substep.label, `${substep.id} should have a label`);
  assert.ok(substep.text, `${substep.id} should have text`);
}

assert.equal(formatInlineMathText("\\mathbb{F}_p = \\{0,1,\\ldots,p-1\\}"), "\u{1D53D}\u209a = {0,1,\u2026,p\u22121}");
assert.equal(formatInlineMathText("\\bmod\\ p"), "mod p");
assert.equal(formatInlineMathText("\\lambda"), "\u03bb");

for (const entry of LEARNING_ENTRIES) {
  for (const section of ["plainExplanation", "whyItMatters", "deeperExplanation"]) {
    const content = entry[section];
    const chunks = Array.isArray(content) ? content : [content];

    for (const chunk of chunks) {
      if (chunk?.math) {
        assert.ok(!formatInlineMathText(chunk.math).includes("\\"), `${entry.id} ${section} should not leak raw LaTeX`);
      }
    }
  }
}

console.log("ECC learning content tests passed");
