// ===== Rede simulada =====
// Service worker: fica entre o player e o media server (o GitHub Pages ou o servidor local)
// e entrega cada resposta ao ritmo do perfil de rede escolhido, como uma ligação lenta.
// O débito é partilhado: vídeo e áudio pedidos ao mesmo tempo dividem a mesma ligação.

// Código predefinido do browser (Service Worker API): já existe, apenas é usado.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

// Código criado por nós: latência com jitter antes da resposta e débito limitado em blocos de cerca
// de 20 ms (blocos grandes enganariam a medição do dash.js, que conta a partir do primeiro byte).
// Perdas: o HTTP corre sobre TCP, que reenvia o que se perde; um bloco perdido chega mais tarde,
// depois de um tempo de reenvio (o maior entre 200 ms e 2 vezes a latência). A ligação fica parada.
let livre = 0; // instante em que a ligação simulada acaba de enviar o que já tem em fila
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  const kbps = Number(url.searchParams.get('kbps'));
  if (!kbps) return;
  e.respondWith((async () => {
    const [rtt, perda] = ['rtt', 'perda'].map((k) => Number(url.searchParams.get(k)) || 0);
    await espera(rtt * (0.5 + Math.random())); // jitter: entre metade e 1,5 vezes a latência
    url.search = '';
    const resposta = await fetch(url);
    const leitor = resposta.body.getReader();
    const corpo = new ReadableStream({
      async pull(saida) {
        const { done, value } = await leitor.read();
        if (done) return saida.close();
        const tamanho = Math.max(1024, kbps * 2.5); // bytes enviados em 20 ms
        for (let i = 0; i < value.length; i += tamanho) {
          const bloco = value.subarray(i, i + tamanho);
          livre = Math.max(livre, Date.now()) + (bloco.length * 8) / kbps; // bits ÷ (bits por ms)
          if (Math.random() * 100 < perda) livre += Math.max(200, 2 * rtt);
          await espera(livre - Date.now());
          saida.enqueue(bloco);
        }
      }
    });
    return new Response(corpo, { status: resposta.status, headers: resposta.headers });
  })());
});
