/* Painel RP Dellamed — sininho de tarefas.
   Mostra, ao lado do nome no topo, as tarefas abertas do checklist (eventos e patrocínios) em que a pessoa
   que entrou é a Responsável, e marca as novas desde a última vez que ela abriu o sininho.
   Com o painel aberto, avisa na hora (aviso na tela e, se a pessoa permitir, notificação do navegador).
   Lê EVENTOS e PATROS do app.js e o perfil do Nuvem; não grava nada no banco. */
(function () {
  'use strict';
  const APELIDOS = { kim: 'kimberly', kimi: 'kimberly', elo: 'eloysa', eloy: 'eloysa' };
  const norm = n => String(n || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ']/g, '').replace(/\s+/g, ' ').trim();
  function mesmaPessoa(resp, nome) {
    const a = norm(resp), b = norm(nome);
    if (!a || !b) return false;
    if (a === b || a.replace(/ /g, '') === b.replace(/ /g, '')) return true;
    const x = a.split(' '), y = b.split(' ');
    const p = APELIDOS[x[0]] || x[0];
    const primeiro = p === y[0] || (x.length === 1 && p.length >= 3 && y[0].indexOf(p) === 0);
    if (!primeiro) return false;
    if (x.length === 1 || y.length === 1) return true;
    return x[x.length - 1] === y[y.length - 1];
  }
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const dataBR = iso => /^\d{4}-\d{2}-\d{2}$/.test(iso || '') ? iso.slice(8, 10) + '/' + iso.slice(5, 7) : '';

  function eu() {
    const N = window.Nuvem;
    if (!N || !N.perfil || !N.usuario) return null;
    return { email: (N.usuario.email || '').toLowerCase(), nomes: [N.perfil.nome, N.usuario.displayName].filter(Boolean) };
  }
  function lista(nome) { try { return typeof nome === 'function' ? nome() : []; } catch (_) { return []; } }
  function minhas(me) {
    const out = [];
    const docs = [].concat(
      lista(() => EVENTOS).map(e => ({ e, tipo: 'Evento' })),
      lista(() => PATROS).map(e => ({ e, tipo: 'Patrocínio' })));
    docs.forEach(({ e, tipo }) => (e.tarefas || []).forEach(t => {
      const [txt, w, feito, resp, prazo] = t;
      if (feito || !String(resp || '').trim() || !String(txt || '').trim()) return;
      if (!me.nomes.some(n => mesmaPessoa(resp, n))) return;
      out.push({ k: e.id + '|' + txt.trim() + '|' + norm(resp), t: txt.trim(), w: w || '', prazo: prazo || '', id: e.id, nome: e.nome || '', tipo,
        euMesma: String(e.atualizadoPor || '').toLowerCase() === me.email });
    }));
    return out.sort((a, b) => (a.prazo || '9') < (b.prazo || '9') ? -1 : 1);
  }

  const CHAVE = me => 'painel-rp-avisos2-' + me.email;
  function lerVistas(me) { try { const v = JSON.parse(localStorage.getItem(CHAVE(me)) || 'null'); return Array.isArray(v) ? new Set(v) : null; } catch (_) { return null; } }
  function salvarVistas(me, set) { try { localStorage.setItem(CHAVE(me), JSON.stringify([...set].slice(-800))); } catch (_) {} }

  let VISTAS = null, NOVAS = [], AVISADAS = new Set(), PRONTO = false, AQUECER = 0;

  function atualizar() {
    const me = eu();
    if (!me) return;
    // Só começa quando eventos e patrocínios terminaram de carregar; antes disso, tarefa que ainda não chegou pareceria nova.
    let carregou = false;
    try { carregou = !!(carregado && patCarregado); } catch (_) { carregou = false; }
    if (!carregou) return;
    const ms = minhas(me);
    if (!VISTAS) {
      VISTAS = lerVistas(me);
      if (!VISTAS) { VISTAS = new Set(); AQUECER = 3; } // primeira vez neste navegador: começa do zero
    }
    // Nos primeiros segundos da primeira vez, o que aparece é o que já existia: entra como visto, sem aviso.
    if (AQUECER > 0) { AQUECER--; ms.forEach(x => VISTAS.add(x.k)); salvarVistas(me, VISTAS); }
    NOVAS = ms.filter(x => !VISTAS.has(x.k) && !x.euMesma);
    if (PRONTO) NOVAS.filter(x => !AVISADAS.has(x.k)).forEach(avisarAgora);
    NOVAS.forEach(x => AVISADAS.add(x.k));
    PRONTO = true;
    desenhar(me, ms);
  }

  function avisarAgora(x) {
    const msg = 'Tarefa nova para você: ' + x.t + ' · ' + x.nome;
    if (typeof toast === 'function') toast(msg);
    try {
      if ('Notification' in window && Notification.permission === 'granted') {
        const n = new Notification('Painel RP · tarefa nova', { body: x.t + '\n' + x.tipo + ': ' + x.nome, tag: x.k });
        n.onclick = () => { window.focus(); location.hash = x.id; n.close(); };
      }
    } catch (_) {}
  }

  const SINO = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>';

  function desenhar(me, ms) {
    const chip = document.querySelector('details.uchip');
    if (!chip) return;
    let box = document.getElementById('sinoBox');
    if (!box || box.nextElementSibling !== chip) {
      if (box) box.remove();
      box = document.createElement('details');
      box.id = 'sinoBox'; box.className = 'sino';
      chip.parentNode.insertBefore(box, chip);
      box.addEventListener('toggle', () => { if (box.open) { posicionar(box); const me2 = eu(); if (me2) { minhas(me2).forEach(x => VISTAS.add(x.k)); salvarVistas(me2, VISTAS); } } else { atualizar(); } });
    }
    const n = NOVAS.length;
    const podeNotif0 = 'Notification' in window && Notification.permission === 'default';
    const sig = JSON.stringify([ms.map(x => x.k + x.prazo + x.nome), NOVAS.map(x => x.k), podeNotif0]);
    if (box._sig === sig) return;
    box._sig = sig;
    const aberto = box.open;
    const novasK = new Set(NOVAS.map(x => x.k));
    const podeNotif = 'Notification' in window && Notification.permission === 'default';
    box.innerHTML = `<summary aria-label="${n ? n + (n === 1 ? ' tarefa nova' : ' tarefas novas') : 'Minhas tarefas'}">${SINO}${n ? `<span class="sino-n">${n > 9 ? '9+' : n}</span>` : ''}</summary>
      <div class="sino-menu" role="dialog" aria-label="Minhas tarefas">
        <div class="sino-tit"><b>Minhas tarefas</b><span>${ms.length} ${ms.length === 1 ? 'aberta' : 'abertas'}</span></div>
        ${ms.length ? `<ul>${ms.slice(0, 30).map(x => `<li><a href="#${esc(x.id)}">${novasK.has(x.k) ? '<span class="sino-nova">Nova</span>' : ''}<b>${esc(x.t)}</b>
          <small>${esc(x.tipo)}: ${esc(x.nome)}${x.prazo ? ' · prazo ' + dataBR(x.prazo) : ''}</small></a></li>`).join('')}</ul>`
          : '<div class="sino-vazio">Nenhuma tarefa aberta com o seu nome no Responsável.</div>'}
        ${podeNotif ? '<button type="button" class="sino-perm" data-sinoperm>Avisar também no navegador</button>' : ''}
      </div>`;
    if (aberto) box.open = true;
    posicionar(box);
    const b = box.querySelector('[data-sinoperm]');
    if (b) b.onclick = ev => { ev.preventDefault(); Notification.requestPermission().then(() => atualizar()); };
    box.querySelectorAll('.sino-menu a').forEach(a => a.addEventListener('click', () => { box.open = false; }));
  }

  // O topo esconde o que passa da borda: o menu fica fixo na tela, logo abaixo do sininho.
  function posicionar(box) {
    const m = box.querySelector('.sino-menu'), s = box.querySelector('summary');
    if (!m || !s) return;
    const r = s.getBoundingClientRect();
    m.style.top = Math.round(r.bottom + 8) + 'px';
    const w = Math.min(360, window.innerWidth - 32);
    m.style.right = Math.max(16, Math.min(Math.round(window.innerWidth - r.right), window.innerWidth - w - 16)) + 'px';
  }
  window.addEventListener('resize', () => { const b = document.getElementById('sinoBox'); if (b && b.open) posicionar(b); });
  window.addEventListener('scroll', () => { const b = document.getElementById('sinoBox'); if (b && b.open) b.open = false; }, { passive: true });

  const css = document.createElement('style');
  css.textContent = `
.sino{position:relative;z-index:7;margin-left:auto}
.sino summary{list-style:none;display:flex;align-items:center;justify-content:center;width:44px;height:44px;border:1px solid rgba(255,255,255,.3);border-radius:999px;color:var(--white);cursor:pointer;position:relative}
.sino summary::-webkit-details-marker{display:none}
.sino summary:hover{background:var(--navy-2)}
.sino summary:focus-visible{outline:3px solid var(--sky);outline-offset:2px}
.sino-n{position:absolute;top:-4px;right:-4px;min-width:20px;height:20px;padding:0 5px;border-radius:999px;background:var(--sky);color:var(--navy);font:700 12px/20px var(--font-body);text-align:center}
.sino-menu{position:fixed;font-family:var(--font-body);right:16px;top:80px;width:min(360px,calc(100vw - 32px));max-height:70vh;overflow:auto;background:var(--white);color:var(--ink);border:1px solid var(--line);border-radius:var(--r);box-shadow:0 12px 32px rgba(30,44,79,.18);padding:12px}
.sino-tit{display:flex;justify-content:space-between;align-items:baseline;margin:2px 4px 8px;font-size:15px}.sino-tit span{color:var(--muted);font-size:13px}
.sino-menu ul{list-style:none;margin:0;padding:0}
.sino-menu li a{display:block;padding:10px;border-radius:8px;color:var(--ink);text-decoration:none;font-size:14px;line-height:1.35}
.sino-menu li a:hover,.sino-menu li a:focus-visible{background:var(--bg);outline:none}
.sino-menu li small{display:block;color:var(--muted);font-size:12px;margin-top:2px}
.sino-nova{display:inline-block;margin-right:6px;padding:1px 7px;border-radius:999px;background:var(--navy);color:var(--white);font-size:11px;font-weight:700;vertical-align:1px}
.sino-vazio{color:var(--muted);font-size:14px;margin:6px 4px 10px}
.sino-perm{width:100%;margin-top:8px;min-height:40px;border:1px solid var(--line);border-radius:8px;background:var(--white);color:var(--navy);font:600 14px var(--font-body);cursor:pointer}
.sino-perm:hover{background:var(--bg)}
`;
  document.head.appendChild(css);

  // O app redesenha o topo a cada mudança: confere de tempos em tempos e quando a tela muda.
  setInterval(atualizar, 4000);
  new MutationObserver(() => { if (!document.getElementById('sinoBox') && document.querySelector('details.uchip')) atualizar(); })
    .observe(document.body, { childList: true, subtree: true });
  document.addEventListener('click', ev => { const s = document.getElementById('sinoBox'); if (s && s.open && !s.contains(ev.target)) s.open = false; });
  document.addEventListener('keydown', ev => { const s = document.getElementById('sinoBox'); if (ev.key === 'Escape' && s && s.open) { s.open = false; s.querySelector('summary').focus(); } });
})();
