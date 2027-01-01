/* Página de muestra: todo lo que se toca. Va igual en index.html (con servidor) y en muestra.html (un solo archivo). */
(() => {
  const E = JSON.parse(document.getElementById('datos').textContent), porId = Object.fromEntries(E.map((e) => [e.id, e])), M = E.filter((e) => e.muestra);
  const RAR = { comun: 'Común', raro: 'Raro', epico: 'Épico', legendario: 'Legendario' };
  const h = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
  const saca = (id) => document.getElementById(id)?.content.firstElementChild.cloneNode(true) ?? document.createElement('i');
  const dib = (id, quieto = true) => { const s = saca(`t-${id}`); if (quieto) s.classList.add('em--quieto'); s.setAttribute('aria-hidden', 'true'); return s; };
  const pag = document.getElementById('pagina'); let quietos = matchMedia('(prefers-reduced-motion: reduce)').matches, sonido = false;

  /* ── sonido: dos o tres notas, medio segundo como mucho ── */
  let ac; const SON = { risa: [660, 740, 660, 740], llanto: [520, 392, 294], aplauso: [900, 900, 900], choca: [523, 784], chocados: [1046, 1568], animo: [523, 659, 784], fiesta: [330, 1200], jaque: [600, 420, 280], mascuatro: [300, 110], despegue: [180, 360, 720], baile: [392, 523, 392, 659], piedra: [150, 140] };
  const suena = (id) => { if (!sonido) return; ac ??= new (window.AudioContext || window.webkitAudioContext)(); (SON[id] ?? [620, 930]).forEach((f, i) => { const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + i * 0.1; o.type = 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.11, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.13); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + 0.15); }); };

  /* ── 1. la rejilla ── */
  const grupos = [...new Set(E.map((e) => e.de))];
  pag.append(h(`<header><h1>Emotes de muestra</h1><p>16 emotes dibujados y animados de verdad, más el choque de manos entre dos. Se consiguen jugando a cosas distintas, y ninguno se burla de nadie.</p>
    <div class="mandos"><button class="mando" id="quietos" aria-pressed="${quietos}">Menos movimiento</button><button class="mando" id="sonido" aria-pressed="false">Sonido</button></div></header>`));
  const rej = h('<section class="rejilla" aria-label="Los emotes, en movimiento"></section>'); pag.append(rej);
  const ver = new IntersectionObserver((l) => l.forEach((x) => x.target.classList.toggle('lejos', !x.isIntersecting)));
  for (const e of [...M, { id: 'chocados', name: '…¡y chocan!', rarity: 'comun', como: 'Sale cuando alguien contesta a «¡Choca esos cinco!»' }]) {
    const f = h(`<article class="ficha r-${e.rarity}"><div class="ficha__cuadro"></div><div class="ficha__texto"><b>${e.name}</b><span class="rar">${RAR[e.rarity]}</span><span class="como">${e.como}</span></div></article>`);
    f.firstChild.append(dib(e.id, quietos)); rej.append(f); ver.observe(f);
  }
  document.getElementById('quietos').onclick = (ev) => { quietos = !quietos; ev.currentTarget.setAttribute('aria-pressed', quietos); rej.querySelectorAll('.em').forEach((s) => s.classList.toggle('em--quieto', quietos)); };
  document.getElementById('sonido').onclick = (ev) => { sonido = !sonido; ev.currentTarget.setAttribute('aria-pressed', sonido); suena('choca'); };

  /* ── 2. la rueda, en una partida y en la mochila ── */
  let rueda = ['choca', 'risa', 'animo', 'llanto', 'aplauso', 'mascuatro', 'fiesta', 'baile'];
  const sitio = (i, r) => `translate(${Math.round(Math.sin(i * Math.PI / 4) * r)}${'px'},${Math.round(-Math.cos(i * Math.PI / 4) * r)}px)`;
  pag.append(h('<h2>La rueda: ocho, los que cada cual elige</h2>'), h('<p>En la partida se abre con un toque. Toca también a Lucía: te pedirá que le choques la mano. En la mochila se cambian: toca un hueco y luego el emote que quieras poner.</p>'));
  const dos = h('<div class="dos"></div>'); pag.append(dos);
  const mesa = h(`<div class="mesa"><button class="silla silla--ella" id="ella"><span></span>Lucía</button><div class="cartas"></div><div class="silla silla--yo"><span></span>Tú</div><div class="rueda" hidden></div><button class="abre" aria-label="Abrir la rueda de emotes" aria-expanded="false"></button></div>`); dos.append(mesa);
  mesa.querySelector('#ella span').append(saca('a-michi')); mesa.querySelector('.silla--yo span').append(saca('a-pingu')); mesa.querySelector('.abre').append(dib('risa'));
  [['7', '#E5484D', -12, -30], ['4', '#2C9F6B', 9, 30]].forEach(([n, c, r, x]) => mesa.querySelector('.cartas').append(h(`<span class="carta" style="background:${c};transform:translateX(${x}px) rotate(${r}deg)">${n}</span>`)));
  const rd = mesa.querySelector('.rueda'), abre = mesa.querySelector('.abre');
  const abierta = (si) => { rd.hidden = !si; abre.setAttribute('aria-expanded', si); if (si) mesa.querySelectorAll('.globo-em').forEach((g) => g.remove()); };
  abre.onclick = () => abierta(rd.hidden);
  const burbuja = (id, x, y, { grande = false, lado = 'mia', dura = 5200, boton } = {}) => {
    mesa.querySelectorAll('.globo-em').forEach((g) => g.remove());
    const g = h(`<div class="globo-em entra${grande ? ' globo-em--grande' : ` globo-em--${lado}`}" style="left:${x};top:${y}" role="img" aria-label="${porId[id]?.name ?? '¡Chocan esos cinco!'}"></div>`); g.append(dib(id, quietos)); if (boton) g.append(boton); mesa.append(g); suena(id); if (dura) setTimeout(() => g.remove(), dura); return g;
  };
  const chocan = () => burbuja('chocados', '50%', '16.5rem', { grande: true, dura: 6400 });
  const manda = (id) => { abierta(false); if (id !== 'choca') return burbuja(id, '50%', '26.4rem'); const b = h('<button class="chocala">Lucía toca aquí</button>'); b.onclick = chocan; burbuja('choca', '50%', '26.4rem', { dura: 0, boton: b }); };
  mesa.querySelector('#ella').onclick = () => { const b = h('<button class="chocala">¡Chócala!</button>'); b.onclick = chocan; burbuja('choca', '50%', '6.9rem', { dura: 0, boton: b, lado: 'ella' }); };
  const pintaRueda = () => { rd.replaceChildren(h('<button class="rueda__centro">Frases</button>')); rueda.forEach((id, i) => { const b = h(`<button class="hueco r-${porId[id].rarity}" aria-label="${porId[id].name}" style="transform:${sitio(i, 94)}"></button>`); b.append(dib(id)); b.onclick = () => manda(id); rd.append(b); }); };

  const caja = h('<div class="caja"><h3>Mochila · Mis emotes</h3><div class="mia"></div><div class="mira" role="status"></div><div class="mias"></div></div>'); dos.append(caja);
  const mia = caja.querySelector('.mia'), mias = caja.querySelector('.mias'), mira = caja.querySelector('.mira'); let hueco = 0; const LLEVA = { jaque: [8, 10], piedra: [312, 500], lapiz: [4, 10], hula: [0, 1], globo: [0, 1] }, NO = Object.keys(LLEVA), IR = { jaque: 'Jugar al ajedrez', piedra: 'Jugar al Trivial', lapiz: 'Hacer un crucigrama', hula: 'Jugar al Gran Viaje', globo: 'Ver mis deberes' };
  const pintaMia = () => {
    mia.replaceChildren(h(`<div class="mia__centro">Mi<br>rueda</div>`));
    rueda.forEach((id, i) => { const b = h(`<button class="hueco r-${porId[id].rarity}" aria-pressed="${i === hueco}" aria-label="Hueco ${i + 1}: ${porId[id].name}"></button>`), a = i * Math.PI / 4; b.style.left = `${50 + Math.sin(a) * 35}%`; b.style.top = `${50 - Math.cos(a) * 35}%`; b.append(dib(id)); b.onclick = () => { hueco = i; mira.classList.remove('mira--ficha'); mira.textContent = `${porId[id].name} — ${porId[id].hace}.`; pintaMia(); }; mia.append(b); });
    const barra = (id) => `<span class="lleva"><i style="width:${(LLEVA[id][0] / LLEVA[id][1]) * 100}%"></i></span><small>${LLEVA[id][0]} de ${LLEVA[id][1]}</small>`;
    const enseña = (e) => { mira.replaceChildren(dib(e.id, quietos), h(`<div><b>${e.name}</b><span>${e.como}.</span>${barra(e.id)}</div>`), h(`<button class="ir">${IR[e.id]}</button>`)); mira.classList.add('mira--ficha'); };
    const cerca = porId.jaque; if (!mira.dataset.ya) { mira.dataset.ya = 1; enseña(cerca); mira.prepend(h('<small class="mira__t">El que tienes más cerca</small>')); }
    mias.replaceChildren(...[...M].sort((x, y) => NO.includes(x.id) - NO.includes(y.id)).map((e) => { const falta = NO.includes(e.id), b = h(`<button class="r-${e.rarity}${falta ? ' falta' : ''}" aria-label="${e.name}${falta ? `. Te falta: ${e.como}. Llevas ${LLEVA[e.id].join(' de ')}` : ''}"${rueda.includes(e.id) ? ' data-puesto' : ''}></button>`); b.append(dib(e.id)); if (falta) b.append(...h(`<div>${barra(e.id)}</div>`).childNodes);
      b.onclick = () => { if (falta) { enseña(e); return; } mira.classList.remove('mira--ficha'); const ya = rueda.indexOf(e.id); if (ya >= 0) rueda[ya] = rueda[hueco]; rueda[hueco] = e.id; mira.textContent = `${e.name} ya está en tu rueda.`; pintaMia(); pintaRueda(); }; return b; }));
  };
  pintaRueda(); pintaMia(); mira.before(h('<p class="mira__guia">Toca un hueco de la rueda y después el emote que quieras poner.</p>'));
  if (location.hash === '#rueda') abierta(true); if (location.hash === '#choca') chocan(); if (location.hash === '#ella') mesa.querySelector('#ella').click();

  /* ── 3. a 48 puntos ── */
  pag.append(h('<h2>Así se ven en pequeño</h2>'), h('<p>A 48 puntos, quietos, que es como salen en la rueda y con «Menos movimiento».</p>'));
  for (const c of ['oscuro', 'claro']) { const t = h(`<div class="tam tam--${c}"></div>`); M.forEach((e) => t.append(dib(e.id))); pag.append(t); }

  /* ── 4. la lista entera ── */
  pag.append(h(`<h2>Los ${E.length} de la lista</h2>`), h(`<p>${M.length} ya están dibujados. Los demás están pensados y se dibujan en dos tandas; la segunda la eligen los niños.</p>`), h(`<div class="leyenda">${Object.entries(RAR).map(([r, n]) => `<span class="r-${r}">${n}: ${E.filter((e) => e.rarity === r).length}</span>`).join('')}</div>`));
  const todos = h('<div class="todos"></div>'); pag.append(todos);
  for (const g of grupos) { const s = h(`<section><h3>${g}</h3><ul></ul></section>`); for (const e of E.filter((x) => x.de === g)) { const li = h(`<li class="r-${e.rarity}"><span class="punto${e.muestra ? '' : ' punto--vacio'}"></span><div><b>${e.name}</b><span>${e.hace}.</span><span class="rar">${RAR[e.rarity]} · ${e.como}</span></div></li>`); if (e.muestra) li.firstChild.append(dib(e.id)); s.lastChild.append(li); } todos.append(s); }
})();
