import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampNumber,
  computeButtonX,
  computeVerticalBounds,
  ratioToY,
  resolveSnapSide,
  yToRatio,
} from './floatingButton';

test('clampNumber restricts values within [min, max] and handles invalid inputs', () => {
  assert.equal(clampNumber(50, 0, 100), 50);
  assert.equal(clampNumber(-20, 0, 100), 0);
  assert.equal(clampNumber(150, 0, 100), 100);
  assert.equal(clampNumber(Number.NaN, 10, 90), 10);
  assert.equal(clampNumber(50, 100, 20), 50);
});

test('computeVerticalBounds computes mobile/desktop safe zones and prevents inverted bounds', () => {
  const mobile = computeVerticalBounds(844, 52, 72, 104);
  assert.deepEqual(mobile, { minY: 72, maxY: 688 });

  const desktop = computeVerticalBounds(900, 52, 72, 32);
  assert.deepEqual(desktop, { minY: 72, maxY: 816 });

  const tinyViewport = computeVerticalBounds(120, 52, 72, 104);
  assert.equal(tinyViewport.minY, 72);
  assert.equal(tinyViewport.maxY, 72);
});

test('yToRatio and ratioToY roundtrip cleanly and clamp out-of-range values', () => {
  const minY = 72;
  const maxY = 688;

  assert.equal(yToRatio(72, minY, maxY), 0);
  assert.equal(yToRatio(688, minY, maxY), 1);
  assert.equal(yToRatio(0, minY, maxY), 0);
  assert.equal(yToRatio(999, minY, maxY), 1);

  const mid = ratioToY(0.66, minY, maxY);
  assert.ok(Math.abs(yToRatio(mid, minY, maxY) - 0.66) < 1e-6);

  assert.equal(ratioToY(-0.5, minY, maxY), minY);
  assert.equal(ratioToY(1.8, minY, maxY), maxY);
  assert.equal(yToRatio(72, 72, 72), 0.5);
});

test('resolveSnapSide snaps magnetically to the nearest horizontal edge', () => {
  assert.equal(resolveSnapSide(100, 390), 'left');
  assert.equal(resolveSnapSide(194, 390), 'left');
  assert.equal(resolveSnapSide(195, 390), 'right');
  assert.equal(resolveSnapSide(320, 390), 'right');
  assert.equal(resolveSnapSide(400, 1440), 'left');
  assert.equal(resolveSnapSide(1100, 1440), 'right');
});

test('computeButtonX calculates expanded edge margin and 46% tucked docked offset', () => {
  // Expanded (12px margin)
  assert.equal(computeButtonX('left', false, 390, 52, 12), 12);
  assert.equal(computeButtonX('right', false, 390, 52, 12), 326);

  // Docked (46% outside edge)
  assert.equal(computeButtonX('left', true, 390, 52, 12), -24);
  assert.equal(computeButtonX('right', true, 390, 52, 12), 362);
});
