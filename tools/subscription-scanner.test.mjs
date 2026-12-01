import test from 'node:test';
import assert from 'node:assert/strict';
import { subscriptionAsk } from '../void-live-deploy/skills/subscription-scanner.js';

test('subscriptionAsk: matches subscription scan asks', () => {
  assert.ok(subscriptionAsk('scan my subscriptions'));
  assert.ok(subscriptionAsk('find unused subscriptions'));
  assert.ok(subscriptionAsk('subscription scanner'));
  assert.ok(subscriptionAsk('audit my subscriptions'));
  assert.ok(subscriptionAsk('check my recurring charges'));
});

test('subscriptionAsk: links to the subscriptions tab', () => {
  const r = subscriptionAsk('scan my subscriptions');
  assert.equal(r?.href, '/budget/?tab=subscriptions');
  assert.equal(r?.label, 'Open the subscription tracker');
});

test('subscriptionAsk: rejects non-subscription asks', () => {
  assert.equal(subscriptionAsk('make a budget'), null);
  assert.equal(subscriptionAsk('expense tracker'), null);
  assert.equal(subscriptionAsk('hello world'), null);
});