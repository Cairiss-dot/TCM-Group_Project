# Nunca Parar

Protótipo de uma plataforma de streaming de vídeo e áudio a pedido para redes *best effort*: continua a tocar quando a rede é fraca, oscila ou cai, e mostra como os dados são comprimidos e transmitidos.

Trabalho prático de Tecnologias da Comunicação Multimédia (MM0036), Mestrado em Multimédia da FEUP, 2026/27. Grupo: Pedro Santos, Miguel Alecrim, Mariana Nogueira e Beatriz Rocha.

**Site:** https://tcm-groupproject-site.vercel.app

## O que faz

| Função | Onde | Requisito (relatório MS1) |
|---|---|---|
| Catálogo, player de vídeo e áudio, qualidade automática ou manual | `index.html`, `js/player.js` | RF1, RF3 |
| 6 vídeos em 5 degraus (240p a 1080p) e 3 codecs: H.264 & AAC, AV1 & Opus, HEVC & AAC | `media/` | RF2 |
| Codec escolhido pelo aparelho: AV1 por hardware, senão HEVC por hardware, senão H.264 | `js/player.js` | RF4 |
| Painel de estado: codec, resolução, bitrate, VMAF, débito, ligação real, buffer, segments a chegar | `js/painel.js` | RF5 |
| Modo só áudio, automático quando a rede não chega para o vídeo | `js/player.js` | RF6 |
| Modo poupança de dados | `js/poupanca.js` | RF8 |
| Rede simulada com 9 perfis (débito, latência com jitter, perdas) | `sw.js`, `js/rede.js` | RF3, RF6, RF7, RNF2 |
| Recomendação dos vídeos que se veem bem na rede atual | `js/catalogo.js` | opcional do enunciado |
| Métricas de cada sessão e base de dados comum | `js/metricas.js`, `api/sessoes.js` | RNF1, RNF2, RNF5 |
| Página de resultados dos testes, com filtros | `resultados.html`, `js/resultados.js` | MS3 |
| Página "Como funciona": o trajeto do vídeo, a compressão por codec e os comandos | `como-funciona.html` | enunciado da parte 2 |

## Como está organizado

```
site/                  tudo o que é publicado (Root Directory na Vercel)
  index.html           player
  resultados.html      resultados dos testes
  como-funciona.html   trajeto do vídeo e compressão
  sw.js                rede simulada (service worker)
  api/sessoes.js       base de dados das sessões (função da Vercel e Redis da Upstash)
  js/                  config, player, painel, avisos, poupança, rede, métricas, catálogo, resultados
  media/T1 a T6/       manifestos DASH, segments, miniatura e qualidade medida (VMAF e PSNR)
```

O código separa, nos comentários, o **código predefinido** dos protocolos e codecs (dash.js, FFmpeg, APIs do browser), que já existe e só é usado, do **código criado por nós**, que o configura com os nossos valores.

## Como foi feita a compressão

Com FFmpeg, uma leitura do original para os 5 degraus de cada camada:

- **Vídeo:** CRF com teto por degrau (140, 400, 800, 1600 e 4500 kbit/s), uma IDR a cada 2 s, sem IDR nos cortes de cena. x264 com CRF 23, SVT-AV1 com CRF 35, x265 com CRF 28.
- **Áudio:** 32 e 128 kbit/s (AAC, ou Opus na camada AV1).
- **Empacotamento:** MPEG-DASH, com segments de 6 s.
- **Qualidade:** VMAF e PSNR de cada degrau, medidos face ao original ampliado a 1920 de largura.

Os números de cada vídeo estão na página "Como funciona".

## Testar

1. No painel do player, escolher a **Rede simulada** (e a **Camada**, se o teste o pedir).
2. Clicar num vídeo e vê-lo até ao fim.
3. A sessão é guardada sozinha de 10 em 10 s e aparece na página **Resultados**. O cenário é deduzido das condições.

Para correr localmente: `python3 -m http.server 8137 --directory site`. Sem a Vercel, as sessões ficam só no browser.

## Publicar na Vercel

- **Root Directory:** `site`. **Framework:** Other, sem build.
- **Storage:** ligar uma base de dados Upstash (Redis) ao projeto e fazer Redeploy.

## Limites conhecidos

- **A rede simulada limita o débito, a latência e as perdas por cima de HTTP:** uma perda atrasa o bloco, como um reenvio do TCP. Não reproduz o controlo de congestionamento do TCP.
- **A compressão é feita antes (vídeo a pedido), e não em direto.**
- **A ligação real** só aparece no Chrome, no Edge e no Android (Network Information API).

## Uso de IA

O código deste protótipo foi desenvolvido com apoio de IA (Claude), sob a orientação e a revisão do grupo. Isto fica registado na declaração de uso de IA do relatório final (MS3).
