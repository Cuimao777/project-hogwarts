// Dependency-free helpers for tools/serve-mobile.mjs: a self-signed X.509 certificate and a QR encoder.
import crypto from 'node:crypto';
import net from 'node:net';

// ------------------------------------------------------------------ DER
const len = (n) => (n < 128 ? Buffer.from([n]) : n < 256 ? Buffer.from([0x81, n]) : Buffer.from([0x82, n >> 8, n & 255]));
const tlv = (tag, ...parts) => { const b = Buffer.concat(parts); return Buffer.concat([Buffer.from([tag]), len(b.length), b]); };
const seq = (...p) => tlv(0x30, ...p);
const int = (b) => tlv(0x02, b[0] & 0x80 ? Buffer.concat([Buffer.from([0]), b]) : b);
const oid = (s) => {
  const a = s.split('.').map(Number), out = [a[0] * 40 + a[1]];
  for (const n of a.slice(2)) { const t = [n & 127]; for (let v = n >>> 7; v; v >>>= 7) t.unshift((v & 127) | 128); out.push(...t); }
  return tlv(0x06, Buffer.from(out));
};
const bits = (b, unused = 0) => tlv(0x03, Buffer.from([unused]), b);
const time = (d) => tlv(0x17, Buffer.from(d.toISOString().replace(/[-:T]/g, '').slice(2, 14) + 'Z'));
const ext = (id, body, critical) => seq(oid(id), ...(critical ? [tlv(0x01, Buffer.from([0xff]))] : []), tlv(0x04, body));
const pem = (label, der) => `-----BEGIN ${label}-----\n${der.toString('base64').match(/.{1,64}/g).join('\n')}\n-----END ${label}-----\n`;

/** Self-signed server certificate for the given host names and IPv4 addresses. */
export function makeCertificate(hosts, { days = 397, cn = 'Project Hogwarts LAN' } = {}) {
  const { privateKey, publicKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const alg = seq(oid('1.2.840.10045.4.3.2')); // ecdsa-with-SHA256
  const name = seq(tlv(0x31, seq(oid('2.5.4.3'), tlv(0x0c, Buffer.from(cn)))));
  const serial = crypto.randomBytes(16); serial[0] = (serial[0] & 0x7f) | 0x01;
  const from = new Date(Date.now() - 864e5), to = new Date(Date.now() + days * 864e5);
  const san = seq(...hosts.map((h) => (net.isIPv4(h) ? tlv(0x87, Buffer.from(h.split('.').map(Number))) : tlv(0x82, Buffer.from(h)))));
  const spki = publicKey.export({ type: 'spki', format: 'der' });
  const exts = tlv(0xa3, seq(
    ext('2.5.29.19', seq(), true),                                   // basicConstraints: not a CA
    ext('2.5.29.15', bits(Buffer.from([0x80]), 7), true),            // keyUsage: digitalSignature
    ext('2.5.29.37', seq(oid('1.3.6.1.5.5.7.3.1'))),                 // extKeyUsage: serverAuth
    ext('2.5.29.17', san),
    ext('2.5.29.14', tlv(0x04, crypto.createHash('sha1').update(spki).digest())),
  ));
  const tbs = seq(tlv(0xa0, int(Buffer.from([2]))), int(serial), alg, name, seq(time(from), time(to)), name, spki, exts);
  const der = seq(tbs, alg, bits(crypto.sign('sha256', tbs, privateKey)));
  return { cert: pem('CERTIFICATE', der), key: privateKey.export({ type: 'pkcs8', format: 'pem' }) };
}

// ------------------------------------------------------------------ QR (byte mode, level M, versions 1-10)
// [ec codewords per block, [blocks, data codewords], [blocks, data codewords]]
const QR_M = [null, [10, [1, 16]], [16, [1, 28]], [26, [1, 44]], [18, [2, 32]], [24, [2, 43]], [16, [4, 27]], [18, [4, 31]], [22, [2, 38], [2, 39]], [22, [3, 36], [2, 37]], [26, [4, 43], [1, 44]]];
const ALIGN = [null, [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];
const EXP = new Uint8Array(512), LOG = new Uint8Array(256);
for (let i = 0, x = 1; i < 255; i++) { EXP[i] = EXP[i + 255] = x; LOG[x] = i; x <<= 1; if (x & 256) x ^= 0x11d; }
const mul = (a, b) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);
function rs(data, n) {
  let g = [1];
  for (let i = 0; i < n; i++) { const h = new Array(g.length + 1).fill(0); g.forEach((c, j) => { h[j] ^= c; h[j + 1] ^= mul(c, EXP[i]); }); g = h; }
  const r = new Array(n).fill(0);
  for (const d of data) { const f = d ^ r.shift(); r.push(0); for (let j = 0; j < n; j++) r[j] ^= mul(g[j + 1], f); }
  return r;
}
const bch = (v, poly, n) => { let r = v << n; const top = 31 - Math.clz32(poly); for (let i = 31 - Math.clz32(r); i >= top; i--) if (r & (1 << i)) r ^= poly << (i - top); return (v << n) | r; };

/** Returns a square matrix of booleans (true = dark), or null when the text is too long. */
export function qrMatrix(text) {
  const bytes = [...Buffer.from(text, 'utf8')];
  let ver = 0, groups, cap;
  for (let v = 1; v <= 10; v++) {
    groups = QR_M[v].slice(1); cap = groups.reduce((a, [b, d]) => a + b * d, 0);
    if (bytes.length + (v < 10 ? 2 : 3) <= cap) { ver = v; break; }
  }
  if (!ver) return null;
  const B = []; const put = (v, n) => { for (let i = n - 1; i >= 0; i--) B.push((v >> i) & 1); };
  put(4, 4); put(bytes.length, ver < 10 ? 8 : 16); for (const b of bytes) put(b, 8);
  put(0, Math.min(4, cap * 8 - B.length)); while (B.length % 8) B.push(0);
  const data = []; for (let i = 0; i < B.length; i += 8) data.push(parseInt(B.slice(i, i + 8).join(''), 2));
  for (let i = 0; data.length < cap; i++) data.push(i % 2 ? 0x11 : 0xec);
  const ecN = QR_M[ver][0], blocks = []; let o = 0;
  for (const [b, d] of groups) for (let i = 0; i < b; i++) { const blk = data.slice(o, o + d); o += d; blocks.push([blk, rs(blk, ecN)]); }
  const out = [], maxD = Math.max(...blocks.map((b) => b[0].length));
  for (let i = 0; i < maxD; i++) for (const [d] of blocks) if (i < d.length) out.push(d[i]);
  for (let i = 0; i < ecN; i++) for (const [, e] of blocks) out.push(e[i]);

  const N = ver * 4 + 17, M = Array.from({ length: N }, () => new Array(N).fill(false)), fixed = Array.from({ length: N }, () => new Array(N).fill(false));
  const set = (x, y, v) => { if (x >= 0 && y >= 0 && x < N && y < N) { M[y][x] = !!v; fixed[y][x] = true; } };
  for (let i = 0; i < N; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  for (const [cx, cy] of [[3, 3], [N - 4, 3], [3, N - 4]]) for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) { const d = Math.max(Math.abs(dx), Math.abs(dy)); set(cx + dx, cy + dy, d !== 2 && d !== 4); }
  const A = ALIGN[ver];
  for (const cy of A) for (const cx of A) {
    if ((cx === 6 && cy === 6) || (cx === 6 && cy === A[A.length - 1]) || (cy === 6 && cx === A[A.length - 1])) continue;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
  }
  const format = (mask) => {
    const f = bch(mask, 0x537, 10) ^ 0x5412, b = (i) => (f >> i) & 1; // level M = 00
    for (let i = 0; i <= 5; i++) set(8, i, b(i));
    set(8, 7, b(6)); set(8, 8, b(7)); set(7, 8, b(8));
    for (let i = 9; i < 15; i++) set(14 - i, 8, b(i));
    for (let i = 0; i < 8; i++) set(N - 1 - i, 8, b(i));
    for (let i = 8; i < 15; i++) set(8, N - 15 + i, b(i));
    set(8, N - 8, 1);
  };
  format(0);
  if (ver >= 7) { const v = bch(ver, 0x1f25, 12); for (let i = 0; i < 18; i++) { const a = N - 11 + (i % 3), b = Math.floor(i / 3), bit = (v >> i) & 1; set(a, b, bit); set(b, a, bit); } }
  let k = 0;
  for (let right = N - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let j = 0; j < N; j++) for (let c = 0; c < 2; c++) {
      const x = right - c, y = ((right + 1) & 2) === 0 ? N - 1 - j : j;
      if (!fixed[y][x] && k < out.length * 8) { M[y][x] = !!((out[k >> 3] >> (7 - (k & 7))) & 1); k++; }
    }
  }
  const MASKS = [(x, y) => (x + y) % 2 === 0, (x, y) => y % 2 === 0, (x) => x % 3 === 0, (x, y) => (x + y) % 3 === 0, (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
    (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0, (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0, (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0];
  const apply = (m) => { for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (!fixed[y][x] && MASKS[m](x, y)) M[y][x] = !M[y][x]; };
  const penalty = () => {
    let p = 0, dark = 0;
    for (let a = 0; a < N; a++) for (const get of [(i) => M[a][i], (i) => M[i][a]]) {
      let run = 1, s = '';
      for (let i = 0; i < N; i++) { s += get(i) ? '1' : '0'; if (i && get(i) === get(i - 1)) { run++; if (run === 5) p += 3; else if (run > 5) p++; } else run = 1; }
      p += 40 * ((s.match(/(?=10111010000|00001011101)/g) || []).length);
    }
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { if (M[y][x]) dark++; if (x && y && M[y][x] === M[y - 1][x] && M[y][x] === M[y][x - 1] && M[y][x] === M[y - 1][x - 1]) p += 3; }
    return p + 10 * Math.floor(Math.abs((dark * 100) / (N * N) - 50) / 5);
  };
  let best = 0, bp = Infinity;
  for (let m = 0; m < 8; m++) { apply(m); format(m); const p = penalty(); if (p < bp) { bp = p; best = m; } apply(m); }
  apply(best); format(best);
  return M;
}

/** Two rows per text line, light modules drawn so it scans on dark terminals. */
export function qrText(M, q = 2) {
  const N = M.length, at = (x, y) => !(x >= 0 && y >= 0 && x < N && y < N && M[y][x]);
  const lines = [];
  for (let y = -q; y < N + q; y += 2) { let s = ''; for (let x = -q; x < N + q; x++) { const a = at(x, y), b = y + 1 < N + q && at(x, y + 1); s += a ? (b ? '█' : '▀') : b ? '▄' : ' '; } lines.push(s); }
  return lines.join('\n');
}
export function qrSvg(M, q = 4) {
  const N = M.length + q * 2; let d = '';
  M.forEach((r, y) => r.forEach((v, x) => { if (v) d += `M${x + q} ${y + q}h1v1h-1z`; }));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${N} ${N}" shape-rendering="crispEdges"><rect width="${N}" height="${N}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
}
