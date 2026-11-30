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
    const btn = $(".menu > .menu-btn");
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

  // ---------- Ansicht umschalten: zwei Knöpfe Mobil / PC ----------
  function applyView(mode) {
    const desktop = mode === "desktop";
    document.body.classList.toggle("view-desktop", desktop);
    $$(".view-seg button[data-view]").forEach((b) => {
      const active = b.dataset.view === (desktop ? "desktop" : "mobile");
      b.setAttribute("aria-pressed", active ? "true" : "false");
    });
  }
  function initViewToggle() {
    applyView(storeGet("mfh-view") === "desktop" ? "desktop" : "mobile");
    $$(".view-seg button[data-view]").forEach((b) => {
      b.addEventListener("click", () => {
        storeSet("mfh-view", b.dataset.view);
        applyView(b.dataset.view);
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
  // Auswahl für den Kunden (hat keinen Einfluss auf den Preis, nur Orientierung)
  const BEREICH_OPTIONS = ["Wand/Wände", "Tür(en)", "Möbelfronten", "Spritzschutz", "Arbeitsplatte", "Kücheninsel", "Haushaltsgeräte", "Schreibtisch", "Tisch oder Theke", "Regale & Nischen", "Kopfteil", "Kleiderschrank", "Nachttisch", "Waschtischunterschrank", "Duschwand", "Badewannenverkleidung", "Badmöbel", "Spiegelrahmen", "Schranktüren", "Schuhschrank", "Konsolentisch", "Empfangstheke", "Bartheke", "Präsentationsregale", "Säulen", "Beschilderung", "Küche", "Badezimmer", "Fliesen", "Sichtschutz (Fenster)", "Sonstige"];
  const DEKOR_OPTIONS = ["Noch offen", "Holz", "Stein", "Textil", "Unifarben", "Stahl & Metall", "Organisch"];

  // Kleine Symbole (48er Raster, Linienstil wie auf der Kollektion-Seite)
  const ICONS = {
    wand: '<rect x="6" y="6" width="36" height="36" rx="2"/><line x1="6" y1="18" x2="42" y2="18"/><line x1="6" y1="30" x2="42" y2="30"/>',
    tuer: '<rect x="12" y="6" width="24" height="36" rx="2"/><circle cx="31" cy="25" r="1.5"/>',
    front: '<rect x="6" y="8" width="36" height="32" rx="2"/><line x1="24" y1="8" x2="24" y2="40"/>',
    spritz: '<rect x="8" y="10" width="32" height="24" rx="2"/><line x1="8" y1="40" x2="40" y2="40"/>',
    arbeit: '<rect x="6" y="20" width="36" height="6"/><line x1="12" y1="26" x2="12" y2="38"/><line x1="36" y1="26" x2="36" y2="38"/>',
    insel: '<rect x="10" y="14" width="28" height="12" rx="2"/><line x1="14" y1="26" x2="14" y2="38"/><line x1="34" y1="26" x2="34" y2="38"/>',
    haushalt: '<rect x="12" y="8" width="24" height="32" rx="3"/><circle cx="24" cy="22" r="5"/><line x1="12" y1="34" x2="36" y2="34"/>',
    schreib: '<rect x="6" y="10" width="36" height="22" rx="2"/><line x1="24" y1="32" x2="24" y2="40"/><line x1="16" y1="40" x2="32" y2="40"/>',
    tisch: '<rect x="6" y="16" width="36" height="4"/><line x1="12" y1="20" x2="12" y2="40"/><line x1="36" y1="20" x2="36" y2="40"/>',
    regal: '<rect x="8" y="6" width="32" height="10"/><rect x="8" y="19" width="32" height="10"/><rect x="8" y="32" width="32" height="10"/>',
    kopf: '<rect x="8" y="14" width="32" height="8" rx="2"/><rect x="6" y="22" width="36" height="14" rx="2"/>',
    kleider: '<line x1="24" y1="6" x2="24" y2="12"/><path d="M24 12 L10 34 H38 Z"/>',
    nacht: '<rect x="12" y="30" width="24" height="10" rx="2"/><line x1="24" y1="30" x2="24" y2="20"/><path d="M16 20 H32 L28 10 H20 Z"/>',
    waschtisch: '<ellipse cx="24" cy="26" rx="14" ry="6"/><line x1="6" y1="36" x2="42" y2="36"/>',
    dusch: '<line x1="16" y1="8" x2="16" y2="14"/><line x1="10" y1="14" x2="30" y2="14"/><line x1="14" y1="22" x2="14" y2="26"/><line x1="20" y1="22" x2="20" y2="26"/><line x1="26" y1="22" x2="26" y2="26"/><line x1="32" y1="22" x2="32" y2="26"/><line x1="17" y1="32" x2="17" y2="36"/><line x1="23" y1="32" x2="23" y2="36"/><line x1="29" y1="32" x2="29" y2="36"/>',
    wanne: '<rect x="6" y="20" width="36" height="14" rx="4"/><line x1="12" y1="34" x2="12" y2="40"/><line x1="36" y1="34" x2="36" y2="40"/>',
    badmoebel: '<rect x="8" y="14" width="32" height="26" rx="2"/><line x1="8" y1="22" x2="40" y2="22"/>',
    spiegel: '<rect x="8" y="6" width="32" height="36" rx="2"/><rect x="14" y="12" width="20" height="24"/>',
    schranktuer: '<rect x="8" y="6" width="32" height="36" rx="2"/><line x1="24" y1="6" x2="24" y2="42"/>',
    schuh: '<rect x="10" y="8" width="28" height="32" rx="2"/><line x1="10" y1="20" x2="38" y2="20"/><line x1="10" y1="32" x2="38" y2="32"/>',
    konsole: '<rect x="6" y="14" width="36" height="4"/><line x1="12" y1="18" x2="12" y2="40"/><line x1="36" y1="18" x2="36" y2="40"/>',
    empfang: '<rect x="6" y="22" width="36" height="18" rx="2"/><path d="M6 22 Q24 10 42 22"/>',
    bar: '<path d="M18 10 H30 L27 22 H21 Z"/><line x1="24" y1="22" x2="24" y2="40"/><line x1="18" y1="40" x2="30" y2="40"/>',
    praes: '<rect x="6" y="8" width="36" height="24" rx="2"/><line x1="24" y1="32" x2="24" y2="40"/><line x1="16" y1="40" x2="32" y2="40"/>',
    saeulen: '<rect x="14" y="8" width="20" height="32" rx="2"/><line x1="14" y1="14" x2="34" y2="14"/><line x1="14" y1="34" x2="34" y2="34"/>',
    beschild: '<rect x="6" y="10" width="36" height="20" rx="2"/><line x1="24" y1="30" x2="24" y2="40"/>',
    sonst: '<path d="M32 8 L40 16 L18 38 L8 40 L10 30 Z"/>',
    kueche: '<rect x="6" y="8" width="36" height="32" rx="2"/><line x1="24" y1="8" x2="24" y2="40"/>',
    bad: '<path d="M8 22 H40 V28 A8 8 0 0 1 32 36 H16 A8 8 0 0 1 8 28 Z"/><line x1="14" y1="14" x2="18" y2="22"/>',
    fliesen: '<rect x="6" y="6" width="36" height="36"/><line x1="18" y1="6" x2="18" y2="42"/><line x1="30" y1="6" x2="30" y2="42"/><line x1="6" y1="18" x2="42" y2="18"/><line x1="6" y1="30" x2="42" y2="30"/>',
    fenster: '<rect x="8" y="6" width="32" height="36" rx="2"/><line x1="24" y1="6" x2="24" y2="42"/><line x1="8" y1="24" x2="40" y2="24"/>',
    frage: '<circle cx="24" cy="24" r="18"/><path d="M19 19 a5 5 0 1 1 7 4.6 c-1.4 0.6 -2 1.6 -2 3 V28"/><circle cx="24" cy="34" r="1" fill="currentColor"/>',
    holz: '<circle cx="24" cy="24" r="16"/><circle cx="24" cy="24" r="10"/><circle cx="24" cy="24" r="4"/>',
    stein: '<path d="M10 34 L6 22 L14 12 L30 9 L42 16 L40 30 L30 39 L16 39 Z"/><path d="M18 24 L24 20 L32 26"/>',
    textil: '<path d="M8 16 Q16 10 24 16 T40 16"/><path d="M8 24 Q16 18 24 24 T40 24"/><path d="M8 32 Q16 26 24 32 T40 32"/>',
    unifarben: '<circle cx="24" cy="24" r="16"/><path d="M24 8 A16 16 0 0 1 24 40 Z" fill="currentColor"/>',
    stahl: '<path d="M6 12 H42 V16 H28 V32 H42 V36 H6 V32 H20 V16 H6 Z"/>',
    organisch: '<path d="M8 28 C12 16 20 16 24 24 C28 32 36 32 40 20"/><path d="M8 38 C12 30 20 30 24 36"/>'
  };
  const BEREICH_ICON = { "Wand/Wände": "wand", "Tür(en)": "tuer", "Möbelfronten": "front", "Spritzschutz": "spritz", "Arbeitsplatte": "arbeit", "Kücheninsel": "insel", "Haushaltsgeräte": "haushalt", "Schreibtisch": "schreib", "Tisch oder Theke": "tisch", "Regale & Nischen": "regal", "Kopfteil": "kopf", "Kleiderschrank": "kleider", "Nachttisch": "nacht", "Waschtischunterschrank": "waschtisch", "Duschwand": "dusch", "Badewannenverkleidung": "wanne", "Badmöbel": "badmoebel", "Spiegelrahmen": "spiegel", "Schranktüren": "schranktuer", "Schuhschrank": "schuh", "Konsolentisch": "konsole", "Empfangstheke": "empfang", "Bartheke": "bar", "Präsentationsregale": "praes", "Säulen": "saeulen", "Beschilderung": "beschild", "Küche": "kueche", "Badezimmer": "bad", "Fliesen": "fliesen", "Sichtschutz (Fenster)": "fenster", "Sonstige": "sonst" };
  const DEKOR_ICON = { "Noch offen": "frage", "Holz": "holz", "Stein": "stein", "Textil": "textil", "Unifarben": "unifarben", "Stahl & Metall": "stahl", "Organisch": "organisch" };
  const iconSvg = (key) => '<svg viewBox="0 0 48 48" aria-hidden="true">' + ICONS[key] + '</svg>';
  const fmt = (n) => n.toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " €";

  // Auswahl per Kacheln (wie das Menü oben): Knopf in der Zeile öffnet eine große Fläche
  const PICK = {
    bereich: { title: "Bereich wählen", options: BEREICH_OPTIONS, icon: (v) => BEREICH_ICON[v] || "sonst" },
    dekor: { title: "Dekor-Kategorie wählen", options: DEKOR_OPTIONS, icon: (v) => DEKOR_ICON[v] || "frage" }
  };
  function pickHTML(kind, value) {
    const def = PICK[kind];
    const sel = '<select class="' + kind + '" hidden>' + def.options.map((o) => '<option value="' + o + '"' + (o === value ? ' selected' : '') + '>' + o + '</option>').join("") + '</select>';
    return '<button type="button" class="pick" data-kind="' + kind + '" aria-haspopup="dialog"><span class="pick-ico">' + iconSvg(def.icon(value)) + '</span><span class="pick-txt">' + value + '</span><span class="pick-chev" aria-hidden="true">&#9662;</span></button>' + sel;
  }
  let pickBtn = null;
  let pickPanel = null;
  function ensurePickPanel() {
    if (pickPanel) return pickPanel;
    pickPanel = document.createElement("div");
    pickPanel.className = "pick-panel";
    pickPanel.innerHTML = '<div class="pick-card" role="dialog" aria-modal="true"><div class="pick-head"><strong class="pick-title"></strong><button type="button" class="pick-close" aria-label="Schließen">×</button></div><div class="pick-grid"></div></div>';
    document.body.appendChild(pickPanel);
    pickPanel.addEventListener("click", (e) => {
      if (e.target === pickPanel || e.target.closest(".pick-close")) return closePick();
      const tile = e.target.closest(".pick-tile");
      if (tile && pickBtn) {
        const row = pickBtn.parentElement;
        const sel = row.querySelector("select");
        sel.value = tile.dataset.value;
        syncPick(pickBtn);
        closePick();
        pickBtn.focus();
      }
    });
    return pickPanel;
  }
  function syncPick(btn) {
    const sel = btn.parentElement.querySelector("select");
    const kind = btn.dataset.kind;
    btn.querySelector(".pick-txt").textContent = sel.value;
    btn.querySelector(".pick-ico").innerHTML = iconSvg(PICK[kind].icon(sel.value));
  }
  function openPick(btn) {
    pickBtn = btn;
    const kind = btn.dataset.kind;
    const def = PICK[kind];
    const current = btn.parentElement.querySelector("select").value;
    const panel = ensurePickPanel();
    panel.querySelector(".pick-title").textContent = def.title;
    panel.querySelector(".pick-grid").innerHTML = def.options.map((o) =>
      '<button type="button" class="pick-tile" data-value="' + o + '" aria-selected="' + (o === current) + '"><span class="pick-ico">' + iconSvg(def.icon(o)) + '</span><span>' + o + '</span></button>'
    ).join("");
    panel.classList.add("open");
    const first = panel.querySelector('.pick-tile[aria-selected="true"]') || panel.querySelector(".pick-tile");
    if (first) first.focus();
  }
  function closePick() {
    if (pickPanel) pickPanel.classList.remove("open");
    pickBtn = null;
  }
  document.addEventListener("click", (e) => {
    const b = e.target.closest(".pick");
    if (b && b.closest("#elemente")) openPick(b);
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && pickPanel && pickPanel.classList.contains("open")) closePick();
  });

  function addRow(tbody, values) {
    const tr = document.createElement("tr");
    tr.innerHTML =
      '<td><label class="sr-only">Anzahl</label><input type="number" class="qty" min="1" step="1" value="' + (values.qty || 1) + '"></td>' +
      '<td><label class="sr-only">Breite in cm</label><input type="number" class="dim w" min="1" step="1" placeholder="Breite cm" value="' + (values.w || "") + '"></td>' +
      '<td><label class="sr-only">Höhe in cm</label><input type="number" class="dim h" min="1" step="1" placeholder="Höhe cm" value="' + (values.h || "") + '"></td>' +
      '<td class="pick-cell">' + pickHTML("bereich", values.bereich || BEREICH_OPTIONS[0]) + '</td>' +
      '<td class="pick-cell">' + pickHTML("dekor", values.dekor || DEKOR_OPTIONS[0]) + '</td>' +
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
    initViewToggle();
    initLightbox();
    initCalculator();
    initForms();
    const y = $("#jahr");
    if (y) y.textContent = new Date().getFullYear();
  });
})();
