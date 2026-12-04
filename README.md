# ECC Visualization

Interactive browser visualization for elliptic curves over finite fields.

The tool maps finite-field points onto a 3D torus and includes controls for curve parameters, prime modulus, Weierstrass and Montgomery forms, group order/discriminant, and point operations including `P + Q`, `2P`, `-P`, and `kP`.

## Run Locally

```bash
npm install
npm run dev
```

## Use as a Package

```js
import { mountEccVisualization } from "@slonweiss/ecc-visualization";
import "@slonweiss/ecc-visualization/styles.css";

const controller = mountEccVisualization(document.getElementById("ecc-root"), {
  analytics: (eventName, params) => {
    console.log(eventName, params);
  },
  storageKeyPrefix: "my-site:"
});

// Later, if needed:
controller.destroy();
```

## Options

- `analytics(eventName, params)`: optional callback for interaction events.
- `storageKeyPrefix`: optional prefix for localStorage keys.

## Development

```bash
npm run test
npm run build
```

Legacy Wolfram/Mathematica visualization experiments from the original project are kept under `legacy/wolfram` in the public repository.

## License

MIT
