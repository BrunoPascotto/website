/* global window, document, navigator, Image, FileReader, Tesseract */
/*
 * "Que letra é essa?" — apoio à alfabetização.
 *
 * Duas formas de usar:
 *   1. Tocar numa letra do alfabeto para ouvir o nome e o som dela.
 *   2. Apontar a câmera para uma letra, tirar a foto: o app reconhece a
 *      letra (OCR com Tesseract.js) e fala qual é.
 */
(function () {
  'use strict';

  /*
   * O Tesseract mora dentro do projeto (pasta vendor/): o app funciona
   * sem internet e sem depender de CDN de terceiros. O caminho precisa
   * ser absoluto porque o worker roda a partir de uma blob: URL, onde
   * caminho relativo não resolve.
   */
  var VENDOR = new window.URL('vendor/', window.location.href).href;

  var LADO_RECORTE = 0.62; // proporção da mira em relação ao visor
  var TAMANHO_OCR = 480; // px do recorte enviado ao OCR
  var MARGEM_OCR = 70; // borda branca em volta da letra
  var MODOS = ['8', '13', '6']; // palavra única, linha crua, bloco
  var CONFIANCA_BOA = 75; // acima disso, para de tentar outros modos
  var CONFIANCA_MINIMA = 50; // abaixo disso, prefere dizer que não leu

  var el = {};
  var stream = null;
  var worker = null;
  var carregandoWorker = null;
  var ultimaLetra = null;
  var vozes = [];

  // ------------------------------------------------------------------
  // Áudio (síntese de voz)
  // ------------------------------------------------------------------

  function carregarVozes() {
    if (!('speechSynthesis' in window)) return;
    vozes = window.speechSynthesis.getVoices() || [];
  }

  function melhorVoz() {
    var preferidas = ['pt-BR', 'pt_BR', 'pt-PT', 'pt'];
    for (var i = 0; i < preferidas.length; i++) {
      for (var j = 0; j < vozes.length; j++) {
        if ((vozes[j].lang || '').replace('_', '-').indexOf(preferidas[i].replace('_', '-')) === 0) {
          return vozes[j];
        }
      }
    }
    return null;
  }

  function falar(texto) {
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    var fala = new window.SpeechSynthesisUtterance(texto);
    fala.lang = 'pt-BR';
    fala.rate = 0.85;
    fala.pitch = 1.1;
    var voz = melhorVoz();
    if (voz) fala.voice = voz;
    window.speechSynthesis.speak(fala);
  }

  function frasePara(dados) {
    // Em letras como o C o nome já é o som ("cê"): não repete.
    var som = dados.som === dados.nome ? '' : dados.som + '. ';
    return 'A letra ' + dados.nome + '. ' + som + dados.letra + ' de ' + dados.palavra + '.';
  }

  // ------------------------------------------------------------------
  // Alfabeto na tela
  // ------------------------------------------------------------------

  function montarGrade() {
    var fragmento = document.createDocumentFragment();
    window.Alfabeto.lista.forEach(function (dados) {
      var botao = document.createElement('button');
      botao.type = 'button';
      botao.className = 'tecla';
      botao.textContent = dados.letra;
      botao.setAttribute('aria-label', 'Letra ' + dados.letra);
      botao.dataset.letra = dados.letra;
      botao.addEventListener('click', function () {
        destacar(dados.letra, true);
      });
      fragmento.appendChild(botao);
    });
    el.grade.appendChild(fragmento);
  }

  function destacar(letra, comAudio) {
    var dados = window.Alfabeto.get(letra);
    if (!dados) return;
    ultimaLetra = dados;

    el.palcoLetra.textContent = dados.letra;
    el.palcoNome.textContent = 'letra ' + dados.nome;
    el.palcoPalavra.textContent = dados.emoji + ' ' + dados.letra + ' de ' + dados.palavra;

    var teclas = el.grade.querySelectorAll('.tecla');
    for (var i = 0; i < teclas.length; i++) {
      teclas[i].classList.toggle('ativa', teclas[i].dataset.letra === dados.letra);
    }

    if (comAudio) falar(frasePara(dados));
  }

  // ------------------------------------------------------------------
  // Câmera
  // ------------------------------------------------------------------

  function contextoSeguro() {
    return window.isSecureContext ||
      location.protocol === 'https:' ||
      location.hostname === 'localhost' ||
      location.hostname === '127.0.0.1';
  }

  function abrirCamera() {
    el.modal.hidden = false;
    prepararParaNovaFoto();
    el.btnFechar.focus();

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      return semCamera('Este navegador não deixa usar a câmera aqui.');
    }
    if (!contextoSeguro()) {
      return semCamera('A câmera só funciona em páginas seguras (https).');
    }

    definirStatus('Ligando a câmera…');
    navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: { ideal: 'environment' },
        width: { ideal: 1280 },
        height: { ideal: 720 }
      },
      audio: false
    }).then(function (novoStream) {
      stream = novoStream;
      el.video.srcObject = stream;
      return el.video.play();
    }).then(function () {
      definirStatus('Encaixe a letra dentro do quadrado e tire a foto.');
      // Já vai aquecendo o leitor de letras enquanto a criança mira.
      prepararWorker().catch(function () { /* erro tratado no clique */ });
    }).catch(function (erro) {
      var mensagem = 'Não consegui abrir a câmera.';
      if (erro && (erro.name === 'NotAllowedError' || erro.name === 'SecurityError')) {
        mensagem = 'Preciso de permissão para usar a câmera. 🙏';
      } else if (erro && erro.name === 'NotFoundError') {
        mensagem = 'Não achei nenhuma câmera neste aparelho.';
      }
      semCamera(mensagem);
    });
  }

  function semCamera(mensagem) {
    definirStatus(mensagem + ' Você pode escolher uma foto no lugar.');
    el.btnTirarFoto.hidden = true;
    el.mira.hidden = true;
  }

  function fecharCamera() {
    if (stream) {
      stream.getTracks().forEach(function (track) { track.stop(); });
      stream = null;
    }
    el.video.srcObject = null;
    el.modal.hidden = true;
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    el.btnAbrirCamera.focus();
  }

  function prepararParaNovaFoto() {
    el.modalConteudo.classList.remove('mostrando-resultado');
    el.previa.hidden = true;
    el.previa.removeAttribute('src');
    el.video.hidden = false;
    el.mira.hidden = false;
    el.resultado.hidden = true;
    el.btnTirarFoto.hidden = false;
    el.btnTirarFoto.disabled = false;
    el.btnTentarDeNovo.hidden = true;
    el.btnOuvirResultado.hidden = true;
  }

  function definirStatus(texto) {
    el.status.textContent = texto;
  }

  // ------------------------------------------------------------------
  // Captura e preparo da imagem
  // ------------------------------------------------------------------

  /*
   * O vídeo aparece com `object-fit: cover`, então a mira desenhada na
   * tela precisa ser convertida para as coordenadas reais do vídeo.
   */
  function recorteDaMira(largura, altura) {
    var caixa = el.visor.getBoundingClientRect();
    var escala = Math.max(caixa.width / largura, caixa.height / altura);
    var deslocX = (caixa.width - largura * escala) / 2;
    var deslocY = (caixa.height - altura * escala) / 2;

    var ladoTela = Math.min(caixa.width, caixa.height) * LADO_RECORTE;
    var lado = ladoTela / escala;

    return {
      x: (caixa.width / 2 - ladoTela / 2 - deslocX) / escala,
      y: (caixa.height / 2 - ladoTela / 2 - deslocY) / escala,
      lado: lado
    };
  }

  function recortarQuadrado(fonte, largura, altura, area) {
    var canvas = document.createElement('canvas');
    canvas.width = TAMANHO_OCR;
    canvas.height = TAMANHO_OCR;
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, TAMANHO_OCR, TAMANHO_OCR);

    var x = area ? area.x : (largura - Math.min(largura, altura)) / 2;
    var y = area ? area.y : (altura - Math.min(largura, altura)) / 2;
    var lado = area ? area.lado : Math.min(largura, altura);

    ctx.drawImage(fonte, x, y, lado, lado, 0, 0, TAMANHO_OCR, TAMANHO_OCR);
    return canvas;
  }

  /*
   * Deixa a imagem "limpa" para o OCR: tons de cinza, binarização por
   * Otsu e letra escura sobre fundo branco.
   */
  function binarizar(origem) {
    var largura = origem.width;
    var altura = origem.height;
    var pixels = origem.getContext('2d').getImageData(0, 0, largura, altura).data;
    var total = largura * altura;

    var cinzas = new Uint8ClampedArray(total);
    var histograma = new Array(256).fill(0);
    for (var i = 0; i < total; i++) {
      var p = i * 4;
      var cinza = (pixels[p] * 0.299 + pixels[p + 1] * 0.587 + pixels[p + 2] * 0.114) | 0;
      cinzas[i] = cinza;
      histograma[cinza]++;
    }

    var limiar = otsu(histograma, total);
    // A borda da imagem é quase sempre fundo: se ela estiver escura,
    // a letra é clara e precisamos inverter.
    var inverter = mediaDaBorda(cinzas, largura, altura) < limiar;

    var escuros = new Uint8Array(total);
    for (var j = 0; j < total; j++) {
      var escuro = cinzas[j] < limiar;
      escuros[j] = (inverter ? !escuro : escuro) ? 1 : 0;
    }
    return { escuros: escuros, largura: largura, altura: altura };
  }

  /*
   * Apaga sujeirinhas (poeira, textura do papel, pedaços de outras
   * letras) mantendo só as manchas com tamanho relevante, e devolve a
   * caixa que envolve o que sobrou.
   */
  function limparRuido(mapa) {
    var largura = mapa.largura;
    var altura = mapa.altura;
    var escuros = mapa.escuros;
    var total = largura * altura;
    var rotulos = new Int32Array(total).fill(-1);
    var areas = [];
    var fila = new Int32Array(total);
    var rotulo = 0;
    var cauda = 0;

    function empilhar(indice) {
      if (escuros[indice] && rotulos[indice] === -1) {
        rotulos[indice] = rotulo;
        fila[cauda++] = indice;
      }
    }

    for (var inicio = 0; inicio < total; inicio++) {
      if (!escuros[inicio] || rotulos[inicio] !== -1) continue;
      rotulo = areas.length;
      var cabeca = 0;
      cauda = 0;
      rotulos[inicio] = rotulo;
      fila[cauda++] = inicio;
      var area = 0;

      while (cabeca < cauda) {
        var atual = fila[cabeca++];
        area++;
        var x = atual % largura;
        var y = (atual / largura) | 0;
        if (x > 0) empilhar(atual - 1);
        if (x < largura - 1) empilhar(atual + 1);
        if (y > 0) empilhar(atual - largura);
        if (y < altura - 1) empilhar(atual + largura);
      }
      areas.push(area);
    }

    if (!areas.length) return null;

    var maior = 0;
    for (var a = 0; a < areas.length; a++) {
      if (areas[a] > maior) maior = areas[a];
    }
    var minima = Math.max(6, maior * 0.03);
    var minX = largura;
    var minY = altura;
    var maxX = -1;
    var maxY = -1;
    var restantes = 0;

    for (var k = 0; k < total; k++) {
      if (!escuros[k]) continue;
      if (areas[rotulos[k]] < minima) {
        escuros[k] = 0;
        continue;
      }
      restantes++;
      var px = k % largura;
      var py = (k / largura) | 0;
      if (px < minX) minX = px;
      if (px > maxX) maxX = px;
      if (py < minY) minY = py;
      if (py > maxY) maxY = py;
    }

    // Quase nada escuro, ou escuro demais: não parece uma letra.
    var proporcao = restantes / total;
    if (maxX < 0 || proporcao < 0.004 || proporcao > 0.85) return null;

    return { minX: minX, minY: minY, maxX: maxX, maxY: maxY };
  }

  /*
   * Recorta a letra e a redesenha centralizada, sempre no mesmo tamanho:
   * assim tanto faz a criança estar perto ou longe do papel.
   */
  function prepararParaOCR(origem) {
    var mapa = binarizar(origem);
    var caixa = limparRuido(mapa);
    if (!caixa) return null;

    var largura = mapa.largura;
    var altura = mapa.altura;
    var binario = document.createElement('canvas');
    binario.width = largura;
    binario.height = altura;
    var ctxBinario = binario.getContext('2d');
    var imagem = ctxBinario.createImageData(largura, altura);
    for (var i = 0; i < largura * altura; i++) {
      var valor = mapa.escuros[i] ? 0 : 255;
      imagem.data[i * 4] = valor;
      imagem.data[i * 4 + 1] = valor;
      imagem.data[i * 4 + 2] = valor;
      imagem.data[i * 4 + 3] = 255;
    }
    ctxBinario.putImageData(imagem, 0, 0);

    var larguraCaixa = caixa.maxX - caixa.minX + 1;
    var alturaCaixa = caixa.maxY - caixa.minY + 1;
    var util = TAMANHO_OCR - MARGEM_OCR * 2;
    var escala = util / Math.max(larguraCaixa, alturaCaixa);
    var destinoLargura = Math.max(1, Math.round(larguraCaixa * escala));
    var destinoAltura = Math.max(1, Math.round(alturaCaixa * escala));

    var saida = document.createElement('canvas');
    saida.width = TAMANHO_OCR;
    saida.height = TAMANHO_OCR;
    var ctxSaida = saida.getContext('2d');
    ctxSaida.fillStyle = '#fff';
    ctxSaida.fillRect(0, 0, TAMANHO_OCR, TAMANHO_OCR);
    ctxSaida.imageSmoothingEnabled = true;
    ctxSaida.drawImage(
      binario,
      caixa.minX, caixa.minY, larguraCaixa, alturaCaixa,
      (TAMANHO_OCR - destinoLargura) / 2, (TAMANHO_OCR - destinoAltura) / 2,
      destinoLargura, destinoAltura
    );
    return saida;
  }

  function otsu(histograma, total) {
    var soma = 0;
    for (var t = 0; t < 256; t++) soma += t * histograma[t];

    var somaFundo = 0;
    var pesoFundo = 0;
    var maiorVariancia = -1;
    var limiar = 128;

    for (var i = 0; i < 256; i++) {
      pesoFundo += histograma[i];
      if (pesoFundo === 0) continue;
      var pesoFrente = total - pesoFundo;
      if (pesoFrente === 0) break;

      somaFundo += i * histograma[i];
      var mediaFundo = somaFundo / pesoFundo;
      var mediaFrente = (soma - somaFundo) / pesoFrente;
      var variancia = pesoFundo * pesoFrente * Math.pow(mediaFundo - mediaFrente, 2);

      if (variancia > maiorVariancia) {
        maiorVariancia = variancia;
        limiar = i;
      }
    }
    return limiar;
  }

  function mediaDaBorda(cinzas, largura, altura) {
    var faixa = Math.max(2, Math.round(Math.min(largura, altura) * 0.08));
    var soma = 0;
    var contagem = 0;
    for (var y = 0; y < altura; y++) {
      var naFaixaY = y < faixa || y >= altura - faixa;
      for (var x = 0; x < largura; x++) {
        if (naFaixaY || x < faixa || x >= largura - faixa) {
          soma += cinzas[y * largura + x];
          contagem++;
        }
      }
    }
    return contagem ? soma / contagem : 255;
  }

  // ------------------------------------------------------------------
  // OCR
  // ------------------------------------------------------------------

  function carregarScript(url) {
    return new Promise(function (resolve, reject) {
      var script = document.createElement('script');
      script.src = url;
      script.onload = resolve;
      script.onerror = function () { reject(new Error('Falha ao carregar ' + url)); };
      document.head.appendChild(script);
    });
  }

  function carregarTesseract() {
    if (window.Tesseract) return Promise.resolve();
    return carregarScript(VENDOR + 'tesseract.min.js').then(function () {
      if (!window.Tesseract) throw new Error('Tesseract indisponível');
    });
  }

  function prepararWorker() {
    if (worker) return Promise.resolve(worker);
    if (carregandoWorker) return carregandoWorker;

    carregandoWorker = carregarTesseract().then(function () {
      return Tesseract.createWorker('eng', 1, {
        workerPath: VENDOR + 'worker.min.js',
        // Pasta: o Tesseract escolhe sozinho o núcleo com ou sem SIMD.
        corePath: VENDOR,
        langPath: VENDOR
      });
    }).then(function (novoWorker) {
      return novoWorker.setParameters({
        // Aceita maiúscula e minúscula (livros infantis usam as duas);
        // o resultado é sempre mostrado em maiúscula.
        tessedit_char_whitelist: 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'
      }).then(function () {
        worker = novoWorker;
        return worker;
      });
    }).catch(function (erro) {
      carregandoWorker = null;
      throw erro;
    });

    return carregandoWorker;
  }

  /*
   * Uma passada de OCR num modo de segmentação. Testando o alfabeto
   * inteiro em várias fontes, o modo "palavra única" (8) acerta bem mais
   * do que o modo "caractere único" — que simplesmente devolve vazio em
   * letras como B, E e Q.
   */
  function reconhecer(canvas, modo) {
    return prepararWorker().then(function (w) {
      return w.setParameters({ tessedit_pageseg_mode: modo }).then(function () {
        return w.recognize(canvas);
      });
    }).then(function (resposta) {
      var texto = (resposta.data.text || '').toUpperCase().replace(/[^A-Z]/g, '');
      var confianca = resposta.data.confidence || 0;

      // "VV" ou "XXX" é a mesma letra repetida — continua confiável.
      // Já "EF" mistura letras diferentes: aí é melhor desconfiar.
      if (texto.length > 1) {
        var repetida = texto.split('').every(function (c) { return c === texto.charAt(0); });
        if (!repetida) confianca *= 0.7;
      }

      return { letra: texto.charAt(0) || null, confianca: confianca };
    });
  }

  /*
   * Tenta em cascata: primeiro o modo mais certeiro na imagem limpa e,
   * se o resultado vier fraco, os outros modos e a foto original.
   */
  function melhorLeitura(normalizada, original) {
    var tentativas = [];
    if (normalizada) {
      MODOS.forEach(function (modo) { tentativas.push([normalizada, modo]); });
    }
    tentativas.push([original, MODOS[0]]);

    var melhor = { letra: null, confianca: 0 };

    return tentativas.reduce(function (encadeado, tentativa) {
      return encadeado.then(function (pronto) {
        if (pronto) return true;
        return reconhecer(tentativa[0], tentativa[1]).then(function (resultado) {
          if (resultado.letra && resultado.confianca > melhor.confianca) melhor = resultado;
          return melhor.letra && melhor.confianca >= CONFIANCA_BOA;
        });
      });
    }, Promise.resolve(false)).then(function () {
      return melhor;
    });
  }

  function analisarImagem(fonte, largura, altura, area) {
    var recorte = recortarQuadrado(fonte, largura, altura, area);
    el.previa.src = recorte.toDataURL('image/png');
    el.previa.hidden = false;
    el.video.hidden = true;
    el.mira.hidden = true;

    definirStatus('Olhando a foto… 👀');

    return melhorLeitura(prepararParaOCR(recorte), recorte).then(mostrarResultado);
  }

  function mostrarResultado(resultado) {
    var dados = resultado.letra ? window.Alfabeto.get(resultado.letra) : null;

    if (!dados || resultado.confianca < CONFIANCA_MINIMA) {
      definirStatus('Não consegui ler a letra. 😕 Aproxime a câmera, deixe a letra bem no meio do quadrado e tente de novo.');
      falar('Não consegui ler a letra. Vamos tentar de novo?');
      el.btnTentarDeNovo.hidden = false;
      el.btnTirarFoto.hidden = true;
      return;
    }

    definirStatus('Essa é a letra…');
    el.resultadoLetra.textContent = dados.letra;
    el.resultadoNome.textContent = 'letra ' + dados.nome;
    el.resultadoPalavra.textContent = dados.emoji + ' ' + dados.letra + ' de ' + dados.palavra;
    el.resultado.hidden = false;
    el.modalConteudo.classList.add('mostrando-resultado');
    el.btnTentarDeNovo.hidden = false;
    el.btnOuvirResultado.hidden = false;
    el.btnTirarFoto.hidden = true;

    destacar(dados.letra, false);
    falar(frasePara(dados));
  }

  function tratarErroOCR(erro) {
    definirStatus('Não consegui carregar o leitor de letras. Recarregue a página e tente de novo.');
    el.btnTentarDeNovo.hidden = false;
    el.btnTirarFoto.hidden = true;
    el.btnTirarFoto.disabled = false;
    if (window.console) window.console.error(erro);
  }

  function tirarFoto() {
    if (!stream || !el.video.videoWidth) {
      definirStatus('A câmera ainda não está pronta. Espere um segundinho.');
      return;
    }
    el.btnTirarFoto.disabled = true;
    var largura = el.video.videoWidth;
    var altura = el.video.videoHeight;

    analisarImagem(el.video, largura, altura, recorteDaMira(largura, altura))
      .catch(tratarErroOCR);
  }

  function usarArquivo(arquivo) {
    if (!arquivo) return;
    el.modal.hidden = false;
    prepararParaNovaFoto();
    el.btnTirarFoto.hidden = true;
    definirStatus('Carregando a foto…');

    var leitor = new FileReader();
    leitor.onload = function () {
      var imagem = new Image();
      imagem.onload = function () {
        analisarImagem(imagem, imagem.width, imagem.height, null).catch(tratarErroOCR);
      };
      imagem.onerror = function () {
        definirStatus('Não consegui abrir essa imagem. Tente outra.');
      };
      imagem.src = leitor.result;
    };
    leitor.onerror = function () {
      definirStatus('Não consegui abrir essa imagem. Tente outra.');
    };
    leitor.readAsDataURL(arquivo);
  }

  // ------------------------------------------------------------------
  // Ligações
  // ------------------------------------------------------------------

  function ligarEventos() {
    el.btnAbrirCamera.addEventListener('click', abrirCamera);
    el.btnFechar.addEventListener('click', fecharCamera);
    el.btnTirarFoto.addEventListener('click', tirarFoto);

    el.btnTentarDeNovo.addEventListener('click', function () {
      if (stream) {
        prepararParaNovaFoto();
        definirStatus('Encaixe a letra dentro do quadrado e tire a foto.');
      } else {
        fecharCamera();
        abrirCamera();
      }
    });

    el.btnOuvirResultado.addEventListener('click', function () {
      if (ultimaLetra) falar(frasePara(ultimaLetra));
    });

    el.btnRepetir.addEventListener('click', function () {
      if (ultimaLetra) falar(frasePara(ultimaLetra));
    });

    el.inputArquivo.addEventListener('change', function (evento) {
      usarArquivo(evento.target.files && evento.target.files[0]);
      evento.target.value = '';
    });

    document.addEventListener('keydown', function (evento) {
      if (evento.key === 'Escape' && !el.modal.hidden) {
        fecharCamera();
        return;
      }
      if (!el.modal.hidden || evento.metaKey || evento.ctrlKey || evento.altKey) return;
      if (/^[a-zA-Z]$/.test(evento.key)) destacar(evento.key, true);
    });

    if ('speechSynthesis' in window) {
      carregarVozes();
      window.speechSynthesis.onvoiceschanged = carregarVozes;
    }
  }

  function iniciar() {
    [
      'grade', 'palcoLetra', 'palcoNome', 'palcoPalavra', 'btnRepetir',
      'btnAbrirCamera', 'inputArquivo', 'modalCamera', 'modalConteudo', 'btnFechar', 'visor',
      'video', 'mira', 'previa', 'status', 'resultado', 'resultadoLetra',
      'resultadoNome', 'resultadoPalavra', 'btnTirarFoto', 'btnOuvirResultado',
      'btnTentarDeNovo'
    ].forEach(function (id) {
      el[id] = document.getElementById(id);
    });
    el.modal = el.modalCamera;

    montarGrade();
    destacar('A', false);
    ligarEventos();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', iniciar);
  } else {
    iniciar();
  }
})();
