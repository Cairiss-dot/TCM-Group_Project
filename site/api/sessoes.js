// ===== Base de dados das sessões (função da Vercel) =====
// GET devolve todas as sessões de teste; POST guarda uma sessão, ou atualiza-a se o id já existir.
// A base de dados é um Redis da Upstash, ligado ao projeto no painel da Vercel
// (Storage), que cria sozinho as variáveis com o endereço e a chave.

// Código criado por nós: só se aceitam os campos que o player grava, com tipos certos.
const TEXTO = ['id', 'data', 'video', 'titulo', 'tipo', 'rede', 'camada', 'cenario', 'degrau_mais_usado'];
const NUMERO = ['arranque_s', 'paragens', 'parado_s', 'mudancas', 'so_audio_s', 'reacao_s', 'reacao_ecra_s',
  'visto_s', 'bitrate_medio_kbps', 'vmaf_medio'];
const TABELA = 'np-sessoes-v2';
const limpar = (s) => {
  const certo = (k, padrao) => typeof s[k] === 'string' && padrao.test(s[k]);
  if (!s || !certo('id', /^\w{1,20}$/) || !certo('video', /^T\d$/) || !certo('rede', /^R\d(>R\d)*$/) ||
      !certo('data', /^\d{4}-\d\d-\d\dT[\d:.]+Z$/)) return null;
  const sessao = { poupanca: s.poupanca === true };
  for (const k of TEXTO) sessao[k] = typeof s[k] === 'string' ? s[k].slice(0, 80) : null;
  for (const k of NUMERO) sessao[k] = Number.isFinite(s[k]) ? s[k] : null;
  return sessao;
};

// Código predefinido da Upstash (API REST do Redis): já existe, apenas é usada.
// Cada pedido é um comando Redis em JSON. As sessões ficam numa tabela (hash) com o id como chave:
// HSET grava ou substitui, HVALS lê todas. A lista antiga (np-sessoes) continua a ser lida.
// Código criado por nós: aceita o prefixo que a Vercel der às variáveis (KV_, UPSTASH_REDIS_, ...),
// desde que acabem em REST_API_URL ou REST_URL (e o mesmo para o TOKEN), sem ser a de só leitura.
const variavel = (fim) => Object.entries(process.env)
  .find(([nome]) => new RegExp(`REST(_API)?_${fim}$`).test(nome) && !/READ_ONLY/.test(nome))?.[1];
const redis = async (...comando) => {
  const url = variavel('URL'), chave = variavel('TOKEN');
  if (!url || !chave) throw new Error('base de dados por ligar: faltam as variáveis do Upstash no projeto da Vercel');
  const r = await fetch(url, { method: 'POST', headers: { Authorization: `Bearer ${chave}` }, body: JSON.stringify(comando) });
  if (!r.ok) throw new Error(`Redis respondeu ${r.status}`);
  return (await r.json()).result;
};

// Código predefinido da Vercel (funções Node.js): o formato do pedido e da resposta.
// Código criado por nós: o que cada método faz.
module.exports = async (req, res) => {
  try {
    if (req.method === 'GET') {
      const lista = [...await redis('LRANGE', 'np-sessoes', '0', '-1'), ...await redis('HVALS', TABELA)];
      return res.status(200).json([...new Map(lista.map((t) => JSON.parse(t)).map((s) => [s.id, s])).values()]);
    }
    if (req.method === 'POST') {
      const sessao = limpar(typeof req.body === 'string' ? JSON.parse(req.body) : req.body);
      if (!sessao) return res.status(400).json({ erro: 'sessão inválida' });
      if (await redis('HLEN', TABELA) >= 5000) return res.status(507).json({ erro: 'base de dados cheia' });
      await redis('HSET', TABELA, sessao.id, JSON.stringify(sessao));
      return res.status(201).json({ ok: true });
    }
    res.status(405).json({ erro: 'método não permitido' });
  } catch (e) {
    res.status(500).json({ erro: e.message });
  }
};
