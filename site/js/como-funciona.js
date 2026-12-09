// ===== Página "Como funciona" =====
// Mostra, para o vídeo escolhido, cada degrau sem compressão e nos três codecs, com o VMAF medido.

(function () {
  const menu = document.getElementById('video');
  const num = (v, casas = 1) => v.toLocaleString('pt-PT', { maximumFractionDigits: casas });
  const mbits = (kbps) => (kbps >= 1e6 ? `${num(kbps / 1e6, 2)} Gbit/s` : kbps >= 1000 ? `${num(kbps / 1000, 2)} Mbit/s` : `${Math.round(kbps)} kbit/s`);
  const ler = (url, tipo = 'json') => fetch(url).then((r) => (r.ok ? r[tipo]() : null)).catch(() => null);
  let catalogo = [];

  // Código criado por nós: as dimensões reais vêm do manifesto; o débito e o VMAF de cada codec
  // vêm dos ficheiros qualidade*.json, gerados por ferramentas/medir-qualidade.sh.
  async function mostrar() {
    const item = catalogo.find((i) => i.id === menu.value);
    const pasta = item.manifesto.replace('manifest.mpd', '');
    const [mpd, ...codecs] = await Promise.all([ler(item.manifesto, 'text'),
      ...['qualidade.json', 'qualidade-av1.json', 'qualidade-hevc.json'].map((f) => ler(pasta + f))]);
    const dimensoes = [...mpd.matchAll(/width="(\d+)" height="(\d+)"/g)].map((m) => [+m[1], +m[2]]);
    document.getElementById('ladder').innerHTML = dimensoes.map(([l, a], i) => {
      const bruto = (l * a * CONFIG.bitsPorPixel * item.fps) / 1000;
      const celula = (q) => (q && q[i] ? `${mbits(q[i].bitrate_kbps)}, VMAF ${Math.round(q[i].vmaf)}<br><small>${num(bruto / q[i].bitrate_kbps, 0)} vezes mais pequeno</small>` : 'sem dados');
      return `<tr><td>${Math.round((l * 9) / 16)}p (${l} × ${a})</td><td class="n">${mbits(bruto)}</td>${codecs.map((q) => `<td class="n">${celula(q)}</td>`).join('')}</tr>`;
    }).join('');
  }

  fetch(CONFIG.catalogo).then((r) => r.json()).then((itens) => {
    catalogo = itens;
    menu.innerHTML = itens.map((i) => `<option value="${i.id}">${i.id}, ${i.titulo}</option>`).join('');
    mostrar();
  });
  menu.addEventListener('change', mostrar);
})();
