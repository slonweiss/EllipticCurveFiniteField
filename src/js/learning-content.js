export const LEARNING_TOUR_ID = "ecc-learning-tour";
export const LEARNING_TOUR_VERSION = 1;

export const LEARNING_REFERENCES = {
  rfc6090: {
    label: "RFC 6090: Fundamental ECC algorithms",
    url: "https://datatracker.ietf.org/doc/html/rfc6090"
  },
  rfc7748: {
    label: "RFC 7748: Curve25519 and Curve448",
    url: "https://datatracker.ietf.org/doc/html/rfc7748"
  },
  sec1: {
    label: "SEC 1 v2: Elliptic Curve Cryptography",
    url: "https://www.secg.org/sec1-v2.pdf"
  },
  fips1865: {
    label: "NIST FIPS 186-5",
    url: "https://nvlpubs.nist.gov/nistpubs/FIPS/NIST.FIPS.186-5.pdf"
  },
  finiteFields: {
    label: "Jeremy Kun: Finite fields primer",
    url: "https://www.jeremykun.com/2014/02/26/finite-fields-a-primer/"
  },
  modularArithmetic: {
    label: "Khan Academy: Modular arithmetic",
    url: "https://www.khanacademy.org/computing/computer-science/cryptography/modarithmetic/a/what-is-modular-arithmetic"
  },
  safeCurves: {
    label: "SafeCurves: Field criteria",
    url: "https://safecurves.cr.yp.to/field.html"
  }
};

export const LEARNING_ENTRIES = [
  {
    id: "overview",
    anchorSelector: "[data-learning-anchor='overview']",
    title: "What this page shows",
    plainExplanation: "This page visualizes elliptic curves over finite fields. The big canvas wraps modular coordinates onto a torus, and the side panel shows how points are added.",
    whyItMatters: "ECC turns repeated point addition into a one-way-looking operation: easy to compute forward, hard to reverse at cryptographic sizes.",
    deeperExplanation: "Real elliptic curves are smooth geometric objects, but cryptographic curves usually use coordinates modulo a prime. This page keeps both intuitions visible: a real lift trace and the finite set of valid field points.",
    references: ["rfc6090", "sec1"]
  },
  {
    id: "prime-modulus",
    anchorSelector: "[data-learning-anchor='prime-modulus']",
    title: "Prime modulus and F_p",
    plainExplanation: [
      "The prime field ",
      { math: "\\mathbb{F}_p = \\{0,1,\\ldots,p-1\\}" },
      " uses arithmetic modulo ",
      { math: "p" },
      ": after an operation, reduce the result with ",
      { math: "\\bmod\\ p" },
      ". The page uses prime ",
      { math: "p" },
      " values so every nonzero element has a modular inverse."
    ],
    whyItMatters: [
      "Point addition needs division when computing the slope ",
      { math: "\\lambda" },
      ". In ",
      { math: "\\mathbb{F}_p" },
      ", division by any nonzero element is well-defined."
    ],
    deeperExplanation: [
      "A finite field is a finite number system where addition, subtraction, multiplication, and division by nonzero values all stay inside the set. The prime field ",
      { math: "\\mathbb{F}_p" },
      " is the simplest finite field used in ECC."
    ],
    references: ["finiteFields", "modularArithmetic", "safeCurves"]
  },
  {
    id: "equation",
    anchorSelector: "[data-learning-anchor='equation']",
    title: "Curve equation",
    plainExplanation: "The equation decides which coordinate pairs count as points on the curve. A point is valid when its x and y values satisfy the equation modulo p.",
    whyItMatters: "ECC security depends on the algebraic structure created by this equation and the finite field.",
    deeperExplanation: "Short Weierstrass and Montgomery forms are two common ways to describe elliptic curves. They use different formulas but both can support a group law on nonsingular curves.",
    references: ["rfc6090", "rfc7748", "sec1"],
    tourAction: "openEquation"
  },
  {
    id: "curve-type",
    anchorSelector: "[data-learning-anchor='curve-type']",
    title: "Curve type",
    plainExplanation: "Weierstrass and Montgomery are two families of curve equations. Switching type changes the formula and therefore which points satisfy it.",
    whyItMatters: "Real ECC systems choose curve forms for security, efficiency, and implementation properties.",
    deeperExplanation: "Weierstrass form is a broad standard form for elliptic curves. Montgomery curves are important in modern protocols because they can support efficient scalar multiplication formulas.",
    references: ["rfc7748", "sec1"],
    tourAction: "openEquation"
  },
  {
    id: "coefficients",
    anchorSelector: "[data-learning-anchor='coefficient-a']",
    title: "Curve coefficients",
    plainExplanation: "The coefficients change the shape of the curve and the set of valid finite-field points. The displayed values are reduced modulo p when needed.",
    whyItMatters: "Not every coefficient choice gives a usable cryptographic curve. Singular curves break the group law this visualization depends on.",
    deeperExplanation: "For a usable elliptic curve, the equation must be nonsingular. Informally, that means the curve has no cusp or self-intersection, so tangent and chord operations behave consistently.",
    references: ["rfc6090", "sec1"],
    tourAction: "openEquation"
  },
  {
    id: "group-order",
    anchorSelector: "[data-learning-anchor='group-order']",
    title: "Group order",
    plainExplanation: "The group order is the number of finite-field curve points plus the point at infinity, written O.",
    whyItMatters: "Cryptographic curves need carefully chosen group orders because scalar multiplication moves through this finite group.",
    deeperExplanation: "The point at infinity acts like zero for elliptic-curve addition. In production ECC, subgroup size and cofactors are security-critical details.",
    references: ["rfc6090", "safeCurves"]
  },
  {
    id: "curve-check",
    anchorSelector: "[data-learning-anchor='curve-check']",
    title: "Discriminant and singular curves",
    plainExplanation: "This check tells you whether the selected curve is singular. A singular curve has a broken shape, so point operations are not available.",
    whyItMatters: "ECC needs the points to form a clean algebraic group. Singular curves do not give the intended security model.",
    deeperExplanation: "For Weierstrass curves, a nonzero discriminant is the standard nonsingularity test. Montgomery curves have their own equivalent constraints.",
    references: ["sec1"]
  },
  {
    id: "torus",
    anchorSelector: "[data-learning-anchor='torus']",
    title: "Why a torus?",
    plainExplanation: "Modulo arithmetic wraps coordinates around. The torus turns that wrapping into a continuous surface you can rotate and inspect.",
    whyItMatters: "The torus makes field wraparound visible instead of hiding it behind formulas.",
    deeperExplanation: "The horizontal and vertical coordinate cycles show how x and y wrap independently. The finite points sit on this wrapped modular coordinate system.",
    references: ["modularArithmetic"]
  },
  {
    id: "trace",
    anchorSelector: "[data-learning-anchor='trace']",
    title: "Real lift trace",
    plainExplanation: "The real lift trace shows a smooth real-valued curve before values are reduced back into the finite field.",
    whyItMatters: "It gives a geometric bridge between familiar curve pictures and the modular points used by ECC.",
    deeperExplanation: "The trace is not itself the finite-field curve. It is a visual aid for seeing how the equation behaves as coordinates wrap.",
    references: ["rfc6090"]
  },
  {
    id: "lattice",
    anchorSelector: "[data-learning-anchor='lattice']",
    title: "Finite-field lattice",
    plainExplanation: "The lattice marks the possible x and y residues in F_p. Valid curve points are only the lattice locations that satisfy the equation.",
    whyItMatters: "ECC works with discrete points, not every location on a continuous curve.",
    deeperExplanation: "For each x value, the equation determines whether there are zero, one, or two matching y values in the field.",
    references: ["finiteFields", "modularArithmetic"]
  },
  {
    id: "rational-points",
    anchorSelector: "[data-learning-anchor='rational-points']",
    title: "Rational points",
    plainExplanation: "The highlighted dots are the curve points in F_p. Hovering or selecting a dot shows its coordinates.",
    whyItMatters: "These points are the objects that get added, doubled, and multiplied in ECC.",
    deeperExplanation: "In this finite-field setting, rational point means a solution whose coordinates live in the selected field.",
    references: ["rfc6090", "sec1"]
  },
  {
    id: "operations",
    anchorSelector: "[data-learning-anchor='operations']",
    title: "Point operations",
    plainExplanation: "The side panel shows the group law: add two points, double one point, negate a point, or multiply by a scalar.",
    whyItMatters: "Public-key ECC is built from scalar multiplication, which is repeated use of these point operations.",
    deeperExplanation: "The operation guide line shows the chord or tangent, then the result is reflected to get the final sum.",
    references: ["rfc6090", "sec1"],
    tourAction: "prepareOperation"
  },
  {
    id: "operation-walkthrough",
    anchorSelector: "[data-learning-anchor='operation-canvas']",
    title: "P + Q walkthrough",
    plainExplanation: "For P + Q, draw the line through P and Q, follow it through modular wraparound, find the next intersection, then negate that point to get R.",
    whyItMatters: "This is the core visual rule behind elliptic-curve addition.",
    deeperExplanation: "The slope is computed modulo p, so the line can wrap across the finite-field square. The negation step mirrors the intersection in the field's y direction.",
    references: ["rfc6090", "sec1"],
    tourAction: "operationWalkthrough"
  },
  {
    id: "lambda",
    anchorSelector: "[data-learning-anchor='lambda']",
    title: "Lambda and modular division",
    plainExplanation: "Lambda is the slope used by the point operation. Division is done by multiplying by a modular inverse.",
    whyItMatters: "This is why p is prime: the denominator needs an inverse whenever it is nonzero.",
    deeperExplanation: "If the denominator is d, the inverse d^-1 is the number that makes d * d^-1 congruent to 1 modulo p.",
    references: ["finiteFields", "rfc6090"],
    tourAction: "operationLambda"
  },
  {
    id: "scalar",
    anchorSelector: "[data-learning-anchor='scalar']",
    title: "Scalar multiplication",
    plainExplanation: "kP means adding P to itself k times. Real ECC uses very large k values.",
    whyItMatters: "Scalar multiplication is easy to compute, but recovering k from P and kP is the hard problem ECC relies on.",
    deeperExplanation: "Efficient implementations use double-and-add style algorithms instead of literally adding P one step at a time.",
    references: ["rfc6090", "sec1"]
  },
  {
    id: "ecc-intuition",
    anchorSelector: "[data-learning-anchor='operation-result']",
    title: "The ECC intuition",
    plainExplanation: "ECC lets someone publish a point like kP without revealing k. Computing kP is straightforward; reversing it is hard for well-chosen large curves.",
    whyItMatters: "That asymmetry is what makes elliptic-curve key exchange and signatures possible.",
    deeperExplanation: "This is the elliptic-curve discrete logarithm problem. The small fields on this page are for learning, not security.",
    references: ["rfc6090", "fips1865", "safeCurves"]
  }
];

export const LEARNING_TOUR_STEPS = [
  "overview",
  "prime-modulus",
  "equation",
  "coefficients",
  "rational-points",
  "group-order",
  "torus",
  "operations",
  "operation-walkthrough",
  "lambda",
  "ecc-intuition"
];

export const OPERATION_TUTORIAL_SUBSTEPS = [
  {
    id: "points",
    label: "Choose P and Q",
    text: "Start with two valid curve points. These are the inputs to the group operation."
  },
  {
    id: "chord",
    label: "Draw the wrapped line",
    text: "Draw the line through P and Q. In the finite field, the line wraps when it crosses an edge."
  },
  {
    id: "intersection",
    label: "Find -R",
    text: "The next curve intersection is the negative of the final result."
  },
  {
    id: "reflection",
    label: "Negate the intersection",
    text: "Reflect the intersection through the field's y direction to get R."
  },
  {
    id: "result",
    label: "Read P + Q",
    text: "The reflected point is the group-law sum R = P + Q."
  },
  {
    id: "lambda",
    label: "Connect the slope",
    text: "The readout shows lambda, including the modular inverse used instead of ordinary division."
  }
];

export function learningEntryById(id) {
  return LEARNING_ENTRIES.find((entry) => entry.id === id) || null;
}
