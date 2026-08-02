# Que letra é essa? 🔤

Aplicativo web de apoio à alfabetização. A criança toca numa letra para ouvir
o nome e o som dela e, **quando não souber que letra é aquela, abre a câmera,
aponta para a letra e tira uma foto: o app reconhece e fala qual é.**

## Como usar

Abra `index.html` num servidor web e acesse pelo celular ou pelo computador.
Localmente:

```bash
python3 -m http.server 8000
# depois acesse http://localhost:8000/alfabetizacao/
```

A câmera só funciona em **https** ou em `localhost` — é uma exigência dos
navegadores. Em páginas sem câmera disponível, o app oferece a opção
"Escolher uma foto".

## Como funciona

| Parte | Tecnologia |
| --- | --- |
| Câmera | `navigator.mediaDevices.getUserMedia` |
| Reconhecimento da letra | [Tesseract.js](https://tesseract.projectnaptha.com/) (OCR no próprio navegador, embarcado em `vendor/`) |
| Voz | `SpeechSynthesis` em pt-BR |

Nenhuma foto sai do aparelho e **nada é buscado na internet**: o Tesseract.js
está embarcado em `vendor/` (11 MB no total — veja
[vendor/README.md](vendor/README.md)) e o reconhecimento acontece todo no
navegador. Depois de aberto uma vez, o app funciona offline.

### O caminho da foto até o áudio

1. **Recorte da mira** — só o quadrado tracejado é usado. Como o vídeo aparece
   com `object-fit: cover`, a área da mira é convertida para as coordenadas
   reais do vídeo antes do recorte.
2. **Binarização (Otsu)** — a imagem vira preto e branco. Se a borda do
   recorte estiver escura, a imagem é invertida: assim funciona tanto com
   letra escura no papel branco quanto com letra clara em fundo escuro.
3. **Limpeza de ruído** — manchas com menos de 3% do tamanho da maior mancha
   (poeira, textura do papel, pedaço de outra letra) são apagadas.
4. **Normalização** — a letra é recortada na sua caixa e redesenhada
   centralizada, sempre no mesmo tamanho. Com isso tanto faz a criança estar
   perto ou longe do papel.
5. **OCR em cascata** — o Tesseract é chamado no modo "palavra única" (PSM 8);
   se a confiança vier baixa, tenta os modos 13 e 6 e, por último, a foto
   original sem tratamento. Fica com o melhor resultado.
6. **Voz** — a letra é anunciada com nome, som e uma palavra-exemplo
   ("A letra bê. Bê. B de Bola.").

### Por que PSM 8 e não "caractere único"

O modo aparentemente óbvio (PSM 10, *single char*) devolve **vazio** para
várias letras — B, E e Q entre elas — em qualquer tamanho. Medindo o alfabeto
inteiro em cinco fontes, o modo "palavra única" acertou 121/130 e a cascata
completa 125/130. Quando o Tesseract devolve letras diferentes numa mesma
leitura (o `Z` serifado costuma virar `"VA"`), a confiança é reduzida e o app
prefere dizer *"não consegui ler"* a arriscar uma letra errada — num app de
alfabetização, errar a resposta é pior do que pedir outra foto.

## Arquivos

- `index.html` — estrutura da página
- `style.css` — visual
- `letras.js` — nome, som e palavra-exemplo de cada letra
- `app.js` — câmera, tratamento da imagem, OCR e voz
- `vendor/` — Tesseract.js e o modelo de idioma, copiados do npm
