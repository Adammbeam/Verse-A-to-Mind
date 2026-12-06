import test from 'node:test';
import assert from 'node:assert/strict';
import skill, { isNews, topicNewsOf, sectionNewsOf, isTechNews } from '../void-live-deploy/skills/news.js';

test('isNews matches common general headline phrasings', () => {
  const yes = [
    "what's the latest news",
    'what is the latest news',
    'news headlines',
    'world news headlines',
    'us news',
    'uk news',
    'top news stories',
    'what is going on in the world',
    "what's going on in the world",
    'latest world news',
    'current news',
    'breaking news',
    "today's world news headlines",
    'today world news',
    'top world news',
    'latest us news',
    'current headlines',
  ];
  for (const ask of yes) {
    assert.equal(isNews(ask), true, ask + ' should be general news');
    assert.equal(skill.match(ask.toLowerCase(), ask), true, ask + ' should match news skill');
    assert.equal(topicNewsOf(ask), null, ask + ' should not become a topic query');
    assert.equal(sectionNewsOf(ask), null, ask + ' should not become a section query');
  }
});

test('news phrasing broadening keeps specific routes intact', () => {
  assert.equal(isTechNews('tech news'), true);
  assert.equal(sectionNewsOf('business news'), 'business');
  assert.equal(sectionNewsOf('science news today'), 'science');
  assert.equal(topicNewsOf('news about spacex'), 'spacex');
  assert.equal(skill.match('tech news', 'tech news'), true);
  assert.equal(skill.match('news about spacex', 'news about spacex'), true);
  assert.equal(isNews('tech news'), false);
  assert.equal(isNews('business news'), false);
  assert.equal(isNews('news about spacex'), false);
});
