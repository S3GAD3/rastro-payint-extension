# v0.11.1

- Textos de interfaz e informes con lenguaje neutro de investigación en fuentes abiertas.

# v0.11.0

- Registro de adaptadores compartido entre HAR, entrada manual y captura. Incorporados Mercado Pago y Adyen Pay by Link.
- Se revisan la atribución de cuentas, las conversiones de importe y la asociación de identificadores en checkouts con varios proveedores.
- Procesamiento ordenado de eventos concurrentes por pestaña.
- Logo PAYINT, informes HTML imprimibles, exportación CSV y hash de archivo binario.

## 0.10.0
- Observador profundo en contexto MAIN desde document_start y todos los frames.
- Captura exclusivamente respuestas Stripe permitidas (`payment_pages/.../init`, `payment_pages/...`, `elements/sessions`).
- Saneamiento por lista blanca antes de transferir datos a la extensión; no se almacenan cuerpos completos.
- Evita repetir `/init` cuando ya existe respuesta observada, reduciendo bloqueos HTTP 429.
- Incorpora respuestas estructuradas saneadas al análisis y al informe.

# Changelog

## 0.10.0
- Resolvedor Stripe basado en session ID + clave publicable ya observados en el tráfico del checkout.
- Consulta estructurada de `/payment_pages/{session}/init` sin necesidad de fragmento codificado.
- Lista blanca de respuesta: conserva sólo campos de atribución/operación y descarta datos del comprador, tarjeta, billing/shipping y secretos.
- Elevación de importe/moneda a formato legible (p. ej. 2588 EUR → 25,88 €).
- Mejor extracción de merchant/business/support/descriptor/product/order/payment IDs desde respuestas estructuradas.
- No se almacenan cuerpos de respuesta completos en el informe.


## 0.8.0
- Reorienta la ficha principal a atribución comercial y trazabilidad del pago.
- Prioriza merchant/account IDs, payment/transaction IDs, order IDs, checkout/cart IDs y descriptor.
- Separa razón social, nombre comercial, marca/dominio, checkout e infraestructura de pago.
- Ignora referrers de autenticación/SSO como identidad comercial.
- Conserva `brand_name` cuando aporta un dominio o marca del comercio.
- Elimina parámetros de tracking (`_ga`, `_gl`, `_gcl`, UTM, gclid, etc.) de URLs del informe.
- Clasifica `risk.checkout.com` y `fpjs.checkout.com` como riesgo/antifraude, no como procesador por defecto.
- Eleva Braintree/PayPal cuando aparecen anunciados como gateways.
- Añade pivotes prioritarios de atribución y objetivos técnicos para requerimiento.
- Reduce los endpoints mostrados a evidencia de red prioritaria.
- Mantiene la minimización: sin cuerpos POST, cookies, cabeceras ni valores de formularios en el observador.

## 0.7.0
- Arquitectura detector/orquestador + resolvedores especializados.
- Clasificación de roles de infraestructura de pago.
- Red priorizada y eliminación de ruido técnico no PAYINT.
- IDs de carrito/checkout y proveedores de pago en ficha operativa.
- Corrección de falsos positivos de producto.
- Stripe profundo y SumUp activo opcional con advertencia.


## 0.6.0
- Correlación del DOM vivo con tráfico de red pasivo del checkout.
- Observación de URLs, redirecciones, métodos y tipos de recurso relacionados con pago.
- Identificación multipasarela por dominios/endpoints, incluyendo detección heurística para proveedores no catalogados.
- Saneamiento previo de emails del comprador, PAN/CVV, tokens, secretos y parámetros personales.
- No se capturan cuerpos POST, cookies, cabeceras ni valores de formularios.
- Evidencia de red integrada en informe y exportaciones.
- Almacenamiento temporal por pestaña en `chrome.storage.session` (30 min, máx. 300 eventos).

# Cambios

## 0.5.1
- Corrección de privacidad/atribución: un correo visible en checkout ya no se considera candidato por defecto.
- Redacción preventiva de correos del comprador o no atribuidos en DOM/visibleText antes del análisis.
- Los candidatos de correo requieren contexto comercial positivo y quedan excluidos si aparecen señales de comprador, cuenta, facturación, recibo o sesión.
- Se mantienen los correos estructurados explícitamente como `support_email`, `merchant_email`, `business_email`, etc.

# Registro de cambios

## 0.5.0 — 2026-09-20

- Rediseñado el motor de adquisición para capturar más contexto justo antes del pago.
- Añadidos `meta`, scripts, JSON estructurado, iframes, formularios saneados, recursos, enlaces y elementos de pago.
- Incorporado `document.referrer` como posible indicador de origen comercial.
- Añadidos indicadores de URLs de retorno, éxito, cancelación y callback.
- Añadida detección de PayPal JS SDK (`merchant-id` y `client-id`).
- Ampliados patrones Stripe (`acct_*`, `pk_*`, `cs_*`, `plink_*`).
- Mejorada la priorización de enlaces resolubles para evitar confundir librerías JS con checkouts reales.
- Añadida ficha operativa del vendedor en interfaz y exportaciones.
- Añadido acceso directo a URLs relevantes desde resultados.
- Añadida minimización de HAR para PAN, CVV, secretos, tokens y datos de comprador seleccionados.
- Evitada la generación de correos candidatos desde HAR bruto.
- Mejorada la extracción desde páginas públicas de pasarelas.
- Añadida detección pasiva de Klarna y reforzada la de Adyen, Braintree y Checkout.com.
- Limpiados y reorganizados `background.js`, `content.js`, `popup.js`, `adapters.js` y `analyzer.js`.
- Ampliadas las pruebas de integración.

## 0.4.1 — 2026-09-17

- Corregido el colapso del popup a una línea en Chrome, Edge y Brave.
- Eliminada la dependencia circular de `100vw` durante el cálculo inicial del popup.
- Lienzo fijado a 660 × 580 píxeles con desplazamiento interno estable.

## 0.4.0 — 2026-09-17

- Arquitectura multipasarela basada en adaptadores independientes.
- Stripe conserva la resolución completa de la inicialización pública.
- Adaptadores de página pública para SumUp, PayPal, Revolut, Square y Mollie.
- Decodificación local de `Ds_MerchantParameters` de Redsys.
- Detección pasiva ampliada a Lydia, Adyen, Braintree y Checkout.com.
- Permisos de host restringidos a los dominios de los resolvedores disponibles.
- Evidencia unificada del tipo de resolución y conservación del análisis pasivo ante errores.

## 0.3.0 — 2026-09-17

- Popup fijado a 660 × 600 píxeles con un único panel desplazable estable.
- Eliminación del desplazamiento animado que provocaba oscilaciones visuales.
- Barra de desplazamiento permanente para evitar cambios de anchura.
- Corrección del decodificador del fragmento Stripe.
- Resolvedor opcional mediante `POST /v1/payment_pages/{session}/init`.
- Consulta restringida a `https://api.stripe.com/*`.
- Extracción ampliada de datos comerciales, productos y enlaces legales.
- Fallback automático al análisis local cuando la sesión ha caducado o Stripe no responde.

## 0.2.0 — 2026-09-13

- Rediseño completo de la interfaz institucional.
- Organización por identidad, contacto, operación y datos técnicos.
- Filtros, búsqueda y puntuación de calidad informativa.
- Permisos reducidos a `activeTab` y `scripting`.
- Saneamiento de controles de formulario antes del análisis.
- Lectura de respuestas HAR codificadas en Base64.
- Detección de proveedor ponderada y deduplicación mejorada.
- SHA-256 corregido para representar la evidencia original.
- Interpretación de importes y exportación JSON, TXT y HTML.
- Muestras ficticias para pruebas.

## 0.1.0

- Primera prueba de concepto.
