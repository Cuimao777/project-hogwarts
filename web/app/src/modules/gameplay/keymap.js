// Single source for the help overlay. [keys, zh, en]
import { SLOW_KEY } from '../../engine/flyCamera.js';
import { isZh } from '../../i18n/lang.js';

// English names for key caps and touch gestures.
const KEY_EN = {
  '鼠标': 'Mouse', '滚轮': 'Wheel', '拖动': 'Drag', '方向键': 'Arrows', '单击': 'Click', '点击': 'Click', '任意移动': 'Any move', '鼠标键': 'Mouse', '左键': 'LMB', '右键': 'RMB', '法术': 'Spells',
  '菜单': 'Menu', '地图': 'Map', '凝时': 'Freeze', '天时': 'Sky', '声音': 'Sound', '全屏': 'Full', '更多': 'More',
  '左摇杆': 'Left stick', '推到底': 'Push far', '右侧拖动': 'Drag right', '互动': 'Use', '跳跃': 'Jump', '蹲下': 'Crouch', '跟随': 'Follow',
  '疾驰': 'Boost', '升 / 降': 'Up / Down', '巡航': 'Cruise', '视角': 'View', '快 / 慢': 'Fast / Slow', '单帧': 'Step', '附身': 'Possess', '下一只': 'Next',
  '轻点': 'Tap', '记录': 'Add', '播放': 'Play', '面板': 'Panel', '下一镜': 'Next', '退出': 'Take over', '尺度': 'Scale', '暂停': 'Pause',
  '施咒': 'Cast', '拖动施咒': 'Drag Cast', '反制': 'Counter', '咒语': 'Spells', '双指': 'Pinch', '轻点施咒': 'Tap Cast', '按住 · 漂浮咒': 'Hold · Levioso', '拉近 / 推远': 'Pull / Push', '符文': 'Runes',
};
export const keyName = (k) => (isZh() ? k : KEY_EN[k] || k);

export { SLOW_KEY };
const SLOW = '~'; // the ` / ~ key left of 1
export const KEYMAP = [
  { id: 'global', zh: '通用', en: 'Everywhere', keys: [
    ['1-8', '切换模式', 'Switch mode'], ['Tab', '模式菜单', 'Mode menu'], ['Esc', '关闭 / 菜单', 'Close / menu'],
    ['M', '地图与传送', 'Map & travel'], ['H', '操作说明', 'Help'], ['Space', '冻结 / 恢复时间', 'Freeze / resume time'], ['.', '单帧推进', 'Step one frame'],
    ['F2', '游魂视角', 'Free camera'], ['P', '锁定鼠标', 'Lock pointer'], ['I', '隐藏界面', 'Hide interface'], ['O', '静音', 'Mute'],
    ['V', '下一处观景点', 'Next viewpoint'], ['T', '时间推后一小时', 'Time +1 h'], ['N', '下一种天气', 'Next weather'], ['J', '下一季节', 'Next season'],
    ['Shift', '配合以上四键反向', 'With those four: reverse'],
  ] },
  { id: 'explore', zh: '漫步', en: 'Explore', keys: [
    ['W A S D', '行走', 'Walk'], ['鼠标', '环顾', 'Look around'], ['Shift', '奔跑', 'Run'], [SLOW, '缓步', 'Walk slowly'],
    ['C', '蹲下 / 下潜', 'Crouch / dive'], ['R', '跳跃、攀上 / 上浮', 'Jump, climb / rise'], ['E', '互动', 'Interact, doors, boats'],
    ['Enter', '跟随（R 加速）', 'Follow (R hurries time)'],  ['滚轮', '更换咒语', 'Change spell'], ['WASD', '船上驾驶', 'Steer when aboard'],
  ] },
  { id: 'fly', zh: '飞行', en: 'Fly', keys: [
    ['W / S', '前进 / 减速', 'Thrust / brake'], ['A D', '转向', 'Turn'], ['鼠标', '操纵方向', 'Steer'], ['Shift', '疾驰', 'Boost'], [SLOW, '缓飞', 'Slow'],
    ['E / Q', '上升 / 下降', 'Climb / descend'], ['滚轮', '巡航速度', 'Cruise speed'], ['Enter', '换到旁观视角', 'Chase view'], ['3', '扫帚 ⇄ 游魂', 'Broom ⇄ free camera'],
  ] },
  { id: 'free', zh: '游魂与凝时', en: 'Free camera & Freeze', keys: [
    ['拖动', '环顾', 'Drag to look'], ['W A S D', '移动', 'Move'], ['E / Q', '上升 / 下降', 'Up / down'], [`Shift / ${SLOW}`, '快 / 慢', 'Fast / slow'],
    ['滚轮', '调节速度', 'Adjust speed'], ['方向键', '转向', 'Arrow keys turn'],
  ] },
  { id: 'owl', zh: '化枭', en: 'Owl', keys: [
    ['V', '下一只', 'Next owl'], ['Enter', '附身 / 旁随', 'Possess / follow'], ['R', '枭眼 / 追随视角', 'Eyes / chase view'],
    ['W S', '加速 / 减速', 'Faster / slower'], [`Shift / ${SLOW}`, '冲刺 / 缓飞', 'Burst / slow'], ['A D E Q', '转向与升降', 'Turn, climb, dive'], ['滚轮', '距离或速度', 'Distance or speed'],
  ] },
  { id: 'director', zh: '执镜', en: 'Director', keys: [
    ['单击', '对焦于此', 'Click to focus'], ['拖动', '摇镜', 'Drag to pan'], ['WASD QE', '移动机位', 'Move camera'], [`Shift / ${SLOW}`, '快 / 慢', 'Fast / slow'], ['滚轮', '运镜速度', 'Camera speed'],
    ['Enter', '记录关键帧', 'Add keyframe'], ['R', '播放 / 停止', 'Play / stop'], ['I', '隐藏界面', 'Hide interface'],
  ] },
  { id: 'timelapse', zh: '观览与流年', en: 'Cinematic & Time Lapse', keys: [
    ['Enter / R', '观览：下一镜', 'Cinematic: next shot'], ['任意移动', '接管镜头', 'Any movement takes over'],
    ['R / 6', '流年：日 / 周 / 年', 'Lapse: day / week / year'], ['Enter', '流年：暂停', 'Lapse: pause'],
  ] },
  { id: 'magic', zh: '魔法', en: 'Magic', keys: [
    ['鼠标键', '施咒', 'Cast'], ['[ ]', '更换咒语', 'Cycle spells'], ['L F G…', '各咒语快捷键', 'Spell hotkeys'],
  ] },
  { id: 'debug', zh: '调试', en: 'Developer', keys: [
    ['F3', '性能与调试面板', 'Debug panel'], ['F4', '切换调试视图', 'Cycle debug view'], ['F9', '截图', 'Screenshot'], ['F8', '4K 截图', '4K screenshot'],
  ] },
];

export const HINTS = {
  cinematic: [['W A S D', '接管镜头', 'Take over'], ['Enter', '下一镜', 'Next shot']],
  explore: [['W A S D', '行走', 'Walk'], ['Shift', '奔跑', 'Run'], ['E', '互动', 'Interact'], ['点击', '环顾', 'Look around']],
  broom: [['W', '前进', 'Thrust'], ['Shift', '疾驰', 'Boost'], ['E / Q', '升降', 'Up / down'], ['3', '游魂', 'Free camera']],
  free: [['拖动', '环顾', 'Look'], ['W A S D', '移动', 'Move'], ['E / Q', '升降', 'Up / down'], ['滚轮', '速度', 'Speed']],
  owl: [],
  director: [['单击', '对焦', 'Focus'], ['Enter', '记录关键帧', 'Add keyframe'], ['R', '播放', 'Play']],
  timelapse: [['R', '日 / 周 / 年', 'Day / week / year'], ['Enter', '暂停', 'Pause']],
  freeze: [['W A S D', '移动', 'Move'], ['Space', '恢复时间', 'Resume time']],
  sandbox: [],
};
