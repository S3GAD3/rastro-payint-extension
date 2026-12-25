importScripts("adapters.js");

const NETWORK_KEY_PREFIX="rastro-payint-network:";
const DEEP_KEY_PREFIX="rastro-payint-deep:";
const DEEP_MAX_ITEMS=24;
const NETWORK_MAX_AGE=30*60*1000;
const NETWORK_MAX_ITEMS=180;
const NETWORK_TYPES=new Set(["main_frame","sub_frame","script","xmlhttprequest","ping","other","websocket"]);
const PAYMENT_HINT=/(?:checkout|payment|payments|pay\b|merchant|order|billing|purchase|cart|3ds|three[-_]?ds|stripe|paypal|adyen|braintree|mollie|sumup|square|revolut|redsys|klarna|checkout\.com|paycomet|worldline|worldpay|bizum)/i;
const SENSITIVE_KEY=/(?:card|pan|cvc|cvv|security|exp(?:iry|_month|_year)?|password|passcode|authorization|auth|secret|token|payment_method|paymentmethod|source|customer|buyer|billing|shipping|payer|receipt|email|phone|address|name)/i;
const SAFE_COMMERCIAL_KEY=/(?:merchant|seller|business|support|brand|client[-_]?id|location[-_]?id|account[-_]?id|checkout[-_]?id|session[-_]?id|order[-_]?id|payment[-_]?id|transaction[-_]?id|psp[-_]?reference|reference|terminal)/i;
const EMAIL_RX=/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/ig;
const NOISE_HOST=/(?:google-analytics\.com|googletagmanager\.com|googleadservices\.com|doubleclick\.net|trustpilot\.com|sentry\.io)$/i;
const NOISE_PATH=/(?:\/collect(?:[/?]|$)|\/metrics\/|\/sentry\/|\.(?:css|png|jpe?g|gif|svg|woff2?)(?:\?|$))/i;
const TRACKING_KEY=/^(?:_ga|_gl|_gcl|gclid|fbclid|msclkid|dclid|yclid|utm_.+|ref_.+|campaign|campaign_id|adgroup|ad_id|click_id)$/i;
function roleFromUrl(raw){const s=String(raw||"");if(/risk\.checkout\.com|fpjs\.checkout\.com/i.test(s))return "risk";if(/nordpayments/i.test(s))return "orchestrator";if(/coingate/i.test(s))return "alternative-method";const a=RastroPaymentAdapters.adapterForUrl(raw);if(a)return a.role||"observed";return "observed";}
function relevanceScore(details){let u;try{u=new URL(details.url)}catch{return 0}const a=RastroPaymentAdapters.adapterForUrl(details.url);let score=a?8:0;if(/(?:available-gateways|direct-payment|valid-payment-method|payment|payments|checkout|merchant|3ds|order|cart\/[^/]+\/(?:session|brand|auth)|iframe-card)/i.test(u.pathname))score+=7;if(details.type==="xmlhttprequest"||details.type==="sub_frame")score+=2;if(NOISE_HOST.test(u.hostname)||NOISE_PATH.test(u.pathname))score-=10;return score;}


function sanitizeNetworkUrl(raw){
  try{
    const url=new URL(raw);
    for(const [key,value] of [...url.searchParams.entries()]){
      if(TRACKING_KEY.test(key)){url.searchParams.delete(key);continue;}
      if(/secret|password|authorization|token|api[_-]?key/i.test(key)||SENSITIVE_KEY.test(key)&&!SAFE_COMMERCIAL_KEY.test(key))url.searchParams.set(key,"[REDACTADO]");
      else if(EMAIL_RX.test(value)&&!SAFE_COMMERCIAL_KEY.test(key))url.searchParams.set(key,"[EMAIL_REDACTADO]");
      EMAIL_RX.lastIndex=0;
    }
    url.pathname=url.pathname.replace(EMAIL_RX,"[EMAIL_REDACTADO]");
    url.username=""; url.password=""; url.hash="";
    return url.href.slice(0,4000);
  }catch{return String(raw||"").slice(0,4000);}
}

function providerFromUrl(raw){
  const adapter=RastroPaymentAdapters.adapterForUrl(raw);
  if(adapter)return adapter.name;
  const text=String(raw||"");
  if(/paycomet/i.test(text))return "Paycomet";
  if(/worldline|ingenico/i.test(text))return "Worldline / Ingenico";
  if(/worldpay/i.test(text))return "Worldpay";
  if(/bizum/i.test(text))return "Bizum";
  return null;
}

function isPaymentRelevant(details){
  if(details.tabId<0||!NETWORK_TYPES.has(details.type))return false;
  return relevanceScore(details)>=5;
}

// Serializar las lecturas y escrituras de una misma pestaña evita perder solicitudes simultáneas.
const pendingByTab=new Map();
function inTabOrder(tabId,operation){
  const pending=(pendingByTab.get(tabId)||Promise.resolve()).catch(()=>{}).then(operation);
  pendingByTab.set(tabId,pending);
  const release=()=>{if(pendingByTab.get(tabId)===pending) pendingByTab.delete(tabId);};
  pending.then(release,release);
  return pending;
}
function recordRequest(details,extra){
  if(isPaymentRelevant(details)) inTabOrder(details.tabId,()=>appendNetworkEvent(details,extra)).catch(()=>{});
}
chrome.tabs?.onRemoved?.addListener(tabId=>inTabOrder(tabId,async()=>{
  await chrome.storage.session.remove([NETWORK_KEY_PREFIX+tabId,DEEP_KEY_PREFIX+tabId]);
}).catch(()=>{}));

async function appendNetworkEvent(details,extra={}){
  if(!chrome.storage?.session||!isPaymentRelevant(details))return;
  const key=NETWORK_KEY_PREFIX+details.tabId;
  const data=await chrome.storage.session.get(key);
  const now=Date.now();
  const entries=Array.isArray(data[key])?data[key].filter(item=>now-item.timeStamp<NETWORK_MAX_AGE):[];
  const safeUrl=sanitizeNetworkUrl(details.url);
  const item={
    network_url:safeUrl,
    provider:providerFromUrl(details.url)||"Posible checkout/pago",
    role:roleFromUrl(details.url),
    relevance:relevanceScore(details),
    method:details.method||"GET",
    type:details.type||"other",
    timeStamp:details.timeStamp||now,
    initiator:sanitizeNetworkUrl(details.initiator||details.documentUrl||""),
    frameId:details.frameId,
    ...extra
  };
  const duplicate=entries.findIndex(entry=>entry.network_url===item.network_url&&entry.method===item.method&&entry.type===item.type);
  if(duplicate>=0)entries.splice(duplicate,1);
  entries.push(item);
  await chrome.storage.session.set({[key]:entries.slice(-NETWORK_MAX_ITEMS)});
}

if(chrome.webRequest?.onBeforeRequest){
  chrome.webRequest.onBeforeRequest.addListener(details=>{recordRequest(details);},{urls:["<all_urls>"]});
  chrome.webRequest.onBeforeRedirect.addListener(details=>{recordRequest(details,{redirectUrl:sanitizeNetworkUrl(details.redirectUrl||"")});},{urls:["<all_urls>"]});
}

async function getNetworkEvidence(tabId){
  if(!chrome.storage?.session)return [];
  const key=NETWORK_KEY_PREFIX+tabId,data=await chrome.storage.session.get(key),now=Date.now();
  return (Array.isArray(data[key])?data[key]:[]).filter(item=>now-item.timeStamp<NETWORK_MAX_AGE).sort((a,b)=>(b.relevance||0)-(a.relevance||0)||a.timeStamp-b.timeStamp);
}

async function clearNetworkEvidence(tabId){
  if(chrome.storage?.session)await chrome.storage.session.remove(NETWORK_KEY_PREFIX+tabId);
}

async function storeDeepEvidence(tabId,frameId,payload){
  if(!chrome.storage?.session||tabId<0||!payload||typeof payload!=="object")return;
  const allowedKinds=new Set(["stripe_payment_pages_init","stripe_payment_page","stripe_elements_session"]);
  if(!allowedKinds.has(String(payload.kind||"")))return;
  const filteredData=sanitizeCheckoutStructure(payload.data,payload.kind||"deep")||{};
  if(!Object.keys(filteredData).length)return;
  const key=DEEP_KEY_PREFIX+tabId,data=await chrome.storage.session.get(key),items=Array.isArray(data[key])?data[key]:[];
  const safe={kind:String(payload.kind),url:sanitizeNetworkUrl(payload.url||""),transport:String(payload.transport||"unknown").slice(0,20),status:Number(payload.status||0),observedAt:String(payload.observedAt||""),data:filteredData,privacy:{fullBodyStored:false,whitelistApplied:true,buyerBranchesDropped:true,backgroundResanitized:true},frameId:Number(frameId||0),receivedAt:Date.now()};
  const signature=`${safe.kind||""}|${safe.url||""}|${JSON.stringify(safe.data||{})}`;
  const filtered=items.filter(x=>`${x.kind||""}|${x.url||""}|${JSON.stringify(x.data||{})}`!==signature&&Date.now()-Number(x.receivedAt||0)<NETWORK_MAX_AGE);
  filtered.push(safe); await chrome.storage.session.set({[key]:filtered.slice(-DEEP_MAX_ITEMS)});
}
async function getDeepEvidence(tabId){
  if(!chrome.storage?.session)return []; const key=DEEP_KEY_PREFIX+tabId,data=await chrome.storage.session.get(key),now=Date.now();
  return (Array.isArray(data[key])?data[key]:[]).filter(x=>now-Number(x.receivedAt||0)<NETWORK_MAX_AGE);
}

chrome.runtime.onMessage.addListener((message,_sender,respond)=>{
  if(message?.type==="STORE_DEEP_EVIDENCE"){
    const tabId=Number(_sender?.tab?.id??-1);
    inTabOrder(tabId,()=>storeDeepEvidence(tabId,Number(_sender?.frameId||0),message.payload)).then(()=>respond({ok:true})).catch(error=>respond({ok:false,error:error.message||String(error)}));
    return true;
  }
  if(message?.type==="GET_DEEP_EVIDENCE"){
    inTabOrder(Number(message.tabId),()=>getDeepEvidence(Number(message.tabId))).then(data=>respond({ok:true,data})).catch(error=>respond({ok:false,error:error.message||String(error)}));
    return true;
  }
  if(message?.type==="RESOLVE_PAYMENT"){
    resolvePayment(message.value,{allowActive:Boolean(message.allowActive)}).then(data=>respond({ok:true,data})).catch(error=>respond({ok:false,error:error.message||String(error)}));
    return true;
  }
  if(message?.type==="GET_NETWORK_EVIDENCE"){
    inTabOrder(Number(message.tabId),()=>getNetworkEvidence(Number(message.tabId))).then(data=>respond({ok:true,data})).catch(error=>respond({ok:false,error:error.message||String(error)}));
    return true;
  }
  if(message?.type==="CLEAR_NETWORK_EVIDENCE"){
    inTabOrder(Number(message.tabId),()=>clearNetworkEvidence(Number(message.tabId))).then(()=>respond({ok:true})).catch(error=>respond({ok:false,error:error.message||String(error)}));
    return true;
  }
});

const decodeEntities=value=>String(value||"")
  .replace(/&quot;/gi,'"').replace(/&#39;|&apos;/gi,"'")
  .replace(/&amp;/gi,"&").replace(/&lt;/gi,"<").replace(/&gt;/gi,">");
const clean=value=>decodeEntities(String(value||"").replace(/<[^>]+>/g," ").replace(/\s+/g," ")).trim();

function decodeStripeFragment(url){
  let parsed;try{parsed=new URL(url)}catch{throw new Error("El enlace de Stripe no es válido.")}
  const fragment=parsed.hash.slice(1);
  if(!fragment)throw new Error("El enlace no contiene el fragmento de inicialización de Stripe.");
  let decoded=fragment;try{decoded=decodeURIComponent(fragment)}catch{}
  for(const candidate of [decoded,decoded.replace(/-/g,"+").replace(/_/g,"/")]){
    try{
      const padded=candidate+"=".repeat((4-candidate.length%4)%4);
      const xorBytes=Uint8Array.from(atob(padded),char=>char.charCodeAt(0)^5);
      const parsedJson=JSON.parse(new TextDecoder().decode(xorBytes));
      if(parsedJson&&typeof parsedJson==="object")return parsedJson;
    }catch{}
    try{
      const padded=candidate+"=".repeat((4-candidate.length%4)%4);
      const rawBytes=Uint8Array.from(atob(padded),char=>char.charCodeAt(0));
      const parsedJson=JSON.parse(new TextDecoder().decode(rawBytes));
      if(parsedJson&&typeof parsedJson==="object")return parsedJson;
    }catch{}
  }
  throw new Error("No se pudo decodificar el fragmento de Stripe.");
}

async function fetchWithTimeout(url,options={}){
  const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),20_000);
  try{
    return await fetch(url,{...options,signal:controller.signal,credentials:"omit",cache:"no-store",referrerPolicy:"no-referrer"});
  }catch(error){
    if(error.name==="AbortError")throw new Error("La pasarela no respondió dentro del tiempo previsto.");
    throw new Error(`No se pudo consultar la pasarela: ${error.message}`);
  }finally{clearTimeout(timeout)}
}


const STRUCTURED_DROP_KEY=/(?:card|pan|cvc|cvv|security|password|passcode|authorization|client_secret|payment_method|paymentmethod|source|customer(?:_|$)|buyer|billing|shipping|payer|receipt|email(?!.*support)|phone(?!.*support)|address(?!.*support)|tax_id|dob|birth|fingerprint|ip_address)/i;
const STRUCTURED_KEEP_KEY=/(?:merchant|business|seller|account|support|statement|descriptor|brand|country|currency|amount|total|subtotal|price|product|item|line_item|order|payment(?:_intent|_id)?|transaction|checkout|session|reference|website|url|domain|logo|icon|name|description|locale)/i;

function sanitizeCheckoutStructure(value,key="root",depth=0){
  if(depth>12||value===null||value===undefined)return undefined;
  const k=String(key||"");
  if(STRUCTURED_DROP_KEY.test(k) && !/(?:support|merchant|business|seller)/i.test(k))return undefined;
  if(Array.isArray(value)){
    const arr=value.slice(0,80).map((v,i)=>sanitizeCheckoutStructure(v,`${k}[${i}]`,depth+1)).filter(v=>v!==undefined);
    return arr.length?arr:undefined;
  }
  if(typeof value==="object"){
    const out={};
    for(const [childKey,childValue] of Object.entries(value).slice(0,600)){
      if(STRUCTURED_DROP_KEY.test(childKey) && !/(?:support|merchant|business|seller)/i.test(childKey))continue;
      const child=sanitizeCheckoutStructure(childValue,childKey,depth+1);
      if(child===undefined)continue;
      if(STRUCTURED_KEEP_KEY.test(childKey) || (typeof child==="object"&&Object.keys(child).length)) out[childKey]=child;
    }
    return Object.keys(out).length?out:undefined;
  }
  if(["string","number","boolean"].includes(typeof value)){
    if(!STRUCTURED_KEEP_KEY.test(k))return undefined;
    let text=String(value);
    if(EMAIL_RX.test(text) && !/support/i.test(k)){EMAIL_RX.lastIndex=0;return undefined;} EMAIL_RX.lastIndex=0;
    if(/\b(?:\d[ -]*?){13,19}\b/.test(text))return "[PAN_REDACTADO]";
    return typeof value==="string"?text.slice(0,4000):value;
  }
  return undefined;
}

async function fetchStripeInitialization(session,key){
  const body=new URLSearchParams({
    key,
    eid:"NA",
    browser_locale:"es-ES",
    browser_timezone:"Europe/Madrid",
    redirect_type:"url"
  });
  const response=await fetchWithTimeout(`https://api.stripe.com/v1/payment_pages/${session}/init`,{
    method:"POST",
    headers:{"Content-Type":"application/x-www-form-urlencoded;charset=UTF-8","Accept":"application/json"},
    body:body.toString()
  });
  const text=await response.text();
  if(!response.ok){
    if(response.status===410||/expired|no longer/i.test(text))throw new Error("La sesión Stripe ha caducado o ya fue completada.");
    if(response.status===404||/resource_missing/i.test(text))throw new Error("Stripe no encontró la sesión indicada.");
    throw new Error(`Stripe devolvió HTTP ${response.status}.`);
  }
  let parsed;try{parsed=JSON.parse(text)}catch{throw new Error("Stripe respondió, pero el contenido no era JSON válido.");}
  const filtered=sanitizeCheckoutStructure(parsed,"stripe_init")||{};
  return {filtered,rawFieldCount:Object.keys(parsed||{}).length};
}

async function resolveStripeEvidence(value){
  const text=String(value||"");
  const session=text.match(/\bcs_(?:live|test)_[A-Za-z0-9_-]+\b/)?.[0];
  const key=text.match(/\bpk_(?:live|test)_[A-Za-z0-9_-]+\b/)?.[0];
  if(!session||!key)throw new Error("Stripe: faltan session ID o clave publicable en la evidencia observada.");
  const {filtered,rawFieldCount}=await fetchStripeInitialization(session,key);
  return {provider:"Stripe",adapter:"stripe",resolutionType:"stripe-observed-init",session,metadata:{publishableKey:key,observedEvidence:true,rawFieldCount},initialization:filtered,privacy:{responseBodyStored:false,structuredWhitelist:true,buyerFieldsDiscarded:true}};
}

async function resolveStripe(url){
  let metadata={};
  try{metadata=decodeStripeFragment(url)}catch{}
  const text=`${url}\n${JSON.stringify(metadata)}`;
  const key=metadata?.apiKey||metadata?.api_key||metadata?.key||text.match(/\bpk_(?:live|test)_[A-Za-z0-9_-]+\b/)?.[0];
  const session=text.match(/\bcs_(?:live|test)_[A-Za-z0-9_-]+\b/)?.[0];
  if(!key||!/^pk_(?:live|test)_/.test(key))throw new Error("No se encontró una clave publicable Stripe en la evidencia.");
  if(!session)throw new Error("No se encontró el identificador de sesión Stripe.");
  const {filtered,rawFieldCount}=await fetchStripeInitialization(session,key);
  return {provider:"Stripe",adapter:"stripe",resolutionType:"stripe-init",session,metadata:{fragmentDecoded:Boolean(Object.keys(metadata||{}).length),publishableKey:key,rawFieldCount},initialization:filtered,privacy:{responseBodyStored:false,structuredWhitelist:true,buyerFieldsDiscarded:true}};
}

function extractMeta(html){
  const result={},tags=html.match(/<meta\b[^>]*>/gi)||[];
  for(const tag of tags.slice(0,700)){
    const attrs={};
    for(const match of tag.matchAll(/([\w:-]+)\s*=\s*(["'])([\s\S]*?)\2/g))attrs[match[1].toLowerCase()]=decodeEntities(match[3]);
    const key=(attrs.property||attrs.name||attrs.itemprop||"").toLowerCase(),value=clean(attrs.content);
    if(key&&value&&value.length<=3000)result[key]=value;
  }
  const title=clean(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]);
  if(title)result.title=title;
  return result;
}

function extractJsonScripts(html){
  const values=[];
  for(const match of html.matchAll(/<script\b[^>]*type=["']application\/(?:ld\+)?json["'][^>]*>([\s\S]*?)<\/script>/gi)){
    if(values.length>=50)break;try{values.push(JSON.parse(match[1]))}catch{}
  }
  for(const match of html.matchAll(/<script\b[^>]*id=["']__NEXT_DATA__["'][^>]*>([\s\S]*?)<\/script>/gi)){
    if(values.length>=60)break;try{values.push(JSON.parse(match[1]))}catch{}
  }
  return values;
}

function extractUrls(html,base){
  const urls=[];
  for(const match of html.matchAll(/(?:href|src|action)\s*=\s*(["'])(.*?)\1/gi)){
    if(urls.length>=1200)break;
    try{urls.push(new URL(decodeEntities(match[2]),base).href)}catch{}
  }
  return [...new Set(urls)];
}

function paymentFacts(adapter,url,html){
  const meta=extractMeta(html),json=extractJsonScripts(html),urls=extractUrls(html,url);
  const facts={
    page_url:url,
    page_title:meta["og:title"]||meta.title||"",
    description:meta["og:description"]||meta.description||"",
    business_logo:meta["og:image"]||meta["twitter:image"]||"",
    canonical_url:meta["og:url"]||""
  };
  if(adapter.id==="paypal"){
    facts.merchant_name=meta["og:title"]||meta.title||"";
    facts.product_description=meta["og:description"]||"";
  }
  if(["sumup","square","mollie","revolut"].includes(adapter.id)){
    facts.business_name=meta["og:title"]||meta.title||"";
    facts.product_description=meta["og:description"]||"";
  }
  if(adapter.id==="sumup"){
    facts.merchant_name=html.match(/"merchant_name"\s*:\s*"([^"]{1,300})"/i)?.[1]||facts.business_name||"";
    facts.merchant_code=html.match(/"merchant_code"\s*:\s*"([^"]{1,120})"/i)?.[1]||"";
    facts.checkout_id=html.match(/\b[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\b/i)?.[0]||"";
    const amount=html.match(/pay\s*[€$£]?\s*([0-9]+(?:[.,][0-9]{1,2})?)\s+to/i)?.[1];
    if(amount)facts.amount=amount.replace(",",".");
  }
  return {provider:adapter.name,adapter:adapter.id,resolutionType:"public-page",publicPage:{facts,meta,json,urls,rawHtml:html.slice(0,500000)},limitations:"Datos visibles en la página pública; su disponibilidad depende del proveedor y del enlace."};
}

async function resolvePublicPage(adapter,url){
  const response=await fetchWithTimeout(url,{method:"GET",headers:{Accept:"text/html,application/xhtml+xml","Accept-Language":"es-ES,es;q=0.9,en;q=0.7"}});
  if(!response.ok)throw new Error(`${adapter.name} devolvió HTTP ${response.status}.`);
  const finalAdapter=RastroPaymentAdapters.adapterForUrl(response.url||url);
  if(!finalAdapter||finalAdapter.id!==adapter.id)throw new Error("La pasarela redirigió fuera de sus dominios permitidos.");
  const type=response.headers.get("content-type")||"";
  if(!/text\/html|application\/xhtml\+xml/i.test(type))throw new Error("La respuesta pública no era una página HTML analizable.");
  const html=(await response.text()).slice(0,3_500_000);
  return paymentFacts(adapter,response.url||url,html);
}

async function resolveSumUp(url,{allowActive=false}={}){
  const page=await resolvePublicPage(RastroPaymentAdapters.ADAPTERS.find(a=>a.id==="sumup"),url);
  const rawHtml=page?.publicPage?.rawHtml||"";
  const serialized=JSON.stringify(page.publicPage||{});
  const uuid=(rawHtml.match(/\b[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\b/i)||serialized.match(/\b[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\b/i))?.[0]||null;
  page.checkoutId=uuid;
  page.resolutionType="sumup-public";
  page.activeActionPerformed=false;
  if(!allowActive)return page;
  if(!uuid)throw new Error("SumUp: no se encontró checkout_id para la consulta activa controlada.");
  const response=await fetchWithTimeout(`https://api.sumup.com/v0.1/checkouts/${uuid}`,{method:"PUT",headers:{"Content-Type":"application/json","Accept":"application/json","Origin":"https://pay.sumup.com","Referer":url},body:JSON.stringify({payment_type:"card"})});
  const text=await response.text();
  let data=null;try{data=JSON.parse(text)}catch{}
  if(!response.ok){const code=data?.error_code||`HTTP_${response.status}`;throw new Error(`SumUp activo: ${code}. Esta consulta puede consumir un intento del checkout aunque no produzca cargo.`);}
  return{provider:"SumUp",adapter:"sumup",resolutionType:"sumup-active-checkout",activeActionPerformed:true,checkoutId:uuid,checkout:data,warning:"La consulta activa de SumUp puede registrar una tentativa fallida en el checkout; no genera un cargo por sí sola."};
}

async function resolvePayment(value,options={}){
  const text=typeof value==="string"?value:JSON.stringify(value);
  if(/\bcs_(?:live|test)_[A-Za-z0-9_-]+\b/.test(text)&&/\bpk_(?:live|test)_[A-Za-z0-9_-]+\b/.test(text))return resolveStripeEvidence(text);
  const url=RastroPaymentAdapters.findUrl(text),adapter=url?RastroPaymentAdapters.adapterForUrl(url):null;
  if(adapter?.id==="stripe")return resolveStripe(url);
  if(adapter?.id==="sumup")return resolveSumUp(url,options);
  if(adapter?.mode==="public-page")return resolvePublicPage(adapter,url);
  if(adapter?.id==="redsys"||/Ds_MerchantParameters/i.test(text))return RastroPaymentAdapters.decodeRedsys(text);
  if(adapter?.mode==="passive")throw new Error(`${adapter.name} sólo admite análisis pasivo de pestaña o HAR en esta versión.`);
  throw new Error("No se encontró un enlace compatible con los resolvedores disponibles.");
}
