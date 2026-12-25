/* Formatos portables. Sólo reciben el resultado del análisis. */
globalThis.PayintReports = (() => {
  "use strict";
  const esc=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const headers=["Categoría","Indicador","Valor observado","Interpretación","Tipo de hallazgo","Fuente","Ruta"];
  const row=(report,item)=>[report.categoryLabels[item.category],item.label,item.value,item.displayValue||"",item.confidence==="direct"?"Directo":"Candidato",item.source,item.path||""];
  function csv(report){
    const quote=value=>{
      let text=String(value??"");
      if(/^\s*[=+@-]|^[\t\r\n]/.test(text)) text="'"+text;
      return '"'+text.replace(/"/g,'""')+'"';
    };
    return "\uFEFF"+[headers,...report.findings.map(item=>row(report,item))].map(cells=>cells.map(quote).join(";")).join("\r\n");
  }
  function table(columns,rows,empty){
    if(!rows.length) return '<p>'+esc(empty)+'</p>';
    const cell=(tag,value)=>'<'+tag+'>'+esc(value)+'</'+tag+'>';
    return '<table><thead><tr>'+columns.map(x=>cell('th',x)).join('')+'</tr></thead><tbody>'+rows.map(values=>'<tr>'+values.map(x=>cell('td',x)).join('')+'</tr>').join('')+'</tbody></table>';
  }
  function html(r,logo){
    const {identity,transaction,payment}=r.summary;
    const fields=[
      ["Nombre comercial",identity.businessName],["Razón social",identity.legalName],["Marca",identity.brand],["Web",identity.businessUrl],
      ["Descriptor bancario",identity.statementDescriptor],["País",identity.country],["Correo de soporte",identity.supportEmail],["Teléfono",identity.supportPhone],
      ["Producto",transaction.product],["Importe",transaction.amountDisplay],["Cuenta / comercio",identity.merchantIds.join(" · ")],
      ["Pago",transaction.paymentIds.join(" · ")],["Pedido",transaction.orderIds.join(" · ")],["Sesión / carrito",[...transaction.checkoutSessions,...transaction.cartIds].join(" · ")]
    ].filter(([,value])=>value);
    const trace=[["Captura (ISO 8601)",r.capturedAt],["Fuente",r.inputType],["Archivo",r.fileName],["URL saneada",r.sourceUrl],
      ["Modo",r.mode],["Resolución",r.resolutionType],["SHA-256 de la entrada analizada (UTF-8)",r.evidence.sha256],
      ["SHA-256 del archivo (bytes originales)",r.evidence.fileSha256],["Entradas HAR relevantes / examinadas",r.evidence.relevantHarEntries+" / "+r.evidence.harEntries],
      ["Solicitudes priorizadas / observadas",r.evidence.networkRequests+" / "+r.evidence.networkRequestsObserved],["Respuestas estructuradas",r.evidence.deepResponses]
    ].filter(([,value])=>value!=null);
    return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'"><title>RASTRO PAYINT · Informe de indicadores</title><style>
    *{box-sizing:border-box}body{max-width:1050px;margin:32px auto;padding:0 24px;color:#152e42;font:15px/1.5 system-ui,sans-serif}header{display:flex;align-items:center;gap:18px;border-bottom:3px solid #12758b;padding-bottom:12px}img{width:80px;height:80px;border-radius:10px}h1{font-size:26px;margin:0}h2{font-size:18px;margin:24px 0 8px;color:#145376}p{margin:6px 0}table{width:100%;border-collapse:collapse;font-size:13px}td,th{border-bottom:1px solid #c8d5df;text-align:left;vertical-align:top;padding:7px;overflow-wrap:anywhere}th{background:#eaf1f4}footer{margin:24px 0;color:#526372}@page{size:A4;margin:14mm}@media print{body{margin:0;padding:0;font-size:10pt}table{font-size:8.5pt}thead{display:table-header-group}tr{break-inside:avoid}h2{break-after:avoid}}</style></head><body>
    <header><img src="${logo}" alt="RASTRO PAYINT"><div><h1>Informe de indicadores de pago</h1><p>RASTRO PAYINT · v${esc(r.version)} · ${esc(r.capturedAt)}</p></div></header>
    <h2>Resultado de la captura</h2><p>Proveedor destacado: <b>${esc(r.provider)}</b> · Entorno: ${esc(r.sessionMode==="unknown"?"sin determinar":r.sessionMode)}</p>
    <p>${r.stats.direct} indicadores directos y ${r.stats.candidates} candidatos. La presencia de una integración no acredita un cobro ni identifica al beneficiario final.</p>
    <h2>Comercio y operación</h2>${table(["Campo","Valor"],fields,"Sin campos comerciales o de operación identificados.")}
    <h2>Indicadores prioritarios</h2>${table(["Valor","Utilidad para la investigación"],r.summary.pivots.map(p=>[p.value,p.reason]),"Sin identificadores prioritarios.")}
    <h2>Infraestructura observada</h2>${table(["Proveedor","Función","Evidencia"],payment.infrastructure.map(i=>[i.name,i.roleLabel,i.evidence.join(" · ")]),"Sin infraestructura identificada.")}
    <h2>Posibles destinatarios de requerimiento</h2>${table(["Entidad","Función","Identificadores asociados"],r.summary.requestTargets.map(t=>[t.provider,t.roleLabel,t.identifiers.map(i=>i.value).join(" · ")||"Vinculación pendiente de corroborar"]),"Sin destinatario técnico identificado.")}
    <h2>Inventario de hallazgos</h2>${table(headers,r.findings.map(item=>row(r,item)),"Sin hallazgos.")}
    <h2>Origen e integridad</h2>${table(["Campo","Valor"],trace,"")}<h2>Alcance y limitaciones</h2><ul>${r.warnings.map(w=>'<li>'+esc(w)+'</li>').join('')}</ul><footer>Creado por S3GAD3 · KIT RASTRO</footer></body></html>`;
  }
  return {csv,html};
})();
