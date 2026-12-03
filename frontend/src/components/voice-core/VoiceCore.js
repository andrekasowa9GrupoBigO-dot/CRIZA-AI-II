import { VoiceStates, voiceStore } from '../../stores/voice/voiceStore.js';
import { voiceEngine } from '../../services/voice/voiceEngine.js';

export function renderVoiceCore(rootElement) {
  rootElement.innerHTML = `
    <section class="voice-hud" data-state="IDLE">
      <canvas class="voice-canvas" aria-label="Núcleo holográfico CRIZA"></canvas>
    </section>`;

  const canvas = rootElement.querySelector('.voice-canvas');
  const hud = rootElement.querySelector('.voice-hud');
  const ctx = canvas.getContext('2d');
  let width = 0, height = 0, frame = 0, currentState = VoiceStates.IDLE;
  let stars = [], particles = [], observer;

  const factors = {
    IDLE:{speed:.12,amp:.06,color:'#20B8A6'},WAKE_DETECTED:{speed:.32,amp:.10,color:'#64FFDA'},
    LISTENING:{speed:.48,amp:.18,color:'#20B8A6'},THINKING:{speed:.92,amp:.12,color:'#86EAF0'},
    SPEAKING:{speed:.68,amp:.22,color:'#64FFDA'},SLEEPING:{speed:.04,amp:.025,color:'#607D86'},ERROR:{speed:.38,amp:.28,color:'#E05263'}
  };

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = Math.max(1, rect.width); height = Math.max(1, rect.height);
    canvas.width = Math.round(width*dpr); canvas.height = Math.round(height*dpr);
    ctx.setTransform(dpr,0,0,dpr,0,0);
    stars = Array.from({length:48},()=>({x:Math.random()*width,y:Math.random()*height,r:Math.random()*.9+.15,a:Math.random()*.28+.08,p:Math.random()*6.28}));
    particles = Array.from({length:8},(_,i)=>({angle:(i/8)*Math.PI*2,radius:Math.random()*12+4,speed:.003+Math.random()*.004,p:Math.random()*6.28}));
  }

  function draw(time) {
    ctx.clearRect(0,0,width,height);
    const cx=width/2, cy=height/2;
    const factor=factors[currentState]||factors.IDLE;
    const pulse=1+Math.sin(time*.003*factor.speed)*.018;
    const audioLevel=voiceStore.getState().audioLevel||0;
    const radius=Math.max(120,Math.min(200,Math.min(width*.29,height*.34)*(pulse+(audioLevel*.105))));

    stars.forEach((star)=>{const twinkle=.6+.4*Math.sin(time*.001+star.p);ctx.globalAlpha=star.a*twinkle;ctx.fillStyle='#BEEDE8';ctx.beginPath();ctx.arc(star.x,star.y,star.r,0,Math.PI*2);ctx.fill()});
    ctx.globalAlpha=1;

    ctx.save();ctx.translate(cx,cy);

    for(let ring=0;ring<3;ring++){
      const ringRadius=radius*(1.18+ring*.16);
      ctx.save();ctx.rotate(time*.00012*factor.speed*(ring%2?-1:1)*(ring+1));ctx.setLineDash(ring%2?[ring*5+4,10+ring*3]:[18,7,3,7]);ctx.lineWidth=ring===0?2.2:1;
      ctx.strokeStyle=ring===0?'rgba(100,255,218,.68)':`rgba(32,184,166,${.42-ring*.055})`;
      ctx.beginPath();ctx.arc(0,0,ringRadius,ring*.48,ring*.48+Math.PI*(1.18+(ring%3)*.38));ctx.stroke();ctx.restore();

      for(let mark=0;mark<12;mark+=3){const angle=time*.00008*factor.speed*(ring%2?-1:1)+mark*Math.PI/6+ring*.32;const x=Math.cos(angle)*ringRadius,y=Math.sin(angle)*ringRadius;
        ctx.fillStyle=factor.color;ctx.shadowBlur=10;ctx.shadowColor=factor.color;ctx.beginPath();ctx.arc(x,y,ring===0?2.8:1.5,0,Math.PI*2);ctx.fill();ctx.shadowBlur=0}
    }

    ctx.setLineDash([]);

    const halo=ctx.createRadialGradient(-radius*.18,-radius*.22,radius*.08,0,0,radius*1.45);
    halo.addColorStop(0,'rgba(238,255,252,.98)');halo.addColorStop(.06,'#64FFDA');halo.addColorStop(.23,'rgba(32,184,166,.92)');halo.addColorStop(.48,'rgba(17,89,96,.78)');halo.addColorStop(.72,'rgba(11,25,38,.96)');halo.addColorStop(1,'rgba(7,13,20,.1)');
    ctx.fillStyle=halo;ctx.beginPath();ctx.arc(0,0,radius,0,Math.PI*2);ctx.fill();

    ctx.save();ctx.beginPath();ctx.arc(0,0,radius*.82,0,Math.PI*2);ctx.clip();
    for(let line=0;line<4;line++){
      ctx.beginPath();const offset=(line-1.5)*radius*.2;
      for(let y=-radius*.9;y<=radius*.9;y+=4){const x=offset+Math.sin(y*.022+time*.002*(line%2?1:-1)+line)*radius*.18*(.5+factor.amp*2);if(y===-radius*.9)ctx.moveTo(x,y);else ctx.lineTo(x,y)}
      ctx.strokeStyle=line%3===0?'rgba(180,255,244,.62)':'rgba(32,184,166,.38)';ctx.lineWidth=line%3===0?1.2:.7;ctx.stroke();
    }
    ctx.restore();

    const core=ctx.createRadialGradient(-radius*.16,-radius*.18,radius*.01,0,0,radius*.32);
    core.addColorStop(0,'#FFFFFF');core.addColorStop(.12,'#CFFFF7');core.addColorStop(.48,'#64FFDA');core.addColorStop(.72,'#20B8A6');core.addColorStop(1,'rgba(11,25,38,.1)');
    ctx.fillStyle=core;ctx.shadowBlur=28;ctx.shadowColor='#64FFDA';ctx.beginPath();ctx.arc(0,0,radius*.28,0,Math.PI*2);ctx.fill();ctx.shadowBlur=0;

    particles.forEach((orbit,index)=>{const angle=orbit.angle+time*orbit.speed*(index%2?-1:1);const x=Math.cos(angle)*(radius*.72+orbit.radius);const y=Math.sin(angle)*(radius*.72+orbit.radius)*.58;ctx.fillStyle=factor.color;ctx.beginPath();ctx.arc(x,y,index%4===0?2.4:1.2,0,Math.PI*2);ctx.fill()});
    ctx.restore();

    frame=requestAnimationFrame(draw);
  }

  const updateVoice = (state) => {
    currentState = state.status;
    hud.dataset.state = currentState;
  };

  canvas.addEventListener('click', () => {
    const status = voiceStore.getState().status;
    if (status === VoiceStates.SPEAKING) voiceEngine.interruptAndListen();
    else if ([VoiceStates.LISTENING, VoiceStates.WAKE_DETECTED].includes(status)) voiceEngine.stopListening();
    else voiceEngine.startListening();
  });

  const unsubscribeVoice = voiceStore.subscribe(updateVoice);
  updateVoice(voiceStore.getState());
  resize();
  observer = new ResizeObserver(resize);
  observer.observe(canvas);
  frame = requestAnimationFrame(draw);

  return () => {
    cancelAnimationFrame(frame);
    unsubscribeVoice();
    observer?.disconnect();
  };
}
