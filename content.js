(() => {
  "use strict";

  if (globalThis.__RASTRO_PAYINT_COLLECTOR__) return;
  globalThis.__RASTRO_PAYINT_COLLECTOR__ = true;

  const LIMIT = 2_500_000;
  const MAX_ITEMS = 1500;
  const attr = (node, name) => node?.getAttribute?.(name) || "";
  const absolute = value => {
    if (!value) return "";
    try { return new URL(value, location.href).href; } catch { return String(value); }
  };
  const clip = (value, max = 4000) => String(value ?? "").slice(0, max);

  const EMAIL_RX = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/ig;
  const SELLER_EMAIL_CUE = /(?:support|soporte|contact(?:o| us)?|merchant|seller|vendedor|business|empresa|comercio|atenci[oó]n al cliente|customer service|help|ayuda|legal|privacy|privacidad|terms|t[eé]rminos)/i;
  const BUYER_EMAIL_CUE = /(?:buyer|comprador|customer\b|billing|facturaci[oó]n|shipping|env[ií]o|payer|receipt|recibo|your email|tu correo|correo electr[oó]nico|email address|account|cuenta|login|sign[ -]?in|ses[ií]on|usuario|user|profile|perfil)/i;

  function sanitizeVisibleEmails(value) {
    const text = String(value ?? "");
    return text.replace(EMAIL_RX, (email, offset) => {
      const context = text.slice(Math.max(0, offset - 180), Math.min(text.length, offset + email.length + 180));
      return SELLER_EMAIL_CUE.test(context) && !BUYER_EMAIL_CUE.test(context) ? email : "[EMAIL_COMPRADOR_O_NO_ATRIBUIDO_REDACTADO]";
    });
  }

  function safeMeta() {
    return [...document.querySelectorAll("meta")].slice(0, 600).map(node => ({
      name: clip(attr(node, "name"), 200),
      property: clip(attr(node, "property"), 200),
      itemprop: clip(attr(node, "itemprop"), 200),
      content: clip(attr(node, "content"), 3000)
    })).filter(item => item.content && (item.name || item.property || item.itemprop));
  }

  function safeScripts() {
    return [...document.scripts].slice(0, 800).map(node => ({
      src: absolute(node.src),
      type: clip(node.type, 100),
      id: clip(node.id, 200),
      data: Object.fromEntries([...node.attributes]
        .filter(item => item.name.startsWith("data-") && !/(token|secret|card|cvc|cvv|password)/i.test(item.name))
        .slice(0, 50)
        .map(item => [item.name, clip(item.value, 2000)]))
    })).filter(item => item.src || item.id || Object.keys(item.data).length);
  }

  function structuredData() {
    const output = [];
    for (const node of [...document.querySelectorAll('script[type="application/ld+json"],script[type="application/json"]')].slice(0, 80)) {
      const text = clip(node.textContent, 250000);
      if (!text) continue;
      try { output.push(JSON.parse(text)); }
      catch { output.push({ raw_json_text: text }); }
    }
    const nextData = document.querySelector("#__NEXT_DATA__");
    if (nextData?.textContent) {
      try { output.push(JSON.parse(clip(nextData.textContent, 500000))); }
      catch { /* no-op */ }
    }
    return output;
  }

  function frameFacts() {
    return [...document.querySelectorAll("iframe")].slice(0, 300).map(node => ({
      src: absolute(attr(node, "src")),
      title: clip(attr(node, "title"), 500),
      name: clip(attr(node, "name"), 300),
      allow: clip(attr(node, "allow"), 500)
    })).filter(item => item.src || item.title || item.name);
  }

  function formFacts() {
    return [...document.forms].slice(0, 200).map(form => ({
      action: absolute(form.action),
      method: clip(form.method, 20).toUpperCase(),
      name: clip(form.name, 200),
      id: clip(form.id, 200),
      autocomplete: clip(attr(form, "autocomplete"), 50)
    }));
  }

  function paymentElements() {
    const selectors = [
      "[data-merchant-id]", "[data-client-id]", "[data-stripe]", "[data-stripe-key]",
      "[data-payment-link]", "[data-checkout-id]", "[data-location-id]", "[data-merchant-account]",
      "[data-paypal-button]", "[class*='stripe' i]", "[id*='stripe' i]", "[class*='paypal' i]",
      "[id*='paypal' i]", "[class*='adyen' i]", "[id*='adyen' i]", "[class*='braintree' i]"
    ];
    const nodes = [...document.querySelectorAll(selectors.join(","))].slice(0, 600);
    return nodes.map(node => {
      const attributes = {};
      for (const item of [...node.attributes].slice(0, 80)) {
        if (/(value|token|secret|card|cvc|cvv|password|authorization)/i.test(item.name)) continue;
        if (/^(data-|id$|class$|href$|src$|action$|name$)/i.test(item.name)) attributes[item.name] = clip(item.value, 1500);
      }
      return {
        tag: node.tagName?.toLowerCase() || "",
        attributes,
        text: clip(node.innerText || node.textContent || "", 1200)
      };
    }).filter(item => Object.keys(item.attributes).length || item.text);
  }

  function safeHtml() {
    const clone = document.documentElement.cloneNode(true);
    clone.querySelectorAll("input,textarea,select,option").forEach(control => {
      [...control.attributes].forEach(item => {
        if (/^(value|checked|selected|data-value)$/i.test(item.name) || /(card|cvc|cvv|password)/i.test(item.name)) control.removeAttribute(item.name);
      });
      control.textContent = "[CONTROL_REDACTADO]";
    });
    clone.querySelectorAll("[contenteditable=true]").forEach(node => { node.textContent = "[CONTENIDO_REDACTADO]"; });
    return sanitizeVisibleEmails(clone.outerHTML).slice(0, LIMIT);
  }

  function collect() {
    const nav = performance.getEntriesByType("navigation")[0];
    return {
      captureType: "active-tab",
      capturedAt: new Date().toISOString(),
      url: location.href,
      title: document.title,
      origin: location.origin,
      referrer: document.referrer || "",
      language: document.documentElement.lang || "",
      navigationType: nav?.type || "",
      meta: safeMeta(),
      scripts: safeScripts(),
      structuredData: structuredData(),
      iframes: frameFacts(),
      forms: formFacts(),
      paymentElements: paymentElements(),
      html: safeHtml(),
      visibleText: sanitizeVisibleEmails(document.body?.innerText || "").slice(0, LIMIT),
      resources: performance.getEntriesByType("resource").slice(-MAX_ITEMS).map(entry => entry.name),
      links: [...document.links].slice(0, MAX_ITEMS).map(link => link.href),
      privacy: {
        cookiesRead: false,
        storageRead: false,
        formValuesRedacted: true,
        paymentFieldsRead: false,
        buyerDataIntentionallyCollected: false
      }
    };
  }

  chrome.runtime.onMessage.addListener((message, _sender, respond) => {
    if (message?.type !== "RASTRO_COLLECT") return;
    try { respond({ ok: true, payload: collect() }); }
    catch (error) { respond({ ok: false, error: String(error) }); }
  });
})();
