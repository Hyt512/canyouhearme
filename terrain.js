const terrains = [
  {color:'#c9a6ff', rgb:'177,122,255', mode:0},
  {color:'#81ecd7', rgb:'69,209,184', mode:1},
  {color:'#ffd197', rgb:'236,153,95', mode:2},
  {color:'#f1a9db', rgb:'222,112,193', mode:3}
];

function drawTerrain(ctx, w, h, index, time = 0, energy = 0, beat = 0) {
  const {rgb,mode} = terrains[index];
  const {sin,cos,exp,PI} = Math;
  ctx.clearRect(0,0,w,h);
  const sky = ctx.createRadialGradient(w*.53,h*.53,0,w*.52,h*.49,w*.72);
  sky.addColorStop(0,`rgba(${rgb},.29)`);
  sky.addColorStop(.56,'#1d122c');
  sky.addColorStop(1,'#100919');
  ctx.fillStyle=sky;
  ctx.fillRect(0,0,w,h);
  for(let i=0;i<150;i++){
    const x=((i*109.81)%997)/997*w;
    const y=((i*i*17.67)%673)/673*h;
    ctx.fillStyle=`rgba(${rgb},${.1+(i%9)/27})`;
    ctx.fillRect(x,y,i%13===0?1.7:.8,i%13===0?1.7:.8);
  }
  const lines=w<100?29:88;
  const points=w<100?80:205;
  for(let j=0;j<lines;j++){
    const depth=j/(lines-1);
    const perspective=.47+depth*.73;
    const horizon=h*(.44+depth*.52);
    ctx.beginPath();
    for(let i=0;i<=points;i++){
      const u=(i/points-.5)*3.35;
      const center=(mode-1.5)*.075;
      const ripple=sin((u*u*.54+depth*1.65)*11-time*.8+mode*.6);
      const left=exp(-((u+.74+depth*.39+center)**2)*4.5);
      const right=exp(-((u-.84+depth*.53-center)**2)*5.1);
      const spine=sin(u*5.4+depth*5.8+mode)*.15+sin(u*12-depth*9+time*.62)*.052;
      const hill=(left*(.73+.25*cos(depth*8))+right*(.62+.37*sin(depth*5.2+.6)))*(1+spine);
      let shape=hill;
      if(mode===1)shape=.42*exp(-u*u*.68)*(1+sin(u*5.5-depth*8+time*.52)*.8)+.25*left;
      if(mode===2)shape=(.75*left+.9*right)*(.55+.45*cos(u*8.6+depth*11)**2);
      if(mode===3)shape=.38*exp(-u*u*.55)*(1+cos((u*u+depth*depth*.7)*7.2-time*.34));
      const pulse=(.04+energy*.1+beat*.055)*ripple*exp(-u*u*.43);
      const x=w*(.5+u*.5*perspective);
      const y=horizon-h*(shape*.51+pulse+spine*.17)*(.79+depth*.5);
      if(i===0)ctx.moveTo(x,y);
      else ctx.lineTo(x,y);
    }
    const luminous=j%8===0;
    ctx.strokeStyle=`rgba(${rgb},${(luminous?.45:.205)+depth*(luminous?.3:.29)})`;
    ctx.lineWidth=luminous?1.35:.65;
    if(luminous && w>100){ctx.shadowColor=terrains[index].color;ctx.shadowBlur=8;}
    ctx.stroke();
    ctx.shadowBlur=0;
  }
  if(w<100)return;
  ctx.strokeStyle=`rgba(${rgb},.17)`;
  ctx.setLineDash([1,6]);
  ctx.beginPath();
  ctx.moveTo(w*.5,h*.17);ctx.lineTo(w*.5,h*.9);
  ctx.moveTo(w*.06,h*.46);ctx.lineTo(w*.94,h*.46);
  ctx.stroke();
  ctx.setLineDash([]);
  for(let i=0;i<5;i++){
    const angle=i*2*PI/5+time*.07;
    const x=w*.5+cos(angle)*w*.27;
    const y=h*.44+sin(angle)*h*.16;
    ctx.fillStyle=terrains[index].color;
    ctx.fillRect(x,y,2,2);
  }
}
