const fs=require('fs'),vm=require('vm'),assert=require('assert'),path=require('path');
const root=path.join(__dirname,'..'),source=n=>fs.readFileSync(path.join(root,n),'utf8');
const listeners={message:[]}; const posted=[];
const stripeInit={
  business_name:'Demo Merchant',business_url:'https://merchant.example',statement_descriptor:'DEMO STORE',country:'ES',currency:'eur',amount_total:2588,
  merchant_id:'acct_DEEP123',line_items:[{product_name:'Curso OSINT',amount_total:2588,currency:'eur'}],
  customer:{email:'buyer@example.com',name:'Comprador'},billing_details:{address:{line1:'Secret St'}},payment_method:{card:{number:'4242424242424242',cvc:'123'}},client_secret:'pi_secret_x'
};
class FakeResponse{
  constructor(data){this.data=data;this.status=200;this.headers={get:()=> 'application/json'};}
  clone(){return new FakeResponse(this.data)}
  async text(){return JSON.stringify(this.data)}
}
const window={};
window.addEventListener=(type,fn)=>(listeners[type]||=[]).push(fn);
window.postMessage=data=>{posted.push(data); for(const fn of listeners.message||[])fn({source:window,data});};
window.fetch=async()=>new FakeResponse(stripeInit);
function XHR(){} XHR.prototype.open=function(){};XHR.prototype.send=function(){}; window.XMLHttpRequest=XHR;
const ctx={window,location:{href:'https://checkout.stripe.dev/demo'},URL,Date,console};ctx.globalThis=window;Object.assign(window,{window,location:ctx.location,URL,Date,console});
vm.createContext(ctx);vm.runInContext(source('main-observer.js'),ctx);
window.postMessage({source:'RASTRO_PAYINT_DEEP_V1',type:'BRIDGE_READY'},'*');
(async()=>{
  await window.fetch('https://api.stripe.com/v1/payment_pages/cs_test_DEEP123/init');
  await new Promise(r=>setTimeout(r,20));
  const evt=posted.map(x=>x?.payload).find(x=>x?.kind==='stripe_payment_pages_init');
  assert.ok(evt,'deep event missing');
  const flat=JSON.stringify(evt.data);
  assert.ok(flat.includes('Demo Merchant')); assert.ok(flat.includes('acct_DEEP123')); assert.ok(flat.includes('2588'));
  assert.equal(flat.includes('buyer@example.com'),false); assert.equal(flat.includes('Secret St'),false); assert.equal(flat.includes('4242424242424242'),false); assert.equal(flat.includes('pi_secret_x'),false);

  const actx={URL,URLSearchParams,Uint8Array,TextDecoder,TextEncoder,Intl,console,crypto:require('crypto').webcrypto,atob:v=>Buffer.from(v,'base64').toString('binary')};actx.globalThis=actx;vm.createContext(actx);vm.runInContext(source('adapters.js'),actx);vm.runInContext(source('analyzer.js'),actx);
  const r=await actx.RastroPayint.analyze({page:{url:'https://checkout.stripe.dev/demo'},deepEvidence:[evt],networkEvidence:[]},{url:'https://checkout.stripe.dev/demo'});
  assert.equal(r.version,'0.11.0'); assert.equal(r.summary.identity.businessName,'Demo Merchant'); assert.ok(r.summary.identity.merchantIds.includes('acct_DEEP123')); assert.equal(r.summary.identity.statementDescriptor,'DEMO STORE'); assert.equal(r.summary.transaction.product,'Curso OSINT'); assert.ok(/25,88/.test(r.summary.transaction.amountDisplay)); assert.equal(r.evidence.deepResponses,1);
  console.log('OK: v0.10 MAIN response observer + double sanitization contract + deep analysis');
})().catch(e=>{console.error(e);process.exit(1)});
