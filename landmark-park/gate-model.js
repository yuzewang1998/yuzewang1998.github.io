// Local coordinates are in miniature units; the horses face the front plaza (+Z).
const stone = {
  step: '#b0a18e', light: '#e5d9c2', shaft: '#d0c0a8', trim: '#eee2cc',
  shadow: '#a3907c', relief: '#b6a48d', wall: '#c5b49e', roof: '#858f89',
};
const bronze = { dark: '#4b5d57', body: '#687c75', patina: '#899a8f' };

function doric(m, x, z, floor, height, radius) {
  const part = (low, high, bottom, top, color) =>
    m.cylinder([x, floor + height * (low + high) / 2, z],
      height * (high - low), radius * bottom, radius * top, color, 12);
  part(0, .035, 1.15, 1.12, stone.shadow);
  part(.035, .11, 1.07, 1.03, stone.shaft);
  part(.11, .87, 1.03, .82, stone.shaft);
  part(.87, .91, .85, .87, stone.light);
  part(.91, .96, .9, 1.17, stone.light);
  m.box([x, floor + height * .98, z], [radius * 2.48, height * .04, radius * 2.48], stone.trim);
}

function gabledRoof(m, x, z, width, depth, eave, rise) {
  const left = x - width / 2, right = x + width / 2;
  const front = z + depth / 2, back = z - depth / 2;
  const lf = [left,eave,front], rf = [right,eave,front], tf = [x,eave+rise,front];
  const lb = [left,eave,back], rb = [right,eave,back], tb = [x,eave+rise,back];
  m.triangle(lf,rf,tf,stone.light);
  m.triangle(rb,lb,tb,stone.light);
  m.triangle(lf,tf,tb,stone.roof); m.triangle(lf,tb,lb,stone.roof);
  m.triangle(tf,rf,rb,stone.roof); m.triangle(tf,rb,tb,stone.roof);
}

function guardhouse(m, sign) {
  const x = sign * 1.76;
  m.box([x,.14,-.11],[.82,.07,1.06],stone.light);
  m.box([x,.58,-.29],[.65,.81,.53],stone.wall);
  for (const offset of [-.28,0,.28]) doric(m,x+offset,.29,.175,.79,.064);
  for (const offset of [-.28,.28]) {
    doric(m,x+offset,-.57,.175,.79,.062);
    m.box([x+offset*.62,.55,-.563],[.105,.37,.016],stone.shadow);
  }
  m.box([x,1.008,-.14],[.82,.095,1.08],stone.light);
  m.box([x,1.069,-.14],[.86,.035,1.12],stone.trim);
  gabledRoof(m,x,-.14,.86,1.12,1.086,.118);
}

function horse(m, x, z, leading) {
  const c = bronze.body, hoof = bronze.dark;
  m.ellipsoid([x,2.265,z],[.072,.115,.16],c,8,6);
  m.beam([x,2.29,z+.065],[x,2.445,z+.14],.05,c,7);
  m.beam([x,2.34,z+.065],[x,2.466,z+.113],.03,hoof,7);
  m.ellipsoid([x,2.445,z+.167],[.046,.055,.08],bronze.patina,8,5);
  for (const s of [-1,1]) {
    m.beam([x+s*.023,2.47,z+.135],[x+s*.031,2.512,z+.127],.011,hoof,5);
    m.beam([x+s*.037,2.20,z-.09],[x+s*.048,2.096,z-.125],.018,hoof,6);
    m.beam([x+s*.048,2.096,z-.125],[x+s*.047,2.066,z-.097],.015,hoof,6);
    const lifted = s === leading;
    const knee = [x+s*.046, lifted ? 2.19 : 2.125, z+(lifted ? .16 : .117)];
    m.beam([x+s*.039,2.229,z+.084],knee,.02,c,6);
    m.beam(knee,[x+s*.046, lifted ? 2.125 : 2.066, z+.125],.016,hoof,6);
  }
  m.beam([x,2.30,z-.13],[x,2.165,z-.216],.026,hoof,6);
}

function wheel(m, x, y, z) {
  const r = .083;
  for (let i=0;i<8;i++) {
    const point = j => [x, y+r*Math.cos(j*Math.PI/4), z+r*Math.sin(j*Math.PI/4)];
    m.beam(point(i),point(i+1),.012,bronze.dark,6);
    if (i%2===0) m.beam([x,y,z],point(i),.007,bronze.patina,5);
  }
}

function quadriga(m) {
  m.box([0,2.031,0],[1.05,.064,.71],stone.light);
  wheel(m,-.13,2.15,-.17); wheel(m,.13,2.15,-.17);
  m.box([0,2.15,-.17],[.26,.065,.24],bronze.dark);
  m.box([0,2.215,-.066],[.257,.146,.032],bronze.patina);
  for (const s of [-1,1]) {
    m.beam([s*.1,2.16,-.065],[s*.26,2.24,.19],.014,bronze.patina,6);
    horse(m,s*.115,.185,s);
    horse(m,s*.36,.102,-s);
  }
  // The small figure and its winged standard give the skyline a central peak.
  m.cylinder([0,2.286,-.18],.238,.082,.045,bronze.body,8);
  m.ellipsoid([0,2.415,-.18],[.057,.072,.043],bronze.patina,8,6);
  m.ellipsoid([0,2.52,-.178],[.044,.049,.041],bronze.body,8,6);
  m.beam([-.04,2.438,-.174],[-.112,2.504,-.147],.022,bronze.body,6);
  m.beam([.035,2.429,-.159],[.081,2.365,-.042],.018,bronze.body,6);
  m.beam([-.111,2.404,-.145],[-.111,2.678,-.145],.013,bronze.dark,6);
  m.ellipsoid([-.111,2.674,-.143],[.027,.04,.024],bronze.dark,7,5);
  for (const s of [-1,1]) {
    m.beam([-.111,2.66,-.147],[-.111+s*.085,2.709,-.169],.019,bronze.patina,6);
  }
}

export function buildGate(m) {
  m.box([0,.035,0],[4.4,.07,1.65],stone.step);
  m.box([0,.091,-.03],[4.32,.042,1.43],stone.light);
  guardhouse(m,-1); guardhouse(m,1);
  const axes=[-1.29,-.815,-.34,.34,.815,1.29];
  for (const x of axes) {
    // The walls run alongside each passage through the full depth of the gate.
    m.box([x,.832,-.035],[.141,1.44,.54],stone.wall);
    for (const z of [-.462,.407]) doric(m,x,z,.112,1.388,.116);
  }
  m.box([0,1.548,-.027],[2.91,.105,1.15],stone.light);
  m.box([0,1.637,-.027],[2.91,.078,1.15],stone.relief);
  for (const z of [-.611,.557]) {
    for (let k=-6;k<=6;k++) {
      m.box([k*.214,1.642,z],[.063,.069,.023],stone.light);
    }
  }
  m.box([0,1.703,-.027],[3.00,.055,1.22],stone.light);
  m.box([0,1.753,-.027],[3.09,.052,1.27],stone.trim);
  m.box([0,1.842,-.027],[2.87,.13,1.095],stone.shaft);
  m.box([0,1.924,-.027],[2.96,.043,1.16],stone.light);
  m.box([0,1.95,-.027],[2.79,.028,1.05],stone.roof);
  for (const z of [-.595,.541]) {
    m.box([0,1.872,z],[.91,.185,.047],stone.light);
    m.box([0,1.873,z+Math.sign(z)*.029],[.783,.114,.018],stone.relief);
  }
  m.box([0,1.982,0],[1.02,.046,.68],stone.trim);
  quadriga(m);
}
