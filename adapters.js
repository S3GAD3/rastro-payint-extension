/* RASTRO-PAYINT · Registro compartido de adaptadores y roles de infraestructura. */
globalThis.RastroPaymentAdapters = (() => {
  "use strict";
  const ADAPTERS = [
    { id:"stripe", name:"Stripe", role:"processor", hosts:["checkout.stripe.com","buy.stripe.com","api.stripe.com","js.stripe.com","stripe.com"], mode:"stripe-init", patterns:[/\bcs_(?:test|live)_[A-Za-z0-9_-]{10,}/i,/\bplink_[A-Za-z0-9_-]+/i,/\bpk_(?:live|test)_[A-Za-z0-9_-]+/i,/\bacct_[A-Za-z0-9]+/i] },
    { id:"sumup", name:"SumUp", role:"processor", hosts:["pay.sumup.com","checkout.sumup.com","api.sumup.com","sumup.com"], mode:"sumup-controlled", patterns:[/\bcheckout_id\b/i,/\bpay_to_email\b/i,/pay\.sumup\.com\/b2c/i] },
    { id:"paypal", name:"PayPal", role:"processor", hosts:["paypal.me","www.paypal.me","www.paypal.com","paypal.com"], mode:"public-page", patterns:[/\bpaypal(?:_merchant)?_id\b/i,/\bmerchant-id\b/i,/paypal\.com\/sdk\/js/i] },
    { id:"revolut", name:"Revolut", role:"processor", hosts:["revolut.me","pay.revolut.com","checkout.revolut.com","revolut.com"], mode:"public-page", patterns:[/\brevtag\b/i,/\brevolut[_-]pay\b/i,/revolut\.me/i] },
    { id:"square", name:"Square", role:"processor", hosts:["square.link","checkout.square.site","square.site","squareup.com"], mode:"public-page", patterns:[/\bsquareup\b/i,/\bpayment[_-]link\b/i,/square\.link/i] },
    { id:"mollie", name:"Mollie", role:"processor", hosts:["checkout.mollie.com","paymentlink.mollie.com","mollie.com"], mode:"public-page", patterns:[/\bmollie\b/i,/\btr_[A-Za-z0-9]+\b/i] },
    { id:"redsys", name:"Redsys", role:"processor", hosts:["sis.redsys.es","sis-t.redsys.es","redsys.es"], mode:"local-parameters", patterns:[/Ds_MerchantParameters/i,/Ds_SignatureVersion/i] },
    { id:"adyen", name:"Adyen", role:"processor", hosts:["checkoutshopper-live.adyen.com","checkoutshopper-test.adyen.com","adyen.com"], mode:"passive", patterns:[/\badyen\b/i,/\bpaymentMethodsResponse\b/i,/\bmerchantAccount\b/i] },
    { id:"braintree", name:"Braintree", role:"processor", hosts:["braintreegateway.com","braintree-api.com","braintreepayments.com"], mode:"passive", patterns:[/\bbraintree\b/i,/\bclientToken\b/i,/\bmerchantAccountId\b/i] },
    { id:"checkoutcom", name:"Checkout.com", role:"processor-or-risk", hosts:["checkout.com","api.checkout.com","frames.checkout.com","risk.checkout.com","fpjs.checkout.com"], mode:"passive", patterns:[/\bcko-session-id\b/i,/\bcheckout\.com\b/i,/\bRiskJsStandalone\b/i,/\bpublicKey\b/i] },
    { id:"nordpayments", name:"Nord Payments", role:"orchestrator", hosts:["nordpayments.com","iframe-card.nordpayments.com"], mode:"passive", patterns:[/\bnord[_ -]?payments\b/i,/iframe-card\.nordpayments\.com/i] },
    { id:"coingate", name:"CoinGate", role:"alternative-method", hosts:["coingate.com"], mode:"passive", patterns:[/\bcoingate\b/i] },
    { id:"lydia", name:"Lydia", role:"processor", hosts:["lydia.me","pots.lydia.me"], mode:"passive", patterns:[/\bpots\.lydia\b/i] },
    { id:"klarna", name:"Klarna", role:"alternative-method", hosts:["klarna.com","klarna.net"], mode:"passive", patterns:[/\bklarna\b/i,/\bclient_token\b/i] },
    { id:"paycomet", name:"Paycomet", role:"processor", hosts:["paycomet.com"], mode:"passive", patterns:[/\bpaycomet\b/i,/merchantCode/i] },
    { id:"worldline", name:"Worldline / Ingenico", role:"processor", hosts:["worldline.com","ingenico.com","payment-services.ingenico.com"], mode:"passive", patterns:[/\bworldline\b/i,/\bingenico\b/i] },
    { id:"worldpay", name:"Worldpay", role:"processor", hosts:["worldpay.com"], mode:"passive", patterns:[/\bworldpay\b/i] },
    { id:"amazonpay", name:"Amazon Pay", role:"alternative-method", hosts:["amazonpay.com","payments-amazon.com"], mode:"passive", patterns:[/\bamazon[ -]?pay\b/i,/merchantId/i] }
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
    const sample=`${sourceUrl}\n${String(text||"").slice(0,3_000_000)}`,urls=[sourceUrl,...(sample.match(/https?:\/\/[^\s"'<>]+/gi)||[])];
    const scores=ADAPTERS.map(a=>{const hostHits=urls.filter(v=>adapterForUrl(v)?.id===a.id).length,patternHits=a.patterns.filter(p=>p.test(sample)).length;return{id:a.id,name:a.name,role:a.role,mode:a.mode,score:Math.min(hostHits,4)*3+patternHits*2,hostHits,patternHits};}).sort((a,b)=>b.score-a.score);
    return{provider:scores[0]?.score?scores[0].name:"Desconocido",adapter:scores[0]?.score?scores[0]:null,evidence:scores.filter(x=>x.score>0)};
  }
  return{ADAPTERS,adapterForUrl,findUrl,detect,hostMatches};
})();
