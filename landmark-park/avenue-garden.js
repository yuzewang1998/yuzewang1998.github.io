// Model space uses y up and +z towards the entrance to the garden.
export function buildGarden(m) {
  const lawn='#a7a996', meadow='#bfc0b0', border='#c8c5bc', marble='#e1ddd4';
  const hedge='#858876', leaf='#697062', water='#8c9d9b';
  const slab=(x,z,w,d,base,top,tint)=>m.box([x,(base+top)/2,z],[w,top-base,d],tint);
  const step=(x,z,w,d,top)=>slab(x,z,w,d,0,top,marble);
  const pool=(x,z,w,d,level)=>{
    slab(x,z,w,d,level,level+.055,border);
    slab(x,z,w-.13,d-.13,level+.055,level+.08,marble);
    slab(x,z,w-.25,d-.25,level+.08,level+.086,water);
    for(let i=0;i<5;i++){
      const u=((i*37)%11)/11-.5, v=((i*19)%9)/9-.5;
      slab(x+u*w*.7,z+v*d*.7,Math.min(w*.25,.62),.028,level+.086,level+.090,'#b2beb9');
    }
  };
  const cypress=(x,z,base,h)=>{
    m.cylinder([x,base+.19*h,z],.38*h,.055*h,.042*h,'#706a62',7);
    m.ellipsoid([x,base+.59*h,z],[.16*h,.42*h,.16*h],leaf,8,4);
    m.ellipsoid([x-.012,base+.78*h,z],[.115*h,.31*h,.115*h],'#7e8778',8,4);
  };
  // Earth, outer stone band, lawn and the continuous promenade.
  slab(0,0,27,14.9,-.10,.045,'#928b80');
  slab(0,0,26.92,14.82,.045,.12,border);
  slab(0,0,26.72,14.62,.12,.17,meadow);
  slab(0,.1,25.72,13.76,.17,.21,'#d3cfc5');
  slab(0,-4.07,25.25,5.23,.21,1.06,'#b3ab9e');
  slab(0,-4.07,25.38,5.33,1.06,1.13,marble);
  slab(0,-4.1,25.12,5.04,1.13,1.19,lawn);
  // Each higher, rear exhibit sits on a continuous terrace. The lower four
  // share a promenade, leaving a clear sightline from the entry court.
  for(const x of [-9.25,-3.05,3.05,9.25]) {
    slab(x,-4.1,5.42,4.0,1.19,1.23,marble);
  }
  for(const x of [-9.75,-3.35,3.35,9.75]) {
    slab(x,2.8,5.9,4.3,.21,.261,lawn);
    slab(x,2.8,5.50,3.98,.261,.30,marble);
  }
  // A staircase down to the transverse canal at both ends and on its axis.
  for(const x of [-11.6,0,11.6]){
    const width=x===0?2.8:1.45;
    for(let i=0;i<6;i++)step(x,-.80-i*.135,width,.17,.30+(i+1)*.127);
  }
  for(const side of [-1,1]) {
    pool(side*6.1,-.08,9.55,.83,.21);
    for(const z of [-.87,.64]){
      slab(side*6.2,z,9.45,.12,.21,.43,hedge);
    }
    for(const x of [3.5,9.5]){
      slab(side*x,5.97,5.15,.99,.21,.27,lawn);
      slab(side*x,5.89,4.72,.29,.27,.43,hedge);
      // Bands of planting in the four matching entrance parterres.
      for(let k=-4;k<=4;k++){
        const fx=side*x+k*.49;
        m.ellipsoid([fx,.35,6.18],[.25,.10,.16],k%2?'#8a8d7d':'#aaa895',7,3);
        m.ellipsoid([fx+.04,.416,6.18],[.14,.045,.085],k%2?'#b7b69e':'#a39e93',6,3);
      }
    }
    for(const z of [-5.75,-3.4,-1.85,1.3,4.5,6.6]){
      cypress(side*12.94,z,.17,z===-5.75?1.57:1.08);
    }
    // Short runs of balustrade leave the three stair approaches open.
    for(const x of [3.5,8.4]){
      const bx=side*x;
      slab(bx,-1.48,3.75,.15,1.13,1.18,border);
      slab(bx,-1.48,3.78,.16,1.36,1.41,marble);
      for(let k=-3;k<=3;k++)slab(bx+k*.59,-1.48,.115,.12,1.18,1.36,border);
    }
    for(const x of [1.6,5.9,11.7]) cypress(side*x,-6.55,1.19,1.20);
    for(const x of [1.32,7.05]) cypress(side*x,5.9,.27,1.05);
  }
  pool(0,3.06,1.61,4.76,.21);
  // Fountain at the head of the long reflecting pool.
  m.cylinder([0,.317,1.27],.07,.39,.40,'#c7c7b9',20);
  m.cylinder([0,.38,1.27],.10,.29,.27,'#829693',16);
  m.cylinder([0,.485,1.27],.21,.043,.022,'#d8ddd6',8);
  for(const s of [-1,1]){
    m.beam([0,.52,1.27],[s*.19,.60,1.30],.026,'#cbd4cf',6);
    m.beam([s*.19,.60,1.30],[s*.34,.37,1.30],.018,'#b8c6c2',6);
  }
  // Entrance forecourt and lawn margins keep the park legible while orbiting.
  slab(0,6.13,2.15,1.65,.21,.232,marble);
  for(const side of [-1,1]) {
    for(const x of [2.3,7.0,11.65]) {
      const bx=side*x;
      slab(bx,6.75,.67,.29,.17,.28,border);
      slab(bx,6.75,.74,.32,.28,.325,'#998a77');
    }
  }
}
