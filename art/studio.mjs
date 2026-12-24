import {K,W,L,V,A,C,M,D,P,path as p,flat as f,line as l,oval,dot,box,at,star,pair,hatch,layer} from './drawing.mjs';

const papers = {
  'Lilac radio': ['#C4ACFF', L, V], 'Pool party': ['#62EBFA', '#C2FFFF', '#008CCC'],
  'Midnight': ['#24114C', '#46218E', A], 'Violet rays': [V, M, D],
  'Bubblegum': ['#FF98CF', '#FFD5E9', '#A01B72'], 'Newsprint': [L, W, A],
  'Mint fizz': ['#76F5CB', '#CEFFEA', '#079989']
};

function background(t) {
  const [paper, light, dots] = papers[t.Background];
  const rays = Array.from({length: 18}, (_,i) =>
    at(219,261, f('M0 0L-10 -430L47 -440Z', light), 20*i)).join('');
  // Dot screen and a few tapered speed lines at the trim.
  return `<defs><pattern id="screen" width="12" height="12" patternUnits="userSpaceOnUse">${dot(3,3,2,dots) + dot(9,9,2,dots)}</pattern></defs>`
    + box(0,0,512,512,0,paper,0) + rays
    + '<g opacity=".35">' + f('M0 0H305Q71 5 0 330ZM512 0V367L314 264Z','url(#screen)') + '</g>'
    + f('M0 32L97 91L0 49ZM0 66L49 95L0 75ZM512 205L405 235L512 219ZM512 232L453 244L512 240Z', K)
    + l('M13 245l46 -8 M20 253l26 -6 M460 22l29 -12',3);
}

function couch(t) {
  const [base, dark, hi] = {
    'Royal velvet':[V,D,A], 'Ultraviolet':['#6020DA','#250B61',M],
    'Lavender vinyl':[M,'#5418AD','#DBBBFF'], 'Blackberry':['#512075','#250932','#A753DE']
  }[t.Couch];
  let quilt = '';
  for (const x of [9,105,201,297,393,489]) {
    quilt += at(x,371,pair(l('M0 0Q33 -50 48 -55M0 0Q15 29 48 52',4,dark)
      + f('M0 0L-14 -30L5 -6L34 -21L8 6L3 25Z',dark))
      + dot(0,0,10,dark,3) + dot(-3,-3,4,hi));
  }
  return p('M-23 315C-18 274 33 249 79 278Q134 247 189 273Q248 244 298 273Q344 246 407 274Q483 244 533 309V530H-23Z',base,10)
    + l('M-10 320Q7 273 79 291Q133 261 188 287Q247 258 299 287Q346 259 407 288Q474 259 523 317',6,hi)
    + l('M-10 335Q7 288 79 306Q133 276 188 302Q247 273 299 302Q346 274 407 303Q474 274 523 332',4,K)
    + quilt
    + pairArm(4,base,dark,hi) + at(512,0, `<g transform="scale(-1 1)">${pairArm(0,base,dark,hi)}</g>`);
}
function pairArm(x,base,dark,hi) {
  return at(x,0,p('M-21 429Q30 379 75 423Q102 446 92 537H-21Z',base,8)
    + l('M-2 437Q32 399 65 432',6,hi) + f('M-5 459Q20 490 69 447Q39 505 -5 493Z',dark)
    + oval(21,454,11,8,dark,3) + hatch(48,428,15));
}

export function scene(t) {
  let marks = {
    'Sparkles':star(44,149,1.35,'#FFEA66',-9)+star(68,112,.61)+star(23,195,.54),
    'Lightning':p('M18 159L48 97L75 110L49 142L69 143L24 203L36 158Z','#FFF16A',5),
    'Love':at(44,142,p('M0 29C-57 -14 -18 -41 1 -15C26 -41 50 2 0 29Z',P,5)+l('M-18 -7Q-18 -13 -11 -13',4,W),-18)+star(66,183,.6),
    'Sweat':p('M63 144Q5 132 29 110Q46 101 63 144ZM52 167Q21 206 12 182Q6 164 52 167Z',C,4)+dot(34,119,4,W)+dot(21,178,4,W),
    'Eureka':at(45,146,p('M-9 9L-16 -40Q0 -51 16 -40L9 9Z','#FFF16A',5)+dot(0,31,11,'#FFF16A',5),-14)
  }[t.Accent];
  return layer('background',background(t)) + layer('accent',marks+star(469,177,.75)+star(420,210,.47))
    + layer('couch',couch(t));
}

export const colors = {
  Ink: ['#302B55',K,'#5A5481'], Ice:[C,'#0078A0','#AAFCFF'],
  Lemon:['#FFE85E','#BA8422','#FFFCBD'], Berry:[P,'#A42869','#FFCADB'],
  Plum:[V,D,A], Seafoam:['#57E8B8','#088679','#BEFFEA']
};

export function clothes(t) {
  const [base, shade, light] = colors[t.Colorway];
  const tee = t.Clothing === 'Lab coat' ? W : base;
  const body = p('M-175 319Q-168 176 -111 146Q-78 127 -43 119L-39 54H40L44 118Q122 130 148 179Q169 214 180 319Z',tee,9)
    + f('M-167 303Q-166 228 -131 178Q-143 224 -122 242L-98 212L-106 262Q-50 300 91 249L113 200Q139 235 137 165Q167 212 175 316H-170Z',t.Clothing === 'Lab coat' ? '#D2C8EB':shade)
    + l('M-105 292Q-110 236 -95 200M-91 248l-12 14M105 293Q99 230 86 201',5)
    + l('M-137 189Q-123 163 -93 156',7,t.Clothing === 'Lab coat' ? L : light)
    + hatch(-131,215,12);
  const collar = p('M-68 132Q0 226 68 132L42 110H-43Z',K);
  let trim;
  switch (t.Clothing) {
    case 'Striped tee':
      trim = pair(f('M-158 274L-154 246L0 259V288ZM-146 217L-136 194L0 208V232Z',W))
        + pair(l('M-105 292Q-110 236 -95 200M-91 248l-12 14',5))
        + l('M-73 143Q0 243 73 143',6,W) + collar;
      break;
    case 'Track jacket':
      trim = pair(l('M-140 239Q-138 171 -83 152M-129 243Q-128 178 -79 161',6,W)
        + p('M0 176Q-42 152 -80 149L-76 105H0Z',shade,5)) + l('M0 181V310',8)
        + box(-6,175,12,26,3,W,3) + star(-52,216,1);
      break;
    case 'Lab coat':
    case 'Satin lapels': {
      const lapel = t.Clothing === 'Lab coat' ? L : light;
      trim = p('M-66 111L0 282L67 110Z',t.Clothing === 'Lab coat' ? base : W)
        + p('M-21 148H21L8 169L26 242L0 280L-27 238L-8 169Z',t.Clothing === 'Lab coat' ? K : shade,4)
        + pair(p('M-58 104L-110 168L-68 175L-94 202L-1 295L-37 117Z',lapel,6)
          + l('M-64 190L-39 214',3))
        + dot(-75,162,9,C,3) + dot(-76,159,3,W);
      break;
    }
    case 'Varsity':
      trim = pair(p('M-174 300Q-170 180 -110 150Q-86 187 -105 300Z',W)
        + f('M-169 296L-160 228Q-143 265 -105 225L-117 295Z','#D0BEDF')
        + l('M-148 210Q-130 215 -105 208M-151 223Q-128 228 -106 221',6,base)
        + p('M-74 134Q-62 173 -1 190V169L-65 105Z',shade,5)
        + l('M-65 131Q-35 165 0 177',4,W))
        + l('M0 190V310',7) + dot(0,210,7,W,3)+dot(0,252,7,W,3)
        + at(-55,223,p('M-17 -23H17V-13H10V12H17V23H-17V12H-10V-13H-17Z',W,4),-8);
      break;
    case 'Hoodie':
      trim = collar + pair(p('M-2 181C-142 180 -151 91 -87 89L-48 99Q-83 109 -2 181Z',base,7)
        + l('M-93 104Q-120 122 -77 148',5,light) + l('M-89 134L-50 159',3)
        + dot(-38,175,9) + l('M-38 175Q-45 214 -33 244',11)
        + l('M-38 175Q-45 214 -33 244',5,W) + box(-38,236,11,19,3,C,3));
  }
  return layer('clothing',at(218,221,body+trim));
}
