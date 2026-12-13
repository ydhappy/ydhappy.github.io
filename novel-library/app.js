const app=document.getElementById('app');
const $=id=>document.getElementById(id);
let works=[],current=null,chapterCache={};
const store={
 get(k,d){try{return JSON.parse(localStorage.getItem(k))??d}catch{return d}},
 set(k,v){localStorage.setItem(k,JSON.stringify(v))}
};
let settings=store.get('reader-settings',{size:17,lh:1.8,theme:'light',font:'serif'});
function applySettings(){
 document.body.dataset.theme=settings.theme;
 document.documentElement.style.setProperty('--reader-size',settings.size+'px');
 document.documentElement.style.setProperty('--reader-lh',settings.lh);
 $('fontSize').value=settings.size;$('lineHeight').value=settings.lh;$('theme').value=settings.theme;$('fontFamily').value=settings.font;
 store.set('reader-settings',settings);
}
async function loadWorks(){if(!works.length)works=await(await fetch('data/works.json')).json();return works}
function progress(slug){return store.get('progress-'+slug,{last:null,ratio:0,read:[]})}
function saveProgress(slug,p){store.set('progress-'+slug,p)}
function esc(s){return s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
async function home(){
 current=null;document.body.classList.remove('ui-hidden');$('crumb').textContent='소설 서재';
 const list=await loadWorks();
 app.innerHTML='<h1>소설 서재</h1>'+list.map(w=>{
  const p=progress(w.slug),pct=Math.round((p.read.length/w.total)*100);
  return `<button class="work" data-work="${w.slug}"><h2>${esc(w.title)}</h2><div class="meta">게임 《${esc(w.game)}》 · ${w.volumes.length}권 ${w.total}화</div>${w.intro?`<p class="intro">${esc(w.intro)}</p>`:''}<div class="progress"><i style="width:${pct}%"></i></div><div class="meta">${p.last?`이어읽기 ${p.last}화 · `:''}읽음 ${p.read.length}/${w.total}화 (${pct}%)</div></button>`;
 }).join('');
 app.querySelectorAll('[data-work]').forEach(b=>b.onclick=()=>{location.hash='#/'+b.dataset.work});
 window.scrollTo(0,0);
}
async function toc(slug){
 const w=(await loadWorks()).find(x=>x.slug===slug);if(!w)return home();
 current={work:w,chapter:null};document.body.classList.remove('ui-hidden');$('crumb').textContent=w.title;
 const p=progress(slug);
 app.innerHTML=`<h1>${esc(w.title)}</h1><p class="meta">${w.volumes.length}권 ${w.total}화 · 읽음 ${p.read.length}화</p>
 ${p.last?`<p><button id="continueBtn">이어읽기 ${p.last}화</button></p>`:''}
 <input class="search" id="search" type="search" placeholder="화 제목 검색" aria-label="화 제목 검색"><div id="volumes"></div>`;
 const render=q=>{
  $('volumes').innerHTML=w.volumes.map(v=>{
   const chs=v.chapters.filter(c=>!q||c.title.includes(q)||String(c.number)===q);
   if(!chs.length)return'';
   return `<details ${q||v.chapters.some(c=>c.number===p.last)?'open':''}><summary>${v.volume}권</summary>`+
    chs.map(c=>`<button class="chapter ${p.read.includes(c.number)?'read':''} ${c.number===p.last?'current':''}" data-ch="${c.number}"><span class="num">${c.number}화</span><span>${esc(c.title)}</span>${c.number===p.last?'<span class="badge">읽는 중</span>':p.read.includes(c.number)?'<span class="badge">읽음</span>':''}</button>`).join('')+'</details>';
  }).join('')||'<p class="meta">검색 결과가 없습니다.</p>';
  $('volumes').querySelectorAll('[data-ch]').forEach(b=>b.onclick=()=>{location.hash=`#/${slug}/${b.dataset.ch}`});
 };
 render('');$('search').oninput=e=>render(e.target.value.trim());
 const cb=$('continueBtn');if(cb)cb.onclick=()=>{location.hash=`#/${slug}/${p.last}`};
 window.scrollTo(0,0);
}

function renderBody(body){
 let text=String(body||'').replace(/\r\n?/g,'\n').replace(/[ \t]+\n/g,'\n').replace(/\n{3,}/g,'\n\n').trim();
 if(!text)return '';
 // 따옴표 안의 문단 경계(긴 대사·생각이 두 문단에 걸친 경우)는 문단을 나누지 않는다.
 text=text.replace(/“[^”]*”|‘[^’]*’/g,m=>m.replace(/\n\s*\n/g,'\n'));
 const blocks=[];
 // 생각 도입 문장(…생각했다. / 속으로 …) 다음 문장은 생각 문장으로 줄을 바꾼다.
 const thoughtIntro=/(생각했다|생각하며|생각에 잠겼다|생각이 들었다|속으로[^.!?…]*|마음속으로[^.!?…]*|머릿속으로[^.!?…]*|혼잣말로[^.!?…]*|되뇌었다|다짐했다|중얼거렸다)[.!?…]?$/;
 for(const para of text.split(/\n\s*\n/)){
  const p=para.trim(); if(!p)continue;
  if(p.startsWith('>')){blocks.push(`<p class="message">${esc(p.replace(/^>\s*/gm,'')).replace(/\n/g,'<br>')}</p>`);continue;}
  if(/^[*\-—·\s]{3,}$/.test(p)){blocks.push('<p class="scene-break">* * *</p>');continue;}
  // 말(“…” 대화문)과 생각(‘…’ 문장, 생각 도입 뒤 문장)은 서술과 분리해 각각 새 줄로 표시한다.
  const tokens=p.split(/(“[^”]*”|‘[^’]*’|"[^"]*")/g).filter(s=>s!==undefined&&s!=='');
  let buf='',thoughtNext=false;
  const flush=()=>{const s=buf.trim();if(s)blocks.push(`<p>${esc(s).replace(/\n/g,'<br>')}</p>`);buf='';};
  const pushNarration=t=>{
   // 원본의 홑 줄바꿈도 문단 경계로 지킨다.
   const parts=t.split('\n');
   parts.forEach((part,pi)=>{
   if(pi>0)flush();
   const sentences=part.match(/[^.!?…]+[.!?…]+|[^.!?…]+|[.!?…]+/g)||[];
   for(const raw of sentences){
    const s=raw.trim(); if(!s)continue;
    if(/^[.!?…]+$/.test(s)){ // 인용 뒤 마침표 등 문장부호만 남은 조각은 앞 문장에 붙인다.
     if(buf)buf+=s;
     else if(blocks.length)blocks[blocks.length-1]=blocks[blocks.length-1].replace(/<\/p>$/,esc(s)+'</p>');
     else buf=s;
     continue;
    }
    if(thoughtNext){flush();blocks.push(`<p class="thought">${esc(s)}</p>`);thoughtNext=false;continue;}
    buf+=(buf&&!/\s$/.test(buf)?' ':'')+s;
    if(thoughtIntro.test(s))thoughtNext=true;
   }
   });
  };
  for(const tok of tokens){
   if(/^[“"]/.test(tok)){flush();thoughtNext=false;blocks.push(`<p class="dialogue">${esc(tok.trim()).replace(/\n/g,'<br>')}</p>`);}
   else if(/^‘/.test(tok)){
    const inner=tok.slice(1,-1).trim();
    if(/[.!?…]$/.test(inner)||inner.length>=10||(inner.length>=5&&/(요|다|라|까|네|자)$/.test(inner))){flush();thoughtNext=false;blocks.push(`<p class="thought">${esc(tok.trim()).replace(/\n/g,'<br>')}</p>`);}
    else pushNarration(tok);
   }
   else pushNarration(tok);
  }
  flush();
 }
 return blocks.join('');
}
async function chapter(slug,num,restore=true){
 const w=(await loadWorks()).find(x=>x.slug===slug);if(!w)return home();
 const vol=w.volumes.find(v=>v.chapters.some(c=>c.number===num));if(!vol)return toc(slug);
 const key=slug+'-'+vol.volume;
 if(!chapterCache[key])chapterCache[key]=await(await fetch(`data/${slug}/vol-${String(vol.volume).padStart(2,'0')}.json`)).json();
 const c=chapterCache[key].find(x=>x.number===num);
 current={work:w,chapter:num};document.title=`${num}화 ${c.title} · ${w.title}`;$('crumb').textContent=`${w.title} · ${num}화`;
 const paras=renderBody(c.body);
 app.innerHTML=`<article class="${settings.font}"><p class="meta">${vol.volume}권 · ${num}화</p><h1>${esc(c.title)}</h1>${paras}</article>`;
 const p=progress(slug);
 const same=p.last===num;
 p.last=num;saveProgress(slug,p);
 requestAnimationFrame(()=>{
  if(restore&&same&&p.ratio>0.01){const h=document.documentElement.scrollHeight-innerHeight;window.scrollTo(0,h*p.ratio)}
  else window.scrollTo(0,0);
 });
}
let saveTimer;
addEventListener('scroll',()=>{
 if(!current?.chapter)return;clearTimeout(saveTimer);
 saveTimer=setTimeout(()=>{const h=document.documentElement.scrollHeight-innerHeight;const p=progress(current.work.slug);p.ratio=h>0?scrollY/h:0;if(p.ratio>0.7&&!p.read.includes(current.chapter))p.read.push(current.chapter);saveProgress(current.work.slug,p)},150);
},{passive:true});
function move(delta){
 if(!current?.chapter)return;
 const n=current.chapter+delta;
 if(n>=1&&n<=current.work.total)location.hash=`#/${current.work.slug}/${n}`;
}
$('prevBtn').onclick=()=>move(-1);$('nextBtn').onclick=()=>move(1);
$('tocBtn').onclick=()=>{if(current)location.hash='#/'+current.work.slug};
$('homeBtn').onclick=()=>{location.hash='#/'};
$('settingsBtn').setAttribute('aria-expanded','false');$('settingsBtn').onclick=()=>{const s=$('settings');s.hidden=!s.hidden;$('settingsBtn').setAttribute('aria-expanded',String(!s.hidden))};
$('settingsClose').onclick=()=>{$('settings').hidden=true};
$('fontSize').oninput=e=>{settings.size=+e.target.value;applySettings()};
$('lineHeight').oninput=e=>{settings.lh=+e.target.value;applySettings()};
$('theme').onchange=e=>{settings.theme=e.target.value;applySettings()};
$('fontFamily').onchange=e=>{settings.font=e.target.value;applySettings();const a=document.querySelector('article');if(a)a.className=settings.font};
app.addEventListener('click',e=>{
 if(!current?.chapter)return;
 if(e.target.closest('button,a,input,select,summary'))return;
 document.body.classList.toggle('ui-hidden');
});
let touch=null;
addEventListener('touchstart',e=>{const t=e.changedTouches[0];touch={x:t.clientX,y:t.clientY,time:Date.now()}},{passive:true});
addEventListener('touchend',e=>{
 if(!touch||!current?.chapter)return;const t=e.changedTouches[0];
 const dx=t.clientX-touch.x,dy=t.clientY-touch.y;
 if(Date.now()-touch.time<900&&Math.abs(dx)>60&&Math.abs(dx)>Math.abs(dy)*1.5)move(dx<0?1:-1);
 touch=null;
},{passive:true});
addEventListener('keydown',e=>{if(e.target.closest('input,select,textarea'))return;if(e.key==='ArrowRight')move(1);if(e.key==='ArrowLeft')move(-1)});
async function route(){
 const parts=location.hash.replace(/^#\//,'').split('/').filter(Boolean);
 if(parts.length===2)await chapter(parts[0],+parts[1]);
 else if(parts.length===1)await toc(parts[0]);
 else await home();
}
addEventListener('hashchange',route);
applySettings();route().catch(()=>{app.innerHTML='<h1>불러오지 못했습니다</h1><p class="meta">네트워크를 확인하고 새로고침해 주세요.</p>'});
