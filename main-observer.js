(() => {
  "use strict";
  if (globalThis.__RASTRO_PAYINT_DEEP_MAIN__) return;
  globalThis.__RASTRO_PAYINT_DEEP_MAIN__ = true;

  const CHANNEL = "RASTRO_PAYINT_DEEP_V1";
  const MAX_TEXT = 750000;
  const queue = [];
  let bridgeReady = false;

  const EMAIL_RX=/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/ig;
  const DROP_BRANCH=/(?:customer|buyer|billing|shipping|payer|receipt|payment_method|paymentmethod|card|pan|cvc|cvv|security|password|passcode|authorization|client_secret|secret|token|source|address|dob|birth|fingerprint|ip_address|tax_id)/i;
  const SAFE_EMAIL_KEY=/(?:support|merchant|business|seller).*(?:email)|(?:support_email|business_email|merchant_email|seller_email)/i;
  const KEEP_KEY=/(?:merchant|business|seller|account|support|statement|descriptor|brand|country|currency|amount|total|subtotal|price|product|item|line_item|order|payment(?:_intent|_id)?|transaction|checkout|session|reference|website|business_url|domain|logo|name|description|locale|public_key)/i;
  const GENERIC_KEY=/^(?:name|description|url|email|phone)$/i;
  const SAFE_GENERIC_CONTEXT=/(?:merchant|business|seller|support|brand|product|item|line_item|order|payment|checkout)/i;

  function endpointKind(raw){
    let u; try{u=new URL(String(raw||""),location.href);}catch{return null;}
    const h=u.hostname.toLowerCase(), p=u.pathname;
    if(h==="api.stripe.com" && /\/v1\/payment_pages\/cs_(?:test|live)_[^/]+\/init$/i.test(p)) return "stripe_payment_pages_init";
    if(h==="api.stripe.com" && /\/v1\/payment_pages\/cs_(?:test|live)_[^/]+$/i.test(p)) return "stripe_payment_page";
    if(h==="api.stripe.com" && /\/v1\/elements\/sessions$/i.test(p)) return "stripe_elements_session";
    return null;
  }

  function cleanScalar(value,key,path){
    if(value===null||value===undefined) return undefined;
    if(typeof value==="number"||typeof value==="boolean") return value;
    if(typeof value!=="string") return undefined;
    let text=value.slice(0,4000);
    if(/\b(?:\d[ -]*?){13,19}\b/.test(text)) return undefined;
    if(EMAIL_RX.test(text) && !SAFE_EMAIL_KEY.test(key)){EMAIL_RX.lastIndex=0;return undefined;} EMAIL_RX.lastIndex=0;
    if(GENERIC_KEY.test(key) && !SAFE_GENERIC_CONTEXT.test(path)) return undefined;
    return text;
  }

  function sanitize(value,key="root",path="root",depth=0){
    if(depth>10||value===null||value===undefined) return undefined;
    const k=String(key||"");
    const full=`${path}.${k}`;
    if(DROP_BRANCH.test(k) && !/(?:support|merchant|business|seller)/i.test(k)) return undefined;
    if(Array.isArray(value)){
      const arr=value.slice(0,60).map((v,i)=>sanitize(v,String(i),`${full}[${i}]`,depth+1)).filter(v=>v!==undefined);
      return arr.length?arr:undefined;
    }
    if(typeof value==="object"){
      const out={};
      for(const [ck,cv] of Object.entries(value).slice(0,500)){
        if(DROP_BRANCH.test(ck) && !/(?:support|merchant|business|seller)/i.test(ck)) continue;
        const child=sanitize(cv,ck,full,depth+1);
        if(child===undefined) continue;
        if(KEEP_KEY.test(ck) || (typeof child==="object" && child!==null)) out[ck]=child;
      }
      return Object.keys(out).length?out:undefined;
    }
    if(!KEEP_KEY.test(k)) return undefined;
    return cleanScalar(value,k,full);
  }

  function emit(payload){
    const msg={source:CHANNEL,payload};
    if(!bridgeReady){queue.push(msg); if(queue.length>30) queue.shift(); return;}
    window.postMessage(msg,"*");
  }
  window.addEventListener("message",event=>{
    if(event.source!==window||event.data?.source!==CHANNEL||event.data?.type!=="BRIDGE_READY") return;
    bridgeReady=true; while(queue.length) window.postMessage(queue.shift(),"*");
  });

  async function processResponse(url,response,transport){
    const kind=endpointKind(url); if(!kind) return;
    try{
      const clone=response.clone();
      const ct=String(clone.headers?.get?.("content-type")||"");
      if(ct && !/(?:json|javascript|text\/plain)/i.test(ct)) return;
      const text=(await clone.text()).slice(0,MAX_TEXT); if(!text) return;
      let parsed; try{parsed=JSON.parse(text);}catch{return;}
      const filtered=sanitize(parsed,kind,kind)||{};
      if(!Object.keys(filtered).length) return;
      emit({url:String(url).slice(0,2500),kind,transport,status:response.status,observedAt:new Date().toISOString(),data:filtered,privacy:{fullBodyStored:false,whitelistApplied:true,buyerBranchesDropped:true}});
    }catch{}
  }

  const nativeFetch=window.fetch;
  if(typeof nativeFetch==="function"){
    window.fetch=async function(input,init){
      const response=await nativeFetch.apply(this,arguments);
      try{const url=typeof input==="string"?input:input?.url; if(endpointKind(url)) processResponse(url,response,"fetch");}catch{}
      return response;
    };
  }

  const NativeXHR=window.XMLHttpRequest;
  if(typeof NativeXHR==="function"){
    const open=NativeXHR.prototype.open, send=NativeXHR.prototype.send;
    NativeXHR.prototype.open=function(method,url){this.__rastroDeepUrl=String(url||""); return open.apply(this,arguments);};
    NativeXHR.prototype.send=function(){
      const xhr=this, url=xhr.__rastroDeepUrl;
      if(endpointKind(url)) xhr.addEventListener("load",()=>{
        try{
          let parsed=null;
          if(xhr.responseType==="json") parsed=xhr.response;
          else if(!xhr.responseType||xhr.responseType==="text") parsed=JSON.parse(String(xhr.responseText||"").slice(0,MAX_TEXT));
          if(!parsed) return;
          const filtered=sanitize(parsed,endpointKind(url),endpointKind(url))||{};
          if(!Object.keys(filtered).length) return;
          emit({url:String(url).slice(0,2500),kind:endpointKind(url),transport:"xhr",status:xhr.status,observedAt:new Date().toISOString(),data:filtered,privacy:{fullBodyStored:false,whitelistApplied:true,buyerBranchesDropped:true}});
        }catch{}
      },{once:true});
      return send.apply(this,arguments);
    };
  }
})();
