export const SERIF = `'Garamond', 'EB Garamond', 'Cormorant Garamond', 'Palatino Linotype', 'Book Antiqua', Palatino, Georgia, 'Noto Serif SC', 'Noto Serif CJK SC', 'Source Han Serif SC', 'Source Han Serif CN', 'Songti SC', 'STZhongsong', 'STSong', 'SimSun', serif`;
export const DISPLAY = `'Garamond', 'Palatino Linotype', 'Noto Serif SC', 'Noto Serif CJK SC', 'Source Han Serif SC', 'STZhongsong', 'Songti SC', 'STKaiti', 'KaiTi', 'SimSun', serif`;
export const BRUSH = `'Palatino Linotype', Garamond, 'STKaiti', 'KaiTi', 'Kaiti SC', 'Noto Serif SC', 'Songti SC', serif`;

const corner = (rot) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='28' height='28' viewBox='0 0 28 28'><g transform='rotate(${rot} 14 14)' fill='none' stroke='#b8955a' stroke-width='1.1'><path d='M2 26V8Q2 2 8 2h18'/><path d='M6 18V10q0-4 4-4h8' opacity='.6'/><path d='M6 6l3 0-3 3z' fill='#b8955a'/><circle cx='11' cy='11' r='1.2' fill='#b8955a' stroke='none'/></g></svg>`)}")`;

export const css = (T) => `
.gp { --serif: ${SERIF}; --display: ${DISPLAY}; --brush: ${BRUSH};
  --ink: #2e2015; --ink2: #5d4630; --ink3: #8a6f50; --rubric: #7c2a1c; --brass: #b8955a; --brass2: #e2c88f; --brass3: #6f552c;
  --ivory: #efe4cc; --ivory2: rgba(239,228,204,.62); --glow: 0 1px 2px rgba(0,0,0,.85), 0 0 14px rgba(0,0,0,.55);
  position: absolute; inset: 0; overflow: hidden; font-family: var(--serif); color: var(--ivory); font-size: 15px; line-height: 1.45;
  -webkit-font-smoothing: antialiased; user-select: none; -webkit-user-select: none; font-variant-numeric: lining-nums; }
.gp *, .gp *::before, .gp *::after { box-sizing: border-box; }
.gp.instant *, .gp.instant *::before, .gp.instant *::after { transition: none !important; animation-duration: 0s !important; animation-delay: 0s !important; }
.gp .en { font-style: italic; font-weight: normal; opacity: .68; letter-spacing: .02em; }
.gp .layer { position: absolute; inset: 0; pointer-events: none; transition: opacity .6s; }
.gp.hidden .layer.hud, .gp.hidden .layer.tools { opacity: 0; visibility: hidden; }
.gp.hidden .layer.tools * { pointer-events: none !important; }
.gp.modal .layer.hud, .gp.modal .layer.tools { opacity: 0; }
.gp .fade { opacity: 0; transition: opacity .9s ease, transform 1.2s ease, filter 1.2s ease; }
.gp .fade.on { opacity: 1; }

/* ---------- title ---------- */
.gp-title { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: flex-end; padding-bottom: 9vh; text-align: center; }
.gp-title::before { content: ''; position: absolute; inset: 0; background: linear-gradient(0deg, rgba(6,5,4,.62), rgba(6,5,4,.28) 26%, transparent 46%); }
.gp-title > * { position: relative; }
.gp-title h1 { margin: 0; font: 400 clamp(40px, 5vw, 84px)/1.2 var(--display); letter-spacing: .5em; margin-right: -.5em; color: #f3e6c6;
  text-shadow: 0 2px 3px rgba(0,0,0,.5), 0 0 40px rgba(255,196,120,.35), 0 0 80px rgba(0,0,0,.5); }
.gp-title .sub { margin-top: 6px; font-size: clamp(14px, 1.35vw, 20px); letter-spacing: .62em; margin-right: -.62em; color: var(--brass2); text-shadow: var(--glow); text-transform: uppercase; }
.gp-title .rule { width: min(380px, 36vw); height: 16px; margin: 8px 0 6px; color: var(--brass2); filter: drop-shadow(0 1px 2px #000); }
.gp-title .epi { font: 400 clamp(14px, 1.2vw, 18px) var(--brush); letter-spacing: .3em; color: var(--ivory); opacity: .85; text-shadow: var(--glow); }
.gp-title.play { animation: gpTitle 7.5s ease both; }
.gp-title.play h1 { animation: gpInk 7.5s cubic-bezier(.2,.6,.3,1) both; }
@keyframes gpTitle { 0%, 8% { opacity: 0 } 28%, 72% { opacity: 1 } 100% { opacity: 0 } }
@keyframes gpInk { 0%, 8% { filter: blur(10px); letter-spacing: .7em; margin-right: -.7em } 40% { filter: blur(0); letter-spacing: .5em; margin-right: -.5em } 100% { filter: blur(3px); letter-spacing: .46em; margin-right: -.46em } }

/* ---------- whisper / toast / hints ---------- */
.gp-whisper { position: absolute; left: 0; right: 0; top: 13vh; text-align: center; text-shadow: var(--glow); filter: blur(6px); transition: opacity 1.6s ease, filter 1.8s ease; }
.gp-whisper::before { content: ''; position: absolute; left: 50%; top: 50%; width: 560px; height: 220px; transform: translate(-50%,-50%); background: radial-gradient(closest-side, rgba(8,6,4,.5), rgba(8,6,4,.28) 55%, transparent); z-index: -1; }
.gp-whisper.on { filter: blur(0); }
.gp-whisper .zh { font: 400 30px/1.3 var(--display); letter-spacing: .32em; margin-right: -.32em; }
.gp-whisper .en { display: block; font-size: 16px; letter-spacing: .12em; margin-top: 2px; opacity: .8; }
.gp-whisper .fl { display: block; font-size: 12.5px; letter-spacing: .2em; color: var(--brass2); margin-top: 6px; }
.gp-whisper svg { width: 220px; height: 12px; color: var(--brass2); display: block; margin: 8px auto 4px; filter: drop-shadow(0 1px 1px #000); }

.gp-mode { position: absolute; left: 44px; top: 38px; text-shadow: var(--glow); transform: translateX(-8px); }
.gp-mode::before, .gp-status::before { content: ''; position: absolute; inset: -50px -90px -50px -80px; background: radial-gradient(closest-side, rgba(8,6,4,.4), transparent); z-index: -1; }
.gp-mode.on { transform: none; }
.gp.debugging .gp-mode, .gp.debugging .gp-spell, .gp.debugging .gp-status { visibility: hidden; }
.gp-mode .num { font-size: 13px; letter-spacing: .3em; color: var(--brass2); }
.gp-mode .zh { font: 400 28px/1.25 var(--display); letter-spacing: .24em; }
.gp-mode .zh .en { font-size: 17px; letter-spacing: .08em; margin-left: 6px; }
.gp-mode .keys { margin-top: 8px; font-size: 13.5px; color: var(--ivory); opacity: .82; line-height: 1.9; }
.gp-mode .keys span.k { margin-right: 16px; white-space: nowrap; }

.gp kbd { font: inherit; font-size: .86em; font-style: normal; display: inline-block; min-width: 1.55em; padding: 0 .38em; margin-right: .4em; text-align: center; line-height: 1.5em;
  border: 1px solid rgba(226,200,143,.55); border-radius: 3px; color: var(--brass2); background: rgba(20,14,8,.35); text-shadow: none; letter-spacing: 0; }

.gp-toast { position: absolute; left: 50%; bottom: 17vh; transform: translateX(-50%); text-align: center; text-shadow: var(--glow); font-size: 17px; letter-spacing: .14em; white-space: nowrap; transition-duration: .5s; padding: 8px 40px; background: radial-gradient(closest-side, rgba(8,6,4,.45), transparent); }
.gp-toast .en { margin-left: 10px; font-size: 15px; }
.gp-hint { position: absolute; left: 0; right: 0; bottom: 34px; text-align: center; font-size: 14px; letter-spacing: .08em; text-shadow: var(--glow); color: var(--ivory); }
.gp-hint.on { opacity: .78; }
.gp-hint .k { margin: 0 13px; white-space: nowrap; }
.gp-sub { position: absolute; left: 15%; right: 15%; bottom: 11vh; text-align: center; font-size: 21px; letter-spacing: .06em; text-shadow: var(--glow); transition-duration: .5s; }
.gp-sub .en { display: block; font-size: 17px; }
.gp-sub b { display: block; font-weight: normal; font-size: 14px; letter-spacing: .14em; color: var(--brass2); margin-bottom: 2px; }

/* ---------- reticle & prompt ---------- */
.gp-dot { position: absolute; left: 50%; top: 50%; width: 4px; height: 4px; margin: -2px; border-radius: 50%; background: rgba(245,232,200,.55); box-shadow: 0 0 3px rgba(0,0,0,.7); transition: all .25s; }
.gp-dot.hot { width: 10px; height: 10px; margin: -5px; background: transparent; border: 1px solid var(--brass2); transform: rotate(45deg); border-radius: 1px; }
.gp-prompt { position: absolute; left: 50%; top: calc(50% + 34px); transform: translateX(-50%); display: flex; align-items: center; gap: 10px; white-space: nowrap; text-shadow: var(--glow); transition: opacity .25s; padding: 6px 26px;
  background: radial-gradient(ellipse at center, rgba(10,7,4,.5), transparent 72%); }
.gp-prompt .seal { width: 26px; height: 26px; display: grid; place-items: center; font-size: 14px; color: #f6e7c1; border: 1px solid var(--brass); border-radius: 50%;
  background: radial-gradient(circle at 35% 30%, #5a4126, #1e140c); box-shadow: 0 0 0 2px rgba(20,12,6,.5), 0 1px 6px rgba(0,0,0,.6); text-shadow: none; }
.gp-prompt .zh { font-size: 17px; letter-spacing: .1em; }
.gp-prompt .en { font-size: 15px; }

.gp-spell { position: absolute; left: 42px; bottom: 34px; display: flex; flex-direction: row-reverse; align-items: center; gap: 12px; text-align: left; text-shadow: var(--glow); opacity: 0; transition: opacity 1.2s; }
.gp-spell.on { opacity: .42; } .gp-spell.on.shy { opacity: 0; } .gp-spell.on.hot { opacity: .95; transition-duration: .2s; }
.gp-spell .zh { font-size: 17px; letter-spacing: .16em; display: block; }
.gp-spell .en { font-size: 14px; display: block; }
.gp-spell kbd { opacity: 0; transition: opacity .8s; margin: 0; white-space: nowrap; } .gp-spell.hot kbd { opacity: .7; }
.gp-spell svg { width: 30px; height: 30px; color: var(--brass2); filter: drop-shadow(0 1px 2px #000); }

.gp-status { position: absolute; left: 44px; bottom: 34px; text-shadow: var(--glow); font-size: 15px; letter-spacing: .08em; }
.gp-status .zh { font-size: 18px; letter-spacing: .14em; }
.gp-status .zh .en { font-size: 14px; letter-spacing: .04em; margin-left: 6px; }
.gp-status .meta { font-size: 13.5px; opacity: .8; }
.gp-status .keys { font-size: 13px; opacity: .7; margin-top: 4px; }
.gp-status .keys .k { margin-right: 14px; }

.gp-frost { position: absolute; inset: 0; box-shadow: inset 0 0 120px 10px rgba(190,210,230,.16); transition: opacity 1s; }
.gp-frost .mark { position: absolute; left: 50%; top: 26px; transform: translateX(-50%); display: flex; gap: 10px; align-items: center; font-size: 14px; letter-spacing: .3em; color: #dfe6ea; text-shadow: var(--glow); opacity: .75; }
.gp-frost svg { width: 18px; height: 18px; }

.gp-focus { position: absolute; width: 54px; height: 54px; margin: -27px; pointer-events: none; transition: opacity .8s, transform .3s; opacity: 0; transform: scale(1.3); }
.gp-focus.on { opacity: 1; transform: none; transition: opacity .1s, transform .25s; }
.gp-focus::before { content: ''; position: absolute; inset: 0; border: 1px solid var(--brass2); -webkit-mask: linear-gradient(#000,#000) top left/14px 14px no-repeat, linear-gradient(#000,#000) top right/14px 14px no-repeat, linear-gradient(#000,#000) bottom left/14px 14px no-repeat, linear-gradient(#000,#000) bottom right/14px 14px no-repeat; }
.gp-focus span { position: absolute; top: 58px; left: 50%; transform: translateX(-50%); font-size: 13px; white-space: nowrap; text-shadow: var(--glow); color: var(--brass2); }

/* ---------- surfaces ---------- */
.gp-wood { pointer-events: auto; color: var(--ivory); position: absolute;
  background: linear-gradient(180deg, rgba(255,220,170,.05), rgba(0,0,0,.35)), ${T.wood}; background-size: auto, 640px 512px;
  border: 1px solid #120b06; box-shadow: inset 0 0 0 1px rgba(184,149,90,.55), inset 0 0 0 4px rgba(15,9,5,.9), inset 0 0 0 5px rgba(184,149,90,.22), inset 0 0 40px rgba(0,0,0,.6), 0 14px 40px rgba(0,0,0,.6); }
.gp-wood::before { content: ''; position: absolute; inset: 7px; pointer-events: none; opacity: .8;
  background: ${corner(0)} top left no-repeat, ${corner(90)} top right no-repeat, ${corner(180)} bottom right no-repeat, ${corner(270)} bottom left no-repeat; }
.gp-paper { pointer-events: auto; color: var(--ink); position: absolute; background: ${T.parchment} center/100% 100%;
  box-shadow: 0 1px 1px rgba(60,35,10,.5), 0 18px 50px rgba(0,0,0,.65), inset 0 0 30px rgba(110,70,25,.35); }
.gp-paper kbd { color: var(--ink); border-color: rgba(70,45,20,.5); background: rgba(255,250,235,.25); box-shadow: 0 1px 0 rgba(70,45,20,.35); }
.gp-scroll { overflow-y: auto; overflow-x: hidden; scrollbar-width: thin; scrollbar-color: rgba(184,149,90,.45) transparent; overscroll-behavior: contain; }
.gp-paper .gp-scroll, .gp-paper.gp-scroll { scrollbar-color: rgba(90,60,30,.4) transparent; }

.gp h2 { margin: 0; font: 400 22px/1.3 var(--display); letter-spacing: .22em; color: var(--brass2); }
.gp h2 .en { font-size: 15px; letter-spacing: .06em; margin-left: 4px; }
.gp-paper h2 { color: var(--ink); }
.gp h3 { margin: 18px 0 8px; font: 400 14.5px/1.3 var(--serif); letter-spacing: .18em; color: var(--brass); display: flex; align-items: baseline; gap: 8px; white-space: nowrap; }
.gp h3::after { content: ''; flex: 1; height: 1px; background: linear-gradient(90deg, rgba(184,149,90,.5), transparent); align-self: center; }
.gp h3 .en { font-size: 13px; }
.gp-paper h3 { color: var(--rubric); } .gp-paper h3::after { background: linear-gradient(90deg, rgba(124,42,28,.45), transparent); }
.gp .orn { display: block; width: 100%; height: 12px; color: var(--brass); margin: 8px 0; opacity: .8; }
.gp-paper .orn { color: var(--ink3); }

/* ---------- controls ---------- */
.gp button { font: inherit; color: inherit; cursor: pointer; background: none; border: 0; padding: 0; margin: 0; }
.gp button:focus { outline: none; } .gp button:focus-visible { outline: 1px dotted var(--brass2); outline-offset: 2px; }
.gp .btn { display: inline-flex; align-items: baseline; gap: 6px; padding: 4px 11px; font-size: 14px; line-height: 1.4; color: var(--ivory); white-space: nowrap;
  border: 1px solid rgba(184,149,90,.42); background: linear-gradient(180deg, rgba(184,149,90,.14), rgba(0,0,0,.25)); box-shadow: inset 0 1px 0 rgba(255,230,180,.08); border-radius: 2px; transition: background .15s, border-color .15s, color .15s; }
.gp .btn .en { font-size: 12.5px; }
.gp .btn:hover { border-color: var(--brass2); background: linear-gradient(180deg, rgba(184,149,90,.3), rgba(60,40,15,.4)); }
.gp .btn.sel { color: #1d130a; border-color: #e8cf98; background: linear-gradient(180deg, #dcc088, #a9844a); box-shadow: inset 0 1px 0 rgba(255,245,220,.6), 0 1px 3px rgba(0,0,0,.5); }
.gp .btn:disabled { opacity: .32; cursor: default; pointer-events: none; }
.gp-paper .btn { color: var(--ink); border-color: rgba(80,52,25,.5); background: rgba(120,80,40,.08); box-shadow: none; }
.gp-paper .btn:hover { background: rgba(124,42,28,.12); border-color: var(--rubric); color: var(--rubric); }
.gp-paper .btn.sel { background: var(--rubric); color: #f1e2c2; border-color: var(--rubric); }
.gp .btns { display: flex; flex-wrap: wrap; gap: 6px; }
.gp .grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; } .gp .grid3 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; } .gp .grid4 { display: grid; grid-template-columns: repeat(4, 1fr); gap: 5px; }
.gp .grid2 .btn, .gp .grid3 .btn, .gp .grid4 .btn { justify-content: center; padding: 4px 4px; }
.gp .stack .btn { flex-direction: column; align-items: center; gap: 0; padding: 5px 2px; line-height: 1.25; }
.gp .stack .btn .en { font-size: 11.5px; }

.gp .row { display: grid; grid-template-columns: 92px 1fr 62px; align-items: center; gap: 10px; margin: 7px 0; font-size: 14px; }
.gp .row > label { line-height: 1.15; color: var(--ivory); }
.gp .row > label .en { display: block; font-size: 11.5px; }
.gp .row output { text-align: right; color: var(--brass2); font-size: 14px; font-variant-numeric: tabular-nums lining-nums; white-space: nowrap; }
.gp input[type=range] { -webkit-appearance: none; appearance: none; width: 100%; height: 18px; margin: 0; background: transparent; cursor: pointer; --p: 50%; }
.gp input[type=range]:focus { outline: none; }
.gp input[type=range]::-webkit-slider-runnable-track { height: 3px; background: linear-gradient(90deg, var(--brass) var(--p), rgba(0,0,0,.55) var(--p)); box-shadow: 0 1px 0 rgba(255,220,160,.12), inset 0 1px 1px #000; border-radius: 2px; }
.gp input[type=range]::-webkit-slider-thumb { -webkit-appearance: none; width: 13px; height: 13px; margin-top: -5px; transform: rotate(45deg); border-radius: 2px;
  background: linear-gradient(135deg, #f3dfae, #a07a3e 60%, #6f552c); border: 1px solid #2a1c0e; box-shadow: 0 0 4px rgba(0,0,0,.7); }
.gp input[type=range]:hover::-webkit-slider-thumb { background: linear-gradient(135deg, #fff3d0, #c49a55 60%, #7f6232); }
.gp input[type=range]:disabled { opacity: .35; cursor: default; }
.gp select { font: inherit; font-size: 14px; color: var(--ivory); background: rgba(0,0,0,.4); border: 1px solid rgba(184,149,90,.42); padding: 3px 6px; border-radius: 2px; width: 100%; outline: none; }
.gp select option { background: #1e150e; color: var(--ivory); }
.gp .chk { display: flex; align-items: center; gap: 9px; margin: 6px 0; font-size: 14px; cursor: pointer; }
.gp .chk i { flex: none; width: 12px; height: 12px; transform: rotate(45deg); border: 1px solid var(--brass); background: rgba(0,0,0,.4); position: relative; margin: 0 2px; }
.gp .chk.sel i::after { content: ''; position: absolute; inset: 2px; background: var(--brass2); }
.gp .chk .en { font-size: 12.5px; }
.gp .x { position: absolute; right: 20px; top: 18px; width: 26px; height: 26px; font-size: 20px; line-height: 24px; opacity: .55; z-index: 2; }
.gp .x:hover { opacity: 1; }
.gp .note { font-size: 12.5px; opacity: .6; font-style: italic; margin: 4px 0; }

/* ---------- side panel ---------- */
.gp-side { right: 22px; top: 22px; max-height: calc(100% - 44px); width: 348px; display: flex; flex-direction: column; transition: opacity .4s, transform .4s; }
.gp-side > header { padding: 22px 26px 0; flex: none; }
.gp-side > .body { padding: 0 14px 18px 26px; margin: 0 10px 14px 0; flex: 1; min-height: 0; -webkit-mask: linear-gradient(#000 calc(100% - 18px), transparent); }
.gp-side .tabs { display: flex; gap: 0; margin: 2px 0 10px; border-bottom: 1px solid rgba(184,149,90,.3); }
.gp-side .tabs button { flex: 1; padding: 6px 0 7px; font-size: 14.5px; letter-spacing: .1em; opacity: .6; border-bottom: 2px solid transparent; margin-bottom: -1px; line-height: 1.2; }
.gp-side .tabs button .en { display: block; font-size: 11.5px; }
.gp-side .tabs button.sel { opacity: 1; color: var(--brass2); border-bottom-color: var(--brass); }
.gp-side .tabs button:hover { opacity: 1; }
.gp-side .pane > h3:first-child { margin-top: 8px; }
.gp-side > .body > h3:first-child { margin-top: 6px; }
.gp.panel-hidden .gp-side, .gp.panel-hidden .gp-lapse { opacity: 0; transform: translateX(20px); pointer-events: none; visibility: hidden; }
.gp details { margin: 4px 0; border-top: 1px solid rgba(184,149,90,.15); }
.gp summary { cursor: pointer; padding: 7px 0; font-size: 14px; color: var(--brass2); list-style: none; letter-spacing: .06em; }
.gp summary::-webkit-details-marker { display: none; }
.gp summary::before { content: '›'; display: inline-block; width: 16px; transition: transform .2s; color: var(--brass); }
.gp details[open] summary::before { transform: rotate(90deg); }
.gp summary small { opacity: .5; margin-left: 6px; }
.gp .ctl { margin: 8px 0 10px; font-size: 13.5px; }
.gp .ctl .top { display: flex; justify-content: space-between; gap: 8px; } .gp .ctl output { color: var(--brass2); }
.gp .keys-list { list-style: none; margin: 8px 0; padding: 0; counter-reset: k; }
.gp .keys-list li { display: flex; align-items: center; gap: 8px; padding: 4px 6px; border-bottom: 1px solid rgba(184,149,90,.14); font-size: 13.5px; cursor: pointer; }
.gp .keys-list li:hover { background: rgba(184,149,90,.12); }
.gp .keys-list li b { font-weight: normal; color: var(--brass2); width: 22px; font-style: italic; }
.gp .keys-list li span { flex: 1; opacity: .8; font-variant-numeric: tabular-nums; }
.gp .keys-list li button { opacity: .5; padding: 0 4px; } .gp .keys-list li button:hover { opacity: 1; color: var(--brass2); }

/* ---------- menu ---------- */
.gp-veil { position: absolute; inset: 0; background: radial-gradient(ellipse at center, rgba(10,7,4,.35), rgba(5,4,3,.72)); pointer-events: auto; animation: gpIn .35s ease both; }
.gp-veil.left { background: linear-gradient(90deg, rgba(8,6,4,.88), rgba(8,6,4,.66) 30%, rgba(8,6,4,.2) 52%, transparent 68%); }
@keyframes gpIn { from { opacity: 0 } to { opacity: 1 } }
@keyframes gpRise { from { opacity: 0; transform: translateY(10px) } to { opacity: 1; transform: none } }
.gp-menu { position: absolute; left: 7vw; top: 50%; transform: translateY(-50%); width: 440px; pointer-events: auto; text-shadow: var(--glow); }
.gp-menu > * { animation: gpRise .45s ease both; }
.gp-menu h2 { font-size: 26px; letter-spacing: .4em; }
.gp-menu ol { list-style: none; margin: 14px 0 18px; padding: 0; }
.gp-menu li button { display: grid; grid-template-columns: 58px 1fr; width: 100%; text-align: left; padding: 7px 0; align-items: baseline; opacity: .78; transition: opacity .2s, transform .25s; }
.gp-menu li button:hover, .gp-menu li.cur button { opacity: 1; transform: translateX(8px); }
.gp-menu li .n { font-size: 15px; color: var(--brass); letter-spacing: .1em; }
.gp-menu li .zh { font: 400 23px/1.3 var(--display); letter-spacing: .2em; }
.gp-menu li .zh .en { font-size: 16px; margin-left: 6px; }
.gp-menu li .d { grid-column: 2; font-size: 13px; color: var(--ivory2); letter-spacing: .06em; max-height: 0; overflow: hidden; transition: max-height .3s; }
.gp-menu li button:hover .d, .gp-menu li.cur .d { max-height: 40px; }
.gp-menu li.cur .zh { color: var(--brass2); }
.gp-menu li.cur .n::before { content: '◆'; font-size: 8px; position: absolute; margin: 7px 0 0 -16px; }
.gp-menu li.off button { opacity: .35; }
.gp-menu ol.films { max-height: 62vh; padding-right: 12px; }
.gp-menu ol.films li button { padding: 5px 0; grid-template-columns: 58px 1fr; } .gp-menu ol.films li .zh { font-size: 19px; letter-spacing: .12em; } .gp-menu ol.films li .zh .en { font-size: 14px; }
.gp-menu ol.films li .d { display: none; }
.gp-menu footer { display: flex; flex-wrap: wrap; gap: 8px 20px; font-size: 14.5px; padding-top: 14px; border-top: 1px solid rgba(184,149,90,.3); }
.gp-menu footer button { opacity: .8; } .gp-menu footer button:hover { opacity: 1; color: var(--brass2); }

/* ---------- help ---------- */
.gp-help { left: 50%; top: 50%; width: min(1320px, 95vw); max-height: 94vh; transform: translate(-50%, -50%); display: flex; flex-direction: column; padding: 30px 44px 26px; }
.gp-help header { text-align: center; flex: none; }
.gp-help header h2 { font-size: 28px; letter-spacing: .4em; }
.gp-help header .orn { width: 320px; margin: 6px auto 4px; }
.gp-help .cols { columns: 4 270px; column-gap: 34px; column-rule: 1px solid rgba(90,60,30,.18); min-height: 0; padding: 4px 6px; }
.gp-help section { break-inside: avoid; margin-bottom: 12px; }
.gp-help .pages { display: flex; justify-content: center; gap: 8px; margin: 6px 0 10px; }
.gp-help .spells { display: grid; grid-template-columns: repeat(auto-fill, minmax(270px, 1fr)); gap: 14px 34px; padding: 8px 10px 16px; min-height: 0; }
.gp-help .spells > div { display: grid; grid-template-columns: 30px 1fr; gap: 2px 12px; align-items: start; }
.gp-help .spells svg { width: 28px; height: 28px; color: var(--rubric); grid-row: span 2; margin-top: 3px; }
.gp-help .spells b { font-weight: normal; font-size: 16px; } .gp-help .spells b kbd { float: right; font-size: 12px; }
.gp-help .spells p { margin: 0; font-size: 13.5px; color: var(--ink2); } .gp-help .spells p .en { display: block; font-size: 12.5px; }
.gp-help .spells .wide { grid-column: 1 / -1; display: block; } .gp-help .spells .wide dl { grid-template-columns: 190px 1fr; }
.gp-help section h3 { margin-top: 8px; }
.gp-help section.cur h3::before { content: '◆'; font-size: 9px; align-self: center; }
.gp-help dl { margin: 0; display: grid; grid-template-columns: 96px 1fr; gap: 4px 10px; font-size: 14px; align-items: baseline; }
.gp-help dt { text-align: right; line-height: 1.5; }
.gp-help dt kbd { margin: 0 0 1px 2px; font-size: 11.5px; padding: 0 .3em; min-width: 1.5em; }
.gp-help dd { margin: 0; line-height: 1.3; }
.gp-help dd .en { font-size: 12.5px; margin-left: 6px; color: var(--ink2); opacity: .95; }

/* ---------- npc card ---------- */
.gp-card { right: 40px; top: 50%; width: 360px; max-height: 80vh; transform: translateY(-50%) rotate(.4deg); padding: 26px 28px 22px; display: flex; flex-direction: column; }
.gp-card.mini { top: auto; bottom: 40px; transform: none; width: 290px; padding: 16px 20px; }
.gp-card .crest { display: flex; gap: 14px; align-items: center; }
.gp-card .crest svg { width: 44px; height: 52px; flex: none; filter: drop-shadow(0 1px 1px rgba(0,0,0,.3)); }
.gp-card h2 { font-size: 23px; letter-spacing: .04em; line-height: 1.15; }
.gp-card.mini h2 { font-size: 18px; }
.gp-card .who { font-size: 13.5px; color: var(--ink2); margin-top: 3px; }
.gp-card .fact { margin: 6px 0; font-size: 15px; }
.gp-card .fact small { display: block; font-size: 12px; letter-spacing: .16em; color: var(--rubric); }
.gp-card .fact .en { margin-left: 6px; font-size: 13.5px; }
.gp-card ol { list-style: none; margin: 0; padding: 0 6px 0 0; font-size: 14px; min-height: 60px; flex: 1; }
.gp-card li { display: grid; grid-template-columns: 48px 1fr; gap: 8px; padding: 3px 4px; border-bottom: 1px dotted rgba(90,60,30,.25); color: var(--ink2); }
.gp-card li time { font-variant-numeric: tabular-nums lining-nums; }
.gp-card li .w { display: block; font-size: 12px; opacity: .75; }
.gp-card li.now { color: var(--ink); background: linear-gradient(90deg, rgba(124,42,28,.16), transparent); box-shadow: inset 2px 0 var(--rubric); }
.gp-card li.past { opacity: .55; }
.gp-card footer { display: flex; gap: 8px; margin-top: 14px; flex: none; align-items: center; }
.gp-card.mini footer { margin-top: 8px; }
.gp-card .say { color: var(--ink2); margin: 8px 0 0; font-size: 14px; }
.gp-card .say .en { display: block; font-size: 13px; margin-left: .5em; }
.gp-card .crest .en { font-size: 13px; }
.gp-card li .en { font-size: 12.5px; }

/* ---------- time lapse ---------- */
.gp-lapse { left: 50%; bottom: 30px; transform: translateX(-50%); padding: 18px 36px 18px; display: flex; align-items: center; gap: 26px; }
.gp.panel-hidden .gp-lapse { transform: translate(-50%, 16px); }
.gp-lapse .clock { min-width: 190px; }
.gp-lapse .clock b { display: block; font: 400 34px/1.1 var(--display); color: var(--brass2); letter-spacing: .06em; font-variant-numeric: tabular-nums lining-nums; }
.gp-lapse .clock span { font-size: 13.5px; opacity: .85; white-space: nowrap; }
.gp-lapse .bar { height: 2px; background: rgba(0,0,0,.5); margin-top: 8px; } .gp-lapse .bar i { display: block; height: 100%; background: var(--brass); width: 0; }
.gp-lapse .row { grid-template-columns: 54px 1fr 44px; margin: 8px 0 0; }

/* ---------- map ---------- */
.gp-map { left: 50%; top: 50%; transform: translate(-50%, -50%); width: min(1500px, 96vw); height: min(940px, 93vh); display: grid; grid-template-columns: 1fr 290px; padding: 14px; gap: 0; }
.gp-map .sheet { position: relative; overflow: hidden; background: #cdb68a; box-shadow: inset 0 0 0 1px #000, 0 0 0 1px rgba(184,149,90,.5); cursor: grab; }
.gp-map .sheet.drag { cursor: grabbing; }
.gp-map canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
.gp-map .sheet::after { content: ''; position: absolute; inset: 0; pointer-events: none; box-shadow: inset 0 0 60px rgba(70,40,10,.55); }
.gp-map aside { display: flex; flex-direction: column; min-height: 0; padding: 10px 8px 6px 22px; }
.gp-map aside h3 { margin: 14px 0 4px; font-size: 13.5px; }
.gp-map .tabs { display: flex; gap: 4px; margin: 4px 0 8px; } .gp-map .tabs .btn { flex: 1; justify-content: center; padding: 4px 2px; }
.gp-map input[type=search] { font: inherit; font-size: 14px; width: 100%; padding: 5px 8px; color: var(--ivory); background: rgba(0,0,0,.35); border: 0; border-bottom: 1px solid rgba(184,149,90,.6); outline: none; user-select: text; }
.gp-map input::placeholder { color: rgba(239,228,204,.4); font-style: italic; }
.gp-map .list { flex: 1; min-height: 0; padding-right: 8px; }
.gp-map .list button { display: flex; width: 100%; justify-content: space-between; align-items: baseline; gap: 8px; text-align: left; padding: 3px 6px; font-size: 14.5px; border-left: 2px solid transparent; }
.gp-map .list button .en { font-size: 12px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; }
.gp-map .list button span:first-child { white-space: nowrap; }
.gp-map .list button:hover, .gp-map .list button.hot { background: rgba(184,149,90,.16); border-left-color: var(--brass2); color: #fff3d6; }
.gp-map .list button i { display: inline-block; width: 7px; height: 7px; transform: rotate(45deg); margin-right: 8px; }
.gp-map .tip { position: absolute; z-index: 3; pointer-events: none; padding: 7px 13px 8px; background: ${T.paper}; color: var(--ink); box-shadow: 0 4px 14px rgba(40,20,5,.45), inset 0 0 0 1px rgba(90,60,30,.5); font-size: 16px; white-space: nowrap; display: none; }
.gp-map .tip .en { display: block; font-size: 13.5px; } .gp-map .tip small { display: block; font-size: 12px; color: var(--rubric); margin-top: 2px; }
.gp-map .loading { position: absolute; inset: 0; display: grid; place-items: center; color: var(--ink2); font: 20px var(--brush); letter-spacing: .3em; }
.gp-map .floors { position: absolute; left: 18px; bottom: 18px; z-index: 2; display: none; gap: 3px; align-items: center; color: var(--ink); font-size: 13px; background: rgba(235,220,185,.75); padding: 5px 8px; box-shadow: inset 0 0 0 1px rgba(90,60,30,.4); }
.gp-map .floors button { min-width: 26px; padding: 1px 4px; font-size: 13px; color: var(--ink); }
.gp-map .floors button.sel { background: var(--rubric); color: #f1e2c2; }

/* ---------- debug ---------- */
.gp-debug { position: absolute; left: 12px; top: 12px; bottom: 12px; width: 640px; max-width: calc(100vw - 24px); pointer-events: auto; display: flex; flex-direction: column;
  font: 12px/1.45 Consolas, 'Cascadia Mono', 'Microsoft YaHei', monospace; color: #d9d2c3; background: rgba(14,12,10,.86); border: 1px solid rgba(184,149,90,.4); box-shadow: 0 8px 30px rgba(0,0,0,.5); user-select: text; -webkit-user-select: text; }
.gp-debug header { display: flex; align-items: center; gap: 14px; padding: 8px 12px; border-bottom: 1px solid rgba(184,149,90,.25); flex: none; }
.gp-debug header b { font-size: 22px; font-weight: normal; color: #e8cf98; min-width: 92px; }
.gp-debug header b small { font-size: 11px; opacity: .6; margin-left: 4px; }
.gp-debug canvas { flex: 1; height: 38px; min-width: 0; }
.gp-debug .body { overflow-y: auto; padding: 8px 12px 12px; flex: 1; min-height: 0; scrollbar-width: thin; }
.gp-debug h4 { margin: 10px 0 5px; font-weight: normal; font-size: 11.5px; color: #c9a868; letter-spacing: .08em; border-bottom: 1px solid rgba(184,149,90,.18); padding-bottom: 2px; }
.gp-debug h4:first-child { margin-top: 2px; }
.gp-debug .kv { display: grid; grid-template-columns: 1fr 1fr; gap: 1px 22px; }
.gp-debug .kv div { display: flex; justify-content: space-between; gap: 8px; white-space: nowrap; }
.gp-debug .kv div.wide { grid-column: 1 / -1; }
.gp-debug .kv span { opacity: .62; } .gp-debug .kv em { font-style: normal; color: #f0e8d6; overflow: hidden; text-overflow: ellipsis; }
.gp-debug .kv em.na { opacity: .4; }
.gp-debug .cols { display: grid; grid-template-columns: 1.25fr 1fr; gap: 0 22px; }
.gp-debug .bars div { display: grid; grid-template-columns: 1fr 54px; position: relative; padding: 0 3px; white-space: nowrap; }
.gp-debug .bars div span { overflow: hidden; text-overflow: ellipsis; position: relative; } .gp-debug .bars div em { font-style: normal; text-align: right; position: relative; }
.gp-debug .bars div i { position: absolute; left: 0; top: 2px; bottom: 2px; background: rgba(201,168,104,.2); }
.gp-debug .bars .bad { color: #e58a7a; }
.gp-debug .bt { display: flex; flex-wrap: wrap; gap: 4px; margin: 4px 0; }
.gp-debug button.b { font: inherit; padding: 2px 8px; border: 1px solid rgba(201,168,104,.35); background: rgba(255,255,255,.04); color: inherit; }
.gp-debug button.b:hover { background: rgba(201,168,104,.2); }
.gp-debug button.b.sel { background: #c9a868; color: #17110a; }
.gp-debug button.b:disabled { opacity: .35; cursor: default; }
.gp-debug select { font: inherit; width: auto; padding: 1px 4px; }
.gp-debug .err { color: #e8a090; white-space: pre-wrap; word-break: break-all; max-height: 120px; overflow: auto; }
.gp-debug .lbl { opacity: .55; align-self: center; margin-right: 4px; }

@media (max-height: 760px) {
  .gp-menu li button { padding: 3px 0; } .gp-menu li .zh { font-size: 20px; } .gp-menu ol { margin: 8px 0 10px; }
  .gp-help { padding: 18px 30px 14px; } .gp-help dl { font-size: 12.5px; gap: 1px 8px; grid-template-columns: 88px 1fr; } .gp-help dd .en { font-size: 11.5px; margin-left: 4px; } .gp-help dt kbd { font-size: 10.5px; line-height: 1.35em; } .gp-help section h3 { margin: 4px 0; } .gp-help header h2 { font-size: 23px; } .gp-help section { margin-bottom: 6px; }
  .gp-side { top: 12px; max-height: calc(100% - 24px); right: 12px; } .gp .row { margin: 4px 0; } .gp h3 { margin: 12px 0 6px; }
}
/* single-language interface */
.gp-menu footer { align-items: center; }
.gp-menu footer button.lang { opacity: 1; color: var(--brass2); border: 1px solid rgba(184,149,90,.6); border-radius: 3px; padding: 2px 12px; background: rgba(28,19,12,.45); }
.gp-menu footer button.lang:hover { border-color: var(--brass2); }
.gp-map .list button span:first-child { white-space: normal; }
html[data-lang=en] .gp-title h1 { letter-spacing: .18em; margin-right: -.18em; }
html[data-lang=en] .gp-title.play h1 { animation-name: gpInkEn; }
@keyframes gpInkEn { 0%, 8% { filter: blur(10px); letter-spacing: .26em; margin-right: -.26em } 40% { filter: blur(0); letter-spacing: .18em; margin-right: -.18em } 100% { filter: blur(3px); letter-spacing: .16em; margin-right: -.16em } }
html[data-lang=en] .gp-title .epi, html[data-lang=en] .gp-frost .mark, html[data-lang=en] .gp-map .loading { letter-spacing: .1em; }
html[data-lang=en] .gp-whisper .zh { letter-spacing: .1em; margin-right: -.1em; padding: 0 20px; }
html[data-lang=en] .gp-whisper .fl { letter-spacing: .1em; }
html[data-lang=en] .gp-mode .zh, html[data-lang=en] .gp h2, html[data-lang=en] .gp h3, html[data-lang=en] .gp-menu h2, html[data-lang=en] .gp-help header h2 { letter-spacing: .08em; }
html[data-lang=en] .gp-card h2 { letter-spacing: .02em; }
html[data-lang=en] .gp-menu li .zh { letter-spacing: .05em; }
html[data-lang=en] .gp-menu ol.films li .zh { letter-spacing: .03em; }
html[data-lang=en] .gp-menu li .d { font-size: 14.5px; letter-spacing: .02em; }
html[data-lang=en] .gp-toast, html[data-lang=en] .gp-hint, html[data-lang=en] .gp-sub, html[data-lang=en] .gp-prompt .zh, html[data-lang=en] .gp-spell .zh, html[data-lang=en] .gp-status, html[data-lang=en] .gp-status .zh, html[data-lang=en] .gp-side .tabs button { letter-spacing: .03em; }
html[data-lang=en] .gp-toast { width: max-content; max-width: 80vw; white-space: normal; }
html[data-lang=en] .gp .stack .btn { white-space: normal; text-align: center; justify-content: center; }
html[data-lang=en] .gp-side .row { grid-template-columns: 92px 1fr 66px; }
html[data-lang=en] .gp-side .row output { font-size: 13px; }
`;
