// ===== Rede simulada (lado do player) =====
// Regista o service worker (sw.js) e junta a cada pedido HTTP o débito e a latência
// do perfil escolhido no painel. O sw.js lê-os e atrasa a resposta.

(function () {
  const menu = document.getElementById('rede-simulada');
  let desde = Date.now();

  // Código predefinido do browser: o registo do service worker.
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');

  // Código criado por nós: o perfil atual; o R6 alterna de débito a cada CONFIG.oscilacaoS.
  menu.innerHTML = Object.entries(CONFIG.redes).map(([id, [nome]]) => `<option value="${id}">${id}, ${nome}</option>`).join('');
  NP.redeAtual = () => {
    const [nome, kbps, rtt] = CONFIG.redes[menu.value];
    const fase = Math.floor((Date.now() - desde) / 1000 / CONFIG.oscilacaoS) % 2;
    return { id: menu.value, nome, kbps: Array.isArray(kbps) ? kbps[fase] : kbps, rtt };
  };
  // Chamado pelo player.js (RequestModifier do dash.js) em cada pedido.
  NP.redeUrl = (url) => {
    const { kbps, rtt } = NP.redeAtual();
    if (!kbps || !navigator.serviceWorker?.controller) return url;
    return `${url}${url.includes('?') ? '&' : '?'}kbps=${kbps}&rtt=${rtt}`;
  };
  menu.addEventListener('change', () => {
    desde = Date.now();
    document.dispatchEvent(new CustomEvent('np:rede', { detail: NP.redeAtual() }));
  });
})();
