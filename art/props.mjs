import {K,W,L,V,A,C,M,D,P,O,path as p,flat as f,line as l,oval,dot,box,at,star,pair,hatch,gleam,layer} from './drawing.mjs';

const chrome = '#ABC1DB', ice = '#A9F7FF', lemon = '#FFEB70';
const pixels = {
  heart:['0110110','1111111','1111111','0111110','0011100','0001000'],
  cat:['1000001','1100011','1111111','1011101','1110111','0111110'],
  skull:['0111110','1111111','1001001','1001001','1111111','0101010']
};
function pixel(key,s,color) {
  const d = pixels[key].map((row,y) => Array.from(row,(b,x) => b === '0' ? '' :
    `M${x} ${y}h1v1h-1Z`).join('')).join('');
  return at(-3.5*s,-3*s,p(d,K,.48)+f(d,color),0,s);
}

function coin(x=0,y=0,s=1) {
  return at(x,y,dot(0,0,39,O,4)
    + l('M-14 -22V22M-19 -21H3C23 -21 23 -2 5 -1H-12M4 -1C26 -1 24 21 6 21H-19M-7 -29V-22M3 -29V-22M-7 22V29M3 22V29',6,W),13,s);
}

function speech(key) {
  switch (key) {
    case 'frank': return coin() + gleam(-29,-25);
    case 'nonna': return box(-41,-36,82,72,2,lemon)+box(-33,-28,66,56,0,L,3)+pixel('heart',7,P)+gleam(36,-32);
    case 'hank': return coin(-10,6,.86)+at(18,-7,p('M-4 -32H5V42H-4Z','#DB9758',3)
        + p('M-37 -6Q-2 -38 35 -6Q0 -18 -37 -6Z',chrome,4),38);
    case 'gwei': return p('M0 -43L-28 0L0 16L28 0ZM-26 8L0 43L26 8L0 23Z',M,4)+f('M0 -41V15L26 0ZM0 25V41L25 11Z',D)
      + f('M-22 0L0 -12L22 0L0 12Z',C);
    case 'minty': return pixel('skull',10,V)+gleam(-28,-29);
    case 'rug': return at(0,0,p('M-39 -19Q-38 -31 -23 -32H32Q44 -32 41 -13V24H-18V-7H-36Z',P,4)
      + box(-34,-32,66,27,11,V,4)+l('M-13 -28V-8M11 -28V-8M-12 6H33',5,lemon)
      + l('M-10 24v7M0 24v7M10 24v7M20 24v7M30 24v7',3)+oval(-33,-18,11,14,P,4)+dot(-33,-18,5),-20);
    case 'bea': return l('M-42 19H42M-26 26V-27M26 26V-27',7)+l('M-43 1L-26 -21Q-2 17 26 -21L43 1M-13 -5V17M0 -2V17M13 -5V17',4,V)
      + l('M-36 34q7 -6 17 0t18 0t18 0t18 0',4,C);
    case 'walt': return box(-19,-34,38,46,17,'none',10)+box(-29,-7,58,42,6,C)
      + dot(0,9,7)+l('M0 10v12',7)+p('M-32 -10H32L24 5L15 -2L11 2L5 -7H-13L-21 6L-25 -3Z',ice,3)+star(32,-27,.64);
    case 'floor': return at(-21,-13,pixel('heart',5,P))+at(20,-13,pixel('skull',5,D))+at(0,18,pixel('cat',5,C));
    case 'mona': return pixel('cat',10,P)+gleam(29,-31);
    case 'larry': return coin(0,12,.69)+p('M0 -10Q-1 -44 -35 -36Q-29 -15 0 -18Q7 -43 34 -38Q30 -18 0 -18Z','#6EEE89',4);
    case 'doc': return coin(-1,-3,.91)+p('M-34 8Q-20 17 -8 10T30 8Q27 21 16 24V35Q10 45 6 36V25L-13 26V38Q-18 44 -22 36V22Z',D,3)
      + gleam(-24,-30);
  }
}

export function balloon(t) {
  const contour = {
    Classic:'M-44 49C-102 19 -78 -66 -3 -66C91 -69 102 62 -8 61L-80 90Z',
    Burst:'M-51 35L-78 23L-62 -2L-78 -30L-47 -34L-37 -65L-9 -54L12 -72L33 -53L63 -59L64 -30L82 -12L65 9L78 42L44 40L28 64L2 55L-21 66L-30 54L-82 90Z',
    Cloud:'M-48 39Q-93 39 -73 2Q-92 -34 -52 -40Q-48 -76 -13 -60Q12 -82 36 -55Q72 -58 67 -27Q94 -6 70 16Q73 50 40 46Q21 74 -8 56Q-17 64 -31 56L-82 90Z'
  }[t.Balloon];
  return layer('speech', at(418,86,at(4,6,p(contour,K,7))+p(contour,W,7)+speech(t.key),-4));
}

function prop(key) {
  switch (key) {
    case 'gwei': return box(-12,-118,24,154,6,chrome)+box(-22,-100,44,63,7,W)
      + [-86,-72,-58].map(y=>box(-28,y,56,12,5,L,4)).join('')
      + box(-33,-36,66,32,7,chrome)+l('M-21 -28v16M11 -28v16',5,W)
      + [-1,10,21].map(y=>l(`M-19 ${y}l38 -4`,5)).join('')
      + at(0,-147,p('M3 -19L-14 4H0L-5 21L15 -4H3Z',lemon,4));
    case 'minty': return box(-41,-63,82,134,10,'#6E4FBD',7)
      + box(-16,-106,32,23,2,C)+dot(6,-96,5)+p('M-42 -61Q-36 -85 0 -85Q34 -85 42 -61Z',L)
      + l('M-31 -49V49',6,A)+box(-36,-44,73,54,1,W,2)
      + at(1,-17,pixel('skull',6,V))+dot(30,-107,6,P,3)+dot(54,-128,12,P,3)+dot(30,-139,5,C,2);
    case 'rug': return box(-18,-111,36,182,12,chrome,6)+box(-45,-144,90,117,38,chrome,7)
      + l('M-26 -119Q-15 -135 4 -130M-34 -99V-68',5,W)
      + pair(l('M-43 -100H-16M-43 -84H-16M-42 -68H-16',7))
      + l('M-54 -87V-56Q-54 -18 0 -18T54 -56V-87',10)
      + pair(dot(-53,-81,8,L,4))+gleam(29,-134,1.4);
    case 'walt': return p('M-14 -56H13L16 5L39 12V34L15 31V55L40 62V81H-14Z',C,7)
      + p('M-49 -104L-18 -137H23L50 -103L36 -61L0 -46L-38 -62Z',ice,7)
      + dot(0,-94,23,V,6) + f('M-17 -130L13 -134L-37 -85L-42 -101ZM37 -105L41 -92L0 -50L-14 -59Z',W)
      + p('M-42 -81L-34 -30L-23 -63L-16 -57L-8 -67',ice,4)+gleam(24,-124,1.4);
    case 'floor': return box(-10,-87,20,250,8,'#CB9369')
      + p('M-49 -138L-20 -51H23L54 -138L25 -139L16 -122L14 -140Z',lemon,7)
      + box(-30,-72,60,24,6,P,5)
      + l('M-28 -131l13 42M-3 -134l5 49M32 -128l-15 43',4)+star(-44,-76,.79,C);
    case 'mona': return box(-12,-62,24,160,12,P,6)+oval(0,-81,55,66,P,7)
      + oval(0,-81,44,55,ice,5)+f('M-38 -80L11 -130L24 -121L-34 -63ZM-28 -50L33 -113L38 -100L-19 -41Z',W)
      + gleam(30,-127,1.9)+star(-12,-69,.72);
    case 'doc': return box(-21,-60,42,175,17,'#2D214F',7)+box(-22,-55,44,15,3,lemon,4)
      + p('M-14 -55L-34 -91L-1 -149L33 -91L15 -55Z',lemon,7)
      + dot(0,-86,8)+l('M0 -87V-142',4)+l('M-10 -29V4',5,A)+gleam(23,-103,1.5);
    case 'nonna': return box(-59,-99,116,129,4,lemon,8)+box(-46,-85,90,101,2,D,5)
      + at(0,-33,pixel('heart',10,P))+star(52,-95,.8);
    case 'bea': return box(-37,-96,74,133,14,K)+box(-29,-85,58,108,8,C,3)
      + l('M-12 -79H12',6)+at(0,-28,speech('bea'),0,.57);
    case 'larry': return p('M-31 23L-40 -32H40L30 24Z','#DD8A75',6)+box(-45,-40,90,20,4,'#FFABB2')
      + l('M0 -41L-5 -110',6)+p('M-1 -71Q-48 -66 -47 -98Q-14 -108 -1 -71Q4 -115 44 -110Q38 -72 -1 -71Z','#7AEB7C',5)
      + coin(-4,-49,.62);
    case 'frank': return coin(0,-36,1.34)+gleam(-30,-70,2);
    case 'hank': return box(-13,-69,26,183,8,'#BE7D47')
      + p('M-74 -33Q-31 -105 67 -52L47 -35Q-7 -52 -74 -33Z',chrome,7)
      + coin(0,-56,.52)+gleam(-42,-59);
  }
}

function glove(t) {
  if (t.key==='doc') return p('M-107 182Q-58 157 -49 92Q-46 25 14 20Q60 19 47 61Q37 80 19 61Q-10 55 -6 126L-11 181Z',M,8)
    + oval(24,43,12,9,P,4)+dot(-4,51,9,P,3)+dot(-21,74,7,P,3)+dot(-29,103,6,P,3);
  return p('M-79 148L-58 85Q-79 62 -59 30Q-44 6 -25 10L25 18Q57 17 55 44Q67 53 54 70Q57 97 23 101L8 155Z',L,8)
    + f('M-54 35Q-30 5 20 24Q48 18 51 44Q30 26 15 64L34 86Q-10 109 -53 72Z',W)
    + l('M53 42Q38 33 15 42M53 68Q30 60 17 68M13 44Q3 55 17 67M-55 85Q-27 107 9 100',5)
    + p('M-60 62Q-77 43 -59 22L-29 -1Q-9 -14 5 5Q17 18 -23 39Q-9 56 -24 66',W,6)
    + hatch(-16,78,-22)+p('M-95 180L-69 100Q-26 128 16 109L10 177Z',t.Colorway==='Ice'?V:C,8)
    + l('M-67 118Q-36 139 8 127',5,W);
}

export function signature(t) {
  return layer('signature',at(404,352,prop(t.key)+glove(t),t.key==='floor' ? -8 : 9));
}
