// ===== Registo das métricas de cada sessão =====
// Uma sessão é um vídeo visto num cenário e numa rede. Guarda o arranque, as paragens,
// as mudanças de qualidade, o bitrate médio e o tempo de reação a uma descida da rede,
// no próprio browser (localStorage) e na base de dados comum (api/sessoes.js, na Vercel).
// A página de resultados lê as duas e junta-as.

(function () {
  const { player, video } = NP;
  const eventos = dashjs.MediaPlayer.events;
  const CHAVE = 'np-sessoes';
  const agora = () => performance.now() / 1000;
  const r1 = (v) => Math.round(v * 10) / 10;
  let s = null, t0 = 0, descida = null, kbpsRede = 0, anterior = 0, quando = 0, aParar = false, comecou = false;

  // ===== Cenário, deduzido das condições do teste =====
  // Código criado por nós, por esta ordem:
  //   Poupança ligada                                  C2, poucos dados
  //   rede mudou a meio, a começar numa rede de casa   C5, do Wi-Fi para o 4G
  //   camada H.264 escolhida à mão (sem AV1 nem HEVC)  C3, telemóvel antigo
  //   rede de casa (R1, R2, R8 e R9)                   C4, fibra em casa
  //   as outras (R3 a R7, ou a rede a cair)            C1, aula no comboio
  const boa = (id) => ['R1', 'R2', 'R8', 'R9'].includes(id);
  const cenario = () => {
    const redes = s.rede.split('>');
    const id = s.poupanca ? 'C2' : redes.length > 1 && boa(redes[0]) ? 'C5' : s.so_h264 ? 'C3' : boa(redes[0]) ? 'C4' : 'C1';
    document.getElementById('cenario').textContent = `${id}, ${CONFIG.cenarios[id]}`;
    return id;
  };

  // Código criado por nós: abrir e fechar uma sessão.
  const abrir = () => {
    const item = NP.item, rede = NP.redeAtual();
    s = { id: Date.now().toString(36), data: new Date().toISOString(), video: item.id, titulo: item.titulo,
      tipo: item.tipo, rede: rede.id, camada: NP.camada, so_h264: document.getElementById('camada').value === 'h264',
      poupanca: Boolean(NP.poupanca),
      arranque_s: null, paragens: 0, parado_s: 0, mudancas: 0, segundos: 0, soma_kbps: 0, so_audio_s: 0,
      degraus: {}, vmaf_soma: 0, vmaf_n: 0, reacao_s: null, reacao_ecra_s: null };
    t0 = agora(); NP.paragens = 0; descida = null; kbpsRede = rede.kbps; anterior = 0; aParar = false; comecou = false;
    cenario();
  };
  // Guarda a sessão como está agora: a cada 10 s, quando a página fica escondida e no fim.
  // O id não muda, por isso cada envio atualiza o mesmo registo (no browser e na base de dados);
  // assim uma sessão não se perde se a página for fechada de repente (sobretudo no telemóvel).
  // Só sessões que chegaram a tocar, e só quando alguma coisa mudou desde o último envio.
  const guardar = () => {
    if (!s || !s.segundos) return;
    const { segundos, enviado, soma_kbps, degraus, vmaf_soma, vmaf_n, so_h264, poupanca, ...resto } = s;
    const sessao = { ...resto, cenario: cenario(), poupanca, visto_s: Math.round(segundos), parado_s: r1(resto.parado_s), so_audio_s: Math.round(resto.so_audio_s),
      bitrate_medio_kbps: Math.round(soma_kbps / Math.max(1, segundos)),
      vmaf_medio: vmaf_n ? r1(vmaf_soma / vmaf_n) : null,
      degrau_mais_usado: Object.keys(degraus).sort((a, b) => degraus[b] - degraus[a])[0] || null };
    const json = JSON.stringify(sessao);
    if (json === enviado) return;
    s.enviado = json;
    const locais = JSON.parse(localStorage.getItem(CHAVE) || '[]').filter((x) => x.id !== sessao.id);
    localStorage.setItem(CHAVE, JSON.stringify([...locais, sessao]));
    // Código predefinido do browser (sendBeacon): envia mesmo quando a página está a fechar.
    // Sem servidor (por exemplo no servidor local), o envio falha e a cópia no browser fica.
    navigator.sendBeacon(CONFIG.api, new Blob([json], { type: 'application/json' }));
  };
  const fechar = () => { guardar(); s = null; };
  setInterval(guardar, CONFIG.guardarIntervaloMs);
  document.addEventListener('visibilitychange', () => document.hidden && guardar());
  document.addEventListener('np:carregado', () => { fechar(); abrir(); });
  // Mudar a rede ou a camada antes de o vídeo tocar recomeça a sessão nas novas condições,
  // para o arranque também ser medido nelas (não é preciso voltar a clicar no vídeo).
  const recomecar = () => NP.item && (!s || !s.segundos) && NP.carregar(NP.item);
  document.getElementById('camada').addEventListener('change', recomecar);
  addEventListener('pagehide', fechar);
  video.addEventListener('ended', fechar);

  // ===== Arranque =====
  // Código predefinido do browser: os eventos loadeddata e play.
  // Código criado por nós: o arranque conta da escolha do vídeo até à primeira imagem pronta.
  // Nos testes: escolher primeiro a rede simulada e só depois o vídeo.
  video.addEventListener('loadeddata', () => { if (s && s.arranque_s === null) s.arranque_s = r1(agora() - t0); });
  video.addEventListener('play', () => { if (!s && NP.item) { abrir(); s.arranque_s = 0; } });
  // Depois de uma pausa, o tempo em pausa não conta como parado.
  video.addEventListener('play', () => { anterior = video.currentTime; quando = agora(); });

  // ===== Mudanças de qualidade e reação à rede (RF3) =====
  // Código criado por nós: depois de a rede simulada descer, mede quanto tempo o ABR demora
  // a pedir um degrau que cabe no novo débito, e quanto tempo até esse degrau chegar ao ecrã
  // (mais tarde, porque primeiro se vê o que já estava no buffer).
  document.addEventListener('np:rede', ({ detail: rede }) => {
    if (!s || recomecar()) return;
    s.rede += `>${rede.id}`;
    cenario();
    descida = rede.kbps && (!kbpsRede || rede.kbps < kbpsRede) ? [agora(), agora()] : null;
    kbpsRede = rede.kbps;
  });
  const cabe = (e) => descida && e.mediaType === 'video' && NP.degraus[e.newQuality].bitrate / 1000 <= kbpsRede;
  player.on(eventos.QUALITY_CHANGE_REQUESTED, (e) => {
    if (s && cabe(e) && descida[0]) { s.reacao_s = r1(agora() - descida[0]); descida[0] = 0; }
  });
  player.on(eventos.QUALITY_CHANGE_RENDERED, (e) => {
    if (!s || e.mediaType !== 'video' || !(e.oldQuality >= 0)) return;
    s.mudancas++;
    if (cabe(e)) { s.reacao_ecra_s = r1(agora() - descida[1]); descida = null; }
  });

  // ===== Amostra a cada segundo (vinda do painel): tempo visto e paragens =====
  // Código criado por nós: mede pelo próprio vídeo, a cada amostra. O que o vídeo avançou é tempo visto;
  // o resto do tempo que passou (sem pausa nem salto, depois de ter começado) é tempo parado, e cada
  // vez que o vídeo pára mais de 0,25 s conta uma paragem. Não depende dos eventos do buffer, que nem
  // sempre chegam aos pares (o vídeo pode continuar a tocar com o buffer quase vazio).
  document.addEventListener('np:estado', ({ detail: { kbps, nome, vmaf } }) => {
    if (!s) return;
    if (NP.poupanca && !s.poupanca) { s.poupanca = true; cenario(); }
    const avanco = video.currentTime - anterior, passou = agora() - quando;
    anterior = video.currentTime; quando = agora();
    if (video.paused || video.ended || video.seeking || s.arranque_s === null || avanco < 0 || passou > 3) return;
    const perdido = passou - avanco;
    if (comecou && perdido > 0.25) {
      if (!aParar) { s.paragens++; NP.paragens = s.paragens; }
      aParar = true; s.parado_s += perdido;
    } else aParar = false;
    if (avanco < 0.05) return;
    comecou = true;
    // Cada amostra pesa o que o vídeo avançou (o intervalo nem sempre é de 1 s certo).
    s.segundos += avanco; s.soma_kbps += kbps * avanco;
    s.degraus[nome] = (s.degraus[nome] || 0) + avanco;
    if (NP.soAudio) s.so_audio_s += avanco;
    if (vmaf) { s.vmaf_soma += vmaf * avanco; s.vmaf_n += avanco; }
  });
})();
