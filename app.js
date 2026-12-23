/* Shared code for every page. Site data comes from /api/data/*.json (edited in the admin page) */
const $=s=>document.querySelector(s),$$=s=>document.querySelectorAll(s);
const J=u=>fetch(u).then(r=>{if(!r.ok)throw new Error(u);return r.json()});
let SITE,lastFocus=null;
const wa=t=>`https://wa.me/${SITE.whatsapp}?text=${encodeURIComponent(t)}`;
const fmt=d=>new Date(d+"T00:00:00").toLocaleDateString("en-GB",{day:"numeric",month:"long",year:"numeric"});
const list=p=>typeof p==="number"?Array(p).fill(""):(p||[]);
/* pic(): real photo if a path is given, otherwise a clearly marked placeholder */
const thumb=s=>s.startsWith("/img/")?s.replace(".jpg","_t.jpg"):s;
const pic=(src,h,cls="",small=false)=>src?`<img class="ph ${cls}" src="${small?thumb(src):src}" alt="" loading="lazy">`:`<div class="ph ${cls}" style="--h:${h}"><i>PLACEHOLDER</i></div>`;
const grid=(photos,h)=>list(photos).map((s,i)=>pic(s,h+i*9,i%5===0?"tall":"",true)).join("");
const missing=t=>{$("main").innerHTML=`<div class="wrap"><div class="lost"><img src="/art/cat-lost.svg" alt="">${t}</div></div><img class="cat-peek floor" src="/art/cat-peek.svg" alt="">`};
const esc=s=>String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const slug=()=>location.pathname.split("/").filter(Boolean).pop();
function confirmSend(t){lastFocus=document.activeElement;$("#mtext").textContent=t;$("#mgo").href=wa(t);$("#modal").classList.remove("hidden");$("#mgo").focus()}
function closeM(){$("#modal").classList.add("hidden");if(lastFocus&&lastFocus.focus)lastFocus.focus()}
async function boot(){
  try{SITE=await J("/api/data/site.json")}catch(e){document.body.innerHTML='<p style="padding:40px">Could not load the site data. Open the site from a web host, or run dev-server.py.</p>';throw e}
  document.body.insertAdjacentHTML("afterbegin",`<header><div class="bar"><a class="brand" href="/"><img src="/art/cat-head.svg" alt="">${SITE.name}</a><a class="btn peach" href="/#contact" style="padding:9px 18px">Contact</a></div></header>`);
  document.body.insertAdjacentHTML("beforeend",`<div id="modal" class="modal hidden" role="dialog" aria-modal="true" aria-labelledby="mt"><div class="mbox"><h3 id="mt">Check your message</h3><p class="muted" style="margin:6px 0 12px">This is the message that will be sent. WhatsApp opens with it ready, and you press send there.</p><pre id="mtext" class="mtext"></pre><div class="row"><a class="btn" id="mgo" target="_blank" rel="noopener" href="#">Send via WhatsApp</a><button class="btn ghost" id="mno">Cancel</button></div></div></div>`);
  $("#mno").onclick=closeM;$("#mgo").onclick=()=>setTimeout(closeM,300);
  $("#modal").onclick=e=>{if(e.target===$("#modal"))closeM()};
  document.addEventListener("keydown",e=>{if(e.key==="Escape")closeM()});
}
