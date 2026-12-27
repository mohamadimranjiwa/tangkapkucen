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
  /* full-quality downloads, when the owner switched them on for this gallery */
  const can=i=>g.download===true&&!!files[i]&&raw[i].full>0,picked=()=>names.map((n,i)=>i).filter(i=>can(i)&&chosen.includes(names[i]));
  const addr=i=>`/api/gallery/${slug()}/photo/${files[i].match(/([a-z0-9]+)\.jpg$/)[1]}`,EXT={"image/png":"png","image/webp":"webp","image/heic":"heic","image/heif":"heif","image/avif":"avif","image/gif":"gif","image/bmp":"bmp","image/tiff":"tif"};
  const size=b=>b<1e9?`${Math.max(1,Math.round(b/1e6))} MB`:`${(b/1e9).toFixed(1)} GB`,many=n=>n+(n===1?" photo":" photos"),wait=ms=>new Promise(r=>setTimeout(r,ms));
  /* iPhone and iPad: a normal download lands in the Files app, so there the share menu is used, which can save to Photos */
  const apple=/iP(hone|ad|od)/.test(navigator.userAgent)||(navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1);
  const share=()=>apple&&!!navigator.canShare&&navigator.canShare({files:[new File(["x"],"x.jpg",{type:"image/jpeg"})]});
  let job=null;
  /* one photo, complete: the size must match the original exactly, otherwise it is tried again */
  const grab=async(i,j)=>{for(let t=1;;t++)try{
    const r=await fetch(addr(i),{signal:j.stop.signal,cache:"no-store"});if(!r.ok)throw new Error(r.status);
    const b=await r.blob();if(b.size!==raw[i].full)throw new Error("incomplete");
    return new File([b],names[i].replace(/[\\/:*?"<>|]/g,"_")+"."+(EXT[b.type]||"jpg"),{type:b.type});
  }catch(e){if(j.stop.signal.aborted||t>2)throw e;await wait(1500*t)}};
  const link=(href,name)=>{const a=document.createElement("a");a.href=href;a.download=name;document.body.append(a);a.click();a.remove()};
  const say=(t,p,part,go)=>{$("#dlt").textContent=t;$("#dlp").textContent=p;$("#dlbarp").classList.toggle("hidden",part===null);if(part!==null)$("#dlbarp").value=part;$("#dlgo").classList.toggle("hidden",!go);if(go)$("#dlgo").textContent=go};
  const closeDl=()=>{if(!job)return;job.stop.abort();const back=job.back;job=null;$("#dlm").classList.add("hidden");hold($("#dlm"),false);if(!$("#lb").classList.contains("hidden"))hold($("#lb"),true);if(back)back.focus({preventScroll:true})};
  $("#dlno").onclick=closeDl;
  document.addEventListener("keydown",e=>{if(job&&["Escape","ArrowLeft","ArrowRight"].includes(e.key)){e.stopImmediatePropagation();if(e.key==="Escape")closeDl()}},true);
  const finish=(all,bad)=>{$("#dlno").textContent="Close";
    if(!bad.length)return say("All done",share()?`${many(all)} saved to your Photos in full quality.`:`${many(all)} sent to your Downloads folder in full quality.`,null);
    say("Some photos did not arrive",`${all-bad.length} of ${all} saved. Please check your internet, then try the other ${bad.length} again.`,null,"Try again");$("#dlgo").onclick=()=>run(bad)};
  /* Android and computers: one after another into Downloads. iPhone: in small groups, each saved with one tap */
  async function run(l){
    const j=job={stop:new AbortController(),back:job?job.back:document.activeElement},bad=[];let n=0;
    $("#dlno").textContent="Cancel";$("#dlm").classList.remove("hidden");hold($("#dlm"),true);$("#dlno").focus();
    const inApp=/Instagram|FBAN|FBAV|FB_IAB/.test(navigator.userAgent)?" If nothing is saved, open this page in Safari or Chrome instead.":"";
    if(!share()){
      for(const i of l){
        say(`Saving ${++n} of ${l.length}`,"Keep this page open. If your browser asks to download several files, tap Allow."+inApp,(n-1)/l.length);
        try{const f=await grab(i,j);if(job!==j)return;const u=URL.createObjectURL(f);link(u,f.name);setTimeout(()=>URL.revokeObjectURL(u),60000);await wait(500)}catch(e){if(job!==j)return;bad.push(i)}
        if(job!==j)return;
      }
      return finish(l.length,bad);
    }
    for(let at=0;at<l.length;){
      const files=[],first=at+1;let bytes=0;
      while(at<l.length&&files.length<10&&(!files.length||bytes+raw[l[at]].full<=8e7)){
        say(`Preparing ${at+1} of ${l.length}`,"Keep this page open."+inApp,at/l.length);
        const i=l[at++];try{files.push(await grab(i,j));bytes+=raw[i].full}catch(e){if(job!==j)return;bad.push(i)}
        if(job!==j)return;
      }
      if(!files.length)continue;
      const what=files.length===1&&l.length===1?"your photo":`${first} to ${at} of ${l.length}`;
      say("Ready to save",`Tap the button, then choose “Save Image${files.length>1?"s":""}” to put ${what} in your Photos.`,at/l.length,"Save to Photos");$("#dlgo").focus();
      await new Promise(ok=>{$("#dlgo").onclick=async()=>{try{await navigator.share({files});ok()}catch(e){if(job===j)$("#dlp").textContent="Not saved yet. Tap the button to try again."}};j.stop.signal.addEventListener("abort",ok)});
      if(job!==j)return;
    }
    finish(l.length,bad);
  }
  const every=names.map((n,i)=>i).filter(can);
  if(every.length){$("#dlbar").classList.remove("hidden");$("#dlall").textContent=every.length===1?"Download photo":`Download all ${every.length} photos`;$("#dlnote").textContent=`Original quality, ${size(every.reduce((s,i)=>s+raw[i].full,0))} in total. Wi-Fi is best.`}
  $("#dlall").onclick=()=>run(every);$("#dlsel").onclick=()=>run(picked());
  $("#lbdl").onclick=()=>share()?run([cur]):link(addr(cur),"");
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
    $("#lbdl").classList.toggle("hidden",!can(cur));$("#dlsel").classList.toggle("hidden",!picked().length);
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
