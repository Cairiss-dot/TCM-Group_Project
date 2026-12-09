// ===== Catálogo =====
// Lê a lista de vídeos, desenha os cartões de "A seguir" e carrega o vídeo escolhido.

(function () {
  const lista = document.getElementById('lista-catalogo');

  // Código criado por nós. A miniatura é gerada por ferramentas/miniaturas.sh;
  // o ?v= obriga o browser a ir buscar a nova quando os vídeos mudam.
  const cartao = (item) => {
    const li = document.createElement('li');
    li.className = 'cartao';
    li.tabIndex = 0;
    li.setAttribute('role', 'button');
    li.innerHTML = `<img class="cartao__imagem" alt="" loading="lazy"
      src="${item.manifesto.replace('manifest.mpd', 'miniatura.jpg')}?v=${CONFIG.versaoMedia}">
      <span class="cartao__texto"><b></b><small></small><em class="cartao__selo" hidden>Recomendado para a tua rede</em></span>`;
    li.querySelector('b').textContent = item.titulo;
    li.querySelector('small').textContent = `${item.tipo}, ${item.tipoNome}, ${item.duracao}`;
    const escolher = () => { location.hash = item.id; NP.carregar(item); scrollTo({ top: 0, behavior: 'smooth' }); };
    li.addEventListener('click', escolher);
    li.addEventListener('keydown', (e) => e.key === 'Enter' && escolher());
    // O débito que este vídeo precisa para boa qualidade: o primeiro degrau com VMAF de 80 ou mais
    // (medido em ferramentas/medir-qualidade.sh), mais o áudio. Sem nenhum assim, nunca é recomendado.
    fetch(item.manifesto.replace('manifest.mpd', 'qualidade.json')).then((r) => r.json()).then((q) => {
      const bom = q.find((d) => d.vmaf >= CONFIG.recomendarVmaf);
      li.precisa = bom ? bom.bitrate_kbps + 128 : Infinity;
    }).catch(() => {});
    return li;
  };

  // ===== Recomendação conforme a rede =====
  // Código criado por nós: com o débito medido pelo player (a cada segundo), marca os vídeos
  // que se veem com boa qualidade nesta rede, com 20 % de margem.
  document.addEventListener('np:estado', ({ detail: { debito } }) => {
    if (debito) for (const li of lista.children) li.querySelector('.cartao__selo').hidden = !(debito >= li.precisa * 1.2);
  });

  fetch(CONFIG.catalogo)
    .then((r) => r.json())
    .then((itens) => {
      NP.catalogo = itens;
      lista.replaceChildren(...itens.map(cartao));
      NP.carregar(itens.find((i) => i.id === location.hash.slice(1)) || itens[0]);
    })
    .catch(() => { document.getElementById('titulo').textContent = 'Não foi possível ler o catálogo'; });
})();
