/* RASTRO-PAYINT 0.10.0 · Motor PAYINT orientado a atribución de comercio y trazabilidad del pago. */
globalThis.RastroPayint = (() => {
  "use strict";

  const VERSION = "0.10.0";
  const MAX_TEXT = 12_000_000;
  const MAX_FINDINGS = 350;

  const PROVIDERS = [
    { name:"Stripe", hosts:["stripe.com"], patterns:[/\bcs_(?:test|live)_[A-Za-z0-9_-]{10,}/i,/\bplink_[A-Za-z0-9_-]+/i,/\bpk_(?:live|test)_[A-Za-z0-9_-]+/i,/\bacct_[A-Za-z0-9]+/i] },
    { name:"SumUp", hosts:["sumup.com"], patterns:[/\bcheckout_id\b/i,/\bpay_to_email\b/i] },
    { name:"PayPal", hosts:["paypal.com","paypal.me"], patterns:[/\bmerchant-id\b/i,/\bpaypal_merchant_id\b/i,/paypal\.com\/sdk\/js/i] },
    { name:"Revolut", hosts:["revolut.me","revolut.com"], patterns:[/\brevtag\b/i,/\brevolut[_-]pay\b/i] },
    { name:"Square", hosts:["square.link","square.site","squareup.com"], patterns:[/\bpayment[_-]link\b/i,/\blocation_id\b/i] },
    { name:"Mollie", hosts:["mollie.com"], patterns:[/\btr_[A-Za-z0-9]+\b/i] },
    { name:"Redsys", hosts:["redsys.es"], patterns:[/Ds_MerchantParameters/i,/Ds_SignatureVersion/i] },
    { name:"Adyen", hosts:["adyen.com"], patterns:[/\bpaymentMethodsResponse\b/i,/\bmerchantAccount\b/i] },
    { name:"Braintree", hosts:["braintreegateway.com","braintree-api.com","braintreepayments.com"], patterns:[/\bclientToken\b/i,/\bmerchantAccountId\b/i] },
    { name:"Checkout.com", hosts:["checkout.com"], patterns:[/\bcko-session-id\b/i,/\bpublicKey\b/i] },
    { name:"Lydia", hosts:["lydia.me"], patterns:[/\bpots\.lydia\b/i] },
    { name:"Klarna", hosts:["klarna.com","klarna.net"], patterns:[/\bklarna\b/i,/\bclient_token\b/i] },
    { name:"Paycomet", hosts:["paycomet.com"], patterns:[/\bpaycomet\b/i,/merchantCode/i] },
    { name:"Worldline / Ingenico", hosts:["worldline.com","ingenico.com","payment-services.ingenico.com"], patterns:[/\bworldline\b/i,/\bingenico\b/i] },
    { name:"Worldpay", hosts:["worldpay.com"], patterns:[/\bworldpay\b/i] },
    { name:"Amazon Pay", hosts:["amazonpay.com","payments-amazon.com"], patterns:[/\bamazon[ -]?pay\b/i,/merchantId/i] }
  ];

  const RULES = [
    { field:"business_name", label:"Nombre comercial", category:"identity", aliases:["business_name","merchant_name","seller_name","company_name","display_name","merchant_of_record_display_name","account_name","organization_name","merchant_display_name","store_name","business_display_name","merchant_display"] },
    { field:"legal_name", label:"Razón social / nombre legal", category:"identity", aliases:["legal_name","legal_business_name","company_legal_name","merchant_legal_name","business_legal_name"] },
    { field:"brand_name", label:"Marca / dominio comercial", category:"identity", aliases:["brand_name","brand","merchant_brand","store_domain","shop_domain"] },
    { field:"business_url", label:"Web comercial", category:"identity", type:"url", aliases:["business_url","merchant_url","website","website_url","business_website","store_url","business_url_text","merchant_website"] },
    { field:"source_referrer", label:"Web de origen / referer", category:"identity", type:"url", aliases:["referrer","referer"] },
    { field:"return_url", label:"URL de retorno", category:"identity", type:"url", aliases:["return_url","success_url","cancel_url","redirect_url","redirect_uri","callback_url","returnurl"] },
    { field:"support_url", label:"Web de soporte", category:"contact", type:"url", aliases:["support_url","customer_support_url","help_url"] },
    { field:"support_email", label:"Correo de soporte", category:"contact", type:"email", aliases:["support_email","merchant_email","pay_to_email","customer_support_email","business_email","supportemail"] },
    { field:"support_phone", label:"Teléfono de soporte", category:"contact", type:"phone", aliases:["support_phone","merchant_phone","customer_support_phone","business_phone","supportphone"] },
    { field:"privacy_policy_url", label:"Política de privacidad", category:"identity", type:"url", aliases:["privacy_policy_url","privacy_url"] },
    { field:"terms_of_service_url", label:"Términos del servicio", category:"identity", type:"url", aliases:["terms_of_service_url","terms_url","tos_url"] },
    { field:"business_logo", label:"Logotipo comercial", category:"identity", type:"url", aliases:["business_logo","logo_url","icon_url","business_logo_url"] },
    { field:"statement_descriptor", label:"Descriptor bancario", category:"identity", aliases:["statement_descriptor","statement_descriptor_suffix","descriptor","soft_descriptor","statement_descriptor_prefix"] },
    { field:"country", label:"País", category:"identity", aliases:["business_country","merchant_country","account_country","country","country_code"] },
    { field:"currency", label:"Moneda", category:"transaction", aliases:["currency","presentment_currency","ds_currency","ds_merchant_currency","currency_code"] },
    { field:"amount", label:"Importe", category:"transaction", type:"amount", aliases:["amount_total","total_amount","checkout_amount","unit_amount","amount","ds_amount","ds_merchant_amount","total","price"] },
    { field:"product", label:"Producto o descripción", category:"transaction", aliases:["product_name","item_name","product_description","order_description","ds_merchant_productdescription","item_description"] },
    { field:"cart_id", label:"ID carrito / checkout", category:"technical", aliases:["cart_id","cartid","checkout_cart_id"] },
    { field:"gateway_name", label:"Proveedor / pasarela observada", category:"technical", aliases:["gateway_name","payment_provider","payment_gateway","provider_name"] },
    { field:"checkout_session", label:"Sesión de checkout", category:"technical", aliases:["checkout_session_id","session_id","checkout_id","checkoutsessionid"] },
    { field:"payment_link", label:"Enlace o ID de pago", category:"technical", aliases:["payment_link","payment_link_id","paymentlinkid"] },
    { field:"account_id", label:"Identificador de cuenta o comercio", category:"technical", aliases:["account_id","merchant_id","stripe_account","connected_account","ds_merchant_merchantcode","ds_merchantcode","merchantaccountid","merchant_account_id","seller_payer_id","payer_id"] },
    { field:"paypal_client_id", label:"PayPal client-id", category:"technical", aliases:["client_id"] },
    { field:"public_key", label:"Clave pública / identificador SDK", category:"technical", aliases:["publishable_key","public_key","publickey","api_key","stripe_key"] },
    { field:"location_id", label:"Identificador de ubicación", category:"technical", aliases:["location_id","locationid"] },
    { field:"order_id", label:"ID / referencia de pedido", category:"technical", aliases:["order_id","order","ds_order","ds_merchant_order","reference","merchant_reference","order_reference","merchant_order_id"] },
    { field:"payment_id", label:"ID de pago / transacción", category:"technical", aliases:["payment_id","paymentid","transaction_id","transactionid","payment_intent","payment_intent_id","charge_id","processor_reference","psp_reference","transaction_reference"] },
    { field:"terminal_id", label:"Terminal", category:"technical", aliases:["terminal","terminal_id","ds_terminal","ds_merchant_terminal"] },
    { field:"network_endpoint", label:"Endpoint de pago observado", category:"technical", type:"url", aliases:["network_url"] }
  ];

  const CATEGORY_LABELS = {
    identity:"Identidad comercial",
    contact:"Contacto",
    transaction:"Operación",
    technical:"Datos técnicos",
    candidate:"Otros candidatos"
  };

  const cleanText = value => String(value ?? "")
    .replace(/\\u002F/gi,"/")
    .replace(/\\\//g,"/")
    .replace(/&amp;/gi,"&")
    .replace(/&quot;/gi,'"')
    .trim();

  const normalizeKey = key => String(key).replace(/[-\s]/g,"_").toLowerCase();
  const hostnameFrom = value => { try { return new URL(cleanText(value)).hostname.toLowerCase(); } catch { return ""; } };
  const hostMatches = (host,domain) => host === domain || host.endsWith(`.${domain}`);
  const IDENTITY_NOISE_HOSTS=["accounts.google.com","login.microsoftonline.com","appleid.apple.com","facebook.com","www.facebook.com","auth0.com","okta.com"];
  const TRACKING_PARAM=/^(?:_ga|_gl|_gcl|gclid|fbclid|msclkid|dclid|yclid|mc_[^=]+|utm_[^=]+|ref_|source|medium|campaign|campaign_id|adgroup|ad_id|click_id)$/i;
  const isIdentityNoiseHost=value=>{const host=hostnameFrom(value);return IDENTITY_NOISE_HOSTS.some(domain=>hostMatches(host,domain));};
  function compactUrl(value){
    try{
      const url=new URL(cleanText(value));
      for(const key of [...url.searchParams.keys()]) if(TRACKING_PARAM.test(key)) url.searchParams.delete(key);
      url.hash="";
      return url.href;
    }catch{return cleanText(value);}
  }

  function detectProvider(text,sourceUrl="") {
    if(globalThis.RastroPaymentAdapters) return globalThis.RastroPaymentAdapters.detect(text,sourceUrl);
    const sample=`${sourceUrl}\n${String(text).slice(0,3_000_000)}`;
    const hosts=[sourceUrl,...(sample.match(/https?:\/\/[^\s"'<>]+/gi)||[])].map(hostnameFrom).filter(Boolean);
    const scores=PROVIDERS.map(provider=>{
      const hostHits=hosts.filter(host=>provider.hosts.some(domain=>hostMatches(host,domain))).length;
      const patternHits=provider.patterns.filter(pattern=>pattern.test(sample)).length;
      return {name:provider.name,score:Math.min(hostHits,4)*3+patternHits*2,hostHits,patternHits};
    }).sort((a,b)=>b.score-a.score);
    return {provider:scores[0]?.score>0?scores[0].name:"Desconocido",evidence:scores.filter(item=>item.score>0)};
  }

  function parseJsonCandidates(text) {
    const objects=[];
    try { objects.push({value:JSON.parse(text.trim()),source:"JSON aportado"}); } catch {}
    const blocks=text.match(/<script[^>]*type=["']application\/(?:ld\+)?json["'][^>]*>[\s\S]*?<\/script>/gi)||[];
    blocks.slice(0,100).forEach((block,index)=>{
      const body=block.replace(/^.*?>/s,"").replace(/<\/script>$/i,"");
      try { objects.push({value:JSON.parse(body),source:`JSON incrustado ${index+1}`}); } catch {}
    });
    return objects;
  }

  function decodeBase64(value) {
    try {
      const binary=atob(String(value).replace(/\s/g,""));
      return new TextDecoder().decode(Uint8Array.from(binary,char=>char.charCodeAt(0)));
    } catch { return ""; }
  }

  function luhn(value) {
    const digits=String(value).replace(/\D/g,"");
    if(digits.length<13||digits.length>19) return false;
    let sum=0, alt=false;
    for(let i=digits.length-1;i>=0;i--){
      let n=Number(digits[i]);
      if(alt){n*=2;if(n>9)n-=9;}
      sum+=n;alt=!alt;
    }
    return sum%10===0;
  }

  function sanitizeSensitiveText(value) {
    let text=cleanText(value);
    if(!text) return "";
    text=text
      .replace(/(["']?(?:card_number|cardnumber|number|pan|cvc|cvv|security_code|expiry|exp_month|exp_year|password|authorization|client_secret|payment_method|paymentmethod|source|token)["']?\s*[:=]\s*)["']?([^,"'&\s}\]]+)["']?/ig,"$1[REDACTADO]")
      .replace(/([?&](?:card_number|cardnumber|number|pan|cvc|cvv|security_code|expiry|exp_month|exp_year|password|authorization|client_secret|payment_method|source|token)=)[^&\s]*/ig,"$1[REDACTADO]")
      .replace(/(["']?(?:receipt_email|customer_email|billing_email|shipping_email|payer_email)["']?\s*[:=]\s*)["']?([^,"'&\s}\]]+)["']?/ig,"$1[REDACTADO]");
    text=text.replace(/\b(?:\d[ -]*?){13,19}\b/g,match=>luhn(match)?"[PAN_REDACTADO]":match);
    return text;
  }

  function sanitizeQueryItem(name,value) {
    if(/(card|cvc|cvv|security|password|secret|token|payment_method|source|email|name|address|phone)/i.test(String(name)) && !/(merchant|business|support|seller)/i.test(String(name))) return "[REDACTADO]";
    return sanitizeSensitiveText(value).slice(0,5000);
  }

  function harvestHar(object) {
    const entries=object?.log?.entries;
    if(!Array.isArray(entries)) return {text:"",count:0,relevant:0,redactions:0};
    const parts=[];
    let relevant=0, redactions=0;
    entries.slice(0,5000).forEach((entry,index)=>{
      const requestUrl=cleanText(entry?.request?.url), host=hostnameFrom(requestUrl);
      const isProvider=PROVIDERS.some(provider=>provider.hosts.some(domain=>hostMatches(host,domain)));
      if(isProvider) relevant++;
      parts.push(`HAR_ENTRY_${index}_URL=${requestUrl}`);
      (entry?.request?.queryString||[]).slice(0,200).forEach(item=>{
        const safe=sanitizeQueryItem(item.name,item.value);
        if(safe!==String(item.value)) redactions++;
        parts.push(`${item.name}=${safe}`);
      });
      if(entry?.request?.postData?.text && isProvider){
        const safe=sanitizeSensitiveText(entry.request.postData.text);
        if(safe!==cleanText(entry.request.postData.text)) redactions++;
        parts.push(safe);
      }
      const content=entry?.response?.content;
      if(content?.text && isProvider){
        const raw=content.encoding==="base64"?decodeBase64(content.text):cleanText(content.text);
        const safe=sanitizeSensitiveText(raw);
        if(safe!==raw) redactions++;
        parts.push(safe);
      }
      (entry?.response?.headers||[])
        .filter(header=>/^(location|content-type)$/i.test(header.name))
        .forEach(header=>parts.push(`${header.name}:${sanitizeSensitiveText(header.value)}`));
    });
    return {text:parts.join("\n").slice(0,MAX_TEXT),count:Math.min(entries.length,5000),relevant,redactions};
  }

  function flatten(value,source,path="$",out=[],seen=new WeakSet()) {
    if(value===null||value===undefined||out.length>120_000) return out;
    if(typeof value==="object") {
      if(seen.has(value)) return out;
      seen.add(value);
      const entries=Array.isArray(value)?value.slice(0,5000).map((item,index)=>[index,item]):Object.entries(value).slice(0,14000);
      entries.forEach(([key,item])=>flatten(item,source,Array.isArray(value)?`${path}[${key}]`:`${path}.${key}`,out,seen));
    } else if(["string","number","boolean"].includes(typeof value)) {
      const rawKey=path.split(/[.\[]/).pop().replace(/\]$/,"");
      const key=normalizeKey(rawKey);
      if(/(password|card_number|cardnumber|cvc|cvv|client_secret|payment_method|paymentmethod|authorization)/i.test(key)) return out;
      out.push({key,path,value:sanitizeSensitiveText(value).slice(0,5000),source});
    }
    return out;
  }

  function regexValues(text,alias) {
    const escaped=alias.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
    return [...text.matchAll(new RegExp(`["']?${escaped}["']?\\s*[:=]\\s*["']([^"'\\n\\r]{1,700})["']`,"ig"))]
      .slice(0,50)
      .map(match=>sanitizeSensitiveText(match[1]));
  }

  function normalizeValue(rule,value) {
    let normalized=cleanText(value);
    if(rule.type==="email") normalized=normalized.toLowerCase().replace(/^mailto:/i,"");
    if(rule.type==="phone") normalized=normalized.replace(/^tel:/i,"").replace(/[^\d+(). -]/g,"").trim();
    if(rule.type==="url") {
      if(/^www\./i.test(normalized)) normalized=`https://${normalized}`;
      try {
        const url=new URL(normalized);
        ["email","name","phone","address","client_secret","token","payment_method","customer_email","billing_email","shipping_email","payer_email"].forEach(key=>{if(url.searchParams.has(key))url.searchParams.set(key,"[REDACTADO]");});
        for(const key of [...url.searchParams.keys()]) if(TRACKING_PARAM.test(key)) url.searchParams.delete(key);
        url.hash="";
        normalized=url.href;
      } catch {}
    }
    if(rule.field==="currency") normalized=({"978":"EUR","840":"USD","826":"GBP","392":"JPY","756":"CHF","124":"CAD","036":"AUD"}[normalized]||normalized.toUpperCase());
    return normalized;
  }

  function isValid(rule,value) {
    if(!value||value.length>1200||/^(?:null|undefined|false|true|none|unknown|\[REDACTADO\])$/i.test(value)) return false;
    if(rule.type==="email"&&!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value)) return false;
    if(rule.type==="phone"&&value.replace(/\D/g,"").length<7) return false;
    if(rule.type==="url"&&!/^https?:\/\/[^\s]+$/i.test(value)) return false;
    if(rule.type==="amount"&&!/^-?\d+(?:[.,]\d+)?$/.test(value)) return false;
    return true;
  }

  const makeFinding=(rule,value,source,path,confidence="direct")=>({
    field:rule.field,label:rule.label,category:rule.category,value:normalizeValue(rule,value),source,path:path||null,confidence
  });

  function addDerivedPatterns(text,results) {
    const byField=field=>RULES.find(item=>item.field===field);
    const add=(field,value,source,confidence="direct")=>{
      const rule=byField(field), normalized=normalizeValue(rule,value);
      if(isValid(rule,normalized)) results.push(makeFinding(rule,normalized,source,null,confidence));
    };

    (text.match(/\bcs_(?:test|live)_[A-Za-z0-9_-]{10,}\b/g)||[]).slice(0,50).forEach(value=>add("checkout_session",value,"Patrón de sesión Stripe"));
    (text.match(/\bplink_[A-Za-z0-9_-]+\b/g)||[]).slice(0,50).forEach(value=>add("payment_link",value,"Patrón de Payment Link Stripe"));
    (text.match(/\bacct_[A-Za-z0-9]+\b/g)||[]).slice(0,50).forEach(value=>add("account_id",value,"Patrón de cuenta Stripe"));
    (text.match(/\bpi_[A-Za-z0-9_-]{8,}\b/g)||[]).slice(0,50).forEach(value=>add("payment_id",value,"Payment Intent Stripe visible"));
    (text.match(/\bch_[A-Za-z0-9_-]{8,}\b/g)||[]).slice(0,50).forEach(value=>add("payment_id",value,"Charge Stripe visible"));
    (text.match(/\bpk_(?:live|test)_[A-Za-z0-9_-]+\b/g)||[]).slice(0,50).forEach(value=>add("public_key",value,"Clave publicable Stripe visible"));

    const urls=text.match(/https?:\/\/[^\s"'<>]+/gi)||[];
    const uuidRx=/\b[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\b/i;
    for(const raw of urls.slice(0,5000)) {
      let url; try { url=new URL(raw); } catch { continue; }
      const cartParam=url.searchParams.get("cartId")||url.searchParams.get("cart_id")||url.searchParams.get("checkout_id");
      if(cartParam) add("cart_id",cartParam,"Parámetro URL de checkout");
      const brandParam=url.searchParams.get("brand_name")||url.searchParams.get("merchant_brand");
      if(brandParam) add("brand_name",brandParam,"Marca anunciada por endpoint de checkout");
      ["payment_id","payment_intent","payment_intent_id","transaction_id","psp_reference"].forEach(key=>{const v=url.searchParams.get(key);if(v)add("payment_id",v,`Parámetro URL · ${key}`);});
      ["order_id","order","merchant_reference","reference"].forEach(key=>{const v=url.searchParams.get(key);if(v)add("order_id",v,`Parámetro URL · ${key}`);});
      const pathCart=url.pathname.match(/\/(?:pay|cart|checkout)\/([0-9a-f-]{30,40})(?:\/|$)/i)?.[1];
      if(pathCart&&uuidRx.test(pathCart)) add("cart_id",pathCart,"Ruta de checkout / carrito");
      const directProvider=url.pathname.match(/\/direct-payment\/provider\/([^/?#]+)/i)?.[1];
      if(directProvider) add("gateway_name",directProvider.replace(/[_-]+/g," "),"Proveedor anunciado por endpoint de checkout");
      if(hostMatches(url.hostname.toLowerCase(),"paypal.com") && /\/sdk\/js/i.test(url.pathname)) {
        const merchant=url.searchParams.get("merchant-id");
        const client=url.searchParams.get("client-id");
        if(merchant && merchant!=="*" && merchant!=="undefined") add("account_id",merchant,"PayPal JS SDK · merchant-id");
        if(client && !/^test$/i.test(client)) add("paypal_client_id",client,"PayPal JS SDK · client-id");
      }
      ["merchant-id","merchant_id","seller_payer_id"].forEach(key=>{const v=url.searchParams.get(key);if(v)add("account_id",v,`Parámetro URL · ${key}`);});
      ["location_id","location-id"].forEach(key=>{const v=url.searchParams.get(key);if(v)add("location_id",v,`Parámetro URL · ${key}`);});
    }
  }

  function extractFindings(text,records) {
    const flat=records.flatMap(record=>flatten(record.value,record.source));
    const results=[];
    RULES.forEach(rule=>rule.aliases.forEach(alias=>{
      flat.filter(item=>item.key===alias).forEach(item=>{
        const value=normalizeValue(rule,item.value);
        if(isValid(rule,value)) results.push(makeFinding(rule,value,item.source,item.path));
      });
      regexValues(text,alias).forEach(value=>{
        const normalized=normalizeValue(rule,value);
        if(isValid(rule,normalized)) results.push(makeFinding(rule,normalized,`Texto etiquetado: ${alias}`,null));
      });
    }));

    const productRule=RULES.find(item=>item.field==="product");
    flat.filter(item=>item.key==="name"&&/(?:line_items|items|products)(?:\[|\.)/i.test(item.path)).forEach(item=>{
      const value=normalizeValue(productRule,item.value);
      if(isValid(productRule,value)) results.push(makeFinding(productRule,value,item.source,item.path));
    });

    const badProduct=/^(?:viewport|robots|cardnumber(?:[-_].*)?|card_number(?:[-_].*)?|expiry(?:[-_].*)?|expiration(?:[-_].*)?|cvc(?:[-_].*)?|cvv(?:[-_].*)?|connector(?:[-_].*)?|checkout[-_ ]?risk|iframe|input|form|button|submit|payment|checkout)$/i;
    for(let i=results.length-1;i>=0;i--) if(results[i].field==="product"&&badProduct.test(results[i].value)) results.splice(i,1);

    addDerivedPatterns(text,results);

    // Los correos visibles NO se consideran candidatos por defecto. En un checkout pueden pertenecer
    // al comprador autenticado. Sólo se conservan cuando el contexto inmediato apunta al comercio.
    const genericText=records.filter(record=>!/HAR/i.test(record.source)&&!Array.isArray(record.value?.log?.entries)).map(record=>{
      try{return typeof record.value==="string"?record.value:JSON.stringify(record.value);}catch{return "";}
    }).join("\n");
    const sellerCue=/(?:support|soporte|contact(?:o| us)?|merchant|seller|vendedor|business|empresa|comercio|atenci[oó]n al cliente|customer service|help|ayuda|legal|privacy|privacidad|terms|t[eé]rminos)/i;
    const buyerCue=/(?:buyer|comprador|customer_email|customer\b|billing|facturaci[oó]n|shipping|env[ií]o|payer|receipt|recibo|your email|tu correo|correo electr[oó]nico|email address|account|cuenta|login|sign[ -]?in|ses[ií]on|usuario|user|profile|perfil)/i;
    const emailRx=/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/ig;
    let emailMatch;
    while((emailMatch=emailRx.exec(genericText))){
      const value=emailMatch[0].toLowerCase();
      if(/(?:example\.(?:com|test)|noreply|no-reply)/i.test(value)) continue;
      const start=Math.max(0,emailMatch.index-180),end=Math.min(genericText.length,emailRx.lastIndex+180);
      const context=genericText.slice(start,end);
      const seller=sellerCue.test(context), buyer=buyerCue.test(context);
      if(!seller||buyer) continue;
      results.push({field:"email_candidate",label:"Correo comercial contextual",category:"candidate",value,source:"Contexto comercial visible",path:null,confidence:"candidate"});
      if(results.length>=MAX_FINDINGS) break;
    }

    const unique=new Map();
    results.forEach(item=>{
      const key=`${item.field}|${item.value.toLowerCase()}`;
      const previous=unique.get(key);
      if(!previous||(previous.confidence==="candidate"&&item.confidence==="direct")||(!previous.path&&item.path)) unique.set(key,item);
    });
    return [...unique.values()].slice(0,MAX_FINDINGS);
  }

  function decodeStripeFragments(text) {
    const outputs=[];
    (text.match(/https?:\/\/[^\s"'<>]+/gi)||[]).slice(0,150).forEach(url=>{
      const fragment=(()=>{try{return new URL(url).hash.slice(1)}catch{return ""}})();
      if(!fragment) return;
      let raw=fragment; try { raw=decodeURIComponent(raw); } catch {}
      [raw,raw.replace(/-/g,"+").replace(/_/g,"/")].forEach(candidate=>{
        try {
          const padded=candidate+"=".repeat((4-candidate.length%4)%4);
          const bytes=Uint8Array.from(atob(padded),char=>char.charCodeAt(0));
          [bytes,bytes.map(byte=>byte^5)].forEach(variant=>{
            const decoded=sanitizeSensitiveText(new TextDecoder().decode(variant));
            if(/pk_(?:test|live)_|[\[{][\s\S]*[\]}]/.test(decoded)) outputs.push(decoded);
          });
        } catch {}
      });
    });
    return [...new Set(outputs)].slice(0,20);
  }

  function sessionMode(text) {
    if(/\b(?:cs|pk|plink)_live_/i.test(text)) return "live";
    if(/\b(?:cs|pk|plink)_test_/i.test(text)) return "test";
    return "unknown";
  }

  function formatAmounts(findings) {
    const currency=findings.find(item=>item.field==="currency")?.value||"";
    findings.filter(item=>item.field==="amount").forEach(item=>{
      const numeric=Number(item.value.replace(",","."));
      if(!Number.isFinite(numeric)) return;
      item.displayValue=Number.isInteger(numeric)&&currency
        ?new Intl.NumberFormat("es-ES",{style:"currency",currency}).format(numeric/100)
        :`${item.value}${currency?` ${currency}`:""}`;
      item.note=Number.isInteger(numeric)&&currency?"Interpretado como unidad monetaria mínima":null;
    });
  }

  function classifyInfrastructure(networkEntries,detectedEvidence=[],findings=[]) {
    const items=[];
    const normalizeRole=(name,role,evidence="")=>{
      const hay=`${name} ${evidence}`.toLowerCase();
      if(/risk\.checkout\.com|fpjs\.checkout\.com|riskjsstandalone/.test(hay)) return "risk";
      if(/nord[ _-]?payments/.test(hay)) return "orchestrator";
      if(/coingate|klarna|amazon pay/.test(hay)) return "alternative-method";
      return role||"observed";
    };
    const add=(name,role,evidence)=>{
      if(!name)return;
      role=normalizeRole(name,role,evidence);
      const key=`${name}|${role}`;
      let item=items.find(x=>x.key===key);
      if(!item){item={key,name,role,evidence:[],hits:0};items.push(item);}
      item.hits++;
      if(evidence&&!item.evidence.includes(evidence)&&item.evidence.length<6)item.evidence.push(compactUrl(evidence));
    };
    for(const entry of networkEntries){
      const adapter=globalThis.RastroPaymentAdapters?.ADAPTERS?.find(a=>a.name===entry.provider)||globalThis.RastroPaymentAdapters?.adapterForUrl?.(entry.network_url);
      if(adapter)add(adapter.name,entry.role||adapter.role||"observed",entry.network_url);
      else if(entry.provider&&entry.provider!=="Posible checkout/pago")add(entry.provider,entry.role||"observed",entry.network_url);
    }
    for(const hit of detectedEvidence||[]) if(hit?.name) add(hit.name,(hit.hostHits||0)>0?(hit.role||"observed"):"observed",`DOM/patrones: ${hit.hostHits||0} host · ${hit.patternHits||0} patrón`);
    for(const item of findings.filter(x=>x.field==="gateway_name")){
      const value=item.value.toLowerCase();
      if(/braintree/.test(value)) add("Braintree", "alternative-method", `Gateway anunciado: ${item.value}`);
      if(/paypal/.test(value)) add("PayPal", "alternative-method", `Gateway anunciado: ${item.value}`);
      if(/nord/.test(value)) add("Nord Payments", "orchestrator", `Gateway anunciado: ${item.value}`);
      if(/coingate/.test(value)) add("CoinGate", "alternative-method", `Gateway anunciado: ${item.value}`);
      if(/stripe/.test(value)) add("Stripe", "alternative-method", `Gateway anunciado: ${item.value}`);
      if(/sumup/.test(value)) add("SumUp", "alternative-method", `Gateway anunciado: ${item.value}`);
    }
    const roleLabel={processor:"Procesador/pasarela",orchestrator:"Orquestador/capa de pago","processor-or-risk":"Procesador o servicio de riesgo",risk:"Riesgo/antifraude","alternative-method":"Método/integración disponible",observed:"Infraestructura observada"};
    const roleWeight={processor:5,orchestrator:4,"processor-or-risk":3,"alternative-method":2,risk:1,observed:0};
    return items.sort((a,b)=>(roleWeight[b.role]||0)-(roleWeight[a.role]||0)||b.hits-a.hits).map(({key,...x})=>({...x,roleLabel:roleLabel[x.role]||x.role}));
  }

  function commercialContext(findings,sourceUrl,networkEntries=[]){
    const first=field=>findings.find(item=>item.field===field)?.value||null;
    const brand=first("brand_name");
    const explicit=first("business_url");
    const referrer=first("source_referrer");
    let commercialDomain=null,businessUrl=explicit||null;
    if(brand&&/^(?:[a-z0-9-]+\.)+[a-z]{2,}$/i.test(brand)){
      commercialDomain=brand.toLowerCase();
      if(!businessUrl)businessUrl=`https://${commercialDomain}/`;
    }
    if(!commercialDomain&&businessUrl)commercialDomain=hostnameFrom(businessUrl)||null;
    if(!businessUrl&&referrer&&!isIdentityNoiseHost(referrer)){
      businessUrl=compactUrl(referrer);commercialDomain=hostnameFrom(businessUrl)||null;
    }
    const checkoutDomain=hostnameFrom(sourceUrl)||null;
    const paymentDomains=[...new Set(networkEntries.map(x=>hostnameFrom(x.network_url)).filter(Boolean).filter(host=>host!==checkoutDomain))];
    return{brand,businessUrl,commercialDomain,checkoutDomain,paymentDomains};
  }

  function buildAttributionPivots(identity,transaction,payment){
    const pivots=[];
    const add=(type,value,priority,reason,provider=null)=>{if(value&&!pivots.some(x=>x.type===type&&x.value===value))pivots.push({type,value,priority,reason,provider});};
    identity.merchantIds.forEach(v=>add("merchant_account_id",v,100,"Identificador directo de cuenta/comercio ante el proveedor de pagos",payment.primary));
    transaction.paymentIds.forEach(v=>add("payment_transaction_id",v,98,"Permite localizar una operación concreta ante el PSP/procesador",payment.primary));
    transaction.orderIds.forEach(v=>add("order_reference",v,95,"Referencia de pedido útil para correlación y requerimientos",payment.primary));
    transaction.checkoutSessions.forEach(v=>add("checkout_session",v,93,"Sesión técnica de checkout asociada al flujo observado",payment.primary));
    transaction.cartIds.forEach(v=>add("cart_checkout_id",v,90,"Identificador estable del carrito/checkout para correlación",payment.primary));
    if(identity.statementDescriptor)add("statement_descriptor",identity.statementDescriptor,88,"Descriptor que puede vincular cargos bancarios con el comercio",payment.primary);
    if(identity.legalName)add("legal_name",identity.legalName,86,"Nombre legal declarado por la pasarela o el comercio",payment.primary);
    if(identity.businessName)add("business_name",identity.businessName,82,"Nombre comercial expuesto en el checkout",payment.primary);
    if(identity.commercialDomain)add("commercial_domain",identity.commercialDomain,80,"Dominio comercial vinculado al checkout",null);
    if(identity.supportEmail)add("support_email",identity.supportEmail,72,"Contacto comercial reutilizable como pivote OSINT",null);
    if(identity.supportPhone)add("support_phone",identity.supportPhone,70,"Contacto comercial reutilizable como pivote OSINT",null);
    if(identity.country)add("country",identity.country,55,"Jurisdicción declarada o expuesta por el flujo",null);
    return pivots.sort((a,b)=>b.priority-a.priority).slice(0,12);
  }

  function buildRequestTargets(infrastructure,pivots){
    const ids=pivots.filter(x=>x.priority>=90).map(x=>({type:x.type,value:x.value}));
    return infrastructure.filter(x=>["processor","orchestrator","processor-or-risk"].includes(x.role)).slice(0,6).map(x=>({provider:x.name,role:x.role,roleLabel:x.roleLabel,identifiers:ids.slice(0,6),note:"Proveedor técnicamente observado; la titularidad o condición de receptor del pago requiere corroboración."}));
  }

  function buildSummary(findings,provider,sourceUrl,infrastructure=[],networkEntries=[]) {
    const first=field=>findings.find(item=>item.field===field)?.value||null;
    const all=field=>[...new Set(findings.filter(item=>item.field===field).map(item=>item.value))];
    const context=commercialContext(findings,sourceUrl,networkEntries);
    const identity={
      businessName:first("business_name"),legalName:first("legal_name"),brand:context.brand,businessUrl:context.businessUrl,commercialDomain:context.commercialDomain,checkoutDomain:context.checkoutDomain,paymentDomains:context.paymentDomains,
      supportEmail:first("support_email"),supportPhone:first("support_phone"),statementDescriptor:first("statement_descriptor"),country:first("country"),merchantIds:all("account_id"),publicKeys:all("public_key"),returnUrls:all("return_url")
    };
    const amountFinding=findings.find(item=>item.field==="amount");
    const transaction={amount:amountFinding?.value||null,amountDisplay:amountFinding?.displayValue||null,currency:first("currency"),product:first("product"),orderId:first("order_id"),orderIds:all("order_id"),paymentIds:all("payment_id"),checkoutSessions:all("checkout_session"),cartIds:all("cart_id")};
    const providerInfra=infrastructure.find(x=>x.name===provider&&["processor","orchestrator"].includes(x.role));
    const strongInfra=providerInfra||infrastructure.find(x=>["processor","orchestrator"].includes(x.role))||infrastructure[0];
    const payment={primary:strongInfra?.name||provider,detectedProvider:provider,gateways:all("gateway_name"),infrastructure};
    const pivots=buildAttributionPivots(identity,transaction,payment);
    const requestTargets=buildRequestTargets(infrastructure,pivots);
    const attributable=pivots.filter(x=>x.priority>=80).length;
    const beneficiaryStatus=identity.merchantIds.length||transaction.paymentIds.length?"identificadores de atribución expuestos":"beneficiario no expuesto directamente";
    return{provider,sourceUrl:sourceUrl||null,identity,transaction,payment,pivots,requestTargets,beneficiaryStatus,attributionCompleteness:attributable>=5?"alta":attributable>=3?"media":attributable>=1?"baja":"mínima",note:"La herramienta identifica pivotes técnicos y comerciales; no infiere por sí sola quién es el beneficiario final ni el titular de una cuenta de liquidación."};
  }

  async function sha256(text) {
    const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(text));
    return [...new Uint8Array(digest)].map(byte=>byte.toString(16).padStart(2,"0")).join("");
  }

  async function analyze(input,meta={}) {
    const original=typeof input==="string"?input:JSON.stringify(input);
    if(!original.trim()) throw new Error("No hay contenido para analizar.");
    if(original.length>MAX_TEXT) throw new Error("El contenido supera el límite de análisis de 12 MB.");

    const records=[];
    if(typeof input==="object"&&input) records.push({value:input,source:"Objeto aportado / captura saneada"});
    records.push(...parseJsonCandidates(original));

    let analysisText=sanitizeSensitiveText(original), har={count:0,relevant:0,redactions:0};
    const networkEntriesRaw=typeof input==="object"&&Array.isArray(input?.networkEvidence)?input.networkEvidence:[];
    const deepEvidence=typeof input==="object"&&Array.isArray(input?.deepEvidence)?input.deepEvidence:[];
    if(deepEvidence.length){
      records.push({value:deepEvidence.map(x=>x.data||{}),source:"Respuestas estructuradas saneadas del checkout"});
      analysisText+=`\n${sanitizeSensitiveText(JSON.stringify(deepEvidence.map(x=>({kind:x.kind,url:x.url,data:x.data}))))}`;
    }
    const endpointCore=/(?:available-gateways|direct-payment|valid-payment-method|payment|payments|checkout|merchant|order|cart\/[^/]+\/(?:session|brand|auth)|iframe-card|3ds|risk\.checkout\.com|fpjs\.checkout\.com)/i;
    const networkEntries=networkEntriesRaw.filter(entry=>{
      const type=String(entry.type||"");
      const url=String(entry.network_url||"");
      return Number(entry.relevance||0)>=9||["xmlhttprequest","sub_frame","websocket"].includes(type)||endpointCore.test(url);
    }).slice(0,40);
    if(networkEntries.length){
      const networkText=networkEntries.map((entry,index)=>`NETWORK_${index}_URL=${sanitizeSensitiveText(entry.network_url||"")}\nNETWORK_${index}_PROVIDER=${sanitizeSensitiveText(entry.provider||"")}\nNETWORK_${index}_METHOD=${sanitizeSensitiveText(entry.method||"")}\nNETWORK_${index}_TYPE=${sanitizeSensitiveText(entry.type||"")}\nNETWORK_${index}_INITIATOR=${sanitizeSensitiveText(entry.initiator||"")}\nNETWORK_${index}_REDIRECT=${sanitizeSensitiveText(entry.redirectUrl||"")}`).join("\n");
      analysisText+=`\n${networkText}`;
      records.push({value:networkEntries,source:"Observador de red saneado"});
    }
    records.forEach(record=>{
      const harvested=harvestHar(record.value);
      if(harvested.count){
        har.count+=harvested.count;
        har.relevant+=harvested.relevant;
        har.redactions+=harvested.redactions;
        analysisText+=`\n${harvested.text}`;
        records.push({value:harvested.text,source:"HAR saneado"});
      }
    });

    const decoded=decodeStripeFragments(analysisText);
    decoded.forEach((value,index)=>{
      analysisText+=`\n${value}`;
      try { records.push({value:JSON.parse(value),source:`Fragmento Stripe decodificado ${index+1}`}); } catch {}
    });

    const detected=detectProvider(analysisText,meta.url||"");
    const findings=extractFindings(analysisText,records);
    formatAmounts(findings);

    const direct=findings.filter(item=>item.confidence==="direct").length;
    const categories=Object.fromEntries(Object.keys(CATEGORY_LABELS).map(category=>[category,findings.filter(item=>item.category===category).length]));
    const fieldWeight={account_id:24,payment_id:22,order_id:18,checkout_session:16,cart_id:14,statement_descriptor:16,legal_name:15,business_name:12,brand_name:10,business_url:10,support_email:8,support_phone:7,country:4};
    const weighted=[...new Set(findings.map(x=>`${x.field}|${x.value}`))].reduce((sum,key)=>{const field=key.split("|")[0];return sum+(fieldWeight[field]||0);},0);
    const score=Math.min(100,weighted);
    const warnings=[
      "La ausencia de un campo no demuestra que el comerciante carezca de él.",
      "Los candidatos requieren corroboración independiente.",
      "Una coincidencia técnica no atribuye por sí sola identidad ni responsabilidad.",
      "RASTRO-PAYINT no debe utilizarse para introducir, capturar ni conservar datos de tarjeta del comprador.",
      "El hash corresponde exactamente al contenido original aportado, antes de su interpretación."
    ];
    if(har.redactions) warnings.unshift(`Minimización aplicada al HAR: ${har.redactions} bloque(s) potencialmente sensibles fueron saneados.`);
    if(meta.resolutionError) warnings.unshift(`Adaptador no completado: ${meta.resolutionError}`);
    if(typeof input==="object"&&input?.providerResolution?.activeActionPerformed) warnings.unshift("SumUp: se ejecutó una consulta activa controlada. Puede haber quedado registrada una tentativa fallida en el checkout, sin implicar un cargo.");
    if(typeof input==="object"&&input?.providerResolution?.resolutionType==="stripe-observed-init") warnings.unshift("Stripe: la inicialización estructurada se consultó con la sesión y clave publicable ya observadas; sólo se conservaron campos incluidos en la lista blanca de atribución y operación.");
    if(deepEvidence.length) warnings.unshift(`Observador profundo: ${deepEvidence.length} respuesta(s) estructurada(s) saneada(s) incorporada(s). Los cuerpos completos no se almacenaron.`);
    if(networkEntriesRaw.length) warnings.unshift(`Observador de red: ${networkEntries.length} evidencia(s) prioritaria(s) incorporadas de ${networkEntriesRaw.length} solicitud(es) relacionadas con pago/checkout. No se capturaron cuerpos POST, cookies ni cabeceras.`);

    const resolvedProvider=typeof input==="object"&&input?.providerResolution?.provider;
    const networkProviderHint=networkEntries.map(item=>item.provider).find(value=>value&&value!=="Posible checkout/pago")||null;
    const provider=resolvedProvider||(detected.provider!=="Desconocido"?detected.provider:networkProviderHint)||"Desconocido";
    const infrastructure=classifyInfrastructure(networkEntries,detected.evidence,findings);
    const summary=buildSummary(findings,provider,meta.url||null,infrastructure,networkEntries);
    const reportProvider=resolvedProvider||summary.payment?.primary||provider;

    return {
      tool:"RASTRO-PAYINT",
      version:VERSION,
      mode:(typeof input==="object"&&input?.providerResolution?.activeActionPerformed)?"controlled-active-resolution":(meta.providerResolved?"controlled-provider-resolution":"passive-local"),
      provider:reportProvider,
      providerEvidence:detected.evidence,
      resolutionType:meta.resolutionType||null,
      sessionMode:sessionMode(analysisText),
      capturedAt:meta.capturedAt||new Date().toISOString(),
      sourceUrl:meta.url||null,
      title:meta.title||null,
      inputType:meta.captureType||"manual",
      fileName:meta.fileName||null,
      summary,
      evidence:{
        sha256:await sha256(original),
        originalCharacters:original.length,
        harEntries:har.count,
        relevantHarEntries:har.relevant,
        harSensitiveRedactions:har.redactions,
        decodedFragments:decoded.length,
        providerResolved:Boolean(meta.providerResolved),
        networkRequests:networkEntries.length,
        networkRequestsObserved:networkEntriesRaw.length,
        deepResponses:deepEvidence.length,
        networkProviders:[...new Set(networkEntries.map(item=>item.provider).filter(Boolean))],
        infrastructure
      },
      stats:{fields:findings.length,direct,candidates:findings.length-direct,score,categories},
      categoryLabels:CATEGORY_LABELS,
      findings,
      warnings
    };
  }

  return {VERSION,analyze,detectProvider};
})();
