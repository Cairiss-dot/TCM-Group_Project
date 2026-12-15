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

  // ===== Vídeos de exemplo ("Em breve") =====
  // Código criado por nós: só enchem o catálogo, como numa plataforma comercial; não abrem no player
  // nem entram nos testes. Cada linha é [imagem, título, género, duração].
  const EXEMPLOS = {
    series: [['E1', 'A Cidade ao Entardecer', 'Fantasia', '48 min'], ['E2', 'Código Néon', 'Ficção científica', '52 min'], ['E3', 'A Oficina', 'Drama', '45 min'],
      ['E4', 'O Último Robô', 'Ação', '1 h 38 min'], ['E5', 'Cristais do Abismo', 'Aventura', '50 min'], ['E6', 'Asas de Fogo', 'Fantasia', '1 h 24 min']],
    natureza: [['E7', 'Montanhas Geladas', 'Documentário', '58 min'], ['E8', 'Floresta de Bambu', 'Natureza', '42 min'], ['E9', 'Depois da Chuva', 'Animação', '12 min'],
      ['E10', 'Planetas Vizinhos', 'Documentário', '55 min'], ['E11', 'Vida no Deserto', 'Natureza', '46 min'], ['E12', 'À Beira do Penhasco', 'Animação', '15 min']],
  };
  for (const [id, lista] of Object.entries(EXEMPLOS)) document.querySelector(`#${id} .grelha`).innerHTML = lista.map(([img, titulo, genero, duracao]) =>
    `<li class="cartao"><div><span class="cartao__capa"><img class="cartao__imagem" alt="" loading="lazy" src="img/${img}.jpg">
      <span class="etiqueta etiqueta--cinza">Em breve</span><span class="cartao__duracao">${duracao}</span></span>
      <span class="cartao__texto"><b>${titulo}</b><small>${genero}</small></span></div></li>`).join('');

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
    const item = NP.catalogo.find((i) => i.id === pedido) || (['player', 'definicoes'].includes(pedido) && (NP.item || NP.catalogo[0]));
    document.body.dataset.vista = item ? 'player' : 'catalogo';
    // Os atalhos da barra lateral descem até à secção pedida; os outros endereços abrem no topo.
    const seccao = ['testes', 'series', 'natureza', 'definicoes'].includes(pedido) && $(pedido);
    const descer = () => seccao ? seccao.scrollIntoView({ behavior: 'smooth' }) : scrollTo({ top: 0 });
    // As definições do teste podem estar escondidas pelo botão das barras do player.
    if (pedido === 'definicoes' && document.body.classList.contains('sem-estatisticas')) $('botao-painel').click();
    if (!item) { NP.video.pause(); return descer(); }
    if (NP.item !== item) NP.carregar(item);
    for (const li of seguir.children) li.hidden = li.item === item;
    descer();
  };

  // Código criado por nós: a pesquisa filtra todos os cartões pelo texto e esconde as secções sem resultados.
  $('pesquisa').addEventListener('input', (e) => {
    const termo = e.target.value.trim().toLowerCase();
    const seccoes = ['testes', 'series', 'natureza'].map($);
    for (const s of seccoes) {
      const lista = [...s.querySelectorAll('.cartao')];
      for (const li of lista) li.hidden = !li.textContent.toLowerCase().includes(termo);
      s.hidden = lista.every((li) => li.hidden);
    }
    $('pesquisa-vazia').hidden = seccoes.some((s) => !s.hidden);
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
