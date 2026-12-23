// ===== Player e ABR =====
// Cria o player, configura o ABR e trata dos controlos
// (reproduzir, progresso com buffer, volume, qualidade, ecrã inteiro, painel).

(function () {
  const $ = (id) => document.getElementById(id);
  const video = $('video');
  const menu = $('qualidade');

  // Código predefinido do protocolo DASH (dash.js): já existe, apenas é usado.
  // Lê o manifesto, pede os segments por HTTP, gere o buffer e corre o ABR.
  const player = dashjs.MediaPlayer().create();
  // Código predefinido do dash.js (RequestModifier): o ponto de extensão dos pedidos HTTP.
  // Código criado por nós: cada pedido leva o perfil da rede simulada (js/rede.js e sw.js).
  player.extend('RequestModifier', () => ({ modifyRequestHeader: (x) => x, modifyRequestURL: (u) => NP.redeUrl(u) }), true);
  player.initialize(video, null, false);
  // Código criado por nós: o dash.js guarda até 30 s quando está no degrau mais alto; limitamos a 8 s
  // em todos os degraus, para a qualidade no ecrã reagir mais depressa a uma descida da rede.
  player.updateSettings({ streaming: { buffer: { stableBufferTime: CONFIG.bufferS, bufferTimeAtTopQuality: CONFIG.bufferS,
    bufferTimeAtTopQualityLongForm: CONFIG.bufferS } } });

  // Código criado por nós: ABR dinâmico (débito no arranque, BOLA depois), ponto 6 do relatório.
  const abrAutomatico = (ligado) => {
    NP.modoManual = !ligado;
    player.updateSettings({ streaming: { abr: { ABRStrategy: CONFIG.estrategiaAbr, autoSwitchBitrate: { video: ligado },
      initialBitrate: { video: CONFIG.arranqueKbps } } } });
  };
  abrAutomatico(true);
  Object.assign(NP, { player, video });

  // ===== Camada de codec conforme o aparelho (RF4) =====
  // Código predefinido do browser (Media Capabilities): diz se descodifica um codec por hardware.
  // Código criado por nós: AV1 por hardware; senão HEVC por hardware; senão H.264.
  const camada = $('camada');
  const TIPOS = { h264: 'avc1.640028', av1: 'av01.0.08M.08', hevc: 'hvc1.1.6.L120.90' };
  const porHardware = (codecs) => navigator.mediaCapabilities?.decodingInfo({ type: 'media-source',
    video: { contentType: `video/mp4; codecs="${codecs}"`, width: 1920, height: 1080, bitrate: 2e6, framerate: 24 }
  }).then((r) => r.supported && r.powerEfficient, () => false) ?? Promise.resolve(false);
  const automatica = Promise.all([porHardware(TIPOS.av1), porHardware(TIPOS.hevc)])
    .then(([av1, hevc]) => (av1 ? 'av1' : hevc ? 'hevc' : 'h264'));
  [...camada.options].slice(1).forEach((o) => { o.disabled = !MediaSource.isTypeSupported(`video/mp4; codecs="${TIPOS[o.value]}"`); });
  automatica.then((c) => { camada.options[0].textContent = `Auto (${camada.querySelector(`[value=${c}]`).textContent})`; });

  // ===== Carregar um vídeo, ou o mesmo noutra camada ou só com áudio =====
  // Código criado por nós: a troca de manifesto continua no mesmo instante do vídeo.
  const fonte = () => NP.item.manifesto.replace('manifest.mpd', NP.soAudio ? 'audio.mpd' : CONFIG.camadas[NP.camada]);
  const abrir = (inicio) => {
    player.attachSource(fonte(), inicio);
    document.dispatchEvent(new CustomEvent('np:fonte', { detail: fonte() }));
  };
  NP.carregar = async (item) => {
    NP.item = item;
    NP.soAudio = false;
    NP.camada = camada.value === 'auto' ? await automatica : camada.value;
    menu.value = 'auto';
    abrAutomatico(true);
    player.setAutoPlay(false);
    abrir();
    $('video-vazio').hidden = true;
    $('titulo').textContent = item.titulo;
    $('meta').textContent = `Tipo ${item.tipo}: ${item.tipoNome}. Origem: ${item.origem}.`;
    $('etiqueta-video').textContent = `${item.duracao}, ${item.tipo}, 16:9`;
    $('etiqueta-video').hidden = false;
    document.dispatchEvent(new CustomEvent('np:carregado', { detail: item }));
  };
  const recarregar = () => { player.setAutoPlay(!video.paused); abrir(video.currentTime); };
  camada.addEventListener('change', async () => {
    NP.camada = camada.value === 'auto' ? await automatica : camada.value;
    if (NP.item && !NP.soAudio) recarregar();
  });

  // ===== Menu de qualidade =====
  // Código predefinido do dash.js: a lista de degraus e a troca de degrau.
  // Código criado por nós: "Auto", cada degrau (nome pela largura: 426 é o 240p) e "Só áudio".
  // No modo só áudio não há degraus de vídeo: o menu mantém os da camada de vídeo.
  const aplicar = () => {
    abrAutomatico(menu.value === 'auto' || menu.value === 'audio');
    if (NP.modoManual) player.setQualityFor('video', Number(menu.value), true);
  };
  player.on(dashjs.MediaPlayer.events.STREAM_INITIALIZED, () => {
    const lista = player.getBitrateInfoListFor('video');
    if (lista.length) NP.degraus = lista;
    const escolha = menu.value;
    menu.innerHTML = '<option value="auto">Auto</option>' +
      NP.degraus.map((d, i) => `<option value="${i}">${Math.round(d.width * 9 / 16)}p</option>`).join('') +
      '<option value="audio">Só áudio</option>';
    menu.value = escolha;
    if (!menu.value) menu.value = 'auto';
    aplicar();
    document.dispatchEvent(new Event('np:degraus'));
  });
  menu.addEventListener('change', () => {
    const audio = menu.value === 'audio';
    if (audio === Boolean(NP.soAudio)) return aplicar();
    NP.soAudio = audio;
    recarregar();
  });

  // ===== Buraco no buffer depois de um pedido abandonado =====
  // Código predefinido do dash.js: quando a rede cai, desiste do segment pesado que estava a chegar;
  // mas pede logo o seguinte e deixa 2 s por preencher, e o vídeo ficava preso nesse buraco.
  // Código criado por nós: procurar o mesmo instante mantém o que já está no buffer e volta a pedir o que falta.
  player.on(dashjs.MediaPlayer.events.FRAGMENT_LOADING_ABANDONED, ({ mediaType }) => {
    if (mediaType !== 'video' || video.paused) return;
    NP.aReparar = true; // o tempo desta reparação conta como parado nas métricas
    video.addEventListener('seeked', () => { NP.aReparar = false; }, { once: true });
    player.seek(video.currentTime);
  });

  // ===== Modo só áudio automático (RF6) =====
  // Código criado por nós: em Auto, se o débito nem chega para o degrau mais baixo e o buffer
  // está a acabar, passa a pedir só o áudio; volta ao vídeo quando o débito der 2,5 vezes esse degrau.
  // Espera 10 s depois de cada troca, para o débito medido refletir a nova situação.
  let trocou = 0;
  document.addEventListener('np:estado', ({ detail: { debito, buffer } }) => {
    if (menu.value !== 'auto' || !NP.degraus || video.paused || !debito || Date.now() - trocou < 10000) return;
    const minimo = NP.degraus[0].bitrate / 1000;
    const sair = NP.soAudio && debito > 2.5 * minimo;
    if (sair || (!NP.soAudio && debito < minimo && buffer < CONFIG.soAudioBufferS)) {
      NP.soAudio = !NP.soAudio;
      trocou = Date.now();
      recarregar();
    }
  });

  // ===== Áudio leve com a rede fraca =====
  // Código predefinido do dash.js: o limite máximo de débito do ABR, aqui só para o áudio.
  // Código criado por nós: abaixo de 800 kbit/s o áudio de 128 kbit/s levaria quase metade da ligação;
  // fica no degrau de 32 kbit/s e o resto vai para o vídeo. Volta ao normal quando a rede melhora.
  let audioLimitado = false;
  document.addEventListener('np:estado', ({ detail: { debito } }) => {
    const limitar = Boolean(debito) && debito < CONFIG.redeMediaKbps;
    if (!debito || limitar === audioLimitado) return;
    audioLimitado = limitar;
    player.updateSettings({ streaming: { abr: { maxBitrate: { audio: limitar ? CONFIG.audioFracoKbps : -1 } } } });
  });

  // ===== Reproduzir e pausa =====
  // Código criado por nós: o ícone segue o estado real do vídeo, também ao trocar de vídeo ("emptied").
  const botao = $('botao-reproduzir');
  const ICONES = { play: 'M7 5v14l12-7z', pausa: 'M6 5h4v14H6zm8 0h4v14h-4z' };
  const atualizarIcone = () => {
    const parado = video.paused;
    botao.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${parado ? ICONES.play : ICONES.pausa}"/></svg>`;
    botao.setAttribute('aria-label', parado ? 'Reproduzir' : 'Pausa');
  };
  ['play', 'pause', 'emptied'].forEach((e) => video.addEventListener(e, atualizarIcone));
  atualizarIcone();
  // Clicar no próprio vídeo faz o mesmo que o botão.
  [botao, video].forEach((el) => el.addEventListener('click', () => (video.paused ? video.play() : video.pause())));

  // ===== Barra de progresso com o buffer =====
  // Código predefinido do browser: video.buffered diz que partes já foram descarregadas.
  // Código criado por nós: pinta o que já se viu e até onde vai o buffer.
  const progresso = $('progresso');
  const mmss = (s) => new Date((s || 0) * 1000).toISOString().slice(14, 19);
  const atualizarProgresso = () => {
    const { duration: total, currentTime: agora, buffered } = video;
    if (!isFinite(total) || !total) return;
    let fim = agora;
    for (let i = 0; i < buffered.length; i++) {
      if (buffered.start(i) <= agora + 0.5 && buffered.end(i) >= agora) fim = buffered.end(i);
    }
    if (!progresso.matches(':active')) progresso.value = (agora / total) * 1000;
    progresso.style.setProperty('--visto', `${(agora / total) * 100}%`);
    progresso.style.setProperty('--buffer', `${(fim / total) * 100}%`);
    $('tempo').textContent = `${mmss(agora)} / ${mmss(total)}`;
  };
  ['timeupdate', 'progress'].forEach((e) => video.addEventListener(e, atualizarProgresso));
  progresso.addEventListener('input', () => { if (video.duration) video.currentTime = (progresso.value / 1000) * video.duration; });

  // ===== Som =====
  // Código criado por nós: o botão e a barra de volume refletem sempre o estado real do vídeo.
  const botaoSom = $('botao-volume');
  const volume = $('volume');
  volume.addEventListener('input', () => { video.volume = Number(volume.value); video.muted = video.volume === 0; });
  botaoSom.addEventListener('click', () => {
    if (video.volume === 0) video.volume = 1;
    video.muted = !video.muted;
  });
  video.addEventListener('volumechange', () => {
    volume.value = video.muted ? 0 : video.volume;
    botaoSom.style.opacity = video.muted ? '0.5' : '1';
    botaoSom.setAttribute('aria-label', video.muted ? 'Ligar o som' : 'Desligar o som');
  });

  // ===== Ecrã inteiro e painel =====
  // Código criado por nós.
  $('botao-ecra').addEventListener('click', () =>
    (document.fullscreenElement ? document.exitFullscreen() : document.querySelector('.leitor__video').requestFullscreen()));
  $('botao-painel').addEventListener('click', (e) => {
    const escondido = document.body.classList.toggle('sem-estatisticas');
    e.currentTarget.setAttribute('aria-expanded', String(!escondido));
  });
})();
