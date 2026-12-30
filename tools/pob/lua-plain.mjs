// Turns the newer LuaJIT syntax that Path of Building uses into plain Lua 5.2,
// which is what runs in the app. It follows the grammar rather than patterns, and
// stops with an error at anything it does not know, so nothing is changed quietly.

const KEYWORDS = new Set(
  "and break do else elseif end false for function goto if in local nil not or repeat return then true until while".split(
    " ",
  ),
);
const OPS = [
  "...",
  "~>>=",
  "<<=",
  ">>=",
  "..=",
  "~>>",
  "==",
  "~=",
  "<=",
  ">=",
  "!=",
  "..",
  "::",
  "->",
  "?.",
  "??",
  "&&",
  "||",
  "+=",
  "-=",
  "*=",
  "/=",
  "%=",
  "&=",
  "|=",
  "<<",
  ">>",
  ..."+-*/%^#<>=(){}[];:,.?!&|~",
];
const COMPOUND = {
  "+=": "+",
  "-=": "-",
  "*=": "*",
  "/=": "/",
  "%=": "%",
  "..=": "..",
};
const BINARY = new Set([
  "+",
  "-",
  "*",
  "/",
  "^",
  "%",
  "..",
  "<",
  "<=",
  ">",
  ">=",
  "==",
  "~=",
  "!=",
  "&&",
  "||",
  "??",
  "and",
  "or",
]);

function lex(src, file) {
  const toks = [];
  let i = src.startsWith("#") ? src.indexOf("\n") : 0;
  const start = i;
  const long = (at) => {
    const m = /^\[(=*)\[/.exec(src.slice(at, at + 40));
    if (!m) return -1;
    const close = src.indexOf(`]${m[1]}]`, at + m[0].length);
    if (close < 0) throw new Error(`${file}: open long string`);
    return close + m[1].length + 2;
  };
  while (i < src.length) {
    const c = src[i];
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    if (src.startsWith("--", i)) {
      const e = src[i + 2] === "[" ? long(i + 2) : -1;
      if (e > 0) i = e;
      else {
        const n = src.indexOf("\n", i);
        i = n < 0 ? src.length : n;
      }
      continue;
    }
    const from = i;
    let t;
    if (/[A-Za-z_\x80-\uffff]/.test(c)) {
      while (i < src.length && /[\w\x80-\uffff]/.test(src[i])) i++;
      t = KEYWORDS.has(src.slice(from, i)) ? "kw" : "name";
    } else if (/\d/.test(c) || (c === "." && /\d/.test(src[i + 1] ?? ""))) {
      const m = /^(0[xX][\da-fA-F]+(ULL|LL)?|\d*\.?\d*([eE][+-]?\d+)?)/.exec(
        src.slice(i, i + 60),
      );
      i += m[0].length;
      if (/LL$/.test(m[0]) || /\w/.test(src[i] ?? ""))
        throw new Error(`${file}: number ${src.slice(from, i + 3)}`);
      t = "num";
    } else if (c === '"' || c === "'") {
      i++;
      while (src[i] !== c) {
        if (i >= src.length) throw new Error(`${file}: open string`);
        i += src[i] === "\\" ? 2 : 1;
      }
      i++;
      t = "str";
    } else if (c === "[" && long(i) > 0) {
      i = long(i);
      t = "str";
    } else {
      const op = OPS.find((o) => src.startsWith(o, i));
      if (!op) throw new Error(`${file}: character ${c}`);
      i += op.length;
      t = "op";
    }
    toks.push({ t, v: src.slice(from, i), from, to: i });
  }
  toks.push({ t: "eof", v: "<eof>", from: src.length, to: src.length });
  return { toks, start };
}

export function plain(src, file = "?") {
  const { toks, start } = lex(src, file);
  const edits = [];
  let p = 0;
  let loops = [];
  const at = () => toks[p];
  const is = (v) => toks[p].v === v && toks[p].t !== "str";
  const fail = (what) => {
    const line = src.slice(0, at().from).split("\n").length;
    throw new Error(`${file}:${line}: ${what} at "${at().v}"`);
  };
  const eat = (v) => {
    if (!is(v)) fail(`expected ${v}`);
    p++;
  };
  const maybe = (v) => is(v) && (p++, true);
  const name = () => {
    if (at().t !== "name") fail("expected a name");
    p++;
  };
  const put = (pos, text, order = 0) =>
    edits.push({ from: pos, to: pos, text, order });
  const swap = (tok, text) =>
    edits.push({ from: tok.from, to: tok.to, text, order: 0 });
  const last = () => toks[p - 1].to;

  function block(ends) {
    while (!ends.some(is)) {
      if (at().t === "eof") fail("unexpected end");
      if (statement()) break;
    }
  }
  /** a loop's body, with a place for `continue` to go to */
  function body(end) {
    loops.push({ used: false });
    const from = at().from;
    const ret = [];
    while (!is(end)) {
      if (at().t === "eof") fail("unexpected end");
      const s = at().from;
      if (statement()) {
        ret.push(s, last());
        break;
      }
    }
    const { used } = loops.pop();
    if (used) {
      if (end === "until") fail("continue in repeat");
      if (ret.length) {
        put(ret[0], "do ", -5);
        put(ret[1], " end", 5);
      }
      put(at().from, "::__cont:: ", 9);
    }
    eat(end);
    return from;
  }
  function funcBody() {
    eat("(");
    while (!is(")")) {
      if (!maybe("...")) name();
      if (!is(")")) eat(",");
    }
    eat(")");
    const outer = loops;
    loops = [];
    block(["end"]);
    loops = outer;
    eat("end");
  }
  /** true after a return, which ends its block */
  function statement() {
    if (maybe(";")) return false;
    if (maybe("if")) {
      expr();
      eat("then");
      block(["elseif", "else", "end"]);
      while (maybe("elseif")) {
        expr();
        eat("then");
        block(["elseif", "else", "end"]);
      }
      if (maybe("else")) block(["end"]);
      eat("end");
      return false;
    }
    if (maybe("while")) {
      expr();
      eat("do");
      body("end");
      return false;
    }
    if (maybe("do")) {
      block(["end"]);
      eat("end");
      return false;
    }
    if (maybe("for")) {
      name();
      while (maybe(",")) name();
      if (!maybe("=")) eat("in");
      list();
      eat("do");
      body("end");
      return false;
    }
    if (maybe("repeat")) {
      body("until");
      expr();
      return false;
    }
    if (maybe("function")) {
      name();
      while (maybe(".")) name();
      if (maybe(":")) name();
      funcBody();
      return false;
    }
    // a const can't be assigned to again; a plain local does the same job
    if (is("const") && toks[p + 1].t === "name") {
      swap(at(), "local");
      p++;
      name();
      while (maybe(",")) name();
      eat("=");
      list();
      return false;
    }
    if (maybe("local")) {
      if (maybe("function")) {
        name();
        funcBody();
        return false;
      }
      name();
      while (maybe(",")) name();
      if (maybe("=")) list();
      return false;
    }
    if (maybe("return")) {
      if (!["end", "else", "elseif", "until", ";", "<eof>"].some(is)) list();
      maybe(";");
      return true;
    }
    if (maybe("break")) return false;
    if (maybe("goto")) {
      name();
      return false;
    }
    if (maybe("::")) {
      name();
      eat("::");
      return false;
    }
    if (
      is("continue") &&
      !["=", ".", "(", "[", ":", ","].includes(toks[p + 1].v)
    ) {
      if (!loops.length) fail("continue outside a loop");
      loops[loops.length - 1].used = true;
      swap(at(), "goto __cont");
      p++;
      return false;
    }
    const from = at().from;
    const e = suffixed();
    if (COMPOUND[at().v] && at().t === "op") {
      if (!e.pure) fail("compound assignment to something with a call");
      const left = src.slice(from, last());
      const op = at();
      swap(op, `= ${left} ${COMPOUND[op.v]} (`);
      p++;
      expr();
      put(last(), ")", 5);
      return false;
    }
    if (is(",") || is("=")) {
      while (maybe(",")) suffixed();
      eat("=");
      list();
      return false;
    }
    if (!e.call) fail("not a statement");
    return false;
  }
  function list() {
    expr();
    while (maybe(",")) expr();
  }
  function expr() {
    let pure = true;
    for (;;) {
      while (is("not") || is("-") || is("#") || is("!")) {
        if (is("!")) swap(at(), "not ");
        p++;
      }
      pure = simple() && pure;
      if (is("!=")) swap(at(), "~=");
      else if (is("&&")) swap(at(), " and ");
      else if (is("||")) swap(at(), " or ");
      else if (is("??")) fail("?? is not handled");
      if (at().t !== "str" && BINARY.has(at().v)) {
        p++;
        continue;
      }
      if (["?", "&", "~", "<<", ">>", "~>>"].some(is))
        fail("operator is not handled");
      return pure;
    }
  }
  function table() {
    eat("{");
    while (!is("}")) {
      if (is("[")) {
        p++;
        expr();
        eat("]");
        eat("=");
        expr();
      } else if (
        at().t === "name" &&
        toks[p + 1].v === "=" &&
        toks[p + 1].t === "op"
      ) {
        p += 2;
        expr();
      } else expr();
      if (!maybe(",") && !maybe(";") && !is("}")) fail("in a table");
    }
    eat("}");
  }
  function simple() {
    if (["num", "str"].includes(at().t) && toks[p + 1].v !== ":") {
      p++;
      return true;
    }
    if (["nil", "true", "false", "..."].some(is)) {
      p++;
      return true;
    }
    if (is("{")) {
      table();
      return false;
    }
    if (maybe("function")) {
      funcBody();
      return false;
    }
    if (is("|") || is("||")) {
      const open = at();
      if (maybe("||")) {
        swap(open, "function()");
      } else {
        p++;
        swap(open, "function(");
        while (!is("|")) {
          if (!maybe("...")) name();
          if (!is("|")) eat(",");
        }
        swap(at(), ")");
        p++;
      }
      swap(at(), " return ");
      eat("->");
      if (is("do")) fail("short function with a block");
      const outer = loops;
      loops = [];
      expr();
      loops = outer;
      put(last(), " end", 6);
      return false;
    }
    return suffixed().pure;
  }
  function suffixed() {
    const from = at().from;
    let pure = true,
      call = false;
    const safe = [];
    if (maybe("(")) {
      expr();
      eat(")");
      pure = false;
    } else if (at().t === "str") p++;
    else name();
    for (;;) {
      if (maybe(".")) {
        name();
        call = false;
      } else if (is("?.")) {
        if (toks[p + 1].v === ":" && toks[p + 3].v === "(") {
          // x?.:m(1) becomes __safe(x, "m", 1), and x is only worked out once
          if (safe.length) fail("two kinds of ?.");
          const method = toks[p + 2];
          put(from, "__safe(", -6);
          swap(at(), "");
          p++;
          swap(at(), ", ");
          p += 2;
          swap(method, `"${method.v}"`);
          swap(at(), toks[p + 1].v === ")" ? "" : ", ");
          args();
          pure = false;
          call = true;
          continue;
        }
        // a?.b.c becomes (a ~= nil and a.b.c or nil); false comes out as nil
        if (!pure) fail("?. after a call");
        const op = at();
        p++;
        safe.push(src.slice(from, op.from));
        if (at().t === "name") {
          swap(op, ".");
          p++;
        } else swap(op, "");
        call = false;
      } else if (maybe("[")) {
        if (!expr()) pure = false;
        eat("]");
        call = false;
      } else if (maybe(":")) {
        name();
        if (is("(")) args();
        else if (is("{")) table();
        else if (at().t === "str") p++;
        else fail("method");
        pure = false;
        call = true;
      } else if (is("(")) {
        args();
        pure = false;
        call = true;
      } else if (is("{")) {
        table();
        pure = false;
        call = true;
      } else if (at().t === "str") {
        p++;
        pure = false;
        call = true;
      } else break;
    }
    if (safe.length) {
      const tests = safe
        .map((s) => `${s.replace(/\?\./g, ".")} ~= nil`)
        .join(" and ");
      put(from, `(${tests} and `, -6);
      put(last(), " or nil)", 4);
      if (COMPOUND[at().v] || is("=")) fail("assignment to ?.");
      return { pure: false, call: false };
    }
    return { pure, call };
  }
  function args() {
    eat("(");
    if (!is(")")) list();
    eat(")");
  }

  while (at().t !== "eof") statement();
  if (!edits.length) return src.slice(start);
  edits.sort((a, b) => a.from - b.from || a.order - b.order);
  let out = "",
    pos = start;
  for (const e of edits) {
    out += src.slice(pos, e.from) + e.text;
    pos = e.to;
  }
  return out + src.slice(pos);
}
