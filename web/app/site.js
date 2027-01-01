const $ = (id) => document.getElementById(id);
const T = {
  lede: ['Your Hogwarts letter is a few years late. The castle is waiting.', '你的霍格沃茨来信迟到了很多年。城堡一直在等你。'],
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
};

const q = new URLSearchParams(location.search);
const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch {} } };
let lang = (q.get('lang') || store.get('hogwarts.lang')) === 'zh' ? 'zh' : 'en';
const t = (k) => T[k][lang === 'zh' ? 1 : 0];
let device = 'checking';

function render() {
  document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
  document.documentElement.dataset.lang = lang;
  for (const e of document.querySelectorAll('[data-t]')) e.textContent = t(e.dataset.t);
  $('lang').textContent = lang === 'zh' ? 'English' : '中文';
  $('device').textContent = t(device);
}
$('lang').onclick = () => { lang = lang === 'zh' ? 'en' : 'zh'; store.set('hogwarts.lang', lang); render(); };
render();

// trailer
const dlg = $('player'), video = dlg.querySelector('video');
$('watch').onclick = () => { if (!video.src) video.src = '/__cursor/assets/media/trailer-31a1711a4f.mp4'; dlg.showModal(); video.play().catch(() => {}); };
$('close').onclick = () => dlg.close();
dlg.addEventListener('close', () => video.pause());
dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });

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
    full.href = '/play.html?quality=low';
    if (device === 'dMobile') lite.href = '/lite.html?mobile=1';
    lite.classList.add('rec'); lite.parentNode.prepend(lite);
  }
  render();
}

showChoices();
