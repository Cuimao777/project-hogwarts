// Touch wording for the help overlay and the first-visit hints. [gesture, zh, en]
export const HELP = [
  { id: 'global', zh: '通用', en: 'Everywhere', keys: [
    ['菜单', '切换模式、影片与来信', 'Modes, films and the Letter'], ['地图', '舆图与传送', 'Map & travel'], ['凝时', '冻结 / 恢复时间', 'Freeze / resume time'],
    ['天时', '时刻、天气与季节', 'Time, weather, season'], ['声音', '静音', 'Mute'], ['全屏', '进入 / 退出全屏', 'Fullscreen'],
    ['更多', '说明、观景点、留影、调试', 'Help, viewpoints, snapshot, debug'],
  ] },
  { id: 'explore', zh: '漫步', en: 'Explore', keys: [
    ['左摇杆', '行走、游泳、划船', 'Walk, swim, row'], ['推到底', '奔跑', 'Push past the rim to run'], ['右侧拖动', '环顾', 'Drag to look around'],
    ['互动', '开门、交谈、上下船；也可点提示', 'Interact; or tap the prompt'], ['跳跃', '跳跃、攀上 / 上浮', 'Jump, climb / rise'], ['蹲下', '蹲下；水中按住下潜', 'Crouch; hold to dive'],
    ['跟随', '跟随眼前的人', 'Follow someone'],
  ] },
  { id: 'fly', zh: '飞行', en: 'Fly', keys: [
    ['左摇杆', '前进、减速与转向', 'Thrust, brake, turn'], ['右侧拖动', '操纵方向', 'Steer'], ['疾驰', '加速（或摇杆推到底）', 'Boost'],
    ['升 / 降', '按住上升或下降', 'Hold to climb / descend'], ['巡航', '松手后保持前进', 'Keep flying hands-free'], ['视角', '骑乘 / 旁观视角', 'Rider / chase view'],
  ] },
  { id: 'free', zh: '游魂与凝时', en: 'Free camera & Freeze', keys: [
    ['左摇杆', '移动，推到底加速', 'Move; push far for speed'], ['右侧拖动', '环顾', 'Drag to look'], ['升 / 降', '按住升降', 'Hold to rise / sink'],
    ['快 / 慢', '调节速度，也可双指缩放', 'Speed; pinch works too'], ['单帧', '凝时中推进一帧', 'Step one frame while frozen'],
  ] },
  { id: 'owl', zh: '化枭', en: 'Owl', keys: [
    ['附身', '附身 / 旁随', 'Possess / follow'], ['下一只', '换一只猫头鹰', 'Next owl'], ['视角', '枭眼 / 追随视角', 'Eyes / chase view'],
    ['左摇杆', '加减速与转向', 'Speed and steering'], ['升 / 降', '攀升 / 俯冲', 'Climb / dive'], ['快 / 慢', '速度或距离', 'Speed or distance'],
  ] },
  { id: 'director', zh: '执镜', en: 'Director', keys: [
    ['轻点', '对焦于此', 'Tap to focus'], ['拖动', '摇镜', 'Drag to pan'], ['左摇杆', '移动机位', 'Move camera'],
    ['记录', '记录关键帧', 'Add keyframe'], ['播放', '播放 / 停止运镜', 'Play / stop'], ['面板', '开合调校面板', 'Show / hide panel'],
  ] },
  { id: 'timelapse', zh: '观览与流年', en: 'Cinematic & Time Lapse', keys: [
    ['下一镜', '观览：跳到下一镜', 'Cinematic: skip ahead'], ['退出', '观览：接管镜头', 'Cinematic: take over'], ['轻点', '唤出影片控制', 'Tap to show film controls'],
    ['尺度', '流年：日 / 周 / 年', 'Lapse: day / week / year'], ['暂停', '流年：暂停', 'Lapse: pause'],
  ] },
  { id: 'magic', zh: '魔法', en: 'Magic', keys: [
    ['施咒', '轻点向正前方施咒', 'Tap to cast ahead'], ['拖动施咒', '瞄准，松手施放', 'Drag off Cast to aim'], ['反制', '取消 / 反向施咒', 'Counter-cast'], ['咒语', '选择咒语', 'Choose a spell'],
  ] },
  { id: 'debug', zh: '舆图', en: 'Map', keys: [
    ['拖动', '平移地图', 'Pan'], ['双指', '缩放', 'Pinch to zoom'], ['轻点', '前往该处', 'Tap a place to travel'],
  ] },
];

export const MAGIC_HELP = [
  ['轻点施咒', '向正前方施放当前咒语', 'Cast the selected spell ahead'],
  ['拖动施咒', '移动准星瞄准，松手施放；拖回屏幕底边取消', 'Move the reticle and release to cast; drag to the bottom edge to cancel'],
  ['按住 · 漂浮咒', '按住搬运并拖动转向，松开放下；轻点拾取，再点放下', 'Hold to carry, drag to steer, release to drop; or tap to pick up and tap to drop'],
  ['拉近 / 推远', '搬运时调节距离', 'Pull / push while carrying'],
  ['反制', '取消 / 反向施咒（投掷、收回书本、熄灭、击碎）', 'Cancel or counter-cast (throw, send books home, snuff flames, break)'],
  ['符文', '单指在空中书写，轻点铭刻法印，双指拖动环顾', 'Draw with one finger, tap for a sigil, drag with two to look'],
  ['咒语', '打开咒语簿，点选或施展变化式', 'Open the spellbook to choose a spell or a variant'],
].map(([key, zh, en]) => ({ key, zh, en }));

export const HINTS = {
  cinematic: ['轻点「漫步」走进城堡，或拖动画面接管镜头', 'Tap Walk to explore, or drag to take over'],
  explore: ['左侧摇杆行走，推到底奔跑；右侧拖动环顾', 'Left stick to walk, push far to run. Drag right to look'],
  broom: ['摇杆前推起飞，拖动画面转向', 'Push the stick to fly, drag to steer'],
  free: ['摇杆移动，拖动环顾，双指缩放调速', 'Stick to move, drag to look, pinch for speed'],
  owl: ['推动摇杆即可附身', 'Push the stick to possess the owl'],
  director: ['轻点画面对焦，记录两个关键帧后播放', 'Tap to focus. Add two keyframes, then play'],
  timelapse: ['在面板中选择一日、一周或一年', 'Choose a day, a week or a year'],
  freeze: ['万物静止，唯你可行', 'The world stands still. You may wander'],
  sandbox: ['在面板中拨动四时风雨', 'Shape the seasons and weather in the panel'],
  follow: ['拖动环绕，双指缩放远近', 'Drag to orbit, pinch to zoom'],
  swim: ['按住「下潜」或「上浮」', 'Hold Dive or Rise'],
  levioso: ['按住施咒搬运，拖动转向，松开放下', 'Hold Cast to carry, drag to steer, release to drop'],
};

// Variants that desktop players reach with Shift.
export const VARIANTS = {
  incendio: ['熄灭周围火焰', 'Snuff flames', 'incendio', { extinguish: true }],
  accio: ['召一物至身前', 'Summon one to hand', 'accio', { mode: 'come' }],
  levioso: ['原地悬浮', 'Leave hovering', 'levioso', { anchor: true, duration: 30 }],
  alohomora: ['熄灭周围灯光', 'Douse nearby lights', 'nox', { all: true }],
  patronus: ['重新召唤', 'Call anew', 'patronus', { force: true }],
};

export const COUNTER = {
  carry: ['投掷', 'Throw'], runes: ['擦除', 'Erase'], accio: ['归还', 'Return'], incendio: ['熄灭', 'Snuff'],
  lumina: ['收回', 'Recall'], patronus: ['遣散', 'Dismiss'], reparo: ['击碎', 'Break'],
};

export const GATES = {
  approach: ['走近窗边', 'Go to the window', '推动摇杆，或轻点此处', 'Use the stick, or tap here'],
  take: ['接过这封信', 'Take the letter', '轻点', 'Tap'],
  open: ['拆开信', 'Open the letter', '轻点', 'Tap'],
};
