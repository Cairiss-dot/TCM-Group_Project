// ===== Rede simulada (lado do player) =====
// Regista o service worker (sw.js) e junta a cada pedido HTTP o débito, a latência e as perdas
// do perfil escolhido no painel. O sw.js lê-os e atrasa a resposta. Mostra também a ligação real.

(function () {
  const menu = document.getElementById('rede-simulada');
  let desde = Date.now();

  // Código predefinido do browser: o registo do service worker.
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');

  // Código criado por nós: o perfil atual; o R6 alterna de débito a cada CONFIG.oscilacaoS.
  menu.innerHTML = Object.entries(CONFIG.redes).map(([id, [nome]]) => `<option value="${id}">${id}, ${nome}</option>`).join('');
  NP.redeAtual = () => {
    const [nome, kbps, rtt, perda = 0] = CONFIG.redes[menu.value];
    const fase = Math.floor((Date.now() - desde) / 1000 / CONFIG.oscilacaoS) % 2;
    return { id: menu.value, nome, kbps: Array.isArray(kbps) ? kbps[fase] : kbps, rtt, perda };
  };
  // Chamado pelo player.js (RequestModifier do dash.js) em cada pedido.
  NP.redeUrl = (url) => {
    const { kbps, rtt, perda } = NP.redeAtual();
    if (!kbps || !navigator.serviceWorker?.controller) return url;
    return `${url}${url.includes('?') ? '&' : '?'}kbps=${kbps}&rtt=${rtt}&perda=${perda}`;
  };

  // ===== Ligação real =====
  // Código predefinido do browser (Network Information API, só no Chrome, Edge e Android):
  // o tipo de acesso e uma estimativa do débito (que o browser arredonda e limita a 10 Mbit/s).
  // Código criado por nós: mostrá-la no painel, ao lado do débito medido pelo player.
  const ligacao = navigator.connection;
  const TIPOS = { ethernet: 'cabo', wifi: 'Wi-Fi', cellular: 'móvel', none: 'sem rede' };
  const mostrarLigacao = () => {
    document.getElementById('p-ligacao').textContent = !ligacao ? 'o browser não indica'
      : [TIPOS[ligacao.type], ligacao.effectiveType?.toUpperCase(), ligacao.downlink && `${ligacao.downlink.toLocaleString('pt-PT')} Mbit/s`].filter(Boolean).join(', ');
  };
  ligacao?.addEventListener('change', mostrarLigacao);
  mostrarLigacao();

  menu.addEventListener('change', () => {
    desde = Date.now();
    document.dispatchEvent(new CustomEvent('np:rede', { detail: NP.redeAtual() }));
  });
})();
