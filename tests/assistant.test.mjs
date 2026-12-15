import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { beijing, commands, vinCandidates, isVinCandidate, parseCommand } from '../src/utils/assistant.js';
import { createCameraFocus, createTextVerifier, frameBounds } from '../src/utils/liveVin.js';

const require = createRequire(import.meta.url);
const express = require('express');
const Excel = require('exceljs');

test('camera focus requests supported modes and keeps the capture constraints', async () => {
  const updates = [];
  const signal = new AbortController();
  const track = {
    getCapabilities: () => ({ focusMode: ['continuous', 'single-shot'] }),
    getConstraints: () => ({ facingMode: 'environment', advanced: [{ focusMode: 'manual', zoom: 1 }] }),
    async applyConstraints(value) {
      updates.push(value);
      if (updates.length === 2) throw new Error('Focus point unsupported');
      if (updates.length === 3) signal.abort();
    },
  };
  assert.equal(createCameraFocus({}), undefined);
  const focus = createCameraFocus(track);
  await focus.start();
  await focus.refocus(signal.signal);
  assert.deepEqual(updates.map(update => update.advanced.at(-1)), [
    { focusMode: 'continuous' },
    { focusMode: 'single-shot', pointsOfInterest: [{ x: 0.5, y: 0.5 }] },
    { focusMode: 'single-shot' }
  ]);
  assert(updates.every(update => update.facingMode === 'environment' && update.advanced[0].zoom === 1));
});

test('live camera crops to the visible viewfinder on both orientations', () => {
  assert.deepEqual(frameBounds(1080, 1920, 1.5), [0, 600, 1080, 720]);
  assert.deepEqual(frameBounds(1920, 1080, 1.5), [150, 0, 1620, 1080]);
});

test('live text requires consecutive identical VINs and resets on ambiguity or missing text', () => {
  const verify = createTextVerifier();
  const a = 'LSVAB4187R1234567', b = 'LSVAB4187R1234568';
  for (const frame of [[a], [b], [], [b], [a, b], [b], [a]]) assert.equal(verify(frame), '');
  assert.equal(verify([a]), a);
  assert.equal(createTextVerifier()([a]), '');
});

test('VIN supports printed labels and barcodes without truncating ambiguous text', () => {
  const vin = 'LSVAB4187R1234567';
  assert.deepEqual(vinCandidates(['VIN: lsvab4187r 1234567']), [vin]);
  assert.deepEqual(vinCandidates(['https://example.com/?vin=' + vin]), [vin]);
  for (const invalid of [vin + '8', vin.slice(1), vin.replace('1','I'), vin.replace('R','Q'), vin.replace('B','O'),
    'TREEEUSBWWEMRFATH', '12345678901234567', 'LSVAB4187R12345AB', 'http://localhost:5188/phone-check.html']) {
    assert.equal(isVinCandidate(invalid), false);
    assert.deepEqual(vinCandidates([invalid]), []);
  }
  const other = 'LSVAB4187R1234568';
  assert.deepEqual(vinCandidates([vin + ' ' + other]), [vin, other]);
  assert.deepEqual(vinCandidates([vin, vin.toLowerCase()]), [vin]);
});

test('multiple QR codes from a photographed screen are filtered by payload', async () => {
  const { readFileSync } = require('node:fs');
  const { prepareZXingModule, readBarcodes } = require('zxing-wasm/reader');
  prepareZXingModule({ overrides: { wasmBinary: readFileSync(require.resolve('zxing-wasm/reader/zxing_reader.wasm')) } });
  const width = 480, height = 720, data = new Uint8ClampedArray(width * height * 4).fill(255);
  const vin = 'LSVAB4187R1234567';
  const values = ['http://localhost:5188/phone-check.html', vin];
  values.forEach((value, index) => {
    const qr = require('qrcode').create(value).modules;
    for (let y = 0; y < qr.size * 7; y++) {
      for (let x = 0; x < qr.size * 7; x++) {
        if (!qr.get(Math.floor(y / 7), Math.floor(x / 7))) continue;
        const offset = ((80 + index * 340 + y) * width + 140 + x) * 4;
        data.fill(0, offset, offset + 3);
      }
    }
  });
  const symbols = (await readBarcodes({ data, width, height })).map(result => result.text);
  assert.deepEqual(new Set(symbols), new Set(values));
  assert.deepEqual(vinCandidates(symbols), [vin]);
});

test('practice and execution share exact command matches', () => {
  assert.equal(commands.length, 12);
  for (const c of commands) assert.equal(parseCommand(c[0]), c);
  assert.equal(parseCommand(' APP 反馈。')[0], 'App反馈');
  assert.equal(parseCommand('点击下一项时没有反应'), undefined);
  assert.equal(beijing(Date.UTC(2026,0,1,16)), '2026-01-02 00:00:00.000');
});

test('capture API validates, deduplicates, protects evidence and exports device times', async t => {
  const media = [];
  let bug;
  const conn = {
    async beginTransaction() {}, async commit() {}, async rollback() {}, release() {},
    async query(sql, args) {
      if (sql.startsWith('SELECT sc.*')) return [args[1] === 3 ? [{ id: 90, session_id: 7, vin: 'TEST', function: '车窗' }] : []];
      if (sql.startsWith('SELECT id FROM bugs')) return [bug ? [bug] : []];
      if (sql.startsWith('INSERT INTO bugs')) {
        bug = { id: 23, case_id: args[1], timestamp: args[5], description: args[3], capture_id: args[6], capture_timing: args[7] };
        return [{ insertId: 23 }];
      }
      if (sql.startsWith('INSERT INTO capture_media')) { media.push(args); return [{}]; }
      if (sql.startsWith('SELECT * FROM bugs')) return [[bug]];
      if (sql.startsWith('SELECT m.mime')) return [media.filter(row => row[3].equals(args[2])).map(row => ({ mime: row[2], content: row[4] }))];
      if (sql.startsWith('SELECT id, sort_order')) return [[]];
      throw new Error(sql);
    }
  };
  const id = require.resolve('../server/db.cjs');
  require.cache[id] = { exports: { db: conn, pool: { promise: () => ({ getConnection: async () => conn }) } } };
  const app = express();
  app.use(express.json());
  app.use('/captures', require('../server/routes/captures.cjs'));
  app.use('/export', require('../server/routes/export.cjs'));
  const server = app.listen(0, '127.0.0.1');
  t.after(() => { server.close(); delete require.cache[id]; });
  await once(server, 'listening');
  const url = 'http://127.0.0.1:' + server.address().port;
  const key = randomUUID();
  const mark = Date.UTC(2026,0,1,16);
  const meta = { id: randomUUID(), caseId: 3, sessionId: 7, vin: 'TEST', description: '响应慢',
    startTime: mark-1000, appFeedbackTime: mark, mark, files: [{kind:'photo', at:mark+600}] };
  const post = (data, bytes=[255,216,255,217]) => {
    const form = new FormData();
    form.append('meta', JSON.stringify(data));
    form.append('files', new Blob([new Uint8Array(bytes)], {type:'image/jpeg'}));
    return fetch(url + '/captures', {method:'POST', headers:{'X-Capture-Key':key}, body:form});
  };
  const invalid = await fetch(url + '/captures', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ meta: JSON.stringify(meta) }) });
  assert.equal(invalid.status, 415);
  assert.equal((await post(meta, [1,2,3])).status, 400);
  assert.equal((await post({...meta,caseId:8})).status, 409);
  assert.equal((await post(meta)).status, 200);
  assert.equal((await post(meta)).status, 200);
  assert.equal(media.length, 1);
  const get = token => fetch(url+'/captures/23/0', {headers:{'X-Capture-Key':token}});
  assert.equal((await get(randomUUID())).status, 403);
  assert.equal((await get(key)).status, 200);
  const res = await fetch(url+'/export/excel', { method:'POST', headers:{'Content-Type':'application/json'},
    body:JSON.stringify({bugs:[bug], vehicle:{vin:'TEST'}, cases:[{id:3, function:'车窗', category:'车辆服务'}],caseResults:[{}]}) });
  assert.equal(res.status, 200);
  const book = new Excel.Workbook();
  await book.xlsx.load(await res.arrayBuffer());
  const row = book.getWorksheet('取证索引').getRow(2);
  assert.equal(row.getCell(5).value, '2026-01-02 00:00:00.000');
  assert.equal(row.getCell(13).value, 600);
});
