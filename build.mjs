import { copyFile, lstat, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { createHash } from 'node:crypto';

const root = new URL('./', import.meta.url);
const dist = new URL('dist/', root);
const config = JSON.parse(await readFile(new URL('cataleg.json', root), 'utf8'));
const base = baseUrl(process.env.SITE_URL || 'https://musica.aaronfortuno.com/');
const assetVersions = new Map();
const imageTypes = ['.png', '.webp', '.jpg', '.jpeg'];

function baseUrl(value) {
  const url = https(value);
  if (url.search || url.hash) throw new Error('L’adreça base ha de ser una URL sense fragment ni paràmetres.');
  if (!url.pathname.endsWith('/')) url.pathname += '/';
  return url;
}

function https(value) {
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.username || url.password) throw new Error('Cal una adreça HTTPS.');
  return url;
}

function githubFolder(value) {
  const url = https(value);
  if (url.host !== 'github.com' || url.search || url.hash
      || !/^\/[\w.-]+\/[\w.-]+\/tree\/[\w.-]+\/[\w.-]+(?:\/[\w.-]+)*\/?$/.test(url.pathname)
      || url.pathname.split('/').some((part) => part === '.' || part === '..')) {
    throw new Error('L’enllaç reservat ha de dur a una carpeta de GitHub.');
  }
  return url;
}

const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[char]);
const href = (path = '') => {
  const url = new URL(path, base);
  return url.pathname + url.hash;
};
const assetHref = (name) => href('assets/' + name) + '?v=' + assetVersions.get(name);
const paragraphs = (value) => (Array.isArray(value) ? value : [value])
  .filter(Boolean).map((text) => '<p>' + esc(text) + '</p>').join('');
const anchor = (path, label, attrs = '') => '<a href="' + esc(path) + '"' + attrs + '>' + esc(label) + '</a>';

function slug(id) {
  if (typeof id !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) {
    throw new Error('Cal un identificador amb lletres minúscules, xifres o guionets.');
  }
  return id;
}

function page(title, section, body, path = '') {
  const nav = [['', 'Biografia', 'biografia'], ['obres/', 'Obres', 'obres'], ['analisi/', 'Anàlisi', 'analisi']];
  const isCatalogue = path === 'obres/' || path === 'analisi/';
  return '<!doctype html>\n' +
    '<html lang="ca"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">' +
    '<meta name="theme-color" content="#f8f6f0"><title>' + esc(title) + ' · Aarón Fortuño</title>' +
    '<link rel="canonical" href="' + esc(new URL(path, base)) + '">' +
    '<link rel="icon" href="' + assetHref('monograma.svg') + '" type="image/svg+xml">' +
    '<link rel="stylesheet" href="' + assetHref('estil.css') + '">' +
    (isCatalogue ? '<script src="' + assetHref('cataleg.js') + '" defer></script>' : '') +
    (section !== 'analisi' ? '<script defer src="' + assetHref('visor.js') + '"></script>' : '') +
    (section !== 'analisi' ? '<script defer src="' + assetHref('escolta.js') + '"></script>' : '') +
    '<script async defer src="https://maquestria.tail72bc84.ts.net:8443/script.js" ' +
    'data-website-id="7a4ca5df-d6f2-493e-a310-3a91a1d9fa2c" data-domains="musica.aaronfortuno.com" ' +
    'data-exclude-search="true" data-exclude-hash="true" referrerpolicy="no-referrer"></script>' +
    '</head><body>' +
    anchor('#contingut', 'Salta al contingut', ' class="skip"') +
    '<header class="masthead"><div class="shell masthead-inner"><a class="brand" href="' + href() + '">' +
    '<img src="' + assetHref('monograma.svg') + '" alt="" width="36" height="36"><span>Aarón Fortuño</span></a>' +
    '<nav aria-label="Principal">' +
    nav.map(([route, label, key]) => anchor(href(route), label,
      section === key ? ' aria-current="' + (path === route ? 'page' : 'location') + '"' : '')).join('') +
    '</nav></div></header><main id="contingut" class="shell main-content">' + body +
    '</main><footer><div class="shell">' + anchor(href(), 'Aarón Fortuño') + '<small class="version">v' + esc(config.versio) + '</small></div></footer></body></html>\n';
}

const catalogueNumber = (value) => value == null ? '' : String(value).padStart(3, '0');

const periodOrder = ['Edat mitjana', 'Renaixement', 'Barroc', 'Classicisme', 'Romanticisme', 'Segle XX', 'Segle XXI'];

function catalogueFilterValue(item, key) {
  return key === 'formacio' ? item.grupFormacio : item[key];
}

function catalogueControls(items, columns, placeholder) {
  const facets = columns.filter(([key]) => !['titol', 'any', 'numero'].includes(key)).map(([key, label]) => {
    const choices = [...new Set(items.map((item) => catalogueFilterValue(item, key)).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ca'));
    return choices.length < 2 ? '' : '<label class="catalogue-control">' + label +
      '<select data-filter="' + key + '" aria-controls="obres"><option value="">Qualsevol</option>' +
      choices.map((value) => '<option value="' + esc(value) + '">' + esc(value) + '</option>').join('') + '</select></label>';
  });
  const sortOptions = columns.map(([key, label]) => {
    const [ascending, descending] = {
      any: ['més antic', 'més recent'],
      epoca: ['més antiga', 'més recent'],
      numero: ['de menor a major', 'de major a menor'],
    }[key] ?? ['A–Z', 'Z–A'];
    return '<option value="' + key + ':ascending">' + label + ' · ' + ascending + '</option>' +
      '<option value="' + key + ':descending">' + label + ' · ' + descending + '</option>';
  }).join('');
  return '<div class="catalogue-toolbar" hidden><label class="catalogue-control catalogue-search" for="cerca">Cerca' +
    '<input id="cerca" type="search" aria-controls="obres" placeholder="' + esc(placeholder) + '"></label>' +
    '<label class="catalogue-control catalogue-mobile-sort">Ordena per' +
    '<select data-sort-select aria-controls="obres">' + sortOptions + '</select></label>' + facets.join('') + '</div>';
}

function catalogue(items, { title, description, placeholder, columns, variant, order, empty }) {
  const interactive = items.length > 1;
  const hasResources = items.some((item) => item.movements?.length || item.track || item.profile || item.analysisPdf || item.thumbnail);
  const hasThumbnails = items.some((item) => item.thumbnail);
  return '<section id="cataleg" class="collection ' + variant + (hasThumbnails ? ' has-thumbnails' : '') +
    '" aria-labelledby="tit-cataleg"><header class="section-top"><h1 id="tit-cataleg">' + esc(title) + '</h1>' +
    paragraphs(description) + '</header>' +
    (interactive ? catalogueControls(items, columns, placeholder) : '') +
    (items.length ? '<table class="works" role="table" aria-labelledby="tit-cataleg" data-order="' + order +
      '"><thead role="rowgroup"><tr role="row">' + columns.map(([key, label]) =>
        '<th scope="col" role="columnheader" data-column="' + key + '">' +
        '<span class="column-label">' + label + '</span>' +
        (interactive ? '<button class="sort-column" type="button" data-sort="' + key + '" hidden>' +
          label + '<span class="sort-icon" aria-hidden="true">↕</span></button>' : '') + '</th>'
      ).join('') + (hasResources ? '<th scope="col" role="columnheader">Recursos</th>' : '') +
      '</tr></thead><tbody id="obres" role="rowgroup">' +
      items.map((item) => catalogueRow(item, columns, hasResources, variant === 'compositions' ? item.details : '')).join('') + '</tbody></table>' +
      '<p class="catalogue-results" id="resultats" role="status"></p>' :
      '<p class="empty">' + esc(empty) + '</p>') + '</section>';
}

function listen(item, label = 'Escolta') {
  if (!item.track) return '';
  return '<a class="listen" href="' + esc(item.track) + '" data-name="' + esc(item.titol) +
    '" data-sheet="' + esc(JSON.stringify(item.sheet || [])) + '" data-first="' + esc(item.primerCompas ?? 1) +
    '" data-notes="' + esc(JSON.stringify(item.notes || [])) + '" data-parts="' + esc(JSON.stringify(item.veus || [])) +
    '" data-wave="' + esc(JSON.stringify(item.ona || [])) + '" data-credit="' + esc(item.maqueta || '') +
    '" aria-label="' + esc('Escolta · ' + item.titol) + '">' + label + '</a>';
}

function movementClips(item) {
  return '<div class="movements" role="group" aria-label="Moviments de ' + esc(item.titol) + '">' +
    item.movements.map(m => '<div class="movement">' +
      '<a href="' + esc(m.thumbnail) + '" data-preview-title="' + esc(m.titol) + '" data-preview-type="score">' +
      '<img class="work-thumbnail" loading="lazy" src="' + esc(m.thumbnail) +
      '" alt="Amplia la partitura · ' + esc(m.name) + '"></a>' +
      listen(m, esc(m.name)) + '</div>').join('') + '</div>';
}

function catalogueRow(item, columns, hasResources, details) {
  const detailId = 'detalls-' + item.id;
  const scoreInAccess = item.url && (item.isReserved || item.analysisPdf);
  const title = details ?
    '<span class="work-title work-title-static">' + esc(item.titol) + '</span>' +
    '<button type="button" class="work-title work-toggle" aria-expanded="false" aria-controls="' +
    esc(detailId) + '" hidden>' + esc(item.titol) + '<span class="work-chevron" aria-hidden="true"></span></button>' :
    (item.url && !scoreInAccess ? anchor(item.url, item.titol, ' class="work-title"') :
      '<span class="work-title">' + esc(item.titol) + '</span>');
  const profile = item.profile ? anchor(item.profile, 'Mapa de calor', ' data-map="' +
    esc(JSON.stringify({ values: item.tensions, starts: item.inicisPagina, pages: item.analysisPages })) + '" class="resource-trigger" data-preview-title="' +
    esc(item.titol) + '" aria-label="' + esc('Mapa de calor de ' + item.titol) + '"') : '';
  const previewPages = item.analysisPages?.length ?
    ' data-preview-pages="' + esc(JSON.stringify(item.analysisPages)) + '"' : '';
  const pdfPreview = ' data-preview-type="pdf" data-preview-title="' + esc(item.titol) + '"' + previewPages;
  const analysis = item.analysisPdf ? anchor(item.analysisPdf, 'Anàlisi en PDF',
    ' class="resource-trigger"' + pdfPreview + ' aria-label="' + esc('Anàlisi en PDF de ' + item.titol) + '"') : '';
  const thumbnail = item.thumbnail ? '<img class="work-thumbnail" src="' + esc(item.thumbnail) +
    '" width="112" height="158" alt="' + (item.analysisPdf ? '' : esc('Mostra de ' + item.titol)) +
    '" loading="lazy" decoding="async">' : '';
  const thumbnailControl = thumbnail && item.analysisPdf ?
    '<a class="resource-thumbnail" href="' + esc(item.analysisPdf) + '"' + pdfPreview +
    ' aria-label="' + esc('Previsualitza l’anàlisi de ' + item.titol) + '">' + thumbnail + '</a>' : thumbnail && details ?
    '<a href="' + esc(item.thumbnail) + '" data-preview-title="' + esc(item.titol) + '" data-preview-type="score">' + thumbnail + '</a>' : thumbnail;
  const resourceLinks = analysis || profile ? '<div class="resource-links">' + analysis + profile + '</div>' : '';
  const resources = item.movements?.length ? movementClips(item) : resourceLinks || thumbnailControl || item.track ?
    '<div class="resource-entry">' + listen(item) + resourceLinks + thumbnailControl + '</div>' : '';
  const status = item.estat ? '<small class="work-status">' + esc(item.estat) + '</small>' : '';
  const cells = columns.map(([key, label]) => {
    const value = item[key] ?? '';
    const facet = key === 'formacio' ? ' data-filter-value="' + esc(catalogueFilterValue(item, key)) + '"' : '';
    const attrs = ' class="cell-' + key + '" data-field="' + key + '" data-value="' + esc(value) + '"' + facet;
    if (key === 'titol') {
      return '<th scope="row" role="rowheader"' + attrs + '><div class="work-name">' + title + status + '</div></th>';
    }
    let display = esc(value || '—');
    if (key === 'access') {
      const accessClass = ' class="access-label' + (item.isReserved ? ' reserved' : '') + '"';
      if (scoreInAccess) {
        display = anchor(item.url, item.isReserved ? 'Partitura reservada' : 'Partitura oberta', accessClass);
      } else {
        display = '<span' + accessClass + '>' + esc(value) + '</span>';
      }
    }
    const period = key === 'epoca' ? periodOrder.indexOf(value) : -1;
    return '<td role="cell"' + attrs + (period >= 0 ? ' data-rank="' + period + '"' : '') +
      '><span class="cell-label">' + label + '</span>' + display + '</td>';
  });
  const genre = item.genere ? ' data-search="' + esc(item.genere) + '"' : '';
  const row = '<tr role="row" id="' + esc(item.id) + '"' + genre + (details ? ' class="work-entry"' : '') + '>' +
    cells.join('') + (hasResources ? '<td role="cell" class="cell-resources">' + resources + '</td>' : '') + '</tr>';
  if (!details) return row;
  return row + '<tr class="work-details" role="row"><td role="cell" colspan="' + (columns.length + Number(hasResources)) + '">' +
    '<div class="work-detail-reveal" id="' + esc(detailId) + '"><div class="work-detail-clip">' +
    '<div class="work-detail-content">' + details + '</div></div></div></td></tr>';
}

function resourceDialog() {
  return '<dialog id="resource-dialog" class="resource-dialog" aria-labelledby="resource-title"><div class="resource-content">' +
    '<header class="resource-header"><h2 id="resource-title"></h2>' +
    '<button type="button" class="resource-close" data-resource-close autofocus>Tanca</button></header>' +
    '<div class="resource-actions"><a data-resource-download download></a>' +
    '<button type="button" class="resource-print" data-resource-print hidden>Imprimeix</button>' +
    '<a data-resource-print-link target="_blank" rel="noopener" hidden>Obre el PDF per imprimir</a></div>' +
    '<div class="resource-media" data-resource-media></div>' +
    '</div></dialog>';
}

async function emit(path, content) {
  const dest = new URL(path, dist);
  await mkdir(new URL('./', dest), { recursive: true });
  await writeFile(dest, content);
}

async function publicAsset(id, filename, types) {
  if (!filename) return '';
  if (typeof filename !== 'string' || !/^[\p{L}\p{N}][\p{L}\p{N} ._()\-]*$/u.test(filename)
    || !types.includes(extname(filename).toLowerCase())) {
    throw new Error('Nom o format de recurs no vàlid.');
  }
  const route = 'recursos/' + id + '/' + encodeURIComponent(filename);
  const source = new URL(route, root);
  if (!(await lstat(source)).isFile()) throw new Error('Cal un fitxer regular a ' + route);
  const target = new URL(route, dist);
  await mkdir(new URL('./', target), { recursive: true });
  await copyFile(source, target);
  return href(route);
}

// Descriptive entries only. Keep the original records and files in the private repository.
function catalogueEntry(work) {
  if (!work.enConcurs) return work;
  const { numero, denominacio, tipus, formacio, grupFormacio, any, durada, descripcio } = work;
  if (!numero || !denominacio || work.id || work.titol) {
    throw new Error('Les obres en concurs requereixen número i denominació genèrica, sense títol ni identificador original.');
  }
  return {
    id: 'obra-' + catalogueNumber(numero), titol: denominacio, estat: 'Presentada a concurs',
    numero, tipus, formacio, grupFormacio, any, durada, descripcio
  };
}
const works = config.obres.filter((work) => work.publica === true).map(catalogueEntry);
const numbers = works.map((work) => work.numero).filter((number) => number != null);
if (numbers.some((number) => !Number.isSafeInteger(number) || number < 1)) {
  throw new Error('El número de catàleg ha de ser un enter positiu.');
}
if (new Set(numbers).size !== numbers.length) {
  throw new Error('Hi ha números de catàleg repetits.');
}
works.sort((a, b) => {
  const first = a.numero ?? Infinity;
  const second = b.numero ?? Infinity;
  if (first !== second) return first - second;
  return Number(b.any ?? 0) - Number(a.any ?? 0) || a.titol.localeCompare(b.titol, 'ca');
});
if (new Set(works.map((work) => slug(work.id))).size !== works.length) {
  throw new Error('Hi ha identificadors de composició repetits.');
}

await rm(dist, { recursive: true, force: true });
await mkdir(new URL('assets/', dist), { recursive: true });
for (const name of ['estil.css', 'cataleg.js', 'escolta.js', 'visor.js', 'monograma.svg']) {
  const content = await readFile(new URL('assets/' + name, root));
  assetVersions.set(name, createHash('sha256').update(content).digest('hex').slice(0, 12));
  await emit('assets/' + name, content);
}

function workLink(id) {
  return 'obres/#' + slug(id);
}

function legacyWorkPage(work) {
  const target = workLink(work.id);
  return '<!doctype html>\n<html lang="ca"><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width, initial-scale=1">' +
    '<title>' + esc(work.titol) + ' · Aarón Fortuño</title>' +
    '<link rel="canonical" href="' + esc(new URL(target, base)) + '">' +
    '<meta http-equiv="refresh" content="0; url=' + esc(href(target)) + '"></head>' +
    '<body><main><p>' + anchor(href(target), 'Obre la fitxa de ' + work.titol) + '</p></main></body></html>\n';
}

async function compositionDetails(work, audio) {
  const id = slug(work.id);
  const pdf = await publicAsset(id, work.pdf, ['.pdf']);
  const fields = [
    ['Núm. de catàleg', catalogueNumber(work.numero)], ['Tipus', work.tipus], ['Gènere', work.genere], ['Any', work.any],
    ['Formació', work.formacio], ['Durada', work.durada], ['Idioma', work.idioma], ['Crèdits', work.credits],
  ].filter(([, value]) => value !== undefined && value !== null && value !== '');
  const melodySource = work.fontMelodia ?
    '<p>' + anchor(https(work.fontMelodia.url), work.fontMelodia.titol) + '</p>' : '';
  const notes = [
    ['Sobre l’obra', paragraphs(work.descripcio)],
    ['Motivació', paragraphs(work.motivacio) + melodySource],
    ['Estrena', paragraphs(work.estrena)],
  ].map(([label, content]) => content ? '<section><h2>' + label + '</h2>' + content + '</section>' : '').join('');
  return (fields.length ? '<section class="work-facts"><h2>Fitxa tècnica</h2><dl>' +
    fields.map(([label, value]) => '<div><dt>' + esc(label) + '</dt><dd>' + esc(value) + '</dd></div>').join('') +
    '</dl></section>' : '') + notes +
    (audio ? '<p class="credit">' + esc(work.maqueta || 'Àudio') + '</p>' : '') +
    (work.escolta ? anchor(https(work.escolta), 'Enllaç d’escolta') : '') +
    (work.video ? anchor(https(work.video), 'Vídeo') : '') +
    '<p><a class="share" href="' + esc(href(workLink(id))) + '">Copia l’enllaç de la fitxa</a></p>' +
    (pdf ? '<section><h2>Partitura</h2><p>' + anchor(pdf, 'Obre el PDF', ' class="button"') +
      '</p><iframe class="pdf-frame" src="' + esc(pdf) + '" title="' + esc('Partitura de ' + work.titol) +
      '" loading="lazy"></iframe></section>' : '') +
    (work.drets ? '<section><h2>Drets i llicència</h2>' + paragraphs(work.drets) + '</section>' : '');
}

async function scoreSystems(id, clip) {
  let previous = -1;
  const systems = [];
  for (const line of clip.partitura || []) {
    const { barres, inicis, ample, alt, fitxer } = line;
    const increasing = (x,i,a) => Number.isFinite(x) && x >= 0 && (!i || x > a[i-1]);
    if (!inicis.length || barres.length !== inicis.length+1 || !barres.every(increasing) ||
        barres.at(-1)>100 || !inicis.every(increasing) || inicis[0] <= previous ||
        (previous < 0 && inicis[0] !== 0) || !(ample>0 && alt>0) || !fitxer) {
      throw new Error('Revisa els compassos de ' + clip.titol);
    }
    previous = inicis.at(-1);
    systems.push({ barres, inicis, ample, alt, src: await publicAsset(id, fitxer, imageTypes) });
  }
  return systems;
}

const compositions = await Promise.all(works.map(async (work) => {
  const id = slug(work.id);
  const track = await publicAsset(id, work.audio, ['.mp3', '.m4a', '.ogg', '.wav', '.opus']);
  const movements = await Promise.all((work.moviments || []).map(async m => ({
    ...m, veus: work.veus, name: m.titol, titol: work.titol + ' · ' + m.titol, maqueta: work.maqueta,
    sheet: await scoreSystems(id, m),
    track: await publicAsset(id, m.audio, ['.mp3']),
    thumbnail: await publicAsset(id, m.miniatura, imageTypes)
  })));
  const details = await compositionDetails(work, track || movements.length);
  await emit('obra/' + id + '/index.html', legacyWorkPage(work));
  const thumbnail = await publicAsset(id, work.miniatura, imageTypes);
  return { ...work, sheet: await scoreSystems(id, work), numero: catalogueNumber(work.numero), details, thumbnail, track, movements };
}));
const compositionColumns = [['titol', 'Títol'], ['tipus', 'Tipus'], ['formacio', 'Formació'], ['any', 'Any']];
if (numbers.length) compositionColumns.unshift(['numero', 'Núm.']);
await emit('obres/index.html', page('Obres', 'obres', catalogue(compositions, {
  title: 'Obres',
  placeholder: numbers.length ? 'Número, títol o formació' : 'Títol, tipus, formació o any',
  columns: compositionColumns,
  variant: 'compositions',
  order: numbers.length ? 'numero:ascending' : 'any:descending',
  empty: 'Les obres apareixeran aquí a mesura que les publiqui.',
}) + resourceDialog(), 'obres/'));

const awardedWork = works.some((work) => work.id === 'colorismes') ?
  anchor(href(workLink('colorismes')), 'Colorismes') : 'Colorismes';
const awardUrl = https(config.premi);
const biographyCa = '<section class="biography-column" lang="ca" aria-labelledby="bio-ca">' +
  '<h2 id="bio-ca" class="language-label">Català</h2>' + paragraphs(config.biografia) +
  '<section class="highlight"><h3>Reconeixements</h3>' +
  '<p class="award-title">Premi de Composició Musical Paquita Madriguera</p>' +
  '<p>Rep el guardó als Premis Ciutat d’Igualada de 2026 per l’obra ' + awardedWork + '.</p>' +
  anchor(awardUrl, 'Llegeix la crònica dels premis') + '</section></section>';
const biographyEn = config.biografiaAngles?.length ?
  '<section class="biography-column" lang="en" aria-labelledby="bio-en">' +
  '<h2 id="bio-en" class="language-label">English</h2>' + paragraphs(config.biografiaAngles) +
  '<section class="highlight"><h3>Recognition</h3>' +
  '<p class="award-title">Paquita Madriguera Prize for Musical Composition</p>' +
  '<p>He receives the prize at the 2026 Ciutat d’Igualada Awards for ' + awardedWork + '.</p>' +
  anchor(awardUrl, 'Read the awards coverage (in Catalan)') + '</section></section>' : '';
const featured = compositions.find(item => item.id === 'colorismes');
const highlight = featured ? '<aside class="feature" aria-label="Obra destacada"><div>' +
  '<small>OBRA DESTACADA · 002</small><h2><a href="' + esc(href(workLink(featured.id))) +
  '">Colorismes</a></h2><p>Premi de Composició Musical Paquita Madriguera · 2026</p>' +
  '<div class="incipits" aria-label="Inicis dels moviments">' +
  featured.movements.map(m => listen(m, esc(m.name))).join('') + '</div></div>' +
  '<canvas id="voices" aria-label="Colorismes · Flauta, oboè, fagot i piano"></canvas></aside>' : '';
const biography = page('Biografia', 'biografia',
  highlight + '<header class="section-top"><h1>Biografia</h1></header><article class="biography">' +
  biographyCa + biographyEn + '</article>');
await emit('index.html', biography);
await emit('biografia/index.html', biography);

const analyses = [...config.analisi].sort((a, b) => a.compositor.localeCompare(b.compositor, 'ca') ||
  a.titol.localeCompare(b.titol, 'ca'));
const analysisItems = await Promise.all(analyses.map(async (work) => {
  const id = slug(work.id);
  if (!['obert', 'reservat'].includes(work.acces)) throw new Error('Accés no vàlid a ' + id);
  const isReserved = work.acces === 'reservat';
  const url = work.url ? (isReserved ? githubFolder(work.url) : https(work.url)) : null;
  const analysisPdf = await publicAsset(id, work.analisiPdf, ['.pdf']);
  const analysisPages = analysisPdf ? await Promise.all((work.previsualitzacioPdf ?? [])
    .map((filename) => publicAsset(id, filename, imageTypes))) : [];
  return {
    ...work, id, url, isReserved, analysisPdf, analysisPages,
    access: isReserved ? (url ? 'Reservat' : 'Reservat (pendent)') : (url || analysisPdf ? 'Obert' : 'En preparació'),
    profile: await publicAsset(id, work.perfil, ['.png']),
    thumbnail: await publicAsset(id, work.miniatura, imageTypes) || analysisPages[0],
  };
}));
await emit('analisi/index.html', page('Anàlisi', 'analisi',
  catalogue(analysisItems, {
    title: 'Anàlisi',
    description: 'Aquí recullo les obres que he analitzat i comparteixo els materials de consulta que puc fer públics, com ara els mapes de calor de les tensions i les anotacions d’anàlisi. Les partitures reservades s’obren a GitHub i requereixen identificació.',
    placeholder: 'Títol, autor, tipus, formació o època',
    columns: [
      ['titol', 'Títol'], ['compositor', 'Autor'], ['tipus', 'Tipus'], ['formacio', 'Formació'],
      ['epoca', 'Època'], ['access', 'Accés'],
    ],
    variant: 'analyses',
    order: 'compositor:ascending',
    empty: 'Les obres estudiades apareixeran aquí.',
  }) + (analysisItems.some((work) => work.profile || work.analysisPdf) ? resourceDialog() : ''), 'analisi/'));
await emit('.nojekyll', '');
console.log('Portal · ' + works.length + ' composicions · ' + analyses.length + ' entrades d’anàlisi');
