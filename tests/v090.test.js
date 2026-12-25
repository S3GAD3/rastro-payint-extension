const fs=require('fs'),vm=require('vm'),assert=require('assert'),path=require('path');
const root=path.join(__dirname,'..'),source=n=>fs.readFileSync(path.join(root,n),'utf8');
let messageListener;
const chrome={runtime:{onMessage:{addListener:fn=>messageListener=fn}},webRequest:{onBeforeRequest:{addListener(){}},onBeforeRedirect:{addListener(){}}},storage:{session:{async get(){return{}},async set(){},async remove(){}}}};
const stripeInit={
  business_name:'Demo Merchant',business_url:'https://merchant.example',statement_descriptor:'DEMO MERCHANT',country:'ES',currency:'eur',amount_total:2588,
  merchant_id:'acct_123DEMO',line_items:[{name:'Producto de prueba',amount_total:2588,currency:'eur'}],
  customer_email:'buyer@example.com',billing_address:{line1:'Secret St'},payment_method:{card:{last4:'4242'}},client_secret:'pi_secret_abc'
};
const fetch=async()=>({ok:true,status:200,async text(){return JSON.stringify(stripeInit)}});
const ctx={URL,URLSearchParams,Uint8Array,TextDecoder,TextEncoder,AbortController,setTimeout,clearTimeout,Intl,console,chrome,navigator:{language:'es-ES'},atob:v=>Buffer.from(v,'base64').toString('binary'),fetch,crypto:require('crypto').webcrypto};ctx.globalThis=ctx;ctx.importScripts=n=>vm.runInContext(source(n),ctx);vm.createContext(ctx);vm.runInContext(source('background.js'),ctx);
const send=msg=>new Promise(resolve=>messageListener(msg,null,resolve));
(async()=>{
 const session='cs_test_ABC123456789'; const key='pk_test_ABC123456789';
 const reply=await send({type:'RESOLVE_PAYMENT',value:`https://js.stripe.com/v3/embedded-checkout-inner.html?publishableKey=${key}&checkoutSessionId=${session}`});
 assert.equal(reply.ok,true); assert.equal(reply.data.resolutionType,'stripe-observed-init');
 const flat=JSON.stringify(reply.data.initialization);
 assert.ok(flat.includes('Demo Merchant')); assert.ok(flat.includes('acct_123DEMO')); assert.ok(flat.includes('2588'));
 assert.equal(flat.includes('buyer@example.com'),false); assert.equal(flat.includes('Secret St'),false); assert.equal(flat.includes('4242'),false); assert.equal(flat.includes('pi_secret_abc'),false);
 const actx={URL,URLSearchParams,Uint8Array,TextDecoder,TextEncoder,Intl,console,crypto:require('crypto').webcrypto,atob:v=>Buffer.from(v,'base64').toString('binary')};actx.globalThis=actx;vm.createContext(actx);vm.runInContext(source('adapters.js'),actx);vm.runInContext(source('analyzer.js'),actx);
 const input={page:{url:'https://checkout.stripe.dev/demo'},providerResolution:reply.data,networkEvidence:[{network_url:`https://api.stripe.com/v1/elements/sessions?deferred_intent%5Bamount%5D=2588&deferred_intent%5Bcurrency%5D=eur&key=${key}&checkout_session_id=${session}`,provider:'Stripe',role:'processor',method:'GET',type:'xmlhttprequest',relevance:12}]};
 const r=await actx.RastroPayint.analyze(input,{url:'https://checkout.stripe.dev/demo',providerResolved:true,resolutionType:reply.data.resolutionType});
 assert.equal(r.version,'0.11.0'); assert.equal(r.summary.identity.businessName,'Demo Merchant'); assert.equal(r.summary.identity.statementDescriptor,'DEMO MERCHANT'); assert.equal(r.summary.identity.merchantIds.includes('acct_123DEMO'),true); assert.equal(r.summary.transaction.currency,'EUR'); assert.equal(r.summary.transaction.amount,'2588'); assert.ok(/25,88/.test(r.summary.transaction.amountDisplay)); assert.equal(r.summary.transaction.product,'Producto de prueba');
 console.log('OK: v0.9 Stripe observed-init + whitelist + amount elevation');
})().catch(e=>{console.error(e);process.exit(1)});
