import test from 'node:test';
import assert from 'node:assert/strict';
import skill, { topicNewsOf, isNews, isTechNews } from '../void-live-deploy/skills/news.js';

test('topicNewsOf understands common natural phrasings', () => {
  const cases = [
    ["what's the news about spacex", 'spacex'],
    ['what is the news about spacex', 'spacex'],
    ['top news about ukraine', 'ukraine'],
    ['latest headlines about climate', 'climate'],
    ['show me the latest headlines about climate', 'climate'],
    ['give me the latest news on rust', 'rust'],
    ['any news about nasa', 'nasa'],
    ['whats the latest news on rust', 'rust'],
    ['headlines about gaza', 'gaza'],
    ['today\'s top news about AI safety', 'AI safety'],
    ['breaking news about the election', 'the election'],
    ['news regarding bitcoin', 'bitcoin'],
  ];
  for (const [ask, want] of cases) {
    assert.equal(topicNewsOf(ask), want, ask);
    assert.equal(skill.match(ask.toLowerCase(), ask), true, ask + ' should match news skill');
  }
});

test('topicNewsOf keeps non-topic and section asks out', () => {
  for (const ask of ['news today', "what's in the news", 'latest headlines', 'any news', 'tech news', 'business news today', 'world news']) {
    assert.equal(topicNewsOf(ask), null, ask);
  }
  assert.equal(isNews('world news'), true);
  assert.equal(isTechNews('tech news'), true);
  assert.equal(isNews('news today'), true);
});
