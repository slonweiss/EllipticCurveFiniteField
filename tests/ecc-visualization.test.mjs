import assert from "node:assert/strict";

import { CURVE_TYPES, primes } from "../src/js/constants.js";
import {
  computeDiscriminant,
  computeFinitePoints,
  computeGeometry,
  isFiniteCurvePoint,
  normalizeCurveParameters
} from "../src/js/geometry.js";
import { addAffinePoints, negateAffinePoint } from "../src/js/curve-math.js";
import {
  findDefaultOperationPair,
  getOperationComputation,
  sampleOperationSurfaceSegments
} from "../src/js/operation-model.js";
import { affineFromFieldPoint, pointKey } from "../src/js/math.js";

const palette = {
  grid: "rgba(0,0,0,.2)",
  magenta: "#a0a",
  red: "#a00"
};

function affinePoints(p, a, b, curveType) {
  return computeFinitePoints(p, a, b, curveType).map(affineFromFieldPoint);
}

function pointKeys(points) {
  return points.map((point) => pointKey(point.x, point.y)).sort();
}

function assertPointSetsEqual(left, right) {
  assert.deepEqual(pointKeys(left), pointKeys(right));
}

function assertTraceEqual(left, right) {
  assert.equal(left.curveUpper.length, right.curveUpper.length);
  assert.equal(left.curveLower.length, right.curveLower.length);

  for (let index = 0; index < left.curveUpper.length; index += 1) {
    for (const branch of ["curveUpper", "curveLower"]) {
      const a = left[branch][index];
      const b = right[branch][index];
      assert.equal(Boolean(a), Boolean(b));

      if (!a || !b) {
        continue;
      }

      assert.equal(a.t, b.t);
      assert.ok(Math.abs(a.x - b.x) < 1e-10);
      assert.ok(Math.abs(a.y - b.y) < 1e-10);
      assert.ok(Math.abs(a.z - b.z) < 1e-10);
      assert.ok(Math.abs(a.fieldX - b.fieldX) < 1e-10);
      assert.ok(Math.abs(a.fieldY - b.fieldY) < 1e-10);
    }
  }
}

function testCoefficientNormalization() {
  assert.deepEqual(normalizeCurveParameters(5, 6, 11), { a: 1, b: 1 });
  assert.deepEqual(normalizeCurveParameters(29, 1, 2), { a: 1, b: 2 });

  const bOne = computeGeometry({
    p: 5,
    a: 0,
    b: 1,
    wraps: 2,
    curveType: "weierstrass",
    palette
  });
  const bSix = computeGeometry({
    p: 5,
    a: 0,
    b: 6,
    wraps: 2,
    curveType: "weierstrass",
    palette
  });

  assert.equal(bSix.a, 0);
  assert.equal(bSix.b, 1);
  assert.equal(bSix.discriminant, bOne.discriminant);
  assert.equal(bSix.pointCount, bOne.pointCount);
  assertPointSetsEqual(bSix.fieldPoints.map(affineFromFieldPoint), bOne.fieldPoints.map(affineFromFieldPoint));
  assertTraceEqual(bSix, bOne);
}

function testDefaultExamples() {
  const weierstrass = computeGeometry({
    p: 29,
    a: 1,
    b: 1,
    wraps: 4,
    curveType: "weierstrass",
    palette
  });

  assert.equal(weierstrass.pointCount, 35);
  assert.equal(weierstrass.groupOrder, 36);
  assert.equal(weierstrass.discriminant, 2);

  const operation = addAffinePoints(
    { x: 11, y: 3 },
    { x: 16, y: 16 },
    29,
    1,
    "weierstrass",
    1
  );

  assert.deepEqual(operation.result, { x: 25, y: 7 });
}

function testCurveRegistry() {
  assert.deepEqual(Object.keys(CURVE_TYPES).sort(), ["montgomery", "weierstrass"]);
}

function testWrappedOperationGuides() {
  for (const curveType of ["weierstrass", "montgomery"]) {
    const p = 29;
    const a = 1;
    const b = 1;
    const geometry = computeGeometry({ p, a, b, wraps: 4, curveType, palette });
    const pair = findDefaultOperationPair({ geometry, p, curveType, a, b });
    const operation = getOperationComputation({
      state: {
        operationP: pair.p,
        operationQ: pair.q,
        operationMode: "add",
        operationScalar: 5,
        a,
        b
      },
      geometry,
      p,
      curveType
    });
    const surfaceSegments = sampleOperationSurfaceSegments(operation.lineSegments, p);
    const reflectionSurfaceSegments = sampleOperationSurfaceSegments(operation.reflectionSegments, p);

    assert.equal(operation.unavailable, undefined);
    assert.deepEqual(operation.negativeResult, negateAffinePoint(operation.result, p, curveType));
    assert.ok(operation.lineSegments.length > 0, `${curveType} should produce wrapped guide segments`);
    assert.ok(surfaceSegments.length > 0, `${curveType} should sample guide segments onto the torus`);
    assert.ok(operation.reflectionSegments.length > 0, `${curveType} should expose wrapped inverse segments`);
    assert.ok(reflectionSurfaceSegments.length > 0, `${curveType} should sample inverse segments onto the torus`);
  }
}

function testOperationClosure() {
  const summaries = {
    weierstrass: { pairs: 0, verticalOrNoInverse: 0 },
    montgomery: { pairs: 0, verticalOrNoInverse: 0 }
  };

  for (const curveType of ["weierstrass", "montgomery"]) {
    for (const p of primes) {
      for (let rawA = 0; rawA <= 20; rawA += 1) {
        for (let rawB = 0; rawB <= 20; rawB += 1) {
          const { a, b } = normalizeCurveParameters(p, rawA, rawB);

          if (computeDiscriminant(p, a, b, curveType) === 0) {
            continue;
          }

          const points = affinePoints(p, a, b, curveType);
          for (const left of points) {
            const inverse = negateAffinePoint(left, p, curveType);
            assert.ok(isFiniteCurvePoint(inverse.x, inverse.y, p, a, b, curveType));

            for (const right of points) {
              const operation = addAffinePoints(left, right, p, a, curveType, b);
              summaries[curveType].pairs += 1;

              if (!operation.result) {
                summaries[curveType].verticalOrNoInverse += 1;
                assert.ok(["vertical", "no-inverse"].includes(operation.reason));
                continue;
              }

              assert.ok(isFiniteCurvePoint(operation.result.x, operation.result.y, p, a, b, curveType));
            }
          }
        }
      }
    }
  }

  assert.ok(summaries.weierstrass.pairs > 0);
  assert.ok(summaries.montgomery.pairs > 0);
}

testCoefficientNormalization();
testDefaultExamples();
testCurveRegistry();
testWrappedOperationGuides();
testOperationClosure();

console.log("ECC visualization accuracy tests passed");
