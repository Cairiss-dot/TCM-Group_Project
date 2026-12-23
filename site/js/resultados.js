// ===== Página de resultados =====
// Junta as sessões da base de dados comum (api/sessoes), do repositório (dados/testes.json)
// e deste browser (localStorage),
// filtra-as e mostra o resumo, a tabela e o bitrate médio por tipo de vídeo.

(function () {
  const $ = (id) => document.getElementById(id);
  const locais = JSON.parse(localStorage.getItem('np-sessoes') || '[]');
  const num = (v, casas = 1) => (v ?? null) === null ? 'sem dados' : v.toLocaleString('pt-PT', { maximumFractionDigits: casas });
  const media = (lista, campo) => {
    const v = lista.map((s) => s[campo]).filter((x) => x !== null && x !== undefined);
    return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
  };
  const nomeRede = (r) => r.split('>').map((id) => (CONFIG.redes[id] || [id])[0]).join(' e depois ');
  const CAMADAS = { h264: 'H.264', av1: 'AV1', hevc: 'HEVC' };
  // Código criado por nós: o texto que vem da base de dados nunca é lido como HTML.
  const txt = (v) => String(v ?? '').replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
  const FILTROS = ['filtro-cenario', 'filtro-tipo', 'filtro-camada', 'filtro-rede'];
  let todas = [];

  // Código criado por nós: o menu de redes sai da configuração do player.
  $('filtro-rede').innerHTML += Object.entries(CONFIG.redes).map(([id, [nome]]) => `<option value="${id}">${id}, ${nome}</option>`).join('');

  function mostrar() {
    const [c, t, k, r] = FILTROS.map((id) => $(id).value);
    const lista = todas.filter((s) => (!c || CONFIG.cenario(s) === c) && (!t || s.tipo === t) && (!k || s.camada === k) &&
      (!r || s.rede.split('>').includes(r)));
    $('r-sessoes').textContent = lista.length;
    $('r-arranque').textContent = lista.length ? `${num(media(lista, 'arranque_s'))} s` : 'sem dados';
    const paragens = lista.reduce((a, s) => a + (s.paragens || 0), 0);
    $('r-paragens').textContent = lista.length ? paragens : 'sem dados';
    $('r-paragens').toggleAttribute('data-zero', !paragens);
    $('r-bitrate').textContent = lista.length ? `${num(media(lista, 'bitrate_medio_kbps') / 1000, 2)} Mbit/s` : 'sem dados';
    // Código criado por nós: sem sessões, um estado vazio com o botão para limpar os filtros.
    $('vazio').hidden = lista.length > 0;
    $('com-dados').hidden = $('comparacao').hidden = !lista.length;
    $('r-contagem').textContent = `${lista.length} de ${todas.length} sessões mostradas`;
    const mau = (v) => (v > 0 ? 'n mau' : 'n');

    $('linhas').innerHTML = lista.map((s) => `<tr><td>${new Date(s.data).toLocaleString('pt-PT', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</td>
      <td>${txt(s.titulo)}</td><td>${txt(s.tipo)}</td><td>${CONFIG.cenario(s)}</td><td>${txt(nomeRede(s.rede))}</td><td>${txt(CAMADAS[s.camada] || s.camada)}</td>
      <td class="n">${num(s.arranque_s)} s</td><td class="${mau(s.paragens)}">${num(s.paragens, 0)}</td><td class="${mau(s.parado_s)}">${num(s.parado_s)} s</td>
      <td class="n">${num(s.mudancas, 0)}</td><td class="n">${[s.reacao_s, s.reacao_ecra_s].map((v) => (v === null || v === undefined ? '' : num(v) + ' s')).join(' e ')}</td>
      <td class="n">${num(s.bitrate_medio_kbps / 1000, 2)} Mbit/s</td><td class="n">${num(s.vmaf_medio, 0)}</td>
      <td>${txt(s.degrau_mais_usado)}</td><td class="n">${num(s.so_audio_s, 0)} s</td></tr>`).join('') ||
      '<tr><td colspan="15">Ainda não há sessões com estes filtros.</td></tr>';

    const tipos = [...new Set(lista.map((s) => s.tipo))].sort();
    const valores = tipos.map((tp) => media(lista.filter((s) => s.tipo === tp), 'bitrate_medio_kbps') / 1000);
    const maximo = Math.max(...valores, 0.001);
    const nomeTipo = (tp) => ($('filtro-tipo').querySelector(`[value="${tp}"]`) || {}).textContent || tp;
    $('barras').innerHTML = tipos.map((tp, i) =>
      `<div class="barra${valores[i] === maximo ? ' maior' : ''}"><span>${txt(nomeTipo(tp))}</span><i style="--v: ${(valores[i] / maximo) * 100}%"></i><b>${num(valores[i], 2)} Mbit/s</b></div>`).join('');
  }
  $('limpar').addEventListener('click', () => { FILTROS.forEach((id) => { $(id).value = ''; }); mostrar(); });

  // Código criado por nós: sessões sem repetidos (pelo id), as mais recentes primeiro.
  const ler = (url) => fetch(url).then((r) => (r.ok ? r.json() : [])).catch(() => []);
  Promise.all([ler(CONFIG.api), ler('dados/testes.json')]).then(([bd, repo]) => {
    todas = [...new Map([...repo, ...bd, ...locais].map((s) => [s.id, s])).values()]
      .filter((s) => !CONFIG.sessoesOcultas.includes(s.id)).sort((a, b) => b.data.localeCompare(a.data));
    mostrar();
  });
  FILTROS.forEach((id) => $(id).addEventListener('change', mostrar));

  // Código criado por nós: descarrega as sessões deste browser num ficheiro JSON.
  $('descarregar').addEventListener('click', () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(locais, null, 1)], { type: 'application/json' }));
    a.download = `sessoes-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
  });
})();
