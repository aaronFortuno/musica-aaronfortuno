function createScoreViewer(bar, audio, links, scores) {
  const expand = bar.querySelector('.expand-score');
  const dialog = document.createElement('dialog');
  dialog.className = 'score-viewer';
  dialog.setAttribute('aria-labelledby', 'score-name');
  dialog.innerHTML = `
    <div class="stage">
      <header>
        <div><small>Escolta visual</small><h2 id="score-name"></h2></div>
        <div class="modes" role="group" aria-label="Vista">
          <button>Melodies</button><button>Veus</button><button>Acords</button><button hidden>Partitura</button>
        </div>
        <button class="collapse" aria-label="Minimitza la visualització" title="Minimitza (Esc)" autofocus>↙</button>
      </header>
      <canvas role="img"></canvas>
      <div class="sheet-strip" role="group" aria-label="Partitura del fragment" hidden></div>
      <div class="bar-controls" hidden>
        <button aria-label="Compàs anterior" title="Compàs anterior">‹</button>
        <output></output>
        <button aria-label="Compàs següent" title="Compàs següent">›</button>
        <button aria-pressed="false" title="Repeteix el compàs actual">↻ Repeteix</button>
      </div>
      <div class="parts" role="group" aria-label="Destaca una veu o un instrument"></div>
      <div class="transport"></div>
    </div>`;
  document.body.append(dialog);
  const title = dialog.querySelector('h2');
  const legend = dialog.querySelector('.parts');
  const modes = [...dialog.querySelectorAll('.modes button')];
  const canvas = dialog.querySelector('canvas');
  const ctx = canvas.getContext('2d');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const names = ['Do','Do♯','Re','Mi♭','Mi','Fa','Fa♯','Sol','La♭','La','Si♭','Si'];
  const colors = ['#7ce4c2','#ffad85','#a8baff','#f6d375','#e2a8eb'];
  let parts, tracks, low, high, selected = -1, mode = 0, index, frame, width, height;

  const strip = dialog.querySelector('.sheet-strip');
  const controls = dialog.querySelector('.bar-controls');
  const [back, next, repeat] = controls.querySelectorAll('button');
  const counter = controls.querySelector('output');
  const sheetMode = modes[3];
  let systems = [], bars = [], activeBar = -1, firstBar = 1, looping = false;

  let pendingBar = null, loopBar = -1;
  audio.addEventListener('loadedmetadata', () => {
    if (pendingBar !== null && dialog.open && mode===3) jump(pendingBar);
  });

  function setLoop(value) {
    looping = value;
    loopBar = value ? activeBar : -1;
    repeat.setAttribute('aria-pressed',String(value));
  }

  function buildStrip() {
    // Defer all image requests until the visitor chooses the score.
    if (bars.length) return;
    const maxHeight = Math.max(...systems.map(s => s.alt));
    for (const {src, ample, alt, barres, inicis} of systems) {
      const row = document.createElement('div');
      row.className = 'sheet-row';
      row.style.height = (100*alt/maxHeight) + '%';
      row.style.aspectRatio = ample + ' / ' + alt;
      const image = new Image(ample,alt);
      image.alt = title.textContent + ' · Partitura';
      image.onerror = () => {
        image.onerror = null;
        if (row.isConnected) image.src = src + '?retry=1';
      };
      image.src = src;
      row.append(image);
      inicis.forEach((time,i) => {
        const index = bars.length;
        const button = document.createElement('button');
        const label = index + firstBar === 0 ? 'Anacrusi' : 'Compàs ' + (index+firstBar);
        button.type = 'button';
        button.style.left = barres[i] + '%';
        button.style.width = (barres[i+1]-barres[i]) + '%';
        button.setAttribute('aria-label',label);
        button.title = label;
        button.onclick = () => jump(index);
        row.append(button);
        bars.push({time, button, label});
      });
      strip.append(row);
    }
  }

  function jump(index) {
    if (!bars[index]) return;
    if (looping) loopBar = index;
    if (!Number.isFinite(audio.duration)) {
      pendingBar = index;
      follow(true);
      return;
    }
    pendingBar = null;
    audio.currentTime = bars[index].time;
    follow(true);
  }

  function follow(force=false) {
    if (!bars.length || mode!==3 || !dialog.open) return;
    const time = pendingBar === null ? audio.currentTime : bars[pendingBar].time;
    const current = bars[activeBar];
    const locked = bars[loopBar];
    if (locked && !audio.paused && !audio.seeking &&
        time >= (bars[loopBar+1]?.time ?? audio.duration-.025)) {
      audio.currentTime = locked.time;
      return;
    }
    const index = locked ? loopBar : Math.max(0,bars.findLastIndex(b => b.time <= time+.001));
    if (index===activeBar && !force) return;
    current?.button.removeAttribute('aria-current');
    activeBar = index;
    const {button,label} = bars[index];
    button.setAttribute('aria-current','true');
    counter.textContent = label;
    back.disabled = index===0;
    next.disabled = index===bars.length-1;
    const rect = button.getBoundingClientRect();
    const area = strip.getBoundingClientRect();
    const target = strip.scrollLeft + rect.left-area.left + (rect.width-area.width)/2;
    strip.scrollTo({left:target,behavior:force || reduced.matches ? 'instant' : 'smooth'});
  }

  back.onclick = () => jump(activeBar-1);
  next.onclick = () => jump(activeBar+1);
  repeat.onclick = () => setLoop(!looping);
  bar.querySelector('input[type=range]').addEventListener('input', event => {
    if (looping && Number.isFinite(audio.duration)) {
      const t = audio.duration * event.target.value / event.target.max;
      loopBar = Math.max(0,bars.findLastIndex(b => b.time <= t));
    }
  });
  audio.addEventListener('seeking', () => follow(true));
  audio.addEventListener('ended', () => {
    if (looping && dialog.open && mode===3) {
      jump(loopBar);
      audio.play().catch(() => setLoop(false));
    }
  });
  new ResizeObserver(() => follow(true)).observe(strip);

  dialog.select = link => {
    pendingBar = null;
    systems = JSON.parse(link.dataset.sheet || '[]');
    firstBar = Number(link.dataset.first);
    sheetMode.hidden = !systems.length;
    strip.replaceChildren();
    bars = [];
    activeBar = -1;
    setLoop(false);
    if (sheetMode.hidden && mode===3) modes[0].click();
    index = links.indexOf(link);
    const notes = scores[index];
    parts = JSON.parse(link.dataset.parts);
    expand.hidden = !notes.length || !parts.length;
    if (expand.hidden) return;
    title.textContent = link.dataset.name;
    tracks = parts.map((name,i) => {
      const events = notes.filter(n => n[0] === i).sort((a,b) => a[1]-b[1]);
      const pitches = events.map(n => n[3]);
      return { name, events, min: Math.min(...pitches), max: Math.max(...pitches) };
    });
    low = Math.min(...notes.map(n => n[3])) - 2;
    high = Math.max(...notes.map(n => n[3])) + 2;
    legend.replaceChildren();
    ['Totes', ...parts].forEach((label,i) => {
      const button = document.createElement('button');
      button.textContent = label;
      button.style.setProperty('--tone', colors[i-1] || '#f8f6f0');
      button.onclick = () => highlight(i-1 === selected ? -1 : i-1);
      legend.append(button);
    });
    highlight(-1);
  };

  // Keep the previous frame visible while the live canvas keeps playing.
  let previousFrame;
  function dissolve(from, to) {
    if (!dialog.open || reduced.matches || !from.animate || !from.clientWidth) return;
    previousFrame?.remove();
    const rect = from.getBoundingClientRect();
    const bounds = dialog.getBoundingClientRect();
    const ghost = from.cloneNode(from === strip);
    ghost.inert = true;
    ghost.setAttribute('aria-hidden', 'true');
    Object.assign(ghost.style, {
      position:'absolute', left:(rect.left-bounds.left)+'px', top:(rect.top-bounds.top)+'px',
      width:rect.width+'px', height:rect.height+'px', pointerEvents:'none', zIndex:1
    });
    if (from === canvas) ghost.getContext('2d').drawImage(canvas,0,0);
    dialog.append(ghost);
    ghost.scrollLeft = from.scrollLeft;
    previousFrame = ghost;
    const fade = ghost.animate([{opacity:1},{opacity:0}], {duration:230,easing:'ease-in-out',fill:'forwards'});
    fade.finished.finally(() => ghost.remove());
    to.animate([{opacity:0},{opacity:1}], {duration:240,easing:'ease-out'});
  }

  function highlight(i) {
    if (i !== selected && mode !== 3) dissolve(canvas,canvas);
    selected = i;
    [...legend.children].forEach((b,j) => b.setAttribute('aria-pressed',j-1 === i));
    render();
  }
  modes.forEach((b,i) => b.onclick = () => {
    if (i !== mode) dissolve(mode===3 ? strip : canvas, i===3 ? strip : canvas);
    mode = i;
    const sheet = mode===3;
    canvas.hidden = legend.hidden = sheet;
    strip.hidden = controls.hidden = !sheet;
    if (sheet) {
      buildStrip();
      follow(true);
    } else {
      pendingBar = null;
      setLoop(false);
      resize();
    }
    modes.forEach((btn,j) => btn.setAttribute('aria-pressed',i === j));
    render();
  });
  modes[0].click();
  expand.onclick = () => {
    dialog.querySelector('.transport').append(bar);
    expand.hidden = true;
    dialog.showModal();
    if (mode===3) {
      buildStrip();
      follow(true);
    }
    resize();
    window.umami?.track('obre_visualitzacio', { obra: title.textContent });
  };
  // Both Escape and the two close controls share one exit transition.
  let closing;
  dialog.minimize = () => {
    if (!dialog.open) return;
    if (closing) return closing;
    dialog.dataset.closing = '';
    closing = Promise.allSettled((dialog.getAnimations?.() || []).map(a => a.finished))
      .then(() => dialog.close());
    return closing;
  };
  dialog.querySelector('.collapse').onclick = dialog.minimize;
  dialog.addEventListener('cancel', event => {
    event.preventDefault();
    dialog.minimize();
  });
  dialog.addEventListener('close', () => {
    closing = null;
    delete dialog.dataset.closing;
    previousFrame?.remove();
    pendingBar = null;
    setLoop(false);
    cancelAnimationFrame(frame);
    frame = 0;
    document.body.append(bar);
    expand.hidden = false;
    if (!bar.hidden) expand.focus({ preventScroll:true });
  });

  function resize() {
    if (!dialog.open) return;
    if (mode===3) return render();
    const scale = Math.min(2,window.devicePixelRatio || 1);
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    canvas.width = width*scale;
    canvas.height = height*scale;
    ctx.setTransform(scale,0,0,scale,0,0);
    render();
  }
  new ResizeObserver(resize).observe(canvas);
  function stroke(x,y,x2,y2,size,color,opacity) {
    ctx.globalAlpha = opacity;
    ctx.strokeStyle = color;
    ctx.lineWidth = size;
    ctx.beginPath();
    ctx.moveTo(x,y);
    ctx.lineTo(x2,y2);
    ctx.stroke();
  }
  function dot(x,y,r,color,opacity) {
    ctx.globalAlpha = opacity;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x,y,r,0,Math.PI*2);
    ctx.fill();
  }
  function textAt(label,x,y,align='center',color='#b4c8c0') {
    ctx.globalAlpha = 1;
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.fillText(label,x,y);
  }
  function strength(start,duration,t) {
    const level = Math.min(1, (t-start+.08)/.14, (start+duration-t+.2)/.24);
    return level < 0 ? 0 : level*level*(3-2*level);
  }

  function timeline(t) {
    const rows = mode === 1;
    const margin = rows ? 73 : 45;
    const span = Math.max(6, Math.min(16,width/72));
    const duration = audio.duration || 20;
    const origin = reduced.matches ? 0 : Math.max(0,Math.min(duration-span,t-span*.33));
    const step = (width-margin-14)/(reduced.matches ? duration : span);
    const X = when => margin + (when-origin)*step;
    const Y = pitch => 18 + (high-pitch)/(high-low)*(height-36);
    const lane = height/tracks.length;
    const cursor = X(t);
    ctx.lineCap = 'round';
    for (let second=Math.ceil(origin); second<=duration && X(second)<width; second++) {
      stroke(X(second),0,X(second),height,1,'white',second%5 ? .035 : .09);
    }
    if (!rows) {
      for (let p = Math.ceil(low/12)*12;p<=high;p+=12) {
        stroke(margin,Y(p),width,Y(p),1,'white',.12);
        textAt('Do'+p/12, 4, Y(p),'left');
      }
    }
    if (rows) tracks.forEach(({name},i) => {
      textAt(name, 2, lane*(i+.5),'left',colors[i]);
      stroke(margin,lane*i,width,lane*i,1,'white',.12);
    });
    ctx.save();
    ctx.beginPath();
    ctx.rect(margin-4,0,width-margin+4,height);
    ctx.clip();
    stroke(cursor,0,cursor,height,1.3,'#fff6d8',.6);
    // Paint the selected voice last so overlapping unisons remain legible.
    const order = tracks.map((_,i)=>i).filter(i=>i!==selected);
    if (selected>=0) order.push(selected);
    for (const i of order) {
      const {events,min,max} = tracks[i];
      const color = colors[i];
      const alpha = selected<0 || selected===i ? 1 : .12;
      const weight = Math.max(2, Math.min(10,rows ? lane*.09 : (height-36)/(high-low)*.56));
      let previous;
      for (const [,start,d,pitch] of events) {
        const x = X(start), end = X(Math.min(duration,start+d));
        if (x>width+5) break;
        if (end<margin-60) continue;
        const y = rows ? lane*(i+.5+((min+max)/2-pitch)*.67/Math.max(7,max-min)) : Y(pitch);
        const active = strength(start,d,t);
        if (previous && start-previous.time<.38 && start>=previous.time-.01 && !rows) {
          ctx.globalAlpha = alpha*.34;
          ctx.strokeStyle = color;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(previous.x-3,previous.y);
          ctx.bezierCurveTo(x+2,previous.y,previous.x-2,y,x+3,y);
          ctx.stroke();
        }
        const pad = Math.min(weight*.55,(end-x)*.3);
        stroke(x+pad,y,end-pad,y,weight,color,alpha*(.53+.42*active));
        if (cursor>x) stroke(x+pad,y,Math.max(x+pad,Math.min(cursor,end-pad)),y,weight,color,alpha*.8);
        if (active>0) {
          const cx = Math.max(x,Math.min(cursor,end));
          dot(cx,y,weight*2.6,color,alpha*active*.12);
          dot(cx,y,weight*1.35,color,alpha*active*.45);
          dot(cx,y,weight*.62,'#fffdf3',alpha*active);
        }
        previous = {time:start+d,x:end,y};
      }
    }
    ctx.restore();
  }

  function chords(t) {
    const radius = Math.max(12,Math.min(width,height)*.5-32);
    const centerX = width/2, centerY = height/2;
    const polar = (p,r) => [centerX+r*Math.sin(p*Math.PI/6),centerY-r*Math.cos(p*Math.PI/6)];
    const active = [];
    const levels = Array(12).fill(0);
    tracks.forEach(({events},i) => {
      if (selected>=0 && selected!==i) return;
      for (const [,start,d,pitch] of events) {
        const amount = strength(start,d,t);
        if (!amount) continue;
        const p = pitch%12;
        levels[p] = Math.max(levels[p],amount);
        active.push({ point:polar(p,radius*(1-i*.045)), amount, color:colors[i], p });
      }
    });
    ctx.strokeStyle = '#bcd6cc';
    ctx.lineWidth = 1;
    ctx.globalAlpha = .2;
    ctx.beginPath();
    ctx.arc(centerX,centerY,radius,0,Math.PI*2);
    ctx.stroke();
    names.forEach((name,p) => {
      dot(...polar(p,radius),2,'#bcd6cc',.55);
      textAt(name,...polar(p,radius+19),'center',levels[p]>.35?'#fff5cd':'#9ab2a9');
    });
    active.forEach(({point,amount,color,p},i) => {
      for (const other of active.slice(i+1)) {
        if (other.p!==p) stroke(...point,...other.point,2,color,.52*amount*other.amount);
      }
    });
    for (const {point,amount,color} of active) {
      dot(...point,23*amount,color,.16*amount);
      dot(...point,9*amount,color,amount);
      dot(...point,3*amount,'white',amount);
    }
  }

  function render() {
    if (!dialog.open) return;
    if (mode===3) follow();
    else if (width && height) {
      ctx.clearRect(0,0,width,height);
      ctx.font = '12px system-ui';
      ctx.textBaseline = 'middle';
      if (mode===2) chords(audio.currentTime);
      else timeline(audio.currentTime);
    }
    if (!frame && !audio.paused && !reduced.matches && !document.hidden) {
      frame = requestAnimationFrame(() => { frame = 0; render(); });
    }
  }
  canvas.setAttribute('aria-label','Visualització de les notes sincronitzada amb el fragment');
  for (const event of ['playing','seeked','pause','ended','loadedmetadata']) audio.addEventListener(event,render);
  audio.addEventListener('timeupdate', () => { if (!frame) render(); });
  reduced.addEventListener('change',render);
  document.addEventListener('visibilitychange',render);
  return dialog;
}
