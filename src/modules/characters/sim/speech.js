// Barks emitted through npc:say, and Chinese labels for the UI. Each bark is [English, 中文].
export const LINES = {
  grumble: [['Oh, not again!', '唉，又来了！'], ["Every single time I'm late...", '每次我快迟到它就这样……'], ['That staircase has it in for me.', '这楼梯跟我有仇。'], ['Brilliant. Just brilliant.', '好极了，真是好极了。'], ['I only needed one more floor!', '我就差一层啊！'], ['Who enchants a staircase, honestly?', '说真的，谁会给楼梯施咒啊？'], ['Come back here, you lump of stone!', '回来，你这块石头！'], ['Third time this week.', '这周第三次了。'], ["We're going to be so late.", '我们要迟到惨了。']],
  wait: [["It'll swing back. Probably.", '它会转回来的。大概吧。'], ['Give it a moment.', '等它一会儿。'], ["I'm not walking all the way round.", '我才不绕那一大圈。'], ['Any second now...', '马上就好……'], ['Patience. It always comes back.', '耐心点，它总会回来的。']],
  detour: [['Fine, the long way round.', '好吧，绕远路。'], ['This way, I know another stair.', '这边，我知道另一座楼梯。'], ["Come on, we'll cut round the other side.", '走，从另一边绕过去。'], ['Round by the gallery, then.', '那就从长廊绕。'], ["No point waiting. Let's go.", '等也没用，走吧。']],
  secret: [['Psst. I know a shortcut.', '嘘，我知道一条近路。'], ['Behind the tapestry, quick.', '挂毯后面，快。'], ["Follow me, and don't tell anyone.", '跟我来，别告诉别人。']],
  stuck: [['Well. We live here now.', '好吧，我们以后就住这儿了。'], ['Is there any way through at all?', '到底还有没有路？'], ['I suppose we wait.', '看来只能等了。']],
  trick: [['My foot! The trick step!', '我的脚！是机关台阶！'], ["Help, I'm stuck in the stair!", '救命，我卡在楼梯里了！'], ['I forgot to jump that one!', '我忘了跳过那一级！']],
  rain: [['Run for it!', '快跑！'], ['My parchment!', '我的羊皮纸！'], ['Inside, quick!', '快进去！'], ['Where did that come from?', '这雨哪来的？'], ["I'm soaked already!", '我已经湿透了！'], ['Race you to the door!', '看谁先跑到门口！']],
  shield: [['Pluviamora!', '雨幕退避！'], ['Rain charm, everyone under!', '避雨咒，都过来躲躲！'], ['Siccus velum!', '晴纱护顶！'], ["Stay close, I've got this.", '靠近点，交给我。']],
  lookup: [['Look up!', '快看上面！'], ['Did you see that?', '你看见了吗？'], ['A shooting star!', '是流星！'], ['Make a wish!', '快许愿！'], ["Oh, it's beautiful.", '啊，真美。'], ['There, another one!', '那儿，又一颗！']],
  cheer: [['Hooray!', '好耶！'], ['Did you see that?!', '你看到没有？！'], ['Brilliant!', '太棒了！'], ['Yes! Yes!', '太好了！太好了！'], ["That's how it's done!", '干得漂亮！'], ['Again! Again!', '再来一个！再来一个！']],
  gather: [["What's going on?", '出什么事了？'], ['Let me see!', '让我看看！'], ['What happened?', '怎么了？'], ['Make room!', '让一让！']],
  flee: [['Run!', '跑啊！'], ['Get back!', '退后！'], ["I'm out of here!", '我先走了！']],
  greet: [['Oh, hello!', '哦，你好！'], ['Hello there.', '你好呀。'], ['Good to see you.', '很高兴见到你。'], ['Excuse me.', '借过一下。'], ['Lovely day for a wander.', '今天正适合四处走走。'], ['Have you seen my toad? Never mind.', '你见过我的蟾蜍吗？算了。'], ['Mind the stairs today.', '今天小心楼梯。'], ['Hullo there.', '嗨。']],
  again: [['Oh, you again!', '哦，又是你！'], ['We keep running into each other.', '我们老是碰上。']],
  greetNight: [["Shouldn't you be in bed?", '你不该在床上睡觉吗？'], ['Bit late to be wandering.', '这么晚还在外面逛？'], ['Evening.', '晚上好。']],
  chat: [['...and then the cauldron just melted.', '……然后坩埚就这么化了。'], ['Did you finish the essay?', '论文写完了吗？'], ["I heard there's treacle tart tonight.", '听说今晚有糖浆馅饼。'], ["No, you're holding it wrong.", '不对，你拿反了。'], ['Twelve inches on moonstones. Twelve!', '月长石要写十二英寸，十二英寸！'], ["She's definitely trying out this year.", '她今年肯定去参加选拔。'], ['I swear that portrait winked at me.', '我发誓那幅画像冲我眨眼了。'], ['Swap you a card?', '跟你换张卡？'], ['If we win on Saturday...', '要是周六我们赢了……'], ['You will not believe what I found.', '你绝对想不到我发现了什么。'], ['Same table tomorrow?', '明天还坐那张桌？'], ['My owl brought me a single sock.', '我的猫头鹰只给我叼来一只袜子。']],
  friend: [['Hey! Save me a seat!', '嘿！给我留个座！'], ['See you later!', '待会儿见！'], ['There you are!', '原来你在这儿！'], ['Morning! Well, whenever.', '早啊！管他几点呢。']],
  rival: [["Watch where you're going.", '走路看着点。'], ['In your dreams.', '做梦吧你。'], ["We'll see on Saturday.", '周六见分晓。']],
  post: [['A letter from home!', '家里来信了！'], ['Finally, my parcel!', '我的包裹终于到了！'], ['Is that for me?', '那是给我的吗？'], ['Mum sent fudge!', '妈妈寄了软糖！'], ["Easy, easy, here's a crust.", '别急别急，给你块面包皮。']],
  late: [["I'm late, I'm late!", '迟到了，迟到了！'], ['Out of the way, sorry!', '让一让，对不起！'], ['Not again, not again!', '别又迟到啊！']],
  teach: [['Wands at the ready.', '准备好魔杖。'], ['Settle down, please.', '请安静。'], ['Observe carefully.', '仔细观察。'], ['Again, with a lighter wrist.', '再来一次，手腕放松。'], ['Chapter nine, everyone.', '各位，翻到第九章。'], ['Excellent work. Five points.', '非常好，加五分。']],
  patrol: [["Who's there?", '谁在那儿？'], ['All quiet. Too quiet.', '很安静。安静得过头了。'], ['Students out of bed...', '又有学生不睡觉……'], ["I know you're about somewhere.", '我知道你就躲在附近。']],
  sneak: [['Shh!', '嘘！'], ['Did you hear that?', '你听见了吗？'], ['This way...', '这边……'], ['Keep your voice down!', '小声点！']],
  caught: [['Out of bed! Back to your dormitory!', '半夜乱跑！回宿舍去！'], ['Ten points from your house!', '扣你们学院十分！'], ["And where do you think you're going?", '你这是要去哪儿？']],
  cast: [['It worked!', '成功了！'], ['Nearly had it.', '就差一点。'], ['Flick, then swish.', '先抖，再挥。'], ['Whoa, too much!', '哇，用力过猛了！']],
  cold: [["Can't feel my fingers.", '手指都冻僵了。'], ['Freezing out here.', '外面冷死了。']],
  thunder: [['That was close!', '好近的雷！'], ['Did you hear that thunder?', '听见那声雷了吗？']],
  magic: [['Careful with that!', '小心点！'], ['Show-off.', '爱显摆。'], ['How did you do that?', '你怎么做到的？'], ['Teach me that one!', '教教我这招！']],
  sleep: [['Zzz...', '呼……'], ['...five more minutes...', '……再睡五分钟……']],
  caretaker: [['Mud. Mud everywhere.', '泥，到处都是泥。'], ['In my day there were consequences.', '想当年，犯错可是要受罚的。'], ['No running in the corridors!', '走廊里不许跑！']],
  keeper: [['Alright there?', '还好吧？'], ['Grand weather, eh?', '天气不错，是吧？'], ['Mind the pumpkins.', '小心别踩着南瓜。'], ['Come by for a cuppa sometime.', '改天来喝杯茶。']],
  head: [['Curiosity is a fine compass.', '好奇心是最好的罗盘。'], ['Do try the lemon cake.', '尝尝柠檬蛋糕吧。'], ['The castle rewards those who wander.', '城堡从不亏待爱闲逛的人。']],
  librarian: [['Quietly, please.', '请保持安静。'], ['No food near the folios.', '古籍旁边不许吃东西。']],
  // replies that recall a memory
  m_late: [['I was nearly late earlier. Long story.', '我刚才差点迟到，说来话长。']],
  m_blocked: [['Watch out, the stairs have been playing up.', '当心，楼梯今天又不老实。']],
  m_rain: [['That rain came out of nowhere!', '那场雨来得太突然了！']],
  m_post: [['I had post this morning. News from home.', '今早收到信了，是家里的消息。']],
  m_caught: [["Don't ask about last night.", '别问昨晚的事。']],
  m_missed: [['I completely lost track of time today.', '我今天完全忘了时间。']],
  m_wonder: [['Did you see the sky earlier? Incredible.', '你刚才看到天上了吗？太神奇了。']],
  m_trick: [['Mind the trick step. Trust me.', '小心机关台阶，听我的没错。']],
  m_sneak: [['You never saw me. Please?', '你没看见我，求你了？']],
  m_next: [['I should be off soon.', '我一会儿就得走了。'], ['Busy day ahead.', '今天还有得忙呢。']],
  m_rival: [["Don't mind me. Certain people get on my nerves.", '别理我，有些人就是招人烦。']],
  m_magic: [['Was that you casting spells earlier?', '刚才施咒的是你吗？']],
  m_cheer: [['What a day! Did you hear us cheering?', '今天太棒了！听见我们欢呼了吗？']],
  m_end: [["Long day, wasn't it?", '今天可真漫长，是吧？']],
};
const HOUSE_LINES = {
  gryffindor: [['Bet I can get there first.', '打赌我先到。'], ['Fortune favours the bold!', '好运眷顾勇敢的人！']],
  slytherin: [['Do keep up.', '跟紧点。'], ['Some of us have standards.', '我们可是有讲究的。']],
  ravenclaw: [['Actually, I read about this.', '其实我在书上读到过。'], ["Fascinating, isn't it?", '很奇妙，不是吗？']],
  hufflepuff: [['Want half my sandwich?', '三明治分你一半？'], ['The kitchens are just down there, you know.', '厨房就在那下面哦。']],
};
const ROLE = { caretaker: 'caretaker', gamekeeper: 'keeper', headmaster: 'head', librarian: 'librarian' };

const recent = {};
/** Returns [en, zh]. */
export function line(kind, r = Math.random(), p) {
  if (kind === 'greet' && p) {
    if (ROLE[p.role]) kind = ROLE[p.role];
    else if (p.house && !p.isStaff && r < 0.25) { const L = HOUSE_LINES[p.house]; return L[Math.floor(r * 4 * L.length) % L.length]; }
  }
  const L = LINES[kind] || LINES.chat;
  // avoid parroting the same line twice running
  let i = Math.floor(r * L.length) % L.length;
  if (L.length > 1 && i === recent[kind]) i = (i + 1 + Math.floor(r * 97) % (L.length - 1)) % L.length;
  recent[kind] = i;
  return L[i];
}

export const ACT_ZH = {
  sleep: '睡觉', wake: '起床', breakfast: '早餐', lunch: '午餐', dinner: '晚餐', feast: '晚宴', lesson: '上课', teach: '授课', astronomy: '天文课', flying: '飞行课',
  break: '课间休息', chat: '和朋友聊天', read: '阅读', library: '图书馆自习', homework: '写作业', practice: '练习魔法', quidditch: '魁地奇训练', match: '魁地奇比赛',
  spectate: '观看魁地奇', broom: '骑扫帚兜风', lake: '黑湖边散步', stroll: '散步', lounge: '在草坪上休息', snow: '雪地嬉戏', common: '在休息室放松', dorm: '在宿舍休息',
  post: '去猫头鹰棚寄信', patrol: '夜间巡逻', sneak: '偷偷探索密道', window: '窗边读书', work: '工作', rounds: '巡视', tend: '照料园地', visit: '拜访猎场看守',
  detention: '关禁闭', infirmary: '在校医院休养', club: '社团活动', shelter: '避雨', idle: '闲立',
};
export const SUBJ_ZH = { charms: '魔咒课', transfiguration: '变形课', potions: '魔药课', dada: '黑魔法防御术', history: '魔法史', herbology: '草药课', astronomy: '天文课', runes: '古代如尼文', arithmancy: '算术占卜', divination: '占卜课', muggle_studies: '麻瓜研究', creatures: '保护神奇生物', flying: '飞行课' };
const HOUSE_ZH = { gryffindor: '格兰芬多', slytherin: '斯莱特林', ravenclaw: '拉文克劳', hufflepuff: '赫奇帕奇' };
const PLACE_ZH = { great_hall: '大礼堂', entrance_hall: '门厅', library: '图书馆', kitchens: '厨房', staff_room: '教工休息室', hero_study: '窗边书房', hospital_wing: '校医院', owlery: '猫头鹰棚',
  astronomy_deck: '天文塔顶', headmaster_office: '校长办公室', courtyard: '中庭', west_court: '西庭', herb_court: '药圃', lower_court: '井院', north_court: '北校场', lake_terrace: '观湖台', outer_ward: '外堡庭院',
  front_lawn: '门前草坪', lawn_east: '东侧草坪', flying_meadow: '飞行草场', flying_lawn: '飞行草坪', quidditch_pitch: '魁地奇球场', shore_walk: '湖滨', hagrid_hut: '猎场看守小屋', pumpkin_patch: '南瓜地', vegetable_patch: '菜地', paddock: '围场', trophy_room: '奖品陈列室', restricted_section: '禁书区' };
const KIND_ZH = { classroom: '教室', corridor: '走廊', study: '书房', disused: '空教室', office: '办公室', quarters: '教工宿舍', gallery: '长廊', landing: '楼梯平台', hall: '大厅', greenhouse: '温室', attic: '阁楼', tower_room: '塔室', antechamber: '前厅' };

export function placeZh(pl) {
  if (!pl) return '';
  if (PLACE_ZH[pl.id]) return PLACE_ZH[pl.id];
  const r = pl.room;
  if (r?.house) return (HOUSE_ZH[r.house] || '') + (r.kind === 'dorm' ? '宿舍' : '公共休息室');
  if (r?.subject && SUBJ_ZH[r.subject]) return SUBJ_ZH[r.subject].replace(/课$/, '') + '课教室';
  return KIND_ZH[pl.kind] || (pl.outdoor ? '户外' : '城堡里');
}
export function actZh(t) {
  if (!t) return '';
  const s = t.subject && SUBJ_ZH[t.subject];
  let z = ACT_ZH[t.act] || '';
  if (s && t.act === 'lesson') z = (t.exam || t.block?.exam) ? s + '考试' : s;
  else if (s && t.act === 'teach') z = '教授' + s;
  if (t.packed || t.block?.packed) z = t.act === 'lunch' ? '自带午餐' : z;
  if (t.redirected || t.indoorAlt) z += '，因天气改在室内';
  return z;
}
