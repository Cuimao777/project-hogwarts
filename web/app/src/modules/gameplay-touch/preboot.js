// Runs before src/main.js (see index.html). Applies the mobile profile to the URL parameters
// and replaces a WebGPU startup failure with a bilingual notice. Inert in capture mode.
import { applyProfile, mobileLevel, isMobileDevice } from './device.js';
import { tr, isZh } from '../../i18n/lang.js';

const FONT = "Garamond,'Palatino Linotype',Georgia,'Noto Serif SC','Songti SC','STSong','SimSun',serif";
const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

const TEXT = {
  insecure: ['需要安全连接', 'A secure connection is required',
    'WebGPU 只能在 HTTPS 或本机地址下使用。请在电脑上运行 <b>start-mobile.bat</b>，再用手机打开它显示的 https:// 地址。',
    'WebGPU only works over HTTPS or on localhost. Run <b>start-mobile.bat</b> on the computer and open the https:// address it prints.'],
  gpu: ['无法启用 WebGPU', 'WebGPU is not available',
    '霍格沃茨需要支持 WebGPU 的浏览器。电脑请用新版 Chrome 或 Edge；安卓请用新版 Chrome；iPhone 和 iPad 需要 iOS 26 或更新版本的 Safari。',
    'Hogwarts needs a browser with WebGPU: a recent Chrome or Edge on desktop, recent Chrome on Android, or Safari on iOS 26 or later.'],
  lost: ['图形设备已断开', 'The graphics device was lost',
    '设备可能内存不足。请重新加载，或改用更轻的设置。',
    'The device may be out of memory. Reload, or try lighter settings.'],
};

function notice(kind, detail, links = []) {
  if (document.getElementById('tc-fatal')) return;
  const t = TEXT[kind], f = document.createElement('div');
  f.id = 'tc-fatal'; f.setAttribute('role', 'alert');
  f.style.cssText = `position:fixed;inset:0;z-index:50;display:flex;align-items:center;justify-content:center;padding:16px;box-sizing:border-box;overflow:auto;font-family:${FONT};background:radial-gradient(ellipse 70% 60% at 50% 45%,#1d1a22,#0e0f16 60%,#06070a);user-select:text;-webkit-user-select:text`;
  const a = 'display:inline-block;margin:6px;padding:10px 18px;border:1px solid #7c2a1c;color:#7c2a1c;text-decoration:none;font-size:15px';
  f.innerHTML = `<div style="max-width:560px;max-height:100%;overflow:auto;box-sizing:border-box;padding:24px 30px;color:#2e2015;text-align:center;line-height:1.55;background:radial-gradient(ellipse at 50% 40%,#e9d9b6,#dcc69a 60%,#bfa070);box-shadow:inset 0 0 40px rgba(110,70,25,.5),0 0 0 1px #6f552c,0 0 0 5px #1a120b,0 0 0 6px #b8955a">
<div style="letter-spacing:.45em;font-size:13px;color:#7c5a2a">${tr('霍格沃茨', 'HOGWARTS')}</div>
<div style="font-size:24px;letter-spacing:${isZh() ? '.14em' : '.04em'};margin:10px 0 12px;color:#7c2a1c">${tr(t[0], t[1])}</div>
<div style="font-size:15px">${tr(t[2], t[3])}</div>
${links.length ? `<div style="margin-top:12px">${links.map(([h, l]) => `<a style="${a}" href="${esc(h)}">${l}</a>`).join('')}</div>` : ''}
${detail ? `<div style="margin-top:12px;font:11px/1.4 Consolas,monospace;color:#7a6044;word-break:break-word">${esc(detail)}</div>` : ''}</div>`;
  document.body.append(f);
}

function watch(params) {
  const check = () => {
    const api = window.hogwarts;
    if (!api?.ready) return false;
    api.ready.then(() => {
      if (api.status === 'error') {
        const msg = String(api.fatal || '').split('\n')[0];
        if (!navigator.gpu) notice(window.isSecureContext ? 'gpu' : 'insecure', msg);
        else if (/WebGPU|adapter|requestDevice|GPU/i.test(msg) && !api.engine) notice('gpu', msg);
        return;
      }
      if (mobileLevel(params) !== 'off' || isMobileDevice()) api.engine?.gpu?.device?.lost?.then((l) => {
        if (l.reason === 'destroyed') return;
        notice('lost', l.message, [[location.href, tr('重新加载', 'Reload')], [location.pathname + '?mobile=1', tr('轻量模式', 'Lighter')], ...(window.__hogwartsMobile ? [['/__mobile', tr('返回', 'Return')]] : [])]);
      });
    });
    return true;
  };
  if (!check()) { let n = 0; const iv = setInterval(() => { if (check() || ++n > 600) clearInterval(iv); }, 100); }
}

try {
  const params = new URLSearchParams(location.search);
  if (!params.has('capture')) {
    const prof = applyProfile(params);
    if (Object.keys(prof.added).length) {
      const q = params.toString().replace(/=(&|$)/g, '$1').replace(/%2C/g, ',');
      history.replaceState(history.state, '', `${location.pathname}?${q}${location.hash}`);
    }
    window.__hogwartsProfile = prof;
    watch(params);
  }
} catch (e) { console.warn('[touch] preboot', e); }
