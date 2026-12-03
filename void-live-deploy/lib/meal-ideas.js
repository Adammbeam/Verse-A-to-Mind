/**
 * Meal asks ("what should I eat for dinner", "dinner ideas").
 * These used to match a one-line whisper on the home page. The line faded after a few seconds,
 * the stage stayed empty, and nothing was sent to the answer engine.
 * A match is a few dishes to cook, each opening its recipe, plus the recipes page.
 * Not this: calorie targets, diets, "what should I wear", a named restaurant, or a typo the answer engine already takes.
 */

const MEAL = 'dinner|lunch|breakfast|brunch|supper';
const WHEN = 'tonight|today|right now';

const clean = (text) => String(text || '').trim().toLowerCase().replace(/['\u2019]/g, "'").replace(/[?!.]+$/g, '').replace(/\s+/g, ' ');

/** 'dinner' | 'lunch' | 'breakfast' | 'any' from the words, once the ask is known to be about a meal. Pure. */
export function mealOf(text) {
  const t = clean(text);
  if (/\blunch\b/.test(t)) return 'lunch';
  if (/\b(?:breakfast|brunch)\b/.test(t)) return 'breakfast';
  if (/\b(?:dinner|supper|tonight)\b/.test(t)) return 'dinner';
  return 'any';
}

const ASK = new RegExp(
  '^(?:'
  + `what should i (?:eat|have|make|cook)(?: for (?:${MEAL}))?(?: ${WHEN})?`
  + `|what to (?:eat|have|make|cook)(?: for (?:${MEAL}))?(?: ${WHEN})?`
  + `|what(?:'s| is) for (?:${MEAL}|tonight)(?: tonight| today)?`
  + `|(?:${MEAL}|meal|food) ideas`
  + `|ideas for (?:${MEAL}|a meal|food|tonight)`
  + ')$'
);

/** { meal } when this ask wants meal ideas, or null. Pure. */
export function mealAsk(text) {
  const t = clean(text);
  if (!t || t.length > 80) return null;
  if (/\b(?:calories|calorie|protein|tdee|bmr|diet|keto|vegan|weight)\b/.test(t)) return null;
  if (!ASK.test(t)) return null;
  return { meal: mealOf(t) };
}

// Dishes the recipes page can open by name (lib/recipes.js BUILT_IN), so a tap still works with the network cut.
const DISHES = {
  dinner: [['Tomato pasta', 'tomato pasta'], ['Chicken noodle soup', 'chicken noodle soup'], ['Grilled cheese', 'grilled cheese'], ['Omelette', 'omelette']],
  lunch: [['Grilled cheese', 'grilled cheese'], ['Tomato pasta', 'tomato pasta'], ['Chicken noodle soup', 'chicken noodle soup'], ['Omelette', 'omelette']],
  breakfast: [['Pancakes', 'pancakes'], ['Omelette', 'omelette'], ['Oatmeal', 'oatmeal'], ['Banana bread', 'banana bread']],
  any: [['Tomato pasta', 'tomato pasta'], ['Grilled cheese', 'grilled cheese'], ['Pancakes', 'pancakes'], ['Chicken noodle soup', 'chicken noodle soup']],
};

/** [{ name, ask, href }] for one meal. Pure. */
export function ideasFor(meal) {
  const rows = DISHES[meal] || DISHES.any;
  return rows.map(([name, q]) => ({ name, ask: 'recipe for ' + q, href: '/recipes/?q=' + encodeURIComponent(q) }));
}

const TITLES = { dinner: 'Dinner ideas', lunch: 'Lunch ideas', breakfast: 'Breakfast ideas', any: 'Something to eat' };

/** the card: a few dishes, each with its recipe, and the recipes page. esc escapes every value. Pure. */
export function mealCard(esc, hit) {
  const meal = hit && DISHES[hit.meal] ? hit.meal : 'any';
  const ideas = ideasFor(meal);
  const items = ideas.map((x) => '<li><a href="#" data-ask="' + esc(x.ask) + '">' + esc(x.name) + '</a></li>').join('');
  return '<h2>' + esc(TITLES[meal]) + '</h2>'
    + '<p>A few meals to cook. Open one for the recipe, or browse every recipe.</p>'
    + '<ul class="choices">' + items + '</ul>'
    + '<p><a href="/recipes/">All recipes</a></p>';
}

/** A skill that returned 'none' and drew no card did not answer. The ask goes on to the answer path. Pure. */
export function skillKept(src, showed) {
  return !(src === 'none' && !showed);
}
