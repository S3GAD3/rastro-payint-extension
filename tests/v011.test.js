const test=require("node:test");
const assert=require("node:assert/strict");
globalThis.crypto ||= require("node:crypto").webcrypto;
require("../adapters.js");
require("../analyzer.js");
require("../reports.js");

test("Un campo genérico no identifica al proveedor ni al comercio",async()=>{
  const r=await RastroPayint.analyze({payer_id:"BUYER",publicKey:"demo",merchantCode:"abc",client_token:"secret"});
  assert.equal(r.provider,"Desconocido");
  assert.deepEqual(r.summary.identity.merchantIds,[]);
});
test("Importes en origen y monedas inválidas",async()=>{
  const r=await RastroPayint.analyze({amount:25,currency:"EUR"});
  assert.match(r.summary.transaction.amountDisplay,/25 EUR/);
  await RastroPayint.analyze({amount:25,currency:"1234"});
});
test("Adyen y Mercado Pago exponen referencias con procedencia",async()=>{
  const r=await RastroPayint.analyze({url:"https://test.adyen.link/PLABC123",pspReference:"AB234",other:"https://www.mercadopago.com.ar/checkout/v1/redirect?pref_id=DEMO"});
  for(const v of ["PLABC123","AB234","DEMO"]) assert.ok(r.findings.some(x=>x.value===v));
  assert.ok(r.summary.requestTargets.every(t=>!t.identifiers.some(i=>i.value==="AB234")));
});
test("Un cuerpo HAR numérico conserva su ruta y la escala de Stripe",async()=>{
  const r=await RastroPayint.analyze(require("node:fs").readFileSync(__dirname+"/../samples/stripe-demo.har","utf8"));
  assert.match(r.summary.transaction.amountDisplay,/89,80/);
  assert.match(r.findings.find(i=>i.field==="amount").source,/HAR · entrada 1/);
});
test("CSV protege fórmulas y HTML escapa valores",async()=>{
  const r=await RastroPayint.analyze({business_name:'=TEST("hola")',order_reference:"<script>alert(1)</script>"});
  assert.ok(PayintReports.csv(r).includes(`"'=TEST(""hola"")"`));
  assert.ok(!PayintReports.html(r,"").includes("<script>"));
});
test("Redsys importado funciona localmente sin resolvedor",async()=>{
  const payload=Buffer.from(JSON.stringify({DS_MERCHANT_ORDER:"T00001",DS_MERCHANT_MERCHANTCODE:"DEMO123",DS_MERCHANT_AMOUNT:"1500",DS_MERCHANT_CURRENCY:"978"})).toString("base64");
  const r=await RastroPayint.analyze("Ds_MerchantParameters="+encodeURIComponent(payload));
  assert.equal(r.summary.identity.merchantIds[0],"DEMO123");
  assert.match(r.summary.transaction.amountDisplay,/15,00/);
});
test("El país y el identificador del comprador no pasan a la ficha del comercio",async()=>{
  const r=await RastroPayint.analyze({payer:{country:"ES",merchant_id:"BUYER"},business_name:"Tienda Demo"});
  assert.equal(r.summary.identity.country,null);
  assert.deepEqual(r.summary.identity.merchantIds,[]);
});
