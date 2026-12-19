const links = [...document.querySelectorAll('.listen')];
const audio = new Audio();
const bar = document.createElement('section');
bar.className = 'player';
bar.hidden = true;
bar.setAttribute('aria-label', 'Reproductor');
bar.innerHTML = '<div class="shell"><button class="switch" aria-label="Pausa">Ⅱ</button>' +
  '<div><strong></strong><small></small></div><div class="wave"><canvas></canvas>' +
  '<input type="range" min="0" max="1000" value="0" aria-label="Posició de reproducció"></div>' +
  '<output></output><button aria-label="Tanca el reproductor">×</button></div>';
document.body.append(bar);
const toggle = bar.querySelector('.switch');
const seek = bar.querySelector('input');
const wave = bar.querySelector('canvas');
const voices = document.querySelector('#voices');
const notes = JSON.parse(voices?.dataset.notes || '[]');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let current, peaks = [], frame, angle = 0;

function drawScore() {
  if (!voices) return;
  const g = voices.getContext('2d');
  const w = voices.width = voices.clientWidth * 2;
  const h = voices.height = voices.clientHeight * 2;
  const time = audio.currentTime;
  const colors = ['#265b50','#ba6446','#596782','#ab8c50'];
  // Compress distant parts and tilt the time axis around the centre of the score.
  function point(t, pitch, part) {
    const z = part - 1.5;
    const x = t / 42 - .5;
    return [w * (.5 + x * (.88 - z * .033) + z * angle * .018),
      h * (.48 - (pitch - 50) / 85 + z * .07 + x * (.13 + angle * .06))];
  }
  g.lineCap = 'round';
  for (let k = 3; k >= 0; k--) {
    g.strokeStyle = g.fillStyle = colors[k];
    let last;
    for (const [part,t,d,p] of notes) {
      if (part !== k) continue;
      const [x,y] = point(t,p,k);
      const end = point(Math.min(42,t+d),p,k);
      if (last && last[0] <= x + 1 && x - last[0] < w * .045) {
        g.globalAlpha = .32;
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(...last);
        g.bezierCurveTo(x,last[1],last[0],y,x,y);
        g.stroke();
      }
      const active = time >= t && time < t+d && !audio.paused;
      g.globalAlpha = active ? 1 : time > t+d ? .42 : .82;
      g.lineWidth = active ? 9 : 4;
      g.beginPath();
      g.moveTo(x,y);
      g.lineTo(...end);
      g.stroke();
      g.beginPath();
      g.arc(x,y,active ? 10 : 4,0,Math.PI*2);
      g.fill();
      last = end;
    }
  }
}

function update() {
  const ratio = audio.duration ? audio.currentTime / audio.duration : 0;
  seek.value = Math.round(ratio * 1000);
  const clock = t => Math.floor(t/60) + ':' + String(Math.floor(t%60)).padStart(2,'0');
  seek.setAttribute('aria-valuetext',clock(audio.currentTime));
  bar.querySelector('output').textContent = clock(audio.currentTime) + ' / ' + clock(audio.duration || 0);
  const g = wave.getContext('2d');
  const w = wave.width = wave.clientWidth * 2;
  const h = wave.height = 76;
  peaks.forEach((v,i) => {
    g.fillStyle = i < ratio * peaks.length ? '#f6d29b' : '#9eb6ab';
    const height = 4 + v*.7;
    g.fillRect(i*w/peaks.length,(h-height)/2,Math.max(1,w/peaks.length-2),height);
  });
  if (!reduced.matches) drawScore();
}
function state() {
  toggle.textContent = audio.paused ? '▶' : 'Ⅱ';
  toggle.setAttribute('aria-label', audio.paused ? 'Reprodueix' : 'Pausa');
  for (const link of links) {
    const playing = link === current && !audio.paused;
    link.classList.toggle('playing', playing);
    link.textContent = playing ? 'Pausa' : link.dataset.label;
    link.setAttribute('aria-label', link.textContent + ' · ' + link.dataset.name);
  }
  update();
}
function play() {
  audio.play().catch(error => {
    if (error.name !== 'AbortError') bar.querySelector('small').textContent = 'No s’ha pogut reproduir l’àudio';
  });
}
for (const link of links) {
  link.dataset.label = link.textContent;
  link.addEventListener('click', event => {
    event.preventDefault();
    if (current === link && !audio.paused) return audio.pause();
    if (current !== link) {
      current = link;
      audio.src = link.href;
      peaks = JSON.parse(link.dataset.wave);
      bar.querySelector('strong').textContent = link.dataset.name;
      bar.querySelector('small').textContent = link.dataset.credit;
      bar.hidden = false;
    }
    play();
  });
}
toggle.onclick = () => audio.paused ? play() : audio.pause();
bar.querySelector('button:last-child').onclick = () => {
  audio.pause();
  audio.currentTime = 0;
  bar.hidden = true;
  current.focus({preventScroll:true});
};
seek.oninput = () => { if (audio.duration) audio.currentTime = audio.duration * seek.value / 1000; };
audio.ontimeupdate = update;
audio.onplay = audio.onpause = audio.onended = state;
new ResizeObserver(update).observe(wave.parentElement);
if (voices) {
  new ResizeObserver(drawScore).observe(voices);
  const tilt = value => {
    if (reduced.matches) return;
    angle = value;
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(drawScore);
  };
  voices.onpointermove = event => tilt(2 * event.offsetX / voices.clientWidth - 1);
  voices.onpointerleave = () => tilt(0);
}
