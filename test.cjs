const assert=require("node:assert/strict");
const test=require("node:test");
const {scan,probe}=require("./sync.cjs");
const ports=require("./sources.json");
const port=ports.find(p=>p.id==="alien-shooter");
const root="https://github.com/"+port.repo;
const file="alien_shooter-nx-v1.1.zip";
const asset={name:file,state:"uploaded",browser_download_url:root+"/releases/download/v1.1/"+file};
const release={body:"Nintendo Switch 1",tag_name:"v1.1",published_at:"2025-01-01",draft:false,assets:[asset],html_url:root+"/releases/tag/v1.1"};
const good=()=>new Response(null,{headers:{"content-type":"application/zip","content-length":"200"}});
function fake(r=release,head=good){
  return async(url,opts)=>opts.method==="HEAD"?head(url,opts):Response.json([r]);
}
test("163 distinct sources",()=>{
  assert.equal(new Set(ports.map(p=>p.id)).size,ports.length);
  assert.ok(ports.every(p=>/^[\w.-]+\/[\w.-]+$/.test(p.repo)));
});
test("valid update persists between runs",async()=>{
  const first=await scan([port],null,fake());
  assert.equal(first.entries[port.id].version,"v1.1");
  const next=await scan([port],first,fake());
  assert.equal(next.report.updated,0);
  assert.deepEqual(next.entries,first.entries);
});
for(const [name,fields] of Object.entries({
  "Switch 2 release":{body:"For Nintendo Switch 2 only"},
  "Switch 2 label":{assets:[{...asset,label:"Switch 2"}]},
  "ambiguous":{assets:[asset,asset]},
  "wrong author":{assets:[{...asset,browser_download_url:asset.browser_download_url.replace(port.repo,"fake/project")}]},
  "preview":{prerelease:true},"draft":{draft:true},"downgrade":{tag_name:"v0.9"},
  "generic filename":{assets:[{...asset,name:"game.zip"}]}
}))test(name,async()=>assert.deepEqual((await scan([port],null,fake({...release,...fields}))).entries,{}));
test("removed download cannot replace link",async()=>{
  const data=await scan([port],null,fake(release,()=>new Response(null,{status:404})));
  assert.equal(data.status[port.id].health,"removed");
  assert.equal(data.report.updated,0);
});
test("reject disguised HTML and external redirects",async()=>{
  assert.equal(await probe(root,async()=>new Response("html")),"unknown");
  assert.equal(await probe(root,async()=>Response.redirect("https://example.com")),"unknown");
});
test("outage preserves previous version; global failure stops publication",async()=>{
  const old=await scan([port],null,fake());
  const offline=async()=>{throw Error("offline")};
  await assert.rejects(scan([port],old,offline),/All sources/);
  const result=await scan([port,ports[0]],old,(u,o)=>u.includes(port.repo)?offline():fake()(u,o));
  assert.deepEqual(result.entries,old.entries);
  assert.equal(result.report.failed,1);
});
test("required companion package missing",async()=>{
  const data=await scan([{...port,setupAsset:"setup.exe"}],null,fake());
  assert.equal(data.report.updated,0);
});
test("mutable latest tag cannot establish a newer version",async()=>{
  const p=ports.find(p=>p.version==="latest");
  const base="https://github.com/"+p.repo+"/releases/";
  const r={...release,tag_name:"latest",html_url:base+"tag/latest",assets:[
    {...asset,name:p.asset,browser_download_url:base+"download/latest/"+p.asset}]};
  assert.equal((await scan([p],null,fake(r))).report.updated,0);
});
test("plain archive with no platform evidence is held",async()=>{
  const p={...port,asset:"game.zip"};
  const r={...release,body:"",assets:[{...asset,name:p.asset,browser_download_url:asset.browser_download_url.replace(file,p.asset)}]};
  assert.equal((await scan([p],null,fake(r))).report.updated,0);
});
test("NX alone cannot confirm Switch 1",async()=>{
  const data=await scan([port],null,fake({...release,body:"Nintendo Switch"}));
  assert.equal(data.report.updated,0);
});
test("package size is the verified response length",async()=>{
  assert.equal((await scan([port],null,fake())).status[port.id].bytes,200);
});
test("catalog rejects executable fields and unrelated artwork",()=>{
  const check=require("./catalog-schema");
  for(const item of [{installer:"https://example.com"},{cover:"https://example.com/icon.jpg"},{steps:[]}]){
    assert.throws(()=>check({[port.id]:item},{[port.id]:port}));
  }
});
test("multipart updates require every verified asset from the same tag",async()=>{
 const p={...port,additionalDownloads:[{label:"Data",url:root+"/releases/download/"+port.version+"/data.bin"}]};
 const part={...asset,name:"data.bin",size:200,browser_download_url:root+"/releases/download/v1.1/data.bin"};
 const r={...release,assets:[asset,part]};
 const result=await scan([p],null,fake(r));
 assert.equal(result.entries[p.id].packages.length,1);
 assert.equal(result.status[p.id].bytes,400);
 for(const bad of [{size:201},{label:"Switch 2"},{browser_download_url:part.browser_download_url.replace("v1.1","v1.0")}]){
  assert.equal((await scan([p],null,fake({...r,assets:[asset,{...part,...bad}]}))).report.updated,0);
 }
 assert.equal((await scan([p],null,fake(r,u=>u.endsWith(".bin")?new Response(null,{status:404}):good()))).report.updated,0);
});
test("negative or ambiguous generation evidence is insufficient",async()=>{
 for(const body of ["Switch 1.2.3","Switch 1 is incompatible","Not tested on Switch 1","Switch 1 and Switch 2"]){
  assert.equal((await scan([port],null,fake({...release,body}))).report.updated,0);
 }
});
test("installer-only listings have no binary",async()=>{
 const p=ports.find(x=>x.monitorOnly&&!x.downloadUrl);
 const result=await scan([p],null,fake());
 assert.equal(result.status[p.id].fileCount,0);
});
test("negative first-generation labels override a matching release",async()=>{
 const r={...release,assets:[{...asset,label:"Not compatible with Switch 1"}]};
 assert.equal((await scan([port],null,fake(r))).report.updated,0);
});
