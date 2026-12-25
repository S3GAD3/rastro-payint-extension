const fs=require('fs'),vm=require('vm'),assert=require('assert'),path=require('path');
const root=path.join(__dirname,'..');
const source=name=>fs.readFileSync(path.join(root,name),'utf8');

let messageListener,beforeListener,redirectListener;
const sessionStore={};
const chrome={
  runtime:{onMessage:{addListener:fn=>{messageListener=fn}}},
  webRequest:{
    onBeforeRequest:{addListener:fn=>{beforeListener=fn}},
    onBeforeRedirect:{addListener:fn=>{redirectListener=fn}}
  },
  storage:{session:{
    async get(key){return {[key]:sessionStore[key]};},
    async set(obj){Object.assign(sessionStore,obj);},
    async remove(key){delete sessionStore[key];}
  }}
};
const context={URL,URLSearchParams,Uint8Array,TextDecoder,TextEncoder,AbortController,setTimeout,clearTimeout,Intl,console,chrome,navigator:{language:'es-ES'},atob:value=>Buffer.from(value,'base64').toString('binary'),fetch:async()=>{throw new Error('unused')}};
context.globalThis=context;
context.importScripts=name=>vm.runInContext(source(name),context);
vm.createContext(context);
vm.runInContext(source('background.js'),context);

const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const send=msg=>new Promise(resolve=>messageListener(msg,null,resolve));

(async()=>{
  assert.equal(typeof beforeListener,'function');
  beforeListener({tabId:7,url:'https://api.stripe.com/v1/payment_pages/cs_test_ABC/init?customer_email=buyer%40example.com&merchant_id=SELLER123&client_secret=sec_123',method:'POST',type:'xmlhttprequest',timeStamp:Date.now(),initiator:'https://shop.example/checkout'});
  beforeListener({tabId:7,url:'https://cdn.example.com/assets/app.css',method:'GET',type:'stylesheet',timeStamp:Date.now(),initiator:'https://shop.example/checkout'});

  beforeListener({tabId:7,url:'https://googleads.g.doubleclick.net/pagead/viewthroughconversion/123/?url=https%3A%2F%2Fshop.example%2Fcheckout',method:'GET',type:'xmlhttprequest',timeStamp:Date.now(),initiator:'https://shop.example/checkout'});
  beforeListener({tabId:7,url:'https://widget.trustpilot.com/stats/TrustboxView?url=https%3A%2F%2Fshop.example%2Fcheckout',method:'GET',type:'xmlhttprequest',timeStamp:Date.now(),initiator:'https://shop.example/checkout'});
  await sleep(30);
  const reply=await send({type:'GET_NETWORK_EVIDENCE',tabId:7});
  assert.equal(reply.ok,true);
  assert.equal(reply.data.length,1);
  const url=reply.data[0].network_url;
  assert.ok(/merchant_id=SELLER123/.test(url));
  assert.ok(/customer_email=%5BREDACTADO%5D/.test(url));
  assert.ok(/client_secret=%5BREDACTADO%5D/.test(url));
  assert.equal(/buyer%40example\.com|buyer@example\.com/.test(url),false);
  assert.equal(reply.data[0].provider,'Stripe');
  for(let i=0;i<12;i++) beforeListener({tabId:8,url:"https://api.stripe.com/v1/checkout/"+i,type:"xmlhttprequest"});
  const burst=await send({type:"GET_NETWORK_EVIDENCE",tabId:8});
  assert.equal(burst.data.length,12);
  console.log('OK: observador webRequest + filtro de relevancia + saneamiento URL');
})().catch(e=>{console.error(e);process.exit(1)});
