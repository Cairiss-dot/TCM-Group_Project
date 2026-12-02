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
  player.initialize(video, null, false);

  // Código criado por nós: ABR dinâmico (débito no arranque, BOLA depois), ponto 6 do relatório.
  const abrAutomatico = (ligado) => {
    NP.modoManual = !ligado;
    player.updateSettings({ streaming: { abr: { ABRStrategy: CONFIG.estrategiaAbr, autoSwitchBitrate: { video: ligado } } } });
  };
  abrAutomatico(true);
  Object.assign(NP, { player, video });

  // ===== Carregar um vídeo do catálogo =====
  // Código criado por nós.
  NP.carregar = (item) => {
    NP.item = item;
    abrAutomatico(true);
    player.attachSource(item.manifesto);
    $('video-vazio').hidden = true;
    $('titulo').textContent = item.titulo;
    $('meta').textContent = `${item.duracao}. Tipo ${item.tipo}: ${item.tipoNome}. Origem: ${item.origem}.`;
    document.dispatchEvent(new CustomEvent('np:carregado', { detail: item }));
  };

  // ===== Menu de qualidade =====
  // Código predefinido do dash.js: a lista de degraus e a troca de degrau.
  // Código criado por nós: o menu com "Auto" e cada degrau (nome pela largura: 426 é o 240p).
  player.on(dashjs.MediaPlayer.events.STREAM_INITIALIZED, () => {
    NP.degraus = player.getBitrateInfoListFor('video');
    menu.innerHTML = '<option value="auto">Auto</option>' +
      NP.degraus.map((d, i) => `<option value="${i}">${Math.round(d.width * 9 / 16)}p</option>`).join('');
    document.dispatchEvent(new Event('np:degraus'));
  });
  menu.addEventListener('change', () => {
    abrAutomatico(menu.value === 'auto');
    if (NP.modoManual) player.setQualityFor('video', Number(menu.value), true);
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
  botao.addEventListener('click', () => (video.paused ? video.play() : video.pause()));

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
    const painel = $('painel');
    painel.hidden = !painel.hidden;
    e.currentTarget.setAttribute('aria-expanded', String(!painel.hidden));
  });
})();
