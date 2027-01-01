// Phone and tablet adjustments to the existing gameplay and letter interfaces. Only present in touch mode.
const T = 'html.tc-on';
const S = 'html.tc-on.tc-short';

export const ADAPT_CSS = `
${T} .gp { font-size: 14px; }
${T} .gp-hint, ${T} .gp-spell, ${T} .gp-mode .keys, ${T} .gp-status .keys, ${T} .gp-menu footer kbd, ${T} .gp-card kbd, ${T} .gp-card footer .note, ${T} .gp-help .spells b kbd, ${T} .lt-corner kbd { display: none !important; }

html.tc-popped .gp .layer.hud { opacity: 0; } html.tc-popped .gp-prompt { pointer-events: none !important; }

/* HUD moved clear of the controls */
${T} .gp-mode { left: calc(var(--tc-l) + 6px); top: calc(var(--tc-t) + 60px * var(--tc-u)); }
${T} .gp-status { left: calc(var(--tc-l) + 6px); bottom: auto; top: calc(var(--tc-t) + 60px * var(--tc-u)); }
${T} .gp-mode:has(~ .gp-status.on) { display: none; }
${T} .gp-frost .mark { top: calc(var(--tc-t) + 104px); }
${T} .gp-toast { bottom: auto; top: 30%; z-index: 3; }
${T} .gp-sub { left: 27%; right: 30%; bottom: calc(var(--tc-b) + 56px); }
${T} .gp-prompt { top: calc(50% + 22px); min-height: 44px; padding: 6px 18px 6px 10px; border-radius: 24px; background: rgba(28,19,12,.66); box-shadow: inset 0 0 0 1px rgba(184,149,90,.6); touch-action: none; }
${T} .gp-prompt.on { pointer-events: auto; }
${T}.tc-on .gp.modal .gp-prompt, body[data-dialogue] .gp-prompt { pointer-events: none !important; }
${T} .gp-prompt .seal { font-size: 0; }
${T} .gp-prompt .seal::after { content: ''; width: 8px; height: 8px; border-radius: 50%; background: #f0d79c; box-shadow: 0 0 0 4px rgba(240,215,156,.25); }
${T} .gp-title { padding-bottom: 20vh; }
${T} #errors { left: auto; right: var(--tc-r); bottom: auto; top: 70px; max-height: 25vh; font-size: 10px; }

/* larger targets everywhere */
${T} .gp .btn { min-height: 40px; min-width: 40px; align-items: center; justify-content: center; padding: 6px 12px; }
${T} .gp .stack .btn { min-height: 46px; }
${T} .gp .x { width: 44px; height: 44px; right: 6px; top: 6px; font-size: 26px; line-height: 42px; opacity: .85; z-index: 5; }
${T} .gp .row { margin: 0; min-height: 40px; }
${T} .gp input[type=range] { height: 36px; }
${T} .gp input[type=range]::-webkit-slider-runnable-track { height: 4px; }
${T} .gp input[type=range]::-webkit-slider-thumb { width: 19px; height: 19px; margin-top: -7.5px; }
${T} .gp select, ${T} .gp input[type=text] { min-height: 40px; font-size: 16px !important; }
${T} .gp .chk { min-height: 40px; margin: 0; }
${T} .gp .chk i { width: 16px; height: 16px; }
${T} .gp summary { padding: 11px 0; }
${T} .gp .keys-list li { min-height: 42px; padding: 0 6px; }
${T} .gp .keys-list li button { min-width: 40px; min-height: 40px; font-size: 18px; opacity: .8; }
${T} .gp-scroll, ${T} .gp-debug .body { touch-action: pan-y; -webkit-overflow-scrolling: touch; overscroll-behavior: contain; }
${T} .gp-side .tabs button { min-height: 44px; }

/* close button added to panels that rely on Esc */
.tc-x { position: absolute; right: var(--tc-r); top: var(--tc-t); width: 46px !important; height: 46px; border-radius: 50%; font-size: 26px !important; line-height: 44px; z-index: 6; text-align: center;
  color: #efe4cc !important; background: rgba(28,19,12,.8) !important; box-shadow: inset 0 0 0 1px rgba(184,149,90,.7); text-shadow: none; }

/* menu */
${T} .gp-menu { max-height: calc(100% - var(--tc-t) - var(--tc-b)); overflow-y: auto; overflow-x: hidden; touch-action: pan-y; padding: 4px 18px; margin-left: -18px; overscroll-behavior: contain; }
${T} .gp-menu footer button { min-height: 44px; padding: 0 12px; border: 1px solid rgba(184,149,90,.45); border-radius: 3px; background: rgba(28,19,12,.6); opacity: 1; }
${T} .gp-menu footer { gap: 8px; }
${T} .gp-menu li button:hover .d { max-height: 0; }

/* help */
${T} .gp-help dl { grid-template-columns: 92px 1fr; }
${T} .gp-help .spells .wide dl { grid-template-columns: 120px 1fr; }
${T} .gp-help dt kbd { white-space: normal; }

/* npc card */
${T} .gp-card { right: var(--tc-r); top: var(--tc-t); bottom: var(--tc-b); max-height: none; transform: none; width: min(340px, 44vw); }
${T} .gp-card.mini { left: calc(var(--tc-l) + 4px); right: auto; top: calc(var(--tc-t) + 60px * var(--tc-u)); bottom: auto; width: 250px; padding: 10px 14px; }
${T} .gp-card.mini footer { display: none; }
${T} .gp-card.mini .crest svg { width: 30px; height: 36px; }
${T} .gp-card.mini .fact { margin: 4px 0 0; font-size: 13.5px; }
${T} .gp-card.mini .say { margin-top: 4px; font-size: 13px; max-height: 5.8em; overflow: hidden; }

/* side panels */
${T} .gp-side { right: var(--tc-r); top: var(--tc-t); max-height: calc(100% - var(--tc-t) - var(--tc-b)); width: min(348px, 46vw); }

/* map */
${T} .gp-map .sheet, ${T} .gp-map canvas { touch-action: none; }
${T} .gp-map .list button { min-height: 42px; align-items: center; }
${T} .gp-map input[type=search] { font-size: 16px; min-height: 40px; -webkit-appearance: none; appearance: none; border-radius: 0; }
${T} .gp-map .floors { left: 8px; bottom: 8px; max-width: calc(100% - 16px); overflow-x: auto; touch-action: pan-x; padding: 3px 6px; background: rgba(235,220,185,.9); }
${T} .gp-map .floors button { min-width: 38px; min-height: 38px; flex: none; font-size: 14px; }
${T} .gp-map .floors span { flex: none; }
${T} .gp-map .tip { pointer-events: none; }
.tc-maptools { position: absolute; right: 10px; top: 10px; z-index: 3; display: flex; flex-direction: column; gap: 6px; }
.tc-maptools button { width: 42px; height: 42px; font-size: 22px !important; color: #2e2015 !important; background: rgba(235,220,185,.9) !important; box-shadow: inset 0 0 0 1px rgba(90,60,30,.55); border-radius: 3px; }
${T} .gp-map .tc-x { position: static; flex: none; width: 42px !important; height: 42px; font-size: 24px !important; line-height: 40px; }
.tc-maphead { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex: none; }

/* debug */
${T} .gp-debug { background: rgba(14,12,10,.95); left: var(--tc-l); top: var(--tc-t); bottom: var(--tc-b); max-width: calc(100vw - var(--tc-l) - var(--tc-r)); user-select: none; -webkit-user-select: none; z-index: 4; }
${T} .gp-debug header { padding: 4px 8px; }
${T} .gp-debug button.b { min-height: 36px; min-width: 40px; padding: 4px 10px; }
${T} .gp-debug header button.b { min-width: 44px; min-height: 44px; font-size: 22px; }
${T} .gp-debug select { min-height: 36px; }
${T} .gp-debug .bt { gap: 6px; }

/* time lapse */
${T} .gp-lapse { top: calc(var(--tc-t) + 56px * var(--tc-u)); bottom: auto; left: calc(var(--tc-l) + 4px); transform: none; padding: 12px 18px; gap: 16px; }
${T} .gp.panel-hidden .gp-lapse { transform: translateY(-12px); }
${T} .gp-lapse .clock { min-width: 130px; }

/* letter */
${T} .lt-corner { right: var(--tc-r); top: var(--tc-t); bottom: auto; min-height: 46px; min-width: 46px; justify-content: center; padding: 6px 10px; }
${T} .lt-corner.on { opacity: .7; }
${T} .lt-corner.off { visibility: hidden; }
${T} .lt-b { min-height: 48px; min-width: 64px; padding: 8px 14px; opacity: .9; }
${T} .lt-end .lt-b { background: rgba(20,14,8,.6); border: 1px solid rgba(184,149,90,.6); border-radius: 4px; padding: 10px 22px; }
${T} .lt-end { gap: 28px; bottom: max(9vh, var(--tc-b)); }
${T} .lt-veil { overflow-y: auto; touch-action: pan-y; justify-content: safe center; padding: var(--tc-t) var(--tc-r) var(--tc-b) var(--tc-l); box-sizing: border-box; }
${T} .lt-in { -webkit-user-select: text; user-select: text; border-radius: 0; }
${T} .lt-veil.tc-typing { justify-content: flex-start; padding-top: calc(var(--tc-vt, 0px) + 4px); }
${T} .lt-veil.tc-typing .lt-box { transform: none; display: flex; flex-wrap: wrap; justify-content: center; align-items: center; gap: 6px 12px; width: min(760px, 96vw); }
${T} .lt-veil.tc-typing .lt-eyebrow, ${T} .lt-veil.tc-typing .lt-h, ${T} .lt-veil.tc-typing .lt-rule, ${T} .lt-veil.tc-typing .lt-note, ${T} .lt-veil.tc-typing .lt-en { display: none; }
${T} .lt-veil.tc-typing .lt-q { width: 100%; margin: 0; font-size: 15px; }
${T} .lt-veil.tc-typing .lt-in { margin: 0; width: min(300px, 44vw); font-size: 24px; padding: 2px 4px 4px; }
${T} .lt-veil.tc-typing .lt-row { margin: 0; gap: 6px; flex-wrap: nowrap; }

/* ---------- phones in landscape ---------- */
${S} .gp-mode .zh { font-size: 20px; } ${S} .gp-mode .zh .en { font-size: 14px; } ${S} .gp-mode .num { font-size: 11px; }
${S} .gp-whisper { top: calc(var(--tc-t) + 62px); } ${S} .gp-whisper .zh { font-size: 20px; letter-spacing: .22em; } ${S} .gp-whisper .en { font-size: 13px; } ${S} .gp-whisper svg { width: 150px; margin: 3px auto 1px; } ${S} .gp-whisper .fl { margin-top: 2px; font-size: 11px; }
${S} .gp-whisper::before { width: 360px; height: 140px; }
${S} .gp-toast { top: calc(var(--tc-t) + 58px); font-size: 15px; } ${S} .gp-toast .en { font-size: 13px; }
${S} .gp-sub { font-size: 15px; bottom: calc(var(--tc-b) + 4px); left: 21%; right: 28%; }
${S} body:has(.gp-sub.on) .tc-hint { visibility: hidden; } ${S} .gp-sub .en { font-size: 13px; } ${S} .gp-sub b { font-size: 12px; }
${S} .gp-prompt .zh { font-size: 15px; } ${S} .gp-prompt .en { font-size: 13px; }
${S} .gp-title h1 { font-size: 36px; } ${S} .gp-title .epi { margin-top: 6px !important; } ${S} .gp-title .rule { margin: 4px 0; }
${S} .gp-status .zh { font-size: 16px; }

${S} .gp-veil.left { background: linear-gradient(90deg, rgba(8,6,4,.94), rgba(8,6,4,.86) 70%, rgba(8,6,4,.6)); }
${S} .gp-menu { left: calc(var(--tc-l) + 8px); right: calc(var(--tc-r) + 56px); width: auto; margin: 0; padding: 4px 6px; }
${S} .gp-menu h2 { font-size: 18px; letter-spacing: .3em; }
${S} .gp-menu > div { display: none; }
${S} .gp-menu ol { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 4px 10px; margin: 8px 0 10px; }
${S} .gp-menu ol.films { max-height: none; padding: 0; overflow: visible; grid-template-columns: repeat(auto-fill, minmax(210px, 1fr)); }
${S} .gp-menu li button, ${S} .gp-menu ol.films li button { grid-template-columns: 34px 1fr; min-height: 46px; padding: 4px 6px; align-items: center; border: 1px solid rgba(184,149,90,.22); background: rgba(28,19,12,.45); border-radius: 3px; opacity: .92; }
${S} .gp-menu ol.films li button { grid-template-columns: 40px 1fr; }
${S} .gp-menu li.cur button { border-color: rgba(226,200,143,.7); transform: none; background: rgba(184,149,90,.16); }
${S} .gp-menu li button:hover { transform: none; }
${S} .gp-menu li.cur .n::before, ${S} .gp-menu li .d { display: none; }
${S} .gp-menu li .n { font-size: 12px; text-align: center; }
${S} .gp-menu li .zh, ${S} .gp-menu ol.films li .zh { font-size: 16px; letter-spacing: .1em; line-height: 1.2; }
${S} .gp-menu li .zh .en, ${S} .gp-menu ol.films li .zh .en { display: block; margin: 1px 0 0; font-size: 12px; letter-spacing: .02em; }
${S} .gp-menu footer { padding-top: 10px; font-size: 14px; }

${S} .gp-help { width: calc(100vw - var(--tc-l) - var(--tc-r)); height: calc(100% - var(--tc-t) - var(--tc-b)); max-height: none; padding: 10px 16px 10px; }
${S} .gp-help header { text-align: left; padding-left: 6px; height: 40px; display: flex; align-items: center; }
${S} .gp-help header h2 { font-size: 19px; letter-spacing: .2em; } ${S} .gp-help header .orn { display: none; }
${S} .gp-help .pages { position: absolute; top: 10px; left: 50%; transform: translateX(-30%); margin: 0; }
${S} .gp-help .cols { columns: 2 260px; column-gap: 24px; margin-top: 8px; flex: 1; }
${S} .gp-help dl { font-size: 13.5px; gap: 5px 8px; } ${S} .gp-help dd .en { font-size: 12px; } ${S} .gp-help dt kbd { font-size: 12px; }
${S} .gp-help .spells { margin-top: 8px; flex: 1; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); }

${S} .gp-card { padding: 14px 16px 12px; }
${S} .gp-card .crest svg { width: 34px; height: 40px; } ${S} .gp-card h2 { font-size: 19px; padding-right: 30px; } ${S} .gp-card .orn { display: none; }
${S} .gp-card .fact { margin: 3px 0; font-size: 14px; } ${S} .gp-card h3 { margin: 6px 0 4px; } ${S} .gp-card footer { margin-top: 8px; } ${S} .gp-card footer .btn { flex: 1; }
${S} .gp-card .say { margin: 4px 0 0; font-size: 13px; max-height: 4.4em; overflow-y: auto; flex: none; }

${S} .gp-side > header { padding: 8px 14px 0; }
${S} .gp-side > header h2, ${S} .gp-side > header .orn { display: none; }
${S} .gp-side .tabs { margin: 0 40px 4px 0; } ${S} .gp-side .tabs button { font-size: 13.5px; padding: 3px 0; letter-spacing: .04em; } ${S} .gp-side .tabs button .en { font-size: 10.5px; }
${S} .gp-side > .body { padding: 0 8px 14px 16px; margin: 0 8px 8px 0; }
${S} .gp h3 { margin: 10px 0 6px; }
${S} .gp .row { grid-template-columns: 80px 1fr 58px; gap: 8px; font-size: 13.5px; }
${S} .gp-lapse .row { grid-template-columns: 44px 120px 40px; }
${S} .gp-lapse { flex-direction: column; align-items: stretch; gap: 6px; padding: 10px 16px; }
${S} .gp-lapse .clock { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0 12px; } ${S} .gp-lapse .clock b { font-size: 24px; } ${S} .gp-lapse .bar { width: 100%; margin-top: 4px; }
${S} .gp-lapse .btn .en { display: none; }
${S} .gp-lapse .row { display: none; } /* the Pace button covers it */
${S} .gp-lapse .btn { min-height: 40px; min-width: 48px; }

${S} .gp-map { width: calc(100vw - var(--tc-l) - var(--tc-r) + 8px); height: calc(100% - var(--tc-t) - var(--tc-b) + 8px); padding: 9px; grid-template-columns: minmax(0, 1fr) 220px; }
${S} .gp-map aside { padding: 0 2px 0 10px; min-width: 0; }
${S} .gp-map aside h2 { font-size: 17px; } ${S} .gp-map aside > div:has(> .orn) { display: none; }
${S} .gp-map .tabs { margin: 4px 0; } ${S} .gp-map aside > .note { display: none; }
${S} .gp-map aside h3 { margin: 8px 0 2px; }
${S} .gp-map .floors button { min-width: 34px; min-height: 34px; }

${S} .gp-debug { width: 100%; }

${S} .lt-box { transform: none; width: min(640px, 94vw); }
${S} .lt-h { font-size: 22px; margin: 6px -.2em 4px 0; } ${S} .lt-rule { margin: 8px auto 12px; }
${S} .lt-q { font-size: 16px; margin-bottom: 2px; } ${S} .lt-en { font-size: 14px; }
${S} .lt-in { margin: 8px auto 4px; font-size: 28px; padding: 4px; }
${S} .lt-row { margin-top: 10px; gap: 20px; } ${S} .lt-note { margin-top: 10px; line-height: 1.5; font-size: 12px; }

/* own pieces */
.tc-gate { pointer-events: auto; touch-action: none; display: flex; align-items: center; gap: 12px; padding: 10px 24px 10px 14px !important; min-height: 56px; border-radius: 30px; background: rgba(24,17,10,.62) !important; box-shadow: inset 0 0 0 1px rgba(216,189,134,.7), 0 4px 18px rgba(0,0,0,.4); animation: tcBreath 2.6s ease-in-out infinite; }
.tc-gate svg { width: 30px; height: 30px; color: #e2c88f; }
.tc-gate .zh { font-size: 17px; letter-spacing: .14em; } .tc-gate .en { font-size: 13px; max-width: none; }
.tc-gate small { display: block; font-size: 11.5px; opacity: .7; margin-top: 3px; letter-spacing: .04em; white-space: nowrap; }
@keyframes tcBreath { 50% { box-shadow: inset 0 0 0 1.5px rgba(240,215,156,.95), 0 0 22px rgba(240,200,120,.35); } }
.tc[data-ctx=letter] .tc-mid, .tc[data-ctx=letterwalk] .tc-mid { bottom: calc(var(--tc-b) + 18px); }
.tc[data-ctx=cinematic] .tc-hint, .tc[data-ctx=film] .tc-hint { bottom: calc(var(--tc-b) + 72px); max-width: 560px; }
.tc-prog { position: absolute; left: 0; right: 0; bottom: 0; height: 2px; background: rgba(184,149,90,.15); }
.tc-prog i { display: block; height: 100%; width: 100%; transform-origin: left; background: rgba(226,200,143,.7); }
html[data-lang=en] .tc-btn:not(.pill) .zh { max-width: 96%; overflow: hidden; text-overflow: ellipsis; letter-spacing: 0; line-height: 1.15; }
html[data-lang=en] .tc-gate .zh, html[data-lang=en] .tc-rotate b, html[data-lang=en] .tc-btn.pill .zh { letter-spacing: .03em; }
`;
