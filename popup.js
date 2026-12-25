(() => {
  "use strict";
  const $=selector=>document.querySelector(selector);
  const $$=selector=>[...document.querySelectorAll(selector)];
  let result=null,activeFilter="all",query="";
  const escapeHtml=value=>String(value??"").replace(/[&<>"']/g,char=>({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#039;"}[char]));

  function setStatus(message,type=""){
    const box=$("#statusBox");
    box.className=`status ${type}`;
    box.lastElementChild.textContent=message;
  }
  function setBusy(button,busy){
    button.disabled=busy;
    button.dataset.label||=button.textContent;
    button.textContent=busy?"Analizando…":button.dataset.label;
  }
  function switchTab(id){
    $$(".tab").forEach(tab=>{const active=tab.dataset.tab===id;tab.classList.toggle("active",active);tab.setAttribute("aria-selected",String(active));});
    $$(".tab-panel").forEach(panel=>panel.classList.toggle("active",panel.id===id));
  }
  $$(".tab").forEach(tab=>tab.addEventListener("click",()=>switchTab(tab.dataset.tab)));

  async function analyze(input,meta,button){
    setBusy(button,true);
    setStatus("Procesando la evidencia en el dispositivo…");
    try{
      result=await RastroPayint.analyze(input,meta);
      activeFilter="all";query="";$("#resultSearch").value="";
      render();
      setStatus(`Análisis completado: ${result.stats.fields} indicadores localizados.`,"ok");
    }catch(error){setStatus(error.message||String(error),"error");}
    finally{setBusy(button,false);}
  }

  function resolvableTarget(value){
    return RastroPaymentAdapters.findUrl(typeof value==="string"?value:JSON.stringify(value))||(/Ds_MerchantParameters/i.test(String(value||""))?String(value):null);
  }

  async function acquireProvider(value,enabled,allowActive=false,deepEvidence=[]){
    const serialized=typeof value==="string"?value:JSON.stringify(value);
    if(!enabled) return {data:null,error:null,target:null};
    const target=resolvableTarget(serialized);
    if(!target)return {data:null,error:null,target:null};
    const detected=RastroPaymentAdapters.detect(serialized,target);
    const targetAdapter=RastroPaymentAdapters.adapterForUrl(target);
    if(targetAdapter?.mode==="passive") return {data:null,error:null,target};
    if(targetAdapter?.id==="stripe"&&Array.isArray(deepEvidence)&&deepEvidence.some(item=>item?.kind==="stripe_payment_pages_init")) return {data:null,error:null,target,deepObserved:true};
    setStatus(`Aplicando adaptador ${detected.provider}…`);
    try{
      const reply=await chrome.runtime.sendMessage({type:"RESOLVE_PAYMENT",value:serialized,allowActive});
      return reply?.ok?{data:reply.data,error:null,target}:{data:null,error:reply?.error||"La pasarela no devolvió información pública.",target};
    }catch(error){return {data:null,error:error.message||String(error),target};}
  }

  $("#analyzeTab").addEventListener("click",async()=>{
    const button=$("#analyzeTab");
    setBusy(button,true);setStatus("Adquiriendo una copia saneada de la pestaña…");
    try{
      const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
      if(!tab?.id||/^(chrome|edge|about|chrome-extension):/i.test(tab.url||""))throw new Error("Abre una página web analizable antes de continuar.");
      await chrome.scripting.executeScript({target:{tabId:tab.id},files:["content.js"]});
      const reply=await chrome.tabs.sendMessage(tab.id,{type:"RASTRO_COLLECT"});
      if(!reply?.ok)throw new Error(reply?.error||"No fue posible adquirir el contenido.");
      const [networkReply,deepReply]=await Promise.all([chrome.runtime.sendMessage({type:"GET_NETWORK_EVIDENCE",tabId:tab.id}),chrome.runtime.sendMessage({type:"GET_DEEP_EVIDENCE",tabId:tab.id})]);
      const networkEvidence=networkReply?.ok&&Array.isArray(networkReply.data)?networkReply.data:[];
      const deepEvidence=deepReply?.ok&&Array.isArray(deepReply.data)?deepReply.data:[];
      const resolution=await acquireProvider({...reply.payload,networkEvidence,deepEvidence},$("#resolveProviderTab").checked,$("#allowActiveSumupTab")?.checked,deepEvidence);
      const input={page:reply.payload,networkEvidence,deepEvidence};
      if(resolution.data)input.providerResolution=resolution.data;
      setBusy(button,false);
      await analyze(input,{
        ...reply.payload,
        captureType:resolution.data?"active-tab+provider":"active-tab",
        providerResolved:Boolean(resolution.data),
        resolutionType:resolution.data?.resolutionType,
        resolutionError:resolution.error,
        providerTarget:resolution.target,
        networkRequests:networkEvidence.length,
        deepResponses:deepEvidence.length
      },button);
    }catch(error){setStatus(error.message||String(error),"error");setBusy(button,false);}
  });

  $("#pasteClipboard").addEventListener("click",async()=>{
    try{$("#rawInput").value=await navigator.clipboard.readText();setStatus("Contenido pegado desde el portapapeles.","ok");}
    catch{setStatus("El navegador no permitió leer el portapapeles. Pega el contenido manualmente.","error");}
  });

  $("#analyzePaste").addEventListener("click",async()=>{
    const value=$("#rawInput").value.trim();
    if(!value)return setStatus("Introduce una URL, JSON o texto para continuar.","error");
    const button=$("#analyzePaste");setBusy(button,true);
    const resolution=await acquireProvider(value,$("#resolveProviderManual").checked,$("#allowActiveSumupManual")?.checked);setBusy(button,false);
    const input=resolution.data?{submittedContent:value,providerResolution:resolution.data}:value;
    await analyze(input,{captureType:resolution.data?"manual+provider":"manual",url:RastroPaymentAdapters.findUrl(value),capturedAt:new Date().toISOString(),providerResolved:Boolean(resolution.data),resolutionType:resolution.data?.resolutionType,resolutionError:resolution.error,providerTarget:resolution.target},button);
  });

  $("#fileInput").addEventListener("change",event=>{
    const file=event.target.files[0];
    $("#fileLabel").textContent=file?`${file.name} · ${(file.size/1024).toFixed(1)} KB`:"Máximo 12 MB · procesamiento exclusivamente local";
  });
  $("#analyzeFile").addEventListener("click",async()=>{
    const file=$("#fileInput").files[0];
    if(!file)return setStatus("Selecciona un archivo.","error");
    if(file.size>12_000_000)return setStatus("El archivo supera el límite de 12 MB.","error");
    const button=$("#analyzeFile");
    setBusy(button,true);
    try{
      const bytes=await file.arrayBuffer();
      const digest=await crypto.subtle.digest("SHA-256",bytes);
      const fileSha256=Array.from(new Uint8Array(digest),byte=>byte.toString(16).padStart(2,"0")).join("");
      await analyze(new TextDecoder().decode(bytes),{captureType:"file",fileName:file.name,fileSha256,capturedAt:new Date().toISOString()},button);
    }catch(error){setStatus(error.message,"error");}
    finally{setBusy(button,false);}
  });

  function render(){
    $("#results").classList.remove("hidden");
    $("#providerBadge").textContent=result.provider;$("#providerBadge").classList.add("detected");
    $("#scoreValue").textContent=result.stats.score;
    $("#metricProvider").textContent=result.provider;
    $("#metricMode").textContent=result.sessionMode==="unknown"?"No determinado":result.sessionMode.toUpperCase();
    $("#metricDirect").textContent=result.stats.direct;
    $("#metricCandidates").textContent=result.stats.candidates;
    $("#metricHar").textContent=result.evidence.harEntries;
    $("#metricNetwork").textContent=result.evidence.networkRequests||0;
    renderSummary();renderFilters();renderFindings();renderEvidence();
    requestAnimationFrame(()=>{$("main").scrollTop=$("#results").offsetTop-$("main").offsetTop;});
  }

  function renderSummary(){
    const card=$("#sellerCard"),summary=result.summary,identity=summary?.identity||{},transaction=summary?.transaction||{},payment=summary?.payment||{};
    const infra=(payment.infrastructure||[]).slice(0,5).map(item=>`${item.name} (${item.roleLabel})`).join(" · ");
    const rows=[
      ["Nombre comercial",identity.businessName],
      ["Razón social",identity.legalName],
      ["Marca / dominio",identity.brand||identity.commercialDomain],
      ["Web comercial",identity.businessUrl],
      ["Dominio checkout",identity.checkoutDomain],
      ["Correo soporte",identity.supportEmail],
      ["Teléfono soporte",identity.supportPhone],
      ["Descriptor bancario",identity.statementDescriptor],
      ["País",identity.country],
      ["Merchant / Account ID",identity.merchantIds?.join(" · ")],
      ["Payment / Transaction ID",transaction.paymentIds?.join(" · ")],
      ["Order ID / referencia",transaction.orderIds?.join(" · ")],
      ["Checkout / Cart ID",[...(transaction.checkoutSessions||[]),...(transaction.cartIds||[])].join(" · ")],
      ["Infraestructura",infra],
      ["Estado beneficiario",summary.beneficiaryStatus],
      ["Producto",transaction.product],
      ["Importe",transaction.amountDisplay||(transaction.amount&&transaction.currency?`${transaction.amount} ${transaction.currency}`:transaction.amount)]
    ].filter(([,value])=>value);
    if(!rows.length){card.classList.add("hidden");return;}
    card.classList.remove("hidden");
    $("#attributionLevel").textContent=`Completitud ${summary.attributionCompleteness}`;
    $("#sellerSummary").innerHTML=rows.map(([label,value])=>`<div><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></div>`).join("");
    const pivots=(summary.pivots||[]).slice(0,8);
    $("#pivotSection").classList.toggle("hidden",!pivots.length);
    $("#pivotList").innerHTML=pivots.map(p=>`<div class="pivot-item"><strong>${escapeHtml(p.value)}</strong><span>${escapeHtml(p.reason)}</span><b>${escapeHtml(String(p.priority))}</b></div>`).join("");
    const targets=(summary.requestTargets||[]).slice(0,5);
    $("#requestSection").classList.toggle("hidden",!targets.length);
    $("#requestList").innerHTML=targets.map(t=>`<div class="pivot-item"><strong>${escapeHtml(t.provider)}</strong><span>${escapeHtml(t.roleLabel)}${t.identifiers?.length?` · IDs: ${escapeHtml(t.identifiers.map(i=>i.value).join(" · "))}`:""}</span></div>`).join("");
  }

  function renderFilters(){
    const filters=[{id:"all",label:`Todos · ${result.stats.fields}`},...Object.entries(result.categoryLabels).filter(([id])=>result.stats.categories[id]).map(([id,label])=>({id,label:`${label} · ${result.stats.categories[id]}`}))];
    $("#filters").innerHTML=filters.map(item=>`<button class="filter ${item.id===activeFilter?"active":""}" data-filter="${item.id}">${escapeHtml(item.label)}</button>`).join("");
    $$(".filter").forEach(button=>button.addEventListener("click",()=>{activeFilter=button.dataset.filter;renderFilters();renderFindings();}));
  }

  function filteredFindings(){return result.findings.filter(item=>(activeFilter==="all"||item.category===activeFilter)&&(!query||`${item.label} ${item.value} ${item.source}`.toLowerCase().includes(query)));}

  function renderFindings(){
    const items=filteredFindings();
    const grouped=Object.keys(result.categoryLabels).map(category=>({category,label:result.categoryLabels[category],items:items.filter(item=>item.category===category)})).filter(group=>group.items.length);
    $("#findings").innerHTML=grouped.map(group=>`<section class="finding-group"><h3>${escapeHtml(group.label)}</h3><div class="finding-list">${group.items.map(item=>{
      const index=result.findings.indexOf(item);
      const canOpen=/^https?:\/\//i.test(item.value);
      return `<article class="finding ${item.confidence}"><div class="finding-label">${escapeHtml(item.label)} · ${escapeHtml(item.confidence==="direct"?"Directo":"Candidato")}</div><div class="finding-value">${escapeHtml(item.value)}${item.displayValue?`<small>${escapeHtml(item.displayValue)}</small>`:""}</div><div class="finding-source">${escapeHtml(item.source)}${item.path?` · ${escapeHtml(item.path)}`:""}</div><div class="finding-actions">${canOpen?`<button class="open-one" data-open-index="${index}" title="Abrir en nueva pestaña">↗</button>`:""}<button class="copy-one" data-copy-index="${index}" title="Copiar">⧉</button></div></article>`;
    }).join("")}</div></section>`).join("");
    $("#emptyFilter").classList.toggle("hidden",items.length>0);
    $$('[data-copy-index]').forEach(button=>button.addEventListener("click",()=>copyText(result.findings[Number(button.dataset.copyIndex)].value,"Indicador copiado.")));
    $$('[data-open-index]').forEach(button=>button.addEventListener("click",()=>chrome.tabs.create({url:result.findings[Number(button.dataset.openIndex)].value})));
  }

  function renderEvidence(){
    const evidence=result.evidence;
    $("#evidenceGrid").innerHTML=[
      ["Captura",new Date(result.capturedAt).toLocaleString("es-ES")],
      ["Tipo",result.inputType],
      ["Caracteres",evidence.originalCharacters.toLocaleString("es-ES")],
      ["HAR relevantes",`${evidence.relevantHarEntries}/${evidence.harEntries}`],
      ["Saneados HAR",evidence.harSensitiveRedactions||0],
      ["Fragmentos",evidence.decodedFragments],
      ["Solicitudes red",evidence.networkRequests||0],
      ["Respuestas saneadas",evidence.deepResponses||0],
      ["Proveedores red",(evidence.networkProviders||[]).join(" · ")||"—"],
      ["Archivo",result.fileName||"—"],
      ["Adaptador",evidence.providerResolved?(result.resolutionType||"Completado"):"No utilizado"]
    ].map(([label,value])=>`<div><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></div>`).join("");
    $("#hashValue").textContent=evidence.fileSha256||evidence.sha256;
    $("#hashLabel").textContent=evidence.fileSha256?"SHA-256 del archivo original":"SHA-256 de la entrada analizada";
    $("#warnings").innerHTML=result.warnings.map(warning=>`<li>${escapeHtml(warning)}</li>`).join("");
  }

  $("#resultSearch").addEventListener("input",event=>{query=event.target.value.trim().toLowerCase();renderFindings();});
  async function copyText(text,message){try{await navigator.clipboard.writeText(text);setStatus(message,"ok");}catch{setStatus("No se pudo copiar al portapapeles.","error");}}
  $("#copyHash").addEventListener("click",()=>result&&copyText(result.evidence.fileSha256||result.evidence.sha256,"Hash copiado."));

  function summaryLines(){
    const s=result.summary?.identity||{},t=result.summary?.transaction||{},sum=result.summary||{};
    const lines=[
      "FICHA OPERATIVA DE ATRIBUCIÓN",
      `Nombre comercial: ${s.businessName||"—"}`,
      `Razón social: ${s.legalName||"—"}`,
      `Marca/dominio: ${s.brand||s.commercialDomain||"—"}`,
      `Web comercial: ${s.businessUrl||"—"}`,
      `Dominio checkout: ${s.checkoutDomain||"—"}`,
      `Correo soporte: ${s.supportEmail||"—"}`,
      `Teléfono soporte: ${s.supportPhone||"—"}`,
      `Descriptor bancario: ${s.statementDescriptor||"—"}`,
      `País: ${s.country||"—"}`,
      `Merchant/Account ID: ${(s.merchantIds||[]).join(", ")||"—"}`,
      `Payment/Transaction ID: ${(t.paymentIds||[]).join(", ")||"—"}`,
      `Order ID/referencia: ${(t.orderIds||[]).join(", ")||"—"}`,
      `Checkout/Cart ID: ${[...(t.checkoutSessions||[]),...(t.cartIds||[])].join(", ")||"—"}`,
      `Infraestructura: ${(sum.payment?.infrastructure||[]).map(x=>`${x.name} [${x.roleLabel}]`).join(" · ")||"—"}`,
      `Estado beneficiario: ${sum.beneficiaryStatus||"—"}`,
      `Producto: ${t.product||"—"}`,
      `Importe: ${t.amountDisplay||t.amount||"—"}${!t.amountDisplay&&t.currency?` ${t.currency}`:""}`,
      `Completitud: ${sum.attributionCompleteness||"—"}`,
      "",
      "PIVOTES PRIORITARIOS",
      ...(sum.pivots||[]).map(p=>`P${p.priority} · ${p.type}: ${p.value} · ${p.reason}`),
      "",
      "OBJETIVOS TÉCNICOS PARA SOLICITUD DE INFORMACIÓN",
      ...(sum.requestTargets||[]).map(t=>`${t.provider} [${t.roleLabel}] · IDs: ${(t.identifiers||[]).map(i=>i.value).join(", ")||"sin ID específico"}`)
    ];
    return lines;
  }

  function textReport(){
    return [`RASTRO-PAYINT ${result.version}`,`Proveedor: ${result.provider}`,`Entorno: ${result.sessionMode}`,`Captura: ${result.capturedAt}`,`Fuente: ${result.inputType} · ${result.fileName||result.sourceUrl||"entrada manual"}`,`Modo: ${result.mode}`,`SHA-256 de entrada UTF-8: ${result.evidence.sha256}`,...(result.evidence.fileSha256?[`SHA-256 del archivo original: ${result.evidence.fileSha256}`]:[]),"",...summaryLines(),"","INDICADORES",...result.findings.map(item=>`[${result.categoryLabels[item.category]}] ${item.label}: ${item.value}${item.displayValue?` (${item.displayValue})`:""} · ${item.confidence==="direct"?"Directo":"Candidato"} · ${item.source} ${item.path||""}`),"","ADVERTENCIAS",...result.warnings.map(item=>`- ${item}`)].join("\n");
  }

  async function reportLogo(){
    const response=await fetch(chrome.runtime.getURL("icons/rastro-logo.png"));
    if(!response.ok) throw new Error("No se pudo cargar el logo del informe.");
    const blob=await response.blob();
    return new Promise((resolve,reject)=>{
      const reader=new FileReader();
      reader.onload=()=>resolve(reader.result);
      reader.onerror=()=>reject(reader.error);
      reader.readAsDataURL(blob);
    });
  }

  function download(content,mime,extension){
    const blob=new Blob([content],{type:mime}),url=URL.createObjectURL(blob),anchor=document.createElement("a");
    anchor.href=url;anchor.download=`rastro-payint-${new Date().toISOString().replace(/[:.]/g,"-")}.${extension}`;anchor.click();
    setTimeout(()=>URL.revokeObjectURL(url),1500);
  }
  $$('[data-export]').forEach(button=>button.addEventListener("click",async()=>{
    if(!result)return;
    const report=result;
    try{
    const type=button.dataset.export;
    if(type==="json")download(JSON.stringify(result,null,2),"application/json","json");
    if(type==="txt")download(textReport(),"text/plain;charset=utf-8","txt");
    if(type==="csv")download(PayintReports.csv(report),"text/csv;charset=utf-8","csv");
    if(type==="html")download(PayintReports.html(report,await reportLogo()),"text/html;charset=utf-8","html");
    setStatus(`Informe ${type.toUpperCase()} generado.`,"ok");
    }catch(error){setStatus(error.message||"No se pudo exportar el informe.","error");}
  }));

  function reset(){
    result=null;activeFilter="all";query="";
    $("#results").classList.add("hidden");$("#rawInput").value="";$("#fileInput").value="";
    $("#fileLabel").textContent="Máximo 12 MB · procesamiento exclusivamente local";
    $("#providerBadge").textContent="Sin analizar";$("#providerBadge").classList.remove("detected");
    switchTab("activePage");setStatus("Preparado para analizar.");
  }
  $("#clearAll").addEventListener("click",reset);
})();
