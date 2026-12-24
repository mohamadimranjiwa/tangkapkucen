boot().then(async()=>{
  let e;try{e=(await J("/api/data/events.json")).find(x=>x.slug===slug())}catch(x){return loadErr()}
  if(!e)return missing("This event was not found.");
  document.title=e.title+" – "+SITE.name;$("#t").textContent=e.title;
  $("#m").textContent=fmt(e.date)+(e.location?" · "+e.location:"");
  $("#cv").innerHTML=pic(e.cover,e.hue);$("#g").innerHTML=grid(e.photos,e.hue)||'<p class="muted">Photos are coming soon.</p>';
});
