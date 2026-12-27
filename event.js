const DATA=J("/api/data/events.json");DATA.catch(()=>{}); /* asked for at once */
boot().then(async()=>{
  let e;try{e=(await DATA).find(x=>x.slug===slug())}catch(x){return loadErr()}
  if(!e)return missing("This event was not found.");
  document.title=e.title+" – "+SITE.name;$("#t").textContent=e.title;
  $("#m").textContent=fmt(e.date)+(e.location?" · "+e.location:"");
  $("#cv").innerHTML=pic(heroOf(e),e.hue,"",false,true)+'<div class="rip"></div>';$("#g").innerHTML=grid(e.photos,e.hue)||'<p class="muted">Photos are coming soon.</p>';
});
