"use strict";
/* প্রস্তুতি — static edition. All progress lives in localStorage on this device. */
const $=s=>document.querySelector(s);
const BN=n=>Number(n).toLocaleString("bn-BD");
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const LETTERS=["ক","খ","গ","ঘ","ঙ","চ"];
const todayKey=()=>{const d=new Date();return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0")};
function seededRand(seed){let h=2166136261;for(const c of seed){h^=c.codePointAt(0);h=Math.imul(h,16777619)}return()=>{h=Math.imul(h^h>>>15,2246822507);h^=h>>>13;return(h>>>0)/4294967296}}
function shuffle(a,rand=Math.random){a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.floor(rand()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
function toast(msg){const t=$("#toast");t.textContent=msg;t.classList.add("show");clearTimeout(t._h);t._h=setTimeout(()=>t.classList.remove("show"),2600)}

/* ---------- state ---------- */
const LS="prostuti-static-v1";
let S;
try{S=JSON.parse(localStorage.getItem(LS))||{}}catch(e){S={}}
S.profile=S.profile||{name:"",goals:[],onboarded:false};
S.dark=!!S.dark;S.bookmarks=S.bookmarks||{};S.mistakes=S.mistakes||{};
S.attempts=S.attempts||[];S.points=S.points||0;S.pointsByDay=S.pointsByDay||{};
S.dailyDone=S.dailyDone||{};S.reports=S.reports||[];S.subjectStats=S.subjectStats||{};
function save(){try{localStorage.setItem(LS,JSON.stringify(S))}catch(e){}}
function applyTheme(){document.documentElement.dataset.theme=S.dark?"dark":"light"}
applyTheme();

/* ---------- catalog & data loading ---------- */
let CAT=null;const fileCache=new Map();
async function loadJSON(path){
  if(!fileCache.has(path))fileCache.set(path,fetch(path).then(r=>{if(!r.ok)throw new Error(path);return r.json()}));
  return fileCache.get(path);
}
async function loadFiles(files){
  const parts=await Promise.all(files.map(loadJSON));
  return parts.flat().filter(q=>!q.defective);
}
const TRACKS={
  bcs:{name:"BCS প্রস্তুতি",icon:"🏛️",color:"#e6f4ec",goal:"bcs"},
  ntrca:{name:"NTRCA শিক্ষক নিবন্ধন",icon:"📋",color:"#efe9fb",goal:"ntrca"},
  nursing:{name:"নার্সিং",icon:"🩺",color:"#e0f2f2",goal:"nursing"},
  "master-english":{name:"Master English",icon:"🔤",color:"#fdeeda",goal:"master-english"},
  du:{name:"ঢাকা বিশ্ববিদ্যালয় ভর্তি",icon:"🎓",color:"#fdeeda",goal:"du"},
  ru:{name:"রাজশাহী বিশ্ববিদ্যালয় ভর্তি",icon:"🎓",color:"#e6f4ec",goal:"ru"},
  ssc:{name:"SSC",icon:"✏️",color:"#e3eefc",goal:"ssc"},
};
const GOALS=[
  {id:"bcs",name:"BCS"},{id:"ntrca",name:"NTRCA"},{id:"nursing",name:"নার্সিং"},
  {id:"du",name:"ঢাবি ভর্তি"},{id:"ru",name:"রাবি ভর্তি"},{id:"ssc",name:"SSC"},
  {id:"master-english",name:"Master English"},
  {id:"bank",name:"ব্যাংক",soon:true},{id:"primary",name:"প্রাইমারি/DPE",soon:true},
  {id:"hsc",name:"HSC",soon:true},{id:"grade",name:"৯ম–২০তম গ্রেড",soon:true},
];
const SSC_SUBJECTS=["বাংলা","তথ্য ও যোগাযোগ প্রযুক্তি","ইংরেজি","গণিত","বিজ্ঞান","বাংলাদেশ ও বিশ্বপরিচয়","ধর্ম ও নৈতিক শিক্ষা","কৃষি শিক্ষা","গার্হস্থ্য বিজ্ঞান","চারু ও কারুকলা","শারীরিক শিক্ষা ও স্বাস্থ্য"];
const ICT_CHAPTERS=["অধ্যায় ১ : তথ্য ও যোগাযোগ প্রযুক্তি ও আমাদের বাংলাদেশ","অধ্যায় ২ : কম্পিউটার রক্ষণাবেক্ষণ ও সাইবার নিরাপত্তা","অধ্যায় ৩ : ইন্টারনেট ও ওয়েব পরিচিতি","অধ্যায় ৪","অধ্যায় ৫","অধ্যায় ৬"];
function trackUsable(t){
  if(t==="ssc")return CAT.tracks.ssc.usable+CAT.tracks["ssc-ict"].usable;
  return CAT.tracks[t].usable;
}
function trackFiles(t){
  if(t==="ssc")return[...CAT.tracks.ssc.files,...CAT.tracks["ssc-ict"].files];
  return CAT.tracks[t].files;
}
async function loadTrack(t){return loadFiles(trackFiles(t))}

/* ---------- math (KaTeX, lazy) ---------- */
let katexReady=null;
function ensureKatex(){
  if(window.katex)return Promise.resolve(true);
  if(katexReady)return katexReady;
  katexReady=new Promise(res=>{
    const css=document.createElement("link");css.rel="stylesheet";
    css.href="https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.css";document.head.appendChild(css);
    const js=document.createElement("script");
    js.src="https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.js";
    js.onload=()=>res(true);js.onerror=()=>res(false);document.head.appendChild(js);
  });
  return katexReady;
}
/* Render $...$ / $$...$$ segments; everything else stays plain Bengali text. */
function richText(text){
  const s=String(text??"");
  if(!s.includes("$")&&!s.includes("\\("))return esc(s).replace(/\n/g,"<br>");
  const parts=s.split(/(\$\$[\s\S]+?\$\$|\$[^$\n]+?\$)/g);
  return parts.map(p=>{
    if(p.startsWith("$$")&&p.endsWith("$$")&&p.length>4)
      return `<span class="mathwrap" data-math="${esc(p.slice(2,-2))}" data-display="1">${esc(p)}</span>`;
    if(p.startsWith("$")&&p.endsWith("$")&&p.length>2&&/[\\^_{}]/.test(p))
      return `<span class="mathwrap" data-math="${esc(p.slice(1,-1))}">${esc(p)}</span>`;
    return esc(p).replace(/\n/g,"<br>");
  }).join("");
}
async function renderMath(root=document){
  const nodes=root.querySelectorAll("[data-math]");
  if(!nodes.length)return;
  if(!await ensureKatex())return; /* offline: raw text stays */
  nodes.forEach(n=>{
    try{katex.render(n.dataset.math,n,{displayMode:n.dataset.display==="1",throwOnError:false,strict:false})}
    catch(e){/* keep raw */}
  });
}

/* ---------- scoring helpers ---------- */
const correctSet=q=>q.answers&&q.answers.length?q.answers:[q.answerIndex];
function isCorrect(q,sel){
  if(sel==null)return false;
  const cs=correctSet(q);
  if(q.multiSelect)return Array.isArray(sel)&&sel.length===cs.length&&cs.every(i=>sel.includes(i));
  return cs.includes(sel);
}
function recordAnswer(q,ok){
  const key=(q.track||"")+"|"+(q.subject||q.chapter_or_topic||"");
  const st=S.subjectStats[key]=S.subjectStats[key]||{correct:0,total:0,label:q.subject||q.chapter_or_topic||""};
  st.total++;if(ok)st.correct++;
  if(ok){delete S.mistakes[q.id]}
  else{S.mistakes[q.id]={q,count:(S.mistakes[q.id]?.count||0)+1,at:Date.now()}}
}
function finishAttempt(mode,track,results,marks,points){
  const correct=results.filter(r=>r.ok).length;
  S.attempts.push({date:todayKey(),at:Date.now(),mode,track,total:results.length,correct,marks:Math.round(marks*100)/100,points});
  if(S.attempts.length>500)S.attempts=S.attempts.slice(-500);
  if(points>0){S.points+=points;S.pointsByDay[todayKey()]=(S.pointsByDay[todayKey()]||0)+points}
  save();
}
function streak(){
  const days=new Set(S.attempts.map(a=>a.date));let n=0;const d=new Date();
  if(!days.has(todayKey()))d.setDate(d.getDate()-1);
  while(true){const k=d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
    if(days.has(k)){n++;d.setDate(d.getDate()-1)}else break}
  return n;
}

/* ---------- shell / navigation ---------- */
let view={name:"home"};
const NAV=[["home","হোম","🏠"],["bank","প্রশ্নব্যাংক","🗄️"],["exam","পরীক্ষা","✍️"],["history","হিস্ট্রি","🔖"],["progress","প্রোগ্রেস","📈"]];
function renderShell(){
  $("#topbar").innerHTML=`
    <div class="logo">প্র<span>স্তুতি</span></div><div class="spacer"></div>
    <div class="streak" title="স্ট্রিক">🔥 ${BN(streak())}</div>
    <button class="iconbtn" id="darkBtn" aria-label="ডার্ক মোড">${S.dark?"☀️":"🌙"}</button>`;
  $("#darkBtn").onclick=()=>{S.dark=!S.dark;save();applyTheme();renderShell()};
  $("#bottomnav").innerHTML=NAV.map(([id,label,ic])=>
    `<button class="navbtn ${view.tab===id?"on":""}" data-nav="${id}"><span class="nic">${ic}</span>${label}</button>`).join("");
  document.querySelectorAll("[data-nav]").forEach(b=>b.onclick=()=>go(b.dataset.nav));
}
function go(name,params={}){view={name,tab:params.tab||(NAV.some(n=>n[0]===name)?name:view.tab||"home"),...params};render()}
function setHTML(html){const app=$("#app");app.innerHTML=html;window.scrollTo({top:0});renderMath(app)}
function loading(msg="প্রশ্ন লোড হচ্ছে…"){setHTML(`<div class="loading"><div class="spin"></div>${esc(msg)}</div>`)}
async function render(){
  renderShell();
  if(!S.profile.onboarded)return viewOnboarding();
  const fn={home:viewHome,bank:viewBank,exam:viewExam,history:viewHistory,progress:viewProgress,
    track:viewTrack,unit:viewUnit,sscSubject:viewSscSubject,setup:viewSetup,search:viewSearch,soon:viewSoon}[view.name];
  if(fn)await fn();else viewHome();
}

/* ---------- onboarding ---------- */
function viewOnboarding(){
  const goals=new Set(S.profile.goals);
  setHTML(`<h1>তুমি কোন পরীক্ষার প্রস্তুতি নিচ্ছ?</h1>
  <p class="muted">এক বা একাধিক লক্ষ্য বাছাই করো। পরে প্রোগ্রেস থেকে বদলানো যাবে।</p>
  <label class="small muted">তোমার নাম (ঐচ্ছিক)</label>
  <input type="text" id="obName" placeholder="নাম লিখো" value="${esc(S.profile.name)}" style="margin:6px 0 16px">
  <div class="chiprow" style="flex-wrap:wrap;overflow:visible">
    ${GOALS.map(g=>`<button class="chip ${goals.has(g.id)?"on":""}" data-goal="${g.id}">${goals.has(g.id)?"✓ ":"＋ "}${g.name}${g.soon?' <span class="badge">শীঘ্রই</span>':""}</button>`).join("")}
  </div>
  <p class="muted small">ব্যাংক, প্রাইমারি, HSC ও গ্রেডের প্রশ্ন শীঘ্রই যুক্ত করা হবে।</p>
  <button class="btn block" id="obNext" style="margin-top:14px">শুরু করো →</button>`);
  document.querySelectorAll("[data-goal]").forEach(b=>b.onclick=()=>{
    goals.has(b.dataset.goal)?goals.delete(b.dataset.goal):goals.add(b.dataset.goal);viewOnboardingKeep(goals)});
  $("#obNext").onclick=()=>{
    S.profile.name=$("#obName").value.trim();S.profile.goals=[...goals];S.profile.onboarded=true;save();go("home")};
  function viewOnboardingKeep(g){S.profile.goals=[...g];S.profile.name=$("#obName").value;viewOnboarding()}
}

/* ---------- home ---------- */
function goalTracks(){
  const map={bcs:"bcs",ntrca:"ntrca",nursing:"nursing",du:"du",ru:"ru",ssc:"ssc","master-english":"master-english"};
  const ts=S.profile.goals.map(g=>map[g]).filter(Boolean);
  return ts.length?ts:Object.keys(TRACKS);
}
function examCards(limit){
  const goalSet=new Set(goalTracks());
  const order=Object.keys(TRACKS).sort((a,b)=>(goalSet.has(b)-goalSet.has(a)));
  return order.slice(0,limit).map(t=>`
    <button class="tile" data-track="${t}">
      <div class="ic" style="background:${TRACKS[t].color}">${TRACKS[t].icon}</div>
      <b>${TRACKS[t].name}</b>
      <span class="muted">${BN(trackUsable(t))}টি প্রশ্ন${goalSet.has(t)?" • তোমার লক্ষ্য":""}</span>
    </button>`).join("");
}
function bindTrackCards(root=document){
  root.querySelectorAll("[data-track]").forEach(b=>b.onclick=()=>go("track",{track:b.dataset.track,tab:"bank"}));
}
function viewHome(){
  const done=S.dailyDone[todayKey()];
  const todayAttempts=S.attempts.filter(a=>a.date===todayKey());
  const todayCorrect=todayAttempts.reduce((s,a)=>s+a.correct,0);
  const todayTotal=todayAttempts.reduce((s,a)=>s+a.total,0);
  setHTML(`
  <p class="muted" style="margin:8px 0 2px">আসসালামু আলাইকুম${S.profile.name?", "+esc(S.profile.name):""} 👋</p>
  <div class="chiprow">${GOALS.filter(g=>S.profile.goals.includes(g.id)).map(g=>
    `<span class="chip on">${g.name}${g.soon?" (শীঘ্রই)":""}</span>`).join("")||'<span class="chip">সব বিভাগ</span>'}</div>
  <section class="hero">
    <div class="tag">📅 আজকের ডেইলি কুইজ</div>
    <h2>${done?"আজকের ৩০টি ডেইলি কুইজ শেষ ✓":"৩০টি প্রশ্নের আজকের সেট"}</h2>
    <p style="margin:0 0 14px;opacity:.92">৩০ মার্ক • ৩০ মিনিট • প্রতিদিন নতুন সেট${done?" • আবার দিলে অনুশীলন হবে, বাড়তি পয়েন্ট নয়":""}</p>
    <button class="btn white" id="dailyBtn">${done?"আবার অনুশীলন করো":"শুরু করো"} ›</button>
  </section>
  <div class="grid2" style="margin-top:14px">
    <button class="tile" id="qtPractice"><div class="ic" style="background:#e6f4ec">📝</div><b>অনুশীলন</b><span class="muted">ক্লিকেই উত্তর ও ব্যাখ্যা</span></button>
    <button class="tile" id="qtBank"><div class="ic" style="background:#e3eefc">🗄️</div><b>প্রশ্নব্যাংক</b><span class="muted">${BN(CAT.totalUsable)}টি প্রশ্ন</span></button>
    <button class="tile" id="qtMock"><div class="ic" style="background:#fdeeda">⏱️</div><b>মডেল টেস্ট</b><span class="muted">আসল পরীক্ষার নিয়মে</span></button>
    <button class="tile" id="qtWrong"><div class="ic" style="background:#fdecec">❌</div><b>ভুল প্রশ্ন</b><span class="muted">${BN(Object.keys(S.mistakes).length)}টি জমা আছে</span></button>
  </div>
  <h2>পরীক্ষা বিভাগ</h2>
  <div class="grid2">${examCards(6)}</div>
  <button class="btn ghost block" id="allTracks" style="margin-top:12px">সব বিভাগ দেখো ›</button>
  <h2>তোমার প্রোগ্রেস</h2>
  <div class="statgrid">
    <div class="card"><b>⭐ ${BN(S.points)}</b><span>পয়েন্ট</span></div>
    <div class="card"><b>🔥 ${BN(streak())}</b><span>দিনের স্ট্রিক</span></div>
    <div class="card"><b>${BN(todayAttempts.length)}</b><span>আজকের পরীক্ষা</span></div>
    <div class="card"><b>${todayTotal?BN(Math.round(todayCorrect/todayTotal*100))+"%":"—"}</b><span>আজ সঠিক</span></div>
  </div>
  <footer class="credit">ডেভেলপার: মোঃ আব্দুল্লাহ</footer>`);
  $("#dailyBtn").onclick=()=>startDaily();
  $("#qtBank").onclick=()=>go("bank");
  $("#allTracks").onclick=()=>go("bank");
  $("#qtMock").onclick=()=>go("exam");
  $("#qtPractice").onclick=()=>go("setup",{scope:{kind:"goals"},title:"অনুশীলন",tab:"exam"});
  $("#qtWrong").onclick=()=>go("history",{tab:"history",histTab:"wrong"});
  bindTrackCards();
}

/* ---------- question bank / exam tabs ---------- */
function viewBank(){
  setHTML(`<h1>প্রশ্নব্যাংক</h1><p class="muted">মোট ${BN(CAT.totalUsable)}টি যাচাই করা প্রশ্ন, ব্যাখ্যাসহ</p>
  <div class="searchwrap" style="margin:12px 0"><input type="search" id="searchBox" placeholder="প্রশ্ন খুঁজো…"></div>
  <div class="grid2">${examCards(99)}</div>
  <h2>শীঘ্রই যুক্ত করা হবে</h2>
  <div class="grid2">${GOALS.filter(g=>g.soon).map(g=>`
    <button class="tile" data-soon="${g.name}"><div class="ic" style="background:#fff3d6">🔜</div>
    <b>${g.name}</b><span class="badge">শীঘ্রই যুক্ত করা হবে</span></button>`).join("")}</div>`);
  bindTrackCards();
  document.querySelectorAll("[data-soon]").forEach(b=>b.onclick=()=>go("soon",{title:b.dataset.soon,tab:"bank"}));
  $("#searchBox").addEventListener("keydown",e=>{if(e.key==="Enter"&&e.target.value.trim())go("search",{q:e.target.value.trim(),tab:"bank"})});
}
function viewExam(){
  setHTML(`<h1>পরীক্ষা</h1><p class="muted">মডেল টেস্ট আসল পরীক্ষার নিয়মে — উত্তর শেষে, নেগেটিভ মার্কিংসহ। অনুশীলনে ক্লিকেই উত্তর ও ব্যাখ্যা।</p>
  <div class="grid2" style="margin-top:12px">
    <button class="tile" id="exDaily"><div class="ic" style="background:#e6f4ec">📅</div><b>ডেইলি কুইজ</b><span class="muted">৩০টি প্রশ্ন • ৩০ মিনিট</span></button>
    <button class="tile" id="exPractice"><div class="ic" style="background:#e3eefc">📝</div><b>অনুশীলন</b><span class="muted">নিজের গতিতে শেখো</span></button>
  </div>
  <h2>বিভাগ অনুযায়ী মডেল টেস্ট</h2>
  <div class="grid2">${examCards(99)}</div>`);
  $("#exDaily").onclick=()=>startDaily();
  $("#exPractice").onclick=()=>go("setup",{scope:{kind:"goals"},title:"অনুশীলন",tab:"exam"});
  bindTrackCards();
}
function viewSoon(){
  setHTML(`<div class="empty"><div class="big">🔜</div><h2>${esc(view.title)}</h2>
  <p>এই বিভাগের প্রশ্ন <b>শীঘ্রই যুক্ত করা হবে</b>।</p>
  <button class="btn soft" onclick="history.back()">← ফিরে যাও</button></div>`);
  document.querySelector(".empty .btn").onclick=()=>go(view.tab||"bank");
}

/* ---------- track detail flows ---------- */
const PATTERNS={
  bcs:{n:200,min:120,neg:0.5,label:"২০০ প্রশ্ন • ২ ঘণ্টা • ভুলে −০.৫"},
  ntrca:{n:100,min:60,neg:0.25,label:"১০০ প্রশ্ন • ৬০ মিনিট • ভুলে −০.২৫"},
  "master-english":{n:100,min:60,neg:0.25,label:"১০০ প্রশ্ন • ৬০ মিনিট • ভুলে −০.২৫"},
  nursing:{n:100,min:100,neg:0,label:"BNMC প্যাটার্ন: ৫০ True/False + ৫০ SBA • ১০০ মিনিট"},
  ssc:{n:30,min:30,neg:0,label:"৩০ প্রশ্ন • ৩০ মিনিট"},
  du:{n:100,min:60,neg:0.25,label:"১০০ প্রশ্ন • ৬০ মিনিট • ভুলে −০.২৫"},
  ru:{n:100,min:60,neg:0.25,label:"১০০ প্রশ্ন • ৬০ মিনিট • ভুলে −০.২৫"},
};
function modeButtons(scope,title){
  return `<div class="grid2" style="margin:14px 0">
    <button class="btn" data-mode="practice">📝 অনুশীলন</button>
    <button class="btn ghost" data-mode="mock">⏱️ মডেল টেস্ট</button></div>
    <p class="muted small" style="margin-top:-6px">অনুশীলন: ক্লিকেই উত্তর ও ব্যাখ্যা • মডেল টেস্ট: উত্তর শেষে, নেগেটিভ মার্কিং</p>`;
}
function bindModeButtons(scope,title){
  document.querySelectorAll("[data-mode]").forEach(b=>b.onclick=()=>{
    if(b.dataset.mode==="practice")go("setup",{scope,title,tab:view.tab});
    else startMock(scope,title);
  });
}
function backBtn(label="← ফিরে যাও"){return `<button class="chip" id="backBtn" style="margin:6px 0">${label}</button>`}
function bindBack(fn){const b=$("#backBtn");if(b)b.onclick=fn}

function viewTrack(){
  const t=view.track;
  if(t==="du"||t==="ru")return viewUnits(t);
  if(t==="ssc")return viewSscSubjects();
  const cat=CAT.tracks[t];
  const scope={kind:"track",track:t};
  const groups=t==="master-english"?cat.chapters:cat.subjects;
  const groupLabel=t==="master-english"?"অধ্যায়":"বিষয়";
  setHTML(`${backBtn()}<h1>${TRACKS[t].icon} ${TRACKS[t].name}</h1>
  <p class="muted">${BN(cat.usable)}টি প্রশ্ন • ${PATTERNS[t].label}</p>
  ${modeButtons(scope,TRACKS[t].name)}
  <h2>${groupLabel} অনুযায়ী</h2>
  <div class="list">${groups.map(g=>`
    <button class="row" data-group="${esc(g.name)}"><span class="grow"><b>${esc(g.name)}</b></span>
    <span class="count">${BN(g.count)}টি</span><span class="chev">›</span></button>`).join("")}</div>`);
  bindBack(()=>go("bank"));
  bindModeButtons(scope,TRACKS[t].name);
  document.querySelectorAll("[data-group]").forEach(b=>b.onclick=()=>{
    const g=b.dataset.group;
    const sc=t==="master-english"?{kind:"chapter",track:t,chapter:g}:{kind:"subject",track:t,subject:g};
    viewScopeHome(sc,`${TRACKS[t].name} • ${g}`,()=>go("track",{track:t,tab:view.tab}));
  });
}
function viewScopeHome(scope,title,backFn){
  const pat=PATTERNS[scope.track]||PATTERNS.ssc;
  setHTML(`${backBtn()}<h1>${esc(title)}</h1>
  <p class="muted">অনুশীলন বা মডেল টেস্ট বাছাই করো</p>
  ${modeButtons(scope,title)}`);
  bindBack(backFn);bindModeButtons(scope,title);
}
function viewUnits(t){
  const cat=CAT.tracks[t];
  setHTML(`${backBtn()}<h1>${TRACKS[t].icon} ${TRACKS[t].name}</h1>
  <p class="muted">আগে ইউনিট বাছাই করো — তারপর শুধু ওই ইউনিটের প্রশ্নই আসবে</p>
  <div class="grid2" style="margin-top:12px">${cat.units.map(u=>`
    <button class="tile" data-unit="${u.unit}">
      <div class="ic" style="background:${TRACKS[t].color};font-weight:700;color:var(--green)">${u.unit}</div>
      <b>${u.unit} ইউনিট</b><span class="muted">${BN(u.usable)}টি প্রশ্ন</span></button>`).join("")}</div>`);
  bindBack(()=>go("bank"));
  document.querySelectorAll("[data-unit]").forEach(b=>b.onclick=()=>
    go("unit",{track:t,unit:b.dataset.unit,tab:view.tab}));
}
function viewUnit(){
  const t=view.track,unit=view.unit;const cat=CAT.tracks[t];
  const u=cat.units.find(x=>x.unit===unit);
  const scope={kind:"unit",track:t,unit};
  const title=`${TRACKS[t].name} • ${unit} ইউনিট`;
  const subjects=u.subjects.filter(s=>s.name);
  setHTML(`${backBtn("← ইউনিট বদলাও")}<h1>${esc(title)}</h1>
  <p class="muted">${BN(u.usable)}টি প্রশ্ন • ${PATTERNS[t].label}</p>
  ${modeButtons(scope,title)}
  <button class="btn soft block" id="unitDaily">📅 আজকের ডেইলি কুইজ (৩০টি) — ${unit} ইউনিট</button>
  ${subjects.length?`<h2>বিষয় অনুযায়ী</h2><div class="list">${subjects.map(s=>`
    <button class="row" data-subject="${esc(s.name)}"><span class="grow"><b>${esc(s.name)}</b></span>
    <span class="count">${BN(s.count)}টি</span><span class="chev">›</span></button>`).join("")}</div>`:""}
  <h2>সেশন অনুযায়ী</h2>
  <div class="list">${u.sessions.map(s=>`
    <button class="row" data-session="${esc(s.name)}"><span class="grow"><b>${esc(s.name)}</b></span>
    <span class="count">${BN(s.count)}টি</span><span class="chev">›</span></button>`).join("")}</div>`);
  bindBack(()=>go("track",{track:t,tab:view.tab}));
  bindModeButtons(scope,title);
  $("#unitDaily").onclick=()=>startDaily(scope,title);
  document.querySelectorAll("[data-subject]").forEach(b=>b.onclick=()=>
    viewScopeHome({kind:"unit-subject",track:t,unit,subject:b.dataset.subject},
      `${title} • ${b.dataset.subject}`,()=>go("unit",{track:t,unit,tab:view.tab})));
  document.querySelectorAll("[data-session]").forEach(b=>b.onclick=()=>
    viewScopeHome({kind:"unit-session",track:t,unit,chapter:b.dataset.session},
      `${b.dataset.session}`,()=>go("unit",{track:t,unit,tab:view.tab})));
}
function viewSscSubjects(){
  const bangla=CAT.tracks.ssc.usable,ict=CAT.tracks["ssc-ict"].usable;
  setHTML(`${backBtn()}<h1>✏️ SSC</h1>
  <p class="muted">মোট ${BN(bangla+ict)}টি প্রশ্ন • বিষয় বাছাই করো</p>
  <div class="list" style="margin-top:12px">${SSC_SUBJECTS.map(s=>{
    const n=s==="বাংলা"?bangla:s==="তথ্য ও যোগাযোগ প্রযুক্তি"?ict:0;
    return `<button class="row" data-ssc-subject="${esc(s)}"><span class="grow"><b>${esc(s)}</b></span>
    ${n?`<span class="count">${BN(n)}টি</span>`:'<span class="badge">শীঘ্রই যুক্ত করা হবে</span>'}
    <span class="chev">›</span></button>`}).join("")}</div>`);
  bindBack(()=>go("bank"));
  document.querySelectorAll("[data-ssc-subject]").forEach(b=>b.onclick=()=>{
    const s=b.dataset.sscSubject;
    if(s==="বাংলা"||s==="তথ্য ও যোগাযোগ প্রযুক্তি")go("sscSubject",{subject:s,tab:view.tab});
    else go("soon",{title:"SSC • "+s,tab:view.tab});
  });
}
function viewSscSubject(){
  const s=view.subject;const isIct=s!=="বাংলা";
  const cat=isIct?CAT.tracks["ssc-ict"]:CAT.tracks.ssc;
  const scope={kind:"ssc-subject",track:isIct?"ssc-ict":"ssc",subject:s};
  const title="SSC • "+s;
  const chapterRows=isIct?ICT_CHAPTERS.map(name=>{
      const found=cat.chapters.find(c=>c.name===name);
      return{name,count:found?found.count:0};
    }):cat.chapters;
  setHTML(`${backBtn("← বিষয় বদলাও")}<h1>${esc(title)}</h1>
  <p class="muted">${BN(cat.usable)}টি প্রশ্ন • ${PATTERNS.ssc.label}</p>
  ${modeButtons(scope,title)}
  <h2>অধ্যায় অনুযায়ী</h2>
  <div class="list">${chapterRows.map(c=>`
    <button class="row" data-chapter="${esc(c.name)}"><span class="grow"><b>${esc(c.name)}</b></span>
    ${c.count?`<span class="count">${BN(c.count)}টি</span>`:'<span class="badge">শীঘ্রই যুক্ত করা হবে</span>'}
    <span class="chev">›</span></button>`).join("")}</div>`);
  bindBack(()=>go("track",{track:"ssc",tab:view.tab}));
  bindModeButtons(scope,title);
  document.querySelectorAll("[data-chapter]").forEach(b=>b.onclick=()=>{
    const c=chapterRows.find(x=>x.name===b.dataset.chapter);
    if(!c.count)return go("soon",{title:title+" • "+c.name,tab:view.tab});
    viewScopeHome({kind:"chapter",track:scope.track,chapter:c.name},
      `${title} • ${c.name}`,()=>go("sscSubject",{subject:s,tab:view.tab}));
  });
}

/* ---------- scope → questions ---------- */
async function scopeQuestions(scope){
  if(scope.kind==="goals"){
    const tracks=goalTracks();const pools=[];
    for(const t of tracks)pools.push(await loadTrack(t));
    return pools.flat();
  }
  if(scope.kind==="unit")return loadFiles([CAT.tracks[scope.track].unitFiles[scope.unit]]);
  if(scope.kind==="unit-subject"||scope.kind==="unit-session"){
    const qs=await loadFiles([CAT.tracks[scope.track].unitFiles[scope.unit]]);
    return qs.filter(q=>scope.kind==="unit-subject"?q.subject===scope.subject:q.chapter_or_topic===scope.chapter);
  }
  if(scope.kind==="subject"){
    const t=scope.track;
    if(t==="ntrca")return loadFiles(CAT.tracks.ntrca.subjectFiles[scope.subject]);
    const qs=await loadTrack(t);return qs.filter(q=>q.subject===scope.subject);
  }
  if(scope.kind==="chapter"){
    const t=scope.track;
    if(t==="master-english"){
      const qs=await loadFiles([CAT.tracks[t].chapterFiles[scope.chapter]]);
      return qs.filter(q=>q.chapter_or_topic===scope.chapter);
    }
    const qs=await loadTrack(t);return qs.filter(q=>q.chapter_or_topic===scope.chapter);
  }
  if(scope.kind==="ssc-subject")return loadTrack(scope.track);
  return loadTrack(scope.track);
}

/* ---------- practice setup ---------- */
async function viewSetup(){
  const{scope,title}=view;
  loading();
  let pool;
  try{pool=await scopeQuestions(scope)}catch(e){return setHTML(`<div class="empty"><div class="big">⚠️</div><p>প্রশ্ন লোড হয়নি। ইন্টারনেট দেখে আবার চেষ্টা করো।</p></div>`)}
  const wrongIds=new Set(Object.keys(S.mistakes));
  const bmIds=new Set(Object.keys(S.bookmarks));
  const weakKeys=new Set(Object.entries(S.subjectStats).filter(([,v])=>v.total>=5&&v.correct/v.total<0.6).map(([k])=>k));
  const kinds={
    all:{label:"সব প্রশ্ন",qs:pool},
    wrong:{label:"শুধু ভুল করা",qs:pool.filter(q=>wrongIds.has(q.id))},
    bookmark:{label:"শুধু দাগানো",qs:pool.filter(q=>bmIds.has(q.id))},
    weak:{label:"দুর্বল টপিক",qs:pool.filter(q=>weakKeys.has((q.track||"")+"|"+(q.subject||q.chapter_or_topic||"")))},
  };
  let kind="all",count=20;
  const COUNTS=[10,20,30,50,100,200,0];
  function draw(){
    setHTML(`${backBtn()}<h1>📝 অনুশীলন</h1><p class="muted">${esc(title)} • ক্লিকেই উত্তর ও ব্যাখ্যা, টাইমারের চাপ নেই</p>
    <h3>কোন প্রশ্ন?</h3>
    <div class="chiprow" style="flex-wrap:wrap;overflow:visible">${Object.entries(kinds).map(([k,v])=>
      `<button class="chip ${kind===k?"on":""}" data-kind="${k}">${v.label} (${BN(v.qs.length)})</button>`).join("")}</div>
    <h3>কয়টা প্রশ্ন?</h3>
    <div class="chiprow" style="flex-wrap:wrap;overflow:visible">${COUNTS.map(c=>
      `<button class="chip ${count===c?"on":""}" data-count="${c}">${c===0?"সবগুলো":BN(c)+"টি"}</button>`).join("")}</div>
    ${kinds[kind].qs.length===0?`<div class="empty"><div class="big">🌱</div>
      <p>${kind==="wrong"?"এখনো কোনো ভুল প্রশ্ন জমা হয়নি। অনুশীলন শুরু করলেই ভুলগুলো এখানে আসবে।":
          kind==="bookmark"?"এখনো কোনো প্রশ্ন দাগানো হয়নি। প্রশ্নের পাশে 🔖 চাপলেই এখানে আসবে।":
          kind==="weak"?"এখনো দুর্বল টপিক ধরা পড়েনি। কিছু অনুশীলন করলেই এখানে দেখাবে।":"এই বিভাগে প্রশ্ন নেই।"}</p></div>`
    :`<button class="btn block" id="startPractice" style="margin-top:16px">অনুশীলন শুরু করো (${BN(count===0?kinds[kind].qs.length:Math.min(count,kinds[kind].qs.length))}টি) →</button>`}`);
    bindBack(()=>render());
    document.querySelectorAll("[data-kind]").forEach(b=>b.onclick=()=>{kind=b.dataset.kind;draw()});
    document.querySelectorAll("[data-count]").forEach(b=>b.onclick=()=>{count=+b.dataset.count;draw()});
    const sp=$("#startPractice");
    if(sp)sp.onclick=()=>{
      const qs=shuffle(kinds[kind].qs).slice(0,count===0?undefined:count);
      runQuiz({mode:"practice",title,questions:qs,track:scope.track||"goals"});
    };
  }
  draw();
}

/* ---------- quiz engine ---------- */
function qHeader(q,i,total,extra=""){
  return `<div class="qmeta"><span class="pill">প্রশ্ন ${BN(i+1)}/${BN(total)}</span>
  ${q.subject?`<span class="pill grey">${esc(q.subject)}</span>`:""}
  ${extra}</div>
  <div class="progressbar"><i style="width:${(i)/total*100}%"></i></div>`;
}
function optHTML(q,state){
  return q.options.map((o,i)=>{
    let cls="opt";
    if(state.revealed){
      if(correctSet(q).includes(i))cls+=" right";
      else if(state.sel===i||(Array.isArray(state.sel)&&state.sel.includes(i)))cls+=" wrong";
    }else if(state.sel===i||(Array.isArray(state.sel)&&state.sel.includes(i)))cls+=" sel";
    return `<button class="${cls}" data-opt="${i}" ${state.revealed&&!q.multiSelect?"disabled":""}>
      <span class="letter">${LETTERS[i]||i+1}</span><span>${richText(o)}</span></button>`;
  }).join("");
}
function explHTML(q,ok){
  return `<div class="expl"><b>${ok?"✅ সঠিক উত্তর!":"❌ ভুল হয়েছে।"} সঠিক উত্তর: ${correctSet(q).map(i=>LETTERS[i]).join(", ")}</b>
  ${q.explanation?`<div style="margin-top:6px">${richText(q.explanation)}</div>`:""}
  ${q.source_tag?`<div class="muted small" style="margin-top:8px">উৎস: ${esc(q.source_tag)}</div>`:""}</div>`;
}
function qActions(q){
  const bm=!!S.bookmarks[q.id];
  return `<div style="display:flex;gap:8px;margin:10px 0">
    <button class="btn ghost" id="bmBtn" style="flex:1">${bm?"🔖 দাগানো আছে":"🔖 দাগাও"}</button>
    <button class="btn ghost" id="reportBtn" style="flex:1">⚠️ উত্তর ভুল মনে হলে জানাও</button></div>`;
}
function bindQActions(q,rerender){
  const bm=$("#bmBtn");if(bm)bm.onclick=()=>{
    if(S.bookmarks[q.id])delete S.bookmarks[q.id];else S.bookmarks[q.id]={q,at:Date.now()};
    save();toast(S.bookmarks[q.id]?"দাগানো হয়েছে 🔖":"দাগানো সরানো হয়েছে");rerender&&rerender()};
  const rp=$("#reportBtn");if(rp)rp.onclick=()=>reportSheet(q);
}
function reportSheet(q){
  const reasons=["উত্তর ভুল","ব্যাখ্যা ভুল","প্রশ্নে ভুল","অন্যান্য"];
  const div=document.createElement("div");div.className="modal";
  div.innerHTML=`<div class="sheet"><h2 style="margin-top:0">প্রশ্নটি রিপোর্ট করো</h2>
  <p class="muted small">${esc(q.question.slice(0,140))}</p>
  <div class="chiprow" style="flex-wrap:wrap;overflow:visible">${reasons.map((r,i)=>
    `<button class="chip ${i===0?"on":""}" data-reason="${r}">${r}</button>`).join("")}</div>
  <textarea id="reportNote" rows="3" placeholder="মন্তব্য (ঐচ্ছিক)"></textarea>
  <p class="muted small">এটি স্ট্যাটিক সংস্করণ — রিপোর্ট এই ফোনেই সংরক্ষিত থাকবে, কোথাও পাঠানো হবে না। চাইলে লেখাটি কপি করে ডেভেলপারকে পাঠাতে পারো।</p>
  <div style="display:flex;gap:8px;margin-top:10px">
    <button class="btn ghost" id="reportCancel" style="flex:1">বাতিল</button>
    <button class="btn soft" id="reportCopy" style="flex:1">কপি করো</button>
    <button class="btn" id="reportSave" style="flex:1">সংরক্ষণ করো</button></div></div>`;
  document.body.appendChild(div);
  let reason=reasons[0];
  div.querySelectorAll("[data-reason]").forEach(b=>b.onclick=()=>{
    reason=b.dataset.reason;div.querySelectorAll("[data-reason]").forEach(x=>x.classList.toggle("on",x===b))});
  const close=()=>div.remove();
  div.onclick=e=>{if(e.target===div)close()};
  $("#reportCancel").onclick=close;
  $("#reportCopy").onclick=async()=>{
    const text=`প্রস্তুতি অ্যাপ — প্রশ্ন রিপোর্ট\nকারণ: ${reason}\nপ্রশ্ন (${q.id}): ${q.question}\nমন্তব্য: ${$("#reportNote").value}`;
    try{await navigator.clipboard.writeText(text);toast("কপি হয়েছে 📋")}catch(e){toast("কপি হয়নি")}
  };
  $("#reportSave").onclick=()=>{
    S.reports.push({id:q.id,question:q.question,reason,note:$("#reportNote").value,at:Date.now()});
    save();close();toast("রিপোর্ট সংরক্ষিত হয়েছে ✓ প্রোগ্রেসে দেখতে পাবে");
  };
}

/* practice + daily: instant feedback */
function runQuiz({mode,title,questions,track,minutes=0,onDone}){
  let i=0;const results=[];let sel=null,revealed=false;
  let remain=minutes*60,timer=null;
  function draw(){
    const q=questions[i];
    setHTML(`<div style="display:flex;align-items:center;gap:8px">
      <button class="chip" id="quitBtn">✕ বের হও</button><div class="spacer"></div>
      ${minutes?`<span class="pill" id="timerPill">⏱️ ${BN(Math.floor(remain/60))}:${String(remain%60).padStart(2,"0")}</span>`:""}
      <span class="pill grey">${esc(title)}</span></div>
    ${qHeader(q,i,questions.length)}
    <div class="qtext">${richText(q.question)}</div>
    ${q.multiSelect?'<p class="muted small">সব সত্য বিবৃতি বাছাই করে জমা দাও</p>':""}
    <div id="opts">${optHTML(q,{sel,revealed})}</div>
    ${q.multiSelect&&!revealed?'<button class="btn block" id="multiSubmit">জমা দাও</button>':""}
    ${revealed?explHTML(q,results[i].ok)+qActions(q)+
      `<button class="btn block" id="nextBtn">${i+1<questions.length?"পরের প্রশ্ন →":"ফলাফল দেখো"}</button>`:""}`);
    $("#quitBtn").onclick=()=>{clearInterval(timer);go("home")};
    document.querySelectorAll("[data-opt]").forEach(b=>b.onclick=()=>{
      const idx=+b.dataset.opt;
      if(q.multiSelect){
        if(revealed)return;
        sel=Array.isArray(sel)?sel:[];
        sel=sel.includes(idx)?sel.filter(x=>x!==idx):[...sel,idx];draw();
      }else if(!revealed){
        sel=idx;revealed=true;const ok=isCorrect(q,sel);
        results[i]={q,sel,ok};recordAnswer(q,ok);save();draw();
      }
    });
    const ms=$("#multiSubmit");if(ms)ms.onclick=()=>{
      revealed=true;const ok=isCorrect(q,sel||[]);
      results[i]={q,sel:sel||[],ok};recordAnswer(q,ok);save();draw()};
    if(revealed){bindQActions(q,draw);
      $("#nextBtn").onclick=()=>{i++;sel=null;revealed=false;
        if(i<questions.length)draw();else finish()}; }
  }
  function finish(){
    clearInterval(timer);
    const correct=results.filter(r=>r.ok).length;
    let points=correct*10;
    if(mode==="daily"){
      if(S.dailyDone[todayKey()])points=0;
      else{S.dailyDone[todayKey()]=true;points=correct}
    }
    finishAttempt(mode,track,results,correct,points);
    if(onDone)onDone();
    quizSummary(title,results,points,mode);
  }
  if(minutes){timer=setInterval(()=>{remain--;
    const p=$("#timerPill");
    if(p)p.textContent=`⏱️ ${BN(Math.floor(Math.max(remain,0)/60))}:${String(Math.max(remain,0)%60).padStart(2,"0")}`;
    if(remain<=0){clearInterval(timer);
      for(let j=i;j<questions.length;j++)if(!results[j])results[j]={q:questions[j],sel:null,ok:false};
      finish()}},1000)}
  draw();
}
function quizSummary(title,results,points,mode){
  const correct=results.filter(r=>r.ok).length,total=results.length;
  const wrong=results.filter(r=>!r.ok);
  const weakMap={};
  wrong.forEach(r=>{const k=r.q.subject||r.q.chapter_or_topic||"অন্যান্য";weakMap[k]=(weakMap[k]||0)+1});
  const weak=Object.entries(weakMap).sort((a,b)=>b[1]-a[1]).slice(0,5);
  setHTML(`<div class="empty" style="padding-bottom:8px"><div class="big">${correct/total>=0.8?"🏆":correct/total>=0.5?"👏":"💪"}</div>
  <h1>${esc(title)} — ফলাফল</h1>
  <p style="font-size:20px"><b>${BN(correct)}/${BN(total)}</b> সঠিক (${BN(Math.round(correct/total*100))}%)</p>
  <p class="muted">ভুল ${BN(wrong.length)}টি${points?` • +${BN(points)} পয়েন্ট`:""}</p></div>
  ${weak.length?`<h3>দুর্বল টপিক</h3><div class="list">${weak.map(([k,v])=>
    `<div class="row" style="cursor:default"><span class="grow">${esc(k)}</span><span class="count">${BN(v)}টি ভুল</span></div>`).join("")}</div>`:""}
  ${wrong.length?`<button class="btn block" id="retryWrong" style="margin-top:16px">ভুলগুলো আবার অনুশীলন করো (${BN(wrong.length)}টি)</button>`:""}
  <button class="btn ghost block" id="againBtn" style="margin-top:10px">আবার অনুশীলন</button>
  <button class="btn soft block" id="homeBtn" style="margin-top:10px">হোমে যাও</button>
  <h3>উত্তর পর্যালোচনা</h3>
  <div class="list">${results.map((r,i)=>`
    <div class="card"><div class="qmeta"><span class="pill ${r.ok?"":"grey"}">${r.ok?"✅":"❌"} প্রশ্ন ${BN(i+1)}</span>
    ${r.q.source_tag?`<span class="pill grey">${esc(r.q.source_tag)}</span>`:""}</div>
    <div class="qtext" style="font-size:16px">${richText(r.q.question)}</div>
    <p class="small" style="margin:4px 0">তোমার উত্তর: <b>${r.sel==null?"দেওয়া হয়নি":(Array.isArray(r.sel)?r.sel.map(x=>LETTERS[x]).join(", "):LETTERS[r.sel])}</b>
    • সঠিক: <b>${correctSet(r.q).map(x=>LETTERS[x]).join(", ")}</b></p>
    ${r.q.explanation?`<div class="expl">${richText(r.q.explanation)}</div>`:""}</div>`).join("")}</div>`);
  const rw=$("#retryWrong");if(rw)rw.onclick=()=>runQuiz({mode:"practice",title:title+" • ভুলগুলো",questions:shuffle(wrong.map(r=>r.q)),track:"retry"});
  $("#againBtn").onclick=()=>go("setup",{scope:{kind:"goals"},title:"অনুশীলন",tab:"exam"});
  $("#homeBtn").onclick=()=>go("home");
}

/* ---------- model test (exam mode) ---------- */
async function startMock(scope,title){
  loading("মডেল টেস্টের প্রশ্ন সাজানো হচ্ছে…");
  let pool;
  try{pool=await scopeQuestions(scope)}catch(e){console.error(e);toast("প্রশ্ন লোড হয়নি");return go("home")}
  if(!pool.length){toast("এই বিভাগে প্রশ্ন নেই");return go("home")}
  const track=scope.track||"bcs";
  const pat={...(PATTERNS[track]||PATTERNS.ssc)};
  const isFull=scope.kind==="track"||scope.kind==="unit"||scope.kind==="ssc-subject";
  if(!isFull){pat.n=Math.min(30,pool.length);pat.min=Math.min(30,pat.n)}
  let questions;
  if(track==="nursing"&&isFull){
    const tf=shuffle(pool.filter(q=>q.multiSelect)),sba=shuffle(pool.filter(q=>!q.multiSelect));
    questions=[...tf.slice(0,50),...sba.slice(0,50)];
  }else questions=shuffle(pool).slice(0,Math.min(pat.n,pool.length));
  if(questions.length<pat.n)pat.min=Math.max(5,Math.round(pat.min*questions.length/pat.n));
  runMock({title,questions,track,minutes:pat.min,neg:pat.neg});
}
function runMock({title,questions,track,minutes,neg}){
  const answers=new Array(questions.length).fill(null);
  let i=0,remain=minutes*60,submitted=false;
  const timer=setInterval(()=>{remain--;
    const p=$("#timerPill");
    if(p)p.textContent=`⏱️ ${BN(Math.floor(Math.max(remain,0)/60))}:${String(Math.max(remain,0)%60).padStart(2,"0")}`;
    if(remain<=0&&!submitted)submit()},1000);
  function draw(){
    const q=questions[i];const done=answers.filter(a=>a!==null).length;
    setHTML(`<div style="display:flex;align-items:center;gap:8px">
      <button class="chip" id="quitBtn">✕ বের হও</button><div class="spacer"></div>
      <span class="pill" id="timerPill">⏱️ ${BN(Math.floor(remain/60))}:${String(remain%60).padStart(2,"0")}</span></div>
    <p class="muted small" style="margin:8px 0 0">${esc(title)} • উত্তর শেষে দেখাবে${neg?` • ভুলে −${BN(neg)}`:""}</p>
    ${qHeader(q,i,questions.length,`<span class="pill grey">${BN(done)}টি উত্তর দেওয়া • ${BN(questions.length-done)}টি বাকি</span>`)}
    <div class="qtext">${richText(q.question)}</div>
    ${q.multiSelect?'<p class="muted small">সব সত্য বিবৃতি বাছাই করো</p>':""}
    <div id="opts">${optHTML(q,{sel:answers[i],revealed:false})}</div>
    <div style="display:flex;gap:8px;margin-top:6px">
      <button class="btn ghost" id="prevBtn" style="flex:1" ${i===0?"disabled":""}>← আগের</button>
      <button class="btn ghost" id="paletteBtn" style="flex:1">প্রশ্ন-তালিকা</button>
      <button class="btn" id="nextBtn" style="flex:1">${i+1<questions.length?"পরের →":"শেষ প্রশ্ন"}</button></div>
    <button class="btn block" id="submitBtn" style="margin-top:12px;background:var(--amber)">পরীক্ষা জমা দাও</button>`);
    $("#quitBtn").onclick=()=>{if(confirm("পরীক্ষা ছেড়ে বের হবে? উত্তর সংরক্ষিত হবে না।")){clearInterval(timer);go("home")}};
    document.querySelectorAll("[data-opt]").forEach(b=>b.onclick=()=>{
      const idx=+b.dataset.opt;
      if(q.multiSelect){
        const cur=Array.isArray(answers[i])?answers[i]:[];
        answers[i]=cur.includes(idx)?cur.filter(x=>x!==idx):[...cur,idx];
        if(!answers[i].length)answers[i]=null;
      }else answers[i]=answers[i]===idx?null:idx;
      draw();
    });
    $("#prevBtn").onclick=()=>{if(i>0){i--;draw()}};
    $("#nextBtn").onclick=()=>{if(i+1<questions.length){i++;draw()}};
    $("#paletteBtn").onclick=palette;
    $("#submitBtn").onclick=()=>{
      const left=answers.filter(a=>a===null).length;
      if(left&&!confirm(`${left}টি প্রশ্নের উত্তর বাকি আছে। তবু জমা দেবে?`))return;
      submit();
    };
  }
  function palette(){
    const div=document.createElement("div");div.className="modal";
    div.innerHTML=`<div class="sheet"><h2 style="margin-top:0">প্রশ্ন-তালিকা</h2>
    <p class="muted small">সবুজ = উত্তর দেওয়া • হলুদ বর্ডার = এখনকার প্রশ্ন</p>
    <div class="palette">${questions.map((_,j)=>
      `<button class="pal ${answers[j]!==null?"done":""} ${j===i?"cur":""}" data-j="${j}">${BN(j+1)}</button>`).join("")}</div>
    <button class="btn ghost block" id="palClose">বন্ধ করো</button></div>`;
    document.body.appendChild(div);
    div.querySelectorAll("[data-j]").forEach(b=>b.onclick=()=>{i=+b.dataset.j;div.remove();draw()});
    $("#palClose").onclick=()=>div.remove();
    div.onclick=e=>{if(e.target===div)div.remove()};
  }
  function submit(){
    if(submitted)return;submitted=true;clearInterval(timer);
    const results=questions.map((q,j)=>{
      const sel=answers[j];const ok=sel!==null&&isCorrect(q,sel);
      if(sel!==null)recordAnswer(q,ok);
      return{q,sel,ok};
    });
    save();
    const correct=results.filter(r=>r.ok).length;
    const wrong=results.filter(r=>r.sel!==null&&!r.ok).length;
    const skipped=results.length-correct-wrong;
    const marks=correct-wrong*neg;
    finishAttempt("mock",track,results,marks,Math.max(0,Math.round(marks))*2);
    setHTML(`<div class="empty" style="padding-bottom:8px"><div class="big">🏁</div>
    <h1>${esc(title)} — ফলাফল</h1>
    <p style="font-size:22px"><b>${BN(Math.round(marks*100)/100)}</b> / ${BN(results.length)} মার্ক</p>
    <p class="muted">সঠিক ${BN(correct)}টি • ভুল ${BN(wrong)}টি${neg?` (−${BN(Math.round(wrong*neg*100)/100)} কাটা)`:""} • বাদ ${BN(skipped)}টি</p></div>
    <button class="btn block" id="homeBtn">হোমে যাও</button>
    <h3>উত্তর পর্যালোচনা (ব্যাখ্যাসহ)</h3>
    <div class="list">${results.map((r,j)=>`
      <div class="card"><div class="qmeta"><span class="pill ${r.ok?"":"grey"}">${r.sel===null?"⏭️ বাদ":r.ok?"✅ সঠিক":"❌ ভুল"} • প্রশ্ন ${BN(j+1)}</span>
      ${r.q.source_tag?`<span class="pill grey">${esc(r.q.source_tag)}</span>`:""}</div>
      <div class="qtext" style="font-size:16px">${richText(r.q.question)}</div>
      <div>${optHTML(r.q,{sel:r.sel,revealed:true})}</div>
      ${r.q.explanation?`<div class="expl">${richText(r.q.explanation)}</div>`:""}
      ${qActions(r.q)}</div>`).join("")}</div>`);
    $("#homeBtn").onclick=()=>go("home");
    document.querySelectorAll("#bmBtn").forEach(()=>{});
    /* bind first visible actions generically */
    document.querySelectorAll(".card").forEach((card,j)=>{
      const bm=card.querySelector("#bmBtn"),rp=card.querySelector("#reportBtn"),q=results[j].q;
      if(bm)bm.onclick=()=>{S.bookmarks[q.id]?delete S.bookmarks[q.id]:S.bookmarks[q.id]={q,at:Date.now()};save();toast("হয়ে গেছে 🔖")};
      if(rp)rp.onclick=()=>reportSheet(q);
    });
  }
  draw();
}

/* ---------- daily quiz ---------- */
async function startDaily(scope=null,title=null){
  loading("আজকের সেট সাজানো হচ্ছে…");
  const rand=seededRand("daily-"+todayKey()+(scope?JSON.stringify(scope):""));
  let pool=[];
  try{
    if(scope)pool=await scopeQuestions(scope);
    else{
      const tracks=goalTracks();
      for(const t of tracks){
        /* load a rotating slice per track so daily stays light */
        let files=trackFiles(t);
        if(t==="ntrca"){const subs=Object.values(CAT.tracks.ntrca.subjectFiles);files=subs[Math.floor(rand()*subs.length)]}
        if(t==="master-english")files=[files[Math.floor(rand()*files.length)]];
        if(t==="du"||t==="ru"){const us=Object.values(CAT.tracks[t].unitFiles);files=[us[Math.floor(rand()*us.length)]]}
        pool.push(...await loadFiles(files));
      }
    }
  }catch(e){console.error(e);toast("প্রশ্ন লোড হয়নি");return go("home")}
  if(!pool.length){toast("প্রশ্ন পাওয়া যায়নি");return go("home")}
  const questions=shuffle(pool,rand).slice(0,30);
  runQuiz({mode:"daily",title:title||"ডেইলি কুইজ",questions,track:scope?.track||"daily",minutes:30});
}

/* ---------- history ---------- */
function viewHistory(){
  const tab=view.histTab||"bookmark";
  const items=tab==="bookmark"?Object.values(S.bookmarks).sort((a,b)=>b.at-a.at)
    :tab==="wrong"?Object.values(S.mistakes).sort((a,b)=>b.at-a.at):null;
  setHTML(`<h1>হিস্ট্রি</h1>
  <div class="seg" style="margin:10px 0 14px">
    <button data-ht="bookmark" class="${tab==="bookmark"?"on":""}">🔖 দাগানো (${BN(Object.keys(S.bookmarks).length)})</button>
    <button data-ht="wrong" class="${tab==="wrong"?"on":""}">❌ পূর্বের ভুল (${BN(Object.keys(S.mistakes).length)})</button>
    <button data-ht="exams" class="${tab==="exams"?"on":""}">📋 পরীক্ষা</button></div>
  ${tab==="exams"?examHistoryHTML():items.length?`
    <button class="btn block" id="practiceThese" style="margin-bottom:12px">এগুলো অনুশীলন করো (${BN(items.length)}টি)</button>
    <div class="list">${items.map(({q})=>`
      <div class="card"><div class="qmeta">${q.subject?`<span class="pill">${esc(q.subject)}</span>`:""}
      ${q.source_tag?`<span class="pill grey">${esc(q.source_tag)}</span>`:""}</div>
      <div class="qtext" style="font-size:16px">${richText(q.question)}</div>
      <p class="small" style="margin:4px 0">সঠিক উত্তর: <b>${correctSet(q).map(i=>LETTERS[i]+". "+esc(q.options[i])).join(" • ")}</b></p>
      ${q.explanation?`<div class="expl">${richText(q.explanation)}</div>`:""}</div>`).join("")}</div>`
  :`<div class="empty"><div class="big">${tab==="bookmark"?"🔖":"🌱"}</div>
    <p>${tab==="bookmark"?"কোনো প্রশ্ন দাগানো হয়নি। অনুশীলনের সময় 🔖 চাপলেই এখানে আসবে।":"কোনো ভুল প্রশ্ন জমা হয়নি।"}</p></div>`}`);
  document.querySelectorAll("[data-ht]").forEach(b=>b.onclick=()=>go("history",{tab:"history",histTab:b.dataset.ht}));
  const pt=$("#practiceThese");
  if(pt)pt.onclick=()=>runQuiz({mode:"practice",title:tab==="bookmark"?"দাগানো প্রশ্ন":"পূর্বের ভুল",
    questions:shuffle(items.map(x=>x.q)),track:"history"});
}
function examHistoryHTML(){
  if(!S.attempts.length)return `<div class="empty"><div class="big">📋</div><p>এখনো কোনো পরীক্ষা দেওয়া হয়নি।</p></div>`;
  const names={practice:"অনুশীলন",mock:"মডেল টেস্ট",daily:"ডেইলি কুইজ"};
  return `<div class="list">${[...S.attempts].reverse().slice(0,50).map(a=>`
    <div class="row" style="cursor:default"><span class="grow"><b>${names[a.mode]||a.mode}</b>
    <span class="muted small"> • ${esc(a.date)}</span></span>
    <span class="count">${BN(a.correct)}/${BN(a.total)}</span></div>`).join("")}</div>`;
}

/* ---------- progress ---------- */
function viewProgress(){
  const weekAgo=Date.now()-7*864e5;
  const weekPoints=Object.entries(S.pointsByDay).filter(([d])=>new Date(d).getTime()>=weekAgo).reduce((s,[,v])=>s+v,0);
  const best=S.attempts.reduce((m,a)=>Math.max(m,a.total?a.correct/a.total:0),0);
  const totalCorrect=S.attempts.reduce((s,a)=>s+a.correct,0);
  const totalQ=S.attempts.reduce((s,a)=>s+a.total,0);
  const subjects=Object.values(S.subjectStats).filter(v=>v.total>=3)
    .sort((a,b)=>a.correct/a.total-b.correct/b.total).slice(0,10);
  const last7=[...Array(7)].map((_,i)=>{const d=new Date();d.setDate(d.getDate()-(6-i));
    const k=d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
    return{label:["রবি","সোম","মঙ্গল","বুধ","বৃহ","শুক্র","শনি"][d.getDay()],points:S.pointsByDay[k]||0}});
  const maxP=Math.max(10,...last7.map(d=>d.points));
  setHTML(`<h1>প্রোগ্রেস</h1>
  <div class="card" style="display:flex;gap:14px;align-items:center">
    <div style="width:58px;height:58px;border-radius:50%;background:var(--soft);display:grid;place-items:center;font-size:26px">🎓</div>
    <div class="grow"><b style="font-size:18px">${esc(S.profile.name||"শিক্ষার্থী")}</b>
    <div class="muted small">লক্ষ্য: ${GOALS.filter(g=>S.profile.goals.includes(g.id)).map(g=>g.name).join(", ")||"সব বিভাগ"}</div></div>
    <button class="btn soft" id="editProfile">বদলাও</button></div>
  <h2>আমার রেকর্ড</h2>
  <div class="statgrid">
    <div class="card"><b>⭐ ${BN(S.points)}</b><span>মোট পয়েন্ট</span></div>
    <div class="card"><b>🔥 ${BN(streak())}</b><span>দিনের স্ট্রিক</span></div>
    <div class="card"><b>${BN(S.attempts.length)}</b><span>মোট পরীক্ষা</span></div>
    <div class="card"><b>${totalQ?BN(Math.round(totalCorrect/totalQ*100))+"%":"—"}</b><span>সার্বিক সঠিক</span></div>
    <div class="card"><b>${BN(weekPoints)}</b><span>এই সপ্তাহে পয়েন্ট</span></div>
    <div class="card"><b>${best?BN(Math.round(best*100))+"%":"—"}</b><span>সেরা স্কোর</span></div>
    <div class="card"><b>${BN(Object.keys(S.bookmarks).length)}</b><span>দাগানো প্রশ্ন</span></div>
    <div class="card"><b>${BN(Object.keys(S.mistakes).length)}</b><span>ভুলের খাতা</span></div>
  </div>
  <h2>গত ৭ দিনের পয়েন্ট</h2>
  <div class="card">${last7.map(d=>`<div class="bar-row"><span class="lbl">${d.label}</span>
    <span class="track"><i style="width:${d.points/maxP*100}%"></i></span><b>${BN(d.points)}</b></div>`).join("")}</div>
  ${subjects.length?`<h2>বিষয়ভিত্তিক রিপোর্ট (দুর্বল আগে)</h2>
  <div class="card">${subjects.map(v=>{const p=Math.round(v.correct/v.total*100);return`
    <div class="bar-row"><span class="lbl">${esc(v.label)}</span>
    <span class="track"><i style="width:${p}%;${p<60?"background:var(--red)":""}"></i></span><b>${BN(p)}%</b></div>`}).join("")}</div>`:""}
  <h2>আমার পাঠানো রিপোর্ট (${BN(S.reports.length)})</h2>
  ${S.reports.length?`<div class="list">${[...S.reports].reverse().map(r=>`
    <div class="card"><b>${esc(r.reason)}</b><p class="small" style="margin:4px 0">${esc(r.question.slice(0,160))}</p>
    ${r.note?`<p class="muted small">${esc(r.note)}</p>`:""}</div>`).join("")}</div>
  <p class="muted small">রিপোর্ট এই ফোনেই সংরক্ষিত থাকে (স্ট্যাটিক সংস্করণে সার্ভার নেই)।</p>`
  :'<p class="muted">কোনো রিপোর্ট পাঠানো হয়নি।</p>'}
  <footer class="credit">প্রস্তুতি • ডেভেলপার: মোঃ আব্দুল্লাহ<br>প্রোগ্রেস এই ডিভাইসেই সংরক্ষিত থাকে</footer>`);
  $("#editProfile").onclick=()=>{S.profile.onboarded=false;save();render()};
}

/* ---------- search ---------- */
async function viewSearch(){
  const q=view.q;
  loading("খোঁজা হচ্ছে…");
  let idx;
  try{const parts=await Promise.all([1,2,3].map(i=>loadJSON(`data/search-index-${i}.json`)));idx=parts.flat()}catch(e){return setHTML(`<div class="empty"><p>সার্চ লোড হয়নি।</p></div>`)}
  const needle=q.toLowerCase();
  const hits=idx.filter(r=>r[3].toLowerCase().includes(needle)||r[4].includes(q)||r[5].includes(q));
  setHTML(`${backBtn()}<h1>সার্চ: ${esc(q)}</h1>
  <p class="muted">${BN(hits.length)}টি প্রশ্ন পাওয়া গেছে${hits.length>50?" (প্রথম ৫০টি দেখানো হচ্ছে)":""}</p>
  <div class="list" style="margin-top:12px">${hits.slice(0,50).map(r=>`
    <button class="row" data-hit="${esc(r[0])}" data-file="${esc(r[2])}">
      <span class="grow"><b style="font-weight:600">${esc(r[3].slice(0,120))}</b>
      <span class="muted small" style="display:block">${esc(r[4]||r[5])}</span></span><span class="chev">›</span></button>`).join("")
    ||'<div class="empty"><div class="big">🔍</div><p>কোনো প্রশ্ন পাওয়া যায়নি।</p></div>'}</div>`);
  bindBack(()=>go("bank"));
  document.querySelectorAll("[data-hit]").forEach(b=>b.onclick=async()=>{
    loading();
    const qs=await loadFiles([b.dataset.file]);
    const question=qs.find(x=>x.id===b.dataset.hit);
    if(question)runQuiz({mode:"practice",title:"সার্চ থেকে অনুশীলন",questions:[question],track:question.track});
  });
}

/* ---------- init ---------- */
(async()=>{
  try{CAT=await loadJSON("data/catalog.json")}
  catch(e){$("#app").innerHTML=`<div class="empty"><div class="big">⚠️</div><p>অ্যাপ লোড হয়নি। ইন্টারনেট সংযোগ দেখে আবার চেষ্টা করো।</p></div>`;return}
  view={name:"home",tab:"home"};
  render();
  if("serviceWorker" in navigator&&location.protocol.startsWith("http"))
    navigator.serviceWorker.register("sw.js").catch(()=>{});
})();
