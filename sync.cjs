"use strict";
const fs = require("node:fs");
const assert = require("node:assert/strict");
const {provider, validatedReleaseState, fetchPortReleases, selectSwitch1Release,
  assetForVersion, packageAssets} = require("./releases");
const editorial = require("./editorial.json");
const checkCatalog = require("./catalog-schema");
const sources = require("./sources.json").concat(Object.entries(editorial)
  .filter(([,v])=>v.source).map(([id,v])=>({id,...v.source,remote:true})));
assert.equal(new Set(sources.map(s=>s.id)).size,sources.length);
checkCatalog(editorial,Object.fromEntries(sources.map(p=>[p.id,p])));
const hosts = new Set(["github.com","gitlab.com","raw.githubusercontent.com","objects.githubusercontent.com",
  "release-assets.githubusercontent.com","gitlab-com-packages.storage.googleapis.com"]);
const other = /(?:switch|\bns|\bnx|\bs)[\s._-]*2(?!\d)|switch[\s_-]*pro|no (?:support for )?(?:original )?switch|switch\s*1 (?:unsupported|not supported)/i;


// An author-specific filename must match exactly, including its version token.
function candidate(port, releases, previous, baselineCheck=false) {
  const eligible = releases.filter(r => {
    if ((!baselineCheck && r.version === port.version) || r.draft || r.prerelease || other.test(r.description) || other.test(r.version)) return false;
    const match = r.assets.filter(a => a.name === assetForVersion(port,port.asset,r.version));
    if (match.length !== 1 || other.test(match[0].label)) return false;
    const file = match[0].name;
    // Tagged README explicitly documents Switch 1 and this exact NRO.
    const reviewed=port.repo==="cellux1002/TDU-nx" && r.version==="v0.2.2" && file==="tdu-nx.nro" && match[0].assetId===929715568;
    const evidence=[r.description,...r.assets.filter(a=>a.name===file).map(a=>a.label)].join(" ");
    if(/(?:not|never) (?:for you to )?download|unsupported on switch 1|switch 1 (?:is )?(?:untested|incompatible)|not tested on switch 1|(?:not|never|no|unsupported|untested|except|excluding|incompatible)\b.{0,32}\b(?:switch[ -]?1|erista|mariko)|(?:switch[ -]?1|erista|mariko)\b.{0,24}\b(?:not supported|not compatible|unsupported|untested|incompatible|does not work)/i.test(evidence))return false;
    const proof = reviewed || /switch[ _-]?1(?![0-9]|[.]\d)|erista|mariko/i.test(file+" "+(match[0].label||"")) || /\b(?:original switch|switch[ -]?1(?![.]\d)|erista|mariko)\b/i.test(r.description);
    return proof && !other.test(file) && packageAssets(port).every(pkg =>
      r.assets.filter(a => a.name === assetForVersion(port,pkg.name,r.version)).length === 1 &&
      !r.assets.some(a=>a.name===assetForVersion(port,pkg.name,r.version)&&other.test(a.name+" "+(a.label||""))));
  }).map(r => ({...r,assets:r.assets.filter(a =>
    [port.asset,...packageAssets(port).map(p=>p.name)].some(f=>a.name===assetForVersion(port,f,r.version)))}));
  if(baselineCheck)return eligible.some(r=>r.version===port.version && baseline(port).every(url=>r.assets.some(a=>a.url===url)));
  return selectSwitch1Release(port,eligible,previous);
}
async function probe(url, request, sizes=new Map()) {
  const original=url;
  const signal = AbortSignal.timeout(12000);
  for(let i=0;i<5;i++){
    const u = new URL(url);
    if(u.protocol!=="https:" || u.username || u.password || u.port || !hosts.has(u.hostname)) return "unknown";
    const res = await request(u.href,{method:"HEAD",redirect:"manual",signal});
    if([301,302,303,307,308].includes(res.status) && res.headers.get("location")){
      url = new URL(res.headers.get("location"),u); continue;
    }
    if([404,410].includes(res.status)) return "removed";
    const type=(res.headers.get("content-type")||"").split(";")[0].trim();
    if(res.status===200 && Number(res.headers.get("content-length"))>0) sizes.set(original,Number(res.headers.get("content-length")));
    return res.status===200 && Number(res.headers.get("content-length"))>0 &&
      /^application\/(?:octet-stream|zip|x-zip-compressed|x-7z-compressed|x-rar-compressed|x-msdownload|x-msdos-program|vnd\.microsoft\.portable-executable|gzip)$/i.test(type)
      ? "available" : "unknown";
  }
  return "unknown";
}
async function availability(urls, request, sizes){
  const checks=await Promise.all(urls.map(url=>probe(url,request,sizes).catch(()=>"unknown")));
  if(checks.includes("removed")) return "removed";
  return checks.length && checks.every(s=>s==="available") ? "available":"unknown";
}
function baseline(p){
  if(p.monitorOnly&&!p.downloadUrl)return [];
  const base="https://github.com/"+p.repo+"/releases/download/"+p.version+"/";
  return [p.downloadUrl || base+p.asset,...(p.additionalDownloads||[]).map(a=>a.url),
    ...(p.setupAsset?[base+p.setupAsset]:[])];
}
const links=e=>[e.downloadUrl,...e.packages.map(a=>a.url)];
async function installerHealth(url,request){
  try{
    const res=await request(url,{method:"GET",redirect:"error",signal:AbortSignal.timeout(12000)});
    await res.body?.cancel();
    if([404,410].includes(res.status))return "removed";
    if(res.ok && /^text\/html/i.test(res.headers.get("content-type")))return "available";
  }catch{}
  return "unknown";
}
async function scan(ports, prior, request=fetch){
  const state=validatedReleaseState(ports,prior);
  if(prior){
    assert.equal(prior.schema,1);
    assert.deepEqual(state.entries,prior.entries,"Invalid previous release data");
  }
  const status={};
  let checked=0,updated=0,failed=0;
  const api=(url,opts)=>{
    const headers={Accept:"application/json"};
    if(process.env.GITHUB_TOKEN && new URL(url).origin==="https://api.github.com")
      headers.Authorization="Bearer "+process.env.GITHUB_TOKEN;
    return request(url,{...opts,headers,redirect:"error"});
  };
  async function visit(p){
    const sizes=new Map();
    const old=state.entries[p.id];
    let change="unchanged",health;
    try{
      if(state.retryAt[provider(p)]>Date.now()) throw Error("Rate limit");
      const releases=await fetchPortReleases(p,state,api);
      if(p.remote){
        const before=prior?.catalog?.[p.id]?.source;
        if(before && JSON.stringify(before)!==JSON.stringify(editorial[p.id]?.source))throw Error("Changed source");
        if(!prior?.status?.[p.id]){
          if(!candidate(p,releases,null,true))throw Error("Missing Switch 1 evidence");
          const tag=releases.find(r=>r.version===p.version);
          if(await availability(baseline(p),request,sizes)!=="available" || !baseline(p).every(url=>{
            const f=tag.assets.find(a=>a.url===url);
            return f && f.declaredSize===sizes.get(url);
          }))throw Error("Incomplete baseline");
        }
      }
      const next=p.monitorOnly?null:candidate(p,releases,old);
      if(next){
        const chosen=releases.find(r=>r.version===next.version);
        if(new Set(links(next)).size===links(next).length &&
           await availability(links(next),request,sizes)==="available" &&
           links(next).every(url=>{
             const f=chosen.assets.find(a=>a.url===url);
             return f && (f.declaredSize==null || f.declaredSize===sizes.get(url));
           })){
          state.entries[p.id]=next; updated++; change="updated"; health="available";
        } else change="rejected";
      }
      checked++;
    }catch{failed++;change="source-error";}
    if(p.monitorOnly) health=p.downloadUrl?await availability([p.downloadUrl],request,sizes):"monitor-only";
    else if(!health) health=await availability(old?links(old):baseline(p),request,sizes);
    if(health==="unknown" && prior?.status?.[p.id]?.health==="removed")health="removed";
    const files=state.entries[p.id]?links(state.entries[p.id]):baseline(p);
    const bytes=health==="available" && files.every(url=>sizes.has(url)) ? files.reduce((n,url)=>n+sizes.get(url),0) : undefined;
    const page=require("./installers.json")[p.id];
    const installer=page?await installerHealth(page,request):undefined;
    status[p.id]={installer,fileCount:files.filter(Boolean).length,bytes,repo:p.repo,version:state.entries[p.id]?.version||p.version,change,health};
  }
  for(let i=0;i<ports.length;i+=3) await Promise.all(ports.slice(i,i+3).map(visit));
  if(!checked) throw Error("All sources failed; preserving previous publication");
  return {schema:1,updatedAt:new Date().toISOString(),entries:state.entries,status,
    report:{total:ports.length,checked,failed,updated,removed:Object.values(status).filter(s=>s.health==="removed").length}};
}
module.exports={scan,candidate,probe};
if(require.main===module){
  const prev=fs.existsSync("previous.json")?JSON.parse(fs.readFileSync("previous.json")):null;
  scan(sources,prev).then(data=>{
    data.catalog=editorial;
    checkCatalog(data.catalog,data.status);
    for(const p of sources.filter(p=>p.remote)){
      if(prev?.catalog?.[p.id]?.source)assert.deepEqual(prev.catalog[p.id].source,editorial[p.id].source);
      if(!prev?.status?.[p.id] && (data.status[p.id].health!=="available" || data.status[p.id].change==="source-error"))throw Error("New download unavailable "+p.id);
    }
    console.log(data.report);
    if(data.report.failed>sources.length/3) throw Error("Too many source errors");
    fs.mkdirSync("public",{recursive:true});
    fs.writeFileSync("public/releases.json",JSON.stringify(data,null,2)+"\n");
    fs.writeFileSync("public/index.html",'<title>Switch Ports API</title><a href="./releases.json">Switch Ports releases</a>');
    if(process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,
      "### Switch Ports\n"+JSON.stringify(data.report)+"\n");
  }).catch(err=>{console.error(err);process.exitCode=1});
}


