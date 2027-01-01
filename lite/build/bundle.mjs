// Dependency-free ES module bundler. Each module becomes a strict-mode factory registered with a tiny runtime,
// so the same output runs in the page and inside classic blob workers (module workers from blobs fail on file://).
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { tokenize, strValue } from './lexer.mjs';

const isP = (t, v) => t && t.t === 'p' && t.v === v;
const isId = (t, v) => t && t.t === 'id' && (v === undefined || t.v === v);
const OPEN = new Set(['(', '[', '{', '${']), CLOSE = new Set([')', ']', '}', '}$']);

function matchClose(T, i) {
  const d = T[i].d;
  for (let j = i + 1; j < T.length; j++) if (T[j].d === d && T[j].t === 'p' && CLOSE.has(T[j].v)) return j;
  throw new Error('unmatched bracket');
}
function splitTop(T, a, b) { // comma-separated ranges in [a, b)
  const out = []; let s = a;
  for (let i = a; i < b; i++) {
    if (T[i].t === 'p' && OPEN.has(T[i].v)) { i = matchClose(T, i); continue; }
    if (isP(T[i], ',')) { if (i > s) out.push([s, i]); s = i + 1; }
  }
  if (b > s) out.push([s, b]);
  return out;
}
function patternNames(T, i, out) {
  const t = T[i];
  if (isId(t)) { out.push(t.v); return i + 1; }
  if (isP(t, '{') || isP(t, '[')) {
    const end = matchClose(T, i), obj = t.v === '{';
    for (let [a, b] of splitTop(T, i + 1, end)) {
      if (isP(T[a], '...')) { patternNames(T, a + 1, out); continue; }
      if (obj) {
        let k = isP(T[a], '[') ? matchClose(T, a) + 1 : a + 1;
        if (isP(T[k], ':')) a = k + 1;
      }
      patternNames(T, a, out);
    }
    return end + 1;
  }
  throw new Error('unsupported binding pattern near ' + t?.v);
}

const CONT_END = new Set([',', '=', '(', '[', '{', '?', ':', '.', '?.', '=>', '+', '-', '*', '/', '%', '&&', '||', '??', '|', '&', '^', '<', '>', '<=', '>=', '==', '===', '!=', '!==', '!', '~', '**', '<<', '>>', '>>>', '...']);
const CONT_START = new Set([',', '.', '?.', '?', ':', '=', '=>', '&&', '||', '??', '|', '&', '^', '*', '/', '%', '**', '==', '===', '!=', '!==', '<', '>', '<=', '>=', '+', '-', '(', '[', 'instanceof', 'in']);

/** Index of the token ending a statement that starts at i (exclusive). */
function stmtEnd(T, i) {
  let j = i;
  while (j < T.length) {
    const t = T[j];
    if (isP(t, ';')) return j;
    if (j > i && t.nl) {
      const p = T[j - 1];
      const contP = (p.t === 'p' && CONT_END.has(p.v)) || (isId(p) && ['typeof', 'new', 'await', 'in', 'instanceof', 'void', 'delete', 'extends'].includes(p.v));
      const contT = (t.t === 'p' && CONT_START.has(t.v)) || isId(t, 'instanceof') || isId(t, 'in') || t.t === 'tpl';
      if (!contP && !contT) return j;
    }
    if (t.t === 'p' && OPEN.has(t.v)) j = matchClose(T, j);
    j++;
  }
  return j;
}

function specList(T, i) { // { a, b as c }
  const end = matchClose(T, i);
  const list = splitTop(T, i + 1, end).map(([a, b]) => {
    const name = T[a].t === 'str' ? strValue(T[a]) : T[a].v;
    const alias = b - a >= 3 && isId(T[a + 1], 'as') ? (T[a + 2].t === 'str' ? strValue(T[a + 2]) : T[a + 2].v) : name;
    return [name, alias];
  });
  return { list, end };
}

export function analyze(src, file) {
  const T = tokenize(src, file);
  const M = { file, src, T, imports: [], exports: [], stars: [], dyn: [], meta: [], urls: [], edits: [], strings: new Set(), tla: false };
  const err = (i, m) => { throw new Error(`${file}:${src.slice(0, T[i]?.s ?? 0).split('\n').length}: ${m}`); };
  const edit = (s, e, text) => M.edits.push({ s, e, text });
  const semi = (j) => (isP(T[j], ';') ? j + 1 : j);
  const fromSpec = (j) => {
    if (!isId(T[j], 'from') || T[j + 1]?.t !== 'str') err(j, 'expected from "..."');
    let k = j + 2;
    if ((isId(T[k], 'with') || isId(T[k], 'assert')) && isP(T[k + 1], '{')) k = matchClose(T, k + 1) + 1;
    return { spec: strValue(T[j + 1]), next: semi(k) };
  };

  for (let i = 0; i < T.length; i++) {
    const t = T[i];
    if (t.t === 'str') { M.strings.add(t.v.slice(1, -1)); continue; }
    if (t.t !== 'id') continue;
    const prev = T[i - 1];
    if (isP(prev, '.') || isP(prev, '?.')) continue;
    if (t.v === 'await' && t.d === 0) { M.tla = true; continue; }
    if (t.v === 'import') {
      const n = T[i + 1];
      if (isP(n, '.')) {
        if (!isId(T[i + 2], 'meta')) err(i, 'unsupported import.' + T[i + 2]?.v);
        M.meta.push(i); edit(t.s, T[i + 2].e, '__$m');
        // new URL('x', import.meta.url)
        if (isP(prev, ',') && T[i - 2]?.t === 'str' && isP(T[i - 3], '(') && isId(T[i - 4], 'URL')) M.urls.push(strValue(T[i - 2]));
        i += 2; continue;
      }
      if (isP(n, '(')) {
        const end = matchClose(T, i + 1), a = T[i + 2];
        const d = { i, end };
        if (a.t === 'str' && (end === i + 3 || isP(T[i + 3], ','))) d.spec = strValue(a);
        else if (a.t === 'tpl' && a.v.endsWith('`') && a.v.length > 1 && end === i + 3) d.spec = a.v.slice(1, -1);
        else if (a.t === 'tpl') {
          // template pattern
          let pat = '', j = i + 2;
          for (;;) {
            const piece = T[j].v.slice(T[j].v[0] === '`' ? 1 : 0);
            if (isP(T[j + 1], '${')) { pat += piece.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '.*'; j = matchClose(T, j + 1) + 1; continue; }
            pat += piece.slice(0, -1).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); break;
          }
          if (j === end - 1) d.pattern = pat;
        }
        M.dyn.push(d); edit(t.s, t.e, '__$m.imp');
        continue;
      }
      if (t.d !== 0) continue;
      if (isP(n, ':') || isP(n, ',') || isP(n, '}') || isP(n, '=')) continue;
      let j = i + 1; const imp = { names: [], ns: null, def: null };
      if (T[j].t === 'str') { imp.spec = strValue(T[j]); j = semi(j + 1); }
      else {
        if (isId(T[j])) { imp.def = T[j].v; j++; if (isP(T[j], ',')) j++; }
        if (isP(T[j], '*')) { imp.ns = T[j + 2].v; j += 3; }
        else if (isP(T[j], '{')) { const r = specList(T, j); imp.names = r.list; j = r.end + 1; }
        const r = fromSpec(j); imp.spec = r.spec; j = r.next;
      }
      M.imports.push(imp); edit(t.s, T[j - 1].e, ';'); i = j - 1; continue;
    }
    if (t.v === 'export' && t.d === 0) {
      let j = i + 1; const n = T[j];
      if (isP(n, ':') || isP(n, '=') || isP(n, '(') || isP(n, ',')) continue;
      if (isP(n, '*')) {
        if (isId(T[j + 1], 'as')) { const r = fromSpec(j + 3); M.exports.push({ name: T[j + 2].v, ns: r.spec }); edit(t.s, T[r.next - 1].e, ';'); i = r.next - 1; }
        else { const r = fromSpec(j + 1); M.stars.push(r.spec); edit(t.s, T[r.next - 1].e, ';'); i = r.next - 1; }
        continue;
      }
      if (isP(n, '{')) {
        const r = specList(T, j); j = r.end + 1;
        if (isId(T[j], 'from')) { const f = fromSpec(j); for (const [a, b] of r.list) M.exports.push({ name: b, from: f.spec, orig: a }); j = f.next; }
        else { for (const [a, b] of r.list) M.exports.push({ name: b, local: a }); j = semi(j); }
        edit(t.s, T[j - 1].e, ';'); i = j - 1; continue;
      }
      if (isId(n, 'default')) {
        j++;
        let k = j; if (isId(T[k], 'async') && isId(T[k + 1], 'function')) k++;
        if (isId(T[k], 'function') || isId(T[k], 'class')) {
          const fn = T[k].v === 'function'; let q = k + 1; if (isP(T[q], '*')) q++;
          const named = isId(T[q]) && !(T[k].v === 'class' && T[q].v === 'extends');
          if (named) { edit(t.s, T[j].s, ''); M.exports.push({ name: 'default', local: T[q].v, kind: fn ? 'fn' : 'const' }); }
          else { edit(t.s, T[q].s, src.slice(T[j].s, T[q].s) + ' __$def '); M.exports.push({ name: 'default', local: '__$def', kind: fn ? 'fn' : 'const' }); }
        } else { edit(t.s, n.e, 'const __$def ='); M.exports.push({ name: 'default', local: '__$def', kind: 'const' }); }
        i = j - 1; continue;
      }
      edit(t.s, n.s, '');
      let k = j; if (isId(T[k], 'async')) k++;
      if (isId(T[k], 'function')) { k++; if (isP(T[k], '*')) k++; M.exports.push({ name: T[k].v, local: T[k].v, kind: 'fn' }); i = k; continue; }
      if (isId(T[k], 'class')) { M.exports.push({ name: T[k + 1].v, local: T[k + 1].v, kind: 'const' }); i = k + 1; continue; }
      if (isId(T[k], 'const') || isId(T[k], 'let') || isId(T[k], 'var')) {
        const kind = T[k].v === 'const' ? 'const' : 'let';
        const end = stmtEnd(T, k + 1);
        for (const [a] of splitTop(T, k + 1, end)) { const names = []; try { patternNames(T, a, names); } catch (e) { err(a, e.message); } for (const nm of names) M.exports.push({ name: nm, local: nm, kind }); }
        i = k; continue;
      }
      err(i, 'unsupported export syntax');
    }
  }
  // `export { x }` of a let declared elsewhere
  for (const e of M.exports) if (e.local && !e.kind) {
    e.kind = 'const';
    for (let i = 0; i < T.length; i++) {
      if (T[i].d !== 0 || !isId(T[i])) continue;
      if (T[i].v === 'function' && (isId(T[i + 1], e.local) || (isP(T[i + 1], '*') && isId(T[i + 2], e.local)))) { e.kind = 'fn'; break; }
      if (T[i].v === 'let' || T[i].v === 'var') {
        const end = stmtEnd(T, i + 1);
        for (const [a] of splitTop(T, i + 1, end)) { const names = []; try { patternNames(T, a, names); } catch {} if (names.includes(e.local)) e.kind = 'let'; }
        if (e.kind === 'let') break;
      }
    }
  }
  return M;
}

function applyEdits(src, edits) {
  edits = edits.slice().sort((a, b) => a.s - b.s || a.e - b.e);
  let out = '', p = 0;
  for (const e of edits) { if (e.s < p) continue; out += src.slice(p, e.s) + e.text; p = e.e; }
  return out + src.slice(p);
}

const walk = (dir, out = []) => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name.startsWith('_') || e.name.startsWith('.')) continue;
    const f = path.join(dir, e.name);
    if (e.isDirectory()) walk(f, out); else if (/\.m?js$/.test(e.name)) out.push(f);
  }
  return out;
};

/**
 * Build the module graph.
 * opts: { root, entries: [rel], patch(rel, src) -> src, virtual: {rel: src}, globRoots(rel, pattern) -> [rel] | null }
 */
export function buildGraph({ root, entries, patch = (r, s) => s, virtual = {}, globRoots = () => null, warn = console.warn }) {
  const mods = new Map(), workers = new Set();
  const rel = (abs) => path.relative(root, abs).split(path.sep).join('/');
  const exists = (r) => r in virtual || (fs.existsSync(path.join(root, r)) && fs.statSync(path.join(root, r)).isFile());
  const resolve = (from, spec) => {
    if (!/^(\.{0,2})\//.test(spec)) throw new Error(`${from}: bare import '${spec}' cannot be bundled`);
    const clean = spec.split(/[?#]/)[0];
    return clean.startsWith('/') ? clean.slice(1) : path.posix.normalize(path.posix.join(path.posix.dirname(from), clean));
  };
  const queue = [...entries];
  const add = (r, from) => { if (!exists(r)) throw new Error(`${from}: cannot resolve '${r}'`); if (!mods.has(r)) queue.push(r); return r; };
  while (queue.length) {
    const r = queue.shift(); if (mods.has(r)) continue;
    let src = r in virtual ? virtual[r] : fs.readFileSync(path.join(root, r), 'utf8');
    if (r.endsWith('.json')) src = `export default ${src};`;
    src = patch(r, src.replace(/\r\n/g, '\n'));
    const M = analyze(src, r); M.id = mods.size; mods.set(r, M);
    M.res = (spec) => resolve(r, spec);
    M.deps = [];
    const dep = (spec) => { const d = add(resolve(r, spec), r); M.deps.push(d); return d; };
    for (const im of M.imports) im.dep = dep(im.spec);
    for (const e of M.exports) { if (e.from) e.dep = dep(e.from); if (e.ns) e.dep = dep(e.ns); }
    M.starDeps = M.stars.map(dep);
    M.lazy = [];
    for (const d of M.dyn) {
      if (d.spec !== undefined) {
        const target = resolve(r, d.spec);
        if (exists(target)) M.lazy.push(add(target, r)); else warn(`warning: ${r}: dynamic import '${d.spec}' not found (will reject at runtime)`);
        continue;
      }
      const custom = globRoots(r, d.pattern);
      let found = custom;
      if (!found) {
        const owner = /^src\/modules\/[^/]+/.exec(r)?.[0] || path.posix.dirname(r);
        const all = walk(path.join(root, owner)).map(rel);
        if (d.pattern) {
          const dir = path.posix.dirname(r);
          const re = new RegExp('^' + d.pattern + '$');
          found = all.filter((f) => { let q = path.posix.relative(dir, f); if (!q.startsWith('.')) q = './' + q; return re.test(q); });
        } else {
          // fully computed: files named by string literals in this module, else every script of the owning module
          found = [...M.strings].filter((s) => /^\.{1,2}\/.*\.m?js$/.test(s)).map((s) => resolve(r, s)).filter(exists);
          if (!found.length) found = all;
        }
        found = found.filter((f) => !/\bfrom\s*['"]node:/.test(fs.readFileSync(path.join(root, f), 'utf8')));
      }
      for (const f of found) M.lazy.push(add(f, r));
    }
    for (const u of M.urls) { const target = resolve(r, u); if (/\.m?js$/.test(target) && exists(target)) { workers.add(target); add(target, r); } }
  }
  // strongly connected components (Tarjan) to find import cycles
  let idx = 0; const st = [];
  const visit = (M) => {
    M.ix = M.low = idx++; st.push(M); M.on = true;
    for (const d of M.deps) { const D = mods.get(d); if (D.ix === undefined) { visit(D); M.low = Math.min(M.low, D.low); } else if (D.on) M.low = Math.min(M.low, D.ix); }
    if (M.low === M.ix) { const comp = []; let D; do { D = st.pop(); D.on = false; comp.push(D); } while (D !== M); for (const C of comp) { C.scc = M.id; C.cyclic = comp.length > 1; } }
  };
  for (const M of mods.values()) if (M.ix === undefined) visit(M);
  // propagate top-level await
  let changed = true;
  while (changed) { changed = false; for (const M of mods.values()) if (!M.tla && M.deps.some((d) => mods.get(d).tla)) { M.tla = changed = true; } }
  return { mods, workers };
}

/** Find how `name` is provided by module M. */
function lookup(G, M, name, seen = new Set()) {
  if (seen.has(M)) return null; seen.add(M);
  const e = M.exports.find((x) => x.name === name);
  if (e) {
    if (e.ns) return { kind: 'const' };
    if (e.from) return lookup(G, G.mods.get(e.dep), e.orig, seen);
    for (const im of M.imports) {
      if (im.def === e.local) return lookup(G, G.mods.get(im.dep), 'default', seen);
      if (im.ns === e.local) return { kind: 'const' };
      const nm = im.names.find((x) => x[1] === e.local); if (nm) return lookup(G, G.mods.get(im.dep), nm[0], seen);
    }
    return e;
  }
  if (name === 'default') return null;
  for (const d of M.starDeps) { const r = lookup(G, G.mods.get(d), name, seen); if (r) return r; }
  return null;
}

/** Rewrite free uses of `map` keys to member expressions. Used only for live bindings (cycles, exported let). */
function liveEdits(M, map, warn) {
  const T = M.T, out = [];
  const covered = (t) => M.edits.some((e) => t.s >= e.s && t.s < e.e);
  // brace kinds: object literal or block
  const kinds = []; const kindAt = new Array(T.length);
  for (let i = 0; i < T.length; i++) {
    const t = T[i];
    kindAt[i] = kinds[kinds.length - 1];
    if (t.t === 'p' && OPEN.has(t.v)) {
      if (t.v === '{') {
        const p = T[i - 1], pk = kinds[kinds.length - 1];
        let obj = false;
        if (p) {
          if (p.t === 'p') obj = ['(', '[', '=', ',', '?', '${', '||', '&&', '??', '...', '!', '+', '||=', '??='].includes(p.v) || (p.v === ':' && pk === 'obj') || (p.v === '{' && pk === 'obj');
          else if (isId(p)) obj = ['return', 'yield', 'await', 'typeof', 'default', 'case'].includes(p.v) && p.v !== 'case';
        }
        kinds.push(obj ? 'obj' : 'blk');
      } else kinds.push(t.v);
    } else if (t.t === 'p' && CLOSE.has(t.v)) kinds.pop();
  }
  for (let i = 0; i < T.length; i++) {
    const t = T[i]; if (t.t !== 'id' || !map.has(t.v)) continue;
    const p = T[i - 1], n = T[i + 1];
    if (isP(p, '.') || isP(p, '?.') || covered(t)) continue;
    if (isId(p, 'const') || isId(p, 'let') || isId(p, 'var') || isId(p, 'function') || isId(p, 'class') || isP(n, '=>')) { warn(`warning: ${M.file}: live import '${t.v}' appears shadowed`); continue; }
    const rep = map.get(t.v);
    if (kindAt[i] === 'obj' && (isP(p, '{') || isP(p, ','))) {
      if (isP(n, ':') || isP(n, '(')) continue;
      if (isP(n, ',') || isP(n, '}')) { out.push({ s: t.s, e: t.e, text: `${t.v}: ${rep}` }); continue; }
    }
    if (kindAt[i] === 'blk' && (isP(p, '{') || isP(p, '}') || isP(p, ';') || isId(p, 'async') || isId(p, 'static') || isId(p, 'get') || isId(p, 'set')) && isP(n, '(')) {
      const c = matchClose(T, i + 1); if (isP(T[c + 1], '{')) continue; // method definition
    }
    out.push({ s: t.s, e: t.e, text: rep });
  }
  return out;
}

const key = (k) => JSON.stringify(k);
const acc = (o, k) => (/^[A-Za-z_$][\w$]*$/.test(k) ? `${o}.${k}` : `${o}[${key(k)}]`);

export function emitModule(G, M, warn = console.warn) {
  const id = (d) => G.mods.get(d).id;
  const req = (d) => (G.mods.get(d).tla ? `(await __$r(${id(d)}))` : `__$r(${id(d)})`);
  const head = [], tail = [], live = new Map();
  const getter = (name, expr) => `__$g(__$x, ${key(name)}, () => ${expr});`;
  const imported = new Map();
  for (const im of M.imports) {
    if (im.def) imported.set(im.def, [im.dep, 'default']);
    for (const [a, b] of im.names) imported.set(b, [im.dep, a]);
  }
  const late = [];
  for (const e of M.exports) {
    if (!e.local) continue;
    if (e.kind === 'fn') head.push(`__$x[${key(e.name)}] = ${e.local};`);
    else if (imported.has(e.local)) { const [d, o] = imported.get(e.local); head.push(getter(e.name, acc(`__$r(${id(d)})`, o))); }
    else if (e.kind === 'let') head.push(getter(e.name, e.local));
    else {
      // inside a cycle, expose a getter until evaluation ends, then settle on a plain property
      if (M.cyclic) head.push(getter(e.name, e.local));
      late.push(M.cyclic ? `Object.defineProperty(__$x, ${key(e.name)}, { value: ${e.local}, enumerable: true, configurable: true, writable: true });` : `__$x[${key(e.name)}] = ${e.local};`);
    }
  }
  const settle = (name, expr) => `Object.defineProperty(__$x, ${key(name)}, { value: ${expr}, enumerable: true, configurable: true, writable: true });`;
  for (const e of M.exports) {
    const src = e.from ? [e.dep, e.orig] : imported.get(e.local);
    if (!src) continue;
    const [d, o] = src;
    if (e.from) head.push(getter(e.name, acc(`__$r(${id(d)})`, o)));
    const D = G.mods.get(d), kind = lookup(G, D, o)?.kind;
    if (kind === 'fn' || (kind !== 'let' && !(M.cyclic && D.scc === M.scc))) tail.push(settle(e.name, acc(`__$r(${id(d)})`, o)));
  }
  const seen = new Map();
  const ref = (d) => { if (!seen.has(d)) { const v = `__$${seen.size}`; seen.set(d, v); head.push(`const ${v} = ${req(d)};`); } return seen.get(d); };
  for (const im of M.imports) {
    const D = G.mods.get(im.dep), v = ref(im.dep);
    if (im.ns) head.push(`const ${im.ns} = ${v};`);
    const binds = im.def ? [['default', im.def], ...im.names] : im.names;
    const plain = [];
    for (const [a, b] of binds) {
      const src = lookup(G, D, a);
      if (!src) throw new Error(`${M.file}: '${a}' is not exported by ${D.file}`);
      const cyc = M.cyclic && D.scc === M.scc;
      if (src.kind === 'let' || (cyc && src.kind !== 'fn')) live.set(b, acc(v, a));
      else plain.push(a === b ? a : `${key(a)}: ${b}`);
    }
    if (plain.length) head.push(`const { ${plain.join(', ')} } = ${v};`);
  }
  for (const e of M.exports) { if (e.from) ref(e.dep); if (e.ns) head.push(`__$x[${key(e.name)}] = ${ref(e.dep)};`); }
  for (const d of M.starDeps) { const v = ref(d); if (M.cyclic) head.push(`__$s(__$x, ${v});`); tail.push(`__$s(__$x, ${v}, true);`); }
  const edits = live.size ? [...M.edits, ...liveEdits(M, live, warn)] : M.edits;
  const body = applyEdits(M.src, edits);
  const code = `${M.tla ? 'async ' : ''}function (__$x, __$r, __$m) {'use strict';${head.join('')}\n${body}\n;${late.join('')}${tail.join('')}}`;
  try { new vm.Script(`(${code})`, { filename: M.file }); } catch (e) { throw new Error(`${M.file}: bundled output does not parse: ${e.message}\n${e.stack}`); }
  return code;
}

/** Closure of modules reachable from `entry`. */
export function closure(G, entry) {
  const out = new Set(); const go = (r) => { if (out.has(r)) return; out.add(r); const M = G.mods.get(r); M.deps.forEach(go); M.lazy.forEach(go); };
  go(entry); return [...out];
}
