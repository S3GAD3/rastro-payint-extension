const fs=require('fs'),vm=require('vm'),assert=require('assert'),path=require('path');
const root=path.join(__dirname,'..');
const source=n=>fs.readFileSync(path.join(root,n),'utf8');
const ctx={URL,URLSearchParams,Uint8Array,TextDecoder,TextEncoder,Intl,console,crypto:require('crypto').webcrypto,atob:v=>Buffer.from(v,'base64').toString('binary')};
ctx.globalThis=ctx;vm.createContext(ctx);vm.runInContext(source('adapters.js'),ctx);vm.runInContext(source('analyzer.js'),ctx);
(async()=>{
  const cart='67030967-515d-4789-85c3-6e04e0109851';
  const capture={
    page:{url:`https://cart.hostinger.com/pay/${cart}/checkout?_ga=AAA&_gl=BBB`,referrer:'https://accounts.google.com/',visibleText:'Pago seguro'},
    networkEvidence:[
      {network_url:`https://cart.hostinger.com/api/v1/available-gateways?cartId=${cart}&brand_name=hostinger.es&currency=EUR`,provider:'Posible checkout/pago',role:'observed',method:'GET',type:'xmlhttprequest',relevance:9},
      {network_url:'https://cart.hostinger.com/api/v1/direct-payment/provider/nord_payments?brand_name=hostinger.es',provider:'Posible checkout/pago',role:'observed',method:'GET',type:'xmlhttprequest',relevance:9},
      {network_url:'https://iframe-card.nordpayments.com/connector.html?origin=https%3A%2F%2Fcart.hostinger.com&uuid=b2ef15e6-5a76-499b-b137-faea48eab65f',provider:'Nord Payments',role:'orchestrator',method:'GET',type:'sub_frame',relevance:10},
      {network_url:'https://risk.checkout.com/collect/configuration?integrationType=RiskJsStandalone&riskSdkVersion=3.1.0',provider:'Checkout.com',role:'processor-or-risk',method:'GET',type:'xmlhttprequest',relevance:10},
      {network_url:'https://cart.hostinger.com/pay/'+cart+'/checkout?_ga=LONG&_gl=TRACK',provider:'Posible checkout/pago',role:'observed',method:'GET',type:'main_frame',relevance:9}
    ],
    providerResolution:{gateway_name:'braintree paypal'}
  };
  const r=await ctx.RastroPayint.analyze(capture,{url:capture.page.url,captureType:'active-tab+network'});
  assert.equal(r.version,'0.10.0');
  assert.equal(r.summary.identity.brand,'hostinger.es');
  assert.equal(r.summary.identity.commercialDomain,'hostinger.es');
  assert.equal(r.summary.identity.businessUrl,'https://hostinger.es/');
  assert.notEqual(r.summary.identity.businessUrl,'https://accounts.google.com/');
  assert.equal(r.summary.identity.checkoutDomain,'cart.hostinger.com');
  assert.equal(r.summary.payment.infrastructure.some(x=>x.name==='Nord Payments'&&x.role==='orchestrator'),true);
  assert.equal(r.summary.payment.infrastructure.some(x=>x.name==='Checkout.com'&&x.role==='risk'),true);
  assert.equal(r.summary.payment.infrastructure.some(x=>x.name==='Braintree'&&x.role==='alternative-method'),true);
  assert.equal(r.summary.payment.infrastructure.some(x=>x.name==='PayPal'&&x.role==='alternative-method'),true);
  assert.equal(r.provider,'Nord Payments');
  assert.equal(r.summary.pivots.some(x=>x.type==='cart_checkout_id'&&x.value===cart),true);
  assert.equal(r.findings.some(x=>x.value.includes('_ga=')||x.value.includes('_gl=')),false);
  assert.equal(r.summary.beneficiaryStatus,'beneficiario no expuesto directamente');
  console.log('OK: v0.8 attribution priorities + commercial origin + risk role + tracking cleanup');
})().catch(e=>{console.error(e);process.exit(1)});
