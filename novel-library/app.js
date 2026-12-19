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
// ── 화면 머리말(타이틀·OG·설명) 동적 갱신 ────────────────────────────────
// 서재 기본값을 시작 시점에 보관해 두고, 화를 열면 그 화에 맞게 바꿨다가 되돌린다.
const headDefault=(()=>{
 const get=(sel,attr)=>{const el=document.head.querySelector(sel);return el?el.getAttribute(attr):null};
 return {
  title:document.title,
  desc:get('meta[name="description"]','content'),
  ogTitle:get('meta[property="og:title"]','content'),
  ogDesc:get('meta[property="og:description"]','content'),
  ogUrl:get('meta[property="og:url"]','content'),
  twTitle:get('meta[name="twitter:title"]','content'),
  twDesc:get('meta[name="twitter:description"]','content'),
  canonical:get('link[rel="canonical"]','href')
 };
})();
function setAttr(sel,attr,v){const el=document.head.querySelector(sel);if(el)el.setAttribute(attr,v)}
function setHead(title,desc,url){
 document.title=title;
 setAttr('meta[name="description"]','content',desc);
 setAttr('meta[property="og:title"]','content',title);
 setAttr('meta[property="og:description"]','content',desc);
 setAttr('meta[property="og:url"]','content',url);
 setAttr('meta[name="twitter:title"]','content',title);
 setAttr('meta[name="twitter:description"]','content',desc);
 setAttr('link[rel="canonical"]','href',url);
}
function resetHead(){setHead(headDefault.title,headDefault.desc,headDefault.ogUrl)}
function pageUrl(hash){
 return location.origin+location.pathname+(hash||'');
}
function excerpt(body,n=110){
 const t=String(body||'').replace(/\s+/g,' ').trim();
 if(t.length<=n)return t;
 const cut=t.slice(0,n);
 const i=Math.max(cut.lastIndexOf('. '),cut.lastIndexOf('다. '),cut.lastIndexOf('” '),cut.lastIndexOf('…'));
 return (i>40?cut.slice(0,i+1):cut.trim())+'…';
}
// ── 읽던 위치 보존 ─────────────────────────────────────────────────────
// 글자 크기·줄 간격·서체를 바꾸면 레이아웃이 다시 흘러 스크롤이 어긋난다.
// 변경 전 화면 최상단의 문단과 그 화면상 위치를 기억했다가, 적용 직후 같은
// 문단이 같은 높이에 오도록 스크롤을 보정한다. 문단을 못 찾으면 비율로 대신한다.
function chapterAnchor(){
 const art=app.querySelector('article');if(!art)return null;
 const kids=[...art.children];
 if(!kids.length)return {index:-1,offset:0,ratio:0};
 for(let i=0;i<kids.length;i++){
  const r=kids[i].getBoundingClientRect();
  if(r.bottom>8)return {index:i,offset:r.top,ratio:0};
 }
 const last=kids[kids.length-1];
 const h=document.documentElement.scrollHeight-innerHeight;
 return {index:kids.length-1,offset:last.getBoundingClientRect().top,ratio:h>0?scrollY/h:0};
}
function restoreAnchor(a){
 if(!a)return;
 const art=app.querySelector('article');
 const el=art&&a.index>=0?art.children[a.index]:null;
 if(el){
  const delta=el.getBoundingClientRect().top-a.offset;
  if(Math.abs(delta)>1)window.scrollBy(0,delta);
 }else if(a.ratio){
  const h=document.documentElement.scrollHeight-innerHeight;
  if(h>0)window.scrollTo(0,h*a.ratio);
 }
}
function withAnchor(fn){
 const a=chapterAnchor();
 fn();
 restoreAnchor(a);
}
async function loadWorks(){if(!works.length)works=await(await fetch('data/works.json?v=20261219-2',{cache:'no-cache'})).json();return works}
function progress(slug){return store.get('progress-'+slug,{last:null,ratio:0,read:[]})}
function saveProgress(slug,p){store.set('progress-'+slug,p)}
function esc(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function tags(w){
 const t=[];
 (w.genre?(Array.isArray(w.genre)?w.genre:[w.genre]):[]).forEach(g=>t.push(g));
 (w.tags||[]).forEach(x=>t.push(x));
 if(w.status)t.push(w.status);
 return t;
}
function cover(w,cls='cover'){
 const hue=(w.cover&&w.cover.hue)||28;
 const mark=(w.cover&&w.cover.mark)||w.title.slice(0,1);
 const img=w.cover&&w.cover.image;
 if(img)return `<span class="${cls} hasimg" style="--hue:${hue}" aria-hidden="true"><img class="coverimg" src="${esc(img)}?v=20261219-2" alt="" loading="lazy"></span>`;
 return `<span class="${cls}" style="--hue:${hue}" aria-hidden="true"><span class="covermark">${esc(mark)}</span></span>`;
}
function tagList(w,mode){
 const list=tags(w);
 const show=mode==='home'?(list[0]?[list[0]]:[]).concat(list[list.length-1]!==list[0]?[list[list.length-1]]:[]):list;
 return `<span class="tags">${show.map(t=>`<span class="tag">${esc(t)}</span>`).join('')}</span>`;
}
async function home(){
 current=null;document.body.classList.remove('ui-hidden');document.body.classList.add('no-chapter');$('crumb').textContent='소설 서재';
 resetHead();setBarBounds();
 const list=await loadWorks();
 app.innerHTML='<h1>소설 서재</h1>'+list.map(w=>{
  const p=progress(w.slug),pct=Math.round((p.read.length/w.total)*100);
  return `<button class="work" data-work="${w.slug}">${cover(w)}<span class="workbody"><span class="worktitle">${esc(w.title)}</span>${tagList(w,'home')}${w.intro?`<span class="intro">${esc(w.intro)}</span>`:''}<span class="progress"><i style="width:${pct}%"></i></span><span class="meta">${w.volumes.length}권 ${w.total}화${w.updated?` · ${esc(w.updated)} 갱신`:''}</span><span class="meta">${p.last?`이어읽기 ${p.last}화 · `:''}읽음 ${p.read.length}/${w.total}화 (${pct}%)</span></span></button>`;
 }).join('');
 app.querySelectorAll('[data-work]').forEach(b=>b.onclick=()=>{location.hash='#/'+b.dataset.work});
 window.scrollTo(0,0);
}
async function toc(slug){
 const w=(await loadWorks()).find(x=>x.slug===slug);if(!w)return home();
 current={work:w,chapter:null};document.body.classList.remove('ui-hidden');document.body.classList.add('no-chapter');$('crumb').textContent=w.title;
 resetHead();setBarBounds();
 const p=progress(slug);
 app.innerHTML=`<div class="tochead">${cover(w,'cover big')}<div><h1>${esc(w.title)}</h1>${tagList(w)}<p class="meta">${w.volumes.length}권 ${w.total}화${w.updated?` · ${esc(w.updated)} 갱신`:''} · 읽음 ${p.read.length}화</p></div></div>
 ${w.intro?`<p class="intro">${esc(w.intro)}</p>`:''}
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

function renderBody(body,glossary){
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
 if(!glossary)return blocks.join('');
 const pending=new Map(Object.entries(glossary));
 return blocks.map(block=>{
  const text=block.replace(/<[^>]+>/g,'');
  let notes='';
  for(const [word,meaning] of pending){
   if(!text.includes(esc(word)))continue;
   pending.delete(word);
   notes+='<details class="gloss"><summary>말뜻 · '+esc(word)+'</summary><div>'+esc(meaning)+'</div></details>';
  }
  return block+notes;
 }).join('');
}
function setBarBounds(){
 const at=current&&current.chapter?current.chapter:null;
 const w=current&&current.work;
 $('prevBtn').disabled=!at||at<=1;
 $('nextBtn').disabled=!at||!w||at>=w.total;
}
async function chapter(slug,num,restore=true){
 const w=(await loadWorks()).find(x=>x.slug===slug);if(!w)return home();
 const vol=w.volumes.find(v=>v.chapters.some(c=>c.number===num));if(!vol)return toc(slug);
 const key=slug+'-'+vol.volume;
 if(!chapterCache[key]){
  // 저속망에서 권 JSON(160~200KB)을 기다리는 동안 빈 화면 대신 상태를 보여 준다.
  if(!app.querySelector('article'))app.innerHTML='<p class="loading" role="status">불러오는 중…</p>';
  try{
   const res=await fetch(`data/${slug}/vol-${String(vol.volume).padStart(2,'0')}.json`);
   if(!res.ok)throw new Error('HTTP '+res.status);
   chapterCache[key]=await res.json();
  }catch{
   app.innerHTML='<h1>불러오지 못했습니다</h1><p class="meta">네트워크를 확인하고 새로고침해 주세요. 한 번 읽은 화는 오프라인에서도 열립니다.</p>';
   return;
  }
 }
 const c=chapterCache[key].find(x=>x.number===num);
 if(!c){app.innerHTML='<h1>화를 찾을 수 없습니다</h1><p><button id="backToc">목차로</button></p>';$('backToc').onclick=()=>toc(slug);return;}
 current={work:w,chapter:num};
 document.body.classList.remove('no-chapter');
 $('crumb').textContent=`${w.title} · ${num}화`;
 setHead(`${num}화 ${c.title} · ${w.title}`,excerpt(c.body),pageUrl(`#/${slug}/${num}`));
 const paras=renderBody(c.body,c.glossary);
 app.innerHTML=`<article class="${settings.font}"><p class="meta">${vol.volume}권 · ${num}화 / ${w.total}화</p><h1>${esc(c.title)}</h1>${paras}</article>`;
 setBarBounds();
 const p=progress(slug);
 const same=p.last===num;
 p.last=num;saveProgress(slug,p);
 const st=$('status');if(st)st.textContent=`${num}화 ${c.title}`;
 // 화를 넘기면 스크린리더가 새 화를 알 수 있게 본문으로 초점을 옮긴다(스크롤은 따로 잡는다).
 try{app.focus({preventScroll:true})}catch{app.focus()}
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
// 설정 창: 열면 첫 조절기에 초점을 주고, Escape로 닫으면 설정 버튼으로 초점을 돌린다.
const settingsPanel=$('settings'),settingsBtn=$('settingsBtn');
settingsPanel.setAttribute('role','dialog');
settingsPanel.setAttribute('aria-label','읽기 설정');
function openSettings(open){
 const was=!settingsPanel.hidden;
 settingsPanel.hidden=!open;
 settingsBtn.setAttribute('aria-expanded',String(open));
 if(open&&!was){settingsPanel.querySelector('input,select,button')?.focus()}
 if(!open&&was){settingsBtn.focus()}
}
settingsBtn.setAttribute('aria-expanded','false');
settingsBtn.onclick=()=>openSettings(settingsPanel.hidden);
$('settingsClose').onclick=()=>openSettings(false);
addEventListener('keydown',e=>{if(e.key==='Escape'&&!settingsPanel.hidden){e.preventDefault();openSettings(false)}});
$('fontSize').oninput=e=>withAnchor(()=>{settings.size=+e.target.value;applySettings()});
$('lineHeight').oninput=e=>withAnchor(()=>{settings.lh=+e.target.value;applySettings()});
$('theme').onchange=e=>withAnchor(()=>{settings.theme=e.target.value;applySettings()});
$('fontFamily').onchange=e=>withAnchor(()=>{settings.font=e.target.value;applySettings();const a=document.querySelector('article');if(a)a.className=settings.font});
app.addEventListener('click',e=>{
 if(!current?.chapter)return;
 if(e.target.closest('button,a,input,select,summary,.gloss'))return;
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
applySettings();setBarBounds();route().catch(()=>{app.innerHTML='<h1>불러오지 못했습니다</h1><p class="meta">네트워크를 확인하고 새로고침해 주세요.</p>'});
// 오프라인 재열람: 방문한 화(권 JSON)와 앱 셸을 서비스 워커가 캐시한다.
if('serviceWorker' in navigator){
 addEventListener('load',()=>{navigator.serviceWorker.register('sw.js?v=20261219-2',{updateViaCache:'none'}).catch(()=>{})});
}
