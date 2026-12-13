import test from 'node:test';
import assert from 'node:assert/strict';
import { matchesAgeBand, matchesBadgeFilter, parseAgeRange } from './shop-filters.ts';

test('parseAgeRange handles ranges, single ages, plus ages, and non-numeric labels', () => {
  assert.deepEqual(parseAgeRange('4–10 tuổi'), [4, 10]);
  assert.deepEqual(parseAgeRange('6-9 tuổi'), [6, 9]);
  assert.deepEqual(parseAgeRange('8+ tuổi'), [8, 99]);
  assert.deepEqual(parseAgeRange('5 tuổi'), [5, 5]);
  assert.equal(parseAgeRange('Gia đình'), null);
  assert.equal(parseAgeRange(''), null);
});

test('4–10 tuổi kits match 4–6, 6–9, and 9–12 age bands', () => {
  assert.equal(matchesAgeBand('4–10 tuổi', 'all'), true);
  assert.equal(matchesAgeBand('4–10 tuổi', '4-6'), true);
  assert.equal(matchesAgeBand('4–10 tuổi', '6-9'), true);
  assert.equal(matchesAgeBand('4–10 tuổi', '9-12'), true);
  assert.equal(matchesAgeBand('3–5 tuổi', '6-9'), false);
  assert.equal(matchesAgeBand('10–12 tuổi', '6-9'), false);
  assert.equal(matchesAgeBand('Gia đình', '6-9'), false);
});

test('sale filter matches discounted products even when their badge is hot, new, or null', () => {
  assert.equal(matchesBadgeFilter({ badge: 'hot', price: 99000, old: 135000 }, 'sale'), true);
  assert.equal(matchesBadgeFilter({ badge: null, price: 99000, old: 130000 }, 'sale'), true);
  assert.equal(matchesBadgeFilter({ badge: 'new', price: 115000, old: 145000 }, 'sale'), true);
  assert.equal(matchesBadgeFilter({ badge: 'sale', price: 100000, old: null }, 'sale'), true);
  assert.equal(matchesBadgeFilter({ badge: null, price: 105000, old: null }, 'sale'), false);
  assert.equal(matchesBadgeFilter({ badge: 'hot', price: 99000, old: 135000 }, 'hot'), true);
  assert.equal(matchesBadgeFilter({ badge: 'hot', price: 99000, old: 135000 }, 'new'), false);
});
