// ===== Aviso de rede e indicador de rede =====
// Mostra uma mensagem quando a qualidade desce ou sobe, e mantém o
// indicador do cabeçalho (boa, média, fraca) de acordo com o débito medido.

(function () {
  const $ = (id) => document.getElementById(id);
  const aviso = $('aviso');
  let temporizador;

  // Código criado por nós: os textos dos avisos e quanto tempo ficam no ecrã.
  const mostrar = (texto) => {
    $('aviso-texto').textContent = texto;
    aviso.hidden = false;
    clearTimeout(temporizador);
    temporizador = setTimeout(() => { aviso.hidden = true; }, CONFIG.avisoDuracaoMs);
  };
  $('aviso-fechar').addEventListener('click', () => { aviso.hidden = true; });

  // ===== Quando a qualidade muda =====
  // Código predefinido do dash.js: o evento de mudança de degrau já mostrado no ecrã.
  // Código criado por nós: só avisa em modo automático e fora do modo poupança
  // (aí a descida foi pedida pela pessoa, não causada pela rede).
  // Só diz que a rede recuperou se antes avisou que estava fraca: subir no arranque ou voltar a "Auto" não conta.
  // Nos 8 s a seguir a mexer no menu, a mudança foi pedida pela pessoa e não dá aviso.
  let desceu = false, escolha = 0;
  document.addEventListener('np:carregado', () => { desceu = false; });
  $('qualidade').addEventListener('change', () => { desceu = false; escolha = Date.now(); });
  NP.player.on(dashjs.MediaPlayer.events.QUALITY_CHANGE_RENDERED, (e) => {
    if (e.mediaType !== 'video' || NP.modoManual || NP.poupanca || !(e.oldQuality >= 0) || Date.now() - escolha < 8000) return;
    if (e.newQuality < e.oldQuality) { desceu = true; mostrar('A tua rede está fraca. Baixámos a qualidade para não parar.'); }
    if (e.newQuality > e.oldQuality && desceu) { desceu = false; mostrar('Rede recuperada. A qualidade está a subir.'); }
  });

  // ===== Indicador de rede =====
  // Código criado por nós: classifica o débito medido (recebido do painel) em boa, média ou fraca.
  const indicador = $('indicador-rede');
  document.addEventListener('np:estado', ({ detail: { debito } }) => {
    if (!debito) return;
    const estado = debito >= CONFIG.redeBoaKbps ? 'boa' : debito >= CONFIG.redeMediaKbps ? 'media' : 'fraca';
    indicador.dataset.estado = estado;
    const mb = debito / 1000;
    indicador.textContent = `Rede ${estado === 'media' ? 'média' : estado}, ${mb >= 1000 ? (mb / 1000).toLocaleString('pt-PT', { maximumFractionDigits: 1 }) + ' Gbit/s' : mb.toLocaleString('pt-PT', { maximumFractionDigits: 1 }) + ' Mbit/s'}`;
    // Código criado por nós: o tom do painel (verde, laranja ou vermelho) e o selo do estado.
    document.body.dataset.rede = estado;
    $('p-estado').textContent = estado === 'boa' ? 'Estável' : 'Instável';
  });
})();
