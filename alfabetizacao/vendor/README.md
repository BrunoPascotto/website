# vendor/ — Tesseract.js embarcado

Estes arquivos são cópias exatas dos pacotes publicados no npm. Estão aqui
para o app **funcionar sem internet e sem depender de CDN de terceiros**.
Nada foi editado.

| Arquivo | Origem (npm) | Tamanho |
| --- | --- | --- |
| `tesseract.min.js` | `tesseract.js@5.1.1` → `dist/` | 66 KB |
| `worker.min.js` | `tesseract.js@5.1.1` → `dist/` | 121 KB |
| `tesseract-core-simd-lstm.wasm.js` | `tesseract.js-core@5.1.1` | 3,8 MB |
| `tesseract-core-lstm.wasm.js` | `tesseract.js-core@5.1.1` | 3,8 MB |
| `eng.traineddata.gz` | `@tesseract.js-data/eng` → `4.0.0_best_int/` | 2,9 MB |

Os dois núcleos são necessários: o Tesseract escolhe sozinho entre eles
conforme o aparelho tenha ou não suporte a SIMD (aparelhos e navegadores
mais antigos usam o `tesseract-core-lstm.wasm.js`).

O modelo `4.0.0_best_int` é o mesmo que o CDN do Tesseract.js entrega por
padrão. Medindo o alfabeto inteiro em cinco fontes, ele empata com o modelo
grande de 11 MB (125/130 acertos), então não vale a pena carregar o maior.

O navegador baixa esses arquivos uma vez e guarda em cache; o modelo de
idioma ainda é guardado pelo Tesseract.js em IndexedDB.

## Para atualizar

```bash
npm install tesseract.js@<versão> @tesseract.js-data/eng
cp node_modules/tesseract.js/dist/{tesseract.min.js,worker.min.js} alfabetizacao/vendor/
cp node_modules/tesseract.js-core/tesseract-core{-simd,}-lstm.wasm.js alfabetizacao/vendor/
cp node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz alfabetizacao/vendor/
```

Depois confira se o app continua lendo letras — a versão do
`tesseract.js-core` precisa combinar com a do `tesseract.js`.

## Licenças

- Tesseract.js e Tesseract.js-core: Apache-2.0 (`LICENSE-tesseract.js.txt`,
  `LICENSE-tesseract.js-core.txt`)
- Modelo de idioma (tessdata): Apache-2.0, do projeto Tesseract OCR
