const $ = (id) => document.getElementById(id);
const T = {
  lede: ['Your Hogwarts letter is a few years late. The castle is waiting.', '你的霍格沃茨来信迟到了很多年。城堡一直在等你。'],
  login: ['Sign in with X to enter', '使用 X 登录进入'],
  logout: ['Sign out', '退出'],
  privacy: ['We only read your public profile. We never post on your behalf.', '我们只读取你的公开资料，绝不会代你发帖。'],
  rec: ['Best for this device', '推荐此设备'],
  full: ['Enter the full world', '进入完整世界'],
  fullD: ['940 rooms, 1,000 students, broom flight and spells. For gaming PCs with 8 GB of video memory or more.', '940 个房间、上千名学生、骑扫帚飞行与施法。适合 8 GB 以上显存的游戏电脑。'],
  lite: ['Fly over the castle', '飞越城堡'],
  liteD: ['The lighter edition: castle, lake, weather and eight spells.', '轻量版：城堡、黑湖、天气和八种咒语。'],
  watch: ['Watch the trailer', '观看预告片'],
  credit: ['Created by @CuiMao & Grok 5', '由 @CuiMao 与 Grok 5 共同完成'],
  follow: ['Follow @CuiMao', '关注 @CuiMao'],
  checking: ['Checking your device…', '正在检测你的设备……'],
  dFull: ['Your graphics card looks ready for the full world.', '你的显卡看起来可以运行完整世界。'],
  dLite: ['The full world is heavy for this device, so we suggest the lighter edition.', '完整世界对这台设备负担较重，建议选择轻量版。'],
  dMobile: ['This world was built for computers. Open this page on a PC for the best experience.', '这个世界是为电脑打造的。在电脑上打开本页体验最佳。'],
  dNone: ['This browser cannot run WebGPU. Open this page in a recent Chrome or Edge on a computer, or enjoy the trailer.', '当前浏览器不支持 WebGPU。请在电脑上用新版 Chrome 或 Edge 打开，或先观看预告片。'],
  signin: ['Please sign in with X to enter the castle.', '请先使用 X 登录，再进入城堡。'],
  denied: ['Sign-in was cancelled.', '已取消登录。'],
  expired: ['That sign-in attempt expired. Please try again.', '登录请求已过期，请重试。'],
  failed: ['X sign-in did not go through. Please try again in a moment.', 'X 登录没有成功，请稍后再试。'],
  busy: ['Too many owls at once. Please try signing in again later.', '来访的人太多了，请稍后再登录。'],
  unavailable: ['Sign-in is not open yet. Enjoy the trailer in the meantime.', '登录暂未开放，先看看预告片吧。'],
  offline: ['Could not reach the castle. Please reload the page.', '无法连接，请刷新页面。'],
};

const q = new URLSearchParams(location.search);
const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch {} } };
let lang = (q.get('lang') || store.get('hogwarts.lang')) === 'zh' ? 'zh' : 'en';
const t = (k) => T[k][lang === 'zh' ? 1 : 0];
let notice = T[q.get('auth')] && ['signin', 'denied', 'expired', 'failed', 'busy', 'unavailable'].includes(q.get('auth')) ? q.get('auth') : null;
let device = 'checking';

function render() {
  document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
  document.documentElement.dataset.lang = lang;
  for (const e of document.querySelectorAll('[data-t]')) e.textContent = t(e.dataset.t);
  $('lang').textContent = lang === 'zh' ? 'English' : '中文';
  $('notice').hidden = !notice; if (notice) $('notice').textContent = t(notice);
  $('device').textContent = t(device);
}
$('lang').onclick = () => { lang = lang === 'zh' ? 'en' : 'zh'; store.set('hogwarts.lang', lang); render(); };
render();

const next = q.get('next');
if (next && /^\/(play|lite)/.test(next)) $('login').href = '/auth/x/login?next=' + encodeURIComponent(next);
if (q.has('auth')) history.replaceState(null, '', '/');

// trailer
const dlg = $('player'), video = dlg.querySelector('video');
$('watch').onclick = () => { if (!video.src) video.src = '/media/trailer.mp4'; dlg.showModal(); video.play().catch(() => {}); };
$('close').onclick = () => dlg.close();
dlg.addEventListener('close', () => video.pause());
dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });

$('logout').onclick = async () => { await fetch('/auth/logout', { method: 'POST' }).catch(() => {}); location.replace('/'); };

async function detect() {
  let a = null;
  try { a = navigator.gpu && await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' }); } catch {}
  const info = a?.info || {};
  if (!a || info.isFallbackAdapter || a.isFallbackAdapter) return 'dNone';
  const ua = navigator.userAgent;
  if (navigator.userAgentData?.mobile || /Android|iPhone|iPad|Mobile/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'dMobile';
  const vendor = (info.vendor || '').toLowerCase(), arch = (info.architecture || '').toLowerCase();
  const lowMem = navigator.deviceMemory && navigator.deviceMemory < 8;
  // Browsers hide video memory, so this is a rough guess. Either edition can still be chosen.
  const strong = vendor === 'nvidia' ? !/pascal|maxwell|kepler/.test(arch) : vendor === 'amd' ? /rdna-[34]/.test(arch) : false;
  return strong && !lowMem ? 'dFull' : 'dLite';
}

async function showChoices() {
  $('choose').hidden = false;
  device = await detect();
  const full = $('full'), lite = $('lite');
  if (device === 'dNone') { full.classList.add('off'); lite.classList.add('off'); full.removeAttribute('href'); lite.removeAttribute('href'); $('watch').classList.add('primary'); }
  else if (device === 'dFull') full.classList.add('rec');
  else {
    full.href = '/play?quality=low';
    if (device === 'dMobile') lite.href = '/lite?mobile=1';
    lite.classList.add('rec'); lite.parentNode.prepend(lite);
  }
  render();
}

let me;
try { const r = await fetch('/auth/me', { credentials: 'same-origin' }); if (!r.ok) throw 0; me = await r.json(); }
catch { me = null; notice = 'offline'; }

if (me) {
  if (me.user) {
    $('who').hidden = false; $('handle').textContent = '@' + me.user.username;
    if (me.user.avatar) $('avatar').src = me.user.avatar; else $('avatar').hidden = true;
    notice = null;
  }
  if (!me.user && (me.configured || me.required)) {
    $('gate').hidden = false;
    if (!me.configured) { $('login').setAttribute('aria-disabled', 'true'); $('login').removeAttribute('href'); notice = 'unavailable'; }
  }
  if (me.user || !me.required) showChoices();
}
render();
