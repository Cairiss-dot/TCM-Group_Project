// ===== Base de dados das sessões (função da Vercel) =====
// GET devolve todas as sessões de teste; POST guarda uma sessão nova.
// A base de dados é um Redis da Upstash, ligado ao projeto no painel da Vercel
// (Storage), que cria sozinho as variáveis com o endereço e a chave.

// Código criado por nós: só se aceitam os campos que o player grava, com tipos certos.
const TEXTO = ['id', 'data', 'video', 'titulo', 'tipo', 'rede', 'camada', 'cenario', 'degrau_mais_usado'];
const NUMERO = ['arranque_s', 'paragens', 'parado_s', 'mudancas', 'so_audio_s', 'reacao_s', 'reacao_ecra_s',
  'visto_s', 'bitrate_medio_kbps', 'vmaf_medio'];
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
// Cada pedido é um comando Redis em JSON: RPUSH junta ao fim da lista, LRANGE lê a lista.
const redis = async (...comando) => {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const chave = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  const r = await fetch(url, { method: 'POST', headers: { Authorization: `Bearer ${chave}` }, body: JSON.stringify(comando) });
  if (!r.ok) throw new Error(`Redis respondeu ${r.status}`);
  return (await r.json()).result;
};

// Código predefinido da Vercel (funções Node.js): o formato do pedido e da resposta.
// Código criado por nós: o que cada método faz.
module.exports = async (req, res) => {
  try {
    if (req.method === 'GET') {
      const lista = await redis('LRANGE', 'np-sessoes', '0', '-1');
      return res.status(200).json(lista.map((t) => JSON.parse(t)));
    }
    if (req.method === 'POST') {
      const sessao = limpar(typeof req.body === 'string' ? JSON.parse(req.body) : req.body);
      if (!sessao) return res.status(400).json({ erro: 'sessão inválida' });
      await redis('RPUSH', 'np-sessoes', JSON.stringify(sessao));
      await redis('LTRIM', 'np-sessoes', '-5000', '-1'); // guarda no máximo as últimas 5000
      return res.status(201).json({ ok: true });
    }
    res.status(405).json({ erro: 'método não permitido' });
  } catch (e) {
    res.status(500).json({ erro: e.message });
  }
};
