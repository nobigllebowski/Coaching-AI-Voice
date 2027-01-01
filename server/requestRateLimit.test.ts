import assert from 'node:assert/strict';
import test from 'node:test';
import { UserRateLimiter } from './requestRateLimit.ts';

test('allows requests up to the configured per-user limit', () => {
  const limiter = new UserRateLimiter(2, 60_000);
  assert.equal(limiter.check('user-a', 1_000).allowed, true);
  assert.equal(limiter.check('user-a', 1_001).allowed, true);
  assert.equal(limiter.check('user-a', 1_002).allowed, false);
});

test('isolates limits between users', () => {
  const limiter = new UserRateLimiter(1, 60_000);
  assert.equal(limiter.check('user-a', 1_000).allowed, true);
  assert.equal(limiter.check('user-b', 1_000).allowed, true);
  assert.equal(limiter.check('user-a', 1_001).allowed, false);
});

test('resets a user window after its expiry', () => {
  const limiter = new UserRateLimiter(1, 1_000);
  assert.equal(limiter.check('user-a', 1_000).allowed, true);
  const blocked = limiter.check('user-a', 1_500);
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.retryAfterSeconds, 1);
  assert.equal(limiter.check('user-a', 2_000).allowed, true);
});

test('bounds memory and fails closed when all entries are active', () => {
  const limiter = new UserRateLimiter(1, 60_000, 1);
  assert.equal(limiter.check('user-a', 1_000).allowed, true);
  assert.equal(limiter.check('user-b', 1_001).allowed, false);
  assert.equal(limiter.check('user-b', 61_000).allowed, true);
});
