const COMMAND_TEXT = new Map([
  ["bmod", "mod"],
  ["cdot", "\u00b7"],
  ["equiv", "\u2261"],
  ["lambda", "\u03bb"],
  ["ldots", "\u2026"],
  ["neq", "\u2260"],
  ["times", "\u00d7"]
]);

const DOUBLE_STRUCK = new Map([
  ["F", "\u{1D53D}"]
]);

const SUBSCRIPT = new Map([
  ["0", "\u2080"],
  ["1", "\u2081"],
  ["2", "\u2082"],
  ["3", "\u2083"],
  ["4", "\u2084"],
  ["5", "\u2085"],
  ["6", "\u2086"],
  ["7", "\u2087"],
  ["8", "\u2088"],
  ["9", "\u2089"],
  ["+", "\u208a"],
  ["-", "\u208b"],
  ["=", "\u208c"],
  ["(", "\u208d"],
  [")", "\u208e"],
  ["a", "\u2090"],
  ["e", "\u2091"],
  ["h", "\u2095"],
  ["i", "\u1d62"],
  ["j", "\u2c7c"],
  ["k", "\u2096"],
  ["l", "\u2097"],
  ["m", "\u2098"],
  ["n", "\u2099"],
  ["o", "\u2092"],
  ["p", "\u209a"],
  ["r", "\u1d63"],
  ["s", "\u209b"],
  ["t", "\u209c"],
  ["u", "\u1d64"],
  ["v", "\u1d65"],
  ["x", "\u2093"]
]);

const SUPERSCRIPT = new Map([
  ["0", "\u2070"],
  ["1", "\u00b9"],
  ["2", "\u00b2"],
  ["3", "\u00b3"],
  ["4", "\u2074"],
  ["5", "\u2075"],
  ["6", "\u2076"],
  ["7", "\u2077"],
  ["8", "\u2078"],
  ["9", "\u2079"],
  ["+", "\u207a"],
  ["-", "\u207b"],
  ["=", "\u207c"],
  ["(", "\u207d"],
  [")", "\u207e"],
  ["i", "\u2071"],
  ["n", "\u207f"]
]);

function appendText(tokens, value) {
  if (!value) {
    return;
  }

  const previous = tokens[tokens.length - 1];
  if (previous?.type === "text") {
    previous.value += value;
    return;
  }

  tokens.push({ type: "text", value });
}

function readCommandName(source, index) {
  let end = index;
  while (end < source.length && /[A-Za-z]/.test(source[end])) {
    end += 1;
  }

  return {
    name: source.slice(index, end),
    end
  };
}

function readBracedGroup(source, index) {
  if (source[index] !== "{") {
    return null;
  }

  let depth = 0;
  for (let cursor = index; cursor < source.length; cursor += 1) {
    const char = source[cursor];
    if (char === "\\") {
      cursor += 1;
      continue;
    }

    if (char === "{") {
      depth += 1;
    } else if (char === "}") {
      depth -= 1;
      if (depth === 0) {
        return {
          value: source.slice(index + 1, cursor),
          end: cursor + 1
        };
      }
    }
  }

  return null;
}

function readScriptValue(source, index) {
  const group = readBracedGroup(source, index);
  if (group) {
    return group;
  }

  if ((source[index] === "-" || source[index] === "+") && /\d/.test(source[index + 1] || "")) {
    let end = index + 2;
    while (end < source.length && /\d/.test(source[end])) {
      end += 1;
    }

    return {
      value: source.slice(index, end),
      end
    };
  }

  if (source[index] === "\\") {
    const { name, end } = readCommandName(source, index + 1);
    return {
      value: source.slice(index, end),
      end
    };
  }

  if (index < source.length) {
    return {
      value: source[index],
      end: index + 1
    };
  }

  return null;
}

function formatMathbb(value) {
  return Array.from(value, (char) => DOUBLE_STRUCK.get(char) || char).join("");
}

function parseInlineMath(source) {
  const tokens = [];
  let index = 0;

  while (index < source.length) {
    const char = source[index];

    if (char === "\\") {
      const escaped = source[index + 1];
      if (escaped === " " || escaped === "{" || escaped === "}") {
        appendText(tokens, escaped);
        index += 2;
        continue;
      }

      const { name, end } = readCommandName(source, index + 1);
      if (!name) {
        index += 1;
        continue;
      }

      const group = readBracedGroup(source, end);
      if (name === "mathbb" && group) {
        appendText(tokens, formatMathbb(group.value));
        index = group.end;
        continue;
      }

      appendText(tokens, COMMAND_TEXT.get(name) || name);
      index = end;
      continue;
    }

    if (char === "_" || char === "^") {
      const script = readScriptValue(source, index + 1);
      if (script) {
        tokens.push({
          type: char === "_" ? "sub" : "sup",
          children: parseInlineMath(script.value)
        });
        index = script.end;
        continue;
      }
    }

    appendText(tokens, char === "-" ? "\u2212" : char);
    index += 1;
  }

  return tokens;
}

function scriptToText(tokens, variant) {
  const plain = tokensToText(tokens);
  const map = variant === "sub" ? SUBSCRIPT : SUPERSCRIPT;
  return Array.from(plain, (char) => map.get(char) || char).join("");
}

function tokensToText(tokens) {
  return tokens.map((token) => {
    if (token.type === "sub") {
      return scriptToText(token.children, "sub");
    }

    if (token.type === "sup") {
      return scriptToText(token.children, "sup");
    }

    return token.value;
  }).join("");
}

function appendTokens(parent, tokens) {
  const doc = parent.ownerDocument;

  for (const token of tokens) {
    if (token.type === "text") {
      parent.appendChild(doc.createTextNode(token.value));
      continue;
    }

    const script = doc.createElement(token.type);
    appendTokens(script, token.children);
    parent.appendChild(script);
  }
}

export function formatInlineMathText(source) {
  return tokensToText(parseInlineMath(source));
}

export function appendInlineMath(parent, source) {
  appendTokens(parent, parseInlineMath(source));
}
