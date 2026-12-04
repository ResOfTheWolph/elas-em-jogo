/**
 * ELAS EM JOGO — aplicação cliente (JavaScript moderno, sem dependências)
 * ------------------------------------------------------------------
 *  - Carrega dados.json (ficheiro estático, atualizado à mão no GitHub). Custo: zero.
 *  - Navegação por separadores e filtros sem recarregar a página (hash routing).
 *  - Contagem decrescente para o próximo jogo do SL Benfica (futebol/futsal/voleibol).
 */
// ─────────────────────────────── Configuração ───────────────────────────────
const DATA_URL = 'dados.json';
const DATA_TIMEOUT_MS = 8000;
const AUTO_REFRESH_MS = 15 * 60 * 1000;
const TZ = 'Europe/Lisbon';
const HL = /benfica|portugal/i; // equipas em destaque (encarnado)
const BENFICA = /benfica/i;
const TABS = ['benfica', 'nacionais', 'europa', 'selecao', 'tv', 'bilhetes'];
const BENFICA_SPORTS = ['futebol', 'futsal', 'voleibol'];

const state = {
  data: null,
  loadedFrom: null, // 'ok' | 'erro'
  tab: 'benfica',
  filters: {
    benfica: 'todos',
    nacionais: 'liga-placard-futsal-fem',
    europa: 'futsal',
    selecao: 'todas',
    tv: 'todas',
  },
  nextSport: 'auto',
  squadSport: null,
  nextMatch: null,
  countdownTimer: null,
};

// ─────────────────────────────── Utilitários ───────────────────────────────
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

const esc = (v) =>
  String(v ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);

const fmtDateTime = new Intl.DateTimeFormat('pt-PT', { timeZone: TZ, weekday: 'short', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
const fmtDate = new Intl.DateTimeFormat('pt-PT', { timeZone: TZ, weekday: 'short', day: '2-digit', month: 'short' });
const fmtLongDate = new Intl.DateTimeFormat('pt-PT', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long' });
const fmtTime = new Intl.DateTimeFormat('pt-PT', { timeZone: TZ, hour: '2-digit', minute: '2-digit' });

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const ts = (iso) => Date.parse(iso);

function relTime(iso) {
  const diff = Date.now() - ts(iso);
  if (!Number.isFinite(diff)) return '—';
  const min = Math.round(diff / 60000);
  if (min < 1) return 'agora';
  if (min < 60) return `há ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `há ${h} h`;
  return `há ${Math.round(h / 24)} d`;
}

const SPORT_LABEL = { futsal: 'Futsal', futebol: 'Futebol', voleibol: 'Voleibol' };

function sportIcon(sport) {
  if (sport === 'voleibol') {
    return '<svg class="sport-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 1 4 7.5M3.5 9.5A9 9 0 0 1 12 12M20.5 14.5A9 9 0 0 1 12 12M12 12a9 9 0 0 1-6 7.7"/></svg>';
  }
  return '<svg class="sport-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7.5l3.8 2.8-1.5 4.4H9.7l-1.5-4.4z"/><path d="M12 3v4.5M20.6 9.4l-4.8.9M17.3 19.5l-3-4.8M6.7 19.5l3-4.8M3.4 9.4l4.8.9"/></svg>';
}

// Emblemas por iniciais (sem logótipos de clubes)
// Camisolas genéricas com as cores/padrões tradicionais (sem emblemas, marcas ou patrocinadores)
// [regex, padrão, cor 1, cor 2, cor dos acabamentos, cor do texto]
const KITS = [
  [/benfica/i, 'solid', '#D21F3C', '#D21F3C', '#ffffff', '#ffffff'],
  [/portugal/i, 'solid', '#C21A35', '#C21A35', '#1E7A3E', '#F2D88E'],
  [/sporting/i, 'hoops', '#1F7A5A', '#ffffff', '#1F7A5A', '#0F3D2D'],
  [/\bfc porto\b/i, 'vstripes', '#1E4FA3', '#ffffff', '#1E4FA3', '#0E2A5C'],
  [/braga/i, 'sleeves', '#C8202F', '#ffffff', '#ffffff', '#ffffff'],
  [/mar[íi]timo/i, 'halves', '#2C7A4B', '#C8202F', '#ffffff', '#ffffff'],
  [/vit[óo]ria/i, 'solid', '#F4F4F2', '#F4F4F2', '#1C1F24', '#1C1F24'],
  [/espanha|spain/i, 'solid', '#B8202E', '#B8202E', '#F2C230', '#F2C230'],
  [/brasil/i, 'solid', '#F2D230', '#F2D230', '#1E8E3E', '#1E6B34'],
  [/fran[çc]a/i, 'solid', '#1D3D8F', '#1D3D8F', '#ffffff', '#ffffff'],
  [/finl[âa]ndia/i, 'solid', '#F4F6FA', '#F4F6FA', '#1F4E9C', '#1F4E9C'],
];
// Compatibilidade: cor principal por equipa
const TEAM_COLORS = KITS.map(([re, , c1, , , txt]) => [re, c1, txt]);
const PALETTE = ['#0E5E6F', '#3AA6B5', '#5B6B80', '#B08D3C', '#7C6A9E', '#4C8C7A', '#8C5E58', '#46607D'];
const PREFIXES = new Set(['SL', 'FC', 'SC', 'CP', 'CF', 'GD', 'AD', 'CS', 'SCU', 'GC', 'FS', 'AVC', 'GD', 'CA', 'SAD', 'DOS', 'DAS', 'DE', 'DA', 'DO', 'OS', 'AS']);

function teamColors(name) {
  for (const [re, c, t] of TEAM_COLORS) if (re.test(name)) return [c, t];
  return [teamColor(name), '#ffffff'];
}

function teamColor(name) {
  for (const [re, c] of TEAM_COLORS) if (re.test(name)) return c;
  let h = 0;
  for (const ch of String(name)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return PALETTE[h % PALETTE.length];
}

function initials(name) {
  const words = String(name)
    .replace(/[^\p{L}\s'’-]/gu, ' ')
    .split(/[\s'’-]+/)
    .filter((w) => w && !PREFIXES.has(w.toUpperCase()));
  if (!words.length) return String(name).slice(0, 3).toUpperCase();
  if (words.length === 1) return words[0].slice(0, 3).toUpperCase();
  return words.slice(0, 3).map((w) => w[0]).join('').toUpperCase();
}

let kitSeq = 0;
function kitFor(name) {
  for (const k of KITS) if (k[0].test(name)) return k.slice(1);
  const c = teamColor(name);
  return ['solid', c, c, '#ffffff', '#ffffff'];
}
const SHIRT = 'M16 5.5 9.5 8 2.5 14.5 7 22.5 11 20.5V42.5H37V20.5L41 22.5 45.5 14.5 38.5 8 32 5.5C30.5 8.6 27.6 10.3 24 10.3S17.5 8.6 16 5.5Z';
function kitSvg(name) {
  const [pat, c1, c2, trim, txt] = kitFor(name);
  const id = `k${++kitSeq}`;
  let fill = `<rect width="48" height="48" fill="${c1}"/>`;
  if (pat === 'vstripes') fill += [13.5, 21.5, 29.5].map((x) => `<rect x="${x}" y="0" width="4.5" height="48" fill="${c2}"/>`).join('');
  if (pat === 'hoops') fill += [14, 22, 30, 38].map((y) => `<rect x="0" y="${y}" width="48" height="4" fill="${c2}"/>`).join('');
  if (pat === 'halves') fill += `<rect x="24" y="0" width="24" height="48" fill="${c2}"/>`;
  if (pat === 'sleeves') fill += `<path d="M0 0H11V48H0ZM37 0H48V48H37Z" fill="${c2}"/>`;
  const ini = esc(initials(name));
  const fs = ini.length > 2 ? 8.2 : 9.5;
  return `<svg class="kit-svg" viewBox="0 0 48 48" aria-hidden="true">
    <defs><clipPath id="${id}"><path d="${SHIRT}"/></clipPath>
    <linearGradient id="${id}g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".35"/><stop offset=".55" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".18"/></linearGradient></defs>
    <g clip-path="url(#${id})">${fill}<rect width="48" height="48" fill="url(#${id}g)"/></g>
    <path d="${SHIRT}" fill="none" stroke="rgba(14,30,45,.28)" stroke-width=".8" stroke-linejoin="round"/>
    <path d="M16 5.5C17.5 8.6 20.4 10.3 24 10.3S30.5 8.6 32 5.5" fill="none" stroke="${trim}" stroke-width="2" stroke-linecap="round"/>
    <path d="M3.6 15.6 7.6 21.4M44.4 15.6 40.4 21.4" stroke="${trim}" stroke-width="1.6" stroke-linecap="round"/>
    <text x="24" y="31.5" text-anchor="middle" font-family="Plus Jakarta Sans, system-ui, sans-serif" font-weight="800" font-size="${fs}" fill="${txt}" stroke="${pat === 'solid' ? 'none' : (txt === '#ffffff' ? c1 : '#ffffff')}" stroke-width="${pat === 'solid' ? 0 : 2.2}" paint-order="stroke" letter-spacing=".3">${ini}</text>
  </svg>`;
}
const badge = (name) => `<span class="badge-wrap kit" aria-hidden="true">${kitSvg(name)}</span>`;

// ─────────────────────────────── Registo de jogos (para as fichas) ───────────────────────────────
const MATCHES = new Map();
let midSeq = 0;
function reg(m, comp) {
  const id = `m${++midSeq}`;
  MATCHES.set(id, { ...m, _comp: comp ?? m._comp });
  return id;
}
const clubInfo = (name) => state.data?.clubs?.[name] ?? {};
const channelInfo = (name) => {
  const ch = state.data?.channels ?? {};
  const key = Object.keys(ch).find((k) => String(name ?? '').toLowerCase().includes(k.toLowerCase()));
  return key ? { name: key, ...ch[key] } : null;
};
const teamBtn = (name, inner, cls = '') =>
  `<button type="button" class="team-link ${cls}" data-action="club" data-team="${esc(name)}" aria-label="Ver ficha de ${esc(name)}">${inner}</button>`;

// ─────────────────────────────── Acesso aos dados ───────────────────────────────
const comps = () => state.data?.competitions ?? [];
const compById = (id) => comps().find((c) => c.id === id);
const sectionStatus = (id) => state.data?.meta?.sections?.[id] ?? 'demo';
/** Com dados reais disponíveis, agenda e destaque do Benfica ignoram competições em demonstração. */
const hasReal = () => Object.values(state.data?.meta?.sections ?? {}).includes('real');
const usable = (c) => !hasReal() || sectionStatus(c.id) === 'real';

const upcoming = (list = []) =>
  list.filter((m) => ts(m.date) > Date.now() - 2 * 3600e3).sort((a, b) => ts(a.date) - ts(b.date));
const recent = (list = []) =>
  list.filter((m) => ts(m.date) <= Date.now()).sort((a, b) => ts(b.date) - ts(a.date));

function teamMatches(re, sport, kind) {
  return comps()
    .filter((c) => c.sport === sport && c.scope !== 'selecao' && usable(c))
    .flatMap((c) => (c[kind] ?? []).filter((m) => re.test(m.home) || re.test(m.away)).map((m) => ({ ...m, _comp: c })));
}

function outcomeFor(m, re) {
  if (m.homeScore == null || m.awayScore == null) return null;
  const isHome = re.test(m.home);
  const isAway = re.test(m.away);
  if (!isHome && !isAway) return null;
  const mine = isHome ? m.homeScore : m.awayScore;
  const theirs = isHome ? m.awayScore : m.homeScore;
  return mine > theirs ? 'V' : mine < theirs ? 'D' : 'E';
}

// ─────────────────────────────── Carregamento ───────────────────────────────
async function loadData({ silent = false } = {}) {
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), DATA_TIMEOUT_MS);
    const res = await fetch(`${DATA_URL}?v=${Date.now()}`, { signal: ctrl.signal, cache: 'no-store' });
    clearTimeout(timer);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    if (!Array.isArray(json?.competitions)) throw new Error('dados.json inválido');
    state.data = json;
    state.loadedFrom = 'ok';
  } catch (err) {
    console.error('[elas-em-jogo] não foi possível ler dados.json:', err.message);
    state.loadedFrom = 'erro';
    if (!silent) toast('Não foi possível carregar os dados. Tente atualizar.');
    if (!state.data) return;
  }
  renderAll();
}

// ─────────────────────────────── Componentes ───────────────────────────────
function statusTag(id) {
  return sectionStatus(id) === 'real'
    ? '<span class="tag tag-live">✓ Dados reais</span>'
    : '<span class="tag tag-demo" title="Dados fictícios de demonstração">Demonstração</span>';
}

function matchRow(m, { type = 'fixture', showComp = false, comp: compOpt = null } = {}) {
  const isResult = type === 'result';
  const homeHL = HL.test(m.home);
  const awayHL = HL.test(m.away);
  let homeCls = homeHL ? 'is-hl' : '';
  let awayCls = awayHL ? 'is-hl' : '';
  if (isResult) {
    if (m.homeScore > m.awayScore) { homeCls += ' is-winner'; awayCls += ' is-loser'; }
    else if (m.homeScore < m.awayScore) { awayCls += ' is-winner'; homeCls += ' is-loser'; }
  }
  const outcome = isResult ? outcomeFor(m, HL) : null;
  const comp = m._comp ?? compOpt;
  const mid = reg(m, comp);

  const meta = [
    `<time datetime="${esc(m.date)}">${esc(cap(isResult ? fmtDate.format(new Date(m.date)) : fmtDateTime.format(new Date(m.date))))}</time>`,
    showComp && comp ? `<span class="tag">${sportIcon(comp.sport)}${esc(comp.short)}</span>` : '',
    m.competition && !showComp ? `<span class="tag tag-gold">${esc(m.competition)}</span>` : '',
    m.round ? `<span class="tag">${esc(m.round)}</span>` : '',
    !isResult && m.broadcaster ? `<span class="tag tag-tv">📺 ${esc(m.broadcaster)}</span>` : '',
    !isResult && m.tickets ? '<span class="tag tag-gold">🎟 Bilhetes</span>' : '',
    outcome ? `<span class="outcome ${outcome}" title="${{ V: 'Vitória', E: 'Empate', D: 'Derrota' }[outcome]}">${outcome}</span>` : '',
  ].join('');

  const center = isResult
    ? `<div class="scorebox" aria-label="Resultado ${m.homeScore} a ${m.awayScore}">${m.homeScore}<span class="text-ink-3 mx-1">–</span>${m.awayScore}</div>`
    : `<div class="scorebox is-time">${esc(fmtTime.format(new Date(m.date)))}</div>`;

  return `
    <article class="match is-click" data-action="match" data-mid="${mid}" tabindex="0" role="button" aria-label="Detalhes do jogo ${esc(m.home)} contra ${esc(m.away)}">
      <div class="match-meta">${meta}<span class="match-more" aria-hidden="true">Detalhes ›</span></div>
      <div class="match-grid">
        ${teamBtn(m.home, `${badge(m.home)}<span class="tname">${esc(m.home)}</span>`, `match-team ${homeCls}`)}
        ${center}
        ${teamBtn(m.away, `${badge(m.away)}<span class="tname">${esc(m.away)}</span>`, `match-team away ${awayCls}`)}
      </div>
      ${isResult && m.sets ? `<p class="match-sets">${esc(m.sets)}</p>` : ''}
      ${m.venue ? `<p class="match-venue">${esc(m.venue)}</p>` : ''}
    </article>`;
}

function matchList(list, opts, emptyText) {
  if (!list.length) return `<p class="empty">${esc(emptyText)}</p>`;
  return list.map((m) => matchRow(m, opts)).join('');
}

function standingsTable(c) {
  const rows = c.standings ?? [];
  if (!rows.length) return `<p class="empty">${c.knockout ? 'Competição a eliminar — sem tabela classificativa.' : 'Classificação ainda não disponível.'}</p>`;
  const volley = c.sport === 'voleibol';
  const head = volley
    ? '<th>#</th><th>Equipa</th><th>J</th><th>V</th><th>D</th><th class="hidden sm:table-cell">Sets</th><th>Pts</th><th class="hidden md:table-cell">Forma</th>'
    : '<th>#</th><th>Equipa</th><th>J</th><th class="hidden sm:table-cell">V</th><th class="hidden sm:table-cell">E</th><th class="hidden sm:table-cell">D</th><th>DG</th><th>Pts</th><th class="hidden md:table-cell">Forma</th>';

  const body = rows
    .map((r) => {
      const posCls = r.pos <= 3 ? `p${r.pos}` : '';
      const form = r.form
        ? `<span class="form" aria-label="Forma: ${esc(r.form)}">${[...r.form].slice(-5).map((x) => `<i class="${esc(x)}"></i>`).join('')}</span>`
        : '—';
      const team = teamBtn(r.team, `${badge(r.team)}<span>${esc(r.team)}</span>${r.pos === 1 ? ' <span aria-label="Líder">🏆</span>' : ''}`, 'team-cell');
      const cells = volley
        ? `<td>${r.played ?? '—'}</td><td>${r.won ?? '—'}</td><td>${r.lost ?? '—'}</td><td class="hidden sm:table-cell">${r.setsFor ?? '—'}:${r.setsAgainst ?? '—'}</td>`
        : (() => {
            const dg = r.gf != null && r.ga != null ? r.gf - r.ga : null;
            return `<td>${r.played ?? '—'}</td><td class="hidden sm:table-cell">${r.won ?? '—'}</td><td class="hidden sm:table-cell">${r.drawn ?? '—'}</td><td class="hidden sm:table-cell">${r.lost ?? '—'}</td><td>${dg == null ? '—' : dg > 0 ? `+${dg}` : dg}</td>`;
          })();
      return `<tr class="${HL.test(r.team) ? 'is-hl' : ''}"><td><span class="pos ${posCls}">${r.pos}</span></td><td>${team}</td>${cells}<td class="pts">${r.points}</td><td class="hidden md:table-cell">${form}</td></tr>`;
    })
    .join('');

  return `<div class="table-wrap"><table class="standings"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>`;
}

function compHeader(c) {
  return `
    <div class="flex flex-wrap items-center gap-2 text-xs">
      <span class="tag">${sportIcon(c.sport)}${SPORT_LABEL[c.sport]}</span>
      <span class="tag">${esc(c.organizer)}</span>
      <span class="tag">${esc(c.season)}</span>
      ${statusTag(c.id)}
    </div>
    <h2 class="mt-3 text-2xl sm:text-3xl font-extrabold tracking-tight">${esc(c.name)}</h2>
    ${c.stage ? `<p class="mt-1 text-sm text-ink-2">${esc(c.stage)}</p>` : ''}`;
}

/** Vista completa de uma competição: classificação + próximos jogos + resultados. */
function competitionView(c, { matchFilter = () => true, showStandings = true } = {}) {
  if (!c) return '<p class="empty">Competição indisponível.</p>';
  const fixtures = upcoming(c.fixtures).filter(matchFilter);
  const results = recent(c.results).filter(matchFilter);
  const sources = state.data?.meta?.sources?.[c.id] ?? [];

  return `
    <div class="reveal is-visible">${compHeader(c)}</div>
    <div class="mt-6 grid lg:grid-cols-12 gap-6">
      ${
        showStandings
          ? `<div class="lg:col-span-7 glass card hover-lift">
              <div class="flex items-center justify-between mb-3">
                <h3 class="card-title">Classificação</h3>
                <a class="link text-xs" href="${esc(c.sourceUrl)}" target="_blank" rel="noopener">Fonte oficial ↗</a>
              </div>
              ${standingsTable(c)}
            </div>`
          : ''
      }
      <div class="${showStandings ? 'lg:col-span-5 flex flex-col gap-6' : 'lg:col-span-12 grid md:grid-cols-2 gap-6'}">
        <div class="glass card hover-lift">
          <h3 class="card-title mb-2">Próximos jogos</h3>
          ${matchList(fixtures.slice(0, 6), { type: 'fixture', comp: c }, 'Sem jogos agendados.')}
        </div>
        <div class="glass card hover-lift">
          <h3 class="card-title mb-2">Últimos resultados</h3>
          ${matchList(results.slice(0, 6), { type: 'result', comp: c }, 'Sem resultados registados.')}
        </div>
      </div>
    </div>
    ${
      sources.length
        ? `<p class="mt-4 text-xs text-ink-3">Fontes desta atualização: ${sources
            .slice(0, 4)
            .map((u) => {
              try { return `<a class="link" href="${esc(u)}" target="_blank" rel="noopener">${esc(new URL(u).hostname.replace(/^www\./, ''))}</a>`; } catch { return ''; }
            })
            .join(' · ')}</p>`
        : ''
    }`;
}

function chips(group, options, active, { red = false } = {}) {
  return `<div class="chips" role="group" aria-label="Filtros">${options
    .map(
      (o) =>
        `<button type="button" class="chip ${red ? 'chip-red' : ''}" data-action="filter" data-group="${group}" data-value="${esc(o.id)}" aria-pressed="${o.id === active}">${o.icon ?? ''}${esc(o.label)}</button>`,
    )
    .join('')}</div>`;
}

// ─────────────────────────────── Próximo jogo (hero) ───────────────────────────────
function pickNextBenfica() {
  const next = Object.fromEntries(
    BENFICA_SPORTS.map((sp) => [sp, upcoming(teamMatches(BENFICA, sp, 'fixtures'))[0] ?? null]),
  );
  if (state.nextSport !== 'auto') return next[state.nextSport] ?? null;
  return Object.values(next).filter(Boolean).sort((a, b) => ts(a.date) - ts(b.date))[0] ?? null;
}

function renderNextMatch() {
  const el = $('#next-match');
  const m = pickNextBenfica();
  state.nextMatch = m;

  const seg = `
    <div class="segmented" role="group" aria-label="Modalidade do próximo jogo">
      ${[['auto', 'Próximo'], ['futebol', 'Futebol'], ['futsal', 'Futsal'], ['voleibol', 'Voleibol']]
        .map(([v, l]) => `<button type="button" data-action="next-sport" data-value="${v}" aria-pressed="${state.nextSport === v}">${l}</button>`)
        .join('')}
    </div>`;

  if (!m) {
    el.innerHTML = `<div class="flex items-center justify-between gap-3"><p class="section-title" id="next-title">Próximo jogo · SL Benfica</p>${seg}</div><p class="empty">Sem jogos agendados para esta modalidade.</p>`;
    return;
  }
  const c = m._comp;
  el.innerHTML = `
    <div class="flex flex-wrap items-center justify-between gap-3">
      <p class="section-title" id="next-title">Próximo jogo · SL Benfica</p>
      ${seg}
    </div>
    <div class="mt-4 flex flex-wrap gap-2">
      <span class="tag tag-red">${sportIcon(c.sport)}${SPORT_LABEL[c.sport]} Feminino</span>
      <span class="tag">${esc(c.name)}</span>
      ${m.round ? `<span class="tag">${esc(m.round)}</span>` : ''}
      ${sectionStatus(c.id) === 'real' ? '' : '<span class="tag tag-demo">Demonstração</span>'}
    </div>
    <div class="mt-6 grid grid-cols-[1fr_auto_1fr] items-center gap-3">
      ${teamBtn(m.home, `${badge(m.home)}<span class="name ${HL.test(m.home) ? 'text-encarnado' : ''}">${esc(m.home)}</span>`, 'team-big')}
      <div class="text-center">
        <span class="block text-xs font-bold uppercase tracking-widest text-ink-3">vs</span>
        <span class="block mt-1 text-2xl font-extrabold tabular-nums">${esc(fmtTime.format(new Date(m.date)))}</span>
      </div>
      ${teamBtn(m.away, `${badge(m.away)}<span class="name ${HL.test(m.away) ? 'text-encarnado' : ''}">${esc(m.away)}</span>`, 'team-big')}
    </div>
    <div class="mt-6 countdown" id="countdown" aria-live="off" role="timer" aria-label="Contagem decrescente para o jogo">
      ${['Dias', 'Horas', 'Min', 'Seg'].map((l, i) => `<div class="cd-box"><span class="cd-num" data-cd="${i}">--</span><span class="cd-label">${l}</span></div>`).join('')}
    </div>
    <div class="mt-5 flex flex-wrap items-center justify-between gap-3">
      <div class="text-sm text-ink-2 leading-relaxed">
        <p class="font-semibold text-ink">${esc(cap(fmtLongDate.format(new Date(m.date))))}</p>
        <p>${esc(m.venue ?? 'Local a confirmar')}${m.broadcaster ? ` · <span class="text-petroleo font-semibold">📺 ${esc(m.broadcaster)}</span>` : ''}</p>
      </div>
      <div class="flex flex-wrap gap-2">
      <button type="button" class="btn btn-ghost" data-action="match" data-mid="${reg(m, c)}">Detalhes do jogo</button>
      <button type="button" class="btn btn-primary" data-action="ics">
        <svg viewBox="0 0 24 24" class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M16 3v4M8 3v4M3 11h18M12 14v4M10 16h4"/></svg>
        Adicionar ao calendário
      </button>
      </div>
    </div>`;
  startCountdown();
}

function startCountdown() {
  clearInterval(state.countdownTimer);
  const tick = () => {
    const box = $('#countdown');
    if (!box || !state.nextMatch) return;
    const diff = ts(state.nextMatch.date) - Date.now();
    if (diff <= 0) {
      box.innerHTML = `<div class="cd-box" style="grid-column: span 4"><span class="cd-num cd-live">${diff > -2 * 3600e3 ? '● A decorrer' : 'Terminado'}</span><span class="cd-label">Acompanhe nas fontes oficiais</span></div>`;
      clearInterval(state.countdownTimer);
      return;
    }
    const s = Math.floor(diff / 1000);
    const parts = [Math.floor(s / 86400), Math.floor((s % 86400) / 3600), Math.floor((s % 3600) / 60), s % 60];
    parts.forEach((v, i) => {
      const n = box.querySelector(`[data-cd="${i}"]`);
      const txt = String(v).padStart(2, '0');
      if (n && n.textContent !== txt) n.textContent = txt;
    });
  };
  tick();
  state.countdownTimer = setInterval(tick, 1000);
}

function downloadICS(m = state.nextMatch) {
  if (!m) return;
  const start = new Date(m.date);
  const end = new Date(start.getTime() + 2 * 3600e3);
  const f = (d) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const e = (s) => String(s ?? '').replace(/([,;\\])/g, '\\$1').replace(/\n/g, '\\n');
  const ics = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Elas em Jogo//PT', 'CALSCALE:GREGORIAN', 'BEGIN:VEVENT',
    `UID:${f(start)}-${initials(m.home)}-${initials(m.away)}@elasemjogo`,
    `DTSTAMP:${f(new Date())}`, `DTSTART:${f(start)}`, `DTEND:${f(end)}`,
    `SUMMARY:${e(`${m.home} vs ${m.away} — ${m._comp?.name ?? ''}`)}`,
    `LOCATION:${e(m.venue ?? '')}`,
    `DESCRIPTION:${e(`${m.round ?? ''}${m.broadcaster ? ` · Transmissão: ${m.broadcaster}` : ''}`)}`,
    'BEGIN:VALARM', 'TRIGGER:-PT30M', 'ACTION:DISPLAY', 'DESCRIPTION:Jogo a começar', 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR',
  ].join('\r\n');
  const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar;charset=utf-8' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: `jogo-${initials(m.home)}-${initials(m.away)}.ics`.toLowerCase() });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  toast('Evento de calendário descarregado.');
}

// ─────────────────────────────── Agenda 7 dias ───────────────────────────────
function renderAgenda() {
  const horizon = Date.now() + 7 * 86400e3;
  const items = comps()
    .filter(usable)
    .flatMap((c) => upcoming(c.fixtures).map((m) => ({ ...m, _comp: c })))
    .filter((m) => ts(m.date) <= horizon)
    .sort((a, b) => ts(a.date) - ts(b.date));

  $('#stat-week').textContent = String(items.length);
  const el = $('#agenda');
  if (!items.length) {
    el.innerHTML = '<p class="empty">Sem jogos nos próximos 7 dias.</p>';
    return;
  }
  el.innerHTML = items
    .map((m) => {
      const hl = HL.test(m.home) || HL.test(m.away);
      return `
      <article class="agenda-card agenda-item is-click ${hl ? 'is-hl' : ''}" data-action="match" data-mid="${reg(m, m._comp)}" tabindex="0" role="button">
        <div class="flex items-center justify-between gap-2 text-xs font-semibold text-ink-3">
          <span class="inline-flex items-center gap-1.5">${sportIcon(m._comp.sport)}${esc(m._comp.short)}</span>
          <time datetime="${esc(m.date)}">${esc(cap(fmtDate.format(new Date(m.date))))} · ${esc(fmtTime.format(new Date(m.date)))}</time>
        </div>
        <div class="mt-3 space-y-2">
          <div class="flex items-center gap-2 text-sm font-semibold ${HL.test(m.home) ? 'text-encarnado' : ''}">${badge(m.home)}<span class="truncate">${esc(m.home)}</span></div>
          <div class="flex items-center gap-2 text-sm font-semibold ${HL.test(m.away) ? 'text-encarnado' : ''}">${badge(m.away)}<span class="truncate">${esc(m.away)}</span></div>
        </div>
        ${m.broadcaster ? `<p class="mt-3"><span class="tag tag-tv">📺 ${esc(m.broadcaster)}</span></p>` : ''}
      </article>`;
    })
    .join('');
}

// ─────────────────────────────── Painéis ───────────────────────────────
function renderBenfica() {
  const f = state.filters.benfica;
  const sports = f === 'todos' ? BENFICA_SPORTS : [f];
  const national = { futebol: 'liga-bpi', futsal: 'liga-placard-futsal-fem', voleibol: 'liga-lidl-voleibol-fem' };
  const europe = { futsal: 'uefa-futsal-cl-fem', voleibol: 'cev-volley-fem' };

  const sportCard = (sport) => {
    const nat = compById(national[sport]);
    const row = nat?.standings?.find((r) => BENFICA.test(r.team));
    const next = upcoming(teamMatches(BENFICA, sport, 'fixtures')).slice(0, 3);
    const last = recent(teamMatches(BENFICA, sport, 'results')).slice(0, 3);
    return `
      <article class="glass card hover-lift">
        <div class="flex items-start justify-between gap-3">
          <div>
            <p class="section-title flex items-center gap-1.5 text-encarnado">${sportIcon(sport)}${SPORT_LABEL[sport]} Feminino</p>
            <h3 class="mt-1 card-title">SL Benfica</h3>
          </div>
          ${
            row
              ? `<div class="text-right"><span class="pos ${row.pos <= 3 ? `p${row.pos}` : ''}" style="width:auto;padding:0 10px;height:30px">${row.pos}.º</span>
                 <p class="mt-1 text-xs text-ink-3">${esc(nat.short)} · ${row.points} pts</p></div>`
              : ''
          }
        </div>
        <h4 class="mt-5 section-title">Próximos jogos</h4>
        ${matchList(next, { type: 'fixture', showComp: true }, 'Sem jogos agendados.')}
        <h4 class="mt-5 section-title">Últimos resultados</h4>
        ${matchList(last, { type: 'result', showComp: true }, 'Sem resultados recentes.')}
      </article>`;
  };

  const tables = sports
    .flatMap((s) => [compById(national[s]), compById(europe[s])])
    .filter(Boolean)
    .map(
      (c) => `
      <div class="glass card hover-lift">
        <div class="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h3 class="card-title flex items-center gap-2">${sportIcon(c.sport)}${esc(c.short)}</h3>
          ${statusTag(c.id)}
        </div>
        ${c.stage ? `<p class="-mt-2 mb-3 text-xs text-ink-3">${esc(c.stage)}</p>` : ''}
        ${standingsTable(c)}
      </div>`,
    )
    .join('');

  $('#panel-benfica').innerHTML = `
    <div class="flex flex-wrap items-end justify-between gap-4">
      <div>
        <p class="section-title text-encarnado">Destaque principal</p>
        <h2 class="mt-1 text-2xl sm:text-3xl font-extrabold tracking-tight">SL Benfica · Futebol, Futsal &amp; Voleibol Feminino</h2>
      </div>
      ${chips('benfica', [
        { id: 'todos', label: 'Todos' },
        { id: 'futebol', label: 'Futebol', icon: sportIcon('futebol') },
        { id: 'futsal', label: 'Futsal', icon: sportIcon('futsal') },
        { id: 'voleibol', label: 'Voleibol', icon: sportIcon('voleibol') },
      ], f, { red: true })}
    </div>
    <div class="mt-6 grid ${sports.length > 2 ? 'md:grid-cols-2 xl:grid-cols-3' : sports.length > 1 ? 'md:grid-cols-2' : ''} gap-6">${sports.map(sportCard).join('')}</div>
    <h3 class="mt-10 mb-4 section-title">Classificações</h3>
    <div class="grid lg:grid-cols-2 gap-6">${tables}</div>`;
}

function renderNacionais() {
  const options = comps()
    .filter((c) => c.scope === 'nacional')
    .map((c) => ({ id: c.id, label: c.short, icon: sportIcon(c.sport) }));
  const active = options.some((o) => o.id === state.filters.nacionais) ? state.filters.nacionais : options[0]?.id;
  $('#panel-nacionais').innerHTML = `
    <div class="mb-6">${chips('nacionais', options, active)}</div>
    ${competitionView(compById(active))}`;
}

function renderEuropa() {
  const f = state.filters.europa;
  const c = comps().find((x) => x.scope === 'europa' && x.sport === f);
  $('#panel-europa').innerHTML = `
    <div class="mb-6">${chips('europa', [
      { id: 'futsal', label: 'Futsal · UEFA', icon: sportIcon('futsal') },
      { id: 'voleibol', label: 'Voleibol · CEV', icon: sportIcon('voleibol') },
    ], f)}</div>
    ${competitionView(c)}`;
}

const SELECAO_FILTERS = [
  { id: 'todas', label: 'Todas', test: () => true },
  { id: 'qualificacao', label: 'Qualificações', test: (m) => /qualifica/i.test(`${m.competition ?? ''} ${m.round ?? ''}`) },
  { id: 'europeu', label: 'Europeu', test: (m) => /europeu|euro\b/i.test(m.competition ?? '') && !/qualifica/i.test(m.competition ?? '') },
  { id: 'mundial', label: 'Mundial', test: (m) => /mundial|world/i.test(m.competition ?? '') },
  { id: 'amigavel', label: 'Amigáveis', test: (m) => /amig|particular|friendly/i.test(`${m.competition ?? ''} ${m.round ?? ''}`) },
];

function renderSelecao() {
  const f = state.filters.selecao;
  const filter = SELECAO_FILTERS.find((x) => x.id === f) ?? SELECAO_FILTERS[0];
  const c = comps().find((x) => x.scope === 'selecao');
  $('#panel-selecao').innerHTML = `
    <div class="mb-6">${chips('selecao', SELECAO_FILTERS, f)}</div>
    ${competitionView(c, { matchFilter: filter.test, showStandings: f === 'todas' || f === 'qualificacao' })}`;
}

const PANEL_RENDERERS = { benfica: renderBenfica, nacionais: renderNacionais, europa: renderEuropa, selecao: renderSelecao, tv: renderTV, bilhetes: renderTickets };

// ─────────────────────────────── Estado global / cabeçalho ───────────────────────────────
function renderStatus() {
  const meta = state.data?.meta ?? {};
  const pill = $('#status-pill');
  const text = $('#status-text');
  const states = Object.values(meta.sections ?? {});
  const real = states.filter((v) => v === 'real').length;
  const source = real === 0 ? 'fallback' : real === states.length ? 'live' : 'partial';
  pill.dataset.state = source;
  const when = meta.updatedAt ? fmtDate.format(new Date(meta.updatedAt)) : '—';
  text.textContent = source === 'fallback' ? 'Modo demonstração' : `Atualizado · ${when}`;
  $('#stat-comps').textContent = String(comps().length);
  $('#stat-updated').textContent = meta.updatedAt ? relTime(meta.updatedAt).replace('há ', '') : '—';
  $('#footer-meta').textContent = `Última atualização dos dados: ${meta.updatedAt ? fmtDateTime.format(new Date(meta.updatedAt)) : '—'}`;
}

function renderAll() {
  if (!state.data) return;
  MATCHES.clear();
  renderStatus();
  renderNextMatch();
  renderAgenda();
  TABS.forEach((t) => PANEL_RENDERERS[t]());
  positionIndicator();
}

// ─────────────────────────────── Separadores ───────────────────────────────
function positionIndicator() {
  const active = $(`.tab[data-tab="${state.tab}"]`);
  const ind = $('.tab-indicator');
  if (!active || !ind) return;
  ind.style.width = `${active.offsetWidth}px`;
  ind.style.transform = `translateX(${active.offsetLeft}px)`;
}

function setTab(name, { focus = false, updateHash = true } = {}) {
  if (!TABS.includes(name)) name = 'benfica';
  state.tab = name;
  $$('.tab').forEach((t) => {
    const on = t.dataset.tab === name;
    t.setAttribute('aria-selected', String(on));
    t.tabIndex = on ? 0 : -1;
    if (on && focus) t.focus();
    if (on) {
      // Centra o separador ativo só dentro da barra (sem mexer no scroll da página)
      const bar = t.parentElement;
      bar.scrollTo({ left: t.offsetLeft - (bar.clientWidth - t.offsetWidth) / 2, behavior: 'smooth' });
    }
  });
  TABS.forEach((t) => { $(`#panel-${t}`).hidden = t !== name; });
  if (updateHash && location.hash !== `#${name}`) history.replaceState(null, '', `#${name}`);
  positionIndicator();
}

function initTabs() {
  const list = $('.tabs');
  list.addEventListener('click', (e) => {
    const btn = e.target.closest('.tab');
    if (btn) setTab(btn.dataset.tab);
  });
  list.addEventListener('keydown', (e) => {
    const i = TABS.indexOf(state.tab);
    const map = { ArrowRight: (i + 1) % TABS.length, ArrowLeft: (i - 1 + TABS.length) % TABS.length, Home: 0, End: TABS.length - 1 };
    if (e.key in map) {
      e.preventDefault();
      setTab(TABS[map[e.key]], { focus: true });
    }
  });
  window.addEventListener('hashchange', () => setTab(location.hash.slice(1), { updateHash: false }));
  window.addEventListener('resize', positionIndicator, { passive: true });
  setTab(location.hash.slice(1) || 'benfica', { updateHash: false });
}

// ─────────────────────────────── Interações ───────────────────────────────
function initActions() {
  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-action]');
    if (!el) return;
    const { action, group, value } = el.dataset;
    if (action === 'filter' && group) {
      state.filters[group] = value;
      PANEL_RENDERERS[group]();
    } else if (action === 'next-sport') {
      state.nextSport = value;
      renderNextMatch();
    } else if (action === 'ics') {
      downloadICS(el.dataset.mid ? MATCHES.get(el.dataset.mid) : state.nextMatch);
    } else if (action === 'match') {
      openMatch(el.dataset.mid);
    } else if (action === 'club') {
      e.stopPropagation();
      openClub(el.dataset.team);
    } else if (action === 'sheet-close') {
      closeSheet();
    } else if (action === 'squad') {
      state.squadSport = value;
      openClub(el.dataset.team, { keepScroll: true });
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeSheet();
    const el = e.target.closest?.('[role="button"][data-action]');
    if (el && (e.key === 'Enter' || e.key === ' ') && el === e.target) { e.preventDefault(); el.click(); }
  });

  $('#refresh-btn').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    btn.classList.add('is-spinning');
    btn.disabled = true;
    await loadData({ silent: true });
    btn.classList.remove('is-spinning');
    btn.disabled = false;
    toast(state.loadedFrom === 'ok' ? 'Dados atualizados.' : 'Não foi possível carregar os dados.');
  });

  $('#status-pill').addEventListener('click', () => {
    const meta = state.data?.meta ?? {};
    const real = Object.values(meta.sections ?? {}).filter((v) => v === 'real').length;
    toast(real === 0
      ? 'Dados de demonstração — ainda não foram introduzidos dados reais.'
      : `${real}/${comps().length} competições com dados reais · atualizado ${relTime(meta.updatedAt)}.`);
  });
}

let toastTimer;
function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 3200);
}

function initReveal() {
  const els = $$('.reveal');
  if (!('IntersectionObserver' in window)) return els.forEach((el) => el.classList.add('is-visible'));
  const io = new IntersectionObserver(
    (entries) => entries.forEach((en) => { if (en.isIntersecting) { en.target.classList.add('is-visible'); io.unobserve(en.target); } }),
    { threshold: 0.12 },
  );
  els.forEach((el) => io.observe(el));
}

// ─────────────────────────────── Ficha (painel deslizante) ───────────────────────────────
let lastFocus = null;
function openSheet(html, { keepScroll = false } = {}) {
  const sheet = $('#sheet');
  const body = $('#sheet-body');
  const scroll = body.scrollTop;
  body.innerHTML = html;
  if (sheet.hidden) {
    lastFocus = document.activeElement;
    sheet.hidden = false;
    document.documentElement.classList.add('sheet-open');
    requestAnimationFrame(() => sheet.classList.add('is-open'));
    $('#sheet-close').focus({ preventScroll: true });
  }
  body.scrollTop = keepScroll ? scroll : 0;
}
function closeSheet() {
  const sheet = $('#sheet');
  if (sheet.hidden) return;
  sheet.classList.remove('is-open');
  document.documentElement.classList.remove('sheet-open');
  setTimeout(() => { sheet.hidden = true; }, 260);
  lastFocus?.focus?.();
}

const fmtLongDateTime = new Intl.DateTimeFormat('pt-PT', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });

function ticketLinkFor(m) {
  if (m.tickets?.url) return { url: m.tickets.url, info: m.tickets.info, label: 'Bilhetes deste jogo' };
  const home = clubInfo(m.home);
  if (home.tickets) return { url: home.tickets, info: home.ticketInfo, label: `Bilhetes ${m.home}` };
  if (home.site) return { url: home.site, info: 'Consulta a informação de bilhetes no site oficial do clube da casa.', label: `Site oficial ${m.home}` };
  return null;
}

function channelBlock(name) {
  if (!name) {
    return `<div class="info-box"><p class="info-title">📺 Transmissão</p><p class="text-sm text-ink-2">Ainda sem transmissão televisiva confirmada nas fontes consultadas.</p></div>`;
  }
  const ch = channelInfo(name);
  return `<div class="info-box info-tv"><p class="info-title">📺 ${esc(name)}</p>
    ${ch ? `<p class="text-xs font-semibold text-petroleo">${esc(ch.type)} · ${esc(ch.owner)}</p><p class="mt-1 text-sm text-ink-2">${esc(ch.how)}</p>` : '<p class="text-sm text-ink-2">Canal indicado pela fonte do jogo.</p>'}
  </div>`;
}

function openMatch(mid) {
  const m = MATCHES.get(mid);
  if (!m) return;
  const c = m._comp ?? {};
  const isResult = m.homeScore != null && ts(m.date) <= Date.now();
  const tk = !isResult ? ticketLinkFor(m) : null;
  const icsMid = reg(m, c);
  openSheet(`
    <div class="flex flex-wrap gap-2 pr-10">
      ${c.sport ? `<span class="tag">${sportIcon(c.sport)}${SPORT_LABEL[c.sport]}</span>` : ''}
      ${c.name ? `<span class="tag">${esc(c.name)}</span>` : ''}
      ${m.competition ? `<span class="tag tag-gold">${esc(m.competition)}</span>` : ''}
    </div>
    <p class="mt-3 text-sm font-semibold text-ink-3">${esc(m.round ?? '')}</p>
    <div class="mt-5 grid grid-cols-[1fr_auto_1fr] items-center gap-3">
      ${teamBtn(m.home, `${badge(m.home)}<span class="name">${esc(m.home)}</span>`, 'team-big')}
      <div class="text-center">
        ${isResult
          ? `<span class="block text-4xl font-extrabold tabular-nums">${m.homeScore}<span class="text-ink-3 mx-1">–</span>${m.awayScore}</span><span class="text-xs font-bold uppercase tracking-widest text-ink-3">Final</span>`
          : `<span class="block text-xs font-bold uppercase tracking-widest text-ink-3">vs</span><span class="block mt-1 text-3xl font-extrabold tabular-nums">${esc(fmtTime.format(new Date(m.date)))}</span>`}
      </div>
      ${teamBtn(m.away, `${badge(m.away)}<span class="name">${esc(m.away)}</span>`, 'team-big')}
    </div>
    ${isResult && m.sets ? `<p class="mt-3 text-center text-sm text-ink-3 tabular-nums">Parciais: ${esc(m.sets)}</p>` : ''}
    <dl class="mt-6 detail-list">
      <div><dt>Data</dt><dd>${esc(cap(fmtLongDateTime.format(new Date(m.date))))}</dd></div>
      <div><dt>Local</dt><dd>${esc(m.venue ?? 'A confirmar')}</dd></div>
      ${c.organizer ? `<div><dt>Organização</dt><dd>${esc(c.organizer)}</dd></div>` : ''}
      ${c.season ? `<div><dt>Época</dt><dd>${esc(c.season)}</dd></div>` : ''}
    </dl>
    ${!isResult ? channelBlock(m.broadcaster) : ''}
    ${tk ? `<div class="info-box info-tk"><p class="info-title">🎟 Bilhetes</p>${tk.info ? `<p class="text-sm text-ink-2">${esc(tk.info)}</p>` : ''}
      <a class="btn btn-primary mt-3" href="${esc(tk.url)}" target="_blank" rel="noopener">${esc(tk.label)} ↗</a></div>` : ''}
    <div class="mt-5 flex flex-wrap gap-2">
      ${!isResult ? `<button type="button" class="btn btn-ghost" data-action="ics" data-mid="${icsMid}">📅 Adicionar ao calendário</button>` : ''}
      ${c.sourceUrl ? `<a class="btn btn-ghost" href="${esc(c.sourceUrl)}" target="_blank" rel="noopener">Fonte oficial ↗</a>` : ''}
    </div>
    <p class="mt-4 text-xs text-ink-3">Toca no nome de uma equipa para ver a ficha do clube.</p>`);
}

function clubMatches(name) {
  const all = comps().flatMap((c) => [
    ...(c.fixtures ?? []).map((m) => ({ ...m, _comp: c, _kind: 'f' })),
    ...(c.results ?? []).map((m) => ({ ...m, _comp: c, _kind: 'r' })),
  ]).filter((m) => m.home === name || m.away === name);
  return {
    next: upcoming(all.filter((m) => m._kind === 'f')).slice(0, 5),
    last: recent(all.filter((m) => m._kind === 'r')).slice(0, 5),
  };
}

function openClub(name, { keepScroll = false } = {}) {
  const info = clubInfo(name);
  const inComps = comps().filter((c) =>
    (c.standings ?? []).some((r) => r.team === name) ||
    [...(c.results ?? []), ...(c.fixtures ?? [])].some((m) => m.home === name || m.away === name));
  const { next, last } = clubMatches(name);
  const squads = info.squads ?? {};
  const sports = Object.keys(squads);
  if (!sports.includes(state.squadSport)) state.squadSport = sports[0];
  const sq = squads[state.squadSport];
  const coach = info.coaches?.[state.squadSport];

  const compRows = inComps.map((c) => {
    const row = (c.standings ?? []).find((r) => r.team === name);
    return `<li class="comp-row">
      <span class="inline-flex items-center gap-2 font-semibold">${sportIcon(c.sport)}${esc(c.name)}</span>
      ${row ? `<span class="pos ${row.pos <= 3 ? `p${row.pos}` : ''}" style="width:auto;padding:0 9px">${row.pos}.º · ${row.points} pts</span>` : `<span class="text-xs text-ink-3">${c.knockout ? 'a eliminar' : 'sem classificação'}</span>`}
    </li>`;
  }).join('');

  const squadHtml = sq ? `
    ${sports.length > 1 ? `<div class="segmented mt-3" role="group" aria-label="Modalidade do plantel">
      ${sports.map((sp) => `<button type="button" data-action="squad" data-value="${sp}" data-team="${esc(name)}" aria-pressed="${sp === state.squadSport}">${SPORT_LABEL[sp]}</button>`).join('')}
    </div>` : ''}
    ${coach ? `<p class="mt-3 text-sm text-ink-2">Treinador(a): <b class="text-ink">${esc(coach)}</b></p>` : ''}
    <div class="mt-3 grid sm:grid-cols-2 gap-3">
      ${sq.map((g) => `<div class="squad-group"><p class="squad-title">${esc(g.group)}</p><ul>
        ${g.players.map((p) => `<li><span class="squad-n">${p.n ?? '–'}</span>${esc(p.name)}</li>`).join('')}
      </ul></div>`).join('')}
    </div>
    ${info.squadSources?.[state.squadSport] ? `<p class="mt-2 text-xs text-ink-3">Fonte: <a class="link" href="${esc(info.squadSources[state.squadSport])}" target="_blank" rel="noopener">${esc(new URL(info.squadSources[state.squadSport]).hostname.replace(/^www\./, ''))}</a></p>` : ''}`
    : `<p class="empty">Plantel ainda não disponível neste site.${info.site ? ' Consulta o site oficial do clube.' : ''}</p>`;

  const venues = info.venues ? Object.entries(info.venues).map(([sp, v]) => `<div><dt>${SPORT_LABEL[sp]}</dt><dd>${esc(v)}</dd></div>`).join('') : '';

  openSheet(`
    <div class="flex items-center gap-4 pr-10">
      <span class="club-badge">${badge(name)}</span>
      <div class="min-w-0">
        <h2 class="text-2xl font-extrabold tracking-tight">${esc(name)}</h2>
        ${info.full || info.city ? `<p class="text-sm text-ink-2">${esc([info.full, info.city].filter(Boolean).join(' · '))}</p>` : ''}
      </div>
    </div>
    <div class="mt-4 flex flex-wrap gap-2">
      ${info.site ? `<a class="btn btn-ghost" href="${esc(info.site)}" target="_blank" rel="noopener">Site oficial ↗</a>` : ''}
      ${info.tickets ? `<a class="btn btn-primary" href="${esc(info.tickets)}" target="_blank" rel="noopener">🎟 Bilhetes ↗</a>` : ''}
    </div>
    ${venues ? `<h3 class="sheet-h">Pavilhões e estádios</h3><dl class="detail-list">${venues}</dl>` : ''}
    <h3 class="sheet-h">Competições</h3>
    <ul class="comp-list">${compRows || '<li class="empty">Sem competições registadas.</li>'}</ul>
    <h3 class="sheet-h">Próximos jogos</h3>
    ${matchList(next, { type: 'fixture', showComp: true }, 'Sem jogos agendados.')}
    <h3 class="sheet-h">Últimos resultados</h3>
    ${matchList(last, { type: 'result', showComp: true }, 'Sem resultados registados.')}
    <h3 class="sheet-h">Plantel 2026/27</h3>
    ${squadHtml}`, { keepScroll });
}

// ─────────────────────────────── Transmissões ───────────────────────────────
function allUpcoming() {
  return comps()
    .filter(usable)
    .flatMap((c) => upcoming(c.fixtures).map((m) => ({ ...m, _comp: c })))
    .sort((a, b) => ts(a.date) - ts(b.date));
}

function renderTV() {
  const f = state.filters.tv;
  const channels = state.data?.channels ?? {};
  const games = allUpcoming();
  const used = [...new Set(games.map((m) => m.broadcaster).filter(Boolean))];
  const options = [{ id: 'todas', label: 'Todas' }, ...used.map((b) => ({ id: b, label: b })), { id: 'none', label: 'Por confirmar' }];
  const list = games.filter((m) => f === 'todas' || (f === 'none' ? !m.broadcaster : m.broadcaster === f));
  const withTv = list.filter((m) => m.broadcaster);
  const without = list.filter((m) => !m.broadcaster);

  $('#panel-tv').innerHTML = `
    <div class="flex flex-wrap items-end justify-between gap-4">
      <div>
        <p class="section-title text-petroleo">Onde ver</p>
        <h2 class="mt-1 text-2xl sm:text-3xl font-extrabold tracking-tight">Transmissões televisivas</h2>
        <p class="mt-1 text-sm text-ink-2">Canal, hora e jogo. Só mostramos o canal quando há confirmação nas fontes.</p>
      </div>
      ${chips('tv', options, f)}
    </div>
    <div class="mt-6 grid md:grid-cols-3 gap-4">
      ${Object.entries(channels).map(([name, ch]) => `
        <article class="glass card">
          <p class="text-lg font-extrabold">📺 ${esc(name)}</p>
          <p class="mt-1 text-xs font-semibold text-petroleo">${esc(ch.type)} · ${esc(ch.owner)}</p>
          <p class="mt-2 text-sm text-ink-2">${esc(ch.how)}</p>
        </article>`).join('')}
    </div>
    <div class="mt-6 grid lg:grid-cols-2 gap-6">
      <div class="glass card">
        <h3 class="card-title mb-2">Com transmissão confirmada</h3>
        ${matchList(withTv, { type: 'fixture', showComp: true }, 'Sem transmissões confirmadas para este filtro.')}
      </div>
      <div class="glass card">
        <h3 class="card-title mb-2">Transmissão por confirmar</h3>
        ${matchList(without.slice(0, 12), { type: 'fixture', showComp: true }, 'Nada por confirmar neste filtro.')}
      </div>
    </div>`;
}

// ─────────────────────────────── Bilhetes ───────────────────────────────
function renderTickets() {
  const games = allUpcoming().filter((m) => !/a definir/i.test(m.home));
  const benf = clubInfo('SL Benfica');
  const rows = games.map((m) => {
    const tk = ticketLinkFor(m);
    const mid = reg(m, m._comp);
    return `<article class="ticket-row">
      <div class="min-w-0">
        <p class="text-xs font-semibold text-ink-3">${esc(cap(fmtDateTime.format(new Date(m.date))))} · ${esc(m._comp.short)}</p>
        <p class="mt-1 font-bold truncate"><button type="button" class="link-plain" data-action="match" data-mid="${mid}">${esc(m.home)} <span class="text-ink-3 font-medium">vs</span> ${esc(m.away)}</button></p>
        <p class="text-xs text-ink-3 truncate">${esc(m.venue ?? 'Local a confirmar')}</p>
        ${m.tickets?.info ? `<p class="mt-1 text-xs text-petroleo font-semibold">${esc(m.tickets.info)}</p>` : ''}
      </div>
      ${tk ? `<a class="btn ${m.tickets || /benfica/i.test(m.home) ? 'btn-primary' : 'btn-ghost'} shrink-0" href="${esc(tk.url)}" target="_blank" rel="noopener">${m.tickets ? 'Comprar' : 'Info'} ↗</a>`
           : '<span class="text-xs text-ink-3 shrink-0 text-right">Info no clube<br>da casa</span>'}
    </article>`;
  }).join('');

  $('#panel-bilhetes').innerHTML = `
    <div>
      <p class="section-title text-encarnado">Ir ao jogo</p>
      <h2 class="mt-1 text-2xl sm:text-3xl font-extrabold tracking-tight">Bilhetes</h2>
      <p class="mt-1 text-sm text-ink-2">Ligações para as páginas oficiais. A compra é feita sempre no site do clube ou da federação.</p>
    </div>
    <div class="mt-6 grid lg:grid-cols-12 gap-6">
      <div class="lg:col-span-7 glass card">
        <h3 class="card-title mb-3">Próximos jogos</h3>
        <div class="ticket-list">${rows || '<p class="empty">Sem jogos agendados.</p>'}</div>
      </div>
      <aside class="lg:col-span-5 glass card">
        <h3 class="card-title">SL Benfica · como comprar</h3>
        <p class="mt-2 text-sm text-ink-2">${esc(benf.ticketInfo ?? '')}</p>
        ${benf.tickets ? `<a class="btn btn-primary mt-4" href="${esc(benf.tickets)}" target="_blank" rel="noopener">🎟 Bilheteira oficial do Benfica ↗</a>` : ''}
        <h3 class="card-title mt-6">Outros clubes</h3>
        <ul class="mt-2 space-y-2 text-sm">
          ${Object.entries(state.data?.clubs ?? {}).filter(([n]) => n !== 'SL Benfica').map(([n, c]) => c.site ? `<li><a class="link" href="${esc(c.site)}" target="_blank" rel="noopener">${esc(n)} — site oficial ↗</a></li>` : '').join('')}
        </ul>
        <p class="mt-4 text-xs text-ink-3">Evita revendedores não autorizados: os clubes só garantem bilhetes comprados nos seus canais oficiais.</p>
      </aside>
    </div>`;
}

// ─────────────────────────────── Arranque ───────────────────────────────
initTabs();
initActions();
initReveal();
loadData();
document.fonts?.ready.then(positionIndicator);

setInterval(() => { if (!document.hidden) loadData({ silent: true }); }, AUTO_REFRESH_MS);
setInterval(() => { if (state.data) renderStatus(); }, 60 * 1000);
