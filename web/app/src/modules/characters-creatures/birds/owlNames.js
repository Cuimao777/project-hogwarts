const A = ['Bram', 'Wyn', 'Mor', 'Tib', 'Ash', 'Fen', 'Hol', 'Mar', 'Per', 'Quil', 'Ros', 'Sor', 'Tam', 'Wil', 'Cor', 'Eb', 'Gil', 'Hes', 'Jas', 'Lin', 'Mer', 'Nim', 'Os', 'Pip', 'Rue', 'Sil', 'Thorne', 'Ves', 'Yar', 'Bel', 'Cad', 'Dun', 'El', 'Gris', 'Hob', 'Isa'];
const B = ['ble', 'wick', 'low', 'kin', 'ra', 'win', 'sey', 'per', 'ow', 'ith', 'ander', 'elle', 'o', 'ius', 'a', 'ett', 'ric', 'wyn', 'bert', 'malkin', 'sy', 'ora'];
const ZH1 = ['灰', '栗', '霜', '琥珀', '苔', '暮', '松', '麦', '雾', '铜', '雪', '栎', '烟', '蜜', '石楠', '银', '榛', '月', '风', '炭'];
const ZH2 = ['羽', '翅', '爪', '瞳', '影', '哨', '团', '绒', '铃', '斑', '星', '豆', '尾', '冠', '絮', '歌'];
export const SPECIES_ZH = { tawny: '灰林鸮', barn: '仓鸮', snowy: '雪鸮', eagle: '雕鸮', screech: '角鸮', brown: '褐林鸮' };
export function owlName(R, i) {
  const n = A[(i * 7 + R.int(0, 3)) % A.length] + B[(i * 13 + ((i / A.length) | 0)) % B.length];
  return { name: n, nameZh: ZH1[i % ZH1.length] + ZH2[((i / ZH1.length) | 0) % ZH2.length] };
}
export const TEMPERS = ['placid', 'curious', 'aloof', 'restless', 'dignified', 'skittish', 'affectionate', 'grumpy'];
