const fs=require('fs'),vm=require('vm'),assert=require('assert'),path=require('path');
const root=path.join(__dirname,'..');
const source=n=>fs.readFileSync(path.join(root,n),'utf8');
const ctx={URL,URLSearchParams,Uint8Array,TextDecoder,TextEncoder,Intl,console,crypto:require('crypto').webcrypto,atob:v=>Buffer.from(v,'base64').toString('binary')};
ctx.globalThis=ctx;vm.createContext(ctx);vm.runInContext(source('adapters.js'),ctx);vm.runInContext(source('analyzer.js'),ctx);
(async()=>{
  const cart='0008cd0e-5e14-4b50-bdd6-52b85bdbda9b';
  const capture={
    page:{url:`https://cart.hostinger.com/pay/${cart}/checkout`,referrer:'https://www.hostinger.com/',visibleText:'viewport robots cardNumber-51a4 expiry-51a4 cvc-51a4 checkout-risk connector-51a4'},
    networkEvidence:[
      {network_url:`https://cart.hostinger.com/api/v1/available-gateways?cartId=${cart}&currency=EUR`,provider:'Posible checkout/pago',role:'observed',method:'GET',type:'xmlhttprequest',relevance:9},
      {network_url:'https://cart.hostinger.com/api/v1/direct-payment/provider/nord_payments?brand_name=x',provider:'Posible checkout/pago',role:'observed',method:'GET',type:'xmlhttprequest',relevance:9},
      {network_url:'https://iframe-card.nordpayments.com/connector.html?origin=https%3A%2F%2Fcart.hostinger.com',provider:'Nord Payments',role:'orchestrator',method:'GET',type:'sub_frame',relevance:10},
      {network_url:'https://risk.checkout.com/collect/configuration?integrationType=RiskJsStandalone',provider:'Checkout.com',role:'risk',method:'GET',type:'xmlhttprequest',relevance:10}
    ]
  };
  const r=await ctx.RastroPayint.analyze(capture,{url:capture.page.url,captureType:'active-tab+network'});
  assert.equal(r.version,'0.11.0');
  assert.equal(r.findings.some(x=>x.field==='product'&&/viewport|cardNumber|expiry|cvc|checkout-risk/i.test(x.value)),false);
  assert.equal(r.findings.some(x=>x.field==='cart_id'&&x.value===cart),true);
  assert.equal(r.findings.some(x=>x.field==='gateway_name'&&/nord payments/i.test(x.value)),true);
  assert.equal(r.summary.payment.infrastructure.some(x=>x.name==='Nord Payments'&&x.role==='orchestrator'),true);
  assert.equal(r.summary.payment.infrastructure.some(x=>x.name==='Checkout.com'&&x.role==='risk'),true);
  console.log('OK: v0.8 Hostinger classification + cart id + false-product filter');
})().catch(e=>{console.error(e);process.exit(1)});
