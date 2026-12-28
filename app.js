/* Shared code for every page. Site data comes from /api/data/*.json (edited in the admin page) */
const $=s=>document.querySelector(s),$$=s=>document.querySelectorAll(s);
const J=u=>fetch(u).then(r=>{if(!r.ok)throw Object.assign(new Error(u),{status:r.status});return r.json()});
let SITE,lastFocus=null;
/* no WhatsApp number in data/site.json: messages are copied and Instagram opens instead */
const wa=t=>!SITE.whatsapp?SITE.instagram:`https://wa.me/${SITE.whatsapp}?text=${encodeURIComponent(t)}`;
const fmt=d=>new Date(d+"T00:00:00").toLocaleDateString("en-GB",{day:"numeric",month:"long",year:"numeric"});
const list=p=>typeof p==="number"?Array(p).fill(""):(p||[]);
/* pic(): real photo if a path is given, otherwise a plain drawing until photos are added */
const thumb=s=>s.startsWith("/img/")?s.replace(".jpg","_t.jpg"):s;
/* photos load when they come near the screen. first=true: a photo at the top of the page, loaded straight away */
const pic=(src,h,cls="",small=false,first=false)=>src?`<img class="ph ${cls}" src="${esc(small?thumb(src):src)}" alt="" ${first?'fetchpriority="high"':'loading="lazy"'}>`:`<div class="ph ${cls}" style="--h:${h}"></div>`;
const grid=(photos,h)=>list(photos).map((s,i)=>pic(s,h+i*9,i%5===0?"tall":"",true)).join("");
/* the big photo of an event: the chosen hero photo, otherwise its first photo */
const heroOf=e=>e.cover||list(e.photos)[0]||"";
const missing=t=>{$("main").innerHTML=`<div class="wrap"><div class="lost"><img src="/art/cat-lost.svg" width="176" height="278" alt="">${t}</div></div><img class="cat-peek floor" src="/art/cat-peek.svg" alt="">`};
const esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
/* a file name in two parts: if space runs out, the middle goes and the end stays */
const mid=n=>{n=String(n);const k=Math.max(0,n.length-7);return `<span>${esc(n.slice(0,k))}</span><span>${esc(n.slice(k))}</span>`};
const loadErr=()=>{document.body.className="";document.body.innerHTML=`<main><div class="wrap"><div class="lost"><img src="/art/cat-lost.svg" width="176" height="278" alt="">This page could not load. Please check your internet connection, then try again.<br><a class="btn" href="${esc(location.pathname)}">Try again</a></div></div></main>`};
/* while a popup is open, the page behind it cannot be reached with the keyboard */
const hold=(el,on)=>[...document.body.children].forEach(x=>{if(x!==el)x.inert=on});
/* on a touch screen a tap is very short, so the scratch stays a moment longer to be seen */
document.addEventListener("pointerdown",e=>{const b=e.pointerType==="touch"&&e.target.closest(".btn,.calhead button:not(:disabled),button.d,.nav a,.tabs button");if(!b)return;b.classList.add("scar");setTimeout(()=>b.classList.remove("scar"),700)});
/* headings further down the page get their swipe when they are reached */
function scratchIn(){
  if(!("IntersectionObserver" in window))return;
  const io=new IntersectionObserver(l=>l.forEach(x=>{if(x.isIntersecting){x.target.classList.remove("unscratched");io.unobserve(x.target)}}),{rootMargin:"0px 0px -15% 0px"});
  $$("section h2,.contact").forEach(h=>{if(h.getBoundingClientRect().top>innerHeight){h.classList.add("unscratched");io.observe(h)}});
}
const slug=()=>location.pathname.split("/").filter(Boolean).pop();
function confirmSend(t){lastFocus=document.activeElement;$("#mtext").textContent=t;$("#mgo").href=$("#magain").href=wa(t);$("#m1").classList.remove("hidden");$("#m2").classList.add("hidden");$("#modal").classList.remove("hidden");hold($("#modal"),true);$("#mgo").focus()}
function closeM(){if($("#modal").classList.contains("hidden"))return;$("#modal").classList.add("hidden");hold($("#modal"),false);if(lastFocus&&lastFocus.focus)lastFocus.focus()}
/* navigation tabs: bottom of the screen on phones, top of the page on computers */
const ic=d=>`<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const NAV=[["hero","Home",ic('<path d="M4 11l8-7 8 7v9H4z"/><path class="i" d="M9 16h6"/>')],["portfolio","Portfolio",ic('<rect x="3" y="4" width="18" height="16" rx="3"/><path class="i" d="M6 16l4-4 3 3 2-2 3 3"/><circle class="i" cx="15.5" cy="8.8" r="1"/>')],["events","Events",ic('<path d="M6 21V4h13l-3 4.5 3 4.5H6"/>')],["book","Book",ic('<path d="M8 3v3M16 3v3"/><rect x="3" y="5" width="18" height="16" rx="3"/><path class="i" d="M6.5 11h11"/>')],["contact","Contact",ic('<path d="M4 20l1.3-4A8 8 0 1 1 8 18.8z"/><path class="i" d="M9 12h6"/>')]];
const setNav=id=>$$(".nav a").forEach(a=>a.dataset.n===id?a.setAttribute("aria-current","true"):a.removeAttribute("aria-current"));
/* sections switched off in the admin page */
const hiddenSecs=()=>{const h=new Set(SITE.hidden||[]);if(!SITE.categories.length)h.add("portfolio");return h};
/* homepage: light up the tab of the section on screen */
function watchNav(){
  const part={how:"book",faq:"book"},secs=[...$$("#hero,main section[id]")].filter(s=>!s.classList.contains("hidden"));
  const f=()=>{const end=innerHeight+scrollY>=document.documentElement.scrollHeight-4,s=end?secs[secs.length-1]:secs.filter(x=>x.getBoundingClientRect().top<=innerHeight*.4).pop()||secs[0];setNav(part[s.id]||s.id)};
  addEventListener("scroll",f,{passive:true});addEventListener("resize",f);f();
}
async function boot(){
  try{SITE=await J("/api/data/site.json")}catch(e){loadErr();throw e}
  document.body.insertAdjacentHTML("afterbegin",`<header><div class="bar"><a class="brand" href="/"><img src="/art/cat-head.svg" alt="">${esc(SITE.name)}</a><nav class="nav" aria-label="Main">${NAV.filter(n=>!hiddenSecs().has(n[0])).map(([id,t,i])=>`<a href="/#${id}" data-n="${id}">${i}<span data-t="${t}">${t}</span></a>`).join("")}</nav></div></header>`);
  document.body.classList.add("has-nav");document.body.classList.remove("wait");setNav({portfolio:"portfolio",event:"events"}[location.pathname.split("/")[1]]);
  document.body.insertAdjacentHTML("beforeend",`<div id="modal" class="modal hidden" role="dialog" aria-modal="true" aria-labelledby="mt"><div class="mbox"><div id="m1"><h3 id="mt">Check your message</h3><p class="muted" style="margin:6px 0 12px">This is the message that will be sent. WhatsApp opens with it ready, and you press send there.</p><pre id="mtext" class="mtext"></pre><div class="row"><a class="btn" id="mgo" target="_blank" rel="noopener" href="#">Send via WhatsApp</a><button class="btn ghost" id="mno">Cancel</button></div></div><div id="m2" class="last hidden"><img src="/art/cat-camera.svg" width="160" height="200" alt=""><h3>One last step</h3><p class="muted">Your message is ready in WhatsApp. Press send there so it reaches me.</p><div class="row"><button class="btn" id="mok">Done</button><a class="btn ghost" id="magain" target="_blank" rel="noopener" href="#">Open WhatsApp again</a></div></div></div></div>`);
  if(!SITE.whatsapp){
    $("#m1 .muted").textContent="Copy this message, then paste it to me in an Instagram message.";$("#mgo").textContent="Copy and open Instagram";$("#magain").textContent="Open Instagram again";
    $("#mgo").addEventListener("click",()=>{const say=t=>$("#m2 .muted").textContent=t;say("Your message is copied. On Instagram, tap Message, paste it and press send.");
      const no=()=>say("Your message could not be copied by itself. Please type it to me on Instagram.");navigator.clipboard?navigator.clipboard.writeText($("#mtext").textContent).catch(no):no()});
  }
  $("#mno").onclick=closeM;$("#mok").onclick=closeM;
  /* WhatsApp opens in its own tab or app. Coming back here, the person is reminded to press send. */
  $("#mgo").onclick=()=>setTimeout(()=>{$("#m1").classList.add("hidden");$("#m2").classList.remove("hidden");$("#mok").focus()},300);
  $("#modal").onclick=e=>{if(e.target===$("#modal"))closeM()};
  document.addEventListener("keydown",e=>{if(e.key==="Escape")closeM()});
}
