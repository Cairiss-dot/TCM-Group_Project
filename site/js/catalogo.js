// ===== Catálogo =====
// Lê a lista de vídeos, desenha o destaque, a grelha do catálogo e a lista "A seguir",
// e mostra o catálogo ou o player conforme o endereço (#catalogo, #player ou #T1 a #T6).

(function () {
  const $ = (id) => document.getElementById(id);
  const grelha = $('grelha');
  const seguir = $('lista-catalogo');
  const DESTAQUE = 'T3';
  const miniatura = (item) => `${item.manifesto.replace('manifest.mpd', 'miniatura.jpg')}?v=${CONFIG.versaoMedia}`;

  // Código criado por nós. A miniatura é gerada por ferramentas/miniaturas.sh;
  // o ?v= obriga o browser a ir buscar a nova quando os vídeos mudam.
  const cartao = (item, classe) => {
    const li = document.createElement('li');
    li.className = classe;
    li.item = item;
    li.innerHTML = `<a href="#${item.id}"><span class="cartao__capa"><img class="cartao__imagem" alt="" loading="lazy" src="${miniatura(item)}">
      <span class="etiqueta">${item.tipo}</span><span class="cartao__duracao"></span></span>
      <span class="cartao__texto"><b></b><small></small><em class="cartao__selo" hidden>Recomendado para a tua rede</em></span></a>`;
    li.querySelector('b').textContent = item.titulo;
    li.querySelector('small').textContent = item.tipoNome;
    li.querySelector('.cartao__duracao').textContent = item.duracao;
    return li;
  };

  // ===== Recomendação conforme a rede =====
  // Código criado por nós: o débito que cada vídeo precisa para boa qualidade é o primeiro degrau
  // com VMAF de 80 ou mais (medido em ferramentas/medir-qualidade.sh), mais o áudio. Com o débito
  // medido pelo player (a cada segundo), marca os vídeos que se veem bem nesta rede, com 20 % de margem.
  const precisa = {};
  const cartoes = () => [...grelha.children, ...seguir.children];
  document.addEventListener('np:estado', ({ detail: { debito } }) => {
    if (debito) for (const li of cartoes()) li.querySelector('.cartao__selo').hidden = !(debito >= (precisa[li.item.id] || Infinity) * 1.2);
  });

  // ===== Catálogo ou player =====
  // Código criado por nós: uma só página; o endereço diz o que se vê. Ao voltar ao catálogo o vídeo pára.
  const rota = () => {
    const pedido = location.hash.slice(1);
    const item = NP.catalogo.find((i) => i.id === pedido) || (pedido === 'player' && (NP.item || NP.catalogo[0]));
    document.body.dataset.vista = item ? 'player' : 'catalogo';
    if (!item) return NP.video.pause();
    if (NP.item !== item) NP.carregar(item);
    for (const li of seguir.children) li.hidden = li.item === item;
    scrollTo({ top: 0 });
  };

  // Código criado por nós: a pesquisa filtra a grelha pelo título, pelo tipo e pela descrição.
  $('pesquisa').addEventListener('input', (e) => {
    const termo = e.target.value.trim().toLowerCase();
    for (const li of grelha.children) li.hidden = !`${li.item.titulo} ${li.item.tipo} ${li.item.tipoNome}`.toLowerCase().includes(termo);
    $('pesquisa-vazia').hidden = [...grelha.children].some((li) => !li.hidden);
  });

  fetch(CONFIG.catalogo)
    .then((r) => r.json())
    .then((itens) => {
      NP.catalogo = itens;
      grelha.replaceChildren(...itens.map((i) => cartao(i, 'cartao')));
      seguir.replaceChildren(...itens.map((i) => cartao(i, 'cartao cartao--linha')));
      itens.forEach((item) => fetch(item.manifesto.replace('manifest.mpd', 'qualidade.json')).then((r) => r.json()).then((q) => {
        const bom = q.find((d) => d.vmaf >= CONFIG.recomendarVmaf);
        precisa[item.id] = bom ? bom.bitrate_kbps + 128 : Infinity;
      }).catch(() => {}));

      const d = itens.find((i) => i.id === DESTAQUE) || itens[0];
      $('destaque').style.setProperty('--imagem', `url("${new URL(miniatura(d), location.href).href}")`);
      $('destaque-etiqueta').textContent = `Destaque, ${d.tipo}`;
      $('destaque-titulo').textContent = d.titulo;
      $('destaque-descricao').textContent = `Vídeo de ${d.tipoNome}. Comprimido em 5 degraus, de 240p a 1080p, mais só áudio, com o bitrate e a compressão à vista.`;
      $('destaque-dados').innerHTML = [d.duracao, 'H.264, AV1 e HEVC', '16:9'].map((t) => `<span>${t}</span>`).join('');
      $('destaque-ver').href = `#${d.id}`;

      addEventListener('hashchange', rota);
      rota();
    })
    .catch(() => { $('destaque-titulo').textContent = 'Não foi possível ler o catálogo'; });
})();
