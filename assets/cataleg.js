const filter = document.querySelector('.filter');

if (filter) {
  const input = filter.querySelector('input');
  const rows = [...document.querySelectorAll('#obres > li')];
  const empty = document.querySelector('#sense-resultats');
  const normalize = (value) => value.toLocaleLowerCase('ca').normalize('NFD')
    .replace(/\p{M}/gu, '').replace(/[’']/g, "'");
  const searchable = rows.map((row) => {
    const fields = [...row.querySelectorAll('.work-title, .work-meta, .work-year')];
    return normalize(fields.map((field) => field.textContent).join(' '));
  });

  function update() {
    const words = normalize(input.value).trim().split(/\s+/);
    let matches = 0;
    rows.forEach((row, index) => {
      row.hidden = !words.every((word) => searchable[index].includes(word));
      if (!row.hidden) matches++;
    });
    empty.hidden = matches !== 0;
    empty.textContent = matches ? '' : 'Cap obra coincideix amb la cerca.';
  }

  filter.hidden = false;
  input.addEventListener('input', update);
  update();
}

const profileDialog = document.querySelector('#profile-dialog');

if (typeof profileDialog?.showModal === 'function') {
  const title = profileDialog.querySelector('#profile-title');
  const media = profileDialog.querySelector('[data-profile-media]');
  const download = profileDialog.querySelector('[data-profile-download]');
  const close = profileDialog.querySelector('[data-profile-close]');
  let opener;
  let backdropPress = false;

  document.querySelectorAll('[data-profile-title]').forEach((link) => {
    link.setAttribute('aria-haspopup', 'dialog');
    link.setAttribute('aria-controls', profileDialog.id);
    link.addEventListener('click', (event) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      opener = link;
      const name = link.dataset.profileTitle;
      title.textContent = 'Mapa de calor · ' + name;
      const image = document.createElement('img');
      image.src = link.href;
      image.alt = 'Perfil de tensions per compàs de l’obra ' + name;
      media.replaceChildren(image);
      download.href = link.href;
      profileDialog.showModal();
    });
  });
  close.addEventListener('click', () => profileDialog.close());
  profileDialog.addEventListener('pointerdown', (event) => {
    backdropPress = event.target === profileDialog;
  });
  profileDialog.addEventListener('click', (event) => {
    if (backdropPress && event.target === profileDialog) profileDialog.close();
    backdropPress = false;
  });
  profileDialog.addEventListener('close', () => {
    backdropPress = false;
    opener?.focus({ preventScroll: true });
    opener = undefined;
  });
}
