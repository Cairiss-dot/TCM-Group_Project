// ===== Painel de estado e cartão de compressão =====
// Uma vez por segundo, lê o estado da transmissão e mostra-o no painel,
// no gráfico dos últimos 60 s e no cartão de compressão.

(function () {
  const { player } = NP;
  const $ = (id) => document.getElementById(id);
  let paragens = 0, comecou = false, historico = [], qualidade = [];

  // Código criado por nós: formatação dos números em português.
  const num = (v, casas = 1) => v.toLocaleString('pt-PT', { maximumFractionDigits: casas });
  const mbits = (kbps) => (kbps >= 1e6 ? num(kbps / 1e6, 2) + ' Gbit/s' : num(kbps / 1000, kbps < 1000 ? 2 : 1) + ' Mbit/s');
  const CODECS = { avc1: 'H.264', hvc1: 'HEVC', hev1: 'HEVC', av01: 'AV1', mp4a: 'AAC', opus: 'Opus' };
  const nomeCodec = (pista) => (pista ? CODECS[(pista.codec.match(/codecs="([^".]+)/) || [])[1]] || pista.codec : '');
  // O nome do degrau vem da largura (426 é o 240p, 1920 o 1080p), também nos filmes de cinema.
  const nominal = (d) => Math.round(d.width * 9 / 16);
  const qualidadeDe = (d) => qualidade.find((q) => q.altura === nominal(d));

  // ===== Contagem de paragens =====
  // Código predefinido do dash.js: os eventos de reprodução e de buffer vazio.
  // Código criado por nós: só conta depois de o vídeo começar e fora dos saltos.
  const eventos = dashjs.MediaPlayer.events;
  player.on(eventos.PLAYBACK_PLAYING, () => { comecou = true; });
  player.on(eventos.BUFFER_EMPTY, (e) => {
    if (comecou && e.mediaType === 'video' && !NP.video.seeking) paragens++;
  });

  // ===== Qualidade medida de cada degrau =====
  // Código criado por nós: lê o qualidade.json (ferramentas/medir-qualidade.sh) e junta o VMAF ao menu.
  const etiquetarMenu = () => (NP.degraus || []).forEach((d, i) => {
    const opcao = document.querySelector(`#qualidade option[value="${i}"]`);
    const q = qualidadeDe(d);
    if (opcao && q) opcao.textContent = `${nominal(d)}p, VMAF ${Math.round(q.vmaf)}`;
  });
  document.addEventListener('np:degraus', etiquetarMenu);
  document.addEventListener('np:carregado', (e) => {
    paragens = 0; comecou = false; historico = []; qualidade = [];
    fetch(e.detail.manifesto.replace('manifest.mpd', 'qualidade.json'))
      .then((r) => r.json()).then((dados) => { qualidade = dados; etiquetarMenu(); }).catch(() => {});
  });

  // ===== Atualização a cada segundo =====
  // Código predefinido do dash.js: as funções que dão o degrau, o buffer e o débito.
  // Código criado por nós: o que se mostra e como.
  function atualizar() {
    const degrau = NP.item && NP.degraus && NP.degraus[player.getQualityFor('video')];
    if (!degrau) return;
    const kbps = degrau.bitrate / 1000;
    const debito = player.getAverageThroughput('video') || 0;
    const q = qualidadeDe(degrau);
    const audio = nomeCodec(player.getCurrentTrackFor('audio'));
    // Sem compressão: largura × altura × 12 bits × FPS (relatório, ponto 1).
    const original = degrau.width * degrau.height * CONFIG.bitsPorPixel * NP.item.fps / 1000;

    const valores = {
      'p-codec': nomeCodec(player.getCurrentTrackFor('video')) + (audio ? ` & ${audio}` : ''),
      'p-resolucao': `${nominal(degrau)}p (${degrau.width} × ${degrau.height})`,
      'p-bitrate': mbits(kbps),
      'p-vmaf': q ? `${num(q.vmaf)} de 100` : 'não medida',
      'p-debito': debito ? mbits(debito) : 'a medir',
      'p-buffer': num(player.getBufferLength('video') || 0) + ' s',
      'p-modo': NP.modoManual ? 'Manual' : 'Auto (BOLA)',
      'p-paragens': String(paragens),
      'c-original': mbits(original),
      'c-atual': mbits(kbps),
      'c-fator': `≈ ${num(Math.round(original / kbps), 0)} vezes`,
      'c-qualidade': q ? `VMAF ${Math.round(q.vmaf)}` : 'não medida',
      'c-psnr': q ? `PSNR ${num(q.psnr_db)} dB` : ''
    };
    for (const id in valores) $(id).textContent = valores[id];

    document.dispatchEvent(new CustomEvent('np:estado', { detail: { debito } }));
    if (!NP.video.paused) historico = [...historico, { kbps, debito }].slice(-CONFIG.graficoJanelaS);
    desenharGrafico();
  }

  // ===== Gráfico dos últimos 60 s =====
  // Código criado por nós: linha cheia para o bitrate do vídeo, tracejada para o débito da rede.
  // A escala segue o bitrate; um débito muito acima (rede rápida) fica no topo.
  const canvas = $('grafico');
  const ctx = canvas.getContext('2d');
  function desenharGrafico() {
    const cor = (v) => getComputedStyle(document.documentElement).getPropertyValue(v);
    const escala = devicePixelRatio || 1, l = canvas.clientWidth, a = 120;
    canvas.width = l * escala; canvas.height = a * escala; canvas.style.height = a + 'px';
    ctx.setTransform(escala, 0, 0, escala, 0, 0);
    const traco = (campo, estilo, tracejado, largura = 2) => {
      ctx.strokeStyle = cor(estilo); ctx.lineWidth = largura; ctx.setLineDash(tracejado ? [5, 4] : []);
      ctx.beginPath();
      historico.forEach((h, i) => ctx.lineTo(i / (CONFIG.graficoJanelaS - 1) * l, campo(h)));
      ctx.stroke();
    };
    const maximo = Math.max(1, ...historico.map((h) => h.kbps)) * 2.5;
    const y = (v) => a - 4 - Math.min(v, maximo) / maximo * (a - 10);
    ctx.beginPath(); ctx.strokeStyle = cor('--linha'); ctx.lineWidth = 1; ctx.setLineDash([]);
    ctx.moveTo(0, a - 0.5); ctx.lineTo(l, a - 0.5); ctx.stroke();
    traco((h) => y(h.debito), '--texto-suave', true);
    traco((h) => y(h.kbps), '--texto', false);
  }

  setInterval(atualizar, CONFIG.painelIntervaloMs);
})();
