// ===== Rede simulada =====
// Service worker: fica entre o player e o media server (a Vercel ou o servidor local)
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
    // O media server (Vercel) pode comprimir a resposta (brotli). O fetch já a entrega descomprimida,
    // por isso não se copiam os cabeçalhos de compressão e indica-se o tamanho real: sem ele, o dash.js
    // não vê o progresso do download e não consegue abandonar um segment lento para descer de degrau.
    const resposta = await fetch(url);
    const dados = new Uint8Array(await resposta.arrayBuffer());
    const cabecalhos = new Headers(resposta.headers);
    cabecalhos.delete('content-encoding');
    cabecalhos.set('content-length', String(dados.length));
    const tamanho = Math.max(1024, kbps * 2.5); // bytes enviados em 20 ms
    let i = 0;
    const corpo = new ReadableStream({
      async pull(saida) {
        if (i >= dados.length) return saida.close();
        const bloco = dados.subarray(i, i + tamanho);
        i += bloco.length;
        livre = Math.max(livre, Date.now()) + (bloco.length * 8) / kbps; // bits ÷ (bits por ms)
        if (Math.random() * 100 < perda) livre += Math.max(200, 2 * rtt);
        await espera(livre - Date.now());
        saida.enqueue(bloco);
      }
    });
    return new Response(corpo, { status: resposta.status, headers: cabecalhos });
  })());
});
