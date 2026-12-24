const DATA=J(`/api/gallery/${slug()}`);DATA.catch(()=>{}); /* asked for at once */
boot().then(async()=>{
  let g;try{g=await DATA}catch(e){return e.status!==404?loadErr():missing("This gallery link is not valid. Please check the link you were sent, or message me on WhatsApp.")}
  document.title=g.title+" – "+SITE.name;$("#t").textContent=g.title;
  const raw=list(g.photos),files=raw.map(x=>typeof x==="object"?x.src:x),names=raw.map((x,i)=>typeof x==="object"&&x.name?x.name:(x?String(x).split("/").pop().replace(/\.[^.]+$/,""):"IMG"+String(i+1).padStart(3,"0")));
  let chosen=[],cur=0,tx=null;
  /* remember the picks in this tab, so opening another page and coming back does not lose them */
  const memo="picks:"+slug();try{const m=JSON.parse(sessionStorage.getItem(memo));chosen=m.chosen.filter(n=>names.includes(n));$("#cm").value=m.text}catch(e){}
  $("#gal").innerHTML=names.map((n,i)=>`<div class="g" data-n="${esc(n)}"><button class="op" data-i="${i}" aria-label="View photo ${esc(n)}">${pic(files[i],30+i*6,"",true)}</button><span class="no mid code">${mid(n)}</span><button class="ck" aria-pressed="false" aria-label="Select photo ${esc(n)}"></button></div>`).join("")||'<p class="muted">Your photos are being prepared. They will appear here, so please open this link again later.</p>';
  const msg=()=>`Gallery: ${g.title}\n\nSelected Photos:\n\n${chosen.join("\n")}\n\nComments:\n\n${$("#cm").value.trim()||"(none)"}`;
  /* phones: the comment part of the tray stays folded away, so the photos keep the screen */
  const fold=on=>{$("#tray").classList.toggle("open",on);$("#more").setAttribute("aria-expanded",on);$("#more").textContent=on?"Keep choosing":"Continue";$("#more").classList.toggle("ghost",on)};
  $("#more").onclick=()=>fold(!$("#tray").classList.contains("open"));
  /* three claws swipe over a photo when it is picked */
  const slash=el=>{el.classList.remove("hit");void el.offsetWidth;el.classList.add("hit")};
  function upd(){
    $("#cnt").textContent=chosen.length;$("#selNames").textContent=chosen.length?chosen.join(", "):"No photos selected yet";
    chosen.length?$("#send").removeAttribute("aria-disabled"):$("#send").setAttribute("aria-disabled","true");
    try{sessionStorage.setItem(memo,JSON.stringify({chosen,text:$("#cm").value}))}catch(e){}
    if(!chosen.length)fold(false);$("#more").classList.toggle("hidden",!chosen.length);$("#tray").classList.toggle("some",chosen.length>0);
    const b=$("#lbsel"),on=chosen.includes(names[cur]);b.textContent=on?"Selected ✓ (tap to remove)":"Select this photo";b.className=on?"btn ghost":"btn";
  }
  $$(".g .ck").forEach(c=>c.onclick=()=>{
    const el=c.parentNode,n=el.dataset.n,i=chosen.indexOf(n);
    if(i>-1)chosen.splice(i,1);else chosen.push(n);
    chosen.sort((a,b)=>names.indexOf(a)-names.indexOf(b));
    el.classList.toggle("on",i===-1);if(i===-1)slash($("#lb").classList.contains("hidden")?el:$("#lbimg"));c.setAttribute("aria-pressed",i===-1);upd();
  });
  $$(".g").forEach(el=>{if(chosen.includes(el.dataset.n)){el.classList.add("on");el.querySelector(".ck").setAttribute("aria-pressed","true")}});
  $("#cm").oninput=upd;
  $("#clear").onclick=()=>{chosen=[];$$(".g").forEach(el=>{el.classList.remove("on");el.querySelector(".ck").setAttribute("aria-pressed","false")});upd()};
  $("#send").onclick=()=>{if(chosen.length)confirmSend(msg())};
  /* full-screen viewer */
  /* the next photo is made ready first, then swapped in, so nothing flashes: the small one straight away, then the sharp one */
  let settled=Promise.resolve(); /* the sharp photo waits until the opening move has finished */
  const show=i=>{
    cur=(i+names.length)%names.length;$("#lbname").innerHTML=mid(names[cur]);upd();
    const at=cur,src=files[at],box=$("#lbimg");let sharp=false;box.classList.remove("hit");
    if(!src){box.style.translate="";box.innerHTML=pic("",30+at*6);return Promise.resolve()}
    const put=(u,full)=>{const im=new Image();im.className="ph";im.alt="";im.src=u;const go=()=>{im.style.setProperty("--a",im.naturalWidth/im.naturalHeight||1.5);if(cur!==at||(sharp&&!full))return;sharp=full;box.style.translate="";box.replaceChildren(im)};return im.decode().then(()=>full?settled:0).then(go,full?go:()=>{})};
    const first=put(thumb(src),false);put(src,true);
    const nx=files[(at+1)%files.length];if(nx)new Image().src=nx;
    return first;
  };
  /* the tapped photo grows into the viewer, and shrinks back to its place when closed */
  const calm=matchMedia("(prefers-reduced-motion:reduce)"),NAME="viewTransitionName";
  const move=(from,change,to)=>{
    if(!document.startViewTransition||calm.matches||!from)return change();
    from.style[NAME]="photo";document.documentElement.classList.add("vt");let end;
    const t=document.startViewTransition(async()=>{from.style[NAME]="";await change();end=to();if(end)end.style[NAME]="photo"});
    settled=t.finished.catch(()=>{}).then(()=>{if(end)end.style[NAME]="";document.documentElement.classList.remove("vt")});
    t.ready.catch(()=>{});
  };
  const closeLb=()=>{
    if($("#lb").classList.contains("hidden"))return;
    const op=$$(".g .op")[cur];
    move($("#lbimg img"),()=>{$("#lb").classList.add("hidden");hold($("#lb"),false);op.focus({preventScroll:true});op.parentNode.scrollIntoView({block:"nearest",behavior:"instant"})},()=>op);
  };
  $$(".g .op").forEach(b=>b.onclick=()=>move(b,()=>{$("#lbimg").replaceChildren();$("#lb").classList.remove("hidden");const shown=show(+b.dataset.i);hold($("#lb"),true);$("#lbx").focus();return Promise.race([shown,new Promise(r=>setTimeout(r,300))])},()=>$("#lbimg img")));
  $("#lbx").onclick=closeLb;$("#lbp").onclick=()=>show(cur-1);$("#lbnx").onclick=()=>show(cur+1);
  $("#lbsel").onclick=()=>$$(".g .ck")[cur].click();
  $("#lb").addEventListener("touchstart",e=>{tx=e.touches.length>1?null:e.touches[0].clientX;$("#lbimg").style.transition="none"},{passive:true});
  /* the photo follows the finger; two fingers zoom instead */
  $("#lb").addEventListener("touchmove",e=>{if(e.touches.length>1)tx=null;$("#lbimg").style.translate=tx===null?"":e.touches[0].clientX-tx+"px"},{passive:true});
  $("#lb").addEventListener("touchend",e=>{$("#lbimg").style.transition="translate .25s cubic-bezier(.32,.72,0,1)";if(tx===null)return;const dx=e.changedTouches[0].clientX-tx;tx=null;if(Math.abs(dx)>50){$("#lbimg").style.transition="none";show(cur+(dx<0?1:-1))}else $("#lbimg").style.translate=""});
  document.addEventListener("keydown",e=>{if($("#lb").classList.contains("hidden"))return;if(e.key==="Escape")closeLb();if(e.key==="ArrowLeft")show(cur-1);if(e.key==="ArrowRight")show(cur+1)});
  upd();
});
