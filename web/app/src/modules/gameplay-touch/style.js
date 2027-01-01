// Styles of the touch layer. Everything is scoped to .tc or to html.tc-on, which exists only in touch mode.
export const SERIF = `'Garamond', 'EB Garamond', 'Palatino Linotype', 'Book Antiqua', Palatino, Georgia, 'Noto Serif SC', 'Noto Serif CJK SC', 'Source Han Serif SC', 'Songti SC', 'STSong', 'SimSun', serif`;

export const CORE_CSS = `
html.tc-on { --tc-l: max(10px, env(safe-area-inset-left, 0px)); --tc-r: max(10px, env(safe-area-inset-right, 0px)); --tc-t: max(8px, env(safe-area-inset-top, 0px)); --tc-b: max(10px, env(safe-area-inset-bottom, 0px));
  --tc-u: 1; --tc-side: 0px; }
html.tc-on, html.tc-on body { overflow: hidden; overscroll-behavior: none; touch-action: manipulation; -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; -webkit-tap-highlight-color: transparent; -webkit-text-size-adjust: 100%; text-size-adjust: 100%; position: fixed; inset: 0; width: 100%; height: 100%; }
html.tc-on #view { touch-action: none; }
html.tc-on input:not([type=range]), html.tc-on textarea { -webkit-user-select: text; user-select: text; -webkit-touch-callout: default; }
html.tc-on input[type=range] { touch-action: pan-y; }

.tc { --brass: #b8955a; --brass2: #e2c88f; --brass3: #6f552c; --ivory: #efe4cc; --ink: #2e2015; --rubric: #7c2a1c;
  --b: calc(54px * var(--tc-u)); --B: calc(68px * var(--tc-u)); --g: calc(8px * var(--tc-u)); --S: calc(124px * var(--tc-u));
  position: fixed; inset: 0; pointer-events: none; overflow: hidden; font-family: ${SERIF}; color: var(--ivory); font-size: 14px; line-height: 1.2;
  -webkit-font-smoothing: antialiased; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
.tc *, .tc *::before, .tc *::after { box-sizing: border-box; }
.tc button { font: inherit; color: inherit; margin: 0; padding: 0; border: 0; background: none; cursor: pointer; outline: none; -webkit-appearance: none; appearance: none; }
.tc .en { font-style: italic; opacity: .72; font-weight: normal; }
.tc svg { display: block; pointer-events: none; }
.tc [hidden] { display: none !important; }

/* ---------- controls ---------- */
.tc-hud { position: absolute; inset: 0; transition: opacity .35s; }
.tc.gone .tc-hud, .tc.gone .tc-hud * { opacity: 0; visibility: hidden; pointer-events: none !important; }
.tc.idle .tc-hud { opacity: .28; transition: opacity 1.2s; }
body[data-dialogue] .tc-hud, body[data-dialogue] .tc-pop { opacity: 0; visibility: hidden; transition: opacity .2s, visibility 0s .2s; }
body[data-dialogue] .tc-hud *, body[data-dialogue] .tc-pop, body[data-dialogue] .tc-pop * { pointer-events: none !important; }

.tc-btn { pointer-events: auto; touch-action: none; position: relative; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 1px;
  width: var(--b); height: var(--b); border-radius: 50%; color: var(--ivory); flex: none;
  background: radial-gradient(circle at 38% 30%, rgba(92,66,40,.78), rgba(28,19,12,.72) 72%) !important;
  box-shadow: inset 0 0 0 1px rgba(184,149,90,.7), inset 0 0 0 3px rgba(15,9,5,.45), inset 0 0 0 4px rgba(184,149,90,.18), 0 2px 8px rgba(0,0,0,.4);
  text-shadow: 0 1px 2px rgba(0,0,0,.8); transition: transform .08s, box-shadow .15s, opacity .2s; }
.tc-btn > * { pointer-events: none; }
.tc-btn svg { width: calc(19px * var(--tc-u)); height: calc(19px * var(--tc-u)); color: var(--brass2); flex: none; }
.tc-btn .zh { font-size: calc(11.5px * var(--tc-u)); line-height: 1.05; white-space: nowrap; letter-spacing: .02em; }
.tc-btn .en { font-size: calc(9px * var(--tc-u)); line-height: 1; white-space: nowrap; margin-top: -1px; max-width: 92%; overflow: hidden; text-overflow: clip; }
.tc-btn.big { width: var(--B); height: var(--B); box-shadow: inset 0 0 0 1.5px rgba(226,200,143,.85), inset 0 0 0 4px rgba(15,9,5,.5), inset 0 0 0 5px rgba(184,149,90,.3), 0 3px 12px rgba(0,0,0,.45); }
.tc-btn.big svg { width: calc(25px * var(--tc-u)); height: calc(25px * var(--tc-u)); }
.tc-btn.big .zh { font-size: calc(13px * var(--tc-u)); }
.tc-btn.big .en { font-size: calc(10px * var(--tc-u)); }
.tc-btn.long .zh { font-size: calc(10px * var(--tc-u)); letter-spacing: 0; }
.tc-btn.down { transform: scale(.92); background: radial-gradient(circle at 40% 35%, rgba(150,112,60,.9), rgba(60,40,20,.85) 75%) !important; }
.tc-btn.on { color: #1d130a; text-shadow: none; background: radial-gradient(circle at 38% 30%, #ecd6a2, #a9844a 80%) !important; box-shadow: inset 0 0 0 1px #f3dfae, 0 0 10px rgba(232,190,110,.35); }
.tc-btn.on svg { color: #2e2015; }
.tc-btn.hot { box-shadow: inset 0 0 0 2px #f0d79c, inset 0 0 0 4px rgba(15,9,5,.5), 0 0 14px rgba(240,200,120,.6); }
.tc-btn.dim { opacity: .42; }
.tc-btn .badge { position: absolute; right: -2px; top: -2px; min-width: 18px; height: 18px; padding: 0 4px; border-radius: 9px; background: var(--rubric); color: #f6e7c1; font-size: 11px; line-height: 18px; box-shadow: 0 0 0 1px var(--brass); text-shadow: none; }

/* top bar */
.tc-bar { position: absolute; left: var(--tc-l); top: var(--tc-t); display: flex; gap: calc(5px * var(--tc-u)); align-items: flex-start; }
.tc-bar .tc-btn { width: calc(50px * var(--tc-u)); height: calc(46px * var(--tc-u)); border-radius: 6px; }
.tc-bar .tc-btn svg { width: calc(17px * var(--tc-u)); height: calc(17px * var(--tc-u)); }
.tc-bar .tc-btn .zh { font-size: calc(11px * var(--tc-u)); }
.tc-bar .tc-btn .en { font-size: calc(8.5px * var(--tc-u)); }
.tc-bar.right { left: auto; right: calc(var(--tc-r) + var(--tc-side)); }

/* action cluster */
.tc-pad { position: absolute; right: calc(var(--tc-r) + 6px + var(--tc-side)); bottom: calc(var(--tc-b) + 4px); display: grid; grid-template-columns: repeat(3, auto); gap: var(--g); align-items: center; justify-items: center; }
.tc-pad .cell { width: var(--b); height: var(--b); }
.tc-pad.row { display: flex; gap: 10px; align-items: center; }
.tc-pad.row .tc-btn, .tc-btn.pill { width: auto; min-width: var(--b); height: calc(46px * var(--tc-u)); border-radius: 23px; flex-direction: row; gap: 8px; padding: 0 16px 0 13px; }
.tc-btn.pill .lbl { display: flex; flex-direction: column; align-items: flex-start; gap: 1px; }
.tc-btn.pill .zh { font-size: calc(13.5px * var(--tc-u)); letter-spacing: .08em; }
.tc-btn.pill .en { font-size: calc(10.5px * var(--tc-u)); max-width: none; margin: 0; }
.tc-btn.pill.big { height: calc(54px * var(--tc-u)); border-radius: 27px; padding: 0 22px 0 16px; }
.tc-btn.pill.big svg { width: calc(22px * var(--tc-u)); height: calc(22px * var(--tc-u)); }
.tc-btn.pill.big .zh { font-size: calc(15px * var(--tc-u)); }
.tc-aux { position: absolute; left: calc(var(--tc-l) + var(--S) + 34px); bottom: calc(var(--tc-b) + 4px); display: flex; flex-direction: column; gap: var(--g); }
.tc-mid { position: absolute; left: 50%; bottom: calc(var(--tc-b) + 8px); transform: translateX(-50%); display: flex; flex-direction: column; align-items: center; gap: 8px; }

/* joystick */
.tc-stick { position: absolute; left: 0; top: 0; width: var(--S); height: var(--S); margin: calc(var(--S) / -2) 0 0 calc(var(--S) / -2); border-radius: 50%; opacity: .62; transition: opacity .25s; will-change: transform;
  background: radial-gradient(circle, rgba(30,20,12,.18) 40%, rgba(30,20,12,.5) 100%); box-shadow: inset 0 0 0 1.5px rgba(184,149,90,.75), inset 0 0 0 5px rgba(15,9,5,.25), inset 0 0 0 6px rgba(184,149,90,.2), 0 2px 10px rgba(0,0,0,.3); }
.tc-stick.live { opacity: .95; }
.tc-stick.run { box-shadow: inset 0 0 0 2px #f0d79c, inset 0 0 0 5px rgba(15,9,5,.3), 0 0 18px rgba(240,200,120,.55); }
.tc-stick > svg { position: absolute; inset: 0; width: 100%; height: 100%; color: rgba(226,200,143,.7); }
.tc-knob { position: absolute; left: 50%; top: 50%; width: 42%; height: 42%; margin: -21% 0 0 -21%; border-radius: 50%; will-change: transform;
  background: radial-gradient(circle at 38% 30%, #6b4d2e, #24180e 75%); box-shadow: inset 0 0 0 1.5px var(--brass2), inset 0 0 0 4px rgba(15,9,5,.6), 0 3px 8px rgba(0,0,0,.55); }
.tc-knob::after { content: ''; position: absolute; left: 50%; top: 50%; width: 9px; height: 9px; margin: -4.5px; transform: rotate(45deg); background: var(--brass2); opacity: .8; }
.tc-stick .runlbl { position: absolute; left: 50%; bottom: calc(100% + 16px); transform: translateX(-50%); white-space: nowrap; font-size: 12px; color: var(--brass2); text-shadow: 0 1px 3px #000; opacity: 0; transition: opacity .15s; letter-spacing: .1em; }
.tc-stick.run .runlbl { opacity: 1; color: #ffe7ad; }

/* prompts and marks */
.tc-hint { position: absolute; left: calc(var(--tc-l) + var(--S) + 40px); right: calc(var(--tc-r) + var(--tc-side) + var(--tc-padw, 200px) + 20px); margin: 0 auto; bottom: calc(var(--tc-b) + 6px); max-width: 420px; text-align: center; font-size: 13.5px; line-height: 1.45; letter-spacing: .06em; text-shadow: 0 1px 2px #000, 0 0 10px rgba(0,0,0,.8); opacity: 0; transition: opacity .6s; padding: 6px 14px; background: radial-gradient(closest-side, rgba(10,7,4,.6), rgba(10,7,4,.35) 60%, rgba(10,7,4,0)); }
.tc.nostick .tc-hint { left: 15%; right: 15%; }
.tc.sided .tc-hint { left: calc(var(--tc-l) + 6px); right: auto; width: 300px; bottom: auto; top: calc(var(--tc-t) + 120px * var(--tc-u)); text-align: left; background: none; padding: 0; }
.tc-hint.on { opacity: .95; }
.tc-hint .en { display: block; font-size: 12px; letter-spacing: .02em; opacity: .85; }
.tc-aim { position: absolute; left: 0; top: 0; width: 44px; height: 44px; margin: -22px 0 0 -22px; border-radius: 50%; border: 1.5px solid var(--brass2); box-shadow: 0 0 10px rgba(240,200,120,.6), inset 0 0 8px rgba(240,200,120,.4); }
.tc-aim::after { content: ''; position: absolute; left: 50%; top: 50%; width: 8px; height: 8px; margin: -4px; transform: rotate(45deg); background: #ffe7ad; }
.tc-aim.cancel { border-color: #d0705c; box-shadow: none; } .tc-aim.cancel::after { background: #d0705c; }
.tc-frame { position: absolute; inset: calc(var(--tc-t) + 56px) calc(var(--tc-r) + 6px) var(--tc-b) var(--tc-l); border: 1px dashed rgba(226,200,143,.35); border-radius: 10px; }
.tc-frame > span { position: absolute; left: 50%; top: 6px; transform: translateX(-50%); white-space: nowrap; font-size: 13px; color: var(--brass2); text-shadow: 0 1px 3px #000; letter-spacing: .06em; padding: 3px 12px; border-radius: 12px; background: rgba(20,14,8,.45); }
.tc-frame .en { margin-left: 10px; font-size: 12px; }
.tc.pen .tc-hint, html.tc-popped .tc-hint, html.tc-popped .tc-frame, html.tc-popped .tc-stick { visibility: hidden; }
.tc-restore { position: absolute; right: var(--tc-r); top: var(--tc-t); opacity: .35; }

/* popovers */
.tc-pop { position: absolute; pointer-events: auto; touch-action: pan-y; overflow-y: auto; overflow-x: hidden; overscroll-behavior: contain; padding: 12px 14px 14px; color: var(--ivory);
  background-color: #1f150d; background-image: linear-gradient(180deg, rgba(255,220,170,.05), rgba(0,0,0,.4)), var(--tc-wood, none); background-size: auto, 512px 512px;
  border: 1px solid #120b06; box-shadow: inset 0 0 0 1px rgba(184,149,90,.6), inset 0 0 0 4px rgba(15,9,5,.9), inset 0 0 0 5px rgba(184,149,90,.22), inset 0 0 30px rgba(0,0,0,.55), 0 12px 34px rgba(0,0,0,.6);
  max-height: calc(100% - var(--tc-t) - var(--tc-b)); animation: tcIn .18s ease both; scrollbar-width: thin; scrollbar-color: rgba(184,149,90,.45) transparent; }
@keyframes tcIn { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }
.tc-pop.tl { left: var(--tc-l); top: calc(var(--tc-t) + 52px * var(--tc-u)); max-height: calc(100% - var(--tc-t) - var(--tc-b) - 52px * var(--tc-u)); width: min(440px, calc(100vw - var(--tc-l) - var(--tc-r))); }
html.tc-short .tc-pop[data-pop=sky] { width: min(600px, calc(100vw - var(--tc-l) - var(--tc-r))); padding: 10px 14px; }
html.tc-short .tc-pop[data-pop=sky] h4 { margin: 6px 0 4px; } html.tc-short .tc-pop[data-pop=sky] h4:first-child { margin-top: 0; }
html.tc-short .tc-pop[data-pop=sky] input[type=range] { height: 30px; }
html.tc-short .tc-pop[data-pop=sky] .tc-opt { min-height: 40px; font-size: 13px !important; padding: 2px !important; }
html.tc-short .tc-pop[data-pop=sky] .tc-grid:last-child { grid-template-columns: repeat(7, minmax(0, 1fr)); }
html.tc-short .tc-pop[data-pop=more] { width: min(560px, calc(100vw - var(--tc-l) - var(--tc-r))); }
html.tc-short .tc-pop[data-pop=more] .tc-grid:first-of-type { grid-template-columns: repeat(5, minmax(0, 1fr)); }
html.tc-short .tc-pop[data-pop=more] .tc-opt { min-height: 42px; font-size: 13px !important; } html.tc-short .tc-pop[data-pop=more] .tc-opt svg { width: 18px; height: 18px; }
html.tc-short .tc-pop[data-pop=more] h4 { margin: 6px 0 5px; } html.tc-short .tc-pop[data-pop=more] input[type=range] { height: 30px; }
.tc-pop.tr { right: var(--tc-r); top: calc(var(--tc-t) + 52px * var(--tc-u)); max-height: calc(100% - var(--tc-t) - var(--tc-b) - 52px * var(--tc-u)); width: min(360px, calc(100vw - var(--tc-l) - var(--tc-r))); }
.tc-pop.br { right: var(--tc-r); bottom: var(--tc-b); width: min(450px, calc(100vw - var(--tc-l) - var(--tc-r))); }
html.tc-short .tc-pop.br { width: min(440px, calc(100vw - 400px)); min-width: min(340px, calc(100vw - 20px)); padding: 10px 12px; }
html.tc-short .tc-pop.br .tc-opt { min-height: 42px; padding: 3px 2px !important; font-size: 13px !important; gap: 1px; }
html.tc-short .tc-pop.br .tc-opt svg { width: 19px; height: 19px; }
html.tc-short .tc-pop.br .tc-grid { gap: 5px; } html.tc-short .tc-pop.br h4 { margin: 7px 0 5px; } html.tc-short .tc-pop.br h4:first-child { margin-top: 0; } html.tc-short .tc-pop.br .tc-note { margin-top: 6px; font-size: 12px; line-height: 1.3; }
.tc-pop h4 { margin: 10px 0 6px; font: 400 13.5px/1.3 ${SERIF}; letter-spacing: .14em; color: var(--brass); display: flex; align-items: baseline; gap: 8px; white-space: nowrap; }
.tc-pop h4:first-child { margin-top: 2px; }
.tc-pop h4::after { content: ''; flex: 1; height: 1px; background: linear-gradient(90deg, rgba(184,149,90,.5), transparent); align-self: center; }
.tc-pop h4 .en { font-size: 12px; letter-spacing: .03em; }
.tc-pop h4 output { order: 3; color: var(--brass2); letter-spacing: .04em; font-variant-numeric: tabular-nums; }
.tc-grid { display: grid; grid-template-columns: repeat(var(--n, 4), minmax(0, 1fr)); gap: 6px; }
.tc-grid + .tc-grid { margin-top: 6px; }
.tc-opt { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; min-height: 44px; min-width: 0; padding: 4px 3px !important; font-size: 14px !important; line-height: 1.15; text-align: center;
  border: 1px solid rgba(184,149,90,.42) !important; border-radius: 3px; background: linear-gradient(180deg, rgba(184,149,90,.14), rgba(0,0,0,.25)) !important; color: var(--ivory); }
.tc-opt .en { font-size: 11px; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.tc-opt svg { width: 22px; height: 22px; color: var(--brass2); flex: none; }
.tc-opt.sel { color: #1d130a !important; border-color: #e8cf98 !important; background: linear-gradient(180deg, #dcc088, #a9844a) !important; }
.tc-opt.sel svg { color: #2e2015; }
.tc-opt:active { filter: brightness(1.3); }
.tc-opt.wide { flex-direction: row; gap: 8px; }
.tc-opt.live { box-shadow: inset 0 -2px 0 #f6d58e; }
.tc-note { margin: 8px 2px 0; font-size: 12.5px; line-height: 1.4; opacity: .8; min-height: 1em; }
.tc-note .en { display: block; font-size: 12px; }
.tc-pop input[type=range] { -webkit-appearance: none; appearance: none; display: block; width: 100%; height: 36px; margin: 0; background: transparent; touch-action: none; }
.tc-pop input[type=range]::-webkit-slider-runnable-track { height: 4px; border-radius: 2px; background: linear-gradient(90deg, #1d2438 0%, #1d2438 20%, #c98a5a 28%, #b9c4c8 50%, #d08a48 74%, #1d2438 84%); box-shadow: 0 0 0 1px rgba(184,149,90,.4); }
.tc-pop input[type=range]::-webkit-slider-thumb { -webkit-appearance: none; width: 20px; height: 20px; margin-top: -8px; transform: rotate(45deg); border-radius: 3px; background: linear-gradient(135deg, #f3dfae, #a07a3e 60%, #6f552c); border: 1px solid #2a1c0e; box-shadow: 0 0 5px rgba(0,0,0,.7); }
.tc-pop input.plain::-webkit-slider-runnable-track { background: rgba(184,149,90,.5); }

/* rotate hint, above everything */
.tc-rotate { position: fixed; inset: 0; z-index: 40; display: none; flex-direction: column; align-items: center; justify-content: center; gap: 14px; text-align: center; padding: 30px;
  font-family: ${SERIF}; color: #efe4cc; background: radial-gradient(ellipse at 50% 45%, #241a12, #0b0806 75%); pointer-events: auto; touch-action: none; user-select: none; -webkit-user-select: none; }
.tc-rotate.on { display: flex; }
.tc-rotate svg { width: 72px; height: 72px; color: #e2c88f; animation: tcRot 2.6s ease-in-out infinite; }
@keyframes tcRot { 0%, 20% { transform: rotate(0); } 55%, 85% { transform: rotate(-90deg); } 100% { transform: rotate(0); } }
.tc-rotate b { font-weight: normal; font-size: 22px; letter-spacing: .2em; color: #e2c88f; }
.tc-rotate i { opacity: .7; font-size: 16px; margin-top: -6px; }
.tc-rotate button { margin-top: 18px; font: 15px ${SERIF}; color: #efe4cc; background: rgba(184,149,90,.12); border: 1px solid rgba(184,149,90,.55); padding: 12px 22px; border-radius: 3px; }
`;
