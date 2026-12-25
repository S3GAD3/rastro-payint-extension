# RASTRO PAYINT · v0.11.1

![Emblema RASTRO PAYINT](icons/rastro-logo.png)

Extensión Manifest V3 para investigar qué comercio, intermediarios y referencias aparecen en un flujo de pago. Permite analizar la pestaña actual, pegar un enlace o contenido técnico e importar archivos HAR, JSON, HTML o TXT. **Creado por S3GAD3** para el KIT RASTRO.

## Instalación y primera prueba

1. Descomprime el ZIP. Abre `chrome://extensions` en Chrome o `edge://extensions` en Edge y activa **Modo de desarrollador**.
2. Pulsa **Cargar descomprimida** y selecciona la carpeta `rastro-payint`, que contiene `manifest.json`.
3. Para comprobar el funcionamiento sin contactar con una pasarela, abre **HAR o archivo**, selecciona `samples/stripe-demo.har` y pulsa **Analizar archivo**. La ficha debe mostrar **Tecnología Atlántica Demo**, **89,80 €** y una sesión Stripe de prueba.
4. Despliega **Evidencia y trazabilidad** para consultar el hash. Exporta el informe antes de cerrar la ventana de la extensión.

**Actualizar.** Exporta antes el trabajo pendiente. Descarga el ZIP nuevo desde [Releases](https://github.com/S3GAD3/rastro-payint-extension/releases), sustituye el contenido de la misma carpeta por los archivos nuevos y pulsa **Recargar** (↻) en la tarjeta de la extensión, en `chrome://extensions` o `edge://extensions`. Si cargas la versión nueva desde otra carpeta, el navegador la trata como una extensión distinta y no verá los datos guardados por la anterior.

**Desinstalar.** En `chrome://extensions` o `edge://extensions`, pulsa **Quitar** en la tarjeta de la extensión. Al quitarla se borran también los datos que guarda en el navegador, así que exporta antes lo que necesites conservar.

## Uso en una investigación

Abre una pestaña nueva para cada flujo. Tras instalar o actualizar, recarga la página para que el observador esté presente desde el comienzo. Navega hasta el checkout y pulsa **Analizar pestaña**. El historial técnico se agrupa por pestaña y puede abarcar los últimos 30 minutos. **Nueva investigación** limpia la vista del informe. Cerrar la pestaña libera sus registros temporales.

El **resolvedor especializado** está marcado inicialmente. Desmárcalo para trabajar exclusivamente con material ya observado. La lectura de un archivo es local. La entrada manual admite enlaces, texto técnico y respuestas JSON. Para conservar la huella binaria del original, utiliza la entrada de archivo.

Si faltan datos en el DOM, abre **Red** en las herramientas de desarrollo, activa **Conservar registro**, reproduce la navegación y exporta un HAR con el contenido necesario. El HAR original puede contener datos personales y credenciales. La extensión lee hasta 12 MB por archivo y examina hasta 5.000 entradas del HAR. La ficha puede mostrar hasta 350 hallazgos únicos.

## Pasarelas y alcance

| Pasarela | Qué puede obtenerse cuando está expuesto |
| --- | --- |
| Stripe | Sesiones, Payment Links, cuentas conectadas, referencias de pago y descriptor. El observador reconoce respuestas concretas de inicialización. El resolvedor puede consultar Stripe con los parámetros públicos presentes. |
| Redsys | Decodificación local de un bloque de parámetros en texto o JSON y campos de comercio, terminal, pedido, moneda e importe. La lectura no verifica la firma del comercio. |
| PayPal | Enlaces públicos y valores del SDK como `merchant-id` y `client-id`. Un `payer_id` suelto queda excluido de la cuenta del comercio. |
| SumUp | Página pública y datos visibles. **Permitir consulta activa controlada** es una opción separada, desactivada inicialmente. Puede consumir un intento o registrar una tentativa fallida. |
| Revolut, Square y Mollie | Página pública compatible, metadatos del enlace, datos estructurados o de red disponibles. |
| Adyen y Mercado Pago | Detección pasiva. Adyen reconoce referencias PSP y enlaces Pay by Link. Mercado Pago identifica dominios compatibles y la preferencia `pref_id` del enlace de checkout. |
| Braintree, Checkout.com, Paycomet, Worldline / Ingenico, Worldpay | Detección pasiva por dominios o señales específicas. La evidencia disponible determina el detalle obtenido. |
| Nord Payments, CoinGate, Lydia, Klarna y Amazon Pay | Detección de infraestructura, orquestación o métodos disponibles según la integración observada. |

Referencias de formato de los nuevos enlaces [Adyen Pay by Link](https://docs.adyen.com/api-explorer/Checkout/64/get/paymentLinks/%28linkId%29) y [preferencias de Mercado Pago](https://www.mercadopago.com.ar/developers/en/reference/online-payments/checkout-pro-preferences/get-preference/get).

## Cómo interpretar la ficha

- Empieza por **Merchant / Account ID**, **Payment / Transaction ID**, pedido, sesión y descriptor. Revisa el campo de origen antes de utilizar un identificador en un requerimiento. El informe conserva la ruta de los hallazgos estructurados cuando está disponible.
- **Directo** significa que el valor figuraba en un campo o patrón reconocido. **Candidato** indica una inferencia contextual. La **cobertura** mide cantidad y tipo de indicadores. El proveedor destacado resume la evidencia técnica, que puede incluir servicios auxiliares.
- En un checkout con varios intermediarios, los identificadores sin asociación específica quedan disponibles en el inventario. Los objetivos técnicos pueden aparecer sin referencia asociada. La presencia de un SDK, una opción de pago o un dominio antifraude por sí sola no acredita una operación completada.
- El importe conserva su valor literal. Se añade la conversión de unidades mínimas para campos reconocidos Stripe o Redsys cuando hay una sola divisa compatible. La etiqueta **valor de origen** indica que debes comprobar la escala contra la fuente.

## Informes

| Formato | Uso |
| --- | --- |
| HTML | Informe autónomo con logo integrado, comercio y operación, indicadores prioritarios, infraestructura, posibles destinatarios, inventario y trazabilidad. Para PDF, abre el HTML, pulsa **Imprimir** y selecciona **Guardar como PDF**. |
| CSV | Inventario completo de indicadores para hoja de cálculo. Incluye procedencia, ruta y valor observado. UTF-8 con BOM y punto y coma. Los valores con prefijos de fórmula se protegen como texto. |
| JSON | Resultado estructurado completo para análisis posterior, con metadatos, indicadores, advertencias y huellas. |
| TXT | Resumen para notas o anexos, con referencias operativas, hallazgos, origen y huellas. |

Los filtros afectan a la consulta en pantalla. Las exportaciones incluyen todos los hallazgos. El SHA-256 de la entrada se calcula sobre el texto analizado en UTF-8 o sobre el objeto de captura serializado. Cuando se selecciona un archivo, se calcula además el SHA-256 de sus bytes exactos, incluido un posible BOM. Un hash permite verificar integridad respecto de esos bytes. La autenticidad del contenido requiere contrastar su procedencia.

## Permisos, almacenamiento y pruebas

La extensión usa `activeTab` y `scripting` para la adquisición solicitada, `webRequest` y acceso a todos los sitios (`<all_urls>`) para observar las solicitudes que la página de pago hace a otros dominios, y `storage.session` (permiso `storage`) para mantener temporalmente hasta 180 eventos de red y 24 respuestas estructuradas por pestaña. El observador especializado procesa en memoria determinadas respuestas Stripe, descarta ramas de comprador y conserva una selección de campos. Los resolvedores habilitados pueden contactar con la pasarela. La extensión carece de servidor propio y de telemetría.

Con Node.js moderno, desde el directorio que contiene el manifiesto:

```bash
node --test tests/*.test.js
```

Las pruebas utilizan datos ficticios y simulaciones de red. Cubren los adaptadores históricos, importación HAR, respuestas saneadas, roles de infraestructura, importes, referencias multipasarela, concurrencia del observador y generación de informes. La disponibilidad real de campos depende del proveedor, de la página y de las respuestas observables en esa sesión.

Licencia MIT. Consulta [LICENSE](LICENSE), [avisos de terceros](THIRD_PARTY_NOTICES.md) e [historial de versiones](CHANGELOG.md).
