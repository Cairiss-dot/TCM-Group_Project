// ===== Painel de estado e cartão de compressão =====
// Uma vez por segundo, lê o estado da transmissão e mostra-o no painel,
// no gráfico dos últimos 60 s e no cartão de compressão.

(function () {
  const { player } = NP;
  const $ = (id) => document.getElementById(id);
  let historico = [], qualidade = [];

  // Código criado por nós: formatação dos números em português.
  const num = (v, casas = 1) => v.toLocaleString('pt-PT', { maximumFractionDigits: casas });
  const mbits = (kbps) => (kbps >= 1e6 ? num(kbps / 1e6, 2) + ' Gbit/s' : num(kbps / 1000, kbps < 1000 ? 2 : 1) + ' Mbit/s');
  const CODECS = { avc1: 'H.264', hvc1: 'HEVC', hev1: 'HEVC', av01: 'AV1', mp4a: 'AAC', opus: 'Opus' };
  const nomeCodec = (pista) => (pista ? CODECS[(pista.codec.match(/codecs="([^".]+)/) || [])[1]] || pista.codec : '');
  // O nome do degrau vem da largura (426 é o 240p, 1920 o 1080p), também nos filmes de cinema.
  const nominal = (d) => Math.round(d.width * 9 / 16);
  const qualidadeDe = (d) => qualidade.find((q) => q.altura === nominal(d));

  // As paragens são contadas no metricas.js (pelo tempo do vídeo), e o painel mostra esse número.
  const eventos = dashjs.MediaPlayer.events;

  // ===== Qualidade medida de cada degrau =====
  // Código criado por nós: lê o qualidade.json (ferramentas/medir-qualidade.sh) e junta o VMAF ao menu.
  const etiquetarMenu = () => (NP.degraus || []).forEach((d, i) => {
    const opcao = document.querySelector(`#qualidade option[value="${i}"]`);
    const q = qualidadeDe(d);
    if (opcao && q) opcao.textContent = `${nominal(d)}p, VMAF ${Math.round(q.vmaf)}`;
  });
  document.addEventListener('np:degraus', etiquetarMenu);
  document.addEventListener('np:carregado', () => { historico = []; });
  // Cada camada tem o seu ficheiro: manifest.mpd lê qualidade.json, av1.mpd lê qualidade-av1.json.
  document.addEventListener('np:fonte', ({ detail: url }) => {
    qualidade = [];
    if (url.endsWith('audio.mpd')) return;
    fetch(url.replace(/(\w+)\.mpd$/, (m, n) => (n === 'manifest' ? 'qualidade.json' : `qualidade-${n}.json`)))
      .then((r) => r.json()).then((dados) => { qualidade = dados; etiquetarMenu(); }).catch(() => {});
  });

  // ===== Atualização a cada segundo =====
  // Código predefinido do dash.js: as funções que dão o degrau, o buffer e o débito.
  // Código criado por nós: o que se mostra e como. No modo só áudio, a comparação é com o
  // áudio sem compressão (PCM: 48 000 amostras × 16 bits × 2 canais = 1536 kbit/s).
  function atualizar() {
    if (!NP.item || !NP.degraus) return;
    const tipo = NP.soAudio ? 'audio' : 'video';
    const lista = player.getBitrateInfoListFor(tipo);
    const degrau = lista[player.getQualityFor(tipo)];
    if (!degrau) return;
    const kbps = degrau.bitrate / 1000;
    const debito = player.getAverageThroughput(tipo) || 0;
    const buffer = player.getBufferLength(tipo) || 0;
    const q = !NP.soAudio && qualidadeDe(degrau);
    const audio = nomeCodec(player.getCurrentTrackFor('audio'));
    // Sem compressão: largura × altura × 12 bits × FPS (relatório, ponto 1).
    const original = NP.soAudio ? 1536 : degrau.width * degrau.height * CONFIG.bitsPorPixel * NP.item.fps / 1000;
    const nome = NP.soAudio ? 'Só áudio' : `${nominal(degrau)}p`;

    const valores = {
      'p-codec': NP.soAudio ? audio : nomeCodec(player.getCurrentTrackFor('video')) + (audio ? ` & ${audio}` : ''),
      'p-resolucao': NP.soAudio ? nome : `${nome} (${degrau.width} × ${degrau.height})`,
      'p-bitrate': mbits(kbps),
      'p-vmaf': q ? `${num(q.vmaf)} de 100` : NP.soAudio ? 'sem vídeo' : 'não medida',
      'p-debito': debito ? mbits(debito) : 'a medir',
      'p-buffer': num(buffer) + ' s',
      'p-modo': NP.modoManual || $('qualidade').value === 'audio' ? 'Manual' : 'Auto (BOLA)',
      'p-paragens': String(NP.paragens || 0),
      'c-original': mbits(original),
      'c-atual': mbits(kbps),
      'c-fator': `≈ ${num(Math.round(original / kbps), 0)} vezes`,
      'c-qualidade': q ? `VMAF ${Math.round(q.vmaf)}` : NP.soAudio ? 'Só áudio' : 'não medida',
      'c-psnr': q ? `PSNR ${num(q.psnr_db)} dB` : ''
    };
    for (const id in valores) $(id).textContent = valores[id];
    // Código criado por nós: a barra do buffer (cheia com o buffer alvo) e a etiqueta do degrau no vídeo.
    $('p-buffer-linha').style.setProperty('--b', Math.min(1, buffer / CONFIG.bufferS));
    $('etiqueta-degrau').hidden = false;
    $('etiqueta-degrau').textContent = `${nome}, ${NP.poupanca ? 'Poupança' : NP.modoManual || $('qualidade').value === 'audio' ? 'Manual' : 'Automático'}`;
    // Código criado por nós: sem imagem, o ecrã explica porquê, para não parecer uma avaria.
    $('video-audio').hidden = !NP.soAudio;
    $('video-audio-texto').textContent = $('qualidade').value === 'audio' ? 'Escolheste ouvir sem imagem.' : 'A rede não chega para a imagem. O vídeo volta quando ela melhorar.';

    document.dispatchEvent(new CustomEvent('np:estado', { detail: { debito, buffer, kbps, nome, vmaf: q && q.vmaf } }));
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
    traco((h) => y(h.kbps), '--acento-claro', false);
  }

  // ===== Segments a chegar =====
  // Código predefinido do dash.js: o evento de cada pedido HTTP terminado, com tamanho e tempos.
  // Código criado por nós: mostra os últimos 4 segments (o que chegou, quanto pesa e quanto demorou).
  const recebidos = $('segments');
  player.on(eventos.FRAGMENT_LOADING_COMPLETED, ({ request: r }) => {
    if (!r || r.type !== 'MediaSegment' || !r.bytesLoaded) return;
    const d = player.getBitrateInfoListFor(r.mediaType)[r.quality];
    const nome = r.mediaType === 'video' && d ? `vídeo ${nominal(d)}p` : `áudio ${d ? Math.round(d.bitrate / 1000) : ''} kbit/s`;
    const s = (r.requestEndDate - r.requestStartDate) / 1000;
    const li = document.createElement('li');
    li.textContent = `${nome}, n.º ${r.index + 1}: ${num(r.bytesLoaded / 1024, 0)} KB em ${num(s, 2)} s`;
    recebidos.prepend(li);
    while (recebidos.children.length > 4) recebidos.lastChild.remove();
  });
  document.addEventListener('np:carregado', () => recebidos.replaceChildren());

  setInterval(atualizar, CONFIG.painelIntervaloMs);
})();
