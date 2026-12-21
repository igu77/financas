import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeSwipeOffset,
  detectSwipeAxis,
  resolveSwipeRelease,
  SWIPE_ACTION_THRESHOLD_PX,
  SWIPE_MAX_OFFSET_PX,
} from './swipe';

test('detectSwipeAxis stays undecided under 10px and prefers vertical when |dy| > |dx|', () => {
  assert.equal(detectSwipeAxis(5, 6), 'undecided');
  assert.equal(detectSwipeAxis(8, 12), 'vertical');
  assert.equal(detectSwipeAxis(12, 8), 'horizontal');
  assert.equal(detectSwipeAxis(-11, 11), 'horizontal');
});

test('computeSwipeOffset respects direction locks and clamps to +-96px with gentle resistance', () => {
  assert.equal(computeSwipeOffset(40, false, true), 0);
  assert.equal(computeSwipeOffset(-40, true, false), 0);
  assert.equal(computeSwipeOffset(50, true, true), 50);
  assert.equal(computeSwipeOffset(-50, true, true), -50);

  const pastRight = computeSwipeOffset(110, true, true);
  assert.ok(pastRight > SWIPE_ACTION_THRESHOLD_PX && pastRight <= SWIPE_MAX_OFFSET_PX);

  assert.equal(computeSwipeOffset(300, true, true), SWIPE_MAX_OFFSET_PX);
  assert.equal(computeSwipeOffset(-300, true, true), -SWIPE_MAX_OFFSET_PX);
});

test('resolveSwipeRelease triggers only when past +-68px threshold for enabled directions', () => {
  assert.equal(resolveSwipeRelease(67, true, true), 'none');
  assert.equal(resolveSwipeRelease(68, true, true), 'right');
  assert.equal(resolveSwipeRelease(80, false, true), 'none');
  assert.equal(resolveSwipeRelease(-67, true, true), 'none');
  assert.equal(resolveSwipeRelease(-68, true, true), 'left');
  assert.equal(resolveSwipeRelease(-80, true, false), 'none');
});
