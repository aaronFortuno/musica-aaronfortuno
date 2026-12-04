import { copyFile, lstat, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { extname } from 'node:path';

const root = new URL('./', import.meta.url);
const dist = new URL('dist/', root);
const config = JSON.parse(await readFile(new URL('cataleg.json', root), 'utf8'));
const base = baseUrl(process.env.SITE_URL || 'https://musica.aaronfortuno.com/');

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
  const nav = [['', 'Obres', 'obres'], ['biografia/', 'Biografia', 'biografia'], ['analisi/', 'Anàlisi', 'analisi']];
  const isCatalogue = path === '' || path === 'analisi/';
  return '<!doctype html>\n' +
    '<html lang="ca"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">' +
    '<meta name="theme-color" content="#f8f6f0"><title>' + esc(title) + ' · Aarón Fortuño</title>' +
    '<link rel="canonical" href="' + esc(new URL(path, base)) + '">' +
    '<link rel="icon" href="' + href('assets/monograma.svg') + '" type="image/svg+xml">' +
    '<link rel="stylesheet" href="' + href('assets/estil.css') + '">' +
    (isCatalogue ? '<script src="' + href('assets/cataleg.js') + '" defer></script>' : '') +
    '</head><body>' +
    anchor('#contingut', 'Salta al contingut', ' class="skip"') +
    '<header class="masthead"><div class="shell masthead-inner"><a class="brand" href="' + href() + '">' +
    '<img src="' + href('assets/monograma.svg') + '" alt="" width="36" height="36"><span>Aarón Fortuño</span></a>' +
    '<nav aria-label="Principal">' +
    nav.map(([route, label, key]) => anchor(href(route), label,
      section === key ? ' aria-current="' + (path === route ? 'page' : 'location') + '"' : '')).join('') +
    '</nav></div></header><main id="contingut" class="shell main-content">' + body +
    '</main><footer><div class="shell">' + anchor(href(), 'Aarón Fortuño') + '</div></footer></body></html>\n';
}

function catalogue(items, { title, description, placeholder, columns, variant, renderRow, empty }) {
  const hasThumbnails = items.some((item) => item.thumbnail);
  return '<section id="cataleg" class="collection ' + variant + (hasThumbnails ? ' has-thumbnails' : '') +
    '" aria-labelledby="tit-cataleg"><div class="section-top"><div><h1 id="tit-cataleg">' + esc(title) + '</h1>' +
    paragraphs(description) + '</div>' +
    (items.length > 1 ? '<div class="filter" hidden><label for="cerca">Cerca al catàleg</label>' +
      '<input id="cerca" type="search" aria-controls="obres" placeholder="' + esc(placeholder) + '"></div>' : '') +
    '</div>' + (items.length ?
      '<div class="work work-columns" aria-hidden="true">' +
      columns.map((column) => '<span>' + esc(column) + '</span>').join('') + '</div>' +
      '<ul id="obres" class="works" role="list">' + items.map(renderRow).join('') + '</ul>' +
      '<p class="empty" id="sense-resultats" role="status" hidden></p>' :
      '<p class="empty">' + esc(empty) + '</p>') + '</section>';
}

function compositionRow(work) {
  return '<li><a class="work" href="' + href('obra/' + slug(work.id) + '/') + '">' +
    '<span class="work-title">' + esc(work.titol) + '</span>' +
    '<span class="work-meta">' + esc(work.formacio) + '</span>' +
    '<span class="work-year">' + esc(work.any) + '</span>' +
    '<span class="work-arrow" aria-hidden="true">›</span></a></li>';
}

function analysisRow({ id, title, composer, url, access, isReserved, profile, thumbnail }) {
  const titleLink = url ? anchor(url, title, ' class="work-title"') : '<span class="work-title">' + esc(title) + '</span>';
  const preview = thumbnail ? '<img class="work-thumbnail" src="' + esc(thumbnail) +
    '" width="32" height="44" alt="" loading="lazy" decoding="async">' : '';
  const profileLink = profile ? anchor(profile, 'Mapa de calor', ' class="profile-trigger" data-profile-title="' +
    esc(title) + '" aria-label="' + esc('Mapa de calor de ' + title) + '"') : '';
  return '<li id="' + esc(id) + '"><div class="work">' +
    '<div class="work-name">' + preview + titleLink + '</div><span class="work-meta">' + esc(composer) + '</span>' +
    '<div class="work-access"><span' + (isReserved ? ' class="reserved"' : '') + '>' + esc(access) + '</span></div>' +
    '<div class="work-profile">' + profileLink + '</div></div></li>';
}

function profileDialog() {
  return '<dialog id="profile-dialog" class="profile-dialog" aria-labelledby="profile-title"><div class="profile-content">' +
    '<header class="profile-header"><h2 id="profile-title">Mapa de calor</h2>' +
    '<button type="button" class="profile-close" data-profile-close autofocus>Tanca</button></header>' +
    '<div class="profile-media" data-profile-media></div>' +
    '<a class="profile-download" data-profile-download download>Descarrega el PNG</a>' +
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

const works = config.obres.filter((work) => work.publica === true)
  .sort((a, b) => Number(b.any ?? 0) - Number(a.any ?? 0) || a.titol.localeCompare(b.titol, 'ca'));
if (new Set(works.map((work) => slug(work.id))).size !== works.length) {
  throw new Error('Hi ha identificadors de composició repetits.');
}

await rm(dist, { recursive: true, force: true });
await mkdir(new URL('assets/', dist), { recursive: true });
for (const name of ['estil.css', 'cataleg.js', 'monograma.svg']) {
  await copyFile(new URL('assets/' + name, root), new URL('assets/' + name, dist));
}

for (const work of works) {
  const id = slug(work.id);
  const path = 'obra/' + id + '/';
  const pdf = await publicAsset(id, work.pdf, ['.pdf']);
  const audio = await publicAsset(id, work.audio, ['.mp3', '.m4a', '.ogg', '.wav', '.opus']);
  const fields = [['Any', work.any], ['Durada', work.durada], ['Idioma', work.idioma], ['Crèdits', work.credits]]
    .filter(([, value]) => value !== undefined && value !== null && value !== '');
  await emit(path + 'index.html', page(work.titol, 'obres',
    '<header class="detail-lead reading">' + anchor(href('#cataleg'), 'Torna al catàleg', ' class="back-link"') +
    '<h1>' + esc(work.titol) + '</h1>' + (work.formacio ? paragraphs(work.formacio) : '') +
    '</header><article class="reading article">' +
    (fields.length ? '<dl>' + fields.map(([label, value]) => '<div><dt>' + esc(label) + '</dt><dd>' +
      esc(value) + '</dd></div>').join('') + '</dl>' : '') +
    '<h2>Sobre l’obra</h2>' + paragraphs(work.descripcio) +
    (audio || work.escolta ? '<section><h2>Escolta</h2>' + (audio ? '<audio controls preload="none" src="' +
      esc(audio) + '"></audio>' : '') + (work.escolta ? anchor(https(work.escolta), 'Enllaç d’escolta') : '') + '</section>' : '') +
    (pdf ? '<section><h2>Partitura</h2><p>' + anchor(pdf, 'Obre el PDF', ' class="button"') +
      '</p><iframe class="pdf-frame" src="' + esc(pdf) + '" title="Partitura en PDF" loading="lazy"></iframe></section>' : '') +
    (work.drets ? '<section><h2>Drets i llicència</h2>' + paragraphs(work.drets) + '</section>' : '') +
    '</article>', path));
}

await emit('index.html', page('Obres', 'obres', catalogue(works, {
  title: 'Obres',
  placeholder: 'Títol, formació o any',
  columns: ['Obra', 'Formació', 'Any', ''],
  variant: 'compositions',
  renderRow: compositionRow,
  empty: 'Les obres apareixeran aquí a mesura que les publiqui.',
})));

const awardedWork = works.some((work) => work.id === 'colorismes') ?
  anchor(href('obra/colorismes/'), 'Colorismes') : 'Colorismes';
await emit('biografia/index.html', page('Biografia', 'biografia',
  '<header class="section-top"><h1>Biografia</h1></header><article class="reading biography">' +
  paragraphs(config.biografia) + '<section class="highlight"><h2>Reconeixements</h2>' +
  '<h3>Premi de Composició Musical Paquita Madriguera</h3>' +
  '<p>Rep el guardó als Premis Ciutat d’Igualada de 2026 per l’obra ' + awardedWork + '.</p>' +
  anchor(https(config.premi), 'Llegeix la crònica dels premis') + '</section></article>', 'biografia/'));

const analyses = [...config.analisi].sort((a, b) => a.compositor.localeCompare(b.compositor, 'ca') ||
  a.titol.localeCompare(b.titol, 'ca'));
const analysisItems = await Promise.all(analyses.map(async (work) => {
  const id = slug(work.id);
  if (!['obert', 'reservat'].includes(work.acces)) throw new Error('Accés no vàlid a ' + id);
  const isReserved = work.acces === 'reservat';
  const url = work.url ? (isReserved ? githubFolder(work.url) : https(work.url)) : null;
  return {
    id, title: work.titol, composer: work.compositor, url, isReserved,
    access: isReserved ? (url ? 'Reservat' : 'Reservat (pendent)') : (url ? 'Obert' : 'En preparació'),
    profile: await publicAsset(id, work.perfil, ['.png']),
    thumbnail: await publicAsset(id, work.miniatura, ['.png', '.webp', '.jpg', '.jpeg']),
  };
}));
await emit('analisi/index.html', page('Anàlisi', 'analisi',
  catalogue(analysisItems, {
    title: 'Anàlisi',
    description: 'Les fitxes amb accés reservat s’obren a GitHub i requereixen identificació.',
    placeholder: 'Títol o compositor',
    columns: ['Obra', 'Compositor', 'Accés', ''],
    variant: 'analyses',
    renderRow: analysisRow,
    empty: 'Les obres estudiades apareixeran aquí.',
  }) + (analysisItems.some((work) => work.profile) ? profileDialog() : ''), 'analisi/'));
await emit('.nojekyll', '');
console.log('Portal · ' + works.length + ' composicions · ' + analyses.length + ' entrades d’anàlisi');
