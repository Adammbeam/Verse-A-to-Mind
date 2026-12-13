import { catIntentOf } from '../lib/cat-intent.js';

export default {
  name: 'cat-translator',
  examples: ['cat translator', 'translate my cat meowing', 'what is my cat saying', 'cat meow translator', 'talk to my cat'],
  nearMisses: ['what is cat in German', 'translate hello to Spanish', 'draw a cat', 'buy cheapest'],
  match(lower, text) { return catIntentOf(text || lower); },
  run(text, api) {
    const { showPage, esc } = api;
    showPage(el => {
      el.innerHTML = `<h2>Cat Translator</h2><p><a href="/cat/">Open Cat Translator</a></p>`;
    });
    return 'cat-translator';
  }
};
