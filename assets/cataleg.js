const filter = document.querySelector('.filter');

if (filter) {
  const input = filter.querySelector('input');
  const rows = [...document.querySelectorAll('#obres > li')];
  const empty = document.querySelector('#sense-resultats');
  const normalize = (value) => value.toLocaleLowerCase('ca').normalize('NFD')
    .replace(/\p{M}/gu, '').replace(/[’']/g, "'");
  const searchable = rows.map((row) => normalize(row.querySelector('.work-info').textContent));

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
