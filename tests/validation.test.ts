import { describe, expect, it } from 'vitest';
import {
  normalizeDomain,
  normalizeNpmName,
  normalizePyPiName,
  normalizeTld,
} from '../src/core/validation.js';

describe('normalizeDomain', () => {
  it.each([
    ['  EXAMPLE.CO.UK.  ', 'example.co.uk'],
    ['bücher.de', 'xn--bcher-kva.de'],
    ['EXAMPLE。COM。', 'example.com'],
    ['example.unlistedtld', 'example.unlistedtld'],
    [`${'a'.repeat(63)}.com`, `${'a'.repeat(63)}.com`],
  ])('normalizes %s to %s', (input, expected) => {
    expect(normalizeDomain(input)).toBe(expected);
  });

  it.each([
    '',
    'https://example.com',
    'example.com/path',
    'example.com:443',
    'example.com?query=1',
    'exam\tple.com',
    '%65xample.com',
    'person@example.com',
    '127.0.0.1',
    '[2001:db8::1]',
    'co.uk',
    'com',
    'www.example.com',
    'tenant.github.io',
    'example..com',
    'example.com..',
    '-example.com',
    'example-.com',
    'example_name.com',
    `${'a'.repeat(64)}.com`,
    `${'a'.repeat(63)}.${'b'.repeat(63)}.${'c'.repeat(63)}.${'d'.repeat(62)}`,
  ])('rejects %j without guessing a parent domain', (input) => {
    expect(normalizeDomain(input)).toBeNull();
  });
});

describe('normalizeTld', () => {
  it.each([
    [' .ORG ', 'org'],
    ['.CO.UK', 'co.uk'],
    ['.рф', 'xn--p1ai'],
    ['unlistedtld', 'unlistedtld'],
  ])('normalizes %s to %s', (input, expected) => {
    expect(normalizeTld(input)).toBe(expected);
  });

  it.each(['.', '..org', 'org..', 'example.com', 'org/path', '123', 'co..uk'])('rejects %j', (input) => {
    expect(normalizeTld(input)).toBeNull();
  });
});

describe('normalizeNpmName', () => {
  it.each([
    [' lodash ', 'lodash'],
    ['@scope/package', '@scope/package'],
      ['Legacy_Name', 'legacy_name'],
      [' MotionLoom ', 'motionloom'],
      [' @Scope/Package ', '@scope/package'],
    ['events', 'events'],
  ])('normalizes %s to %s', (input, expected) => {
    expect(normalizeNpmName(input)).toBe(expected);
  });

  it.each([
    '',
    'lodash@4.17.21',
    '@scope/package@latest',
    '@scope',
    'scope/package',
    '@scope/package/other',
    '@scope/..',
    '@../package',
    'lodash?x=1',
    '@scope%2fpackage',
    '.hidden',
    '_hidden',
    '-hidden',
    'node_modules',
    'favicon.ico',
    'name with spaces',
  ])('rejects %j', (input) => {
    expect(normalizeNpmName(input)).toBeNull();
  });
});

describe('normalizePyPiName', () => {
  it.each([
    [' Friendly_Bard ', 'friendly-bard'],
    ['Friendly.__--Bard', 'friendly-bard'],
    ['A', 'a'],
    ['42', '42'],
  ])('normalizes %s to %s', (input, expected) => {
    expect(normalizePyPiName(input)).toBe(expected);
  });

  it.each(['', '_friendly', 'friendly-', 'name with spaces', 'päkage', 'requests==2.0', 'requests[security]'])('rejects %j', (input) => {
    expect(normalizePyPiName(input)).toBeNull();
  });
});
