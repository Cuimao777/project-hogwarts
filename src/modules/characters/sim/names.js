// Original name pools. Well-known canon names are deliberately left out.
const L = (s) => [...new Set(s.trim().split(/\s+/))];

export const MALE = L(`Aldous Ambrose Anselm Arlo Aubrey Barnaby Basil Benedict Bram Caspian Clement Corin Crispin Dorian Edmund Elias Emrys Evander
Finnian Florian Giles Hadrian Hugo Idris Jasper Jonah Julian Kit Laurence Leander Linus Lorcan Lucan Lysander Magnus Merrick Milo
Nathaniel Nolan Oberon Orin Osric Oswald Peregrine Quentin Rafferty Rowan Rufus Silas Soren Stellan Thaddeus Tobias Tristan Ulrich
Wilfred Wystan Alaric Alistair Angus Brodie Callum Cormac Declan Ewan Fergus Finlay Hamish Iain Kieran Lachlan Malcolm Murray
Niall Rory Struan Tavish Eamon Cillian Oisin Padraig Rhys Gethin Owain Caradoc Emlyn Iolo Arjun Dev Kofi Kwame Tariq Mateo Luca
Nikolai Anton Pavel Henrik Anders Rafael Joaquin Kenji Haruto Wei Jun Tomasz Marek Yusuf Omar Samuel Isaac Abel Ezra Reuben Seth
Amos Alfred Bertram Conrad Cyril Duncan Edgar Edwin Elliot Everett Fabian Francis Gabriel Gerard Gilbert Godfrey Hector Humphrey
Ignatius Ivan Jerome Jory Leopold Lionel Martin Maxwell Montgomery Morris Noel Norman Philip Pierce Ralph Raymond Robin Roland
Rupert Simon Stephen Stuart Terence Timothy Victor Walter Warren Wesley Winston Byron Calvin Clifford Dominic Douglas Ellis
Garrett Graham Grant Harvey Howard Ian Joel Keith Lewis Lloyd Myles Neil Nyle Rohan Vikram Arnav Sanjay Chidi Emeka Tunde Jabari
Zane Darius Cyrus Farid Karim Samir Ravi Hiro Ren Tao Bo Min Jae Aksel Emil Lars Mikkel Stefan Luka Dario Enzo Bruno Gael Ivo Teo`);

export const FEMALE = L(`Adelaide Agnes Allegra Alma Annabel Arabella Astrid Aurelia Beatrice Beatrix Blanche Bryony Calliope Cecily Celeste Clara Clemence
Clementine Constance Cora Cordelia Dahlia Delphine Dorothea Edith Eleanor Elodie Elspeth Emmeline Esme Esther Eugenie Evelyn
Felicity Flora Florence Frances Georgiana Greta Harriet Hazel Honoria Imogen Iris Isadora Isolde Ivy Jessamine Josephine Juliet
Juniper Lavinia Leonora Letitia Lillian Lottie Louisa Lydia Mabel Madeleine Margot Marian Matilda Maud May Mirabel Nell Nora
Octavia Odette Olive Ophelia Ottoline Patience Philippa Primrose Prudence Rosalind Rosamund Romilly Sabina Seraphina Sophia Sylvia
Tabitha Tamsin Thea Theodora Thomasina Ursula Verity Viola Vivian Wilhelmina Winifred Wren Yvette Zinnia Ailsa Catriona Eilidh
Effie Fiona Iona Isla Kirsty Lorna Mairi Morag Rhona Shona Skye Una Aoife Brigid Caoimhe Ciara Clodagh Deirdre Eimear Maeve Niamh
Orla Roisin Saoirse Sinead Bronwen Carys Eleri Ffion Gwenllian Lowri Megan Nerys Rhiannon Seren Anwen Bethan Cerys Anjali Priya
Meera Kavya Leela Asha Amara Adaeze Nia Zola Imani Ayo Leila Yasmin Farah Noor Soraya Mei Lin Yuki Hana Aiko Suki Ingrid Freya
Sigrid Liv Katya Anya Zofia Mila Elena Lucia Bianca Chiara Ines Paloma Carmen Marisol`);

const PRE = L(`Ash Alder Amber Barley Birch Bram Briar Bright Brook Calder Chalk Cinder Clay Copper Crane Dale Dun Elder Elm Fallow Fen Fern Finch
Flint Fox Glen Gorse Hart Hawk Hazel Heath Hollin Kestrel Lang Lark Linden March Marl Marsh Mill Moor Moss Nether North Oak Otter
Pike Rad Rains Rook Rush Rye Sel Shel Somer Stan Stone Sut Tarn Thorn Wake Wal West Wheat Whit Wick Wil Win Wol Wych Yar`);
const SUF = L(`beck bourne brook burn by combe cote croft dale den field ford gate ham holt hurst land leigh ley low mere ridge shaw stead stoke
thorpe thwaite ton well wick wood worth`);

const FIXED = L(`Abernathy Achterberg Adeyemi Akintola Albrecht Anand Arkwright Atherton Aubigny Baird Balogun Banerjee Barrowcliffe Beaumont
Bellamy Bewick Blakeney Boateng Bouchard Brannigan Brennan Brierley Buchanan Calloway Carmichael Castellano Chaudhary Chen
Chowdhury Coleridge Connolly Costa Cresswell Dalrymple Davenport Delacroix Desai Donnelly Drummond Dubois Ekwueme Ellery Fairbairn
Fairweather Fenwick Fitzgerald Fontaine Forsythe Gallagher Gilchrist Guthrie Halloran Hargreaves Haverford Hayashi Hollingsworth
Ibarra Iyer Jablonski Kavanagh Keighley Kerrigan Kowalski Lachance Lindqvist Loxley MacAulay MacBride MacIntyre Maddox Mbeki Mehta
Mensah Merriweather Moreau Mori Nakamura Nkemelu Novak Oduya Okonkwo Oyelaran Pemberton Penhallow Penrose Quigley Radcliffe Raman
Reyes Rosario Rutherford Sandoval Sato Sinclair Sorensen Stanhope Sutherland Takahashi Tanaka Thackeray Treloar Tremayne
Trevithick Underhill Vance Varga Vasquez Wainwright Wetherby Winslow Yardley Zielinski Ainsworth Aldridge Applegarth Bellingham
Carrick Coverdale Dunmore Elphick Fothergill Gresham Haddow Inchbald Jessop Kinnaird Lathbury Mallory Netherby Ormerod Pargeter
Redmayne Sacheverell Tunstall Venables Wykeham`);

const BANNED = /^(Blackwood|Longbottom|Clearwater|Greengrass|Goldstein|Rookwood|Proudfoot|Marchbanks|Holloway|Greyback|Underwood|Whitlock|Stanhope|Connolly|Kowalski|Abernathy|Quigley|Vance|Fenwick|Hawthorne|Ravenscroft|Blackmore|Ashworth|Lockwood|Elphinstone|Goldfinch|Snowdon|Winterbourne|Stormont|Wychwood|Foxley|Hartley|Kingsley|Northcott)$/;

let SURNAMES = null;
export function surnames() {
  if (SURNAMES) return SURNAMES;
  const set = new Set(FIXED.filter((s) => !BANNED.test(s)));
  for (const p of PRE) for (const s of SUF) {
    const a = p.toLowerCase();
    if (a.endsWith(s) || a.includes(s) || s.includes(a) || a.slice(-3) === s.slice(-3)) continue;
    if (/^(Kestrel|Copper|Cinder|Barley|Linden|Hollin|Calder|Otter|Amber|Alder|Elder|Nether|Somer|Hazel)$/.test(p) && !/^(by|ton|ley|field|ford|well|wood|mere|dale|croft|ham|den|wick)$/.test(s)) continue;
    if (a[a.length - 1] === s[0]) continue;
    if (/[aeiouy]$/.test(a) && /^[aeiou]/.test(s)) continue;
    if (a.length + s.length > 11) continue;
    const n = p + s;
    if (!BANNED.test(n)) set.add(n);
  }
  SURNAMES = [...set];
  return SURNAMES;
}
export const FIXED_SURNAMES = FIXED.filter((s) => !BANNED.test(s));

export function makeNamer(R) {
  const used = new Set();
  const all = surnames();
  const family = [];
  return {
    reserve(n) { used.add(n); },
    surname() {
      // a few siblings share surnames
      if (family.length > 20 && R() < 0.08) return R.pick(family);
      const s = R() < 0.4 ? R.pick(FIXED_SURNAMES) : R.pick(all);
      family.push(s); return s;
    },
    name(sex, sur) {
      const pool = sex === 'f' ? FEMALE : MALE;
      for (let i = 0; i < 50; i++) {
        const first = R.pick(pool), last = i < 10 && sur ? sur : this.surname();
        const full = first + ' ' + last;
        if (!used.has(full)) { used.add(full); return { first, last, full }; }
      }
      const first = R.pick(pool), last = R.pick(all) + '-' + R.pick(FIXED_SURNAMES);
      used.add(first + ' ' + last); return { first, last, full: first + ' ' + last };
    },
  };
}
