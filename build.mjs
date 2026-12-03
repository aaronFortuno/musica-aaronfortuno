import { copyFile, lstat, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { extname } from 'node:path';

const root = new URL('./', import.meta.url);
const dist = new URL('dist/', root);
const config = JSON.parse(await readFile(new URL('cataleg.json', root), 'utf8'));
const base = baseUrl(process.env.SITE_URL || 'https://musica.aaronfortuno.com/');
const reserved = process.env.ANALISI_PRIVADA_URL ? baseUrl(process.env.ANALISI_PRIVADA_URL) : null;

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
  return '<!doctype html>\n' +
    '<html lang="ca"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">' +
    '<meta name="theme-color" content="#172d28"><title>' + esc(title) + ' · Aarón Fortuño</title>' +
    '<link rel="canonical" href="' + esc(new URL(path, base)) + '">' +
    '<link rel="icon" href="' + href('assets/marca.svg') + '" type="image/svg+xml">' +
    '<link rel="stylesheet" href="' + href('assets/estil.css') + '">' +
    '<script src="' + href('assets/cataleg.js') + '" defer></script>' +
    (section === 'analisi' ? '<script src="' + href('assets/perfils.js') + '" defer></script>' : '') +
    '</head><body>' +
    anchor('#contingut', 'Salta al contingut', ' class="skip"') +
    '<header class="masthead"><div class="shell masthead-inner"><a class="brand" href="' + href() + '">' +
    '<img src="' + href('assets/marca.svg') + '" alt="" width="34" height="34"><span>Aarón Fortuño</span></a>' +
    '<nav aria-label="Principal">' +
    anchor(href(), 'Música', section === 'musica' ? ' aria-current="page"' : '') +
    anchor(href('analisi/'), 'Anàlisi', section === 'analisi' ? ' aria-current="page"' : '') +
    '</nav></div></header><main id="contingut">' + body +
    '</main><footer><div class="shell">' + anchor(href(), 'Aarón Fortuño') + '</div></footer></body></html>\n';
}

function list(title, placeholder, items, empty) {
  return '<section id="cataleg" class="shell collection" aria-labelledby="tit-cataleg"><div class="section-top">' +
    '<h2 id="tit-cataleg">' + esc(title) + '</h2>' +
    (items.length ? '<div class="filter" hidden><label for="cerca">Cerca al catàleg</label>' +
      '<input id="cerca" type="search" aria-controls="obres" placeholder="' + esc(placeholder) + '"></div>' : '') +
    '</div>' + (items.length ? '<ul id="obres" class="works">' + items.map(({ title, meta, url, access, profile }) => {
      if (profile) return analysisRow(title, meta, url, access, profile);
      const row = '<span class="work-info"><span class="work-title">' + esc(title) + '</span>' +
        (meta ? '<span class="work-meta">' + esc(meta) + '</span>' : '') + '</span>' +
        (access ? '<span class="work-access">' + esc(access) + '</span>' : '');
      return '<li>' + (url ? '<a class="work" href="' + esc(url) + '">' + row + '</a>'
        : '<div class="work">' + row + '</div>') + '</li>';
    }).join('') + '</ul><p class="empty" id="sense-resultats" role="status" hidden></p>' :
      '<p class="empty">' + esc(empty) + '</p>') + '</section>';
}

function analysisRow(title, composer, url, access, profile) {
  const panelId = 'perfil-' + profile.id;
  const toggleId = 'obre-' + panelId;
  const titleText = '<span class="work-title">' + esc(title) + '</span>' +
    '<span class="work-meta">' + esc(composer) + '</span>';
  const info = url ? '<a class="work-info" href="' + esc(url) + '">' + titleText + '</a>'
    : '<div class="work-info">' + titleText + '</div>';
  return '<li class="analysis-work"><div class="work">' + info +
    '<div class="work-actions"><span class="work-access">' + esc(access) + '</span>' +
    '<button class="profile-toggle" id="' + toggleId + '" data-profile-toggle type="button" aria-expanded="false" ' +
    'aria-controls="' + panelId + '" aria-label="' + esc('Mapa de calor de ' + title) + '">Mapa de calor</button></div></div>' +
    '<section class="profile-panel" id="' + panelId + '" aria-labelledby="' + toggleId + '" data-profile-id="' + profile.id +
    '" data-profile-source="' + esc(profile.url) + '" hidden>' +
    '<p class="profile-status" role="status"></p>' +
    '<div class="profile-figure" data-profile-chart role="group" aria-label="Gràfic per compàs" hidden></div>' +
    '<div class="profile-tools"><label class="profile-file"><span>Tria el fitxer MuseScore</span>' +
    '<input type="file" accept=".mscz,.mscx" aria-label="' + esc('Fitxer MuseScore de ' + title) + '"></label>' +
    '<button class="profile-download" data-profile-download type="button" hidden>Descarrega el PNG</button></div>' +
    '</section></li>';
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
for (const name of ['estil.css', 'cataleg.js', 'perfils.js', 'marca.svg', 'manuscrit.jpg']) {
  const source = new URL('assets/' + name, root);
  const localImage = name === 'manuscrit.jpg' && !(await lstat(source).catch((error) => {
    if (error.code === 'ENOENT') return null;
    throw error;
  }));
  await copyFile(localImage ? new URL('../compartit/assets/manuscrit.jpg', root) : source, new URL('assets/' + name, dist));
}

for (const work of works) {
  const id = slug(work.id);
  const path = 'obra/' + id + '/';
  const pdf = await publicAsset(id, work.pdf, ['.pdf']);
  const audio = await publicAsset(id, work.audio, ['.mp3', '.m4a', '.ogg', '.wav', '.opus']);
  const fields = [['Any', work.any], ['Durada', work.durada], ['Idioma', work.idioma], ['Crèdits', work.credits]]
    .filter(([, value]) => value !== undefined && value !== null && value !== '');
  await emit(path + 'index.html', page(work.titol, 'musica',
    '<section class="detail-lead"><div class="shell detail">' + anchor(href('#cataleg'), 'Torna al catàleg') +
    '<h1>' + esc(work.titol) + '</h1>' + (work.formacio ? paragraphs(work.formacio) : '') +
    '</div></section><article class="shell detail article">' +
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

await emit('index.html', page('Música', 'musica',
  '<section class="hero"><div class="shell hero-inner"><div class="hero-copy"><h1>Aarón <span>Fortuño</span></h1>' +
  '<p>Composicions pròpies, partitures i enregistraments.</p>' + anchor('#cataleg', 'Veure el catàleg', ' class="button"') +
  '</div><div class="hero-art"><img alt="" width="960" height="771" src="' + href('assets/manuscrit.jpg') +
  '" fetchpriority="high"></div></div></section>' +
  list('Catàleg d’obres', 'Títol, formació o any', works.map((work) => ({
    title: work.titol, meta: [work.formacio, work.any].filter(Boolean).join(' · '),
    url: href('obra/' + slug(work.id) + '/'),
  })), 'Les obres apareixeran aquí a mesura que les publiqui.') +
  '<section class="bio"><div class="shell bio-inner"><h2>Trajectòria musical</h2><div>' +
  paragraphs(config.biografia) + '<div class="highlight"><h3>Premi de Composició Musical Paquita Madriguera</h3>' +
  paragraphs('Premis Ciutat d’Igualada, 2026. Vaig rebre el premi per Colorismes.') +
  anchor(https(config.premi), 'Llegeix la crònica dels premis') + '</div></div></div></section>'));

const analyses = [...config.analisi].sort((a, b) => a.compositor.localeCompare(b.compositor, 'ca') ||
  a.titol.localeCompare(b.titol, 'ca'));
const catalogue = await Promise.all(analyses.map(async (work) => {
  const id = slug(work.id);
  if (!['obert', 'reservat'].includes(work.acces)) throw new Error('Accés no vàlid a ' + id);
  const isReserved = work.acces === 'reservat';
  const url = isReserved ? reserved && new URL('privat/obra/' + id + '/', reserved) : https(work.url);
  return {
    title: work.titol, meta: work.compositor, url,
    access: isReserved ? (reserved ? 'Accés reservat' : 'Accés reservat en preparació') : 'Accés obert',
    profile: { id, url: await publicAsset(id, work.perfil, ['.json']) },
  };
}));
await emit('analisi/index.html', page('Anàlisi', 'analisi',
  '<section class="detail-lead"><div class="shell"><h1>Anàlisi</h1>' +
  '<p>Partitures estudiades. Les fitxes reservades requereixen identificació.</p></div></section>' +
  list('Catàleg de partitures', 'Títol o compositor', catalogue, 'Les obres estudiades apareixeran aquí.'), 'analisi/'));
await emit('.nojekyll', '');
console.log('Portal · ' + works.length + ' composicions · ' + analyses.length + ' entrades d’anàlisi');
