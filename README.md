# RASTRO-PAYINT

**RASTRO-PAYINT v0.10.0** es una extensión OSINT para Chrome, Edge y otros navegadores Chromium orientada al análisis de **pasarelas de pago y checkouts antes de confirmar una compra**.

Su finalidad es ayudar a un investigador a responder preguntas operativas como:

- ¿qué proveedor de pago está interviniendo?;
- ¿qué comercio o marca aparece asociado al checkout?;
- ¿existe un `merchant/account ID` reutilizable como pivote?;
- ¿qué descriptor bancario, web, correo o teléfono comercial expone la pasarela?;
- ¿qué identificadores de sesión, pedido o pago pueden servir para correlación o para un requerimiento al proveedor?;
- ¿qué importe, moneda, producto o país declara el flujo de pago?

Forma parte de **RASTRO — Kit de Investigación de Fuentes Abiertas**. Creado por **S3GAD3**.

> RASTRO-PAYINT no atribuye por sí sola identidad, titularidad ni responsabilidad. Los hallazgos deben corroborarse con otras fuentes, documentación bancaria y, cuando proceda, requerimientos formales al proveedor de pagos.

## Vista de la herramienta

![Captura demostrativa de RASTRO-PAYINT](docs/rastro-payint-demo.png)

*Captura con datos ficticios. Sólo muestra el tipo de información que puede aparecer cuando el proveedor la expone.*

## Qué hace

RASTRO-PAYINT combina cuatro capas de análisis:

1. **DOM vivo**: examina la página que realmente ve el investigador, no sólo el código fuente inicial.
2. **Tráfico de red priorizado**: identifica solicitudes relacionadas con checkout, pagos, pasarelas, riesgo y métodos alternativos.
3. **Observador profundo**: para endpoints expresamente permitidos, procesa respuestas estructuradas en memoria y conserva únicamente una lista blanca de campos comerciales o transaccionales útiles.
4. **Resolvedores especializados**: aplica lógica específica cuando reconoce proveedores compatibles.

La extensión intenta separar la **atribución comercial** de la mera evidencia técnica. Que aparezca un script o servicio de riesgo no significa automáticamente que esa empresa sea el beneficiario del pago.

## Datos que puede recuperar

Dependiendo del proveedor y de lo que el checkout exponga, puede identificar:

| Dato | Utilidad investigativa |
| --- | --- |
| Merchant / Account ID | Pivote directo ante el proveedor de pagos |
| Nombre comercial / razón social | Identificación del comercio |
| Descriptor bancario | Correlación con cargos y extractos |
| Web o dominio comercial | Pivotado OSINT y relación con la tienda |
| Correo / teléfono de soporte | Contactos reutilizables como pivotes |
| País | Orientación jurisdiccional |
| Checkout / Session ID | Correlación técnica de la sesión |
| Order / Payment / Transaction ID | Identificación de la operación cuando está expuesta |
| Producto, importe y moneda | Contexto económico de la operación |
| Proveedor y función | Procesador, orquestador, riesgo o método alternativo |

La ausencia de un campo **no demuestra que el dato no exista**. Puede estar disponible únicamente para el PSP, adquirente o comercio autenticado.

## Instalación

No requiere Python, Node.js ni consola para utilizarla.

1. Descarga o clona este repositorio.
2. Si has descargado el ZIP, descomprímelo.
3. Abre en Chrome `chrome://extensions` o en Edge `edge://extensions`.
4. Activa **Modo de desarrollador**.
5. Pulsa **Cargar descomprimida / Cargar desempaquetado**.
6. Selecciona la carpeta que contiene `manifest.json`.
7. Fija **RASTRO-PAYINT** en la barra del navegador para tenerla accesible durante la investigación.

### Después de actualizar la extensión

La v0.10.0 instala el observador profundo desde el inicio de la navegación. Después de instalar o actualizar RASTRO-PAYINT, **recarga la página investigada antes de repetir el checkout**.

## Uso operativo para investigadores

### Caso habitual: analizar una tienda antes del pago

1. Abre la web investigada de forma normal.
2. Selecciona el producto o servicio y avanza por el proceso de compra.
3. Llega al **último paso anterior a confirmar el pago**.
4. No pulses el botón que confirma la compra.
5. Abre RASTRO-PAYINT desde la barra del navegador.
6. En **Pestaña activa**, deja marcado **Resolvedor especializado**.
7. Pulsa **Analizar pestaña**.
8. Empieza siempre por la **Ficha operativa de atribución**.
9. Revisa después **Pivotes prioritarios**, **Objetivos técnicos para requerimiento** e **Indicadores**.
10. Exporta el resultado en **TXT, JSON o HTML** si necesitas conservarlo en tu expediente de trabajo.

### Importante: no usar “Ver código fuente”

Ejecuta RASTRO-PAYINT sobre la **pestaña normal del checkout**. Muchos comercios modernos construyen la pasarela dinámicamente con JavaScript; `view-source:` sólo muestra el HTML inicial y puede perder la información que aparece después.

### Cuándo ejecutar el análisis

El mejor momento suele ser cuando ya aparecen:

- importe y producto;
- formulario o iframe de tarjeta;
- botones PayPal, Stripe, SumUp, etc.;
- último botón de “Pagar”, “Confirmar”, “Comprar” o equivalente.

No es necesario completar el pago para analizar el flujo.

## Cómo leer el informe

### Ficha operativa de atribución

Es el resumen principal. Prioriza datos que pueden servir para identificar el comercio o correlacionar la operación:

- `Merchant/Account ID`;
- nombre comercial o razón social;
- descriptor bancario;
- dominio y contactos comerciales;
- país;
- identificadores de checkout, pedido o pago;
- producto, importe y moneda.

### Pivotes prioritarios

RASTRO-PAYINT ordena los indicadores más útiles para continuar la investigación. Un `acct_*`, `merchant_id`, `checkout/session ID` o descriptor suele tener más valor operativo que la mera presencia de una librería JavaScript.

### Objetivos técnicos para requerimiento

Relaciona proveedores observados con identificadores que podrían ser útiles para una solicitud formal. Es sólo una ayuda de correlación: **no presupone que cualquier ID observado sea necesariamente un identificador nativo conocido por ese proveedor**.

### Evidencia técnica

Muestra las URLs, endpoints y artefactos que justifican la clasificación. Sirve para comprobar de dónde salió cada conclusión y evitar que la ficha superior se convierta en una “caja negra”.

## Proveedores y modos

| Proveedor | Estado actual |
| --- | --- |
| Stripe | DOM + red + observación profunda de respuestas permitidas + resolvedor |
| SumUp | Página pública; modo activo opcional y desactivado por defecto |
| PayPal / Braintree | Detección de SDK, enlaces e indicadores expuestos |
| Redsys | Decodificación local de parámetros visibles |
| Revolut | Análisis de perfiles/enlaces públicos compatibles |
| Square | Detección y extracción de datos visibles |
| Mollie | Detección y extracción desde checkout público |
| Checkout.com | Detección de procesado/riesgo según evidencia observada |
| Nord Payments | Clasificación de orquestación/capa de pago |
| CoinGate | Detección como integración/método disponible |
| Adyen, Klarna, Lydia y otros | Detección pasiva cuando aparecen en DOM, red, JSON o HAR |

Los proveedores cambian con frecuencia sus estructuras. Un adaptador puede dejar de recuperar un campo sin que el resto de la extensión deje de funcionar.

## Stripe: observador profundo

En v0.10.0 el navegador puede observar respuestas estructuradas de Stripe correspondientes a endpoints seleccionados, como:

- `payment_pages/.../init`;
- `payment_pages/...`;
- `elements/sessions`.

La respuesta se procesa **en memoria**. El cuerpo completo no se almacena. Sólo se transmiten al analizador campos incluidos en una lista blanca relacionada con atribución comercial, importes e identificadores técnicos.

Este enfoque evita repetir innecesariamente una petición que el navegador ya ha realizado y reduce problemas de `rate limit` o diferencias de fingerprint.

## Protección de datos del comprador

RASTRO-PAYINT está diseñada para buscar información del **vendedor/comercio**, no del comprador.

El observador de red no almacena cuerpos POST, cookies ni cabeceras `Authorization`. La extensión no necesita leer los valores introducidos en formularios para realizar su análisis.

Antes de conservar información estructurada se eliminan o descartan, entre otros:

- número de tarjeta / PAN;
- CVV / CVC;
- contraseñas y secretos;
- `client_secret` y tokens sensibles;
- datos de `payment_method`;
- datos de cliente/comprador;
- billing / shipping y direcciones personales;
- correos asociados al comprador, cuenta, recibo o facturación.

Los correos sólo se elevan como candidatos comerciales cuando aparecen en un contexto como **support, contacto, merchant, seller, empresa o comercio**, o en campos estructurados equivalentes.

## Permisos del navegador

El `manifest.json` solicita:

- `activeTab`: analizar la pestaña seleccionada por el investigador;
- `scripting`: ejecutar la lógica necesaria de análisis;
- `webRequest`: observar metadatos de solicitudes relacionadas con el checkout;
- `storage`: conservar temporalmente evidencia saneada durante la sesión;
- `<all_urls>`: poder reconocer recursos de pago cargados desde dominios distintos al de la tienda.

El acceso amplio de host es necesario porque una web puede cargar Stripe, PayPal, Checkout.com, Nord Payments u otro PSP desde un dominio externo. La extensión no utiliza telemetría propia.

## Uso de HAR o archivos

También puede analizar HAR, JSON, HTML o TXT.

Para obtener un HAR manualmente:

1. Abre DevTools (`F12`).
2. Entra en **Network / Red**.
3. Activa **Preserve log / Conservar registro**.
4. Repite la navegación hasta el checkout sin confirmar el pago.
5. Exporta el HAR.
6. Impórtalo en la pestaña **HAR o archivo** de RASTRO-PAYINT.

Un HAR puede contener más información de la necesaria. Debe manejarse conforme a los procedimientos de custodia, necesidad y minimización aplicables.

## Exportación y trazabilidad

La extensión permite exportar:

- **TXT**: lectura rápida y anexos de trabajo;
- **JSON**: conserva la estructura del análisis;
- **HTML**: informe visual y portable.

Los informes incluyen un **SHA-256 de la entrada original procesada**, útil para documentar qué contenido fue sometido al análisis.

## Limitaciones

- Un identificador técnico no equivale automáticamente a la identidad jurídica del beneficiario.
- Marketplaces y orquestadores pueden separar vendedor, plataforma, PSP y adquirente.
- Algunos datos sólo pueden obtenerse mediante requerimiento al proveedor de pagos.
- La presencia de un servicio antifraude no demuestra que ese proveedor procese o reciba el pago.
- La herramienta puede producir candidatos o falsos positivos; siempre deben comprobarse contra la evidencia original.
- Los formatos internos de los proveedores pueden cambiar sin previo aviso.
- RASTRO-PAYINT no sustituye procedimientos de adquisición forense ni requerimientos legales.

## Uso responsable

Utiliza la herramienta únicamente en investigaciones, pruebas o sistemas para los que dispongas de autorización suficiente. No debe emplearse para capturar credenciales, datos bancarios del comprador ni para efectuar pagos no autorizados.

## Pruebas de desarrollo

El repositorio incluye pruebas para Stripe, SumUp, Redsys, PayPal SDK, tráfico de red, minimización de datos y observación profunda.

```bash
node tests/integration.test.js
node tests/network.test.js
node tests/v010.test.js
```

No es necesario ejecutar estas pruebas para utilizar la extensión.

## Referencia conceptual y terceros

El concepto de resolvedores por proveedor toma como referencia pública el proyecto **ShopOSINT** de `redsecurityfr`. RASTRO-PAYINT está implementada de forma independiente y no incorpora código fuente de ShopOSINT.

Consulta `THIRD_PARTY_NOTICES.md` para más información. Las marcas Stripe, PayPal, SumUp, Checkout.com y las restantes pertenecen a sus respectivos titulares. Este proyecto no está afiliado ni respaldado por esos proveedores.

## Licencia

Publicado bajo **MIT License**.

Consulta [LICENSE](LICENSE).

---

**RASTRO — Kit de Investigación de Fuentes Abiertas**  
Creado por **S3GAD3**
