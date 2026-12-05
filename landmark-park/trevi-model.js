// The Trevi facade faces the pool along local +Z. Coordinates are in diorama units.
export function buildTrevi(m) {
  const wall = '#ccc2b3', stone = '#ded8ca', light = '#ebe7dc', trim = '#b2a391';
  const niche = '#706c67', glass = '#697572', roof = '#a3998d', marble = '#efebe1';
  const box = (x,y,z,w,h,d,col) => m.box([x,y,z],[w,h,d],col);
  const oval = (x,y,z,rx,ry,rz,col,n=10) => m.ellipsoid([x,y,z],[rx,ry,rz],col,n,6);
  const column = (x,y,z,h,r0,r1,col,n=12) => m.cylinder([x,y,z],h,r0,r1,col,n);
  const quad = (a,b,c,d,col) => {m.triangle(a,b,c,col); m.triangle(a,c,d,col);};

  // A terracotta border around the featured exhibit can be seen from either side of the park.
  function plinthEdge(inset, y) {
    const x=2.38-inset, z=1.51-inset, corner=.28;
    return [[-x+corner,-z],[x-corner,-z],[x,-z+corner],[x,z-corner],
      [x-corner,z],[-x+corner,z],[-x,z-corner],[-x,-z+corner]].map(([u,v])=>[u,y,v]);
  }
  const foot=plinthEdge(0,.005), edge=plinthEdge(0,.061), inlay=plinthEdge(.16,.061);
  for(let i=0;i<edge.length;i++) {
    const j=(i+1)%edge.length;
    quad(foot[i],foot[j],edge[j],edge[i],'#773e32');
    quad(edge[i],edge[j],inlay[j],inlay[i],'#9b4c3d');
    m.triangle([0,.061,0],inlay[i],inlay[j],'#e2d9c9');
  }

  // Scalloped travertine coping. The pool is a shallow solid with a continuous water surface.
  const rim = angle => {
    const swell = 1 + .025*Math.cos(6*angle);
    return [2.08*swell*Math.cos(angle), .29+.95*swell*Math.sin(angle)];
  };
  for (let k=0;k<52;k++) {
    const [x,z] = rim(2*Math.PI*k/52), [xx,zz] = rim(2*Math.PI*(k+1)/52);
    const iz=.29+(z-.29)*.94, jz=.29+(zz-.29)*.94;
    const a=[x,.127,z], b=[xx,.127,zz], c=[xx*.965,.127,jz], d=[x*.965,.127,iz];
    quad(a,d,c,b,k%5===0 ? '#d4cbbc' : stone);
    quad([x,.015,z],a,b,[xx,.015,zz],trim);
    quad(d,[x*.965,.092,iz],[xx*.965,.092,jz],c,'#a2b2a9');
    m.triangle([0,.092,.29],[xx*.965,.092,jz],[x*.965,.092,iz],'#8ca9a4');
  }
  function ripple(cx,cz,rx,rz,start,end,col,width) {
    for (let i=0;i<14;i++) {
      const p=start+(end-start)*i/14,q=start+(end-start)*(i+1)/14;
      const point=(t,f)=>[cx+rx*f*Math.cos(t),.096,cz+rz*f*Math.sin(t)];
      quad(point(p,1),point(p,1-width),point(q,1-width),point(q,1),col);
    }
  }
  ripple(0,.57,1.30,.53,.12,2.79,'#c8d5cb',.039);
  ripple(.18,.51,1.58,.57,-.03,1.11,'#809b99',.045);
  ripple(-.58,.28,1.15,.60,.85,2.82,'#becdc4',.04);
  ripple(.55,.58,.36,.19,.22,2.53,'#d6dfd4',.077);

  const front=-.29;
  box(0,.85,-.77,3.66,1.60,.85,wall);
  box(0,.27,-.73,3.80,.22,1.0,trim);
  box(0,.39,-.73,3.80,.09,1.02,stone);
  for (const x of [-1.28,1.28]) {
    box(x,1.48,-.72,1.08,.06,.91,stone);
    box(x,1.70,-.72,1.11,.12,.97,stone);
    box(x,1.80,-.74,1.04,.14,.88,wall);
    box(x,1.89,-.74,1.13,.06,.98,light);
    box(x,1.93,-.75,1.00,.022,.81,roof);
  }
  function windowBay(x,y) {
    box(x,y,-.305,.187,.29,.10,trim);
    box(x,y,front+.049,.135,.238,.026,glass);
    box(x,y,front+.066,.016,.233,.016,stone);
    box(x,y-.162,front+.029,.224,.041,.14,light);
    const a=[x-.119,y+.157,front+.081],b=[x+.119,y+.157,front+.081];
    m.triangle(a,b,[x,y+.222,front+.081],stone);
  }
  for (const side of [-1,1]) {
    for (const ax of [.98,1.32,1.64]) {
      windowBay(ax*side,.64); windowBay(ax*side,1.27);
    }
    for (const ax of [1.14,1.48,1.79]) {
      const x=ax*side;
      box(x,.93,front+.025,.066,1.05,.116,stone);
      box(x,1.46,front+.032,.102,.055,.15,light);
    }
    for (const ax of [1.05,1.34,1.60]) box(ax*side,1.806,front-.043,.080,.077,.052,niche);
    // Continue the architecture around the sides and back of the palace.
    for (const z of [-.65,-.98]) for (const y of [.65,1.27]) {
      box(side*1.84,y,z,.03,.22,.14,glass);
      box(side*1.85,y-.13,z,.06,.036,.19,stone);
    }
  }
  for(const x of [-1.55,-1.11,-.67,-.23,.23,.67,1.11,1.55]) {
    for(const y of [.67,1.28]) box(x,y,-1.203,.135,.23,.035,glass);
  }
  box(0,1.67,-1.159,3.68,.07,.12,stone);

  // The arch is hollow in front of the recessed wall, with individual wedge stones.
  const spring=1.23,r=.335,face=-.10;
  box(0,1.12,-.28,.89,1.52,.25,niche);
  box(0,1.60,-.56,1.61,.63,.72,wall);
  box(0,.83,front+.085,1.57,.88,.12,wall);
  box(0,.92,-.095,.68,.84,.04,niche);
  // Fill the rectangular spandrels above the curved opening.
  for (let i=0;i<15;i++) {
    const t=Math.PI*i/15,u=Math.PI*(i+1)/15;
    const x=r*Math.cos(t),xx=r*Math.cos(u),y=spring+r*Math.sin(t),yy=spring+r*Math.sin(u);
    quad([xx,yy,face],[x,y,face],[x,1.82,face],[xx,1.82,face],wall);
    const v=(a,radius,z)=>[radius*Math.cos(a),spring+radius*Math.sin(a),z];
    const ci=i===7 ? light : (i%2 ? stone : '#d5cabb');
    quad(v(t,r,face+.051),v(t,r+.058,face+.051),v(u,r+.058,face+.051),v(u,r,face+.051),ci);
    quad(v(t,r,face-.10),v(t,r,face+.051),v(u,r,face+.051),v(u,r,face-.10),trim);
  }
  for(const side of [-1,1]){
    const x=side*.679;
    box(side*.507,1.085,-.157,.347,1.36,.175,wall);
    box(side*.334,.895,face+.029,.063,.68,.102,stone);
    box(side*.34,1.23,face+.035,.13,.065,.13,light);
    for(const c of [x,side*.407]){
      box(c,.48,-.031,.154,.128,.16,stone);
      column(c,1.10,-.031,1.12,.071,.058,light,14);
      column(c,1.651,-.031,.073,.07,.091,stone);
      box(c,1.71,-.031,.171,.061,.171,light);
    }
  }
  box(0,1.81,-.37,1.63,.13,.76,stone);
  box(0,1.90,-.37,1.74,.065,.84,light);
  box(0,2.035,-.47,1.49,.22,.62,wall);
  box(0,2.035,-.134,.74,.145,.05,stone);
  box(0,2.17,-.47,1.60,.065,.72,light);
  for(const side of [-1,1]) {
    box(.57*side,2.24,-.46,.24,.10,.37,stone);
    m.beam([.47*side,2.23,-.21],[.18*side,2.47,-.21],.058,stone);
  }
  oval(0,2.40,-.30,.16,.209,.105,light);
  oval(0,2.41,-.20,.095,.126,.030,trim);
  column(0,2.595,-.30,.072,.095,.057,stone,8);
  oval(0,2.65,-.30,.045,.045,.04,light,8);

  // Large staggered facets and pale-green cascades frame Oceanus and his horses.
  for(const [x,y,z,sx,sy,sz,c] of [
    [-1.20,.20,-.03,.58,.18,.30,trim],[-.88,.23,.15,.55,.22,.35,stone],
    [-.57,.31,.14,.44,.28,.31,'#b8ac9b'],[-.27,.25,.24,.50,.18,.34,light],
    [0,.31,.10,.43,.27,.39,stone],[.42,.30,.17,.42,.22,.31,trim],
    [.78,.25,.15,.46,.22,.32,stone],[1.19,.19,.02,.54,.17,.34,'#cec3b1'],
    [-.99,.14,.46,.30,.12,.17,light],[.77,.14,.48,.38,.12,.19,light],
    [-.26,.146,.54,.46,.12,.17,'#ad9d8e'],[.13,.152,.54,.39,.10,.17,trim]
  ]) oval(x,y,z,sx,sy,sz,c,8);
  for(const [x,w,z,h] of [[-.66,.17,.43,.23],[.02,.40,.59,.27],[.59,.16,.40,.25]]) {
    quad([x-w,.103,z+.14],[x+w,.103,z+.14],[x+w*.73,h,z],[x-w*.73,h,z],'#a6beb7');
    quad([x-w*.40,.103,z+.146],[x-w*.14,.103,z+.146],[x-w*.11,h,z+.005],[x-w*.32,h,z+.005],'#dce3d9');
  }

  oval(0,.69,.091,.100,.184,.075,marble);
  oval(.018,.925,.095,.073,.085,.062,marble);
  m.beam([-.044,.58,.100],[-.094,.417,.15],.040,marble);
  m.beam([.045,.59,.094],[.081,.421,.064],.042,marble);
  m.beam([-.061,.79,.095],[-.176,.709,.137],.030,marble);
  m.beam([.057,.787,.10],[.158,.835,.11],.03,marble);
  function horse(x,sign) {
    oval(x,.41,.263,.165,.083,.080,marble);
    m.beam([x+sign*.077,.42,.265],[x+sign*.144,.61,.255],.054,marble);
    oval(x+sign*.151,.606,.283,.081,.062,.064,marble);
    for (const dx of [-.085,.075]) m.beam([x+dx,.384,.27],[x+dx-.041,.274,.34],.023,marble);
  }
  horse(-.56,-1); horse(.53,1);
}
