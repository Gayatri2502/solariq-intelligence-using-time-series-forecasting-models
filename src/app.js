/* SolarIQ studio views: Overview, Production, Battery, Billing.
   Every number is read from the workbook: data/module-data.json (models, daily, replay)
   and data/studio-data.json (weather, demand, battery, inverter electricals, tariff). */
(function(){
const N=96, STEP_H=.25, cfg=data.config;
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const studio=$('studio'), tip=$('tip');
const S={view:'overview',t:56,playing:false,timer:null,inverter:'INV-01',energyMode:'daily',update:null,first:true};
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const clock=i=>i>=N?'24:00':String(Math.floor(i*15/60)).padStart(2,'0')+':'+String(i*15%60).padStart(2,'0');
const sum=a=>a.reduce((x,y)=>x+(Number.isFinite(y)?y:0),0);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const f0=v=>fmt(v,0), f1=v=>fmt(v,1);
const inr=v=>(v<0?'−':'')+'₹'+fmt(Math.abs(v),0);
const inrK=v=>{const a=Math.abs(v);return (v<0?'−':'')+'₹'+(a>=1e7?fmt(a/1e7,2)+' Cr':a>=1e5?fmt(a/1e5,2)+' L':fmt(a,0));};
const date=()=>$('date').value;
const HM=()=>{const H=studioData.history;if(!H.saving)H.saving=H.demand_cost.map((v,i)=>v-(H.import_cost[i]-H.export_credit[i]));return H;};
const dayIdx=()=>data.daily.date.indexOf(date());
const css=v=>getComputedStyle(document.documentElement).getPropertyValue(v).trim();
const monthName=m=>new Date(m+'-01T00:00:00').toLocaleString('en',{month:'short'});
const longDate=d=>new Date(d+'T00:00:00').toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short'});
let uid=0;

/* ---------- derived replay-day series (cached per date) ---------- */
const cache={};
function day(){
 const key=date();if(cache[key])return cache[key];
 const d=data.days[key],p=d.power;
 const x=studioData.replay[key];
 const batt=x.charge_kw.map((v,i)=>v-x.discharge_kw[i]);                 // kW, + charging (battery sheet)
 const load=x.demand_kw;                                                  // demand sheet
 let acc=0;const cum=p.ac_kw.map(v=>acc+=v*STEP_H);
 const first=p.ac_kw.findIndex(v=>v>0), last=N-1-[...p.ac_kw].reverse().findIndex(v=>v>0);
 let peak=0;p.ac_kw.forEach((v,i)=>{if(v>p.ac_kw[peak])peak=i;});
 return cache[key]={x,d,p,batt,load,cum,first,last,peak,events:buildEvents(d,p,batt,peak)};
}
function buildEvents(d,p,batt,peak){
 const ev=[],push=(i,title,sub,color)=>ev.push({i,title,sub,color});
 const sunrise=p.ac_kw.findIndex(v=>v>0);
 if(sunrise>=0)push(sunrise,'Solar generation started',f0(p.ac_kw[sunrise])+' kW · plane-of-array '+f0(p.poa_w_m2[sunrise])+' W/m²',css('--solar'));
 for(let i=1;i<N;i++){
  const s=p.soc_kwh,prev=batt[i-1],now=batt[i];
  if(now>1&&!(prev>1))push(i,'Battery charging',f0(now)+' kW · '+f0(s[i]/cfg.battery_kwh*100)+'% charged',css('--battery'));
  if(now<-1&&!(prev<-1))push(i,'Battery discharging',f0(-now)+' kW to the plant',css('--battery'));
  if(s[i]>=cfg.battery_kwh-.5&&s[i-1]<cfg.battery_kwh-.5)push(i,'Battery full',f0(cfg.battery_kwh)+' kWh stored',css('--battery'));
  if(s[i]<=cfg.reserve_kwh+.5&&s[i-1]>cfg.reserve_kwh+.5)push(i,'Battery at reserve',f0(cfg.reserve_kwh)+' kWh minimum kept',css('--warn'));
  if(p.exchange[i]<0&&p.exchange[i-1]>=0)push(i,'Exporting surplus to the grid',f0(-p.exchange[i])+' kW net export',css('--good'));
  if(p.exchange[i]>0&&p.exchange[i-1]<=0&&i>sunrise)push(i,'Grid import resumed',f0(p.exchange[i])+' kW net import',css('--grid-ink'));
 }
 if(p.ac_kw[peak]>0)push(peak,'Peak production',f0(p.ac_kw[peak])+' kW at '+clock(peak),css('--orange'));
 for(const a of d.alerts||[]){const [h,m]=String(a.time).slice(-5).split(':').map(Number);push(h*4+Math.floor(m/15),a.device+' fault '+a.fault_code,'Fault-labelled interval in workbook',css('--bad'));}
 return ev.sort((a,b)=>a.i-b.i);
}

/* ---------- motion helpers ---------- */
function countUp(node,to,digits=0,prefix='',suffix=''){
 if(!node)return;const render=v=>node.textContent=prefix+fmt(v,digits)+suffix;
 if(reduced.matches||!S.first){render(to);return;}
 const t0=performance.now(),dur=900;
 const step=now=>{const k=clamp((now-t0)/dur,0,1),e=1-Math.pow(1-k,3);render(to*e);if(k<1)requestAnimationFrame(step);};
 requestAnimationFrame(step);
}
const set=(root,sel,text)=>{const n=root.querySelector(sel);if(n)n.textContent=text;};

/* ---------- tooltip ---------- */
function showTip(x,y,title,rows){
 tip.replaceChildren();const t=document.createElement('div');t.className='t';t.textContent=title;tip.append(t);
 for(const [name,value,color] of rows){
  const r=document.createElement('div'),l=document.createElement('span'),i=document.createElement('i'),b=document.createElement('b');
  i.style.background=color;l.append(i,name);b.textContent=value;r.append(l,b);tip.append(r);
 }
 tip.hidden=false;
 const w=tip.offsetWidth;tip.style.left=clamp(x,w/2+8,innerWidth-w/2-8)+'px';tip.style.top=Math.max(y,tip.offsetHeight+24)+'px';
}
const hideTip=()=>{tip.hidden=true;};

/* ---------- SVG charts ---------- */
function niceMax(v){if(v<=0)return 1;const p=Math.pow(10,Math.floor(Math.log10(v))),n=v/p;return (n<=1?1:n<=2?2:n<=2.5?2.5:n<=5?5:10)*p;}
function lineChart(host,o){
 const W=Math.max(260,host.clientWidth||600),H=o.height||200,L=o.left??38,R=o.right??8,T=10,B=H-22,id='g'+(++uid);
 const n=o.labels.length,x=i=>L+i*(W-L-R)/Math.max(1,n-1);
 const vals=o.series.flatMap(s=>s.values).filter(Number.isFinite);
 const lo=o.min??Math.min(0,...vals),hi=o.max??niceMax(Math.max(...vals,1));
 const y=v=>B-(v-lo)*(B-T)/(hi-lo||1);
 const ticks=o.ticks||4,fy=o.fmtY||(v=>fmt(v,hi-lo<5?1:0));
 let g='';
 for(let k=0;k<=ticks;k++){const v=lo+k*(hi-lo)/ticks,py=y(v);g+=`<line class="gridline" x1="${L}" x2="${W-R}" y1="${py}" y2="${py}"/><text class="axis" x="${L-6}" y="${py+3}" text-anchor="end">${esc(fy(v))}</text>`;}
 const xt=o.xTicks||5;
 for(let k=0;k<xt;k++){const i=Math.round(k*(n-1)/(xt-1));g+=`<text class="axis" x="${x(i)}" y="${H-5}" text-anchor="${k===0?'start':k===xt-1?'end':'middle'}">${esc(o.xLabel?o.xLabel(i):o.labels[i])}</text>`;}
 let defs='',body='';
 o.series.forEach((s,si)=>{
  let d='',open=false;s.values.forEach((v,i)=>{if(!Number.isFinite(v)){open=false;return;}d+=(open?'L':'M')+x(i).toFixed(1)+' '+y(v).toFixed(1);open=true;});
  const clip=s.clip?` clip-path="url(#${id}c)"`:'';
  if(s.area){
   defs+=`<linearGradient id="${id}a${si}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${s.color}" stop-opacity="${s.areaOpacity??.35}"/><stop offset="1" stop-color="${s.color}" stop-opacity="0"/></linearGradient>`;
   const fi=s.values.findIndex(Number.isFinite),la=s.values.length-1-[...s.values].reverse().findIndex(Number.isFinite);
   body+=`<path d="${d}L${x(la)} ${y(Math.max(lo,0))}L${x(fi)} ${y(Math.max(lo,0))}Z" fill="url(#${id}a${si})"${clip}/>`;
  }
  body+=`<path d="${d}" fill="none" stroke="${s.color}" stroke-width="${s.width||2}" stroke-linejoin="round" stroke-linecap="round"${s.dash?' stroke-dasharray="4 4"':''}${clip}${!s.dash&&S.first&&!reduced.matches?' class="draw"':''}/>`;
 });
 if(o.refLine!=null)body+=`<line x1="${L}" x2="${W-R}" y1="${y(o.refLine)}" y2="${y(o.refLine)}" stroke="${o.refColor||'var(--faint)'}" stroke-dasharray="3 3"/><text class="axis" x="${L+4}" y="${y(o.refLine)-4}">${esc(o.refText||'')}</text>`;
 if(o.zero&&lo<0)body+=`<line x1="${L}" x2="${W-R}" y1="${y(0)}" y2="${y(0)}" stroke="var(--line-2)"/>`;
 defs+=`<clipPath id="${id}c"><rect class="clip" x="0" y="0" width="${W}" height="${H}"/></clipPath>`;
 const nowG=o.now!=null?`<g class="now"><line class="now-line" y1="${T}" y2="${B}"/><g class="now-tag"><rect x="-15" y="${T-10}" width="30" height="13" rx="6.5"/><text y="${T}" text-anchor="middle">NOW</text></g></g>`:'';
 host.innerHTML=`<div class="chart" tabindex="0" role="img" aria-label="${esc(o.label||'Chart')}"><svg viewBox="0 0 ${W} ${H}" height="${H}" preserveAspectRatio="none"><defs>${defs}</defs>${g}${body}${nowG}<line class="hover-line" y1="${T}" y2="${B}"/><g class="dots"></g><rect x="${L}" y="0" width="${W-L-R}" height="${H}" fill="transparent" class="hit"/></svg></div>`;
 const box=host.firstElementChild,svg=box.firstElementChild;
 host.querySelectorAll('path.draw').forEach(p=>{try{p.style.setProperty('--len',Math.ceil(p.getTotalLength()));}catch{}});
 const hover=svg.querySelector('.hover-line'),dots=svg.querySelector('.dots');let cur=-1;
 function inspect(i,ev){
  cur=clamp(i,0,n-1);const px=x(cur);hover.setAttribute('x1',px);hover.setAttribute('x2',px);box.classList.add('hovering');
  dots.innerHTML=o.series.map(s=>Number.isFinite(s.values[cur])&&!(s.clip&&o.now!=null&&cur>o.nowRef())?`<circle cx="${px}" cy="${y(s.values[cur])}" r="4" fill="var(--surface)" stroke="${s.color}" stroke-width="2"/>`:'').join('');
  const r=svg.getBoundingClientRect(),sx=r.left+px*r.width/W;
  showTip(ev?ev.clientX:sx,(ev?ev.clientY:r.top+20)-4,o.tipTitle?o.tipTitle(cur):o.labels[cur],
   o.series.filter(s=>!s.noTip).map(s=>[s.name,Number.isFinite(s.values[cur])&&!(s.clip&&o.now!=null&&cur>o.nowRef())?(s.fmt||o.fmtTip||fy)(s.values[cur]):'—',s.color]));
 }
 const idxAt=e=>{const r=svg.getBoundingClientRect();return Math.round(((e.clientX-r.left)*W/r.width-L)*(n-1)/(W-L-R));};
 svg.addEventListener('pointermove',e=>inspect(idxAt(e),e));
 svg.addEventListener('pointerdown',e=>inspect(idxAt(e),e));
 svg.addEventListener('pointerleave',()=>{box.classList.remove('hovering');dots.innerHTML='';hideTip();});
 box.addEventListener('keydown',e=>{const k={ArrowLeft:cur-1,ArrowRight:cur+1,Home:0,End:n-1}[e.key];if(k===undefined)return;e.preventDefault();inspect(k<0?0:k);});
 box.addEventListener('blur',()=>{box.classList.remove('hovering');dots.innerHTML='';hideTip();});
 const api={setNow(i){if(o.now==null)return;o.nowRef=()=>i;const px=x(i);const g=svg.querySelector('.now');g.setAttribute('transform',`translate(${px} 0)`);g.querySelector('line').setAttribute('x1',0);g.querySelector('line').setAttribute('x2',0);svg.querySelectorAll('.clip').forEach(c=>c.setAttribute('width',px));}};
 if(o.now!=null)api.setNow(o.now);
 return api;
}
function barChart(host,o){
 const W=Math.max(240,host.clientWidth||600),H=o.height||180,L=o.left??38,R=o.right??6,T=10,B=H-22;
 const n=o.labels.length,slot=(W-L-R)/n,gap=Math.max(1,slot*(o.gap??.28));
 const vals=o.series.flatMap(s=>s.values).filter(Number.isFinite);
 const hi=o.max??niceMax(Math.max(0,...vals)),lo=o.min??(Math.min(0,...vals)<0?-niceMax(-Math.min(...vals)):0);
 const y=v=>B-(v-lo)*(B-T)/(hi-lo||1),fy=o.fmtY||(v=>fmt(v,0));
 let g='';
 for(let k=0;k<=(o.ticks||4);k++){const v=lo+k*(hi-lo)/(o.ticks||4),py=y(v);g+=`<line class="gridline" x1="${L}" x2="${W-R}" y1="${py}" y2="${py}"/><text class="axis" x="${L-6}" y="${py+3}" text-anchor="end">${esc(fy(v))}</text>`;}
 const every=Math.max(1,Math.ceil(n/(o.xTicks||8)));
 for(let i=0;i<n;i+=every)g+=`<text class="axis" x="${L+slot*(i+.5)}" y="${H-5}" text-anchor="middle">${esc(o.xLabel?o.xLabel(i):o.labels[i])}</text>`;
 const groups=o.group?o.series.length:1,bw=Math.max(1.5,(slot-gap)/groups);
 let body='';
 o.series.forEach((s,si)=>s.values.forEach((v,i)=>{
  if(!Number.isFinite(v)||v===0)return;
  const bx=L+slot*i+gap/2+(o.group?si*bw:0),top=y(Math.max(v,0)),h=Math.abs(y(v)-y(0));
  const col=typeof s.color==='function'?s.color(i,v):s.color,r=Math.min(4,bw/2);
  const anim=S.first&&!reduced.matches?` grow${v<0?' neg':''}" style="animation-delay:${Math.min(i*12,500)}ms`:'';
  body+=`<rect class="bar b${i}${anim}" x="${bx.toFixed(1)}" y="${top.toFixed(1)}" width="${(bw-(o.group?1:0)).toFixed(1)}" height="${Math.max(.5,h).toFixed(1)}" rx="${r}" fill="${col}"${s.pattern?` fill-opacity=".55"`:''}/>`;
 }));
 if(lo<0)body+=`<line x1="${L}" x2="${W-R}" y1="${y(0)}" y2="${y(0)}" stroke="var(--line-2)"/>`;
 host.innerHTML=`<div class="chart" tabindex="0" role="img" aria-label="${esc(o.label||'Bar chart')}"><svg viewBox="0 0 ${W} ${H}" height="${H}" preserveAspectRatio="none">${g}${body}${o.extra?o.extra({x:i=>L+slot*(i+.5),y,W,H,L,R,T,B}):''}<rect class="hit" x="${L}" y="0" width="${W-L-R}" height="${H}" fill="transparent"/></svg></div>`;
 const box=host.firstElementChild,svg=box.firstElementChild;let cur=-1;
 function inspect(i,ev){
  cur=clamp(i,0,n-1);box.classList.add('hovering');svg.querySelectorAll('.bar.on').forEach(b=>b.classList.remove('on'));svg.querySelectorAll('.b'+cur).forEach(b=>b.classList.add('on'));
  const r=svg.getBoundingClientRect(),sx=r.left+(L+slot*(cur+.5))*r.width/W;
  showTip(ev?ev.clientX:sx,(ev?ev.clientY:r.top+20)-4,o.tipTitle?o.tipTitle(cur):o.labels[cur],
   o.series.map(s=>[s.name,Number.isFinite(s.values[cur])?(s.fmt||o.fmtTip||fy)(s.values[cur]):'—',typeof s.color==='function'?s.color(cur,s.values[cur]):s.color]));
 }
 const idxAt=e=>{const r=svg.getBoundingClientRect();return Math.floor(((e.clientX-r.left)*W/r.width-L)/slot);};
 const leave=()=>{box.classList.remove('hovering');hideTip();};
 svg.addEventListener('pointermove',e=>inspect(idxAt(e),e));svg.addEventListener('pointerdown',e=>inspect(idxAt(e),e));svg.addEventListener('pointerleave',leave);
 box.addEventListener('keydown',e=>{const k={ArrowLeft:cur-1,ArrowRight:cur+1,Home:0,End:n-1}[e.key];if(k===undefined)return;e.preventDefault();inspect(k<0?0:k);});
 box.addEventListener('blur',leave);
}
function spark(values,color,w=220,h=46,fill=true){
 const hi=Math.max(...values),lo=Math.min(...values),x=i=>i*w/(values.length-1),y=v=>h-3-(v-lo)*(h-8)/(hi-lo||1);
 const d=values.map((v,i)=>(i?'L':'M')+x(i).toFixed(1)+' '+y(v).toFixed(1)).join('');const id='s'+(++uid);
 return `<svg viewBox="0 0 ${w} ${h}" width="100%" height="${h}" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${color}" stop-opacity=".25"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></linearGradient></defs>${fill?`<path d="${d}L${w} ${h}L0 ${h}Z" fill="url(#${id})"/>`:''}<path d="${d}" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round"/><circle cx="${x(values.length-1)}" cy="${y(values.at(-1))}" r="3.5" fill="${color}"/></svg>`;
}
const icon={
 sun:'<svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="3"/><path d="M8 1.5v1.5M8 13v1.5M1.5 8H3M13 8h1.5M3.4 3.4l1 1M11.6 11.6l1 1M3.4 12.6l1-1M11.6 4.4l1-1"/></svg>',
 batt:'<svg viewBox="0 0 16 16"><rect x="1.5" y="4.5" width="11" height="7" rx="1.8"/><path d="M14.5 7v2M5 8h4"/></svg>',
 bolt:'<svg viewBox="0 0 16 16"><path d="M9 1.5 3.5 9H8l-1 5.5L12.5 7H8z"/></svg>',
 grid:'<svg viewBox="0 0 16 16"><path d="M8 1.5 5 14.5M8 1.5l3 13M4 5h8M3.5 9h9"/></svg>',
 leaf:'<svg viewBox="0 0 16 16"><path d="M3 13c0-6 4-9.5 10-10-0.5 6-4 10-10 10z"/><path d="M3 13 9 7"/></svg>',
 pulse:'<svg viewBox="0 0 16 16"><path d="M1.5 8.5h3l2-5 3 9 2-4h3"/></svg>',
 chart:'<svg viewBox="0 0 16 16"><path d="M2 13.5h12M4 11V7M7 11V4M10 11V8M13 11V5"/></svg>',
 trophy:'<svg viewBox="0 0 16 16"><path d="M5 2.5h6v4a3 3 0 0 1-6 0zM5 4H2.5a2.5 2.5 0 0 0 2.5 3M11 4h2.5A2.5 2.5 0 0 1 11 7M8 9.5v3M5.5 14h5"/></svg>',
 shield:'<svg viewBox="0 0 16 16"><path d="M8 1.5 2.5 4v4c0 3 2.5 5.5 5.5 6.5 3-1 5.5-3.5 5.5-6.5V4z"/></svg>',
 cpu:'<svg viewBox="0 0 16 16"><rect x="4" y="4" width="8" height="8" rx="1.5"/><path d="M6 1.5v2.5M10 1.5v2.5M6 12v2.5M10 12v2.5M1.5 6H4M1.5 10H4M12 6h2.5M12 10h2.5"/></svg>',
 calendar:'<svg viewBox="0 0 16 16"><rect x="2" y="3" width="12" height="11" rx="2"/><path d="M2 6.5h12M5.5 1.5v3M10.5 1.5v3"/></svg>',
 doc:'<svg viewBox="0 0 16 16"><path d="M4 1.5h5.5L12.5 4.5v10h-8.5z"/><path d="M9 1.5v3.5h3.5M6 8.5h4M6 11h4"/></svg>',
 down:'<svg viewBox="0 0 16 16"><path d="M8 2v8M4.5 7 8 10.5 11.5 7M2.5 13.5h11"/></svg>',
 clock:'<svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="6"/><path d="M8 4.5V8l2.5 1.5"/></svg>',
 arrowUp:'<svg viewBox="0 0 16 16"><path d="M4 12 12 4M6 4h6v6"/></svg>',
 arrowDown:'<svg viewBox="0 0 16 16"><path d="M12 4 4 12M4 6v6h6"/></svg>'
};
const head=(ic,title,sub,right='',tone='')=>`<div class="tile-head"><span class="ico" style="${tone}">${icon[ic]}</span><div><h2>${title}</h2>${sub?`<p>${sub}</p>`:''}</div>${right?`<div class="right">${right}</div>`:''}</div>`;
const legend=items=>`<div class="legend-row">${items.map(([n,c,dash])=>`<span style="color:${c}"><i class="${dash?'dash':''}" style="${dash?'':'background:'+c}"></i><span style="color:var(--muted)">${n}</span></span>`).join('')}</div>`;

/* ---------- isometric solar plant illustration ---------- */
const ISO={ox:330,oy:96,s:1};
const P=(x,y,z=0)=>[ISO.ox+(x-y)*.866,ISO.oy+(x+y)*.5-z];
const pts=a=>a.map(p=>P(...p).map(v=>v.toFixed(1)).join(',')).join(' ');
function box(x0,y0,x1,y1,h,top,left,right,extra=''){
 return `<g ${extra}><polygon points="${pts([[x0,y1,0],[x1,y1,0],[x1,y1,h],[x0,y1,h]])}" fill="${left}"/><polygon points="${pts([[x1,y0,0],[x1,y1,0],[x1,y1,h],[x1,y0,h]])}" fill="${right}"/><polygon points="${pts([[x0,y0,h],[x1,y0,h],[x1,y1,h],[x0,y1,h]])}" fill="${top}"/></g>`;
}
function panelRow(x0,x1,y,id){
 const a=[x0,y+9,4],b=[x1,y+9,4],c=[x1,y,15],d=[x0,y,15];let lines='';
 for(let k=1;k<6;k++){const xx=x0+(x1-x0)*k/6;lines+=`<line x1="${P(xx,y+9,4)[0]}" y1="${P(xx,y+9,4)[1]}" x2="${P(xx,y,15)[0]}" y2="${P(xx,y,15)[1]}"/>`;}
 const m1=P(x0,y+4.5,9.5),m2=P(x1,y+4.5,9.5);
 return `<g class="prow"><polygon points="${pts([[x0,y+9,0],[x1,y+9,0],[x1,y+9,4],[x0,y+9,4]])}" fill="#94a3b8"/><polygon points="${pts([a,b,c,d])}" fill="url(#pv)" stroke="#c7d2fe" stroke-width=".6"/><g stroke="rgba(191,219,254,.55)" stroke-width=".6">${lines}<line x1="${m1[0]}" y1="${m1[1]}" x2="${m2[0]}" y2="${m2[1]}"/></g><polygon class="glint" data-inv="${id}" points="${pts([a,b,c,d])}" fill="#fde68a" opacity="0"/></g>`;
}
function flowPath(points,cls){return `<path class="flow ${cls}" d="M${points.map(p=>P(...p).join(' ')).join('L')}"/>`;}
function plantSVG(){
 const inv=Object.keys(data.assets);let field='';
 inv.forEach((id,k)=>{const bx=18+(k%2)*122,by=14+Math.floor(k/2)*66;
  field+=`<g>${[0,1,2].map(r=>panelRow(bx,bx+106,by+r*19,id)).join('')}</g>`;});
 const trees=[[22,172],[8,214],[268,40],[272,90],[118,250]].map(([x,y])=>{const b=P(x,y,0),t=P(x,y,22);return `<g><line x1="${b[0]}" y1="${b[1]}" x2="${t[0]}" y2="${t[1]+6}" stroke="#7c5a3a" stroke-width="2.4"/><circle cx="${t[0]}" cy="${t[1]}" r="10" fill="#86c98b"/><circle cx="${t[0]-3}" cy="${t[1]-3}" r="5" fill="#a7dca8"/></g>`;}).join('');
 const pyl=(x,y)=>{const b1=P(x-5,y,0),b2=P(x+5,y,0),t=P(x,y,64),a1=P(x-12,y,50),a2=P(x+12,y,50);return `<g stroke="#64748b" stroke-width="1.6" fill="none"><path d="M${b1}L${t}L${b2}M${a1}L${a2}M${P(x-3,y,24)}L${P(x+3,y,24)}"/></g><path d="M${a2}Q${P(x+40,y-30,40)} ${P(x+80,y-58,58)}" stroke="#94a3b8" fill="none" stroke-width="1"/>`;};
 const g=P(0,0,0),gr=P(290,0,0),gb=P(290,290,0),gl=P(0,290,0),gd=[gr,gb,gl].map(p=>[p[0],p[1]+10]);
 return `<svg class="hero-svg-el" viewBox="0 0 640 440" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Isometric illustration of the Pune solar plant: four inverter arrays, inverter station, battery container, plant load and grid connection, with live energy flows.">
 <defs><linearGradient id="pv" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stop-color="#1e3a8a"/><stop offset=".55" stop-color="#2546b8"/><stop offset="1" stop-color="#3b5bdb"/></linearGradient>
 <radialGradient id="sunGlow"><stop offset="0" stop-color="#fde68a" stop-opacity=".9"/><stop offset="1" stop-color="#fde68a" stop-opacity="0"/></radialGradient>
 <linearGradient id="ground" x1="0" x2="1"><stop offset="0" stop-color="#eef2e6"/><stop offset="1" stop-color="#dfe8d4"/></linearGradient></defs>
 <g class="sun"><circle cx="566" cy="58" r="70" fill="url(#sunGlow)"/><circle cx="566" cy="58" r="22" fill="#fbbf24"/><circle cx="560" cy="52" r="9" fill="#fde68a" opacity=".7"/></g>
 <polygon points="${gr} ${gb} ${gd[1]} ${gd[0]}" fill="#c9d4bd"/><polygon points="${gl} ${gb} ${gd[1]} ${gd[2]}" fill="#b8c6aa"/>
 <polygon points="${g} ${gr} ${gb} ${gl}" fill="url(#ground)"/>
 <path d="M${P(0,150,0)}L${P(290,150,0)}" stroke="#d4dccb" stroke-width="10" stroke-linecap="round"/>
 ${flowPath([[130,150,1],[130,140,1],[130,120,1]],'f-solar')}
 ${flowPath([[160,165,1],[205,165,1]],'f-batt')}
 ${flowPath([[150,175,1],[150,200,1],[95,200,1]],'f-load')}
 ${flowPath([[175,175,1],[175,232,1],[238,232,1]],'f-grid')}
 ${field}
 ${box(140,152,178,178,26,'#f8fafc','#e2e8f0','#cbd5e1')}
 <g>${[0,1,2].map(k=>{const a=P(146+k*10,178,8),b=P(146+k*10,178,18);return `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="#94a3b8" stroke-width="2"/>`;}).join('')}</g>
 ${box(196,150,262,182,28,'#c4b5fd','#7c3aed','#6d28d9','class="batt-box"')}
 <polygon class="soc-face" points="${pts([[202,182,5],[256,182,5],[256,182,23],[202,182,23]])}" fill="rgba(255,255,255,.18)"/>
 <polygon class="soc-fill" points="${pts([[202,182,5],[202,182,5],[202,182,23],[202,182,23]])}" fill="#ede9fe"/>
 ${box(32,184,100,250,46,'#f1f5f9','#dbe3ee','#c3cedd')}
 ${box(40,192,92,242,4,'#cbd5e1','#94a3b8','#94a3b8','transform="translate(0,-46)"')}
 <g fill="#93c5fd">${[0,1,2,3].map(k=>`<polygon points="${pts([[40+k*15,250,14],[50+k*15,250,14],[50+k*15,250,34],[40+k*15,250,34]])}"/>`).join('')}${[0,1,2].map(k=>`<polygon points="${pts([[100,192+k*18,14],[100,202+k*18,14],[100,202+k*18,34],[100,192+k*18,34]])}"/>`).join('')}</g>
 ${pyl(248,236)}
 ${trees}
 </svg>`;
}
function chip(cls,x,y,label,color){return `<div class="flow-chip ${cls}" style="left:${x}%;top:${y}%"><i style="background:color-mix(in srgb,${color} 16%,transparent);color:${color}"></i><span>${label}<b><span class="v">—</span><small> kW</small></b></span></div>`;}

/* ---------- views ---------- */
const views={};
views.overview=root=>{
 const c=day(),{d,p}=c,di=dayIdx(),daily=data.daily;
 root.innerHTML=`<div class="bento">
 <section class="tile hero" aria-label="Plant status">
  <div class="hero-art">${plantSVG()}
   ${chip('c-solar',58,18,'Solar','#f59e0b')}${chip('c-grid',88,58,'Grid','#475569')}${chip('c-batt',72,79,'Battery','#7c3aed')}${chip('c-load',18,64,'Plant load','#2563eb')}
  </div>
  <div class="hero-copy"><span class="date-chip"><i></i><span class="hd">—</span></span><h2 class="greet">—</h2><p class="story">—</p></div>
  <div class="hero-now"><span>Producing now</span><div class="big"><span class="now-kw">0</span><small>kW</small></div><div class="chip-row"><span class="badge good now-pct">—</span><span class="badge now-x">—</span></div></div>
  <div class="weather"><div class="top"><span>${icon.sun.replace('<svg','<svg width="16" height="16" style="fill:none;stroke:#f59e0b;stroke-width:1.6;vertical-align:-3px;margin-right:6px"')}<span class="sky">—</span><em class="wx">—</em></span><span class="mid"><span class="amb">0</span><small>°C</small></span></div>
   <div class="legend-row" style="justify-content:space-between;margin-top:8px"><span><b class="poa" style="color:var(--text);font-size:15px">0</b>&nbsp;W/m² POA</span><span>Module <b class="modc" style="color:var(--text)">—</b>°C</span></div>
   <div class="irr-track"><i class="irr"></i></div><div class="legend-row" style="justify-content:space-between;margin-top:6px"><span>☀ ${clock(c.first)}</span><span class="spark-poa" style="flex:1;margin:0 8px;height:22px"></span><span>${clock(c.last+1)} ☾</span></div></div>
 </section>
 <section class="tile solar-card lift" aria-label="Solar today">
  ${head('sun','Solar today','of '+f0(d.metrics.expected)+' kWh workbook expected','<span class="badge dark peak">Peak —</span>')}
  <div class="big"><span class="today-kwh">0</span><small>kWh</small></div>
  <div class="foot"><span class="pct">0%</span><span class="foot-t">of expected so far</span></div>
  <div class="solar-bars" aria-hidden="true">${Array.from({length:14},()=>'<i></i>').join('')}</div>
 </section>
 <section class="tile batt-mini lift" aria-label="Battery">
  ${head('batt','Plant battery',f0(cfg.battery_kwh)+' kWh · '+f0(cfg.charge_kw)+' kW charge limit','<span class="badge violet b-state">—</span>','color:var(--battery)')}
  <div class="ring-row"><div class="ring"><svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="50" fill="none" stroke="var(--battery-3)" stroke-width="11"/><circle class="arc" cx="60" cy="60" r="50" fill="none" stroke="url(#ringG)" stroke-width="11" stroke-linecap="round" stroke-dasharray="314.16" stroke-dashoffset="314.16"/><defs><linearGradient id="ringG"><stop offset="0" stop-color="#a78bfa"/><stop offset="1" stop-color="#6d28d9"/></linearGradient></defs></svg><div class="val"><strong><span class="soc">0</span>%</strong><span class="stored">—</span></div></div>
  <div class="kv" style="flex:1"><div>Power<span><strong class="b-rate">—</strong><em class="b-rate-t">—</em></span></div><div>Reserve<span><strong>${f0(cfg.reserve_kwh/cfg.battery_kwh*100)}%</strong><em>${f0(cfg.reserve_kwh)} kWh kept</em></span></div><div class="b-eta-row">Estimate<span><strong class="b-eta">—</strong><em class="b-eta-t">at current rate</em></span></div></div></div>
 </section>
 <section class="tile span-6" aria-label="Production versus expected">
  ${head('pulse','Production vs expected',longDate(date())+' · kW every 15 min',legend([['Solar AC','#f59e0b'],['Plant demand','#2563eb'],['Expected','#64748b',1]]))}
  <div class="pv-chart"></div>
 </section>
 <section class="tile span-3 lift" aria-label="Savings">
  ${head('leaf','Savings','bill avoided vs no solar','<span class="badge good sv-delta">—</span>','color:var(--good)')}
  <div class="legend-row" style="font-size:11px">Saved on ${esc(longDate(date()))}</div>
  <div class="mid sv-day">—</div>
  <div style="margin:10px -4px 0">${spark(HM().saving.slice(Math.max(0,di-29),di+1),'#16a34a')}</div>
  <div class="kv" style="margin-top:8px"><div>Export credit<strong>${inr(HM().export_credit[di])}</strong></div><div>Performance ratio<strong>${f1(daily.pr_pct[di])}%</strong></div></div>
 </section>
 <section class="tile span-3" aria-label="Live activity">
  ${head('bolt','Live activity','Events from the replay · <span class="act-t">—</span>','<span class="badge solar act-n">0</span>')}
  <ul class="activity"></ul>
 </section></div>`;
 const pv=lineChart(root.querySelector('.pv-chart'),{labels:Array.from({length:N},(_,i)=>clock(i)),height:210,now:S.t,nowRef:()=>S.t,label:'Solar AC power, plant demand and expected AC power for the replay day',
  series:[{name:'Measured AC',values:p.ac_kw,color:'#f59e0b',area:true,clip:true},{name:'Plant demand',values:c.load,color:'#2563eb',clip:true,width:1.6},{name:'Expected AC',values:p.expected_kw,color:'#64748b',dash:true}],
  fmtY:v=>fmt(v,0),fmtTip:v=>fmt(v,0)+' kW',xTicks:5});
 root.querySelector('.spark-poa').innerHTML=spark(Array.from({length:24},(_,h)=>sum(p.poa_w_m2.slice(h*4,h*4+4))/4),'#f59e0b',140,22,true);
 const SV=HM().saving,prev=SV.slice(Math.max(0,di-30),di),avg=sum(prev)/(prev.length||1),delta=avg?((SV[di]-avg)/avg*100):0;
 set(root,'.sv-delta',(delta>=0?'+':'')+f1(delta)+'% vs 30-day avg');root.querySelector('.sv-delta').className='badge '+(delta>=0?'good':'warn')+' sv-delta';
 countUp(root.querySelector('.sv-day'),SV[di],0,'₹');
 const bars=[...root.querySelectorAll('.solar-bars i')],h0=6,hours=Array.from({length:14},(_,k)=>h0+k);
 const hourKwh=hours.map(h=>sum(p.ac_kw.slice(h*4,h*4+4))*STEP_H),hmax=Math.max(...hourKwh,1);
 return t=>{
  const hr=Math.floor(t/4);
  set(root,'.hd',longDate(date())+' · '+clock(t)+' IST');
  set(root,'.greet',(hr<12?'Good morning':hr<17?'Good afternoon':'Good evening')+', Pune plant');
  const ac=p.ac_kw[t],ex=p.exchange[t],b=c.batt[t];
  set(root,'.story',ac<=0?'No solar output right now. The plant runs on grid'+(b<-1?' and battery':'')+' power.':ex<0?'Solar covers the plant load'+(b>1?', charges the battery':'')+' and exports the surplus.':'Solar is running'+(b>1?' and charging the battery':'')+'; the grid tops up '+f0(ex)+' kW.');
  if(S.first)countUp(root.querySelector('.now-kw'),ac,0);else set(root,'.now-kw',f0(ac));
  const ratio=p.expected_kw[t]>0?ac/p.expected_kw[t]*100:null;
  set(root,'.now-pct',ratio==null?'Night · no expected output':f0(ratio)+'% of expected');
  set(root,'.now-x',ex<0?'Exporting '+f0(-ex)+' kW':'Importing '+f0(ex)+' kW');
  const chipv=(cls,v,lbl)=>{const n=root.querySelector(cls);n.querySelector('.v').textContent=v;if(lbl)n.querySelector('span').firstChild.textContent=lbl;};
  chipv('.c-solar',f0(ac));chipv('.c-grid',f0(Math.abs(ex)),ex<0?'Grid · export':'Grid · import');
  chipv('.c-batt',(b>0?'+':b<0?'−':'')+f0(Math.abs(b)),'Battery · '+f0(p.soc_kwh[t]/cfg.battery_kwh*100)+'%');chipv('.c-load',f0(c.load[t]),'Plant demand');
  const svg=root.querySelector('svg.hero-svg-el');
  const flow=(cls,on,rev)=>{const f=svg.querySelector('.'+cls);f.classList.toggle('on',on);f.classList.toggle('rev',!!rev);};
  flow('f-solar',ac>1);flow('f-batt',Math.abs(b)>1,b<0);flow('f-load',c.load[t]>1);flow('f-grid',Math.abs(ex)>1,ex>0);
  svg.querySelectorAll('.glint').forEach(g=>g.setAttribute('opacity',(clamp(d.heat[g.dataset.inv][t],0,1)*.38).toFixed(2)));
  const soc=p.soc_kwh[t]/cfg.battery_kwh;const sf=svg.querySelector('.soc-fill');sf.setAttribute('points',pts([[202,182,5],[202+54*soc,182,5],[202+54*soc,182,23],[202,182,23]]));
  svg.querySelector('.sun').style.opacity=clamp(p.poa_w_m2[t]/900,.15,1);
  set(root,'.poa',f0(p.poa_w_m2[t]));const w=c.x.weather;
  set(root,'.amb',f0(w.ambient_c[t]));set(root,'.modc',f0(w.module_c[t]));
  set(root,'.sky',w.rain_mm[t]>0?'Rain':w.cloud_pct[t]<20?'Clear sky':w.cloud_pct[t]<60?'Partly cloudy':'Overcast');
  set(root,'.wx','Cloud '+f0(w.cloud_pct[t])+'% · RH '+f0(w.humidity_pct[t])+'% · Wind '+f1(w.wind_m_s[t])+' m/s');root.querySelector('.irr').style.width=clamp(p.poa_w_m2[t]/1100*100,0,100)+'%';
  const today=c.cum[t];set(root,'.today-kwh',f1(today));
  set(root,'.pct',f0(today/d.metrics.expected*100)+'%');
  let pk=0;for(let i=0;i<=t;i++)if(p.ac_kw[i]>p.ac_kw[pk])pk=i;
  set(root,'.peak',p.ac_kw[pk]>0?'Peak '+f0(p.ac_kw[pk])+' kW · '+clock(pk):'Peak —');
  bars.forEach((el,k)=>{el.style.height=Math.max(4,hourKwh[k]/hmax*78)+'px';el.classList.toggle('future',hours[k]*4>t);});
  set(root,'.soc',f0(soc*100));set(root,'.stored',f0(p.soc_kwh[t])+' / '+f0(cfg.battery_kwh)+' kWh');
  root.querySelector('.arc').style.strokeDashoffset=314.16*(1-soc);
  set(root,'.b-state',b>1?'Charging':b<-1?'Discharging':p.soc_kwh[t]>=cfg.battery_kwh-.5?'Full':'Idle');
  set(root,'.b-rate',(b>0?'+':'')+f0(b)+' kW');set(root,'.b-rate-t',b>1?'charging':b<-1?'discharging':'no change');
  const eta=b>1?(cfg.battery_kwh-p.soc_kwh[t])/b:b<-1?(p.soc_kwh[t]-cfg.reserve_kwh)/-b:null;
  set(root,'.b-eta',eta==null?'—':eta<1/60?'now':Math.floor(eta)+' h '+String(Math.round(eta%1*60)).padStart(2,'0')+' m');
  set(root,'.b-eta-t',b>1?'to full at current rate':b<-1?'to reserve at current rate':'battery holding');
  pv.setNow(t);
  const list=root.querySelector('.activity'),evs=c.events.filter(e=>e.i<=t).reverse();
  set(root,'.act-t',clock(t));set(root,'.act-n',String(evs.length));
  if(list.dataset.n!==String(evs.length)){list.dataset.n=evs.length;list.innerHTML=evs.length?evs.map(e=>`<li><span class="dot"><i style="background:${e.color}"></i></span><span><b>${esc(e.title)}</b><small>${esc(e.sub)}</small></span><time>${clock(e.i)}</time></li>`).join(''):'<li><span class="dot"><i style="background:var(--faint)"></i></span><span><b>Night replay</b><small>No events yet for this day</small></span><time>'+clock(t)+'</time></li>';}
 };
};

views.production=root=>{
 const c=day(),{d,p}=c,di=dayIdx(),daily=data.daily,inv=Object.keys(data.assets);
 const best=daily.generation_kwh.reduce((b,v,i)=>v>daily.generation_kwh[b]?i:b,0);
 root.innerHTML=`<div class="page-head" style="--accent:var(--solar)"><div><p class="eyebrow">Array · 4 inverters · ${f0(cfg.dc_capacity_kwp)} kWp DC · ${f0(cfg.capacity_kw)} kW AC</p><h1>Production</h1><p class="lede p-lede">—</p></div>
 <div class="head-stats"><div><span>Output now</span><strong class="h-now">—</strong><small>kW</small></div><div><span>Today so far</span><strong class="h-today">—</strong><small>kWh</small></div><div><span>Performance ratio</span><strong>${f1(daily.pr_pct[di])}</strong><small>%</small></div></div></div>
 <div class="bento">
 <section class="tile span-8" aria-label="Array layout">
  ${head('sun','Array layout','One block per 250 kW inverter · colour = live output ÷ rating · select a block','<span class="scale">0%<i></i>100%</span>')}
  <div class="field"></div>
 </section>
 <section class="tile span-4" aria-label="Inverters">
  ${head('cpu','Inverters','AC output now · Isolation Forest flags on this day','<span class="badge good inv-ok">—</span>')}
  <div class="inv-list"></div>
  <p class="note">Flags count daylight intervals with a positive anomaly score. Confirm against telemetry before acting.</p>
 </section>
 <section class="tile span-8" aria-label="Energy produced">
  ${head('chart','Energy produced','Measured vs workbook expected','<div class="seg" role="group" aria-label="Energy period"><button type="button" data-m="daily">Daily</button><button type="button" data-m="monthly">Monthly</button></div>')}
  ${legend([['Measured','#f59e0b'],['Expected','#cbd5e1']])}<div class="energy"></div>
 </section>
 <section class="tile span-4 lift" aria-label="Best day on record">
  ${head('trophy','Best day on record',esc(longDate(daily.date[best]))+' '+daily.date[best].slice(0,4),'<span class="badge solar">Record</span>')}
  <div class="mid">${f1(daily.generation_kwh[best]/1000)}<small>MWh</small></div>
  <div class="kv" style="margin-top:14px"><div>Selected day<strong>${f1(daily.generation_kwh[di]/1000)} MWh</strong></div><div>Share of record<strong>${f0(daily.generation_kwh[di]/daily.generation_kwh[best]*100)}%</strong></div><div>Record-day PR<strong>${f1(daily.pr_pct[best])}%</strong></div></div>
  <div class="meter" style="height:8px;margin-top:14px"><i style="width:${daily.generation_kwh[di]/daily.generation_kwh[best]*100}%"></i></div>
  <p class="note">From ${daily.date.length} workbook days, ${esc(longDate(daily.date[0]))} to ${esc(longDate(daily.date.at(-1)))}.</p>
 </section>
 <section class="tile span-6" aria-label="Selected inverter">
  ${head('pulse','<span class="sel-name">'+S.inverter+'</span> · actual vs expected','XGBoost expected output from irradiance and module temperature','<span class="badge sel-mae">—</span>')}
  ${legend([['Actual','#f59e0b'],['XGBoost expected','#2563eb',1]])}<div class="inv-chart"></div>
 </section>
 <section class="tile span-6" aria-label="Power conversion">
  ${head('bolt','<span class="sel-name2">'+S.inverter+'</span> · DC to AC conversion','Inverter sheet · string DC input, three-phase AC output, cabinet temperature','<span class="badge good conv-eff">—</span>')}
  <div class="conv"></div>
 </section>
 <section class="tile span-12" aria-label="Irradiance sensors">
  ${head('sun','Irradiance sensors','Weather station components and two pyranometers · W/m²',legend([['POA','#f97316'],['GHI','#f59e0b'],['DNI','#ef4444'],['DHI','#60a5fa'],['PYR-01','#7c3aed',1],['PYR-02','#0d9488',1]]))}
  <div class="poa-chart"></div>
 </section></div>`;
 // field SVG (flat isometric blocks)
 const fieldHost=root.querySelector('.field');
 const FW=640,FH=300,cellW=15,cellD=11;
 const IP=(x,y,z=0)=>[300+(x-y)*.866,24+(x+y)*.5-z];
 const ipts=a=>a.map(q=>IP(...q).map(v=>v.toFixed(1)).join(',')).join(' ');
 let fs=`<svg viewBox="128 4 490 ${FH}" role="group" aria-label="Array layout by inverter">`;
 fs+=`<polygon points="${ipts([[-8,-8],[352,-8],[352,182],[-8,182]])}" fill="var(--surface-2)" stroke="var(--line)"/>`;
 inv.forEach((id,k)=>{
  const bx=(k%2)*180,by=Math.floor(k/2)*92;let cells='';
  for(let r=0;r<6;r++)for(let q=0;q<10;q++){const x=bx+q*(cellW+1.5),y=by+r*(cellD+2.5);cells+=`<polygon class="cell" points="${ipts([[x,y,3],[x+cellW,y,3],[x+cellW,y+cellD,3],[x,y+cellD,3]])}"/>`;}
  const lab=IP(bx+80,by+40,40);
  fs+=`<g class="inv-block" data-inv="${id}" tabindex="0" role="button" aria-label="${id}"><polygon class="frame" points="${ipts([[bx-4,by-4,0],[bx+168,by-4,0],[bx+168,by+86,0],[bx-4,by+86,0]])}" fill="var(--surface)" stroke="var(--line-2)"/>${cells}
   <g transform="translate(${lab[0]},${lab[1]})"><rect x="-38" y="-16" width="76" height="32" rx="10" fill="var(--surface)" stroke="var(--line)"/><text text-anchor="middle" y="-3" font-size="9.5" font-weight="700" fill="var(--muted)">${id}</text><text class="kw" text-anchor="middle" y="11" font-size="12" font-weight="750" fill="var(--text)">—</text></g></g>`;
 });
 fieldHost.innerHTML=fs+'</svg>';
 const pick=id=>{S.inverter=id;rerenderKeepT();};
 fieldHost.querySelectorAll('.inv-block').forEach(g=>{g.onclick=()=>pick(g.dataset.inv);g.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();pick(g.dataset.inv);}};
  g.addEventListener('pointermove',e=>{const id=g.dataset.inv,u=d.heat[id][S.t];showTip(e.clientX,e.clientY-4,id+' · '+clock(S.t),[['AC output',f0(u*data.assets[id].rated)+' kW','#f59e0b'],['Utilisation',f0(u*100)+'%','#fbbf24'],['Rated AC',f0(data.assets[id].rated)+' kW','#94a3b8']]);});
  g.addEventListener('pointerleave',hideTip);});
 const listHost=root.querySelector('.inv-list');
 listHost.innerHTML=inv.map(id=>{const flags=data.assets[id].replay[date()].anomaly.filter(v=>v!=null&&v>0).length;
  return `<button type="button" class="inv-row" data-inv="${id}" aria-pressed="${id===S.inverter}"><span class="tag">${id.slice(-2)}</span><span><b>${id}</b><small>${flags?flags+' flagged interval'+(flags>1?'s':''):'No anomaly flags'} · ${f0(data.assets[id].rated)} kW</small><span class="meter"><i></i></span></span><span style="text-align:right"><span class="kw">—</span><small class="tmp">—</small></span></button>`;}).join('');
 listHost.querySelectorAll('.inv-row').forEach(b=>b.onclick=()=>pick(b.dataset.inv));
 const flagged=inv.filter(id=>data.assets[id].replay[date()].anomaly.some(v=>v!=null&&v>0)).length;
 set(root,'.inv-ok',flagged?flagged+' with flags':'All normal');root.querySelector('.inv-ok').className='badge '+(flagged?'warn':'good')+' inv-ok';
 // energy chart
 const energy=root.querySelector('.energy');
 function drawEnergy(){
  root.querySelectorAll('.seg [data-m]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.m===S.energyMode));
  if(S.energyMode==='daily'){
   const s=Math.max(0,di-29),lab=daily.date.slice(s,di+1);
   barChart(energy,{labels:lab,height:220,group:true,label:'Daily measured and expected generation, last 30 days',xTicks:6,xLabel:i=>lab[i].slice(8)+'/'+lab[i].slice(5,7),tipTitle:i=>longDate(lab[i]),fmtY:v=>fmt(v/1000,1)+'k',fmtTip:v=>fmt(v,0)+' kWh',
    series:[{name:'Measured',values:daily.generation_kwh.slice(s,di+1),color:(i)=>i===lab.length-1?'#ea580c':'#f59e0b'},{name:'Expected',values:daily.expected_kwh.slice(s,di+1),color:'var(--line-2)'}]});
  }else{
   const months=[...new Set(daily.date.map(x=>x.slice(0,7)))];
   const agg=k=>months.map(m=>sum(daily[k].filter((_,i)=>daily.date[i].startsWith(m))));
   const days=months.map(m=>daily.date.filter(x=>x.startsWith(m)).length);
   barChart(energy,{labels:months,height:220,group:true,gap:.4,label:'Monthly measured and expected generation',xLabel:i=>monthName(months[i]),tipTitle:i=>monthName(months[i])+' '+months[i].slice(0,4)+' · '+days[i]+' days recorded',fmtY:v=>fmt(v/1000,0)+' MWh',fmtTip:v=>fmt(v/1000,1)+' MWh',
    series:[{name:'Measured',values:agg('generation_kwh'),color:'#f59e0b'},{name:'Expected',values:agg('expected_kwh'),color:'var(--line-2)'}]});
  }
 }
 root.querySelectorAll('.seg [data-m]').forEach(b=>b.onclick=()=>{S.energyMode=b.dataset.m;drawEnergy();});
 drawEnergy();
 const a=data.assets[S.inverter],rp=a.replay[date()];
 set(root,'.sel-mae','Holdout MAE '+f1(a.comparisonMAE.XGBoost)+' kW');
 const ic=lineChart(root.querySelector('.inv-chart'),{labels:Array.from({length:N},(_,i)=>clock(i)),height:200,now:S.t,nowRef:()=>S.t,label:S.inverter+' actual and XGBoost expected output',
  series:[{name:'Actual',values:rp.actual,color:'#f59e0b',area:true,clip:true},{name:'XGBoost expected',values:rp.xgb,color:'#2563eb',dash:true}],fmtTip:v=>fmt(v,1)+' kW'});
 const wx=c.x.weather,py=c.x.pyranometers;
 const pc=lineChart(root.querySelector('.poa-chart'),{labels:Array.from({length:N},(_,i)=>clock(i)),height:210,now:S.t,nowRef:()=>S.t,label:'Irradiance components and pyranometer readings',
  series:[{name:'POA',values:wx.poa_w_m2,color:'#f97316',area:true},{name:'GHI',values:wx.ghi_w_m2,color:'#f59e0b'},{name:'DNI',values:wx.dni_w_m2,color:'#ef4444',width:1.5},{name:'DHI',values:wx.dhi_w_m2,color:'#60a5fa',width:1.5},
   ...Object.entries(py).map(([k,v],j)=>({name:k,values:v,color:j?'#0d9488':'#7c3aed',dash:true,width:1.4}))],fmtTip:v=>fmt(v,0)+' W/m²'});
 const iv=c.x.inverters[S.inverter],convHost=root.querySelector('.conv');
 convHost.innerHTML=`<svg viewBox="0 0 560 230" class="conv-svg" role="img" aria-label="${S.inverter} DC to AC conversion">
  <defs><linearGradient id="cvPv" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stop-color="#1e3a8a"/><stop offset="1" stop-color="#3b5bdb"/></linearGradient><clipPath id="cvClip"><rect x="392" y="140" width="150" height="56" rx="10"/></clipPath></defs>
  <g transform="translate(14 46)">${[0,1,2].map(r=>[0,1,2,3].map(q=>`<rect x="${q*24}" y="${r*30}" width="22" height="28" rx="3" fill="url(#cvPv)" stroke="#c7d2fe" stroke-width=".6"/>`).join('')).join('')}</g>
  <text x="14" y="34" class="cv-l">PV strings · DC</text>
  <path class="wire w-dc" d="M112 90 H206"/><path class="wire w-dc" d="M112 104 H206" />
  <rect x="206" y="44" width="148" height="112" rx="18" fill="var(--ink-card)"/>
  <text x="280" y="72" text-anchor="middle" fill="#fde68a" font-size="12" font-weight="750">${S.inverter}</text>
  <text x="280" y="88" text-anchor="middle" fill="#9aa6c4" font-size="9.5">${f0(data.assets[S.inverter].rated)} kW rated</text>
  <text x="280" y="122" text-anchor="middle" fill="#fff" font-size="24" font-weight="800" class="cv-eff">—</text>
  <text x="280" y="140" text-anchor="middle" fill="#9aa6c4" font-size="9.5">conversion efficiency</text>
  <g transform="translate(338 54)"><rect width="8" height="92" rx="4" fill="rgba(255,255,255,.12)"/><rect class="cv-therm" x="0" y="92" width="8" height="0" rx="4" fill="#f97316"/></g>
  <path class="wire w-ac" d="M354 90 H446"/><path class="wire w-ac" d="M354 104 H446"/><path class="wire w-ac" d="M354 118 H446"/>
  <g transform="translate(446 54)"><path d="M10 92 L30 0 L50 92 M18 56 H42 M14 74 H46 M30 0 V92" stroke="#64748b" stroke-width="2" fill="none"/></g>
  <text x="500" y="34" text-anchor="end" class="cv-l">Grid · 3-phase AC</text>
  <g clip-path="url(#cvClip)"><path class="sine" d="${Array.from({length:40},(_,k)=>(k?'L':'M')+(392+k*8)+' '+(168-18*Math.sin(k*8/18))).join('')}" stroke="#f59e0b" stroke-width="2" fill="none"/></g>
  <g class="cv-vals" font-size="11" fill="var(--text)">
   <text x="14" y="160" font-weight="750" class="cv-dcp">—</text><text x="14" y="176" fill="var(--muted)" class="cv-dc">—</text>
   <text x="280" y="184" text-anchor="middle" fill="var(--muted)" class="cv-temp">—</text>
   <text x="392" y="214" font-weight="750" class="cv-acp">—</text><text x="392" y="228" fill="var(--muted)" class="cv-ac">—</text></g>
  </svg><p class="note">Operating hours on this day ${f1(iv.operating_hours)} h · availability ${f0(Math.min(...iv.availability_pct))}–${f0(Math.max(...iv.availability_pct))}%.</p>`;
 const heatColor=u=>{u=clamp(u,0,1);if(u<.02)return 'var(--heat-low)';const stops=[[253,230,138],[245,158,11],[234,88,12]],k=u*2,i=Math.min(1,Math.floor(k)),f=k-i,a=stops[i],b=stops[i+1];return `rgb(${a.map((v,j)=>Math.round(v+(b[j]-v)*f)).join(',')})`;};
 return t=>{
  const ac=p.ac_kw[t];set(root,'.h-now',f0(ac));set(root,'.h-today',f0(c.cum[t]));
  const r=p.expected_kw[t]>0?ac/p.expected_kw[t]:null;
  set(root,'.p-lede',r==null?'The array is idle overnight. Scrub the replay to daylight hours to see live output.':'The array is producing '+f0(r*100)+'% of workbook expected output at '+clock(t)+'. Utilisation is shown per inverter block.');
  fieldHost.querySelectorAll('.inv-block').forEach(g=>{const id=g.dataset.inv,u=d.heat[id][t];g.classList.toggle('on',id===S.inverter);g.querySelectorAll('.cell').forEach(cl=>cl.setAttribute('fill',heatColor(u)));g.querySelector('.kw').textContent=f0(u*data.assets[id].rated)+' kW';});
  listHost.querySelectorAll('.inv-row').forEach(b=>{const u=d.heat[b.dataset.inv][t];b.querySelector('.kw').textContent=f0(u*data.assets[b.dataset.inv].rated)+' kW';b.querySelector('.tmp').textContent=f1(c.x.inverters[b.dataset.inv].temperature_c[t])+' °C';b.querySelector('.meter i').style.width=clamp(u*100,0,100)+'%';});
  ic.setNow(t);pc.setNow(t);
  const dcKw=iv.dc_voltage[t]*iv.dc_current[t]/1000,acKw=Math.sqrt(3)*iv.ac_voltage[t]*iv.ac_current[t]/1000,eff=dcKw>1?acKw/dcKw*100:null,on=dcKw>1;
  set(convHost,'.cv-eff',eff==null?'Idle':f1(Math.min(eff,100))+'%');set(root,'.conv-eff',eff==null?'No DC input':f1(Math.min(eff,100))+'% efficient');
  set(convHost,'.cv-dcp',f1(dcKw)+' kW DC');set(convHost,'.cv-dc',f0(iv.dc_voltage[t])+' V · '+f0(iv.dc_current[t])+' A');
  set(convHost,'.cv-acp',f1(acKw)+' kW AC');set(convHost,'.cv-ac',f0(iv.ac_voltage[t])+' V · '+f0(iv.ac_current[t])+' A');
  set(convHost,'.cv-temp','Cabinet '+f1(iv.temperature_c[t])+' °C · module '+f1(iv.module_c[t])+' °C');
  const th=clamp((iv.temperature_c[t]-20)/45,0,1)*92;const tr=convHost.querySelector('.cv-therm');tr.setAttribute('y',92-th);tr.setAttribute('height',th);
  convHost.querySelector('svg').classList.toggle('live',on);
 };
};

views.battery=root=>{
 const c=day(),{p}=c,sch=data.schedule.schedule||[],sd=data.schedule;
 const charged=sum(c.x.charge_kw)*STEP_H,discharged=sum(c.x.discharge_kw)*STEP_H,H=studioData.history;
 const segs=[];sch.forEach((row,i)=>{const m=row.charge_kwh>1e-5?'Charge':row.discharge_kwh>1e-5?'Discharge':null;if(!m)return;const l=segs.at(-1);if(l&&l.m===m&&l.e===i){l.e=i+1;l.k+=row[m.toLowerCase()+'_kwh'];}else segs.push({m,s:i,e:i+1,k:row[m.toLowerCase()+'_kwh']});});
 const schDate=sch[0]?.period.slice(0,10);
 root.innerHTML=`<div class="page-head" style="--accent:var(--battery)"><div><p class="eyebrow">Plant battery · ${f0(cfg.battery_kwh)} kWh · ${f0(cfg.charge_kw)} kW charge / ${f0(cfg.discharge_kw)} kW discharge</p><h1>Battery</h1><p class="lede b-lede">—</p></div>
 <div class="head-stats"><div><span>Stored</span><strong class="h-st">—</strong><small>kWh</small></div><div><span>Power</span><strong class="h-pw">—</strong><small>kW</small></div><div><span>Round-trip efficiency</span><strong>${f0(cfg.battery_efficiency*100)}</strong><small>% config</small></div></div></div>
 <div class="bento">
 <section class="tile span-5 batt-main" aria-label="State of charge">
  ${head('batt','State of charge','Measured every 15 minutes in the workbook','<span class="state-pill"><i></i><span class="st">—</span></span>','color:var(--battery)')}
  <div class="batt-stage"><div class="battery3d" role="img" aria-label="Battery state of charge"><div class="batt-scale"><span>100</span><span>75</span><span>50</span><span>25</span><span>0</span></div><div class="cap"></div><div class="shell"><div class="fill"></div><div class="shine"></div><div class="bubbles">${[12,30,48,66,84].map((l,i)=>`<i style="left:${l}%;animation-delay:${i*.45}s"></i>`).join('')}</div></div>
   <div class="pct"><span class="soc">0</span><small>%</small></div><div class="sub">— kWh of ${f0(cfg.battery_kwh)}</div>
   <div class="reserve" style="bottom:${6+(cfg.reserve_kwh/cfg.battery_kwh)*246}px"><span>Reserve ${f0(cfg.reserve_kwh/cfg.battery_kwh*100)}%</span></div></div>
  <div class="batt-facts"><div class="fact"><span class="eta-l">Estimate</span><strong class="eta">—</strong><em class="eta-s">at current rate</em></div><div class="fact"><span>Usable above reserve</span><strong class="usable">—</strong><em>${f0(cfg.reserve_kwh)} kWh minimum reserve</em></div><div class="fact"><span>Charged today</span><strong>${f0(charged)} kWh</strong><em>Discharged ${f0(discharged)} kWh</em></div></div></div>
 </section>
 <section class="tile span-7" aria-label="Charge and discharge">
  ${head('pulse','Charge &amp; discharge',esc(longDate(date()))+' · state of charge and battery power',legend([['State of charge','#7c3aed'],['Charge kW','#8b5cf6'],['Discharge kW','#60a5fa']]))}
  <div class="soc-chart"></div><div class="rate-chart" style="margin-top:4px"></div>
 </section>
 <section class="tile span-5" aria-label="Reserve">
  ${head('shield','Minimum reserve','Configured energy the dispatch model never draws below','<span class="mid" style="font-size:22px">'+f0(cfg.reserve_kwh/cfg.battery_kwh*100)+'%</span>','color:var(--battery)')}
  <div class="track"><i class="tr-fill"></i><b class="tr-knob"></b><span style="position:absolute;left:${cfg.reserve_kwh/cfg.battery_kwh*100}%;top:-5px;bottom:-5px;border-left:2px dashed var(--battery)"></span></div>
  <div class="ticks"><span>0%</span><span>25%</span><span>50%</span><span>75%</span><span>100%</span></div>
  <div class="kv" style="margin-top:14px"><div>Kept as reserve<strong>${f0(cfg.reserve_kwh)} kWh</strong></div><div>Full-rate discharge time<strong class="fr">—</strong></div><div>Terminal reserve in plan<strong>${f0(sd.terminal_reserve_kwh)} kWh</strong></div></div>
 </section>
 <section class="tile span-7" aria-label="Next-day battery plan">
  ${head('calendar','Advisory dispatch · '+(schDate?esc(longDate(schDate)):'unavailable'),'Mixed-integer linear programme · 15-minute plan · advisory only',legend([['Planned SoC','#7c3aed'],['Charge','#8b5cf6'],['Discharge','#60a5fa']]))}
  ${sch.length?'<div class="plan-chart"></div>':`<div class="unavail"><strong>No feasible schedule</strong>${esc(sd.error||'The optimiser did not return a plan.')}</div>`}
  <div class="bento" style="gap:12px;margin-top:6px;grid-template-columns:repeat(2,minmax(0,1fr))"><div><table class="seg-table"><thead><tr><th>Action</th><th>Window</th><th>Energy</th></tr></thead><tbody>${segs.slice(0,6).map(s=>`<tr><td><span class="mode-dot" style="background:${s.m==='Charge'?'#8b5cf6':'#60a5fa'}"></span>${s.m}</td><td>${clock(s.s)}–${clock(s.e)}</td><td>${f0(s.k)} kWh</td></tr>`).join('')||'<tr><td colspan="3">Hold state all day</td></tr>'}</tbody></table></div>
  <div class="kv"><div>Planned throughput<strong>${f0(sd.battery_throughput_kwh)} kWh</strong></div><div>Plan cost<strong>${inr(sd.cost)}</strong></div><div>Without battery plan<strong>${inr(sd.baseline_cost)}</strong></div><div>Modelled saving<strong style="color:var(--good)">${inr(sd.baseline_cost-sd.cost)} · ${f0((1-sd.cost/sd.baseline_cost)*100)}%</strong></div></div></div>
 </section>
 <section class="tile span-7" aria-label="Battery history">
  ${head('chart','Daily battery throughput',H.date.length+' workbook days · kWh charged and discharged',legend([['Charged','#8b5cf6'],['Discharged','#60a5fa']]))}
  <div class="bh"></div>
 </section>
 <section class="tile span-5" aria-label="Inverter temperatures">
  ${head('cpu','Inverter peak temperature','Daily maximum cabinet temperature while producing · °C',legend(Object.keys(H.inverter_tmax).map((k,j)=>[k,['#f59e0b','#ef4444','#7c3aed','#0d9488'][j]])))}
  <div class="itemp"></div>
 </section></div>`;
 const lab=Array.from({length:N},(_,i)=>clock(i));
 const sc=lineChart(root.querySelector('.soc-chart'),{labels:lab,height:150,now:S.t,nowRef:()=>S.t,min:0,max:100,ticks:2,label:'Battery state of charge in percent',fmtY:v=>fmt(v,0)+'%',refLine:cfg.reserve_kwh/cfg.battery_kwh*100,refText:'Reserve '+f0(cfg.reserve_kwh/cfg.battery_kwh*100)+'%',refColor:'#7c3aed',
  series:[{name:'State of charge',values:p.soc_kwh.map(v=>v/cfg.battery_kwh*100),color:'#7c3aed',area:true,clip:true,fmt:v=>fmt(v,0)+'%'},{name:'SoC (rest of day)',values:p.soc_kwh.map(v=>v/cfg.battery_kwh*100),color:'#c4b5fd',dash:true,noTip:true}]});
 barChart(root.querySelector('.rate-chart'),{labels:lab,height:120,gap:.18,min:-cfg.discharge_kw,max:cfg.charge_kw,ticks:2,label:'Battery charge and discharge power',xTicks:5,fmtY:v=>fmt(v,0),fmtTip:v=>fmt(v,0)+' kW',
  series:[{name:'Battery power (kW, + charging)',values:c.batt,color:(i,v)=>v>=0?'#8b5cf6':'#60a5fa'}],extra:({x,T,B})=>`<line class="rate-now" x1="${x(S.t)}" x2="${x(S.t)}" y1="${T}" y2="${B}" stroke="var(--text)" stroke-dasharray="2 3" opacity=".5"/>`});
 if(sch.length){
  const sl=sch.map(r=>r.period.slice(11,16));
  lineChart(root.querySelector('.plan-chart'),{labels:sl,height:150,min:0,max:cfg.battery_kwh,ticks:2,label:'Planned battery state of charge for the next day',fmtY:v=>fmt(v,0),xTicks:5,tipTitle:i=>longDate(schDate)+' · '+sl[i],
   series:[{name:'Planned SoC',values:sch.map(r=>r.soc_kwh),color:'#7c3aed',area:true,fmt:v=>fmt(v,0)+' kWh'},{name:'Charge',values:sch.map(r=>r.charge_kwh/STEP_H),color:'#8b5cf6',width:1.4,fmt:v=>fmt(v,0)+' kW'},{name:'Discharge',values:sch.map(r=>r.discharge_kwh/STEP_H),color:'#60a5fa',width:1.4,fmt:v=>fmt(v,0)+' kW'}]});
 }
 const hi=H.date.indexOf(date());
 barChart(root.querySelector('.bh'),{labels:H.date,height:190,gap:.15,label:'Daily battery charge and discharge',xTicks:7,xLabel:i=>monthName(H.date[i].slice(0,7))+' '+H.date[i].slice(8),tipTitle:i=>longDate(H.date[i]),fmtTip:v=>fmt(Math.abs(v),0)+' kWh',
  series:[{name:'Charged',values:H.battery_charge,color:i=>i===hi?'#5b21b6':'#8b5cf6'},{name:'Discharged',values:H.battery_discharge.map(v=>-v),color:i=>i===hi?'#1d4ed8':'#60a5fa'}]});
 lineChart(root.querySelector('.itemp'),{labels:H.date,height:190,label:'Daily peak inverter temperature',xTicks:4,xLabel:i=>monthName(H.date[i].slice(0,7)),tipTitle:i=>longDate(H.date[i]),min:Math.floor(Math.min(...Object.values(H.inverter_tmax).flat().filter(Number.isFinite))-2),fmtTip:v=>fmt(v,1)+' °C',
  series:Object.entries(H.inverter_tmax).map(([k,v],j)=>({name:k,values:v,color:['#f59e0b','#ef4444','#7c3aed','#0d9488'][j],width:1.4}))});
 const stage=root.querySelector('.batt-main');
 return t=>{
  const soc=p.soc_kwh[t],pct=soc/cfg.battery_kwh*100,b=c.batt[t];
  const fill=stage.querySelector('.fill');fill.style.height=`calc(${clamp(pct,0,100)}% - ${pct>=99?12:6}px)`;fill.classList.toggle('full',pct>=99);
  set(stage,'.soc',f0(pct));stage.querySelector('.pct').classList.toggle('low',pct<45);
  const sub=stage.querySelector('.sub');sub.textContent=f0(soc)+' kWh of '+f0(cfg.battery_kwh);sub.classList.toggle('low',pct<55);
  stage.classList.toggle('charging',b>1);stage.classList.toggle('discharging',b<-1);
  const st=b>1?'Charging +'+f0(b)+' kW':b<-1?'Discharging '+f0(-b)+' kW':pct>=99.5?'Full':pct<=cfg.reserve_kwh/cfg.battery_kwh*100+.5?'At reserve':'Holding';
  set(stage,'.st',st);
  const eta=b>1?(cfg.battery_kwh-soc)/b:b<-1?(soc-cfg.reserve_kwh)/-b:null,hm=h=>h<1/60?'now':Math.floor(h)+' h '+String(Math.round(h%1*60)).padStart(2,'0')+' min';
  set(stage,'.eta-l',b>1?'Full in':b<-1?'Reserve in':'Estimate');set(stage,'.eta',eta==null?'—':hm(eta));set(stage,'.eta-s',b>1?'at the current charge rate':b<-1?'at the current discharge rate':'battery is not moving');
  set(stage,'.usable',f0(Math.max(0,soc-cfg.reserve_kwh))+' kWh');
  set(root,'.h-st',f0(soc));set(root,'.h-pw',(b>0?'+':'')+f0(b));
  set(root,'.b-lede',b>1?'Charging from solar surplus at '+clock(t)+'. Stored energy is '+f0(pct)+'% of capacity.':b<-1?'Discharging to support the plant at '+clock(t)+'. '+f0(Math.max(0,soc-cfg.reserve_kwh))+' kWh remain above reserve.':'Holding at '+f0(pct)+'% at '+clock(t)+'.');
  root.querySelector('.tr-fill').style.width=pct+'%';root.querySelector('.tr-knob').style.left=pct+'%';
  set(root,'.fr',hm(Math.max(0,soc-cfg.reserve_kwh)/cfg.discharge_kw)+' at '+f0(cfg.discharge_kw)+' kW');
  sc.setNow(t);
  const rn=root.querySelector('.rate-now'),rs=root.querySelector('.rate-chart svg');if(rn&&rs){const W=rs.viewBox.baseVal.width,slot=(W-38-6)/N,px=38+slot*(t+.5);rn.setAttribute('x1',px);rn.setAttribute('x2',px);}
 };
};

views.billing=root=>{
 const daily=data.daily,di=dayIdx(),dt=date(),month=dt.slice(0,7);
 const H=HM(),idx=daily.date.map((x,i)=>i).filter(i=>daily.date[i].startsWith(month)&&i<=di);
 const pick=k=>idx.map(i=>(H[k]??daily[k])[i]),M=k=>sum(pick(k));
 const months=[...new Set(daily.date.map(x=>x.slice(0,7)))];
 const mAgg=(m,k)=>sum((H[k]??daily[k]).filter((_,i)=>daily.date[i].startsWith(m)));
 const prevM=months[months.indexOf(month)-1];
 const prevIdx=prevM?daily.date.map((x,i)=>i).filter(i=>daily.date[i].startsWith(prevM)).slice(0,idx.length):[];
 const prevSave=sum(prevIdx.map(i=>H.saving[i]));
 const saved=M('saving'),imp=M('import_kwh'),exp=M('export_kwh'),cost=M('import_cost'),rev=M('export_credit'),net=cost-rev,without=M('demand_cost');
 const totalSaved=sum(H.saving);
 root.innerHTML=`<div class="page-head" style="--accent:var(--good)"><div><p class="eyebrow">Time-of-use tariff · import ₹${fmt(Math.min(...day().x.import_rate),2)}–${fmt(Math.max(...day().x.import_rate),2)}/kWh · export ₹${fmt(day().x.export_rate[0],2)}/kWh</p><h1>Billing</h1>
  <p class="lede">${monthName(month)} to ${esc(longDate(dt))}: ${net<0?'export credit exceeded import cost, a net credit of '+inr(-net)+'.':'net energy cost '+inr(net)+', '+f0(without>0?(1-net/without)*100:0)+'% below the same load without solar.'}</p></div>
  <div style="display:flex;gap:8px;align-items:center"><span class="badge">${icon.calendar.replace('<svg','<svg width="13" height="13" style="fill:none;stroke:currentColor;stroke-width:1.6"')} ${monthName(month)} ${month.slice(0,4)} · ${idx.length} days</span><a class="btn dark" href="/downloads/final-solar-workbook.xlsx" download>${icon.down} Workbook statement</a></div></div>
 <div class="bento">
  <section class="tile span-3 lift stat"><div class="lbl">Saved this month<span class="arrow" style="color:var(--good)">${icon.arrowUp}</span></div><div class="mid sv">₹0</div><div class="sub">${prevM?(saved>=prevSave?'+':'')+f1((saved-prevSave)/(prevSave||1)*100)+'% vs first '+idx.length+' days of '+monthName(prevM):'Avoided import value'}</div>${spark(pick('savings'),'#16a34a',200,30,false)}</section>
  <section class="tile span-3 lift stat"><div class="lbl">Grid import<span class="arrow" style="color:var(--grid-ink)">${icon.arrowDown}</span></div><div class="mid"><span class="im">0</span><small>MWh</small></div><div class="sub">${inr(cost)} at time-of-use rates</div></section>
  <section class="tile span-3 lift stat"><div class="lbl">Export credit<span class="arrow" style="color:var(--solar)">${icon.arrowUp}</span></div><div class="mid"><span class="ex">0</span><small>MWh</small></div><div class="sub">${inr(rev)} credited at the export tariff</div></section>
  <section class="tile span-3 ink stat" style="overflow:hidden"><span class="glow-amber"></span><div class="lbl">Net energy bill<span class="badge dark" style="background:rgba(251,191,36,.15);border:0">month to date</span></div><div class="mid nt">₹0</div><div class="sub">vs ${inr(without)} without solar</div><div class="progress"><i style="width:${without>0?clamp(net/without*100,0,100):0}%"></i></div></section>
  <section class="tile span-7 ink"><div class="tile-head"><span class="ico">${icon.leaf}</span><div><h2>Savings by month</h2><p>Bill without solar minus actual bill · ${months.length} months</p></div><div class="right"><div style="text-align:right"><div class="mid">${inrK(totalSaved)}</div><span style="font-size:11px;color:#4ade80">${daily.date.length} days recorded</span></div></div></div><div class="sav"></div></section>
  <section class="tile span-5">${head('grid','Grid balance',monthName(month)+' · kWh per day',legend([['Export','#f59e0b'],['Import','#475569']]))}<div class="mid" style="font-size:20px">${exp>=imp?'+':'−'}${f0(Math.abs(exp-imp))}<small>kWh net ${exp>=imp?'exporter':'importer'} this month</small></div><div class="gb"></div></section>
  <section class="tile span-7">${head('clock','Tariff timeline',esc(longDate(dt))+' · time-of-use import rate and grid import per 15 min','<span class="badge solar tou-now">—</span>')}<div class="tar"></div><div class="tariff"></div><div class="tariff-legend"><span>00:00</span><span>06:00</span><span>12:00</span><span>18:00</span><span>24:00</span></div><div class="legend-row tou-key" style="margin-top:8px"></div></section>
  <section class="tile span-5">${head('doc','Monthly statements','Import cost minus export credit','<a class="btn" href="#revenue">Revenue analytics '+icon.arrowUp+'</a>')}<div class="stmts">${months.slice().reverse().map(m=>{const n=mAgg(m,'import_cost')-mAgg(m,'export_credit');return `<div class="invoice"><span class="ico">${icon.doc}</span><span><b>${monthName(m)} ${m.slice(0,4)}</b><small>${f0(mAgg(m,'import_kwh'))} kWh in · ${f0(mAgg(m,'export_kwh'))} kWh out · ${daily.date.filter(x=>x.startsWith(m)).length} days</small></span><span><strong>${inr(n)}</strong><em style="color:var(--good)">saved ${inrK(mAgg(m,'saving'))}</em></span></div>`;}).join('')}</div></section>
  <section class="tile span-12">${head('bolt','Next-day dispatch economics','MILP advisory plan · '+esc(data.schedule.currency_basis||''),'<a class="btn" href="#grid">Battery schedule '+icon.arrowUp+'</a>')}
   <div class="bento" style="grid-template-columns:repeat(4,minmax(0,1fr));gap:12px">
   <div class="fact"><span>Plan cost</span><strong>${inr(data.schedule.cost)}</strong><em>Energy + demand + cycling</em></div>
   <div class="fact"><span>Baseline without plan</span><strong>${inr(data.schedule.baseline_cost)}</strong><em>Same profiles, no battery dispatch</em></div>
   <div class="fact"><span>Modelled saving</span><strong style="color:var(--good)">${inr(data.schedule.baseline_cost-data.schedule.cost)}</strong><em>${f0((1-data.schedule.cost/data.schedule.baseline_cost)*100)}% lower · advisory only</em></div>
   <div class="fact"><span>Cost breakdown</span><strong style="font-size:13px">Energy ${inrK(data.schedule.breakdown.energy)} · Demand ${inrK(data.schedule.breakdown.demand)}</strong><em>Cycling ${inr(data.schedule.breakdown.cycling)}</em></div></div></section>
 </div>`;
 countUp(root.querySelector('.sv'),saved,0,'₹');countUp(root.querySelector('.im'),imp/1000,1);countUp(root.querySelector('.ex'),exp/1000,1);countUp(root.querySelector('.nt'),Math.abs(net),0,net<0?'−₹':'₹');
 const ms=months.map(m=>mAgg(m,'saving')),cur=months.indexOf(month);
 barChart(root.querySelector('.sav'),{labels:months,height:210,gap:.3,label:'Savings by month',xLabel:i=>monthName(months[i]),fmtY:v=>inrK(v),fmtTip:v=>inr(v),tipTitle:i=>monthName(months[i])+' '+months[i].slice(0,4)+' · '+daily.date.filter(x=>x.startsWith(months[i])).length+' days',
  series:[{name:'Saved',values:ms,color:i=>i===cur?'#4ade80':'#16a34a'}]});
 const gl=idx.map(i=>daily.date[i]);
 barChart(root.querySelector('.gb'),{labels:gl,height:180,gap:.25,label:'Daily export and import for the month',xTicks:6,xLabel:i=>gl[i].slice(8),tipTitle:i=>longDate(gl[i]),fmtTip:v=>fmt(Math.abs(v),0)+' kWh',
  series:[{name:'Export',values:pick('export_kwh'),color:'#f59e0b'},{name:'Import',values:pick('import_kwh').map(v=>-v),color:'#475569'}]});
 const x=day().x,tiers=[...new Set(x.import_rate)].sort((a,b)=>a-b),tc=['#86efac','#fde68a','#fb923c','#1e293b'],tname=['Off-peak','Standard','Shoulder','Peak'];
 const tcol=r=>tc[Math.round(tiers.indexOf(r)*(tc.length-1)/Math.max(1,tiers.length-1))],tnm=r=>tname[Math.round(tiers.indexOf(r)*(tname.length-1)/Math.max(1,tiers.length-1))];
 const lab=Array.from({length:N},(_,i)=>clock(i));
 barChart(root.querySelector('.tar'),{labels:lab,height:220,gap:.15,label:'Grid import coloured by time-of-use tariff',xTicks:1,xLabel:()=>'',fmtTip:v=>fmt(v,0)+' kW',tipTitle:i=>lab[i]+' · '+tnm(x.import_rate[i])+' ₹'+fmt(x.import_rate[i],2)+'/kWh',
  series:[{name:'Grid import',values:x.import_kw,color:i=>tcol(x.import_rate[i])},{name:'Solar export',values:x.export_kw.map(v=>-v),color:'#f59e0b'}]});
 root.querySelector('.tariff').innerHTML=Array.from({length:24},(_,h)=>{const r=x.import_rate[h*4];return `<i title="${clock(h*4)} · ${tnm(r)} ₹${fmt(r,2)}/kWh" style="background:${tcol(r)}"></i>`;}).join('');
 root.querySelector('.tou-key').innerHTML=tiers.map(r=>`<span><i style="background:${tcol(r)}"></i>${tnm(r)} ₹${fmt(r,2)}</span>`).join('')+`<span><i style="background:#f59e0b"></i>Export ₹${fmt(x.export_rate[0],2)}</span>`;
 const peak=tiers.at(-1),pk=x.import_rate.map((r,i)=>r===peak?i:-1).filter(i=>i>=0);
 set(root,'.tou-now','Peak '+clock(pk[0])+'–'+clock(pk.at(-1)+1)+' · ₹'+fmt(peak,2));
 return null;
};

/* ---------- controller ---------- */
function render(){
 hideTip();
 studio.classList.toggle('enter',S.first);
 S.update=views[S.view](studio);
 S.update?.(S.t);
 syncChrome();
 S.first=false;
}
function rerenderKeepT(){const y=scrollY;S.first=false;render();scrollTo(0,y);}
function syncChrome(){
 const p=day().p;
 $('scrubOut').value=clock(S.t);$('scrub').value=S.t;
 $('liveText').textContent=clock(S.t)+' · '+f0(p.ac_kw[S.t])+' kW';
 $('replayBar').hidden=S.view==='billing';
}
function tick(){
 if(S.t>=N-1){pause();return;}
 S.t++;S.update?.(S.t);syncChrome();
}
function play(){
 if(S.t>=N-1)S.t=Math.max(0,day().first-2);
 S.playing=true;document.body.classList.add('playing');
 $('playLabel').textContent='Pause';$('playBtn').setAttribute('aria-label','Pause replay');$('playIcon').innerHTML='<path d="M4.5 3h2.5v10H4.5zM9 3h2.5v10H9z"/>';
 clearInterval(S.timer);S.timer=setInterval(tick,reduced.matches?900:380);
}
function pause(){
 S.playing=false;document.body.classList.remove('playing');clearInterval(S.timer);
 $('playLabel').textContent='Play';$('playBtn').setAttribute('aria-label','Play replay');$('playIcon').innerHTML='<path d="M5 3.5v9l7.5-4.5z"/>';
}
$('playBtn').onclick=()=>S.playing?pause():play();
$('restartBtn').onclick=()=>{S.t=Math.max(0,day().first-2);S.update?.(S.t);syncChrome();play();};
$('scrub').oninput=e=>{pause();S.t=Number(e.target.value);S.update?.(S.t);syncChrome();};
document.addEventListener('visibilitychange',()=>{if(document.hidden&&S.playing)pause();});

function transition(fn){
 if(document.startViewTransition&&!reduced.matches){try{const vt=document.startViewTransition(fn);vt.ready.catch(()=>{});vt.finished.catch(()=>{});}catch{fn();}}else fn();
}
window.SolarStudio={
 show(view){const changed=view!==S.view||!studio.childElementCount;S.view=view;if(changed){S.first=true;transition(()=>{render();scrollTo({top:0});});}else rerenderKeepT();$('dock').hidden=false;},
 hide(){pause();$('dock').hidden=true;hideTip();},
 dateChanged(){S.first=true;render();},
 resize(){if(!$('studio').hidden)rerenderKeepT();},
 themeChanged(){if(!$('studio').hidden)rerenderKeepT();}
};
SolarRouter.readRoute();
})();
