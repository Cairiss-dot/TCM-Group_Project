// ===== Configuração =====
// Código criado por nós: todos os valores ajustáveis do player num só sítio.

window.CONFIG = {
  catalogo: 'catalogo.json',
  api: 'api/sessoes',          // base de dados comum das sessões de teste (função da Vercel)
  // Sessões de 23 de dezembro feitas num browser embutido, que não corria bem: não contam nem aparecem nos Resultados.
  sessoesOcultas: ['my06crfz', 'my06egvi', 'my06gov8', 'my06i2p4', 'my06j2l3'],
  guardarIntervaloMs: 10000,   // a sessão em curso é guardada e enviada de 10 em 10 s
  versaoMedia: 3,              // aumentar quando os vídeos forem codificados de novo (miniaturas em cache)
  estrategiaAbr: 'abrDynamic', // débito no arranque, buffer (BOLA) depois: relatório MS1, ponto 6
  recomendarVmaf: 80,          // recomendação: o vídeo cabe na rede com um degrau de VMAF 80 ou mais
  bufferS: 8,                  // buffer alvo, também com a melhor qualidade: 4 segments de 2 s
  audioFracoKbps: 40,          // com a rede fraca, o áudio fica no degrau de 32 kbit/s para deixar débito ao vídeo
  arranqueKbps: 400,           // o primeiro segment pede-se num degrau baixo, para arrancar depressa (RNF1)
  bitsPorPixel: 12,            // 4:2:0 com 8 bits, para o cartão de compressão (ponto 1)
  painelIntervaloMs: 1000,
  graficoJanelaS: 60,
  avisoDuracaoMs: 5000,
  redeBoaKbps: 3000,           // indicador de rede: abaixo disto é "média"
  redeMediaKbps: 800,          // e abaixo disto é "fraca"
  poupancaTetoKbps: 450,       // modo poupança: o ABR não passa do degrau de 360p
  // Camadas de codec (RF2 e RF4): o manifesto de cada uma, na pasta de cada vídeo.
  camadas: { h264: 'manifest.mpd', av1: 'av1.mpd', hevc: 'hevc.mpd' },
  soAudioBufferS: 4,           // modo só áudio automático (RF6): com o buffer abaixo disto e débito abaixo do 240p
  // Rede simulada (sw.js): nome, débito em kbit/s (0 é sem limite), latência em ms e perdas em %.
  // O R6 alterna entre os dois débitos a cada oscilacaoS segundos; o R7 é o critério do RF6;
  // o R8 e o R9 são os do RNF2 (perdas de 1 a 5 %, e 10 % só para registar).
  redes: {
    R1: ['Fibra em casa', 0, 5], R2: ['4G bom', 10000, 50], R3: ['4G fraco', 2000, 100],
    R4: ['3G na rua', 750, 200], R5: ['Túnel', 300, 300], R6: ['Oscilante', [2000, 300], 100],
    R7: ['Quase sem rede', 100, 400], R8: ['Wi-Fi com 3 % de perdas', 5000, 30, 3],
    R9: ['Wi-Fi com 10 % de perdas', 5000, 30, 10]
  },
  oscilacaoS: 20,
  // Cenários do MS1: não mudam nada na plataforma, são deduzidos da sessão (player e página Resultados).
  cenarios: { C1: 'aula no comboio', C2: 'poucos dados', C3: 'telemóvel antigo', C4: 'fibra em casa', C5: 'do Wi-Fi para o 4G' },
  // Código criado por nós, por esta ordem: poupança ligada é C2; sair de casa (R1, R8 ou R9) para a rede móvel é C5;
  // sem AV1 (H.264 ou HEVC) é C3; fibra é C4; passar por rede móvel fraca ou a oscilar (R3 a R7) é C1; 4G bom ou Wi-Fi parado não é nenhum.
  cenario: ({ rede, camada, poupanca }) => {
    const redes = rede.split('>');
    return poupanca ? 'C2' : redes.length > 1 && ['R1', 'R8', 'R9'].includes(redes[0]) ? 'C5' : camada && camada !== 'av1' ? 'C3'
      : rede === 'R1' ? 'C4' : redes.some((r) => ['R3', 'R4', 'R5', 'R6', 'R7'].includes(r)) ? 'C1' : '';
  }
};

// Espaço comum onde as partes do player partilham o que precisam.
window.NP = {};
