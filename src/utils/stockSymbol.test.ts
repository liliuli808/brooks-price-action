import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isValidInterval,
  mapEastMoneyToSymbol,
  normalizeStockSymbol,
} from './stockSymbol';

test('normalizeStockSymbol handles A-share, HK, US codes and rejects unsafe strings', () => {
  assert.equal(normalizeStockSymbol('600519'), '600519.SS');
  assert.equal(normalizeStockSymbol('sh600519'), '600519.SS');
  assert.equal(normalizeStockSymbol('002134'), '002134.SZ');
  assert.equal(normalizeStockSymbol('sz300750'), '300750.SZ');
  assert.equal(normalizeStockSymbol('00700'), '0700.HK');
  assert.equal(normalizeStockSymbol('nvda'), 'NVDA');
  assert.equal(normalizeStockSymbol('BRK-B'), 'BRK-B');

  // Reject injection or malformed inputs
  assert.equal(normalizeStockSymbol(''), null);
  assert.equal(normalizeStockSymbol('AAPL;rm -rf /'), null);
  assert.equal(normalizeStockSymbol('https://evil.com'), null);
});

test('mapEastMoneyToSymbol converts EastMoney suggest items into Yahoo tickers', () => {
  const sh = mapEastMoneyToSymbol({
    Code: '600519',
    Name: '贵州茅台',
    MktNum: '1',
    SecurityTypeName: '沪A',
  });
  assert.deepEqual(sh, {
    symbol: '600519.SS',
    name: '贵州茅台',
    market: '沪A',
    exchange: '上交所',
  });

  const sz = mapEastMoneyToSymbol({
    Code: '002134',
    Name: '天津普林',
    MktNum: '0',
    SecurityTypeName: '深A',
  });
  assert.equal(sz?.symbol, '002134.SZ');

  const hk = mapEastMoneyToSymbol({
    Code: '00700',
    Name: '腾讯控股',
    MktNum: '116',
    SecurityTypeName: '港股',
  });
  assert.equal(hk?.symbol, '0700.HK');

  const us = mapEastMoneyToSymbol({
    Code: 'NVDA',
    Name: '英伟达',
    MktNum: '105',
    SecurityTypeName: '美股',
  });
  assert.equal(us?.symbol, 'NVDA');
});

test('isValidInterval strictly allowlists supported K-line intervals', () => {
  assert.equal(isValidInterval('15m'), true);
  assert.equal(isValidInterval('60m'), true);
  assert.equal(isValidInterval('1d'), true);
  assert.equal(isValidInterval('1wk'), true);
  assert.equal(isValidInterval('1s'), false);
  assert.equal(isValidInterval('1d&evil=1'), false);
});
