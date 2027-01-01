// Canvas-painted atlas: the monitor, paperwork, keyboard, clock, calendar and other printed matter.
import { canvas } from './gpu.js';
import { rng } from './util.js';

const SANS = `'Segoe UI', 'Microsoft YaHei', Arial, sans-serif`;
const MONO = `Consolas, 'Courier New', monospace`;
const SERIF = `Georgia, 'Times New Roman', 'Noto Serif SC', serif`;
const HAND = `'Ink Free', 'Segoe Print', 'KaiTi', cursive`;

export function buildAtlas() {
  const S = 4096;
  const [cv, g] = canvas(S, S);
  g.fillStyle = '#808080'; g.fillRect(0, 0, S, S);
  const R = rng(77), rects = {};
  let x = 0, y = 0, rowH = 0;
  const PAD = 8;
  const slot = (name, w, h, fn) => {
    if (x + w + PAD * 2 > S) { x = 0; y += rowH; rowH = 0; }
    const X = x + PAD, Y = y + PAD;
    g.save(); g.beginPath(); g.rect(X - PAD, Y - PAD, w + PAD * 2, h + PAD * 2); g.clip(); g.translate(X, Y);
    fn(g, w, h, R);
    g.restore();
    rects[name] = [(X + 0.5) / S, (Y + 0.5) / S, (X + w - 0.5) / S, (Y + h - 0.5) / S];
    x += w + PAD * 2; rowH = Math.max(rowH, h + PAD * 2);
  };
  const bg = (c, w, h) => { g.fillStyle = c; g.fillRect(-PAD, -PAD, w + PAD * 2, h + PAD * 2); };

  slot('screen', 1600, 900, drawScreen);
  slot('keys', 1200, 400, drawKeys);
  for (let i = 0; i < 6; i++) slot('doc' + i, 420, 594, (g, w, h, R) => drawDoc(g, w, h, R, i));
  slot('clock', 512, 512, drawClock);
  slot('calendar', 420, 560, drawCalendar);
  slot('poster', 480, 640, drawPoster);
  slot('photo', 360, 260, drawPhoto);
  slot('cork', 640, 440, drawCork);
  for (let i = 0; i < 4; i++) slot('note' + i, 128, 128, (g, w, h, R) => drawNote(g, w, h, R, i));
  slot('notebook', 640, 420, drawNotebook);
  slot('phone', 180, 380, drawPhone);
  slot('spines', 1024, 256, drawSpines);
  slot('binder', 512, 128, drawBinder);
  slot('noodle', 512, 256, drawNoodle);
  slot('box', 512, 384, drawBoxLabel);
  slot('receipt', 128, 420, drawReceipt);
  slot('drawing', 400, 300, drawChildDrawing);
  slot('mail', 400, 200, drawBill);
  slot('stain', 128, 128, (g, w, h) => { bg('#e8e6e0', w, h); });
  slot('rugpat', 512, 384, drawRug);
  slot('tissue', 256, 128, (g, w, h) => { bg('#9fb0b8', w, h); g.fillStyle = '#c9d3d6'; for (let i = 0; i < 30; i++) { g.beginPath(); g.arc(R() * w, R() * h, 6 + R() * 14, 0, 7); g.fill(); } });
  slot('cover', 300, 400, drawCover);
  return { cv, rects };
}

function lines(g, x, y, w, n, lh, R, c = '#555', th = 3) {
  g.fillStyle = c;
  for (let i = 0; i < n; i++) {
    let cx = x; const end = x + w * (i === n - 1 ? R.range(0.3, 0.8) : R.range(0.92, 1));
    while (cx < end) { const ww = Math.min(end - cx, R.range(8, 46)); g.fillRect(cx, y + i * lh, ww, th); cx += ww + R.range(4, 8); }
  }
}
function scribble(g, x, y, w, R, c = '#2a3550', s = 1) {
  g.strokeStyle = c; g.lineWidth = 1.6 * s; g.lineCap = 'round'; g.lineJoin = 'round';
  let cx = x;
  while (cx < x + w) {
    const ww = R.range(14, 50) * s; g.beginPath(); g.moveTo(cx, y);
    for (let k = 0; k < ww; k += 3 * s) g.lineTo(cx + k, y - R() * 7 * s + (R() < 0.1 ? 5 * s : 0) - (R() < 0.12 ? 6 * s : 0));
    g.stroke(); cx += ww + R.range(6, 12) * s;
  }
}
function paper(g, w, h, R, c = '#e9e7e1') {
  g.fillStyle = c; g.fillRect(-8, -8, w + 16, h + 16);
  for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(90,80,60,${R() * 0.04})`; g.fillRect(R() * w, R() * h, 2, 2); }
}

function drawScreen(g, w, h, R) {
  g.fillStyle = '#2b3440'; g.fillRect(-8, -8, w + 16, h + 16);
  const grd = g.createLinearGradient(0, 0, w, h); grd.addColorStop(0, '#3a4656'); grd.addColorStop(1, '#1f2731'); g.fillStyle = grd; g.fillRect(0, 0, w, h);
  // mail client behind
  const win = (x, y, ww, hh, title) => {
    g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(x + 6, y + 8, ww, hh);
    g.fillStyle = '#e6e9ec'; g.fillRect(x, y, ww, hh); g.fillStyle = '#cfd5db'; g.fillRect(x, y, ww, 30);
    g.fillStyle = '#39424c'; g.font = `14px ${SANS}`; g.fillText(title, x + 12, y + 20);
    g.fillStyle = '#6b747e'; g.fillRect(x + ww - 90, y + 16, 12, 2); g.strokeStyle = '#6b747e'; g.strokeRect(x + ww - 58, y + 10, 10, 10);
    g.beginPath(); g.moveTo(x + ww - 26, y + 10); g.lineTo(x + ww - 16, y + 20); g.moveTo(x + ww - 16, y + 10); g.lineTo(x + ww - 26, y + 20); g.stroke();
  };
  win(980, 40, 590, 760, 'Inbox (1,284) — Mail');
  g.fillStyle = '#d9dee3'; g.fillRect(980, 70, 150, 730);
  g.font = `14px ${SANS}`;
  ['Inbox', 'Unread', 'Flagged', 'Drafts', 'Sent', 'Archive', 'Q3 Reports', 'Finance', 'HR'].forEach((t, i) => { if (!i) { g.fillStyle = '#b9c6d4'; g.fillRect(980, 84, 150, 28); } g.fillStyle = '#3b444e'; g.fillText(t, 996, 103 + i * 30); });
  const subj = ['RE: RE: FW: Q3 reconciliation', 'Reminder: timesheet overdue', '[Action required] Budget v7', 'Minutes — alignment sync', 'RE: Revised forecast (final_v3)', 'Please review before EOD', 'Weekly status template', 'FW: Invoice discrepancies', 'Follow-up on follow-up', 'Mandatory compliance training', 'RE: Headcount plan', 'Updated: deadline moved up', 'Expense report rejected'];
  subj.forEach((s, i) => {
    const y = 80 + i * 55; g.fillStyle = i === 2 ? '#cdd8e4' : '#eef0f2'; g.fillRect(1132, y, 436, 53);
    if (i % 3 !== 1) { g.fillStyle = '#4a6d94'; g.beginPath(); g.arc(1146, y + 18, 4, 0, 7); g.fill(); }
    g.fillStyle = '#2c333b'; g.font = `600 14px ${SANS}`; g.fillText(['Finance Ops', 'M. Keller', 'Procurement', 'J. Lin', 'Admin', 'R. Osei', 'PMO', 'Accounts'][i % 8], 1158, y + 22);
    g.font = `13px ${SANS}`; g.fillStyle = '#4b5560'; g.fillText(s, 1158, y + 42);
    g.fillStyle = '#7b848e'; g.fillText(`${23 - (i >> 2)}:${String(59 - i * 4).padStart(2, '0')}`, 1520, y + 22);
  });
  // spreadsheet
  const X = 30, Y = 30, W = 1080, H = 790;
  win(X, Y, W, H, 'FY_Q3_cost_reconciliation_FINAL_v12 (2).xlsx');
  g.fillStyle = '#4d6a5c'; g.fillRect(X, Y + 30, W, 26);
  g.fillStyle = '#e8efe9'; g.font = `13px ${SANS}`; ['File', 'Home', 'Insert', 'Layout', 'Formulas', 'Data', 'Review', 'View'].forEach((t, i) => g.fillText(t, X + 14 + i * 70, Y + 48));
  g.fillStyle = '#dde1e4'; g.fillRect(X, Y + 56, W, 54);
  for (let i = 0; i < 34; i++) { g.fillStyle = i % 5 ? '#a9b1b8' : '#8d99a3'; g.fillRect(X + 14 + i * 30, Y + 64 + (i % 2) * 22, 18, 14); }
  g.fillStyle = '#f4f5f6'; g.fillRect(X, Y + 110, W, 26); g.fillStyle = '#555'; g.font = `italic 14px ${SERIF}`; g.fillText('fx', X + 90, Y + 128);
  g.font = `14px ${MONO}`; g.fillStyle = '#333'; g.fillText('=SUMIFS(Ledger!F:F,Ledger!B:B,$A14,Ledger!D:D,">="&Params!$C$3)-H13', X + 120, Y + 128);
  g.fillText('H14', X + 14, Y + 128);
  const gx = X + 40, gy = Y + 160, cw = 104, rh = 24, cols = 10, rows = 24;
  g.fillStyle = '#d5d9dd'; g.fillRect(X, Y + 136, W, 24); g.fillRect(X, Y + 136, 40, rows * rh + 24);
  g.font = `12px ${SANS}`; g.fillStyle = '#555';
  for (let c = 0; c < cols; c++) g.fillText('ABCDEFGHIJ'[c], gx + c * cw + 48, Y + 153);
  const head = ['Cost ctr', 'Dept', 'Budget', 'Actual', 'Var', 'Var %', 'Accrual', 'Adj.', 'Forecast', 'Status'];
  const dept = ['Ops-N', 'Ops-S', 'Logistics', 'Facilities', 'IT Infra', 'Sales E', 'Sales W', 'Support', 'Legal', 'Admin', 'R&D 2', 'Procure'];
  for (let r = 0; r < rows; r++) {
    const y = gy + r * rh; g.fillStyle = '#666'; g.font = `12px ${SANS}`; g.fillText(String(r + 1), X + 12, y + 16);
    if (r === 0) { g.fillStyle = '#c3ccd3'; g.fillRect(gx, y, cw * cols, rh); }
    else if (r % 2) { g.fillStyle = '#eceff1'; g.fillRect(gx, y, cw * cols, rh); }
    if (r === 9 || r === 17) { g.fillStyle = '#e6dfb8'; g.fillRect(gx + cw * 2, y, cw * 6, rh); }
    const b = R.range(20000, 480000), a = b * R.range(0.85, 1.25), v = a - b;
    const cells = r === 0 ? head : [`CC-${4100 + r * 7}`, dept[r % 12], b, a, v, (v / b * 100).toFixed(1) + '%', b * R() * 0.1, R() < 0.3 ? '' : (R() - 0.5) * 9000, a * 1.04, r === 17 ? '#REF!' : v > 20000 ? 'Review' : 'OK'];
    cells.forEach((t, c) => {
      const num = typeof t === 'number';
      const s = num ? (t < 0 ? '(' : '') + Math.abs(t).toLocaleString('en-US', { maximumFractionDigits: 0 }) + (t < 0 ? ')' : '') : t;
      g.font = `${r === 0 ? '600 ' : ''}13px ${SANS}`; g.fillStyle = (num && t < 0) || s === '#REF!' || s === 'Review' ? '#a33a32' : '#2a2f35';
      g.textAlign = num || c === 5 && r ? 'right' : 'left'; g.fillText(s, num || c === 5 && r ? gx + c * cw + cw - 6 : gx + c * cw + 6, y + 17); g.textAlign = 'left';
    });
  }
  g.strokeStyle = '#c4c9ce'; g.lineWidth = 1; g.beginPath();
  for (let c = 0; c <= cols; c++) { g.moveTo(gx + c * cw + 0.5, gy); g.lineTo(gx + c * cw + 0.5, gy + rows * rh); }
  for (let r = 0; r <= rows; r++) { g.moveTo(gx, gy + r * rh + 0.5); g.lineTo(gx + cw * cols, gy + r * rh + 0.5); }
  g.stroke();
  g.strokeStyle = '#3f6b52'; g.lineWidth = 2.5; g.strokeRect(gx + 7 * cw, gy + 13 * rh, cw, rh);
  g.fillStyle = '#d5d9dd'; g.fillRect(X, Y + H - 54 + 0, W, 54);
  ['Summary', 'Ledger', 'Params', 'Q3_adj', 'Q3_adj (2)', 'DO NOT EDIT', 'Sheet14'].forEach((t, i) => { g.fillStyle = i === 3 ? '#fff' : '#c9ced3'; g.fillRect(X + 50 + i * 110, Y + H - 52, 106, 24); g.fillStyle = '#333'; g.font = `12px ${SANS}`; g.fillText(t, X + 60 + i * 110, Y + H - 36); });
  // small chart window
  win(760, 520, 420, 280, 'Variance by month');
  g.strokeStyle = '#c8cdd2'; g.lineWidth = 1; for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(790, 580 + i * 45); g.lineTo(1160, 580 + i * 45); g.stroke(); }
  for (let i = 0; i < 12; i++) { const bh = R.range(30, 170); g.fillStyle = i > 8 ? '#a8625a' : '#6f8399'; g.fillRect(800 + i * 30, 760 - bh, 20, bh); }
  // notification
  g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(1226, 742, 350, 96); g.fillStyle = '#f2f3f4'; g.fillRect(1220, 736, 350, 96);
  g.fillStyle = '#5b6f86'; g.fillRect(1220, 736, 6, 96); g.fillStyle = '#222'; g.font = `600 15px ${SANS}`; g.fillText('Reminder', 1242, 764);
  g.font = `14px ${SANS}`; g.fillStyle = '#444'; g.fillText('Month-end close sync · 08:30 tomorrow', 1242, 790); g.fillStyle = '#777'; g.fillText('in 7 hours 48 minutes', 1242, 814);
  // taskbar
  g.fillStyle = '#1c2128'; g.fillRect(0, h - 40, w, 40);
  for (let i = 0; i < 9; i++) { g.fillStyle = ['#6d7f93', '#5d7a68', '#8a7a5c', '#7a6a80', '#5f7f86'][i % 5]; g.fillRect(560 + i * 52, h - 32, 24, 24); }
  g.fillStyle = '#cfd5db'; g.font = `14px ${SANS}`; g.fillText('00:42', w - 70, h - 15);
}

function drawKeys(g, w, h) {
  g.fillStyle = '#2a2c2f'; g.fillRect(-8, -8, w + 16, h + 16);
  const rows = ['`1234567890-=', 'QWERTYUIOP[]\\', "ASDFGHJKL;'", 'ZXCVBNM,./'];
  g.fillStyle = '#b8bcc0'; g.font = `600 30px ${SANS}`; g.textAlign = 'center'; g.textBaseline = 'middle';
  // 16 x 5 grid of glyph cells; each key samples one cell
  const all = rows.join('') + '⇧↵←↑→↓⌫';
  for (let i = 0; i < 80; i++) { const ch = all[i]; if (!ch) continue; g.fillText(ch, (i % 16) * 75 + 37, Math.floor(i / 16) * 80 + 40); }
  g.textAlign = 'left'; g.textBaseline = 'alphabetic';
}

function drawDoc(g, w, h, R, i) {
  paper(g, w, h, R, ['#ecebe6', '#e8e6df', '#efeee9', '#e6e3da', '#ebe9e4', '#e4e6e6'][i]);
  const m = 40;
  g.fillStyle = '#333'; g.font = `bold 20px ${i % 2 ? SERIF : SANS}`;
  g.fillText(['QUARTERLY STATEMENT', 'Internal Memorandum', 'INVOICE  No. 20481', 'Expense Reconciliation', 'Meeting Minutes', 'Audit Checklist'][i], m, 64);
  g.fillStyle = '#888'; g.fillRect(m, 78, w - 2 * m, 2);
  if (i === 0 || i === 2 || i === 3) {
    lines(g, m, 100, w * 0.5, 3, 14, R, '#777');
    for (let r = 0; r < 16; r++) {
      const y = 160 + r * 20; if (r % 2 === 0) { g.fillStyle = 'rgba(0,0,0,.05)'; g.fillRect(m, y - 4, w - 2 * m, 20); }
      g.fillStyle = '#555'; g.fillRect(m + 4, y + 4, R.range(60, 150), 4);
      for (let c = 0; c < 3; c++) g.fillRect(m + 190 + c * 52, y + 4, R.range(24, 40), 4);
      if (i === 3 && R() < 0.25) { g.fillStyle = 'rgba(230,210,60,.4)'; g.fillRect(m, y - 2, w - 2 * m, 16); }
    }
    g.strokeStyle = '#999'; g.strokeRect(m, 156, w - 2 * m, 320);
    if (i === 2) { g.save(); g.translate(290, 520); g.rotate(-0.2); g.strokeStyle = 'rgba(160,50,45,.6)'; g.lineWidth = 3; g.strokeRect(-70, -22, 140, 44); g.fillStyle = 'rgba(160,50,45,.6)'; g.font = `bold 24px ${SANS}`; g.fillText('OVERDUE', -56, 9); g.restore(); }
    else { g.strokeStyle = 'rgba(170,40,40,.7)'; g.lineWidth = 2; g.beginPath(); g.ellipse(m + 260, 160 + 20 * 6 + 6, 34, 13, 0, 0, 6.6); g.stroke(); scribble(g, m, 520, 160, R, '#8a2a2a'); }
  } else if (i === 5) {
    for (let r = 0; r < 18; r++) { const y = 110 + r * 24; g.strokeStyle = '#666'; g.strokeRect(m, y, 12, 12); lines(g, m + 26, y + 5, w - 2 * m - 30, 1, 10, R, '#666'); if (r < 7) { g.strokeStyle = '#2a3d70'; g.lineWidth = 2; g.beginPath(); g.moveTo(m + 2, y + 6); g.lineTo(m + 6, y + 11); g.lineTo(m + 15, y - 3); g.stroke(); g.lineWidth = 1; } }
  } else {
    let y = 110;
    while (y < h - 120) { const n = R.int(3, 7); lines(g, m, y, w - 2 * m, n, 13, R, '#5a5a5a'); y += n * 13 + 18; if (i === 1 && y > 250 && y < 300) { for (let b = 0; b < 8; b++) { const bh = R.range(20, 80); g.fillStyle = '#7d8790'; g.fillRect(m + 20 + b * 38, y + 84 - bh, 24, bh); } y += 110; } }
    scribble(g, w - 180, h - 70, 120, R, '#27345e', 1.6);
  }
  // coffee ring on one
  if (i === 4) { g.strokeStyle = 'rgba(120,80,40,.28)'; g.lineWidth = 5; g.beginPath(); g.arc(300, 430, 62, 0.3, 5.6); g.stroke(); g.lineWidth = 2; g.beginPath(); g.arc(304, 428, 58, 2, 6); g.stroke(); }
}

function drawClock(g, w, h) {
  g.fillStyle = '#d9d8d2'; g.fillRect(-8, -8, w + 16, h + 16);
  const c = w / 2; const grd = g.createRadialGradient(c, c, 100, c, c, 256); grd.addColorStop(0, '#e4e3dd'); grd.addColorStop(1, '#b9b7ae'); g.fillStyle = grd; g.fillRect(0, 0, w, h);
  g.fillStyle = '#26282a'; g.strokeStyle = '#26282a';
  for (let i = 0; i < 60; i++) { const a = (i / 60) * Math.PI * 2, r0 = i % 5 ? 222 : 205; g.lineWidth = i % 5 ? 3 : 9; g.beginPath(); g.moveTo(c + Math.sin(a) * r0, c - Math.cos(a) * r0); g.lineTo(c + Math.sin(a) * 236, c - Math.cos(a) * 236); g.stroke(); }
  g.font = `52px ${SANS}`; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (let i = 1; i <= 12; i++) { const a = (i / 12) * Math.PI * 2; g.fillText(String(i), c + Math.sin(a) * 165, c - Math.cos(a) * 165 + 3); }
  g.textAlign = 'left'; g.textBaseline = 'alphabetic';
}

function drawCalendar(g, w, h, R) {
  paper(g, w, h, R);
  const grd = g.createLinearGradient(0, 0, 0, 220); grd.addColorStop(0, '#7d8a94'); grd.addColorStop(1, '#b4b8b4'); g.fillStyle = grd; g.fillRect(20, 20, w - 40, 200);
  g.fillStyle = '#69737a'; g.beginPath(); g.moveTo(20, 220); for (let x = 20; x <= w - 20; x += 20) g.lineTo(x, 150 + Math.sin(x * 0.02) * 25 + R() * 10); g.lineTo(w - 20, 220); g.fill();
  g.fillStyle = '#4f5a60'; g.fillRect(20, 190, w - 40, 30);
  g.fillStyle = '#333'; g.font = `28px ${SERIF}`; g.fillText('NOVEMBER', 24, 262);
  for (let i = 0; i < 30; i++) {
    const k = i + 3, x = 24 + (k % 7) * 53, y = 285 + Math.floor(k / 7) * 52;
    g.strokeStyle = '#bbb'; g.strokeRect(x, y, 53, 52); g.fillStyle = '#444'; g.font = `15px ${SANS}`; g.fillText(String(i + 1), x + 5, y + 18);
    if (i < 17) { g.strokeStyle = 'rgba(60,60,70,.6)'; g.lineWidth = 2; g.beginPath(); g.moveTo(x + 10, y + 12); g.lineTo(x + 43, y + 44); g.moveTo(x + 43, y + 12); g.lineTo(x + 10, y + 44); g.stroke(); g.lineWidth = 1; }
    else if (R() < 0.4) { scribble(g, x + 6, y + 36, 30, R, '#8a3030', 0.8); }
    if (i === 24) { g.strokeStyle = '#a33'; g.lineWidth = 2.5; g.beginPath(); g.arc(x + 26, y + 26, 22, 0, 7); g.stroke(); g.lineWidth = 1; }
  }
}

function drawPoster(g, w, h, R) {
  // a faded travel print: mountains over a lake
  g.fillStyle = '#d8d2c4'; g.fillRect(-8, -8, w + 16, h + 16);
  const grd = g.createLinearGradient(0, 40, 0, 400); grd.addColorStop(0, '#5f7184'); grd.addColorStop(1, '#c9b79c'); g.fillStyle = grd; g.fillRect(36, 36, w - 72, 480);
  g.fillStyle = '#e6d6b8'; g.beginPath(); g.arc(320, 190, 42, 0, 7); g.fill();
  [['#8a8f98', 260, 90], ['#66707c', 320, 70], ['#48525e', 380, 40]].forEach(([c, base, amp], k) => { g.fillStyle = c; g.beginPath(); g.moveTo(36, 420); for (let x = 36; x <= w - 36; x += 12) g.lineTo(x, base - Math.abs(Math.sin(x * 0.011 + k * 2)) * amp - R() * 8); g.lineTo(w - 36, 420); g.fill(); });
  g.fillStyle = '#7c8790'; g.fillRect(36, 410, w - 72, 106);
  g.fillStyle = 'rgba(230,214,184,.5)'; for (let i = 0; i < 20; i++) g.fillRect(290 + R.range(-30, 30), 420 + i * 4.5, R.range(20, 70), 2);
  g.fillStyle = '#4a4a48'; g.font = `30px ${SERIF}`; g.textAlign = 'center'; g.fillText('S O M E D A Y', w / 2, 580); g.textAlign = 'left';
}

function drawPhoto(g, w, h, R) {
  g.fillStyle = '#ddd'; g.fillRect(-8, -8, w + 16, h + 16);
  const grd = g.createLinearGradient(0, 0, 0, h); grd.addColorStop(0, '#8fa3b0'); grd.addColorStop(0.6, '#c8bfae'); grd.addColorStop(0.61, '#7b8a8c'); grd.addColorStop(1, '#a89a80'); g.fillStyle = grd; g.fillRect(14, 14, w - 28, h - 28);
  g.fillStyle = 'rgba(60,55,55,.75)';
  [[140, 1], [190, 0.8], [225, 1.05]].forEach(([x, s]) => { g.beginPath(); g.arc(x, 200 - 80 * s, 11 * s, 0, 7); g.fill(); g.beginPath(); g.ellipse(x, 200 - 35 * s, 17 * s, 36 * s, 0, 0, 7); g.fill(); });
}

function drawCork(g, w, h, R) {
  g.fillStyle = '#8a6c4c'; g.fillRect(-8, -8, w + 16, h + 16);
  for (let i = 0; i < 9000; i++) { g.fillStyle = R() < 0.5 ? 'rgba(60,40,20,.25)' : 'rgba(200,170,130,.2)'; g.fillRect(R() * w, R() * h, 2 + R() * 3, 2 + R() * 2); }
  const pin = (x, y, ww, hh, c, rot, kind) => {
    g.save(); g.translate(x, y); g.rotate(rot); g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(4, 5, ww, hh); g.fillStyle = c; g.fillRect(0, 0, ww, hh);
    if (kind === 0) lines(g, 12, 20, ww - 24, Math.floor((hh - 30) / 12), 12, R, '#777');
    else if (kind === 1) for (let i = 0; i < 4; i++) scribble(g, 10, 26 + i * 20, ww - 40, R);
    else { g.fillStyle = '#7f8f99'; g.fillRect(8, 8, ww - 16, hh - 36); g.fillStyle = '#a9a08c'; g.fillRect(8, hh * 0.5, ww - 16, hh * 0.5 - 28); }
    g.fillStyle = ['#8c3b34', '#3d5a78', '#b09a48'][R.int(0, 2)]; g.beginPath(); g.arc(ww / 2, 8, 6, 0, 7); g.fill(); g.restore();
  };
  pin(30, 30, 150, 200, '#e5e3dc', -0.04, 0); pin(210, 40, 110, 110, '#d9cf8e', 0.06, 1); pin(350, 30, 160, 120, '#eee', -0.03, 2);
  pin(220, 190, 120, 110, '#b9c9c4', -0.05, 1); pin(380, 190, 200, 210, '#e2e0d8', 0.03, 0); pin(50, 270, 130, 120, '#d6b9a8', 0.05, 1); pin(530, 50, 80, 110, '#ddd', 0.08, 0);
}

function drawNote(g, w, h, R, i) {
  g.fillStyle = ['#d8cf8a', '#c9d3a0', '#d9b7a0', '#b5c6d1'][i]; g.fillRect(-8, -8, w + 16, h + 16);
  g.fillStyle = 'rgba(0,0,0,.06)'; g.fillRect(0, 0, w, 22);
  for (let k = 0; k < 4; k++) scribble(g, 14, 44 + k * 22, R.range(50, 90), R, '#33384a', 1.1);
}

function drawNotebook(g, w, h, R) {
  paper(g, w, h, R, '#e8e5da');
  g.strokeStyle = 'rgba(90,110,140,.35)'; for (let y = 50; y < h - 10; y += 22) { g.beginPath(); g.moveTo(10, y); g.lineTo(w - 10, y); g.stroke(); }
  for (let y = 70; y < h - 30; y += 22) if (R() < 0.85) scribble(g, 30, y, R.range(120, 250), R);
  for (let y = 70; y < 220; y += 22) scribble(g, 350, y, R.range(100, 240), R);
  g.strokeStyle = '#2a3550'; g.strokeRect(380, 260, 80, 40); g.strokeRect(500, 320, 90, 40); g.beginPath(); g.moveTo(460, 280); g.lineTo(540, 280); g.lineTo(540, 320); g.stroke();
  const grd = g.createLinearGradient(w / 2 - 40, 0, w / 2 + 40, 0); grd.addColorStop(0, 'rgba(0,0,0,0)'); grd.addColorStop(0.5, 'rgba(0,0,0,.3)'); grd.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = grd; g.fillRect(w / 2 - 40, 0, 80, h);
}

function drawPhone(g, w, h) {
  g.fillStyle = '#10151c'; g.fillRect(-8, -8, w + 16, h + 16);
  g.fillStyle = '#c8d0da'; g.font = `300 44px ${SANS}`; g.textAlign = 'center'; g.fillText('00:42', w / 2, 100); g.textAlign = 'left';
  for (let i = 0; i < 3; i++) { g.fillStyle = 'rgba(160,170,185,.28)'; g.fillRect(12, 150 + i * 58, w - 24, 50); g.fillStyle = '#aab4c0'; g.fillRect(24, 164 + i * 58, 70, 6); g.fillStyle = '#7d8794'; g.fillRect(24, 180 + i * 58, 120, 5); }
}

function drawSpines(g, w, h, R) {
  // 16 spines, 64 px each
  const pal = ['#5a4a44', '#3f4c58', '#6b6455', '#4a5548', '#7a7468', '#2f3338', '#6e4f45', '#56606a', '#8a8272', '#44403c'];
  for (let i = 0; i < 16; i++) {
    const x = i * 64; g.fillStyle = pal[i % pal.length]; g.fillRect(x, -8, 64, h + 16);
    g.fillStyle = 'rgba(230,225,210,.55)'; g.fillRect(x + 26, 40 + R() * 20, 10, 80 + R() * 60); g.fillRect(x + 10, 220, 44, 4); if (R() < 0.5) g.fillRect(x + 10, 20, 44, 8);
    g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(x, 0, 5, h); g.fillRect(x + 59, 0, 5, h);
  }
}
function drawBinder(g, w, h, R) {
  for (let i = 0; i < 4; i++) { const x = i * 128; g.fillStyle = '#dcdad2'; g.fillRect(x, -8, 128, h + 16); g.fillStyle = ['#5d6f80', '#7a6a5a', '#66735f', '#555'][i]; g.fillRect(x, 0, 128, 30); g.fillStyle = '#444'; g.font = `bold 22px ${SANS}`; g.fillText(['2019', 'Q1–Q2', 'TAX', 'MISC'][i], x + 22, 70); lines(g, x + 20, 88, 88, 2, 12, R, '#888'); }
}
function drawNoodle(g, w, h, R) {
  g.fillStyle = '#d9d4c8'; g.fillRect(-8, -8, w + 16, h + 16); g.fillStyle = '#9a4a3c'; g.fillRect(0, 30, w, 90); g.fillStyle = '#c7a45a'; g.fillRect(0, 130, w, 14);
  g.fillStyle = '#efe6d2'; g.font = `bold 54px ${SANS}`; g.fillText('NOODLES', 20, 95); g.fillText('NOODLES', 280, 95);
  lines(g, 20, 170, 200, 4, 14, R, '#888');
}
function drawBoxLabel(g, w, h, R) {
  g.fillStyle = '#9c8466'; g.fillRect(-8, -8, w + 16, h + 16);
  for (let i = 0; i < 3000; i++) { g.fillStyle = 'rgba(60,40,20,.08)'; g.fillRect(R() * w, R() * h, 6, 1); }
  g.fillStyle = 'rgba(190,170,130,.6)'; g.fillRect(w / 2 - 40, 0, 80, 120);
  g.fillStyle = '#ddd'; g.fillRect(60, 180, 180, 120); for (let i = 0; i < 40; i++) { g.fillStyle = '#222'; g.fillRect(75 + i * 3.6, 250, R() < 0.5 ? 1 : 2.5, 36); } lines(g, 75, 195, 150, 4, 12, R, '#555');
  g.fillStyle = 'rgba(40,30,25,.6)'; g.font = `40px ${HAND}`; g.fillText('misc.', 320, 300);
}
function drawReceipt(g, w, h, R) { paper(g, w, h, R, '#eeede8'); for (let y = 30; y < h - 30; y += 14) { g.fillStyle = '#777'; g.fillRect(12, y, R.range(30, 60), 4); g.fillRect(90, y, 24, 4); } }
function drawChildDrawing(g, w, h, R) {
  // a child's crayon castle, long forgotten
  paper(g, w, h, R, '#e6dfcc');
  const cr = (pts, c, lw = 5) => { g.strokeStyle = c; g.lineWidth = lw; g.lineCap = 'round'; for (let k = 0; k < 3; k++) { g.globalAlpha = 0.45; g.beginPath(); pts.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x + R.range(-2, 2), y + R.range(-2, 2))); g.stroke(); } g.globalAlpha = 1; };
  cr([[20, 250], [100, 240], [200, 252], [300, 242], [380, 250]], '#4a6a9a', 8);
  cr([[110, 240], [110, 150], [290, 150], [290, 240]], '#6a5a50');
  [[130, 150, 80], [200, 150, 50], [270, 150, 90]].forEach(([x, b, t]) => { cr([[x - 20, b], [x - 20, t + 30], [x + 20, t + 30], [x + 20, b]], '#6a5a50'); cr([[x - 26, t + 30], [x, t - 10], [x + 26, t + 30], [x - 26, t + 30]], '#a0483c'); cr([[x, t + 50], [x, t + 62]], '#d0a030', 8); });
  cr([[185, 240], [185, 200], [200, 188], [215, 200], [215, 240]], '#6a5a50');
  for (let i = 0; i < 7; i++) { const x = R.range(30, 370), y = R.range(20, 70); cr([[x - 7, y], [x + 7, y]], '#d0a030', 3); cr([[x, y - 7], [x, y + 7]], '#d0a030', 3); }
}
function drawBill(g, w, h, R) { paper(g, w, h, R, '#e2ddd0'); g.fillStyle = '#c9cfd2'; g.fillRect(150, 90, 200, 70); lines(g, 165, 105, 150, 3, 16, R, '#555'); g.fillStyle = '#7a4a44'; g.fillRect(330, 20, 46, 50); lines(g, 24, 26, 110, 2, 12, R, '#666'); }
function drawRug(g, w, h, R) {
  g.fillStyle = '#6d6a66'; g.fillRect(-8, -8, w + 16, h + 16);
  g.strokeStyle = '#8d877c'; g.lineWidth = 10; g.strokeRect(30, 30, w - 60, h - 60); g.lineWidth = 3; g.strokeRect(52, 52, w - 104, h - 104);
  g.strokeStyle = '#57544f'; g.lineWidth = 6; for (let i = 0; i < 5; i++) { const x = 116 + i * 70; g.beginPath(); g.moveTo(x, 130); g.lineTo(x + 30, h / 2); g.lineTo(x, h - 130); g.lineTo(x - 30, h / 2); g.closePath(); g.stroke(); }
  for (let i = 0; i < 12000; i++) { g.fillStyle = R() < 0.5 ? 'rgba(0,0,0,.12)' : 'rgba(255,255,255,.08)'; g.fillRect(R() * w, R() * h, 2, 2); }
}
function drawCover(g, w, h, R) {
  g.fillStyle = '#3e4a55'; g.fillRect(-8, -8, w + 16, h + 16); g.fillStyle = '#b8a888'; g.fillRect(40, 70, 220, 6); g.fillRect(40, 150, 220, 6);
  g.font = `30px ${SERIF}`; g.textAlign = 'center'; g.fillText('ACCOUNTS', w / 2, 122); g.textAlign = 'left';
}
