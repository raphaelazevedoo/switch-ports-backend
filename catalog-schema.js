// Shared by the publisher and Android. Only descriptive fields may be overridden.
function checkCatalog(catalog, status) {
  const fail=id=>{throw Error("Invalid catalog item "+id)};
  if(!catalog || typeof catalog!=="object" || Array.isArray(catalog))fail("catalog");
  const labels=["title","author","genre","description","original","computer","extra","origin","added","cover"];
  for(const [id,item] of Object.entries(catalog)){
    if(!/^[a-z0-9][a-z0-9-]{0,119}$/.test(id)||id in Object.prototype||!status[id]||!item||typeof item!=="object")fail(id);
    for(const [key,v] of Object.entries(item)){
      if(labels.includes(key)){
        if(typeof v!=="string"||v.length>3000||!v.trim())fail(id);
      }else if(key==="steps"){
        if(!Array.isArray(v)||!v.length||v.length>60||v.some(s=>typeof s!=="string"||!s.trim()||s.length>3000))fail(id);
      }else if(["featured","requiresOriginal"].includes(key)){
        if(typeof v!=="boolean")fail(id);
      }else if(key!=="source")fail(id);
    }
    if(item.added&&!/^\d{4}-\d\d-\d\d$/.test(item.added))fail(id);
    if(item.cover){
      const url=new URL(item.cover);
      if(!/^https:\/\/raw\.githubusercontent\.com\/[\w.-]+\/[\w.-]+\/[a-f0-9]{40}\/[\w./-]+\.(jpg|jpeg|png|webp)$/i.test(item.cover)
          ||!url.pathname.startsWith("/"+status[id].repo+"/"))fail(id);
    }
    if("source" in item){
      const s=item.source;
      if(!s||!["title","author","origin","genre","description","original","steps","added","cover"].every(k=>item[k])
         ||typeof item.requiresOriginal!=="boolean"||s.repo!==status[id].repo
         ||!/^[\w-]+\/[\w.-]+$/.test(s.repo)||!/^v?\d+(?:\.\d+){1,3}$/.test(s.version)
         ||!/^[\w.-]+\.(zip|nro|7z)$/i.test(s.asset)||Object.keys(s).sort().join()!=="asset,repo,version")fail(id);
    }
  }
}
if(typeof module!=="undefined")module.exports=checkCatalog;
