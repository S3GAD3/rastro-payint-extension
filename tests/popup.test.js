// Comprueba el recorrido archivo → vista → descargas con las API de interfaz simuladas.
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs");
const vm=require("node:vm"),path=require("node:path"),crypto=require("node:crypto");
test("El popup importa un HAR con BOM y exporta cuatro formatos",async()=>{
  const root=path.resolve(__dirname,".."),nodes=new Map(),downloads=[];
  const node=id=>{
    if(!nodes.has(id)) nodes.set(id,{
      dataset:{},classList:{add(){},remove(){},toggle(){}},lastElementChild:{},events:{},
      addEventListener(event,fn){this.events[event]=fn;},textContent:"",value:""
    });
    return nodes.get(id);
  };
  const buttons=["json","csv","html","txt"].map(type=>{const btn=node(type);btn.dataset.export=type;return btn;});
  let blob;
  class TestURL extends URL{static createObjectURL(value){blob=value;return "blob:mock";}}
  class Reader{readAsDataURL(){this.result="data:image/png;base64,iVBORw0KGgo=";this.onload();}}
  const doc={querySelector:node,querySelectorAll:s=>s==="[data-export]"?buttons:[],createElement:()=>({click(){downloads.push(blob);}})};
  const context={document:doc,chrome:{runtime:{getURL:x=>x}},FileReader:Reader,fetch:async()=>({ok:true,blob:async()=>new Blob()}),
    URL:TestURL,Blob,Intl,Date,TextEncoder,TextDecoder,Uint8Array,crypto:crypto.webcrypto,atob,setTimeout:()=>{},requestAnimationFrame:fn=>fn()};
  vm.createContext(context);
  for(const file of ["adapters.js","analyzer.js","reports.js","popup.js"]) vm.runInContext(fs.readFileSync(path.join(root,file),"utf8"),context);
  const bytes=Buffer.concat([Buffer.from([239,187,191]),fs.readFileSync(path.join(root,"samples/stripe-demo.har"))]);
  node("#fileInput").files=[{size:bytes.length,name:"prueba.har",arrayBuffer:async()=>bytes}];
  await node("#analyzeFile").events.click();
  const hash=crypto.createHash("sha256").update(bytes).digest("hex");
  assert.equal(node("#hashValue").textContent,hash);
  assert.equal(node("#metricProvider").textContent,"Stripe");
  for(const button of buttons) await button.events.click();
  assert.equal(downloads.length,4);
  assert.equal(JSON.parse(await downloads[0].text()).evidence.fileSha256,hash);
  assert.match(await downloads[1].text(),/Tecnología Atlántica Demo/);
  assert.match(await downloads[2].text(),/img src="data:image\/png;base64,/);
  assert.ok((await downloads[3].text()).includes(hash));
});
