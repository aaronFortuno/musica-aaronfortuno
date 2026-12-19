const table = document.querySelector('.works');
const toolbar = document.querySelector('.catalogue-toolbar');

if (toolbar) {
  const input = toolbar.querySelector('#cerca');
  const filters = [...toolbar.querySelectorAll('[data-filter]')];
  const sortSelect = toolbar.querySelector('[data-sort-select]');
  const body = table.tBodies[0];
  const headers = [...table.querySelectorAll('[data-column]')];
  const status = document.querySelector('#resultats');
  const collator = new Intl.Collator('ca', { numeric: true, sensitivity: 'base' });
  const normalize = (value) => value.toLocaleLowerCase('ca').normalize('NFD')
    .replace(/\p{M}/gu, '').replace(/[’']/g, "'");
  const rows = [...body.rows].filter((row) => !row.classList.contains('work-details')).map((element, index) => {
    const next = element.nextElementSibling;
    const details = next?.classList.contains('work-details') ? next : null;
    const cells = Object.fromEntries([...element.querySelectorAll('[data-field]')]
      .map((cell) => [cell.dataset.field, cell.dataset]));
    const terms = Object.values(cells).flatMap(({ value, filterValue }) => [value, filterValue ?? '']);
    const search = normalize([element.dataset.search ?? '', ...terms].join(' '));
    return { element, details, cells, search, index };
  });

  function order() {
    const [key, direction] = sortSelect.value.split(':');
    const sign = direction === 'ascending' ? 1 : -1;
    const sorted = [...rows].sort((a, b) => {
      const first = a.cells[key];
      const second = b.cells[key];
      if (!first.value || !second.value) return Number(!first.value) - Number(!second.value) || a.index - b.index;
      if ((first.rank === undefined) !== (second.rank === undefined)) {
        return Number(first.rank === undefined) - Number(second.rank === undefined);
      }
      const comparison = first.rank === undefined ?
        collator.compare(first.value, second.value) : Number(first.rank) - Number(second.rank);
      return sign * comparison || a.index - b.index;
    });
    body.append(...sorted.flatMap(({ element, details }) => details ? [element, details] : [element]));
    for (const header of headers) {
      const active = header.dataset.column === key;
      if (active) header.setAttribute('aria-sort', direction);
      else header.removeAttribute('aria-sort');
      header.querySelector('.sort-icon').textContent = active ? (sign === 1 ? '↑' : '↓') : '↕';
    }
  }

  function filter() {
    const query = normalize(input.value).trim();
    const words = query ? query.split(/\s+/) : [];
    const selected = filters.filter((control) => control.value);
    let matches = 0;
    for (const { element, details, cells, search } of rows) {
      const visible = words.every((word) => search.includes(word)) &&
        selected.every((control) => {
          const { value, filterValue } = cells[control.dataset.filter];
          return (filterValue ?? value) === control.value;
        });
      element.hidden = !visible;
      if (details) details.hidden = !visible;
      if (visible) matches++;
    }
    status.textContent = matches === 0 ? 'Cap obra coincideix amb els filtres.' :
      (words.length || selected.length ? matches + (matches === 1 ? ' obra trobada.' : ' obres trobades.') : '');
  }

  for (const header of headers) {
    const button = header.querySelector('button');
    if (!button) continue;
    button.addEventListener('click', () => {
      const key = button.dataset.sort;
      const direction = header.getAttribute('aria-sort') === 'ascending' ? 'descending' : 'ascending';
      sortSelect.value = key + ':' + direction;
      order();
    });
    header.querySelector('.column-label').hidden = true;
    button.hidden = false;
  }
  sortSelect.value = table.dataset.order;
  sortSelect.addEventListener('change', order);
  input.addEventListener('input', filter);
  for (const select of filters) select.addEventListener('change', filter);
  order();
  filter();
  const more = document.createElement('button');
  more.className = 'filter-toggle';
  more.setAttribute('aria-expanded','false');
  const label = () => {
    const n = filters.filter(f => f.value).length;
    more.textContent = 'Filtres i ordre' + (n ? ' (' + n + ')' : '');
  };
  label();
  let disclosure;
  more.onclick = () => {
    const before = toolbar.getBoundingClientRect().height;
    disclosure?.cancel();
    more.setAttribute('aria-expanded', String(toolbar.classList.toggle('expanded')));
    if (!toolbar.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const after = toolbar.getBoundingClientRect().height;
    disclosure = toolbar.animate([
      { maxHeight:before+'px', minHeight:before+'px', overflow:'hidden' },
      { maxHeight:after+'px', minHeight:after+'px', overflow:'hidden' }
    ], { duration:240, easing:'cubic-bezier(.25,.8,.35,1)' });
  };
  toolbar.addEventListener('change', label);
  toolbar.querySelector('.catalogue-search').after(more);
  toolbar.hidden = false;
}

const workToggles = table?.querySelectorAll('.work-toggle');

if (workToggles?.length) {
  const disclosures = new Map();
  let activeWork;

  function openWork(id) {
    if (activeWork === id) return;
    disclosures.get(activeWork)?.(false);
    disclosures.get(id)?.(true);
    activeWork = id;
    if (id) window.umami?.track('obre_fitxa', { obra: id });
  }

  for (const button of workToggles) {
    const row = button.closest('tr');
    const details = row.nextElementSibling;
    const setOpen = (open) => {
      button.setAttribute('aria-expanded', String(open));
      row.toggleAttribute('data-open', open);
      details.inert = !open;
      details.setAttribute('aria-hidden', String(!open));
    };
    setOpen(false);
    row.querySelector('.work-title-static').hidden = true;
    button.hidden = false;
    row.addEventListener('click', event => {
      if (!event.target.closest('a')) openWork(activeWork === row.id ? undefined : row.id);
    });
    disclosures.set(row.id, setOpen);
  }

  const openLinkedWork = () => {
    const id = location.hash.slice(1);
    if (disclosures.has(id)) openWork(id);
  };
  openLinkedWork();
  table.dataset.disclosures = '';
  window.addEventListener('hashchange', openLinkedWork);
}

for (const link of document.querySelectorAll('.share')) {
  link.onclick = async event => {
    event.preventDefault();
    try {
      await navigator.clipboard.writeText(link.href);
      link.textContent = 'Enllaç copiat';
      setTimeout(() => link.textContent = 'Copia l’enllaç de la fitxa', 2200);
    } catch { window.prompt('Copia aquest enllaç', link.href); }
  };
}

const resourceDialog = document.querySelector('#resource-dialog');

if (typeof resourceDialog?.showModal === 'function') {
  const title = resourceDialog.querySelector('#resource-title');
  const media = resourceDialog.querySelector('[data-resource-media]');
  const download = resourceDialog.querySelector('[data-resource-download]');
  const print = resourceDialog.querySelector('[data-resource-print]');
  const printLink = resourceDialog.querySelector('[data-resource-print-link]');
  const close = resourceDialog.querySelector('[data-resource-close]');
  let opener;
  let backdropPress = false;

  document.querySelectorAll('[data-preview-title]').forEach((link) => {
    link.setAttribute('aria-haspopup', 'dialog');
    link.setAttribute('aria-controls', resourceDialog.id);
    link.addEventListener('click', (event) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      opener = link;
      const name = link.dataset.previewTitle;
      const isPdf = link.dataset.previewType === 'pdf';
      const score = link.dataset.previewType === 'score';
      title.textContent = (score ? 'Inici de la partitura · ' : isPdf ? 'Anàlisi harmònica · ' : 'Mapa de calor · ') + name;
      const pages = JSON.parse(link.dataset.previewPages ?? '[]');
      let preview;
      if (pages.length) {
        preview = document.createElement('div');
        preview.className = 'resource-pages';
        preview.tabIndex = 0;
        preview.setAttribute('role', 'region');
        preview.setAttribute('aria-label', 'Pàgines de l’anàlisi');
        pages.forEach((url, index) => {
          const image = document.createElement('img');
          image.src = url;
          image.alt = name + ' · Pàgina ' + (index + 1);
          preview.append(image);
        });
      } else if (isPdf) {
        preview = document.createElement('iframe');
        preview.className = 'pdf-frame';
        preview.title = 'Anàlisi harmònica en PDF de ' + name;
        preview.src = link.href;
      } else {
        preview = document.createElement('img');
        preview.src = link.href;
        preview.alt = score ? 'Inici de ' + name : 'Perfil de tensions per compàs de l’obra ' + name;
      }
      media.replaceChildren(preview);
      if (link.dataset.map) {
        const map = JSON.parse(link.dataset.map);
        if (map.values) exploreMap(preview, map, resourceDialog);
      }
      download.href = link.href;
      download.textContent = score ? 'Descarrega la mostra' : isPdf ? 'Descarrega el PDF' : 'Descarrega el PNG';
      print.hidden = pages.length === 0;
      printLink.href = link.href;
      printLink.hidden = !isPdf || pages.length > 0;
      if (pages.length) {
        print.disabled = true;
        Promise.all(Array.from(preview.children, (image) => image.decode())).then(() => {
          if (media.contains(preview)) print.disabled = false;
        }).catch(() => {
          if (!media.contains(preview)) return;
          print.hidden = true;
          printLink.hidden = false;
        });
      }
      resourceDialog.showModal();
      window.umami?.track(isPdf ? 'obre_analisi' : score ? 'obre_partitura' : 'obre_mapa', { obra: name });
    });
  });
  print.addEventListener('click', () => {
    const pages = media.querySelector('.resource-pages').cloneNode(true);
    pages.className = 'resource-print-pages';
    pages.removeAttribute('tabindex');
    document.body.append(pages);
    window.addEventListener('afterprint', () => pages.remove(), { once: true });
    window.print();
  });
  async function closeResource() {
    if (!resourceDialog.open || resourceDialog.hasAttribute('data-closing')) return;
    resourceDialog.setAttribute('data-closing', '');
    const animations = resourceDialog.getAnimations?.() ?? [];
    await Promise.allSettled(animations.map((animation) => animation.finished));
    resourceDialog.close();
    resourceDialog.removeAttribute('data-closing');
  }

  close.addEventListener('click', closeResource);
  resourceDialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    closeResource();
  });
  resourceDialog.addEventListener('pointerdown', (event) => {
    backdropPress = event.target === resourceDialog;
  });
  resourceDialog.addEventListener('click', (event) => {
    if (backdropPress && event.target === resourceDialog) closeResource();
    backdropPress = false;
  });
  resourceDialog.addEventListener('close', () => {
    backdropPress = false;
    media.replaceChildren();
    opener?.focus({ preventScroll: true });
    opener = undefined;
  });
}

// The timing track belongs to the visitor's recording and stays in this dialog.
function exploreMap(image, { values, starts, pages }, dialog) {
  const box = document.createElement('div');
  box.className = 'explore';
  image.replaceWith(box);
  box.innerHTML = '<div class="plot"><i></i></div><input type="range" min="1" value="1" aria-label="Compàs">' +
    '<p><strong></strong> <span></span></p>' +
    '<details><summary>Sincronitza amb un àudio local</summary>' +
    '<p>El fitxer es queda al dispositiu. La posició és aproximada. Per ajustar-la, pausa al començament d’un compàs, selecciona’l i marca el punt.</p>' +
    '<input type="file" accept="audio/*" aria-label="Àudio local"><audio controls hidden></audio>' +
    '<button hidden>Marca el punt</button> <output></output></details>';
  const plot = box.querySelector('.plot');
  plot.prepend(image);
  const range = box.querySelector('input');
  const marker = plot.querySelector('i');
  const player = box.querySelector('audio');
  const mark = box.querySelector('button');
  const page = document.createElement('img');
  page.onload = () => {
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      page.animate?.([{opacity:0},{opacity:1}],220);
    }
  };
  if (starts && pages.length) box.append(page);
  const n = values.length;
  range.max = n;
  let points = [], objectURL;
  function show(index) {
    const bar = Math.max(1,Math.min(n,index));
    range.value = bar;
    marker.style.left = (6.53 + 89.5 * (bar-.5)/n) + '%';
    const p = starts?.findLastIndex(first => first <= bar);
    box.querySelector('strong').textContent = 'Compàs ' + bar + (p >= 0 ? ' · Pàg. ' + (p+1) : '');
    box.querySelector('span').textContent = values[bar-1].map((v,i) => ['2a','4a','6a','7a'][i] + ' × ' + v).join(' · ');
    if (p >= 0 && pages[p] && page.dataset.index !== String(p)) {
      page.dataset.index = p;
      page.alt = 'Anotacions · Pàgina ' + (p+1);
      page.src = pages[p];
    }
  }
  function times() {
    if (!Number.isFinite(player.duration)) return [];
    const anchors = [...points, [n+1,player.duration]];
    if (anchors[0][0] !== 1) anchors.unshift([1,0]);
    return values.map((_,i) => {
      const j = anchors.findIndex(([bar]) => bar > i+1);
      const [a,t] = anchors[j-1], [b,u] = anchors[j];
      return t + (u-t)*(i+1-a)/(b-a);
    });
  }
  function select(index, seek) {
    show(index);
    const time = times()[Number(range.value)-1];
    if (seek && time != null) player.currentTime = time;
  }
  image.onclick = event => select(1+Math.floor(n*(event.offsetX/image.clientWidth-.0653)/.895),true);
  range.oninput = () => select(Number(range.value), !player.paused);
  box.querySelector('[type=file]').onchange = event => {
    const file = event.target.files[0];
    if (!file) return;
    if (objectURL) URL.revokeObjectURL(objectURL);
    points = [];
    box.querySelector('output').textContent = '';
    player.src = objectURL = URL.createObjectURL(file);
    player.hidden = mark.hidden = false;
  };
  mark.onclick = () => {
    const bar = Number(range.value);
    const next = points.filter(([i]) => i !== bar).concat([[bar,player.currentTime]]).sort((a,b) => a[0]-b[0]);
    const valid = next.every(([,t],i) => t < player.duration && (!i || t > next[i-1][1]));
    if (valid) points = next;
    box.querySelector('output').textContent = valid ? 'Punt marcat al compàs ' + bar : 'Revisa l’ordre dels punts';
  };
  player.ontimeupdate = () => {
    if (!player.paused) show(1+times().findLastIndex(t => t <= player.currentTime));
  };
  dialog.addEventListener('close', () => {
    player.pause();
    if (objectURL) URL.revokeObjectURL(objectURL);
  }, {once:true});
  show(1);
}
