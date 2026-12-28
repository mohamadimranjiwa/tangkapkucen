/* asked for at once, not one after the other */
const DATA=Promise.all([J("/api/data/events.json"),J("/api/data/availability.json")]);DATA.catch(()=>{});
boot().then(async()=>{
  let ev,av;try{[ev,av]=await DATA}catch(e){return loadErr()}
  document.title=SITE.name+" – "+SITE.tagline;$("#nm").textContent=SITE.name;$("#yr").textContent=new Date().getFullYear();
  $("#hero").innerHTML=`<div class="shot">${pic(SITE.heroImage,150,"",false,true)}<div class="rip"></div></div><div class="sheet"><div class="wrap"><img class="cat-sit" src="/art/cat-camera.svg" alt=""><h1>${esc(SITE.name)}</h1><p>${esc(SITE.tagline)}</p><div class="row"><a class="btn" href="#portfolio">View portfolio</a><a class="btn ghost" href="#book">Check availability</a></div></div></div>`;
  /* sections switched off in the admin page */
  hiddenSecs().forEach(id=>{const s=document.getElementById(id);if(s)s.classList.add("hidden");$$(`#hero a[href="#${id}"]`).forEach(a=>a.classList.add("hidden"))});
  $("#cats").innerHTML=SITE.categories.map(c=>`<a class="cat" href="/portfolio/${esc(c.slug)}">${pic(c.cover||list(c.photos)[0],c.hue,"",true)}<h3>${esc(c.title)}</h3></a>`).join("");
  $("#evs").innerHTML=ev.sort((a,b)=>b.date.localeCompare(a.date)).slice(0,3).map(e=>`<a class="ev" href="/event/${esc(e.slug)}">${pic(heroOf(e),e.hue,"",true)}<div class="t"><h3>${esc(e.title)}</h3><p>${fmt(e.date)}</p></div></a>`).join("")||'<p class="muted">Event photos are coming soon.</p>';
  $("#waBtn").classList.toggle("hidden",!SITE.whatsapp);$("#waBtn").href="#";$("#waBtn").onclick=e=>{e.preventDefault();confirmSend("Hi, I would like to ask about photography.")};
  $("#igBtn").href=SITE.instagram;
  /* calendar: every day is open unless it is marked in the admin page. Clients can only ask up to AHEAD months ahead. */
  const AHEAD=2;
  const booked=new Set(av.booked),off=new Set(av.unavailable||[]);
  const t=new Date();t.setHours(0,0,0,0);let Y=t.getFullYear(),M=t.getMonth();
  const last=new Date(Y,M+AHEAD,Math.min(t.getDate(),new Date(Y,M+AHEAD+1,0).getDate()));
  const MN=["January","February","March","April","May","June","July","August","September","October","November","December"],DN=["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];
  const key=(y,m,d)=>`${y}-${String(m+1).padStart(2,"0")}-${String(d).padStart(2,"0")}`;
  function draw(){
    $("#mlabel").textContent=MN[M]+" "+Y;
    let h=DN.map(n=>`<div class="dn">${n}</div>`).join("");
    const first=new Date(Y,M,1).getDay(),n=new Date(Y,M+1,0).getDate();
    for(let i=0;i<first;i++)h+="<div></div>";
    for(let d=1;d<=n;d++){
      const dt=new Date(Y,M,d),k=key(Y,M,d),label=`${d} ${MN[M]} ${Y}`;
      if(booked.has(k))h+=`<span class="d bk" aria-label="${label}, booked">${d}</span>`;
      else if(dt<t||dt>last||off.has(k))h+=`<span class="d un" aria-label="${label}, unavailable">${d}</span>`;
      else h+=`<button class="d av" data-l="${label}" aria-label="${label}, available">${d}</button>`;
    }
    $("#days").innerHTML=h;
    $("#prev").disabled=new Date(Y,M,1)<=t;$("#next").disabled=new Date(Y,M+1,1)>last;
    $$(".d.av").forEach(b=>b.onclick=()=>confirmSend(`Hi,\n\nI would like to inquire about photography availability.\n\nSelected Date:\n${b.dataset.l}\n\nEvent Type:\n\nLocation:\n\nThank you.`));
  }
  $("#prev").onclick=()=>{M--;if(M<0){M=11;Y--}draw()};
  $("#next").onclick=()=>{M++;if(M>11){M=0;Y++}draw()};
  draw();watchNav();scratchIn();
  /* links like /#book: the page has only now got its full height, so go to the section again */
  const to=location.hash.length>1&&document.getElementById(location.hash.slice(1));if(to)to.scrollIntoView({behavior:"instant"});
});
