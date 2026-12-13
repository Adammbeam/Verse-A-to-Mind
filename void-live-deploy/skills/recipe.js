/**
 * recipe skill — a recipe with ingredients and steps, from TheMealDB (no key)
 * Contract: { name, examples, nearMisses, match(lower, text), run(text, api) }
 * "recipe for pancakes", "pancake recipe", "recipes with chicken".
 */
import { bandMini } from '../lib/card-mini.js';
import { swapAsk } from './swaps.js'; // "how to make buttermilk" is a pantry swap, not a dish
import { BUILT_IN, exactly, fromMeal, scale, swapUnits, gentler, thanksLine } from '../lib/recipes.js';
import { grounded } from '../lib/ground.js';
// what "make" and "cook" take that is not food ("how do i make money", "what can i make with my time")
const NOT_FOOD = /\b(money|friends?|website|site|app|apps|game|games|video|account|living|difference|decisions?|choices?|sense|it|this|that|me|you|him|her|them|music|songs?|beats?|bots?|server|robot|mods?|slime|portal|potions?|paper|origami|time|love|plans?|lists?|calls?|payments?|changes?|progress|mistakes?|noise|space|room|tea\s+party|fire|soap|candles?)\b/i;
// the recipes page's own card (lib/recipe-card.js cardAsk): the recipe open there, a built-in one by its name or a TheMealDB one by its id,
// with the servings and the units the page shows ("recipe for pancakes, built in, 8 servings, metric")
const CARD = /^recipe for ([a-z0-9][a-z0-9 '&()-]{0,78}), (built in|themealdb (\d{1,8}))(?:, (\d{1,3}) servings)?, (metric|us units)$/i;
export function dishOf(text) {
  const t = String(text || '').trim().replace(/[?!.]+$/, '').replace(/\s+/g, ' ');
  let m = t.match(CARD);
  if (m) {
    const n = +m[4] || 0, servings = n >= 1 && n <= 200 ? n : 0, units = m[5].toLowerCase() === 'metric' ? 'metric' : 'us';
    if (m[3]) return { dish: m[1], by: 'mealdb', id: m[3], servings, units };
    if (BUILT_IN.some((r) => r.name.toLowerCase() === m[1].toLowerCase())) return { dish: m[1], by: 'built', servings, units };
    return { dish: m[1], by: 'name' }; // not one of the built-in names: the plain search for it
  }
  // "dinner", "dinner ideas", "what's for dinner", "easy dinner", "ideas for dinner": an instant dinner-ideas card with next steps
  if (/^(?:(?:easy|quick|simple|good|tonight'?s)\s+)?dinner(?:\s+(?:ideas?|recipes?|tonight|options?|suggestions?))?$/i.test(t)
    || /^(?:ideas?\s+for\s+dinner|what'?s\s+for\s+dinner|what\s+(?:should|can)\s+i\s+(?:eat|have|make|cook)\s+for\s+dinner)$/i.test(t)) {
    return { dish: 'Dinner ideas', by: 'dinner-ideas' };
  }
  // "recipe for lasagna for 6", "pancake recipe for 8 people": the dish, and the servings asked for
  const fed = t.match(/^(.+?)\s+(?:for|to\s+serve|serving|serves)\s+(\d{1,3})(?:\s+(?:people|persons|servings|portions|guests))?$/i);
  const n = fed && +fed[2] >= 1 && +fed[2] <= 200 ? +fed[2] : 0, asked = n ? fed[1] : t;
  m = asked.match(/^(?:(?:give|show|find)\s+me\s+)?(?:a\s+)?recipes?\s+(?:for|of)\s+(.{2,40})$/i) || asked.match(/^(?:a\s+)?(.{2,40}?)\s+recipes?$/i);
  if (m) return n ? { dish: m[1].replace(/^(?:a|an|some|the)\s+/i, '').trim(), by: 'name', servings: n } : { dish: m[1].replace(/^(?:a|an|some|the)\s+/i, '').trim(), by: 'name' };
  // "receta de guacamole", "recette de crêpes", "Rezept für Pfannkuchen", "ricetta della carbonara", "receita de feijoada": the same ask in
  // Spanish, French, German, Italian or Portuguese (the outcome exam's "receta de guacamole" reached another skill)
  m = asked.match(/^(?:una\s+|la\s+)?(?:recetas?\s+(?:de(?:l)?|para)|recettes?\s+(?:de\s+la|de|du|des|d['’])|rezepte?\s+(?:für|fur|von)|ricett[ae]\s+(?:della|dello|delle|degli|del|di)|receitas?\s+(?:de|da|do))\s*(.{2,40})$/i);
  if (m && !NOT_FOOD.test(m[1]) && !/\b(?:dinero|argent|geld|soldi|dinheiro|amigos|amis|freunde)\b/i.test(m[1])) return { dish: m[1].replace(/^(?:la|el|los|las|le|les|l['’]|der|die|das|il|lo|a|o|os|as)\s*/i, '').trim(), by: 'name', ...(n ? { servings: n } : {}) };
  // "how do i make guacamole", "how to cook rice", "how to bake banana bread"; not money, friends, a website…
  m = t.match(/^(?:how\s+(?:do\s+(?:i|you)|to|can\s+i|should\s+i)|best\s+way\s+to)\s+(?:make|cook|bake|prepare)\s+(?:a\s+|an\s+|some\s+|the\s+)?([a-z][a-z' -]{1,30})$/i);
  if (m && !NOT_FOOD.test(m[1])) return { dish: m[1].trim(), by: 'name' };
  m = t.match(/^(?:recipes?|what\s+can\s+i\s+(?:make|cook))\s+with\s+(.{2,30})$/i);
  if (m && !NOT_FOOD.test(m[1])) return { dish: m[1].trim(), by: 'ingredient' };
  return null;
}
/** "chicken and rice", "eggs, cheese" -> the ingredients, at most 3 (TheMealDB filters by one at a time). Pure. */
export function ingredientsOf(dish) {
  return String(dish || '').split(/\s*(?:,|&|\+|\band\b|\bor\b)\s*/i).map((x) => x.replace(/^(?:some|a|an|the|leftover)\s+/i, '').trim()).filter(Boolean).slice(0, 3);
}
/** the meals that every list holds (by idMeal), in the first list's order. Pure. */
export function mealsInAll(lists) {
  if (!lists.length) return [];
  const rest = lists.slice(1).map((l) => new Set(l.map((m) => m.idMeal)));
  return lists[0].filter((m) => rest.every((ids) => ids.has(m.idMeal)));
}

/** the page's recipe on the card, as the page shows it: scaled to its servings, in its units, with its link (recipes/index.html line()). */
async function pageRecipe(q, el, api, base, pre) {
  const { esc } = api;
  let r = pre || (q.by === 'built' ? BUILT_IN.find((x) => x.name.toLowerCase() === q.dish.toLowerCase()) : null);
  if (q.by === 'mealdb' && !pre) { const j = await fetch(base + 'lookup.php?i=' + encodeURIComponent(q.id)).then((x) => x.json()); if (!api._pageStill(el)) return 'recipe'; r = fromMeal(j && j.meals && j.meals[0]); }
  if (!r) { el.innerHTML = '<h2>' + esc(q.dish) + '</h2><p>That recipe is not in the recipe service now.</p>'; return 'none'; }
  const n = q.servings || r.servings, f = n / r.servings, line = (s) => swapUnits(scale(s, f), q.units), step = (s) => swapUnits(gentler(s), q.units);
  // TheMealDB gives no servings: its 4 is a guess, and the card says so, also when it scaled from it
  const guess = r.servingsGuessed ? (q.servings && n !== r.servings ? ' (scaled from a guessed ' + r.servings + ')' : ' (a guess)') : '';
  const sub = [n + ' ' + (r.yield || (n === 1 ? 'serving' : 'servings')) + guess, q.units === 'metric' ? 'metric' : 'US measures', r.area, r.category].filter(Boolean).join(' · ');
  el.innerHTML = '<h2>' + esc(r.name) + '</h2><div class="sub">' + esc(sub) + '</div>'
    + (r.image && /^https:\/\/www\.themealdb\.com\//.test(r.image) ? '<img alt="" src="' + esc(r.image) + '/preview">' : '')
    + '<div class="sub" style="margin-top:8px">Ingredients</div><ul>' + r.ingredients.map((x) => '<li>' + esc(line(x)) + '</li>').join('') + '</ul>'
    + '<div class="sub">Steps</div><ol>' + r.steps.slice(0, 20).map((x) => '<li style="margin:3px 0">' + esc(step(x)) + '</li>').join('') + '</ol>'
    + '<p class="thanks" style="margin-top:10px;font-style:italic;opacity:.85">' + esc(r.thanks || thanksLine(r)) + '</p>'
    + (q.by === 'mealdb' ? '<div class="src">Source: <a href="https://www.themealdb.com/meal/' + encodeURIComponent(q.id) + '" target="_blank" rel="noopener">TheMealDB</a></div>' : '');
  // the card's page link opens this same recipe at these servings and units (lib/card-frame.js pageOfCard)
  el.dataset.page = '/recipes/?' + (q.by === 'mealdb' ? 'id=' + q.id : 'q=' + encodeURIComponent(r.id.replace(/-/g, ' '))) + (n !== r.servings ? '&servings=' + n : '') + '&units=' + q.units;
  bandMini(api, el, 'pot', { dish: r.name, n: r.ingredients.length }, '3D pot on a cutting board with the recipe card for ' + r.name);
  return 'recipe';
}

const DINNER_IDEAS = [
  { name: 'Tomato pasta', note: '25 min · built-in recipe', ask: 'recipe for Tomato pasta' },
  { name: 'Chicken noodle soup', note: '60 min · built-in recipe', ask: 'recipe for Chicken noodle soup' },
  { name: 'Grilled cheese', note: '10 min · quick & built-in', ask: 'recipe for Grilled cheese' },
  { name: 'Omelette', note: '10 min · eggs & cheese', ask: 'recipe for Omelette' },
  { name: 'Chicken stir-fry', note: 'search full recipe', ask: 'recipe for stir fry' },
  { name: 'Tacos', note: 'search full recipe', ask: 'recipe for tacos' },
];

function dinnerIdeasCard(el, api) {
  const { esc } = api;
  el.innerHTML = '<h2>Dinner ideas</h2>'
    + '<div class="sub">Pick a dish for its full recipe, or tell me what is in your kitchen.</div>'
    + '<ul class="choices">'
    + DINNER_IDEAS.map((d) => '<li><a href="#" data-ask="' + esc(d.ask) + '">' + esc(d.name) + '</a> <small>· ' + esc(d.note) + '</small></li>').join('')
    + '</ul>'
    + '<div class="sub" style="margin-top:10px">Next step: '
    + '<a href="#" data-ask="what can i make with chicken and rice">cook with ingredients you have</a> · '
    + '<a href="#" data-ask="food near me">find food nearby</a></div>';
  el.dataset.page = '/recipes/';
  bandMini(api, el, 'pot', { dish: 'Dinner ideas', n: DINNER_IDEAS.length }, '3D pot on a cutting board with dinner ideas');
  if (api.say) api.say('pick a dinner idea, or tell me what ingredients you have');
  return 'recipe';
}

async function run(text, api) {
  const { showPage, esc } = api;
  const q = dishOf(text);
  if (!q) return 'none';
  if (q.by === 'dinner-ideas') {
    const el = showPage((p) => { p.innerHTML = '<h2>Dinner ideas</h2><div class="sub">…</div>'; });
    return dinnerIdeasCard(el, api);
  }
  const el = showPage((p) => { p.innerHTML = '<h2>' + esc(q.dish) + '</h2><div class="sub">…</div>'; });
  const src = (id) => '<div class="src">Source: <a href="https://www.themealdb.com/meal/' + encodeURIComponent(id || '') + '" target="_blank" rel="noopener">TheMealDB</a></div>';
  try {
    const base = 'https://www.themealdb.com/api/json/v1/1/';
    if (q.by === 'built' || q.by === 'mealdb') return await pageRecipe(q, el, api, base);
    // a dish the recipes page has built in ("recipe for pancakes"): that one, with its quantities and at the servings asked, as the page shows
    // it and with the network cut (2026-10-30: "pancake recipe" said the service did not answer when TheMealDB was down)
    const own = q.by === 'name' && exactly(q.dish);
    if (own) return await pageRecipe({ dish: own.name, by: 'built', servings: q.servings || 0, units: 'us' }, el, api, base);
    const one = (s) => s.replace(/(ies)$/i, 'y').replace(/([^s])s$/i, '$1');
    let j, only = '';
    if (q.by === 'ingredient') {
      // "what can i make with chicken and rice": one list for each ingredient, then the meals in all of them (2026-10-30: the whole
      // phrase went to the filter as one ingredient, and it found none). When none has all, the list for the first one that has meals,
      // and the card says which ingredient it is.
      const parts = ingredientsOf(q.dish);
      const lists = await Promise.all(parts.map((p) => fetch(base + 'filter.php?i=' + encodeURIComponent(p.replace(/\s+/g, '_'))).then((r) => r.json()).then((x) => (x && x.meals) || [])));
      const all = mealsInAll(lists), first = lists.findIndex((l) => l.length);
      if (!all.length && parts.length > 1 && first >= 0) only = parts[first];
      j = { meals: all.length ? all : first >= 0 && only ? lists[first] : null };
    } else {
      j = await fetch(base + 'search.php?s=' + encodeURIComponent(q.dish)).then((r) => r.json());
      if ((!j || !j.meals) && one(q.dish) !== q.dish) j = await fetch(base + 'search.php?s=' + encodeURIComponent(one(q.dish))).then((r) => r.json());
    }
    if (!api._pageStill(el)) return 'recipe';
    const meals = (j && j.meals) || [];
    if (!meals.length) { el.innerHTML = '<h2>' + esc(q.dish) + '</h2><p>I don\'t have a recipe for “' + esc(q.dish) + '” yet. I\'ve noted it, so I can learn it.</p>'; return 'none'; }
    if (q.by === 'ingredient') {
      el.innerHTML = '<h2>With ' + esc(only || q.dish) + '</h2>' + (only ? '<div class="sub">No recipe here has all of ' + esc(q.dish) + '. These have ' + esc(only) + '.</div>' : '') + '<ul class="choices">' + meals.slice(0, 8).map((m) => '<li><a href="#" data-ask="' + esc('recipe for ' + m.strMeal) + '">' + esc(m.strMeal) + '</a></li>').join('') + '</ul>' + src('');
      return 'recipe';
    }
    // the first meal as the recipes page shows it: scaled to the servings asked, in US measures, and its page link opens this same recipe
    // (2026-10-30: "recipe for lasagna for 6" showed the meal unscaled, and its page link opened an empty /recipes/)
    // a meal whose name is not the dish asked for is refused, not shown as if it were (Adam's incident card, 2026-10-30: a question for
    // one dish got another dish's card): the nearest meals are offered as choices, and the page reports the miss
    const m = meals.find((x) => grounded(q.dish, x.strMeal || '').found.length > 0);
    if (!m) {
      el.innerHTML = '<h2>' + esc(q.dish) + '</h2><p>I don\'t have a recipe for “' + esc(q.dish) + '” yet. I\'ve noted it, so I can learn it.</p>'
        + '<div class="sub">These are other dishes, not ' + esc(q.dish) + ':</div><ul class="choices">' + meals.slice(0, 4).map((x) => '<li><a href="#" data-ask="' + esc('recipe for ' + x.strMeal) + '">' + esc(x.strMeal) + '</a></li>').join('') + '</ul>' + src('');
      if (api.say) api.say('no recipe for ' + q.dish + ' yet');
      return 'none';
    }
    return await pageRecipe({ dish: m.strMeal, by: 'mealdb', id: m.idMeal, servings: q.servings || 0, units: 'us' }, el, api, base, fromMeal(m));
  } catch (_) {
    if (!api._pageStill(el)) return 'none';
    el.innerHTML = '<h2>' + esc(q.dish) + '</h2><p>The recipe service didn\'t answer just now. Ask again in a moment.</p>';
    return 'none';
  }
}
export default {
  name: 'recipe',
  refuseUngrounded: true, // lib/ground.js judgeCard: a recipe card about another dish is refused, not shown
  examples: ['recipe for pancakes', 'lasagna recipe', 'recipes with chicken', 'how do i make guacamole', 'best way to make pasta carbonara'],
  nearMisses: ['recipe for disaster meaning', 'what is a recipe', 'who invented pizza', 'how do i make money', 'how to make friends'],
  // a question about recipes ("what is a recipe") is not a request for one
  match(lower, text) {
    const q = dishOf(text);
    if (!q || swapAsk(text) || /\bdisaster\b|\bsuccess\b/i.test(text)) return false;
    if (q.by === 'dinner-ideas') return true;
    return !/^(?:what(?!\s+can\s+i\s+(?:make|cook)\s+with\b)|who|why|when|where|is|are|define|meaning)\b/i.test(String(text).trim());
  },
  run
};
