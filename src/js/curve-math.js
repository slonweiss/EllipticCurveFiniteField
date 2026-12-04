import { mod, modInverse, sameAffinePoint } from "./math.js";

export function isInverseAffinePoint(left, right, p) {
  if (!left || !right) {
    return false;
  }

  return left.x === right.x && mod(left.y + right.y, p) === 0;
}

export function negateAffinePoint(point, p) {
  if (!point) {
    return null;
  }

  return {
    x: point.x,
    y: mod(-point.y, p)
  };
}

function identityOperationResult(result, reason, base = result) {
  return {
    result,
    reason,
    base,
    numerator: null,
    denominator: null,
    inverse: null,
    lambda: null
  };
}

export function addWeierstrassAffinePoints(left, right, p, a) {
  if (!left) {
    return identityOperationResult(right, "identity-left");
  }

  if (!right) {
    return identityOperationResult(left, "identity-right");
  }

  if (isInverseAffinePoint(left, right, p)) {
    return {
      result: null,
      reason: "vertical",
      base: left,
      numerator: null,
      denominator: null,
      inverse: null,
      lambda: null
    };
  }

  const isDoubling = sameAffinePoint(left, right);
  const numerator = isDoubling
    ? mod((3 * left.x * left.x) + a, p)
    : mod(right.y - left.y, p);
  const denominator = isDoubling
    ? mod(2 * left.y, p)
    : mod(right.x - left.x, p);
  const inverse = modInverse(denominator, p);

  if (inverse === null) {
    return {
      result: null,
      reason: "no-inverse",
      base: left,
      numerator,
      denominator,
      inverse: null,
      lambda: null
    };
  }

  const lambda = mod(numerator * inverse, p);
  const x = mod((lambda * lambda) - left.x - right.x, p);
  const y = mod((lambda * (left.x - x)) - left.y, p);

  return {
    result: { x, y },
    reason: isDoubling ? "double" : "add",
    base: left,
    numerator,
    denominator,
    inverse,
    lambda,
    guideType: "chord"
  };
}

export function addMontgomeryAffinePoints(left, right, p, a, b) {
  if (!left) {
    return identityOperationResult(right, "identity-left");
  }

  if (!right) {
    return identityOperationResult(left, "identity-right");
  }

  if (isInverseAffinePoint(left, right, p)) {
    return {
      result: null,
      reason: "vertical",
      base: left,
      numerator: null,
      denominator: null,
      inverse: null,
      lambda: null,
      guideType: "chord"
    };
  }

  const isDoubling = sameAffinePoint(left, right);
  const numerator = isDoubling
    ? mod((3 * left.x * left.x) + (2 * a * left.x) + 1, p)
    : mod(right.y - left.y, p);
  const denominator = isDoubling
    ? mod(2 * b * left.y, p)
    : mod(right.x - left.x, p);
  const inverse = modInverse(denominator, p);

  if (inverse === null) {
    return {
      result: null,
      reason: "no-inverse",
      base: left,
      numerator,
      denominator,
      inverse: null,
      lambda: null,
      guideType: "chord"
    };
  }

  const lambda = mod(numerator * inverse, p);
  const x = mod((b * lambda * lambda) - a - left.x - right.x, p);
  const y = mod((lambda * (left.x - x)) - left.y, p);

  return {
    result: { x, y },
    reason: isDoubling ? "double" : "add",
    base: left,
    numerator,
    denominator,
    inverse,
    lambda,
    guideType: "chord"
  };
}

export function addAffinePoints(left, right, p, a, curveType, b) {
  if (curveType === "montgomery") {
    return addMontgomeryAffinePoints(left, right, p, a, b);
  }

  return addWeierstrassAffinePoints(left, right, p, a);
}

export function multiplyAffinePoint(point, scalar, p, a, curveType, b) {
  let n = Math.max(0, Math.floor(scalar));
  let result = null;
  let addend = point;
  const steps = [];

  while (n > 0) {
    if (n % 2 === 1) {
      const operation = addAffinePoints(result, addend, p, a, curveType, b);
      steps.push({
        type: "add",
        left: result,
        right: addend,
        result: operation.result,
        operation
      });
      result = operation.result;
    }

    n = Math.floor(n / 2);

    if (n > 0) {
      const operation = addAffinePoints(addend, addend, p, a, curveType, b);
      steps.push({
        type: "double",
        left: addend,
        right: addend,
        result: operation.result,
        operation
      });
      addend = operation.result;
    }
  }

  return { result, steps };
}
