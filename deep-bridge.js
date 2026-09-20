(() => {
  "use strict";
  if(globalThis.__RASTRO_PAYINT_DEEP_BRIDGE__) return;
  globalThis.__RASTRO_PAYINT_DEEP_BRIDGE__=true;
  const CHANNEL="RASTRO_PAYINT_DEEP_V1";
  window.addEventListener("message",event=>{
    if(event.source!==window||event.data?.source!==CHANNEL||!event.data?.payload) return;
    chrome.runtime.sendMessage({type:"STORE_DEEP_EVIDENCE",payload:event.data.payload}).catch(()=>{});
  });
  window.postMessage({source:CHANNEL,type:"BRIDGE_READY"},"*");
})();
