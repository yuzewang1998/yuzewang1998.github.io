// Coordinates are in exhibition units, with the street along local +Z.
const TAU = 2 * Math.PI;

function pediment(m, x, y, front, width, depth, rise, face, roof) {
  const l = [x-width/2,y,front], r = [x+width/2,y,front], apex = [x,y+rise,front];
  const back = p => [p[0],p[1],p[2]-depth];
  m.triangle(l,r,apex,face); m.triangle(back(r),back(l),back(apex),face);
  m.quad(l,apex,back(apex),back(l),roof); m.quad(apex,r,back(r),back(apex),roof);
}

export function buildBuckingham(m) {
  const wall='#d8d2c3', light='#f1e9da', trim='#bfb7a9', slate='#7f8483', glass='#6e7977';
  const box=(x,y,z,w,h,d,color)=>m.box([x,y,z],[w,h,d],color);
  box(0,.045,-.04,4.38,.09,2.17,'#c0b9ab');
  // The east front is a long screen in front of the palace's open quadrangle.
  box(0,.69,.32,4.02,1.28,.72,wall);
  box(0,.19,.345,4.10,.27,.77,trim);
  for (const side of [-1,1]) {
    box(side*1.79,.56,-.39,.46,1.00,1.25,wall);
    box(side*1.79,1.09,-.39,.51,.08,1.33,slate);
    for(const z of [-.80,-.49,-.18]) for(const y of [.41,.79])
      box(side*2.025,y,z,.018,.18,.095,glass);
  }
  box(0,.55,-.93,3.79,.99,.28,wall);
  box(0,1.07,-.93,3.85,.07,.34,slate);
  for(let i=-6;i<=6;i++) for(const y of [.39,.78])
    box(i*.263,y,-1.075,.103,.18,.024,glass);
  box(0,1.36,.315,4.13,.09,.78,light);
  box(0,1.425,.31,3.98,.045,.66,slate);
  for(const x of [-.95,-.57,.68,1.22]) {
    box(x,1.52,.115,.12,.18,.13,trim);
    box(x,1.62,.115,.15,.035,.16,light);
  }

  // Slender dark windows, string courses and three projecting pedimented bays.
  for(let i=-8;i<=8;i++) {
    const x=i*.215;
    for(const [y,h] of [[.49,.19],[.89,.29],[1.19,.13]]) {
      box(x,y,.689,.093,h,.037,glass);
      box(x,y-h/2,.715,.124,.025,.060,light);
    }
  }
  box(0,.637,.70,4.06,.048,.085,light);
  box(0,1.265,.70,4.07,.055,.095,light);
  for (const x of [-1.71,0,1.71]) {
    const center=x===0, w=center?1.05:.70;
    box(x,.99,.68,w,.93,.17,wall);
    for(const f of [-.32,0,.32]) {
      box(x+f*w,.94,.78,.11,.37,.045,glass);
      box(x+f*w,.49,.80,.125,.25,.06,glass);
    }
    for(const f of [-.43,-.16,.16,.43]) {
      const colX=x+f*w;
      m.cylinder([colX,.995,.822],.66,.041,.033,light,8);
      box(colX,1.315,.822,.10,.065,.11,light);
    }
    box(x,1.37,.722,w+.08,.087,.33,light);
    pediment(m,x,1.41,.90,w+.095,.62,center ? .208 : .148,light,slate);
    m.triangle([x-w*.34,1.43,.902],[x+w*.34,1.43,.902],[x,center?1.55:1.505,.902],trim);
  }
  box(0,.656,.864,.94,.08,.29,light);
  for(let i=-4;i<=4;i++)box(i*.095,.736,1.0,.036,.11,.035,trim);
  box(0,.805,1.0,.89,.042,.058,light);
  m.beam([0,1.6,.36],[0,2.38,.36],.018,'#b2a68c',8);
  // A small quartered royal standard undulates in three dimensions.
  const flagPoint=(u,v)=>[.01+.49*u,2.36-.24*v-.047*u,.36+.048*Math.sin(6*u)];
  for (let i=0;i<6;i++) for (let j=0;j<2;j++){
    const color=j===0?(i<3?'#81514e':'#d0b988'):(i<3?'#515c78':'#80534f');
    m.quad(flagPoint(i/6,j/2),flagPoint((i+1)/6,j/2),flagPoint((i+1)/6,(j+1)/2),flagPoint(i/6,(j+1)/2),color);
  }
  // The black-and-gold palace gates retain a visible central opening.
  for (const side of [-1,1]){
    for(const pos of [.56,1.74]){
      const x=side*pos;
      box(x,.27,1.00,.145,.36,.13,trim);
      box(x,.46,1.00,.19,.04,.18,light);
      m.ellipsoid([x,.53,1.00],[.057,.064,.057],'#b0a17a',8,4);
    }
    for(let i=1;i<=8;i++)box(side*(.56+i*.132),.24,1.01,.019,.25,.035,'#535855');
    for(const y of [.19,.327])box(side*1.15,y,1.01,1.09,.028,.035,'#535855');
  }
}

// A pointed Gothic opening is built from nested stone and glass profiles.
function lancet(m,x,y,z,width,height,color) {
  const half=width/2, shoulder=y+height*.57, top=y+height;
  const border=[[x-half,y],[x+half,y],[x+half,shoulder],[x+half*.75,shoulder+height*.18],
    [x,top],[x-half*.75,shoulder+height*.18],[x-half,shoulder]];
  const mid=[x,y+height*.40,z];
  for(let i=0;i<border.length;i++){
    m.triangle(mid,[...border[i],z],[...border[(i+1)%border.length],z],color);
  }
}

export function buildNotreDame(m) {
  const stone='#cfc5b5', light='#ece1cc', chamfer='#b3a995', roof='#85918c', glass='#4e595c', dark='#525350';
  const box=(x,y,z,w,h,d,color)=>m.box([x,y,z],[w,h,d],color);
  box(0,.05,-.03,2.87,.10,3.03,chamfer);
  box(0,.58,-.22,1.62,.97,2.10,stone);
  box(0,1.14,-.20,1.03,.87,2.00,stone);
  pediment(m,0,1.58,.80,1.18,2.07,.40,roof,roof);
  m.cylinder([0,.63,-1.10],1.01,.72,.71,stone,12);
  m.cylinder([0,1.22,-1.10],.22,.74,.46,roof,12);
  for(const side of [-1,1]) for (const z of [-.96,-.51,-.055,.39]) {
    box(side*.92,.43,z,.18,.71,.15,chamfer);
    box(side*.92,.82,z,.19,.075,.175,light);
    m.beam([side*.96,.75,z],[side*.54,1.42,z],.064,light,5);
    m.cylinder([side*.91,.973,z],.23,.084,.005,stone,5);
    box(side*.525,1.32,z,.034,.34,.17,glass);
  }
  m.cylinder([0,1.96,-.22],.18,.15,.12,roof,8);
  m.cylinder([0,2.34,-.22],.65,.116,.008,roof,8);
  m.beam([0,2.65,-.22],[0,2.76,-.22],.012,'#a3987a',6);
  box(0,.99,.86,2.64,1.78,.58,stone);
  for (const side of [-1,1]) {
    const x=side*.90;
    box(x,1.66,.76,.80,2.72,.76,stone);
    box(x,2.035,.77,.86,.10,.83,light);
    box(x,2.942,.77,.87,.09,.84,light);
    box(x,2.999,.77,.80,.025,.76,roof);
    for(const dir of [-1,1]) {
      const z=.76+dir*.385;
      for(const d of [-.165,.165]) {
        lancet(m,x+d,2.105,z,.258,.70,chamfer);
        lancet(m,x+d,2.13,z+dir*.006,.210,.626,dark);
        box(x+d,2.363,z+dir*.014,.026,.45,.027,light);
      }
      for(const d of [-.36,.36])box(x+d,2.46,z,.075,.81,.076,light);
    }
    for(const outer of [-1,1]) for(const dz of [-.148,.148])
      box(x+outer*.407,2.43,.76+dz,.028,.53,.155,dark);
    for(const d of [-.37,.37]) for (const dz of [-.35,.35])
      box(x+d,3.015,.76+dz,.073,.084,.073,light);
  }
  for(const [x,w,h] of [[-.88,.58,.71],[0,.74,.88],[.88,.58,.71]]) {
    lancet(m,x,.10,1.153,w*1.24,h*1.08,chamfer);
    lancet(m,x,.105,1.161,w*1.10,h*1.025,light);
    lancet(m,x,.11,1.170,w*.94,h*.93,dark);
    box(x,.29,1.177,.032,.37,.036,stone);
  }
  box(0,.967,1.15,2.65,.071,.11,light);
  for(let i=-7;i<=7;i++){
    box(i*.167,1.087,1.165,.105,.163,.04,chamfer);
    m.cylinder([i*.167,1.085,1.197],.12,.035,.024,light,6);
  }
  box(0,1.19,1.15,2.63,.046,.108,light);
  for (const side of [-1,1]) {
    const x=side*.90;
    lancet(m,x,1.24,1.157,.48,.60,chamfer);
    for(const offset of [-.096,.096])
      lancet(m,x+offset,1.26,1.167,.155,.45,glass);
    for(const edge of [-.385,.385])box(x+edge,1.58,1.163,.065,.73,.062,light);
  }
  const rose=(radius,z,fill)=>{
    for(let i=0;i<20;i++) {
      const p=k=>[radius*Math.cos(TAU*k/20),1.56+radius*Math.sin(TAU*k/20),z];
      m.triangle([0,1.56,z],p(i),p(i+1),fill);
    }
  };
  rose(.354,1.16,chamfer);rose(.321,1.175,dark);rose(.285,1.181,'#708184');
  for(let i=0;i<12;i++){
    const theta=TAU*i/12, point=r=>[r*Math.cos(theta),1.56+r*Math.sin(theta),1.19];
    m.beam(point(.064),point(.29),.015,light,5);
  }
  rose(.069,1.202,light);
  box(0,1.965,1.09,2.57,.065,.14,light);
  for(let i=-3;i<=3;i++)box(i*.133,2.078,1.11,.041,.166,.055,light);
  box(0,2.155,1.085,1.075,.05,.12,light);
}

export function buildPantheon(m) {
  const brick='#a6907d', band='#c0ae98', roof='#9d9b8f', stone='#d9ccb7', light='#e9ddce', shaft='#9c9a93';
  const box=(x,y,z,w,h,d,color)=>m.box([x,y,z],[w,h,d],color);
  const cz=-.36, ellipse=(r,y,i)=>[r*Math.cos(TAU*i/36),y,cz+r*Math.sin(TAU*i/36)];
  function ring(r1,y1,r2,y2,color) {
    for(let i=0;i<36;i++)m.quad(ellipse(r1,y1,i),ellipse(r1,y1,i+1),ellipse(r2,y2,i+1),ellipse(r2,y2,i),color);
  }
  m.cylinder([0,.11,cz],.18,1.34,1.34,band,36);
  m.cylinder([0,.77,cz],1.16,1.31,1.31,brick,36);
  for(const y of [.46,1.02,1.34])m.cylinder([0,y,cz],.076,1.345,1.345,band,36);
  // The vault has a physical oculus and five diminishing exterior steps.
  let r=1.335,y=1.374;
  for(const [nextR,dy] of [[1.30,.056],[1.26,.056],[1.21,.061],[1.155,.061],[1.09,.063]]) {
    ring(r,y,r,y+dy,band);ring(r,y+dy,nextR,y+dy,roof);r=nextR;y+=dy;
  }
  for(const [nr,ny] of [[.96,1.79],[.80,1.89],[.61,1.97],[.37,2.04],[.155,2.065]]) {
    ring(r,y,nr,ny,roof);r=nr;y=ny;
  }
  ring(.155,2.065,.155,1.98,'#66665e');
  for(let i=1;i<16;i++){
    const theta=TAU*i/16;
    m.beam([1.305*Math.cos(theta),.48,cz+1.305*Math.sin(theta)],
      [1.305*Math.cos(theta),.95,cz+1.305*Math.sin(theta)],.025,band,6);
  }
  box(0,.095,1.02,2.97,.15,1.64,band);
  box(0,.20,1.015,2.87,.08,1.51,light);
  box(0,.267,1.00,2.77,.058,1.43,stone);
  const column=(x,z)=>{
    m.cylinder([x,.333,z],.085,.11,.094,light,12);
    m.cylinder([x,.873,z],1.00,.085,.071,shaft,12);
    m.cylinder([x,1.399,z],.082,.076,.117,stone,10);
    box(x,1.455,z,.225,.044,.225,light);
  };
  for(let i=0;i<8;i++)column((i-3.5)*.364,1.548);
  for(const z of [.69,1.105])for(const x of [-1.27,-.90,.90,1.27])column(x,z);
  box(0,.88,.70,1.66,1.16,.53,band);
  box(0,.88,.975,.75,1.15,.043,'#5c645d');
  box(0,1.538,1.025,2.91,.135,1.30,stone);
  box(0,1.619,1.026,3.01,.059,1.37,light);
  pediment(m,0,1.648,1.712,3.03,1.40,.438,light,'#938c83');
  m.triangle([-1.245,1.684,1.716],[1.245,1.684,1.716],[0,2.012,1.716],band);
}
