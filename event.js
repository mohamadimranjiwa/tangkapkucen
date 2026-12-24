boot().then(async()=>{
  const e=(await J("/api/data/events.json")).find(x=>x.slug===slug());
  if(!e)return missing("This event was not found.");
  document.title=e.title+" – "+SITE.name;$("#t").textContent=e.title;
  $("#m").textContent=fmt(e.date)+(e.location?" · "+e.location:"");
  $("#cv").innerHTML=pic(e.cover,e.hue);$("#g").innerHTML=grid(e.photos,e.hue);
});
