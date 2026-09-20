const fs=require("fs"),vm=require("vm"),assert=require("assert"),path=require("path");
const root=path.join(__dirname,"..");
const source=name=>fs.readFileSync(path.join(root,name),"utf8");

function baseContext(fetchImpl){
  let listener;
  const context={URL,URLSearchParams,Uint8Array,TextDecoder,TextEncoder,AbortController,setTimeout,clearTimeout,Intl,console,crypto:require("crypto").webcrypto,navigator:{language:"es-ES"},atob:value=>Buffer.from(value,"base64").toString("binary"),fetch:fetchImpl,chrome:{runtime:{onMessage:{addListener:fn=>listener=fn}}}};
  context.globalThis=context;
  context.importScripts=name=>vm.runInContext(source(name),context);
  vm.createContext(context);
  vm.runInContext(source("background.js"),context);
  return{context,getListener:()=>listener};
}

const send=(listener,value)=>new Promise(resolve=>listener({type:"RESOLVE_PAYMENT",value},null,resolve));

(async()=>{
  const html='<html><head><title>Tienda Demo · SumUp</title><meta property="og:title" content="Tienda Demo"><meta property="og:description" content="Producto de investigación"><meta property="og:image" content="https://images.example/logo.png"><script type="application/ld+json">{"price":"14.50","priceCurrency":"EUR"}</script></head></html>';
  const publicFetch=async url=>({ok:true,status:200,url:String(url),headers:{get:name=>name==="content-type"?"text/html":null},text:async()=>html});
  const publicWorker=baseContext(publicFetch),sumup=await send(publicWorker.getListener(),"https://pay.sumup.com/b2c/QDEMO");
  assert.equal(sumup.ok,true);assert.equal(sumup.data.provider,"SumUp");assert.equal(sumup.data.publicPage.facts.business_name,"Tienda Demo");

  const params={DS_MERCHANT_AMOUNT:"2599",DS_MERCHANT_ORDER:"RASTRO001",DS_MERCHANT_MERCHANTCODE:"999008881",DS_MERCHANT_CURRENCY:"978",DS_MERCHANT_TERMINAL:"1",DS_MERCHANT_PRODUCTDESCRIPTION:"Producto ficticio"};
  const redsys=await send(publicWorker.getListener(),`Ds_MerchantParameters=${Buffer.from(JSON.stringify(params)).toString("base64")}`);
  assert.equal(redsys.ok,true);assert.equal(redsys.data.parameters.DS_MERCHANT_AMOUNT,"2599");

  const stripeFetch=async url=>({ok:true,status:200,url:String(url),headers:{get:()=>"application/json"},text:async()=>JSON.stringify({account_settings:{display_name:"Comercio Stripe Demo",support_email:"soporte@example.test",business_url:"https://merchant.example"},currency:"eur",line_items:[{name:"Producto Stripe",amount:1299}],statement_descriptor:"RASTRO DEMO"})});
  const stripeWorker=baseContext(stripeFetch),fragment=Buffer.from(JSON.stringify({apiKey:"pk_test_demo123"})).map(byte=>byte^5).toString("base64url");
  const stripe=await send(stripeWorker.getListener(),`https://checkout.stripe.com/c/pay/cs_test_RASTRO12345678901234567890#${fragment}`);
  assert.equal(stripe.ok,true);assert.equal(stripe.data.provider,"Stripe");assert.equal(stripe.data.initialization.account_settings.display_name,"Comercio Stripe Demo");

  const analyzerContext={URL,Uint8Array,TextDecoder,TextEncoder,Intl,console,crypto:require("crypto").webcrypto,atob:value=>Buffer.from(value,"base64").toString("binary")};
  analyzerContext.globalThis=analyzerContext;vm.createContext(analyzerContext);vm.runInContext(source("adapters.js"),analyzerContext);vm.runInContext(source("analyzer.js"),analyzerContext);

  const report=await analyzerContext.RastroPayint.analyze({providerResolution:redsys.data},{providerResolved:true,resolutionType:"local-parameters"});
  const finding=(r,field)=>r.findings.find(item=>item.field===field)?.value;
  assert.equal(report.provider,"Redsys");assert.equal(finding(report,"amount"),"2599");assert.equal(finding(report,"currency"),"EUR");assert.equal(finding(report,"account_id"),"999008881");assert.equal(finding(report,"product"),"Producto ficticio");

  const paypalCapture={
    url:"https://shop.example/checkout",
    referrer:"https://shop.example/product/1",
    scripts:[{src:"https://www.paypal.com/sdk/js?client-id=AbCdEf123&merchant-id=SELLER123&currency=EUR",data:{}}],
    visibleText:"Pago seguro",
    resources:["https://www.paypal.com/sdk/js?client-id=AbCdEf123&merchant-id=SELLER123&currency=EUR"]
  };
  const paypalReport=await analyzerContext.RastroPayint.analyze(paypalCapture,{url:paypalCapture.url,captureType:"active-tab"});
  assert.equal(paypalReport.provider,"PayPal");
  assert.equal(paypalReport.findings.find(item=>item.field==="account_id"&&item.value==="SELLER123")?.value,"SELLER123");
  assert.equal(paypalReport.findings.find(item=>item.field==="paypal_client_id")?.value,"AbCdEf123");
  assert.equal(finding(paypalReport,"source_referrer"),"https://shop.example/product/1");

  // Un correo del comprador visible durante el checkout no debe convertirse en candidato del vendedor.
  const buyerVisible={
    url:"https://cart.hostinger.com/checkout",
    title:"Cart | Hostinger",
    visibleText:"Tu cuenta\nCorreo electrónico\ndiego.investigador@example.es\nResumen del pedido\nPagar",
    html:'<div class="account">Correo electrónico: diego.investigador@example.es</div>',
    scripts:[{src:"https://js.stripe.com/v3/",data:{}}]
  };
  const buyerVisibleReport=await analyzerContext.RastroPayint.analyze(buyerVisible,{url:buyerVisible.url,captureType:"active-tab"});
  assert.equal(buyerVisibleReport.findings.find(item=>item.value==="diego.investigador@example.es"),undefined);

  // Un correo con contexto inequívoco de soporte comercial sí puede mantenerse como candidato.
  const sellerVisible={
    url:"https://shop.example/checkout",
    visibleText:"Contacto y soporte del comercio: ayuda@tienda-real.es",
    html:'<footer>Soporte: <a href="mailto:ayuda@tienda-real.es">ayuda@tienda-real.es</a></footer>'
  };
  const sellerVisibleReport=await analyzerContext.RastroPayint.analyze(sellerVisible,{url:sellerVisible.url,captureType:"active-tab"});
  assert.equal(sellerVisibleReport.findings.find(item=>item.field==="email_candidate"&&item.value==="ayuda@tienda-real.es")?.value,"ayuda@tienda-real.es");


  // Evidencia de red saneada: debe reforzar la detección de pasarela sin exponer datos del comprador.
  const networkCapture={
    page:{url:"https://shop.example/checkout",title:"Checkout",visibleText:"Resumen del pedido"},
    networkEvidence:[
      {network_url:"https://js.stripe.com/v3/",provider:"Stripe",method:"GET",type:"script",initiator:"https://shop.example/checkout"},
      {network_url:"https://api.stripe.com/v1/payment_pages/cs_test_NETWORK123/init?customer_email=%5BREDACTADO%5D",provider:"Stripe",method:"POST",type:"xmlhttprequest",initiator:"https://shop.example/checkout"}
    ]
  };
  const networkReport=await analyzerContext.RastroPayint.analyze(networkCapture,{url:"https://shop.example/checkout",captureType:"active-tab+network"});
  assert.equal(networkReport.provider,"Stripe");
  assert.equal(networkReport.evidence.networkRequests,1);
  assert.equal(networkReport.evidence.networkRequestsObserved,2);
  assert.equal(networkReport.findings.some(item=>item.field==="network_endpoint"&&/api\.stripe\.com/.test(item.value)),true);
  assert.equal(networkReport.findings.some(item=>/buyer@example\.com|diego\./i.test(item.value)),false);

  const har={log:{entries:[{
    request:{url:"https://api.stripe.com/v1/payment_pages/cs_test_demo/init",queryString:[],postData:{text:'card_number=4242424242424242&cvc=123&receipt_email=buyer%40example.com&merchant_id=SELLER999'}},
    response:{headers:[{name:"content-type",value:"application/json"}],content:{text:'{"support_email":"support@merchant.test","business_name":"Demo Seller","client_secret":"secret_x","customer_email":"buyer@example.com"}'}}
  }]}};
  const harReport=await analyzerContext.RastroPayint.analyze(JSON.stringify(har),{captureType:"file",fileName:"capture.har"});
  assert.ok(harReport.evidence.harSensitiveRedactions>0);
  assert.equal(harReport.findings.find(item=>item.value==="4242424242424242"),undefined);
  assert.equal(harReport.findings.find(item=>item.value==="buyer@example.com"),undefined);
  assert.equal(harReport.findings.find(item=>item.field==="support_email")?.value,"support@merchant.test");

  console.log("OK: Stripe + SumUp + Redsys + PayPal SDK + DOM/red + saneamiento HAR + filtrado comprador/vendedor + analizador multipasarela");
})().catch(error=>{console.error(error);process.exit(1)});
