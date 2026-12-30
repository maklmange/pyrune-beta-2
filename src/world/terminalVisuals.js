import { glow } from "./render.js";

const TAU = Math.PI * 2;
export function terminalBackground(ctx, room, cam, t) {
  const g = ctx.createLinearGradient(0,0,0,360);
  g.addColorStop(0,"#0c1118"); g.addColorStop(0.65,"#22303e"); g.addColorStop(1,"#16202c");
  ctx.fillStyle=g; ctx.fillRect(0,0,640,360);
  // أقواس بعيدة تتحرك ببطء
  for (let x=-((cam*0.18)%210)-210; x<850; x+=210) {
    ctx.strokeStyle="#293640"; ctx.lineWidth=13;
    ctx.beginPath(); ctx.moveTo(x,320); ctx.lineTo(x,115);
    ctx.quadraticCurveTo(x+105,-45,x+210,115); ctx.lineTo(x+210,320); ctx.stroke();
    ctx.fillStyle="#a47d48";
    ctx.globalAlpha=0.45; ctx.fillRect(x+85,100,37,3); ctx.globalAlpha=1;
    ctx.strokeStyle="#34414b"; ctx.lineWidth=3;
    ctx.beginPath(); ctx.moveTo(x,190); ctx.lineTo(x+210,190); ctx.stroke();
  }
  const shift=(cam*0.48)%180;
  for(let x=-shift-180;x<820;x+=180) {
    ctx.fillStyle="#18232c"; ctx.fillRect(x,118,13,202);
    ctx.fillStyle="#34414a"; ctx.fillRect(x+2,118,2,202);
    ctx.strokeStyle="#293641"; ctx.lineWidth=5;
    ctx.beginPath(); ctx.moveTo(x,30); ctx.bezierCurveTo(x+45,80,x+95,85,x+180,35); ctx.stroke();
    const ly=72+Math.sin(t*0.7+x)*1.5;
    glow(ctx,x+70,ly,90,"#dba458",0.18);
    ctx.fillStyle="#e2ae64"; ctx.beginPath(); ctx.ellipse(x+70,ly,3,6,0,0,TAU); ctx.fill();
    ctx.strokeStyle="#63503a"; ctx.lineWidth=1; ctx.stroke();
  }
  if(room.corruption) {
    for(let i=0;i<8;i++) {
      const x=((i*137+48-cam*0.4)%720+720)%720-40;
      const y=110+(i*37%110);
      ctx.fillStyle="rgba(168,65,133,0.38)";
      ctx.fillRect(x,y,3+i%4,2);
    }
  }
  if(room.code==="R04" || room.code==="R05") {
    // قاعة الكشف أوسع بصريًا من ممرات البداية.
    for(let x=-((cam*0.28)%310)-310;x<950;x+=310) {
      ctx.strokeStyle="#3c4850"; ctx.lineWidth=9;
      ctx.beginPath(); ctx.moveTo(x,300); ctx.lineTo(x,108);
      ctx.bezierCurveTo(x+12,28,x+90,12,x+155,12);
      ctx.bezierCurveTo(x+220,12,x+298,28,x+310,108);
      ctx.lineTo(x+310,300); ctx.stroke();
      const light=ctx.createLinearGradient(x+80,45,x+150,270);
      light.addColorStop(0,"rgba(229,172,94,0.18)");
      light.addColorStop(1,"rgba(229,172,94,0)");
      ctx.fillStyle=light; ctx.beginPath(); ctx.moveTo(x+70,45);
      ctx.lineTo(x+94,45); ctx.lineTo(x+200,270); ctx.lineTo(x+75,270); ctx.fill();
    }
  }
  if(room.code==="R06" || room.code==="R12") {
    ctx.strokeStyle="#35434b"; ctx.lineWidth=room.code==="R12" ? 7 : 4;
    for(let i=0;i<3;i++) {
      const y=125+i*16;
      ctx.beginPath(); ctx.moveTo(0,y); ctx.lineTo(640,y); ctx.stroke();
    }
  }
  for(let i=0;i<34;i++) {
    const x=((i*97.3+t*(2+i%3)-cam*0.7)%680+680)%680-20;
    const y=(i*47.1+Math.sin(t*0.5+i)*8)%290;
    ctx.fillStyle="rgba(231,190,124,0.28)"; ctx.fillRect(x,y,1.5,1.5);
  }
}

export function terminalDetails(ctx, room, cam, t) {
  for(const d of room.decor || []) {
    const x=d.x-cam, y=d.y ?? room.groundY;
    if(x < -150 || x > 790) continue;
    if(d.type==="capsule") {
      glow(ctx,x,y-82,85,"#dba458",0.25);
      ctx.fillStyle="#283742"; ctx.beginPath(); ctx.roundRect(x-31,y-112,62,110,20); ctx.fill();
      ctx.strokeStyle="#677078"; ctx.lineWidth=3; ctx.stroke();
      ctx.fillStyle="#101820"; ctx.beginPath(); ctx.roundRect(x-21,y-101,42,90,14); ctx.fill();
      ctx.fillStyle="#b28b56"; ctx.fillRect(x-27,y-16,54,4);
    } else if(d.type==="lamp") {
      const ly=55+Math.sin(t*0.8+d.x)*2;
      ctx.strokeStyle="#36434b"; ctx.lineWidth=2;
      ctx.beginPath(); ctx.moveTo(x,0); ctx.lineTo(x,ly-7); ctx.stroke();
      glow(ctx,x,ly,95,"#e5a552",0.25);
      ctx.fillStyle="#e5ad64"; ctx.beginPath(); ctx.roundRect(x-4,ly-5,8,12,3); ctx.fill();
    } else if(d.type==="fracture") {
      ctx.strokeStyle="#a64e8d"; ctx.lineWidth=2;
      ctx.beginPath(); ctx.moveTo(x,y-45); ctx.lineTo(x-8,y-34); ctx.lineTo(x+3,y-23); ctx.lineTo(x-5,y-12); ctx.stroke();
      ctx.fillStyle="#aa548c";
      for(let i=0;i<6;i++) ctx.fillRect(x+Math.sin(i*9+t)*9,y-12-i*6,2,2);
    }
  }
}

export function terminalForeground(ctx, cam, t) {
  const off=((cam*0.85)%440+440)%440;
  ctx.save(); ctx.globalAlpha=0.55; ctx.strokeStyle="#101820"; ctx.lineWidth=5;
  for(let x=-off-440;x<1080;x+=440) {
    ctx.beginPath(); ctx.moveTo(x,0); ctx.quadraticCurveTo(x+85,32,x+150,0); ctx.stroke();
  }
  ctx.restore();
}
