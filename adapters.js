/* RASTRO-PAYINT · Registro compartido de adaptadores y roles de infraestructura. */
globalThis.RastroPaymentAdapters = (() => {
  "use strict";
  const ADAPTERS = [
    { id:"mercadopago", name:"Mercado Pago", role:"processor", hosts:["mercadopago.com","mercadopago.com.ar","mercadopago.com.br","mercadopago.com.mx","mercadopago.cl","mercadopago.com.co","mpago.la"], mode:"passive", patterns:[/\bMercadoPago\b/i] },
    { id:"stripe", name:"Stripe", role:"processor", hosts:["checkout.stripe.com","buy.stripe.com","api.stripe.com","js.stripe.com","stripe.com"], mode:"stripe-init", patterns:[/\bcs_(?:test|live)_[A-Za-z0-9_-]{10,}/i,/\bplink_[A-Za-z0-9_-]+/i,/\bpk_(?:live|test)_[A-Za-z0-9_-]+/i,/\bacct_[A-Za-z0-9]+/i] },
    { id:"sumup", name:"SumUp", role:"processor", hosts:["pay.sumup.com","checkout.sumup.com","api.sumup.com","sumup.com"], mode:"sumup-controlled", patterns:[/\bpay_to_email\b/i,/pay\.sumup\.com\/b2c/i] },
    { id:"paypal", name:"PayPal", role:"processor", hosts:["paypal.me","www.paypal.me","www.paypal.com","paypal.com"], mode:"public-page", patterns:[/\bpaypal(?:_merchant)?_id\b/i,/paypal\.com\/sdk\/js/i] },
    { id:"revolut", name:"Revolut", role:"processor", hosts:["revolut.me","pay.revolut.com","checkout.revolut.com","revolut.com"], mode:"public-page", patterns:[/\brevtag\b/i,/\brevolut[_-]pay\b/i,/revolut\.me/i] },
    { id:"square", name:"Square", role:"processor", hosts:["square.link","checkout.square.site","square.site","squareup.com"], mode:"public-page", patterns:[/\bsquareup\b/i,/square\.link/i] },
    { id:"mollie", name:"Mollie", role:"processor", hosts:["checkout.mollie.com","paymentlink.mollie.com","mollie.com"], mode:"public-page", patterns:[/\bmollie\b/i,/\btr_[A-Za-z0-9]+\b/i] },
    { id:"redsys", name:"Redsys", role:"processor", hosts:["sis.redsys.es","sis-t.redsys.es","redsys.es"], mode:"local-parameters", patterns:[/Ds_MerchantParameters/i,/Ds_SignatureVersion/i] },
    { id:"adyen", name:"Adyen", role:"processor", hosts:["checkoutshopper-live.adyen.com","checkoutshopper-test.adyen.com","adyen.com","adyen.link"], mode:"passive", patterns:[/\badyen\b/i,/\bpaymentMethodsResponse\b/i] },
    { id:"braintree", name:"Braintree", role:"processor", hosts:["braintreegateway.com","braintree-api.com","braintreepayments.com"], mode:"passive", patterns:[/\bbraintree\b/i] },
    { id:"checkoutcom", name:"Checkout.com", role:"processor-or-risk", hosts:["checkout.com","api.checkout.com","frames.checkout.com","risk.checkout.com","fpjs.checkout.com"], mode:"passive", patterns:[/\bcko-session-id\b/i,/\bcheckout\.com\b/i,/\bRiskJsStandalone\b/i] },
    { id:"nordpayments", name:"Nord Payments", role:"orchestrator", hosts:["nordpayments.com","iframe-card.nordpayments.com"], mode:"passive", patterns:[/\bnord[_ -]?payments\b/i,/iframe-card\.nordpayments\.com/i] },
    { id:"coingate", name:"CoinGate", role:"alternative-method", hosts:["coingate.com"], mode:"passive", patterns:[/\bcoingate\b/i] },
    { id:"lydia", name:"Lydia", role:"processor", hosts:["lydia.me","pots.lydia.me"], mode:"passive", patterns:[/\bpots\.lydia\b/i] },
    { id:"klarna", name:"Klarna", role:"alternative-method", hosts:["klarna.com","klarna.net"], mode:"passive", patterns:[/\bklarna\b/i] },
    { id:"paycomet", name:"Paycomet", role:"processor", hosts:["paycomet.com"], mode:"passive", patterns:[/\bpaycomet\b/i] },
    { id:"worldline", name:"Worldline / Ingenico", role:"processor", hosts:["worldline.com","ingenico.com","payment-services.ingenico.com"], mode:"passive", patterns:[/\bworldline\b/i,/\bingenico\b/i] },
    { id:"worldpay", name:"Worldpay", role:"processor", hosts:["worldpay.com"], mode:"passive", patterns:[/\bworldpay\b/i] },
    { id:"amazonpay", name:"Amazon Pay", role:"alternative-method", hosts:["amazonpay.com","payments-amazon.com"], mode:"passive", patterns:[/\bamazon[ -]?pay\b/i] }
  ];
  const hostMatches=(host,domain)=>host===domain||host.endsWith(`.${domain}`);
  const urlOf=value=>{try{return new URL(String(value).trim())}catch{return null}};
  function adapterForUrl(value){const url=urlOf(value);if(!url||!/^https?:$/.test(url.protocol))return null;return ADAPTERS.find(a=>a.hosts.some(h=>hostMatches(url.hostname.toLowerCase(),h)))||null;}
  function findUrl(value){
    const text=String(value||""),urls=[...(text.match(/https?:\/\/[^\s"'<>]+/gi)||[])];if(adapterForUrl(text))urls.unshift(text);
    const score=c=>{const a=adapterForUrl(c);if(!a)return-1;let u;try{u=new URL(c)}catch{return-1}let p=1;if(a.id==="stripe"&&/(checkout\.stripe\.com|buy\.stripe\.com)/i.test(u.hostname))p+=8;if(a.id==="stripe"&&/\bcs_(?:live|test)_/i.test(c))p+=10;if(a.id==="sumup"&&/(pay|checkout)\.sumup\.com/i.test(u.hostname))p+=10;if(["paypal","revolut","square","mollie"].includes(a.id))p+=5;if(a.id==="redsys")p+=6;return p;};
    return urls.map(url=>({url,score:score(url)})).filter(x=>x.score>=0).sort((a,b)=>b.score-a.score)[0]?.url||null;
  }
  function detect(text,sourceUrl=""){
    const sample=String(text||"").slice(0,3_000_000);
    const urls=new Set([sourceUrl,...(sample.match(/https?:\/\/[^\s"'<>]+/gi)||[])]);
    const sources=new Map();
    for(const url of urls){
      const adapter=adapterForUrl(url);
      if(!adapter) continue;
      if(!sources.has(adapter.id)) sources.set(adapter.id,new Set());
      sources.get(adapter.id).add(new URL(url).hostname);
    }
    const evidence=[];
    for(const {id,name,role,mode,patterns} of ADAPTERS){
      const hosts=[...(sources.get(id)||[])];
      const patternHits=patterns.filter(pattern=>pattern.test(sample)).length;
      const score=Math.min(hosts.length,4)*3+patternHits*2;
      if(score) evidence.push({id,name,role,mode,score,hostHits:hosts.length,hosts,patternHits});
    }
    evidence.sort((a,b)=>b.score-a.score);
    return {provider:evidence[0]?.name||"Desconocido",adapter:evidence[0]||null,evidence};
  }
function decodeRedsys(text){
  const match=String(text).match(/Ds_MerchantParameters(?:=|["']?\s*:\s*["'])([^&\s"']+)/i);
  if(!match)throw new Error("No se encontró Ds_MerchantParameters en el contenido.");
  try{
    const raw=decodeURIComponent(match[1]).replace(/-/g,"+").replace(/_/g,"/");
    const decoded=new TextDecoder().decode(Uint8Array.from(atob(raw+"=".repeat((4-raw.length%4)%4)),c=>c.charCodeAt(0)));
    return {provider:"Redsys",adapter:"redsys",resolutionType:"local-parameters",parameters:JSON.parse(decoded)};
  }catch{throw new Error("Los parámetros públicos de Redsys no pudieron decodificarse.")}
}

  return{ADAPTERS,adapterForUrl,findUrl,detect,hostMatches,decodeRedsys};
})();
