const $=s=>document.querySelector(s),$$=s=>document.querySelectorAll(s);
const esc=s=>String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
/* a file name in two parts: if space runs out, the middle goes and the end stays */
const mid=n=>{n=String(n);const k=Math.max(0,n.length-7);return `<span>${esc(n.slice(0,k))}</span><span>${esc(n.slice(k))}</span>`};
const S={};let TT;const nPh=n=>n+(n===1?" photo":" photos");
const toast=m=>{const t=$("#toast");clearTimeout(TT);if(!m)return t.classList.add("hidden");t.textContent=m;t.classList.remove("hidden");TT=setTimeout(()=>t.classList.add("hidden"),m.endsWith("…")?120000:2200)};
const api=(p,o={})=>fetch("/api/admin/"+p,{...o,headers:{"X-Admin":"1",...(o.headers||{})}}).then(r=>{if(r.status===401){showLogin();throw new Error("login")}return r});
const put=async(p,obj)=>{const r=await api(p,{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify(obj)}).catch(e=>{if(e.message!=="login")toast("Could not save. Check your internet and try again.");throw e});if(!r.ok){toast("Could not save");throw new Error("save")}toast("Saved ✓");
  if(/^data\/(site|events)$/.test(p))fetch(`/api/${p}.json`,{cache:"reload"}).catch(()=>{}); /* this browser forgets the old copy, so you see your change at once */
};
/* saves run one after another, each with the data as it was when you clicked */
let WQ=Promise.resolve();
const save=(p,obj)=>{const now=JSON.parse(JSON.stringify(obj));return WQ=WQ.catch(()=>{}).then(()=>put(p,now))};
const pub=u=>fetch(u,{cache:"no-store"}).then(r=>r.json());
const srcOf=e=>typeof e==="object"?e.src:e;
/* removes the files of many photos with one request; only called after the change itself is saved */
const delImgs=l=>{const s=l.map(srcOf).filter(x=>x&&x.startsWith("/img/"));return s.length?api("img-delete",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(s)}).catch(()=>{}):0};
const th=s=>s.startsWith("/img/")?s.replace(".jpg","_t.jpg"):s;
const arr=x=>Array.isArray(x)?x:[];

/* on a touch screen a tap is very short, so the scratch stays a moment longer to be seen */
document.addEventListener("pointerdown",e=>{const b=e.pointerType==="touch"&&e.target.closest(".btn,.calhead button:not(:disabled),button.d,.nav a,.tabs button");if(!b)return;b.classList.add("scar");setTimeout(()=>b.classList.remove("scar"),700)});

/* login */
function showLogin(){$("#app").classList.add("hidden");$("#login").classList.remove("hidden")}
async function init(){
  try{const r=await fetch("/api/admin/status",{headers:{"X-Admin":"1"}});if(r.status!==200)return showLogin();S.drive=(await r.json()).drive;await load();$("#login").classList.add("hidden");$("#app").classList.remove("hidden")}catch(e){showLogin()}
}
async function login(){
  $("#err").textContent="";if(!$("#pw").value){$("#err").textContent="Enter your password";return $("#pw").focus()}
  let r;try{r=await fetch("/api/login",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({password:$("#pw").value})})}catch(e){$("#err").textContent="Could not connect. Check your internet and try again.";return}
  if(r.ok){$("#pw").value="";init()}else $("#err").textContent=r.status===429?"Too many tries. Wait 10 minutes, then try again.":"Wrong password";
}
$("#go").onclick=login;$("#pw").onkeydown=e=>{if(e.key==="Enter")login()};
$("#out").onclick=async()=>{await api("logout",{method:"POST"}).catch(()=>{});location.reload()};
$$("#tabs [data-t]").forEach(b=>b.onclick=()=>{$$("#tabs [data-t]").forEach(x=>x.setAttribute("aria-pressed",x===b));["cal","site","events","gal"].forEach(t=>$("#p-"+t).classList.toggle("hidden",t!==b.dataset.t))});

/* photo processing and upload (resized in the browser first) */
const scale=(b,max,q)=>{const r=Math.min(1,max/Math.max(b.width,b.height)),c=document.createElement("canvas");c.width=Math.round(b.width*r);c.height=Math.round(b.height*r);c.getContext("2d").drawImage(b,0,0,c.width,c.height);return new Promise(res=>c.toBlob(res,"image/jpeg",q))};
/* client galleries: the untouched original is kept too, for downloads. Drive photos are copied from Google straight to storage. */
const TYPES={jpg:"image/jpeg",jpeg:"image/jpeg",png:"image/png",webp:"image/webp",heic:"image/heic",heif:"image/heif",avif:"image/avif",gif:"image/gif",bmp:"image/bmp",tif:"image/tiff",tiff:"image/tiff"};
async function keepOriginal(id,f,drive){
  let r;
  if(drive)r=await api("drive-original?"+new URLSearchParams({id:drive.id,photo:id,size:drive.size,md5:drive.md5Checksum,type:drive.mimeType}),{method:"POST"});
  else{
    const type=f.type||TYPES[f.name.split(".").pop().toLowerCase()]||"",sum=await crypto.subtle.digest("SHA-256",await f.arrayBuffer());
    r=await api("original?id="+id,{method:"PUT",headers:{"Content-Type":type,"X-Sha256":[...new Uint8Array(sum)].map(b=>b.toString(16).padStart(2,"0")).join("")},body:f});
  }
  if(!r.ok||(await r.json()).size!==f.size)throw new Error("original");
  return f.size;
}
async function uploadFile(f,keep,drive){
  const id=crypto.randomUUID().replace(/-/g,"").slice(0,16);
  const bmp=await createImageBitmap(f,{imageOrientation:"from-image"});
  const parts=[[await scale(bmp,2000,.86),0],[await scale(bmp,800,.8),1]];
  const src=`/img/${id}.jpg`,out={src,name:f.name.replace(/\.[^.]+$/,"")};
  try{
    for(const [b,t] of parts){const r=await api(`upload?id=${id}&t=${t}`,{method:"PUT",headers:{"Content-Type":"image/jpeg"},body:b});if(!r.ok)throw new Error("upload")}
    if(keep)out.full=await keepOriginal(id,f,drive);
  }catch(e){await delImgs([src]);throw e} /* a photo is added complete or not at all */
  return out;
}
async function uploadMany(files,keep){
  const out=[],bad=[];let n=0;
  for(const f of files){toast(`Uploading ${++n} of ${files.length}…`);try{out.push(await uploadFile(f,keep))}catch(e){console.warn(f.name,e);bad.push(f.name)}}
  if(bad.length){toast("");alert(`${out.length} of ${files.length} uploaded. These did not work, so please add them again:\n\n${bad.join("\n")}`)}else if(out.length)toast("Uploaded ✓");return out;
}

/* change the order: drag a photo by its handle (or anywhere on it with a mouse), or tap the handle and type its new place */
function sortable(grid,move){
  const tiles=()=>[...grid.querySelectorAll(".at")];
  grid.onpointerdown=e=>{
    const h=e.target.closest(".mv"),t=e.target.closest(".at");
    if(!t||e.button||(!h&&(e.pointerType!=="mouse"||e.target.closest("button"))))return;
    e.preventDefault();if(h)h.focus({preventScroll:true});grid.setPointerCapture(e.pointerId);
    const all=tiles(),from=all.indexOf(t),x0=e.clientX,y0=e.clientY,s0=scrollY;let x=x0,y=y0,on=false,to=from,raf;
    const step=()=>{
      if(on){
        if(y<110)scrollBy({top:-14,behavior:"instant"});else if(y>innerHeight-70)scrollBy({top:14,behavior:"instant"});
        t.style.translate=`${x-x0}px ${y-y0+scrollY-s0}px`;
        const o=document.elementFromPoint(x,y),k=all.indexOf(o&&o.closest(".at"));
        if(k>-1&&k!==to){to=k;all.forEach((a,i)=>{a.classList.toggle("to-l",i===to&&to<from);a.classList.toggle("to-r",i===to&&to>from)})}
      }
      raf=requestAnimationFrame(step)};
    raf=requestAnimationFrame(step);
    grid.onpointermove=m=>{if(m.pointerId!==e.pointerId)return;x=m.clientX;y=m.clientY;if(!on&&Math.hypot(x-x0,y-y0)>6){on=true;t.classList.add("lift")}};
    const end=ok=>{cancelAnimationFrame(raf);grid.onpointermove=grid.onpointerup=grid.onpointercancel=null;t.style.translate="";all.forEach(a=>a.classList.remove("lift","to-l","to-r"));
      if(ok&&on&&to!==from)move(from,to);
      else if(ok&&!on&&h){const n=parseInt(prompt(`Move this photo to which place? Type a number from 1 (first) to ${all.length} (last).`,from+1),10);if(n){const k=Math.min(all.length,Math.max(1,n))-1;if(k!==from)move(from,k)}}};
    grid.onpointerup=m=>{if(m.pointerId===e.pointerId)end(true)};grid.onpointercancel=m=>{if(m.pointerId===e.pointerId)end(false)};
  };
  grid.onkeydown=e=>{
    const h=e.target.closest(".mv"),d={ArrowLeft:-1,ArrowUp:-1,ArrowRight:1,ArrowDown:1}[e.key];if(!h||!d)return;
    e.preventDefault();const i=tiles().indexOf(h.parentNode),k=i+d;if(k>=0&&k<tiles().length)move(i,k,true)};
}
/* reusable photo grid: obj.photos (and obj.cover) are edited, persist() saves */
function manager(host,obj,persist,opt={}){
  const L=()=>arr(obj.photos);
  /* show the change straight away, save behind it, and put it back if saving fails */
  const change=async f=>{const was=[obj.photos,obj.cover];obj.photos=[...L()];f();render();try{await persist();return true}catch(e){[obj.photos,obj.cover]=was;render();return false}};
  /* a hero photo that is not one of the photos in the grid is deleted once another one replaces it */
  const drop=old=>old&&old!==obj.cover&&!L().some(e=>srcOf(e)===old)?delImgs([old]):0;
  const setCover=async s=>{const old=obj.cover;if(await change(()=>obj.cover=s))await drop(old)};
  const render=()=>{
    if(opt.draw)opt.draw();
    host.innerHTML=`<div class="am">${L().map((e,i)=>{const s=srcOf(e);return `<div class="at ${opt.cover&&obj.cover===s?"cv":""}"><img src="${esc(th(s))}" alt="" loading="lazy" decoding="sync" draggable="false">${opt.objects&&e.name?`<b class="mid code">${mid(e.name)}</b>`:""}${opt.cover?`<button class="c" data-c="${i}" aria-label="Use as ${opt.cover}" title="Use as ${opt.cover}">★</button>`:""}<button class="x" data-d="${i}" aria-label="Delete photo">✕</button><button class="mv" aria-label="Move photo ${i+1}. Drag it, or use the arrow keys." title="Drag to move">⠿</button></div>`}).join("")||'<p class="sm">No photos yet.</p>'}</div>${L().length>1?'<p class="sm">Drag ⠿ to change the order, or tap it to type a place number.</p>':""}<label class="btn ghost" style="cursor:pointer">+ Add photos<input type="file" accept="image/*" multiple></label>`;
    host.querySelector("input").onchange=async e=>{const added=await uploadMany([...e.target.files],opt.objects);if(!added.length)return;await change(()=>obj.photos.push(...(opt.objects?added:added.map(a=>a.src))))};
    sortable(host.querySelector(".am"),(from,to,key)=>{change(()=>{const [e]=obj.photos.splice(from,1);obj.photos.splice(to,0,e)});if(key)host.querySelectorAll(".mv")[to].focus()});
    host.querySelectorAll("[data-d]").forEach(b=>b.onclick=async()=>{if(!confirm("Delete this photo?"))return;let e;if(await change(()=>{[e]=obj.photos.splice(+b.dataset.d,1);if(opt.cover&&obj.cover===srcOf(e))obj.cover=""}))await delImgs([e])});
    host.querySelectorAll("[data-c]").forEach(b=>b.onclick=()=>setCover(srcOf(L()[+b.dataset.c])));
  };
  render();return {render,setCover};
}

/* load everything */
async function load(){
  [S.site,S.events,S.av]=await Promise.all([pub("/api/data/site.json"),pub("/api/data/events.json"),pub("/api/data/availability.json")]);
  siteOK=JSON.stringify(S.site);S.bk=new Set(S.av.booked||[]);S.off=new Set(S.av.unavailable||[]);
  const b=await api("bookings");S.book=b.ok?await b.json():{};
  drawCal();drawSite();drawEvents();loadGalleries();
}

/* calendar */
let Y=new Date().getFullYear(),M=new Date().getMonth();
const MN=["January","February","March","April","May","June","July","August","September","October","November","December"],DN=["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];
const key=(y,m,d)=>`${y}-${String(m+1).padStart(2,"0")}-${String(d).padStart(2,"0")}`;
const T0=new Date(),today=key(T0.getFullYear(),T0.getMonth(),T0.getDate());
const long=k=>new Date(k+"T00:00:00").toLocaleDateString("en-GB",{weekday:"long",day:"numeric",month:"long",year:"numeric"});
const stOf=k=>S.bk.has(k)?"bk":S.off.has(k)?"un":"av",STN={bk:"booked",un:"unavailable",av:"available"};
/* how soon a booking is, in words */
const inDays=k=>{const n=Math.round((new Date(k+"T00:00:00")-new Date(today+"T00:00:00"))/864e5);return n===0?"today":n===1?"tomorrow":n===-1?"yesterday":n>0?`in ${n} days`:`${-n} days ago`};
let SEL=today,dirty=false;
function drawCal(){
  $("#cm").textContent=MN[M]+" "+Y;
  let h=DN.map(n=>`<div class="dn">${n}</div>`).join("");
  const first=new Date(Y,M,1).getDay(),n=new Date(Y,M+1,0).getDate();
  for(let i=0;i<first;i++)h+="<div></div>";
  for(let d=1;d<=n;d++){
    const k=key(Y,M,d),st=stOf(k),has=!!S.book[k];
    h+=`<button class="d ${st}${k<today?" past":""}${has?" has":""}${k===SEL?" sel":""}" data-k="${k}" aria-pressed="${k===SEL}" aria-label="${long(k)}, ${STN[st]}${has?", has booking details":""}">${d}</button>`;
  }
  $("#cdays").innerHTML=h;
  $$("#cdays button").forEach(b=>b.onclick=()=>pick(b.dataset.k));
  drawView();
}
/* green date: popup. Red or gray date: shown beside the calendar (below it on a phone). */
function pick(k){
  SEL=k;drawCal();
  if(stOf(k)==="av"&&!S.book[k]&&k>=today)return openForm();
  $(`#cdays [data-k="${k}"]`)?.focus({preventScroll:true});
  if(innerWidth<860)$("#bkv").scrollIntoView({behavior:"smooth",block:"nearest"});
}
/* one save at a time, always on top of the newest stored calendar, so quick taps or a second device do not undo each other */
let Q=Promise.resolve();
const paint=ch=>{for(const [k,st] of Object.entries(ch)){S.bk.delete(k);S.off.delete(k);if(st==="bk")S.bk.add(k);if(st==="un")S.off.add(k)}drawCal()};
const setDays=ch=>{
  const was=Object.fromEntries(Object.keys(ch).map(k=>[k,stOf(k)]));paint(ch); /* the colour changes at once, and goes back if saving fails */
  return Q=Q.catch(()=>{}).then(async()=>{
  try{
    const a=await pub("/api/data/availability.json");if(!Array.isArray(a.booked))throw new Error("read");
    const bk=new Set(a.booked),off=new Set(a.unavailable||[]);
    for(const [k,st] of Object.entries(ch)){bk.delete(k);off.delete(k);if(st==="bk")bk.add(k);if(st==="un")off.add(k)}
    await put("data/availability",{booked:[...bk].sort(),unavailable:[...off].sort()});S.bk=bk;S.off=off;drawCal();
  }catch(e){paint(was);toast("Could not save the calendar. Please try again.");throw e}
})};


/* booking details (private) */
const F=$("#bkf"),BM=$("#bkm");
const clock=t=>new Date("2000-01-01T"+t).toLocaleTimeString("en-GB",{hour:"numeric",minute:"2-digit",hour12:true});
const SHOW=[["time","Start time",clock],["venue","Venue"],["hours","Hours"],["price","Price",v=>"RM "+v],["pictures","Pictures"],["client","Client"],["phone","Phone"],["style","Photo style"],["notes","Notes"]];
function drawView(){
  const b=S.book[SEL],st=stOf(SEL),color={bk:"--red",un:"--gray",av:"--ok"}[st],btn=(id,t,c="")=>`<button class="btn ${c}" id="${id}">${t}</button>`;
  $("#bkv").innerHTML=`<h3>${b?esc(b.title):long(SEL)}</h3>${b?`<p class="muted" style="margin:4px 0 0">${long(SEL)}</p>`:""}<p class="badge"><b style="background:var(${color})"></b>${{bk:"Booked · "+inDays(SEL),un:"Unavailable",av:"Available"}[st]}</p>`+
    (b?`<dl class="dl">${SHOW.filter(f=>b[f[0]]).map(([n,t,f])=>`<div><dt>${t}</dt><dd>${esc(f?f(b[n]):b[n])}</dd></div>`).join("")}</dl>`:`<p class="muted" style="margin:10px 0 0">${{bk:"This date is booked, but it has no details yet.",un:"Clients cannot ask for this date.",av:"No booking on this date."}[st]}</p>`)+
    `<div class="row">${b?btn("vedit","Edit")+btn("vcancel","Cancel booking","ghost"):st==="bk"?btn("vedit","Add details")+btn("vcancel","Cancel booking","ghost"):st==="un"?btn("vopen","Make available"):btn("vedit","Add booking")}</div>`;
  const on=(id,f)=>{const x=$("#"+id);if(x)x.onclick=f};
  on("vedit",openForm);on("vcancel",cancelBk);on("vopen",()=>setDays({[SEL]:"av"}).catch(()=>{}));
}
function openForm(){
  const b=S.book[SEL]||{};F.reset();dirty=false;
  for(const i of F.querySelectorAll("[name]"))i.value=i.name==="date"?SEL:b[i.name]||"";
  $("#bkt").textContent=(S.book[SEL]?"Edit booking: ":"Add booking: ")+long(SEL);
  $("#offrow").classList.toggle("hidden",stOf(SEL)!=="av"||!!S.book[SEL]);
  BM.classList.remove("hidden");$("#app").inert=true;const x=BM.firstElementChild;x.scrollTop=0;x.focus();
}
function closeForm(force){
  if(force!==true&&dirty&&!confirm("These booking details are not saved. Close anyway?"))return;
  dirty=false;BM.classList.add("hidden");$("#app").inert=false;$(`#cdays [data-k="${SEL}"]`)?.focus({preventScroll:true});
}
$("#bkno").onclick=closeForm;BM.onclick=e=>{if(e.target===BM)closeForm()};
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!BM.classList.contains("hidden"))closeForm()});
$("#mkoff").onclick=()=>{
  if(dirty&&!confirm("Make this date unavailable without saving what you typed?"))return;
  closeForm(true);setDays({[SEL]:"un"}).catch(()=>{});
};
F.oninput=()=>dirty=true;
addEventListener("beforeunload",e=>{if(dirty)e.preventDefault()});
const reBook=async()=>{const r=await api("bookings");if(r.ok)S.book=await r.json()};
F.onsubmit=async e=>{
  e.preventDefault();
  const b=Object.fromEntries(new FormData(F)),day=b.date,old=S.book[SEL]?SEL:"";
  if(!b.title.trim())return toast("Enter a title");if(!day)return toast("Choose a date");
  $("#bksave").disabled=true;
  try{
    const r=await api(`booking/${day}${old?"?from="+old:""}`,{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify(b)});
    if(!r.ok){const d=await r.json().catch(()=>({}));await reBook();drawCal();return toast(d.error||"Could not save the booking")}
    await reBook();SEL=day;[Y,M]=[+day.slice(0,4),+day.slice(5,7)-1];closeForm(true);drawCal();
    await setDays(old&&old!==day?{[old]:"av",[day]:"bk"}:{[day]:"bk"});toast("Booking saved ✓");
  }catch(x){if(dirty)toast("Could not save. Check your internet and try again.")}
  finally{$("#bksave").disabled=false}
};
async function cancelBk(){
  const day=SEL,has=!!S.book[day];if(!confirm(`Cancel the booking on ${long(day)}? ${has?"Its details are deleted for good and the":"The"} date becomes available again.`))return;
  try{if(has){const r=await api("booking/"+day,{method:"DELETE"});if(!r.ok)throw 0;await reBook()}await setDays({[day]:"av"});toast("Booking cancelled ✓")}catch(x){drawCal();toast("Could not cancel the booking. Please try again.")}
};
$("#cprev").onclick=()=>{M--;if(M<0){M=11;Y--}drawCal()};$("#cnext").onclick=()=>{M++;if(M>11){M=0;Y++}drawCal()};

/* site photos */
function drawSite(){
  const hero=()=>$("#heroimg").innerHTML=S.site.heroImage?`<img src="${esc(S.site.heroImage)}" alt="">`:'<div class="ph" style="--h:150"></div>';
  hero();
  $("#herofile").onchange=async e=>{const [a]=await uploadMany([...e.target.files].slice(0,1));if(!a)return;const old=S.site.heroImage;S.site.heroImage=a.src;hero();try{await saveSite()}catch(x){return hero()}await delImgs([old])};
  drawSections();drawCats();
}
/* the page already shows the change; if saving fails, go back to the last saved version */
let siteOK,waiting=0;
const saveSite=()=>{const now=JSON.stringify(S.site);waiting++;return save("data/site",S.site).then(()=>{siteOK=now;waiting--},e=>{waiting--;S.site=JSON.parse(siteOK);if(!waiting){drawSections();drawCats()}throw e}).then(()=>{if(!waiting&&JSON.stringify(S.site)!==siteOK){S.site=JSON.parse(siteOK);drawSections();drawCats()}})};
const SECS=[["portfolio","Portfolio"],["events","Recent events"],["how","How it works"],["book","Availability calendar"],["faq","FAQ"]];
function drawSections(){
  const off=new Set(S.site.hidden||[]);
  $("#secs").innerHTML=SECS.map(([id,n])=>`<label class="sw">${n}<input type="checkbox" role="switch" data-sec="${id}" ${off.has(id)?"":"checked"}></label>`).join("");
  $$("#secs input").forEach(b=>b.onchange=()=>{b.checked?off.delete(b.dataset.sec):off.add(b.dataset.sec);S.site.hidden=[...off];saveSite().catch(()=>{})});
}
/* a free web address for a section name, ignoring the section itself */
const catSlug=(title,me)=>{const base=slugify(title);let s=base,n=2;while(S.site.categories.some(x=>x!==me&&x.slug===s))s=base+"-"+n++;return s};
function drawCats(open){
  const C=S.site.categories;
  $("#cats").innerHTML=C.map((c,i)=>`<details ${c===open?"open":""}><summary>${esc(c.title)} <small>· ${nPh(arr(c.photos).length)}</small></summary><div><div class="tools"><input type="text" maxlength="40" value="${esc(c.title)}" aria-label="Section name" data-name="${i}"><button class="btn" data-save="${i}">Save name</button><button class="btn ghost mv" data-up="${i}" aria-label="Move ${esc(c.title)} up" ${i?"":"disabled"}>↑</button><button class="btn ghost mv" data-down="${i}" aria-label="Move ${esc(c.title)} down" ${i<C.length-1?"":"disabled"}>↓</button></div><div data-i="${i}"></div><button class="btn ghost" style="margin-top:12px" data-remove="${i}">Remove this section</button></div></details>`).join("")||'<p class="muted">No photo sections. The Portfolio part is hidden until you add one.</p>';
  $$("#cats [data-i]").forEach(h=>manager(h,C[+h.dataset.i],saveSite,{cover:"cover"}));
  const on=(k,f)=>$$(`#cats [data-${k}]`).forEach(b=>b.onclick=()=>f(+b.dataset[k]));
  on("save",async i=>{
    const c=C[i],t=$(`#cats [data-name="${i}"]`).value.trim();if(!t)return toast("Enter a section name");
    const s=catSlug(t,c);if(s!==c.slug){c.was=[...new Set([...(c.was||[]),c.slug])].filter(x=>x!==s);c.slug=s}
    c.title=t;drawCats(c);await saveSite()});
  const move=async(i,d)=>{const c=C[i];C.splice(i,1);C.splice(i+d,0,c);drawCats(c);await saveSite()};
  on("up",i=>move(i,-1));on("down",i=>move(i,1));
  on("remove",async i=>{
    const c=C[i],ph=arr(c.photos);if(!confirm(`Remove "${c.title}"${ph.length?` and delete its ${ph.length} photo${ph.length>1?"s":""}`:""}? This cannot be undone.`))return;
    C.splice(i,1);drawCats();await saveSite();await delImgs(ph)});
}
$("#cadd").onclick=async()=>{
  const t=$("#ctitle").value.trim();if(!t)return toast("Enter a section name");
  const c={slug:catSlug(t),title:t,hue:Math.floor(Math.random()*360),cover:"",photos:[]};
  S.site.categories.push(c);drawCats(c);await saveSite();$("#ctitle").value="";
};

/* events */
const slugify=s=>s.toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"")||"event";
function drawEvents(){
  $("#edate").value=$("#edate").value||new Date().toISOString().slice(0,10);
  $("#elist").innerHTML=S.events.slice().sort((a,b)=>b.date.localeCompare(a.date)).map(e=>`<details><summary>${esc(e.title)} <small>· ${esc(e.date)} · ${nPh(arr(e.photos).length)}</small></summary><div data-s="${esc(e.slug)}"></div></details>`).join("")||'<p class="muted">No events yet.</p>';
  $$("#elist [data-s]").forEach(h=>{
    const ev=S.events.find(x=>x.slug===h.dataset.s);
    h.innerHTML=`<strong>Hero photo (top of the event page)</strong><div class="heroimg" data-hero></div><p class="sm" data-hint></p><label class="btn ghost" style="cursor:pointer">Choose hero photo<input type="file" accept="image/*" data-herofile></label><p style="margin:20px 0 8px"><strong>Event photos</strong></p>`;
    const hero=()=>{const s=ev.cover||srcOf(arr(ev.photos)[0]||"");
      h.querySelector("[data-hero]").innerHTML=s?`<img src="${esc(th(s))}" alt="">`:`<div class="ph" style="--h:${+ev.hue||150}"></div>`;
      h.querySelector("[data-hint]").textContent=ev.cover?"":s?"No hero photo chosen, so the first event photo is shown. Upload one here, or tap ★ on a photo below.":"No photo yet. Upload one here."};
    const box=document.createElement("div");h.appendChild(box); /* own box, so redrawing photos keeps the delete button */
    const mgr=manager(box,ev,()=>save("data/events",S.events),{cover:"hero photo",draw:hero});
    h.querySelector("[data-herofile]").onchange=async e=>{const [a]=await uploadMany([...e.target.files].slice(0,1));e.target.value="";if(a)await mgr.setCover(a.src)};
    const del=document.createElement("button");del.className="btn ghost";del.style.marginTop="12px";del.textContent="Delete this event";
    del.onclick=async()=>{if(!confirm("Delete this event and all its photos?"))return;const all=S.events;S.events=all.filter(x=>x!==ev);drawEvents();try{await save("data/events",S.events)}catch(x){S.events=all;return drawEvents()}await delImgs([...new Set([...arr(ev.photos).map(srcOf),ev.cover])])};
    h.appendChild(del);
  });
}
$("#eadd").onclick=async()=>{
  const title=$("#etitle").value.trim();if(!title)return toast("Enter an event title");
  let slug=slugify(title),n=2;while(S.events.some(x=>x.slug===slug))slug=slugify(title)+"-"+n++;
  const ev={slug,title,date:$("#edate").value,location:$("#eloc").value.trim(),hue:Math.floor(Math.random()*360),cover:"",photos:[]};
  S.events.push(ev);drawEvents();
  try{await save("data/events",S.events)}catch(x){S.events=S.events.filter(y=>y!==ev);return drawEvents()}
  $("#etitle").value="";$("#eloc").value="";
};

/* client galleries */
async function loadGalleries(){
  const list=await(await api("galleries")).json();
  $("#glist").innerHTML=list.map(g=>`<details data-id="${g.id}"><summary>${esc(g.title)} <small>· ${nPh(g.count)}</small></summary><div></div></details>`).join("")||'<p class="muted">No galleries yet.</p>';
  $$("#glist details").forEach(d=>d.addEventListener("toggle",()=>{if(d.open&&!d.dataset.l){d.dataset.l=1;openGallery(d)}}));
}
async function openGallery(d){
  const id=d.dataset.id,g=await pub("/api/gallery/"+id),host=d.querySelector("div"),url=location.origin+"/client-gallery/"+id;
  host.innerHTML=`<div class="copy"><input class="code" type="text" readonly value="${url}" aria-label="Private link"><button class="btn" data-copy>Copy link</button></div><label class="sw">Guests can download the original photos<input type="checkbox" role="switch" data-dl ${g.download?"checked":""}></label><p class="sm" data-size></p><div data-m></div>
  <div class="card" style="background:var(--bg)"><strong>Import from Google Drive</strong>${S.drive?`<div class="fld"><input type="text" placeholder="Paste the Google Drive folder link" data-drive aria-label="Drive folder link"><button class="btn ghost" data-imp>Import photos</button></div><p class="sm">The folder must be shared as “Anyone with the link”. Large folders take a while, so keep this page open.</p>`:`<p class="sm">Not set up yet. See the README, step “Google Drive import”.</p>`}</div>
  <button class="btn ghost" data-del>Delete this gallery</button>`;
  host.querySelector("[data-copy]").onclick=async e=>{try{await navigator.clipboard.writeText(url);const b=e.target;b.textContent="Copied ✓";setTimeout(()=>b.textContent="Copy link",2000)}catch(x){host.querySelector("input").select()}};
  const sizes=()=>{const l=arr(g.photos),old=l.filter(p=>!p.full).length,all=l.reduce((n,p)=>n+(p.full||0),0);
    host.querySelector("[data-size]").textContent=(all?`Original files: ${size(all)}. `:"")+(old?`${nPh(old)} added before downloads existed, so guests cannot download ${old===1?"it":"them"}. Delete and add again to fix this.`:"")};
  const mgr=manager(host.querySelector("[data-m]"),g,()=>save("gallery/"+id,g),{objects:true,draw:sizes});
  host.querySelector("[data-dl]").onchange=async e=>{const b=e.target;g.download=b.checked;try{await save("gallery/"+id,g)}catch(x){g.download=!g.download;b.checked=g.download}};
  const imp=host.querySelector("[data-imp]");
  if(imp)imp.onclick=()=>importDrive(g,id,host.querySelector("[data-drive]").value.trim(),mgr);
  host.querySelector("[data-del]").onclick=async()=>{if(!confirm("Delete this gallery and all its photos?"))return;await api("gallery/"+id,{method:"DELETE"});toast("Deleted ✓");loadGalleries()};
}
const size=b=>b<1e9?`${Math.max(1,Math.round(b/1e6))} MB`:`${(b/1e9).toFixed(1)} GB`;
async function importDrive(g,id,url,mgr){
  if(!url)return toast("Paste a Drive folder link first");
  toast("Reading the folder…");
  const r=await api("drive-list",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({url})}),d=await r.json();
  if(!r.ok)return toast(d.error||"Could not read the folder");
  if(!d.files.length)return toast("No photos found in that folder");
  g.photos=arr(g.photos);let n=0;const bad=[];
  for(const f of d.files){
    toast(`Importing ${++n} of ${d.files.length}…`);
    try{const res=await api("drive-file?id="+f.id);if(!res.ok)throw new Error("download");g.photos.push(await uploadFile(new File([await res.blob()],f.name),true,f))}catch(e){console.warn("skipped",f.name,e);bad.push(f.name)}
    if(n%10===0)await save("gallery/"+id,g);
  }
  await save("gallery/"+id,g);mgr.render();if(bad.length){toast("");alert(`${d.files.length-bad.length} of ${d.files.length} imported. These did not work:\n\n${bad.join("\n")}`)}else toast("Import finished ✓");
}
$("#gadd").onclick=async()=>{
  const title=$("#gtitle").value.trim();if(!title)return toast("Enter a gallery title");
  const id=Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>"abcdefghijkmnpqrstuvwxyz23456789"[b%32]).join("");
  await put("gallery/"+id,{title,photos:[],download:false});$("#gtitle").value="";loadGalleries();
};

/* Enter works like the button */
[["#ctitle","#cadd"],["#etitle","#eadd"],["#eloc","#eadd"],["#gtitle","#gadd"]].forEach(([i,b])=>$(i).addEventListener("keydown",e=>{if(e.key==="Enter")$(b).click()}));

init();
