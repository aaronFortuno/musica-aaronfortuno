const links = [...document.querySelectorAll('.listen')];
const audio = new Audio();
const bar = document.createElement('section');
bar.className = 'player';
bar.hidden = true;
bar.setAttribute('aria-label', 'Reproductor');
bar.innerHTML = '<div class="shell"><button class="switch" aria-label="Pausa">Ⅱ</button>' +
  '<div><strong></strong><small></small></div><div class="wave"><canvas></canvas>' +
  '<input type="range" min="0" max="1000" value="0" aria-label="Posició de reproducció"></div>' +
  '<output></output><button class="expand-score" aria-label="Amplia la visualització" title="Visualització musical" hidden>' +
  '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true">' +
  '<path d="M3 9v6m4-10v14m5-17v20m5-15v10m4-8v6"/></svg><span>Visualitza</span></button><button aria-label="Tanca el reproductor">×</button></div>';
document.body.append(bar);
const toggle = bar.querySelector('.switch');
const seek = bar.querySelector('input');
const wave = bar.querySelector('canvas');
const voices = document.querySelector('#voices');
const scores = links.map(link => JSON.parse(link.dataset.notes));
const viewer = createScoreViewer(bar, audio, links, scores);
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let current, peaks = [], frame, angle = 0, targetAngle = 0, previousTime = 0;
const smooth = value => {
  const x = Math.max(0, Math.min(1, value));
  return x*x*(3-2*x);
};
const palettes = [
  ['#265b50','#ba6446','#596782','#ab8c50'],
  ['#972f22','#c25131','#805644','#c48b51'],
  ['#326865','#467a95','#585f87','#619a90']
];

function tick(now) {
  frame = 0;
  const dt = Math.min(50, now - previousTime);
  previousTime = now;
  angle += (targetAngle - angle) * (1 - Math.exp(-dt/105));
  if (Math.abs(targetAngle - angle) < .001) angle = targetAngle;
  drawScore();
  if (angle !== targetAngle || (!audio.paused && !audio.ended)) animate();
}

function animate() {
  if (!viewer.open && !frame && !reduced.matches && !document.hidden) frame = requestAnimationFrame(tick);
}

function drawScore() {
  if (!voices || viewer.open) return;
  const g = voices.getContext('2d');
  const w = voices.width, h = voices.height;
  g.clearRect(0,0,w,h);
  const index = Math.max(0, links.indexOf(current));
  const notes = scores[index] || [];
  const colors = palettes[index] || palettes[0];
  const time = reduced.matches || bar.hidden ? -1 : audio.currentTime;
  const duration = 20;
  // Compress distant parts and tilt the time axis around the centre of the score.
  function point(t, pitch, part) {
    const z = part - 1.5;
    const x = t / duration - .5;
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
      const end = point(Math.min(duration,t+d),p,k);
      if (last && last[0] <= x + 1 && x - last[0] < w * .045) {
        g.globalAlpha = .32;
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(...last);
        g.bezierCurveTo(x,last[1],last[0],y,x,y);
        g.stroke();
      }
      // Crossfade the accents while each marker follows the sounding note.
      const attack = smooth((time-t+.09)/.15);
      const release = smooth((time-t-d+.045)/.23);
      const active = attack * (1-release);
      g.globalAlpha = .82 + .18*active - .4*release;
      g.lineWidth = 4 + 5*active;
      g.beginPath();
      g.moveTo(x,y);
      g.lineTo(...end);
      g.stroke();
      g.beginPath();
      g.arc(x,y,4,0,Math.PI*2);
      g.fill();
      if (active > 0) {
        const [cx,cy] = point(Math.max(t,Math.min(time,t+d)),p,k);
        g.globalAlpha = active * .18;
        g.beginPath();
        g.arc(cx,cy,18,0,Math.PI*2);
        g.fill();
        g.globalAlpha = active;
        g.beginPath();
        g.arc(cx,cy,9,0,Math.PI*2);
        g.fill();
      }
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
  if (voices && !frame) drawScore();
}
function state() {
  toggle.textContent = audio.paused ? '▶' : 'Ⅱ';
  toggle.setAttribute('aria-label', audio.paused ? 'Reprodueix' : 'Pausa');
  for (const link of links) {
    const playing = link === current && !audio.paused;
    link.classList.toggle('playing', playing);
    link.textContent = playing && !link.closest('.incipits, .movement') ? 'Pausa' : link.dataset.label;
    link.setAttribute('aria-label', (playing ? 'Pausa' : 'Escolta') + ' · ' + link.dataset.name);
  }
  update();
}
function play() {
  audio.play().catch(error => {
    if (error.name !== 'AbortError') bar.querySelector('small').textContent = 'No s’ha pogut reproduir l’àudio';
  });
}
let slide;
function revealPlayer(opening) {
  slide?.cancel();
  if (reduced.matches || !bar.animate) return;
  const frames = [{ transform:'translateY(100%)', opacity:0 }, { transform:'translateY(0)', opacity:1 }];
  slide = bar.animate(opening ? frames : frames.reverse(), {
    duration:opening ? 300 : 195, easing:opening ? 'cubic-bezier(.2,.8,.25,1)' : 'ease-in'
  });
  return slide;
}

for (const link of links) {
  link.dataset.label = link.textContent;
  link.addEventListener('click', event => {
    event.preventDefault();
    if (current === link && !audio.paused) return audio.pause();
    if (current !== link || bar.hidden || bar.inert) {
      const opening = bar.hidden || bar.inert;
      bar.inert = false;
      current = link;
      audio.src = link.href;
      viewer.select(link);
      peaks = JSON.parse(link.dataset.wave);
      bar.querySelector('strong').textContent = link.dataset.name;
      bar.querySelector('small').textContent = link.dataset.credit;
      bar.hidden = false;
      if (opening) revealPlayer(true);
      else if (!reduced.matches) {
        const fade = [{opacity:.18},{opacity:1}];
        bar.querySelector('strong').parentElement.animate?.(fade,220);
        wave.animate?.(fade,220);
        voices?.animate?.(fade,260);
      }
    }
    play();
  });
}
bar.querySelector('.expand-score').addEventListener('click', () => slide?.cancel());
toggle.onclick = () => audio.paused ? play() : audio.pause();
bar.querySelector('button:last-child').onclick = async () => {
  audio.pause();
  bar.inert = true;
  if (viewer.open) await viewer.minimize();
  else {
    const exit = revealPlayer(false);
    if (exit) {
      try { await exit.finished; } catch { return; }
    }
  }
  if (!bar.inert) return;
  audio.currentTime = 0;
  bar.hidden = true;
  bar.inert = false;
  counted = false;
  if (voices) drawScore();
  current.focus({preventScroll:true});
};
seek.oninput = () => { if (audio.duration) audio.currentTime = audio.duration * seek.value / 1000; };
// Count a successful start only once, including across pauses and buffering.
let counted = false;
audio.addEventListener('loadstart', () => { counted = false; });
audio.addEventListener('ended', () => { counted = false; });
audio.addEventListener('playing', () => {
  if (counted || !current) return;
  counted = true;
  window.umami?.track('escolta_fragment', { obra: current.dataset.name });
});
audio.ontimeupdate = update;
audio.onplay = audio.onpause = audio.onended = state;
new ResizeObserver(update).observe(wave.parentElement);
if (voices) {
  viewer.addEventListener('close', () => { drawScore(); animate(); });
  new ResizeObserver(() => {
    voices.width = voices.clientWidth * 2;
    voices.height = voices.clientHeight * 2;
    drawScore();
  }).observe(voices);
  audio.addEventListener('playing',animate);
  document.addEventListener('visibilitychange',animate);
  reduced.onchange = () => {
    angle = targetAngle = 0;
    drawScore();
    animate();
  };
  voices.onpointermove = event => {
    if (reduced.matches) return;
    targetAngle = 2 * event.offsetX / voices.clientWidth - 1;
    animate();
  };
  voices.onpointerleave = () => {
    targetAngle = 0;
    animate();
  };
}
