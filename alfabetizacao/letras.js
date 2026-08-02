/* global window */
/*
 * Dados de cada letra do alfabeto: nome falado em português,
 * som (fonema) e uma palavra-exemplo com emoji.
 */
(function () {
  'use strict';

  var LETRAS = [
    { letra: 'A', nome: 'á', som: 'aaa', palavra: 'Abelha', emoji: '🐝' },
    { letra: 'B', nome: 'bê', som: 'bê', palavra: 'Bola', emoji: '⚽' },
    { letra: 'C', nome: 'cê', som: 'cê', palavra: 'Casa', emoji: '🏠' },
    { letra: 'D', nome: 'dê', som: 'dê', palavra: 'Dado', emoji: '🎲' },
    { letra: 'E', nome: 'é', som: 'eee', palavra: 'Elefante', emoji: '🐘' },
    { letra: 'F', nome: 'éfe', som: 'fff', palavra: 'Flor', emoji: '🌸' },
    { letra: 'G', nome: 'gê', som: 'gê', palavra: 'Gato', emoji: '🐱' },
    { letra: 'H', nome: 'agá', som: 'agá', palavra: 'Hipopótamo', emoji: '🦛' },
    { letra: 'I', nome: 'i', som: 'iii', palavra: 'Igreja', emoji: '⛪' },
    { letra: 'J', nome: 'jota', som: 'jjj', palavra: 'Jacaré', emoji: '🐊' },
    { letra: 'K', nome: 'cá', som: 'cá', palavra: 'Kiwi', emoji: '🥝' },
    { letra: 'L', nome: 'éle', som: 'lll', palavra: 'Leão', emoji: '🦁' },
    { letra: 'M', nome: 'ême', som: 'mmm', palavra: 'Macaco', emoji: '🐵' },
    { letra: 'N', nome: 'êne', som: 'nnn', palavra: 'Navio', emoji: '🚢' },
    { letra: 'O', nome: 'ó', som: 'ooo', palavra: 'Ovo', emoji: '🥚' },
    { letra: 'P', nome: 'pê', som: 'pê', palavra: 'Pato', emoji: '🦆' },
    { letra: 'Q', nome: 'quê', som: 'quê', palavra: 'Queijo', emoji: '🧀' },
    { letra: 'R', nome: 'érre', som: 'rrr', palavra: 'Rato', emoji: '🐭' },
    { letra: 'S', nome: 'ésse', som: 'sss', palavra: 'Sapo', emoji: '🐸' },
    { letra: 'T', nome: 'tê', som: 'tê', palavra: 'Tartaruga', emoji: '🐢' },
    { letra: 'U', nome: 'u', som: 'uuu', palavra: 'Uva', emoji: '🍇' },
    { letra: 'V', nome: 'vê', som: 'vvv', palavra: 'Vaca', emoji: '🐮' },
    { letra: 'W', nome: 'dáblio', som: 'dáblio', palavra: 'Waffle', emoji: '🧇' },
    { letra: 'X', nome: 'xis', som: 'xxx', palavra: 'Xícara', emoji: '☕' },
    { letra: 'Y', nome: 'ípsilon', som: 'ípsilon', palavra: 'Iogurte', emoji: '🥛' },
    { letra: 'Z', nome: 'zê', som: 'zzz', palavra: 'Zebra', emoji: '🦓' }
  ];

  var porLetra = {};
  LETRAS.forEach(function (item) {
    porLetra[item.letra] = item;
  });

  window.Alfabeto = {
    lista: LETRAS,
    get: function (letra) {
      return porLetra[String(letra || '').toUpperCase()] || null;
    }
  };
})();
