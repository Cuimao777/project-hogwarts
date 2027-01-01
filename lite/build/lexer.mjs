// Minimal JavaScript tokenizer, good enough to find module syntax and top-level declarations.

const KW_BEFORE_REGEX = new Set(['return', 'typeof', 'instanceof', 'in', 'of', 'new', 'delete', 'void', 'throw', 'case', 'do', 'else', 'yield', 'await', 'extends', 'default']);

const isIdStart = (c) => (c >= 97 && c <= 122) || (c >= 65 && c <= 90) || c === 95 || c === 36 || c > 127 || c === 92 || c === 35;
const isId = (c) => isIdStart(c) || (c >= 48 && c <= 57);
const PUNCT3 = new Set(['===', '!==', '**=', '<<=', '>>=', '>>>', '...', '&&=', '||=', '??=']);
const PUNCT2 = new Set(['=>', '==', '!=', '<=', '>=', '&&', '||', '??', '?.', '++', '--', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '**', '<<', '>>']);

/**
 * Returns tokens { t, v, s, e, nl, d }.
 * t: 'id' | 'num' | 'str' | 'tpl' | 're' | 'p'
 * Template literals produce 'tpl' tokens for each static piece; expressions inside ${} are ordinary tokens
 * wrapped by 'p' tokens '${' and '}$'.
 * d = nesting depth before the token.
 */
export function tokenize(src, file = '') {
  const toks = [];
  const n = src.length;
  let i = 0, nl = false, depth = 0;
  const stack = []; // for each open brace: true if it closes a template expression
  const fail = (m) => { const line = src.slice(0, i).split('\n').length; throw new Error(`${file}:${line}: ${m}`); };
  const push = (t, s, e, v) => { toks.push({ t, v: v ?? src.slice(s, e), s, e, nl, d: depth }); nl = false; };

  const regexOk = () => {
    const p = toks[toks.length - 1];
    if (!p) return true;
    if (p.t === 'id') { const pp = toks[toks.length - 2]; if (pp && (pp.v === '.' || pp.v === '?.')) return false; return KW_BEFORE_REGEX.has(p.v); }
    if (p.t === 'num' || p.t === 'str' || p.t === 're' || p.t === 'tpl') return false;
    if (p.v === ')' ) { return !!p.ctl; }
    if (p.v === ']' || p.v === '++' || p.v === '--') return false;
    return true;
  };

  const template = (s) => {
    // i is just past ` or }
    while (i < n) {
      const c = src.charCodeAt(i);
      if (c === 92) { i += 2; continue; }
      if (c === 96) { i++; push('tpl', s, i); return; }
      if (c === 36 && src.charCodeAt(i + 1) === 123) { push('tpl', s, i); push('p', i, i + 2, '${'); i += 2; stack.push(true); depth++; return; }
      i++;
    }
    fail('unterminated template');
  };
  const parens = [];

  if (src.startsWith('#!')) while (i < n && src[i] !== '\n') i++;
  while (i < n) {
    const c = src.charCodeAt(i);
    if (c === 10 || c === 13 || c === 0x2028 || c === 0x2029) { nl = true; i++; continue; }
    if (c === 32 || c === 9 || c === 11 || c === 12 || c === 0xa0 || c === 0xfeff) { i++; continue; }
    const s = i;
    if (c === 47) {
      const c2 = src.charCodeAt(i + 1);
      if (c2 === 47) { while (i < n && src.charCodeAt(i) !== 10) i++; continue; }
      if (c2 === 42) { const e = src.indexOf('*/', i + 2); if (e < 0) fail('unterminated comment'); if (src.slice(i, e).includes('\n')) nl = true; i = e + 2; continue; }
      if (regexOk()) {
        i++; let cls = false;
        for (;;) {
          if (i >= n || src.charCodeAt(i) === 10) { i = s; fail('unterminated regex'); }
          const r = src.charCodeAt(i);
          if (r === 92) { i += 2; continue; }
          if (r === 91) cls = true; else if (r === 93) cls = false; else if (r === 47 && !cls) { i++; break; }
          i++;
        }
        while (i < n && isId(src.charCodeAt(i))) i++;
        push('re', s, i); continue;
      }
    }
    if (c === 39 || c === 34) {
      i++;
      while (i < n && src.charCodeAt(i) !== c) { if (src.charCodeAt(i) === 92) i++; else if (src.charCodeAt(i) === 10) fail('unterminated string'); i++; }
      i++; push('str', s, i); continue;
    }
    if (c === 96) { i++; template(s); continue; }
    if ((c >= 48 && c <= 57) || (c === 46 && src.charCodeAt(i + 1) >= 48 && src.charCodeAt(i + 1) <= 57)) {
      const hex = c === 48 && /[xX]/.test(src[i + 1]);
      i++;
      while (i < n) {
        const d = src.charCodeAt(i);
        if (isId(d) || d === 46) { i++; if (!hex && (d === 101 || d === 69) && (src[i] === '+' || src[i] === '-')) i++; } else break;
      }
      push('num', s, i); continue;
    }
    if (isIdStart(c)) {
      i++;
      while (i < n && isId(src.charCodeAt(i))) i++;
      push('id', s, i); continue;
    }
    if (c === 123) { push('p', s, ++i); stack.push(false); depth++; continue; }
    if (c === 125) {
      if (!stack.length) fail('unbalanced }');
      const tpl = stack.pop(); depth--;
      if (tpl) { push('p', s, ++i, '}$'); template(i); continue; }
      push('p', s, ++i); continue;
    }
    if (c === 40) {
      const p = toks[toks.length - 1];
      parens.push(!!p && p.t === 'id' && (p.v === 'if' || p.v === 'while' || p.v === 'for' || p.v === 'with'));
      push('p', s, ++i); depth++; continue;
    }
    if (c === 41) { depth--; push('p', s, ++i); if (parens.pop()) toks[toks.length - 1].ctl = true; continue; }
    if (c === 91) { push('p', s, ++i); depth++; continue; }
    if (c === 93) { depth--; push('p', s, ++i); continue; }
    const four = src.substr(i, 4);
    if (four === '>>>=') { i += 4; push('p', s, i); continue; }
    const three = four.slice(0, 3);
    if (PUNCT3.has(three)) { i += 3; push('p', s, i); continue; }
    const two = four.slice(0, 2);
    if (PUNCT2.has(two) && !(two === '?.' && /[0-9]/.test(four[2] || ''))) { i += 2; push('p', s, i); continue; }
    push('p', s, ++i);
  }
  if (depth !== 0) fail('unbalanced brackets');
  return toks;
}

export const strValue = (tok) => (tok.v.includes('\\') ? Function(`return ${tok.v}`)() : tok.v.slice(1, -1));
