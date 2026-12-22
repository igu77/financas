import test from 'node:test';
import assert from 'node:assert/strict';
import { hexToHsv, hsvToHex, hueToHex, isLightColor, normalizeHexColor } from './color';

test('normalizeHexColor expands 3-digit hex, uppercases 6-digit hex, and falls back on invalid input', () => {
  assert.equal(normalizeHexColor('#f0a'), '#FF00AA');
  assert.equal(normalizeHexColor('  #10b981  '), '#10B981');
  assert.equal(normalizeHexColor('invalid'), '#FF6B35');
  assert.equal(normalizeHexColor('invalid', '#3b82f6'), '#3B82F6');
});

test('hsvToHex and hexToHsv convert primary, boundary, and vibrant brand colors accurately', () => {
  assert.equal(hsvToHex(0, 100, 100), '#FF0000');
  assert.equal(hsvToHex(120, 100, 100), '#00FF00');
  assert.equal(hsvToHex(240, 100, 100), '#0000FF');
  assert.equal(hsvToHex(0, 0, 100), '#FFFFFF');
  assert.equal(hsvToHex(0, 0, 0), '#000000');

  const samples = ['#FF6B35', '#EF4444', '#EC4899', '#8B5CF6', '#3B82F6', '#10B981', '#F59E0B'];
  for (const hex of samples) {
    const hsv = hexToHsv(hex);
    assert.equal(hsvToHex(hsv.h, hsv.s, hsv.v), hex);
  }
});

test('hueToHex returns pure saturated hues and clamps out-of-range inputs safely', () => {
  assert.equal(hueToHex(0), '#FF0000');
  assert.equal(hueToHex(180), '#00FFFF');
  assert.equal(hueToHex(360), '#FF0000');
  assert.equal(hsvToHex(999, 150, 150), '#FF0000');
  assert.equal(hsvToHex(-40, -10, -10), '#000000');
});

test('isLightColor distinguishes very light colors from dark or saturated colors', () => {
  assert.equal(isLightColor('#FFFFFF'), true);
  assert.equal(isLightColor('#FEF08A'), true);
  assert.equal(isLightColor('#000000'), false);
  assert.equal(isLightColor('#8B5CF6'), false);
  assert.equal(isLightColor('#EF4444'), false);
});
