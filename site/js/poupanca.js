// ===== Modo poupança =====
// Um interruptor que impede o ABR de subir acima de um degrau baixo,
// para gastar menos dados e menos bateria.

(function () {
  const interruptor = document.getElementById('modo-poupanca');

  // Código predefinido do dash.js: o limite máximo de débito do ABR.
  // Código criado por nós: o teto escolhido e a desativação dos degraus altos no menu.
  const aplicar = () => {
    NP.poupanca = interruptor.checked;
    NP.player.updateSettings({ streaming: { abr: { maxBitrate: { video: NP.poupanca ? CONFIG.poupancaTetoKbps : -1 } } } });
    (NP.degraus || []).forEach((d, i) => {
      document.querySelector(`#qualidade option[value="${i}"]`).disabled =
        NP.poupanca && d.bitrate / 1000 > CONFIG.poupancaTetoKbps;
    });
  };
  interruptor.addEventListener('change', aplicar);
  document.addEventListener('np:degraus', aplicar);
})();
