// Miniature architecture in local coordinates: y up, the principal facade on +z.
const TAU = Math.PI * 2;

function lathe(m,x,z,y,radius,height,profile,color,sides=20) {
  const point = (angle,[h,r]) => [x+radius*r*Math.cos(angle),y+height*h,z+radius*r*Math.sin(angle)];
  for (let i=0;i<sides;i++) {
    const a=i*TAU/sides,b=(i+1)*TAU/sides;
    for (let j=0;j<profile.length-1;j++) {
      m.quad(point(a,profile[j]),point(a,profile[j+1]),point(b,profile[j+1]),point(b,profile[j]),color);
    }
  }
}

// Visible masonry surrounds and a recessed opening, built on arbitrary outside faces.
function arch(m,x,y,z,width,height,depth,angle,pointed,stone,shade) {
  const c=Math.cos(angle),s=Math.sin(angle);
  const p=(u,v,d)=>[x+c*u+s*d,y+v,z-s*u+c*d];
  const profile=pointed?[[.5,0],[.5,.48],[.475,.65],[.38,.79],[.19,.91],[0,1]] :
    [[.5,0],[.5,.56],[.46,.73],[.354,.87],[.19,.965],[0,1]];
  const path=profile.concat(profile.slice(0,-1).reverse().map(([u,v])=>[-u,v]));
  const border=width*.075;
  const shell=(u,v)=>p(u*(width+border*2),v*(height+border),depth);
  for (let i=0;i<path.length-1;i++) {
    const [u,v]=path[i],[uu,vv]=path[i+1];
    m.triangle(p(0,0,0),p(u*width,v*height,0),p(uu*width,vv*height,0),shade);
    const a=p(u*width,v*height,depth),b=p(uu*width,vv*height,depth);
    m.quad(a,shell(u,v),shell(uu,vv),b,stone);
    m.quad(a,b,p(uu*width,vv*height,0),p(u*width,v*height,0),shade);
  }
}

const frenchDome=[[0,1],[.18,1],[.41,.91],[.62,.75],[.82,.49],[.97,.17],[1,.075]];
const bulb=[[0,.72],[.11,.90],[.28,1],[.44,.96],[.61,.80],[.80,.50],[.94,.21],[1,.07]];

export function buildSacreCoeur(m) {
  const ivory='#efe8d8', limestone='#dbd4c3', ash='#b1ab9d', glass='#6c6e67';
  const roof='#bab9af', roofLight='#d4d2c6', patina='#7b8f86';
  m.box([0,.075,-.09],[2.95,.15,2.10],ash);
  for (let i=0;i<4;i++) m.box([0,.037+i*.052,1.27-i*.145],[2.76,.074,.28],i%2?limestone:ivory);
  m.box([0,.67,-.23],[2.19,1.12,1.49],limestone);
  m.box([0,.91,-.09],[1.13,1.42,1.68],ivory);
  m.cylinder([0,.64,-.71],.99,.66,.64,limestone,16);
  const dome=(x,z,base,r,drum,crown)=>{
    m.cylinder([x,base+drum/2,z],drum,r*.95,r*.92,ivory,16);
    m.cylinder([x,base+.045,z],.09,r*1.03,r*1.05,limestone,16);
    for(let i=0;i<10;i++){
      const a=TAU*i/10;
      arch(m,x+r*.93*Math.sin(a),base+drum*.18,z+r*.93*Math.cos(a),r*.22,drum*.57,.012,a,false,limestone,glass);
    }
    m.cylinder([x,base+drum,z],.07,r*1.03,r*.98,ivory,20);
    lathe(m,x,z,base+drum+.02,r,crown,frenchDome,roofLight);
    // Thin stone joints follow the dome meridians.
    for(let i=0;i<8;i++) {
      const a=TAU*i/8;
      const point=([h,w])=>[x+r*w*Math.cos(a),base+drum+.02+crown*h,z+r*w*Math.sin(a)];
      for(let j=0;j<frenchDome.length-1;j++) m.beam(point(frenchDome[j]),point(frenchDome[j+1]),r*.012,roof,5);
    }
    const crest=base+drum+crown+.02;
    m.cylinder([x,crest+.065,z],.13,r*.13,r*.09,ivory,10);
    m.beam([x,crest+.12,z],[x,crest+.25,z],r*.024,ash,6);
    m.beam([x-.041,crest+.205,z],[x+.041,crest+.205,z],r*.022,ash,6);
  };
  for (const side of [-1,1]) {
    dome(side*.89,.01,1.08,.40,.52,.51);
    dome(side*.66,-.59,1.05,.31,.38,.39);
    arch(m,side*1.10,.40,.08,.30,.57,.014,side*Math.PI/2,false,ivory,glass);
  }
  dome(0,-.26,1.46,.65,.66,.82);
  // The square campanile rises behind the cluster of domes.
  m.box([.54,1.14,-.78],[.36,2.02,.38],limestone);
  m.box([.54,2.23,-.78],[.46,.27,.48],ivory);
  arch(m,.54,2.14,-.526,.11,.17,.009,0,false,limestone,glass);
  lathe(m,.54,-.78,2.36,.29,.38,[[0,1],[.46,.71],[1,.07]],roof,4);
  m.box([0,.76,.61],[1.88,.94,.43],limestone);
  m.box([0,.69,.838],[2.02,.94,.25],ivory);
  for (const x of [-.62,0,.62]) arch(m,x,.21,.967,.45,.78,.038,0,false,limestone,glass);
  m.box([0,1.19,.82],[2.13,.10,.47],ivory);
  for (const x of [-.94,.94]) {
    m.box([x,1.29,.82],[.22,.14,.22],ash);
    m.ellipsoid([x,1.43,.82],[.095,.075,.14],patina,8,4);
    m.beam([x,1.45,.87],[x,1.55,.94],.044,patina,6);
    m.ellipsoid([x,1.55,.94],[.058,.045,.065],patina,7,4);
    m.ellipsoid([x,1.55,.78],[.042,.09,.04],patina,7,4);
  }
  m.box([0,1.45,.63],[.91,.47,.16],ivory);
  m.triangle([-.49,1.67,.72],[.49,1.67,.72],[0,1.99,.72],limestone);
  for(const x of [-.25,0,.25]) arch(m,x,1.34,.716,.14,.25,.016,0,false,ash,glass);
}

export function buildTajMahal(m) {
  const plaza='#c7b5a5', marble='#faf3e5', trim='#d8cfc0', shadow='#8b847f', dark='#6f6c68';
  const gild='#99886c', garden='#b9c0ac';
  m.box([0,.045,.07],[3.85,.09,2.48],garden);
  m.box([0,.105,-.32],[3.53,.13,1.67],plaza);
  m.box([0,.18,-.32],[3.55,.09,1.69],marble);
  m.box([0,.102,.93],[.49,.04,.8],trim);
  m.box([0,.128,.93],[.35,.018,.78],'#91b6b2');
  m.box([0,.14,.86],[.025,.01,.40],'#d3dfd5');
  for(const x of [-.49,.49])for(const z of [.67,1.02]) {
    m.cylinder([x,.22,z],.2,.045,.03,shadow,7);
    m.ellipsoid([x,.31,z],[.071,.17,.072],'#829383',8,5);
  }
  // The tomb's chamfered corners join four matching pishtaq facades.
  const zc=-.32;
  m.cylinder([0,.85,zc],1.29,1.025,1.025,marble,8);
  for(let i=0;i<4;i++){
    const a=i*Math.PI/2,c=Math.cos(a),s=Math.sin(a);
    const point=(u,v,d)=>[u*c+d*s,v,zc-u*s+d*c];
    m.box(point(0,.92,.91),i%2?[.20,1.39,.77]:[.77,1.39,.20],trim);
    m.box(point(0,.92,1.026),i%2?[.048,1.36,.71]:[.71,1.36,.048],marble);
    const [px,,pz]=point(0,0,1.053);
    arch(m,px,.275,pz,.54,1.11,.012,a,true,trim,shadow);
    const [dx,,dz]=point(0,0,1.071);
    arch(m,dx,.28,dz,.255,.58,.008,a,true,trim,dark);
    for(const side of [-1,1])for(const y of [.3,.85]){
      const [x,,z]=point(side*.57,0,.80);
      arch(m,x,y,z,.19,.39,.015,a,true,trim,shadow);
    }
  }
  m.cylinder([0,1.58,zc],.29,.59,.57,marble,20);
  m.cylinder([0,1.73,zc],.075,.61,.60,trim,20);
  lathe(m,0,zc,1.71,.68,.94,bulb,marble,24);
  const top=2.65;
  m.cylinder([0,top+.08,zc],.18,.048,.019,gild,10);
  m.ellipsoid([0,top+.18,zc],[.047,.046,.047],gild,8,4);
  m.beam([0,top+.19,zc],[0,top+.30,zc],.011,gild,6);
  function kiosk(x,z,y,r) {
    m.cylinder([x,y,z],.065,r,r,trim,12);
    for(let i=0;i<6;i++) {
      const a=i*TAU/6;
      m.cylinder([x+r*.71*Math.cos(a),y+r*.52,z+r*.71*Math.sin(a)],r*.98,r*.093,r*.093,marble,8);
    }
    lathe(m,x,z,y+r,r*1.04,r,bulb,marble,14);
    m.beam([x,y+r*1.98,z],[x,y+r*2.40,z],r*.058,gild,6);
  }
  for(const x of [-1,1])for(const z of [-1,1]){
    kiosk(x*.65,zc+z*.58,1.49,.23);
    const px=x*1.56,pz=zc+z*.72;
    m.cylinder([px,.27,pz],.13,.15,.13,trim,12);
    m.cylinder([px,1.19,pz],1.77,.118,.073,marble,14);
    for (const [y,r] of [[.91,.145],[1.46,.125],[2.02,.119]])m.cylinder([px,y,pz],.064,r*.89,r,trim,12);
    kiosk(px,pz,2.05,.125);
  }
}

const timber='#665044', woodLight='#907663', white='#e9e1d0', tile='#6d7471', edge='#4e5957';
function eavedRoof(m,y,width,depth,rise) {
  // Concentric hip-roof courses widen towards the eaves. End corners lift up.
  const rows=[[0,1,1],[.08,.91,.84],[.32,.72,.59],[.63,.57,.30],[1,.46,.028]];
  const points=([h,w,d])=>[[-1,-1],[0,-1],[1,-1],[1,0],[1,1],[0,1],[-1,1],[-1,0]].map(([x,z])=>
    [x*w*width,y+rise*h+Math.abs(x*z)*.095*(1-h),z*d*depth]);
  const courses=rows.map(points);
  for(let j=0;j<courses.length-1;j++)for(let k=0;k<8;k++) {
    const n=(k+1)%8;
    m.quad(courses[j][k],courses[j][n],courses[j+1][n],courses[j+1][k],tile);
    if(j===0)m.beam(courses[0][k],courses[0][n],.043,edge,6);
  }
  for(const k of [0,2,4,6])for(let j=0;j<courses.length-1;j++)m.beam(courses[j][k],courses[j+1][k],.029,edge,6);
  const top=y+rise;
  m.beam([-width*.49,top,0],[width*.49,top,0],.052,edge,8);
  m.quad(...[[-width*.46,top,-depth*.028],[width*.46,top,-depth*.028],[width*.46,top,depth*.028],[-width*.46,top,depth*.028]],tile);
}

export function buildNara(m) {
  const bronze='#aa9876', stone='#b7b0a1';
  m.box([0,.055,0],[4.1,.11,1.97],stone);
  m.box([0,.125,0],[3.79,.10,1.84],woodLight);
  m.box([0,.60,0],[3.47,.87,1.57],white);
  for(const z of [-.805,.805]){
    for(const x of [-1.58,-1.06,-.53,0,.53,1.06,1.58]){
      m.box([x,.59,z],[.115,.94,.12],timber);
    }
    for(const y of [.27,.64,.89])m.box([0,y,z],[3.48,.071,.092],timber);
    for(const x of [-1.33,-.80,.80,1.33])m.box([x,.49,z],[.34,.21,.10],woodLight);
  }
  for(const x of [-1.75,1.75])for (const z of [-.62,0,.62])m.box([x,.60,z],[.08,.89,.102],timber);
  m.box([0,.99,0],[3.76,.19,1.74],timber);
  for(const z of [-.90,.90])for(let i=-8;i<=8;i++)m.box([i*.205,.997,z],[.093,.09,.125],woodLight);
  eavedRoof(m,1.065,2.09,1.06,.52);
  m.box([0,1.58,0],[2.76,.55,1.14],white);
  for(const z of [-.58,.58]){
    for(let i=-5;i<=5;i++)m.box([i*.25,1.58,z],[.075,.54,.077],timber);
    m.box([0,1.74,z],[2.80,.079,.09],timber);
  }
  m.box([0,1.86,0],[3.01,.125,1.30],timber);
  eavedRoof(m,1.96,1.79,.86,.65);
  for(const sign of [-1,1]) {
    const x=sign*.827;
    m.triangle([x,2.62,.041],[x+sign*.205,2.62,.041],[x+sign*.25,2.90,.041],bronze);
    m.triangle([x,2.62,-.041],[x+sign*.205,2.62,-.041],[x+sign*.25,2.90,-.041],bronze);
    m.beam([x,2.63,0],[x+sign*.23,2.80,0],.047,bronze,6);
  }
  // The central karahafu canopy has its own undulating front gable and roof.
  m.box([0,.59,.859],[.67,.82,.13],timber);
  for(const x of [-.17,.17])m.box([x,.56,.934],[.265,.65,.046],'#594b42');
  for(const x of [-.43,.43])m.cylinder([x,.69,1.05],1.05,.066,.059,timber,10);
  const outline=[[-.59,1.105],[-.46,1.13],[-.31,1.26],[-.14,1.42],[0,1.46],[.14,1.42],[.31,1.26],[.46,1.13],[.59,1.105]];
  for(let i=0;i<outline.length-1;i++) {
    const [x,y]=outline[i],[xx,yy]=outline[i+1];
    m.quad([x,1.07,1.18],[xx,1.07,1.18],[xx,yy,1.18],[x,y,1.18],timber);
    m.quad([x,y,1.2],[xx,yy,1.2],[xx,yy+.06,.68],[x,y+.06,.68],tile);
    m.beam([x,y,1.2],[xx,yy,1.2],.037,woodLight,7);
  }
  for(let i=0;i<3;i++)m.box([0,.02+i*.035,1.21-i*.083],[1.05,.04,.20],stone);
}
