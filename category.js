boot().then(()=>{
  const s=slug(),c=SITE.categories.find(x=>x.slug===s)||SITE.categories.find(x=>(x.was||[]).includes(s)); /* was = older names, so old links keep working */
  if(!c)return missing("This portfolio category was not found.");
  document.title=c.title+" – "+SITE.name;$("#t").textContent=c.title;$("#g").innerHTML=grid(c.photos,c.hue)||'<p class="muted">Photos are coming soon.</p>';
});
