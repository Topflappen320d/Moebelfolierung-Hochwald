/* Möbelfolierung Hochwald – Skript
   Keine externen Bibliotheken, kein Tracking.
   Einzige externe Aufrufe: Routing/Geocoding (nur im Kalkulator, nach Klick)
   und das Formular (Formulardienst). */

(function () {
  "use strict";

  // ---------- Einstellungen ----------
  const CONFIG = {
    // Formulardienst: Web3Forms. Der Access Key ist für Formulare im Browser vorgesehen.
    FORM_ENDPOINT: "https://api.web3forms.com/submit",
    WEB3FORMS_KEY: "8228407a-d5ff-4ad3-a4cd-3da2a693748d",
    // Kontakt-Mail für den Fallback (mailto)
    CONTACT_MAIL: "info@moebelfolierung-hochwald.com",
    // Startpunkt der Fahrt: Zum Kaisergarten 16, 54426 Neunkirchen (Hunsrück)
    START: { lat: 49.74834, lon: 6.94230, label: "54426 Neunkirchen (Hunsrück)" },
    // Preise
    PRICE_FOIL_M2: 60,        // € pro m², pauschal, Verschnitt enthalten
    PRICE_HOUR: 90,           // € pro Stunde Arbeitszeit
    M2_PER_HOUR: 1.25,        // Leistung: ca. 10 m² pro 8-Stunden-Tag
    HOURS_PER_DAY: 8,
    PRICE_MATERIAL: 25,       // Verbrauchsmaterialpauschale
    PRICE_ORDER: 20,          // Bestell- und Versandkostenpauschale
    PRICE_KM: 0.70,           // € pro km, Hin- und Rückweg, pro Arbeitstag
    PRICE_MINUTE: 0.75        // € pro Minute, Hin- und Rückweg, pro Arbeitstag
  };

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  // ---------- Hilfen für localStorage (immer mit try/catch) ----------
  function storeGet(key) { try { return window.localStorage.getItem(key); } catch (e) { return null; } }
  function storeSet(key, val) { try { window.localStorage.setItem(key, val); } catch (e) { /* ignorieren */ } }

  // ---------- Bereichsmenü (Knopf öffnet die Kacheln) ----------
  function initNav() {
    const btn = $(".menu-btn");
    const panel = $(".menu-panel");
    if (!btn || !panel) return;
    const setOpen = (open) => {
      panel.classList.toggle("open", open);
      btn.setAttribute("aria-expanded", open ? "true" : "false");
    };
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      setOpen(!panel.classList.contains("open"));
    });
    document.addEventListener("click", (e) => {
      if (!panel.contains(e.target) && e.target !== btn) setOpen(false);
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") setOpen(false);
    });
  }

  // ---------- Umschalter Mobil / PC ----------
  function applyView(mode) {
    document.body.classList.toggle("view-desktop", mode === "desktop");
  }
  // Beim Öffnen der Seite fragen: Mobil- oder PC-Ansicht. Bei jedem Seitenaufruf.
  function initViewPopup() {
    // Auswahl merken: das Pop-up erscheint nur beim ersten Besuch.
    const saved = storeGet("mfh-view");
    if (saved === "mobile" || saved === "desktop") {
      applyView(saved);
      return;
    }
    const phone = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="2" width="12" height="20" rx="2"/><line x1="11" y1="18" x2="13" y2="18"/></svg>';
    const monitor = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="3" width="20" height="13" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="16" x2="12" y2="21"/></svg>';
    const box = document.createElement("div");
    box.className = "view-popup";
    box.setAttribute("role", "dialog");
    box.setAttribute("aria-modal", "true");
    box.setAttribute("aria-labelledby", "view-popup-title");
    box.innerHTML =
      '<div class="view-popup-card">' +
      '<h2 id="view-popup-title">Wie möchtest du die Seite ansehen?</h2>' +
      '<div class="view-popup-buttons">' +
      '<div class="view-option">' + phone + '<button type="button" class="btn" data-view="mobile">Mobile Ansicht</button></div>' +
      '<div class="view-option">' + monitor + '<button type="button" class="btn ghost" data-view="desktop">PC-Ansicht</button></div>' +
      '</div></div>';
    document.body.appendChild(box);
    box.querySelectorAll("button[data-view]").forEach((b) => {
      b.addEventListener("click", () => {
        storeSet("mfh-view", b.dataset.view);
        applyView(b.dataset.view);
        box.remove();
      });
    });
  }

  // ---------- Galerie-Lightbox ----------
  function initLightbox() {
    const links = $$("[data-lightbox]");
    if (!links.length) return;
    const box = document.createElement("div");
    box.className = "lightbox";
    box.setAttribute("role", "dialog");
    box.setAttribute("aria-modal", "true");
    box.innerHTML = '<button class="lb-close" aria-label="Schließen">×</button>' +
      '<button class="lb-prev" aria-label="Zurück">‹</button>' +
      '<img alt="">' +
      '<button class="lb-next" aria-label="Weiter">›</button>';
    document.body.appendChild(box);
    const img = $("img", box);
    let idx = 0;
    function show(i) {
      idx = (i + links.length) % links.length;
      img.src = links[idx].href;
      img.alt = links[idx].dataset.alt || "";
    }
    links.forEach((a, i) => a.addEventListener("click", (e) => { e.preventDefault(); show(i); box.classList.add("open"); }));
    $(".lb-close", box).addEventListener("click", () => box.classList.remove("open"));
    $(".lb-prev", box).addEventListener("click", () => show(idx - 1));
    $(".lb-next", box).addEventListener("click", () => show(idx + 1));
    box.addEventListener("click", (e) => { if (e.target === box) box.classList.remove("open"); });
    document.addEventListener("keydown", (e) => {
      if (!box.classList.contains("open")) return;
      if (e.key === "Escape") box.classList.remove("open");
      if (e.key === "ArrowLeft") show(idx - 1);
      if (e.key === "ArrowRight") show(idx + 1);
    });
  }

  // ---------- Kalkulator ----------
  // Auswahl für den Kunden (hat keinen Einfluss auf den Preis, nur Orientierung)
  const BEREICH_OPTIONS = ["Möbelfront", "Arbeitsplatte", "Wand", "Küche", "Badezimmer", "Fliesen", "Sichtschutz (Fenster)"];
  const DEKOR_OPTIONS = ["Noch offen", "Holz", "Stein", "Textil", "Unifarben", "Stahl & Metall", "Organisch"];

  const fmt = (n) => n.toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " €";

  function addRow(tbody, values) {
    const tr = document.createElement("tr");
    tr.innerHTML =
      '<td><label class="sr-only">Anzahl</label><input type="number" class="qty" min="1" step="1" value="' + (values.qty || 1) + '"></td>' +
      '<td><label class="sr-only">Breite in cm</label><input type="number" class="dim w" min="1" step="1" placeholder="Breite cm" value="' + (values.w || "") + '"></td>' +
      '<td><label class="sr-only">Höhe in cm</label><input type="number" class="dim h" min="1" step="1" placeholder="Höhe cm" value="' + (values.h || "") + '"></td>' +
      '<td><label class="sr-only">Bereich</label><select class="bereich">' + BEREICH_OPTIONS.map((o) => '<option value="' + o + '">' + o + '</option>').join("") + '</select></td>' +
      '<td><label class="sr-only">Dekor-Kategorie</label><select class="dekor">' + DEKOR_OPTIONS.map((o) => '<option value="' + o + '">' + o + '</option>').join("") + '</select></td>' +
      '<td><button type="button" class="rm" aria-label="Zeile entfernen">×</button></td>';
    tbody.appendChild(tr);
    $(".rm", tr).addEventListener("click", () => {
      tr.remove();
      if (!tbody.querySelector("tr:not(.ghost-tr)")) addRow(tbody, { qty: 1 });
      ensureGhost(tbody);
      updateArea();
    });
    $$("input", tr).forEach((i) => i.addEventListener("input", updateArea));
  }

  // Eine ausgegraute Zeile am Ende, nur zur Anzeige (nicht anklickbar).
  // Sie wird durch den Button „+ Element hinzufügen“ zu einer echten Zeile.
  function ensureGhost(tbody) {
    $$(".ghost-tr", tbody).forEach((r) => r.remove());
    const tr = document.createElement("tr");
    tr.className = "ghost-tr";
    tr.setAttribute("aria-hidden", "true");
    tr.innerHTML =
      '<td><input type="number" class="qty" value="1" disabled></td>' +
      '<td><input type="number" class="dim" placeholder="Breite cm" disabled></td>' +
      '<td><input type="number" class="dim" placeholder="Höhe cm" disabled></td>' +
      '<td><select disabled>' + BEREICH_OPTIONS.map((o) => '<option>' + o + '</option>').join("") + '</select></td>' +
      '<td><select disabled>' + DEKOR_OPTIONS.map((o) => '<option>' + o + '</option>').join("") + '</select></td>' +
      '<td></td>';
    tbody.appendChild(tr);
  }

  function readRows() {
    const rows = [];
    $$("#elemente tbody tr:not(.ghost-tr)").forEach((tr) => {
      const qty = parseFloat($(".qty", tr).value) || 0;
      const w = parseFloat($(".w", tr).value) || 0;
      const h = parseFloat($(".h", tr).value) || 0;
      const bereich = $(".bereich", tr) ? $(".bereich", tr).value : "";
      const dekor = $(".dekor", tr) ? $(".dekor", tr).value : "";
      rows.push({ qty, w, h, bereich, dekor, m2: (qty * w * h) / 10000 });
    });
    return rows;
  }

  function updateArea() {
    const rows = readRows();
    const area = rows.reduce((s, r) => s + r.m2, 0);
    const el = $("#flaeche-anzeige");
    if (el) el.textContent = area.toFixed(2).replace(".", ",") + " m²";
    return area;
  }

  async function geocode(addr) {
    const params = new URLSearchParams({ format: "json", limit: "1", countrycodes: "de", street: addr.street, postalcode: addr.plz, city: addr.ort });
    const url = "https://nominatim.openstreetmap.org/search?" + params.toString();
    const res = await fetch(url, { headers: { "Accept": "application/json" } });
    if (!res.ok) throw new Error("geocode");
    const data = await res.json();
    if (!data.length) throw new Error("nicht gefunden");
    return { lat: parseFloat(data[0].lat), lon: parseFloat(data[0].lon) };
  }

  async function route(from, to) {
    const url = "https://router.project-osrm.org/route/v1/driving/" +
      from.lon + "," + from.lat + ";" + to.lon + "," + to.lat + "?overview=false";
    const res = await fetch(url);
    if (!res.ok) throw new Error("route");
    const data = await res.json();
    if (!data.routes || !data.routes.length) throw new Error("keine Route");
    return { km: data.routes[0].distance / 1000, min: data.routes[0].duration / 60 };
  }

  function calcCosts(area, travel) {
    const hours = area / CONFIG.M2_PER_HOUR;
    const days = area > 0 ? Math.max(1, Math.ceil(hours / CONFIG.HOURS_PER_DAY)) : 0;
    const foil = area * CONFIG.PRICE_FOIL_M2;
    const labour = hours * CONFIG.PRICE_HOUR;
    const material = area > 0 ? CONFIG.PRICE_MATERIAL : 0;
    const order = area > 0 ? CONFIG.PRICE_ORDER : 0;
    let travelKm = 0, travelMin = 0, travelCost = 0;
    if (travel && area > 0) {
      travelKm = 2 * travel.km * days;      // Hin- und Rückweg je Arbeitstag
      travelMin = 2 * travel.min * days;
      travelCost = travelKm * CONFIG.PRICE_KM + travelMin * CONFIG.PRICE_MINUTE;
    }
    const total = foil + labour + material + order + travelCost;
    return { area, hours, days, foil, labour, material, order, travelKm, travelMin, travelCost, total };
  }

  function renderResult(c, travelNote) {
    const out = $("#ergebnis");
    if (!out) return;
    const rows = [
      ["Folie (" + c.area.toFixed(2).replace(".", ",") + " m² × " + CONFIG.PRICE_FOIL_M2 + " €, Verschnitt inklusive)", c.foil],
      ["Arbeitszeit (ca. " + c.hours.toFixed(1).replace(".", ",") + " Std. × " + CONFIG.PRICE_HOUR + " €)", c.labour],
      ["Verbrauchsmaterialpauschale", c.material],
      ["Bestell- und Versandkostenpauschale", c.order],
      ["Fahrtkosten (" + c.days + " Arbeitstag(e), ca. " + Math.round(c.travelKm) + " km / " + Math.round(c.travelMin) + " Min.)", c.travelCost]
    ];
    // Kunde sieht nur eine grobe Preisrichtung, keine Kalkulation.
    // Die Aufschlüsselung geht unten in die Anfrage an dich (verstecktes Feld).
    const rounded = Math.round(c.total / 10) * 10;
    let html = '<p style="margin:0 0 6px;font-size:.95rem;color:var(--ink-soft)">Grobe Preisrichtung</p>';
    html += '<p style="margin:0 0 12px;font-size:1.9rem;font-weight:700;color:var(--blue-dark)">ca. ' + rounded.toLocaleString("de-DE") + ' €</p>';
    html += '<div class="notice warn" style="margin:0 0 10px"><strong>Wichtig:</strong> Ein verbindlicher Preis kann erst nach Sichtung des Objektes vereinbart werden. Der Betrag ist eine unverbindliche, grobe Richtung.</div>';
    html += '<p class="hint">Die Angabe enthält Material, Arbeitszeit, Pauschalen und Fahrt. Netto, ohne Umsatzsteuer (Kleinunternehmer).</p>';
    if (travelNote) html += '<p class="hint">' + travelNote + '</p>';
    out.innerHTML = html;
    out.hidden = false;
    $("#anfrage-zusammenfassung").value = buildSummary(c);
  }

  function buildSummary(c) {
    const rows = readRows().filter((r) => r.m2 > 0);
    let s = "PREISRICHTUNG (unverbindliche Schätzung)\n";
    s += "Elemente:\n";
    rows.forEach((r) => { s += "- " + r.qty + " × " + r.w + " × " + r.h + " cm (" + r.m2.toFixed(3).replace(".", ",") + " m²) | Bereich: " + r.bereich + " | Dekor-Kategorie: " + r.dekor + "\n"; });
    s += "Gesamtfläche: " + c.area.toFixed(2).replace(".", ",") + " m²\n";
    s += "Folie: " + fmt(c.foil) + "\nArbeitszeit: " + fmt(c.labour) + "\nMaterial: " + fmt(c.material) + "\nVersand/Bestellung: " + fmt(c.order) + "\nFahrt: " + fmt(c.travelCost) + "\nGesamt (geschätzt): " + fmt(c.total) + "\n";
    return s;
  }

  async function calculate(e) {
    if (e) e.preventDefault();
    const area = updateArea();
    const errBox = $("#rechner-fehler");
    errBox.textContent = "";
    if (area <= 0) { errBox.textContent = "Bitte mindestens ein Element mit Breite und Höhe eingeben."; return; }
    const addr = {
      street: ($("#strasse").value || "").trim(),
      plz: ($("#plz").value || "").trim(),
      ort: ($("#ort").value || "").trim()
    };
    const addrComplete = addr.street.length >= 3 && /^\d{5}$/.test(addr.plz) && addr.ort.length >= 2;
    const btn = $("#berechnen");
    btn.disabled = true; btn.textContent = "Berechne …";
    let travel = null, note = "";
    if (addrComplete) {
      try {
        const to = await geocode(addr);
        travel = await route(CONFIG.START, to);
      } catch (err) {
        note = "Die Fahrtstrecke konnte nicht automatisch ermittelt werden. Die Fahrtkosten sind daher nicht enthalten. Ich nenne sie dir gern in der Anfrage.";
      }
    } else {
      note = "Bitte Straße und Hausnummer, PLZ und Ort vollständig eingeben. Nur dann lässt sich die Fahrtstrecke richtig berechnen.";
    }
    const c = calcCosts(area, travel);
    renderResult(c, note);
    btn.disabled = false; btn.textContent = "Preis kalkulieren";
    $("#ergebnis").scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  function initCalculator() {
    const tbody = $("#elemente tbody");
    if (!tbody) return;
    addRow(tbody, { qty: 1 });
    ensureGhost(tbody);
    $("#zeile-hinzufuegen").addEventListener("click", () => { addRow(tbody, { qty: 1 }); ensureGhost(tbody); updateArea(); });
    $("#berechnen").addEventListener("click", calculate);
    updateArea();
  }

  // ---------- Bilder vor dem Versand verkleinern ----------
  function resizeImage(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, 1600 / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
        URL.revokeObjectURL(url);
        canvas.toBlob((blob) => {
          if (!blob) { reject(new Error("blob")); return; }
          const name = (file.name || "foto").replace(/\.[^.]+$/, "") + ".jpg";
          resolve(new File([blob], name, { type: "image/jpeg" }));
        }, "image/jpeg", 0.82);
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("nicht lesbar")); };
      img.src = url;
    });
  }

  // ---------- Formulare ----------
  function setStatus(form, text, ok) {
    const s = $(".form-status", form);
    if (!s) return;
    s.textContent = text;
    s.className = "form-status " + (ok ? "" : "error");
  }

  function initForms() {
    $$("form[data-form]").forEach((form) => {
      form.addEventListener("submit", async (e) => {
        e.preventDefault();
        const agb = $("input[name=agb]", form);
        if (agb && !agb.checked) { setStatus(form, "Bitte stimme den AGB zu, bevor du die Anfrage absendest.", false); return; }
        if (!form.checkValidity()) { form.reportValidity(); return; }

        const data = new FormData(form);
        // Fotos vor dem Versand verkleinern (spart Datenvolumen)
        const photoInput = $("input[type=file][name=fotos]", form);
        data.delete("fotos");
        if (photoInput && photoInput.files && photoInput.files.length) {
          for (const f of Array.from(photoInput.files).slice(0, 8)) {
            try { data.append("fotos", await resizeImage(f)); } catch (err) { data.append("fotos", f); }
          }
        }
        const endpoint = form.dataset.endpoint || CONFIG.FORM_ENDPOINT;
        const usesWeb3Forms = endpoint.indexOf("web3forms.com") !== -1;
        if (usesWeb3Forms) {
          data.append("access_key", CONFIG.WEB3FORMS_KEY);
          data.append("subject", data.get("betreff") || "Anfrage über die Website");
          data.append("from_name", "Möbelfolierung Hochwald Website");
        }

        // Fallback: kein Formulardienst eingetragen -> Mail-Programm öffnen
        if (!usesWeb3Forms && endpoint.indexOf("PLATZHALTER") !== -1) {
          const subject = encodeURIComponent(data.get("betreff") || "Anfrage über die Website");
          let body = "";
          for (const [k, v] of data.entries()) { if (k !== "betreff" && k !== "agb") body += k + ": " + v + "\n"; }
          body += "\nAGB akzeptiert: ja\n";
          window.location.href = "mailto:" + CONFIG.CONTACT_MAIL + "?subject=" + subject + "&body=" + encodeURIComponent(body);
          setStatus(form, "Dein Mail-Programm öffnet sich mit der Anfrage. Falls nicht, schreib direkt an " + CONFIG.CONTACT_MAIL + ".", true);
          return;
        }

        const btn = $("button[type=submit]", form);
        btn.disabled = true;
        setStatus(form, "Wird gesendet …", true);
        try {
          const res = await fetch(endpoint, { method: "POST", body: data, headers: { "Accept": "application/json" } });
          if (res.ok) {
            form.reset();
            setStatus(form, "Danke! Deine Anfrage ist angekommen. Ich melde mich zeitnah bei dir.", true);
          } else {
            setStatus(form, "Das hat leider nicht geklappt. Bitte schreib direkt an " + CONFIG.CONTACT_MAIL + ".", false);
          }
        } catch (err) {
          setStatus(form, "Verbindung fehlgeschlagen. Bitte schreib direkt an " + CONFIG.CONTACT_MAIL + ".", false);
        } finally {
          btn.disabled = false;
        }
      });
    });
  }

  // ---------- Start ----------
  document.addEventListener("DOMContentLoaded", () => {
    initNav();
    initViewPopup();
    initLightbox();
    initCalculator();
    initForms();
    const y = $("#jahr");
    if (y) y.textContent = new Date().getFullYear();
  });
})();
