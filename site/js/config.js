// ===== Configuração =====
// Código criado por nós: todos os valores ajustáveis do player num só sítio.

window.CONFIG = {
  catalogo: 'catalogo.json',
  versaoMedia: 3,              // aumentar quando os vídeos forem codificados de novo (miniaturas em cache)
  estrategiaAbr: 'abrDynamic', // débito no arranque, buffer (BOLA) depois: relatório MS1, ponto 6
  bitsPorPixel: 12,            // 4:2:0 com 8 bits, para o cartão de compressão (ponto 1)
  painelIntervaloMs: 1000,
  graficoJanelaS: 60,
  avisoDuracaoMs: 5000,
  redeBoaKbps: 3000,           // indicador de rede: abaixo disto é "média"
  redeMediaKbps: 800,          // e abaixo disto é "fraca"
  poupancaTetoKbps: 450        // modo poupança: o ABR não passa do degrau de 360p
};

// Espaço comum onde as partes do player partilham o que precisam.
window.NP = {};
