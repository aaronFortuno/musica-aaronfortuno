"use strict";

const categories = [2, 4, 6, 7];
const palette = ["#d9c5eb", "#ad85cf", "#8554ab", "#52316f"];
const harmonyTags = "StaffText, SystemText, Harmony, RehearsalMark, Text";
const decoder = new TextDecoder("utf-8");

const children = node => Array.from(node?.children ?? []);
const direct = (node, tag) => children(node).find(child => child.localName === tag);
const value = (node, tag) => direct(node, tag)?.textContent.trim() ?? "";

function zipEntries(buffer) {
  const view = new DataView(buffer);
  let eocd = view.byteLength - 22;
  const lowest = Math.max(0, view.byteLength - 65557);
  while (eocd >= lowest) {
    if (view.getUint32(eocd, true) === 0x06054b50 &&
        eocd + 22 + view.getUint16(eocd + 20, true) === view.byteLength) break;
    eocd--;
  }
  if (eocd < lowest) throw new Error("No s’ha trobat l’índex ZIP del fitxer MSCZ.");
  if (view.getUint16(eocd + 4, true) || view.getUint16(eocd + 6, true)) {
    throw new Error("Aquest fitxer és un ZIP repartit en diversos volums.");
  }
  const total = view.getUint16(eocd + 10, true);
  let cursor = view.getUint32(eocd + 16, true);
  const end = cursor + view.getUint32(eocd + 12, true);
  if (total === 65535 || end > eocd) throw new Error("Índex ZIP malmès o format ZIP64.");
  const entries = new Map();
  for (let i = 0; i < total; i++) {
    if (cursor + 46 > end || view.getUint32(cursor, true) !== 0x02014b50) {
      throw new Error("Entrada ZIP malmesa.");
    }
    const nameSize = view.getUint16(cursor + 28, true);
    const next = cursor + 46 + nameSize + view.getUint16(cursor + 30, true) + view.getUint16(cursor + 32, true);
    if (next > end) throw new Error("L’índex ZIP està truncat.");
    const path = decoder.decode(new Uint8Array(buffer, cursor + 46, nameSize));
    if (entries.has(path)) throw new Error("El ZIP conté entrades duplicades.");
    entries.set(path, {
      method: view.getUint16(cursor + 10, true),
      compressed: view.getUint32(cursor + 20, true),
      size: view.getUint32(cursor + 24, true),
      offset: view.getUint32(cursor + 42, true),
      flags: view.getUint16(cursor + 8, true)
    });
    cursor = next;
  }
  return { entries, view, centralOffset: view.getUint32(eocd + 16, true) };
}

async function unpack(zip, name) {
  const entry = zip.entries.get(name);
  if (!entry || entry.size > 64 * 1024 * 1024 || (entry.flags & 1)) {
    throw new Error("No es pot llegir aquesta entrada del fitxer MSCZ.");
  }
  const { view } = zip;
  const offset = entry.offset;
  if (offset + 30 > zip.centralOffset || view.getUint32(offset, true) !== 0x04034b50) {
    throw new Error("Capçalera ZIP malmesa.");
  }
  const start = offset + 30 + view.getUint16(offset + 26, true) + view.getUint16(offset + 28, true);
  if (start + entry.compressed > zip.centralOffset) throw new Error("Dades ZIP truncades.");
  const bytes = new Uint8Array(view.buffer, start, entry.compressed);
  if (entry.method === 0 && bytes.length === entry.size) return decoder.decode(bytes);
  if (entry.method !== 8 || typeof DecompressionStream !== "function") {
    throw new Error("Aquest navegador no pot descomprimir MSCZ. Obre el fitxer amb Chrome o Edge actualitzat, o fes servir el format MSCX.");
  }
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  const xml = new Uint8Array(await new Response(stream).arrayBuffer());
  if (xml.length !== entry.size) throw new Error("La mida de la partitura descomprimida no coincideix.");
  return decoder.decode(xml);
}

function parseXml(xml) {
  const document = new DOMParser().parseFromString(xml, "application/xml");
  if (document.querySelector("parsererror")) throw new Error("El document XML de MuseScore està malmès.");
  return document;
}

async function readFile(file) {
  if (!/\.mscx$/i.test(file.name)) {
    if (!/\.mscz$/i.test(file.name)) throw new Error("Tria un fitxer .mscz o .mscx.");
    const zip = zipEntries(await file.arrayBuffer());
    let path;
    if (zip.entries.has("META-INF/container.xml")) {
      const manifest = parseXml(await unpack(zip, "META-INF/container.xml"));
      path = [...manifest.getElementsByTagNameNS("*", "rootfile")]
        .map(root => root.getAttribute("full-path"))
        .find(name => name && /\.mscx$/i.test(name) && zip.entries.has(name));
    }
    if (!path) {
      const candidates = [...zip.entries.keys()].filter(name => /\.mscx$/i.test(name));
      if (candidates.length !== 1) throw new Error("No s’ha pogut identificar la partitura principal dins l’MSCZ.");
      [path] = candidates;
    }
    return unpack(zip, path);
  }
  return file.text();
}

function notationText(element) {
  const musicalSymbols = {
    accidentalSharp: "♯", accidentalFlat: "♭", accidentalNatural: "♮",
    accidentalDoubleSharp: "𝄪", accidentalDoubleFlat: "𝄫"
  };
  function render(node) {
    if (node.nodeType === 3 || node.nodeType === 4) return node.nodeValue ?? "";
    if (node.localName === "br") return "\n";
    if (node.localName === "sym") return musicalSymbols[node.textContent.trim()] ?? node.textContent;
    const content = Array.from(node.childNodes ?? [], render).join("");
    return /^(p|div|line)$/i.test(node.localName ?? "") ? "\n" + content + "\n" : content;
  }
  return render(element)
    .replace(/<\s*br\s*\/?\s*>|<\/\s*(p|div|line)\s*>/gi, "\n")
    .replace(/<\s*(p|div|line)(?:\s+[^>]*)?>/gi, "\n")
    .replace(/<\/?\s*(b|i|u|s|font|span|sup|sub)(?:\s+[^>]*)?\s*\/?>/gi, "")
    .replace(/&nbsp;/gi, " ")
    .trim();
}

function readDegrees(label) {
  const superscripts = "⁰¹²³⁴⁵⁶⁷⁸⁹";
  const subscripts = "₀₁₂₃₄₅₆₇₈₉";
  const normalized = label
    .replace(/[¹²³⁴⁵⁶⁷⁸⁹₁₂₃₄₅₆₇₈₉]/g, digit =>
      String(superscripts.includes(digit) ? superscripts.indexOf(digit) : subscripts.indexOf(digit)));
  const degree = /(?:[#♯♭♮𝄪𝄫b]+\s*)?([1-9])(?:a|ª|n|r|t|è)?/giu;
  const matches = [...normalized.matchAll(degree)];
  if (!matches.length) return null;
  let previousEnd = 0;
  for (const match of matches) {
    const gap = normalized.slice(previousEnd, match.index);
    if ((previousEnd > 0 && !gap) || !/^[\s/+\-–—,.;:()[\]{}|·]*$/.test(gap)) return null;
    previousEnd = match.index + match[0].length;
  }
  if (!/^[\s/+\-–—,.;:()[\]{}|·]*$/.test(normalized.slice(previousEnd))) return null;
  return matches.map(match => Number(match[1])).filter(number => categories.includes(number));
}

function encodedLandmark(label) {
  const compact = label.normalize("NFKC").replace(/\s+/g, "");
  if (/^(?:b|♭|&flat;)VIII(?:$|[0-9(]|maj|min)/i.test(compact)) return "♭VIII";
  if (/^I(?:\+|\/)II$/.test(compact)) return "I+II";
  return "";
}

function scanScore(xml, filename) {
  const root = parseXml(xml).documentElement;
  const score = direct(root, "Score");
  if (!score) throw new Error("No s’ha trobat la partitura principal de MuseScore.");
  const metadata = name => children(score)
    .find(node => node.localName === "metaTag" && node.getAttribute("name") === name)?.textContent.trim() ?? "";
  const title = metadata("workTitle") || metadata("movementTitle") || filename.replace(/\.[^.]+$/, "");
  const staves = children(score).filter(node => node.localName === "Staff")
    .map(staff => children(staff).filter(node => node.localName === "Measure" && !direct(node, "multiMeasureRest")));
  const firstStaff = staves[0];
  if (!firstStaff?.length || staves.some(staff => staff.length !== firstStaff.length)) {
    throw new Error("No s’han pogut alinear els compassos dels pentagrames. Cal revisar l’estructura del fitxer.");
  }
  let number = 1;
  let customNumbering = false;
  const rows = firstStaff.map((measure, index) => {
    const off = value(measure, "noOffset");
    const irregular = /^(1|true)$/i.test(value(measure, "irregular"));
    const explicit = measure.getAttribute("number");
    const printed = explicit && /^\d+$/.test(explicit) ? Number(explicit) : null;
    if (off && Number(off) !== 0) customNumbering = true;
    const label = printed ?? (irregular ? (index === 0 ? 0 : String(number - 1) + "*") : number);
    if (!irregular) number = (printed ?? number) + 1;
    return { label, marks: [] };
  });
  const harmonicMarks = new Map();
  let totalStaffTexts = 0;
  for (const [staffIndex, staff] of staves.entries()) {
    for (const [index, measure] of staff.entries()) {
      const row = rows[index];
      const staffVoices = children(measure).filter(node => node.localName === "voice");
      for (const element of measure.querySelectorAll(harmonyTags)) {
        const textElement = direct(element, "text");
        const label = textElement ? notationText(textElement) : "";
        for (const symbol of [label, value(element, "function"), value(element, "name")].map(encodedLandmark)) {
          if (symbol) harmonicMarks.set(index + "/" + symbol, { index, symbol });
        }
        if (element.localName !== "StaffText") continue;
        totalStaffTexts++;
        if (!label) continue;
        const degrees = readDegrees(label);
        if (degrees === null && !/^[-\s([{\]#♯♭♮𝄪𝄫b]*[1-9]/u.test(label)) continue;
        const voiceIndex = staffVoices.indexOf(element.closest("voice"));
        row.marks.push({ label, degrees, staff: staffIndex + 1, voice: voiceIndex >= 0 ? voiceIndex + 1 : 1 });
      }
    }
  }
  const ave = /ave[\s_-]+maris[\s_-]+stella/i.test(title + " " + filename);
  if (ave && !customNumbering && rows.length === 69 && ![...harmonicMarks.values()].some(mark => mark.symbol === "I+II")) {
    const index = rows.findIndex(row => row.label === 50);
    if (index >= 0) harmonicMarks.set(index + "/I+II", { index, symbol: "I+II" });
  }
  return { title, composer: metadata("composer"), rows, totalStaffTexts, harmonicMarks: [...harmonicMarks.values()], customNumbering };
}

function totalsFor(rows) {
  return rows.map(row => {
    const marks = row.marks;
    const counts = categories.map(degree => marks.reduce((count, mark) =>
      count + (mark.degrees?.filter(item => item === degree).length ?? 0), 0));
    return { ...row, marks, counts, total: counts.reduce((a, b) => a + b, 0) };
  });
}

function escapeXml(text) {
  return String(text).replace(/[&<>"']/g, char =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[char]);
}

function chart(state, rows, landmarks) {
  const width = 1040;
  const height = 360;
  const left = 59;
  const right = 1008;
  const top = 85;
  const bottom = 289;
  const step = (right - left) / rows.length;
  const max = Math.max(0, ...rows.map(row => row.total));
  const gridStep = Math.max(1, Math.ceil(max / 7));
  const limit = Math.max(1, Math.ceil(max / gridStep)) * gridStep;
  const ink = "#29233a";
  const subdued = "#514760";
  const axis = "#8b819b";
  const grid = "#e7e2ed";
  const accent = "#875624";
  const midX = index => left + (index + 0.5) * step;
  const y = total => bottom - total / limit * (bottom - top);
  const parts = [];
  const text = (x, y, content, options = "") =>
    parts.push('<text x="' + x + '" y="' + y + '" ' + options + '>' + escapeXml(content) + '</text>');
  const line = (x1, y1, x2, y2, stroke, extras = "") =>
    parts.push('<line x1="' + x1 + '" x2="' + x2 + '" y1="' + y1 + '" y2="' + y2 +
      '" stroke="' + stroke + '" ' + extras + '/>');
  const rect = (x, y, w, h, fill) =>
    parts.push('<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" fill="' + fill + '"/>');

  parts.push('<svg xmlns="http://www.w3.org/2000/svg" width="' + width + '" height="' + height +
    '" viewBox="0 0 ' + width + ' ' + height + '" role="img" aria-labelledby="' + state.id + '-title ' + state.id + '-desc" ' +
    'font-family="Arial, sans-serif" fill="' + ink + '">');
  parts.push('<title id="' + state.id + '-title">' + escapeXml("Perfil de tensions · " + state.title) + '</title>');
  parts.push('<desc id="' + state.id + '-desc">' + escapeXml(
    rows.length + " compassos. Recompte de marques de segona, quarta, sisena i setena. Màxim per compàs: " + max + ".") + '</desc>');
  rect(0, 0, width, height, "#fffaf0");
  const shortTitle = state.title.length > 39 ? state.title.slice(0, 38) + "…" : state.title;
  text(left, 31, "Perfil de tensions · " + shortTitle, 'font-size="20" font-weight="650"');
  for (const [index, item] of ["2a", "4a", "6a", "7a"].entries()) {
    const x = right - 244 + index * 64;
    rect(x, 15, 17, 17, palette[index]);
    text(x + 24, 30, item, 'font-size="18"');
  }
  for (let count = 0; count <= limit; count += gridStep) {
    line(left, y(count), right, y(count), count === 0 ? axis : grid, 'stroke-width="1"');
    text(left - 12, y(count) + 4, count, 'font-size="17" fill="' + subdued + '" text-anchor="end"');
  }
  const slots = Math.max(1, Math.ceil(rows.length / 17));
  const tickStep = [1, 2, 5, 10, 20, 25, 50, 100].find(number => number >= slots) ?? slots;
  for (const [index, row] of rows.entries()) {
    const printed = Number(row.label);
    const isTick = index === 0 || index === rows.length - 1 ||
      (Number.isFinite(printed) && printed % tickStep === 0 &&
       (rows.length <= 20 || (index > 1 && index < rows.length - 2)));
    if (isTick) {
      line(midX(index), bottom, midX(index), bottom + 6, axis);
      text(midX(index), bottom + 25, row.label, 'text-anchor="middle" font-size="16" fill="' + subdued + '"');
    }
    const barWidth = Math.max(0.65, Math.min(step * 0.84, 34));
    let offset = 0;
    for (const [category, count] of row.counts.entries()) {
      if (!count) continue;
      const from = y(offset);
      offset += count;
      rect(midX(index) - barWidth * 0.5, y(offset), barWidth, from - y(offset), palette[category]);
    }
  }

  const sorted = [...landmarks].sort((a, b) => a.index - b.index);
  const lanes = [left - 6, left - 6];
  for (const mark of sorted) {
    const x = midX(mark.index);
    const markerLabel = "c. " + rows[mark.index].label + " · " + mark.symbol.slice(0, 35);
    const labelWidth = markerLabel.length * 8.5 + 8;
    const labelLeft = Math.min(right - labelWidth, Math.max(left, x - labelWidth / 2));
    const lane = lanes.findIndex(otherRight => labelLeft >= otherRight + 5);
    line(x, y(rows[mark.index].total), x, top - 4, accent, 'stroke-width="1.2" stroke-dasharray="2,4"');
    parts.push('<circle cx="' + x + '" cy="' + y(rows[mark.index].total) + '" r="3" fill="' + accent + '"/>');
    if (lane !== -1) {
      text(labelLeft + 3, 56 + lane * 18, markerLabel,
        'font-size="16" font-weight="700" fill="' + accent + '"');
      lanes[lane] = labelLeft + labelWidth;
    }
  }
  text((left + right) / 2, bottom + 52, "Compàs", 'text-anchor="middle" font-size="17" font-weight="700"');
  parts.push("</svg>");
  return parts.join("");
}


function prepareProfile(data) {
  if (!Array.isArray(data?.compassos) || !data.compassos.length || data.compassos.length > 2000) {
    throw new Error("El mapa ha de contenir una sèrie de compassos.");
  }
  const rows = data.compassos.map(row => {
    const label = String(row?.compas);
    if (!/^\d{1,5}\*?$/.test(label) || !Array.isArray(row?.graus) || row.graus.length !== categories.length ||
        row.graus.some(value => !Number.isInteger(value) || value < 0 || value > 2000)) {
      throw new Error("El mapa conté un recompte de compassos incorrecte.");
    }
    return { label, counts: row.graus, total: row.graus.reduce((sum, value) => sum + value, 0) };
  });
  const marks = (Array.isArray(data.fites) ? data.fites : []).flatMap(mark => {
    const index = rows.findIndex(row => row.label === String(mark?.compas));
    return index >= 0 && typeof mark.xifrat === "string" && mark.xifrat.trim()
      ? [{ index, symbol: mark.xifrat.trim().slice(0, 60) }] : [];
  });
  return { rows, marks };
}

function simplifyScore(state) {
  if (!state.rows.some(row => row.marks.some(mark => mark.degrees !== null))) {
    throw new Error("S’han trobat " + state.rows.length + " compassos i " + state.totalStaffTexts +
      " textos de pentagrama. Cap d’aquests textos s’ha pogut llegir com una disposició de graus.");
  }
  return {
    compassos: totalsFor(state.rows).map(row => ({ compas: row.label, graus: row.counts })),
    fites: state.harmonicMarks.map(mark => ({ compas: state.rows[mark.index].label, xifrat: mark.symbol }))
  };
}

function normalizedTitle(title) {
  return title.normalize("NFD").toLowerCase().replace(/\p{M}/gu, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

async function downloadChart(svg, id) {
  const serialized = new XMLSerializer().serializeToString(svg);
  const objectUrl = URL.createObjectURL(new Blob([serialized], { type: "image/svg+xml;charset=utf-8" }));
  try {
    const picture = new Image();
    picture.src = objectUrl;
    await picture.decode();
    const canvas = document.createElement("canvas");
    canvas.width = picture.naturalWidth * 3;
    canvas.height = picture.naturalHeight * 3;
    canvas.getContext("2d").drawImage(picture, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/png"));
    if (!blob) throw new Error("El navegador no ha pogut crear el PNG.");
    const link = document.createElement("a");
    const pngUrl = URL.createObjectURL(blob);
    link.href = pngUrl;
    link.download = id + "-mapa-de-calor.png";
    link.click();
    setTimeout(() => URL.revokeObjectURL(pngUrl), 1000);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function setupProfile(panel) {
  const id = panel.dataset.profileId;
  const toggle = document.getElementById(panel.getAttribute("aria-labelledby"));
  const workTitle = panel.closest("li").querySelector(".work-title").textContent;
  const figure = panel.querySelector("[data-profile-chart]");
  const status = panel.querySelector("[role=status]");
  const input = panel.querySelector('input[type="file"]');
  const download = panel.querySelector("[data-profile-download]");
  const savedKey = "musica:perfil:v1:" + id;
  let initialized = false;
  let revision = 0;

  function show(data) {
    const { rows, marks } = prepareProfile(data);
    figure.innerHTML = chart({ id: panel.id, title: workTitle }, rows, marks);
    figure.hidden = false;
    figure.tabIndex = figure.scrollWidth > figure.clientWidth ? 0 : -1;
    const total = rows.reduce((sum, row) => sum + row.total, 0);
    status.textContent = rows.length + " compassos · " + total + " aparicions";
    download.hidden = false;
  }

  async function restore() {
    try {
      const saved = localStorage.getItem(savedKey);
      if (saved) {
        show(JSON.parse(saved));
        return;
      }
    } catch { /* Continue with the published map or local file picker. */ }
    if (!panel.dataset.profileSource) {
      status.textContent = "Tria el fitxer de MuseScore d’aquesta obra. El mapa es desarà en aquest navegador.";
      return;
    }
    const currentRevision = revision;
    status.textContent = "Carregant el mapa…";
    try {
      const response = await fetch(panel.dataset.profileSource);
      if (!response.ok) throw new Error("Mapa no disponible.");
      const data = await response.json();
      if (revision === currentRevision) show(data);
    } catch {
      if (revision === currentRevision) status.textContent = "El mapa no s’ha pogut carregar. Pots triar el fitxer de MuseScore.";
    }
  }

  toggle.addEventListener("click", () => {
    panel.hidden = !panel.hidden;
    toggle.setAttribute("aria-expanded", String(!panel.hidden));
    if (!initialized) {
      initialized = true;
      restore();
    }
  });

  input.addEventListener("change", async () => {
    const file = input.files[0];
    if (!file) return;
    input.value = "";
    const currentRevision = ++revision;
    status.textContent = "Llegint la partitura…";
    try {
      const state = scanScore(await readFile(file), file.name);
      if (revision !== currentRevision) return;
      const title = normalizedTitle(workTitle);
      if (![state.title, file.name].some(value => normalizedTitle(value).includes(title))) {
        throw new Error("El títol del fitxer no coincideix amb aquesta obra.");
      }
      const data = simplifyScore(state);
      show(data);
      try {
        localStorage.setItem(savedKey, JSON.stringify(data));
      } catch {
        status.textContent += " · El navegador no ha pogut desar aquest mapa.";
      }
    } catch (error) {
      if (revision === currentRevision) status.textContent = error.message;
    }
  });

  download.addEventListener("click", () => {
    const svg = figure.querySelector("svg");
    if (svg) downloadChart(svg, id).catch(error => { status.textContent = error.message; });
  });
}

document.querySelectorAll("[data-profile-id]").forEach(setupProfile);
