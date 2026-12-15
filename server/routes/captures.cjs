const express = require('express');
const multer = require('multer');
const crypto = require('crypto');
const { pool, db } = require('../db.cjs');
const { getBeijingTime } = require('../utils.cjs');

const router = express.Router();
const hash = value => crypto.createHash('sha256').update(value).digest();
const upload = multer({ limits: {
    files: 5, fileSize: 6 * 1024 * 1024, fields: 1, fieldSize: 32768
} }).array('files', 5);

function validMedia(file, kind) {
    const b = file.buffer;
    if (kind === 'photo') return file.mimetype === 'image/jpeg' && b[0] === 255 && b[1] === 216 && b[2] === 255;
    if (kind !== 'audio' || b.length < 12) return false;
    switch (file.mimetype) {
        case 'audio/webm': return b.readUInt32BE() === 0x1a45dfa3;
        case 'audio/mp4': return b.toString('ascii', 4, 8) === 'ftyp';
        case 'audio/ogg': return b.toString('ascii', 0, 4) === 'OggS';
        default: return false;
    }
}

const isTime = ms => Number.isSafeInteger(ms) && ms >= 946684800000 && ms < 4102444800000;
const isUuid = id => typeof id === 'string' && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(id);

router.post('/', (req, res, next) => {
    if (!req.is('multipart/form-data')) return res.sendStatus(415);
    upload(req, res, error => error ? res.status(400).json({ error: '附件数量或大小超限' }) : next());
}, async (req, res) => {
    let m;
    try { m = JSON.parse(req.body.meta); } catch { return res.sendStatus(400); }
    const key = req.get('X-Capture-Key');
    if (!isUuid(key) || !isUuid(m?.id) || !Number.isSafeInteger(m.caseId) ||
        !(Number.isSafeInteger(m.sessionId) || isUuid(m.clientSessionId)) ||
        typeof m.description !== 'string' || !m.description.trim() || m.description.length > 4000 ||
        !isTime(m.mark) || ![m.startTime, m.carExecTime, m.appFeedbackTime].every(t => t == null || isTime(t)) ||
        !Array.isArray(m.files) || !Array.isArray(req.files) || m.files.length !== req.files.length ||
        m.files.some((f, i) => !isTime(f?.at) || !validMedia(req.files[i], f.kind) ||
            (f.kind === 'audio' && !isTime(f.end))) ||
        m.files.filter(f => f.kind === 'audio').length > 1 || m.files.filter(f => f.kind === 'photo').length > 4) {
        return res.status(400).json({ error: '记录格式或附件无效' });
    }
    const timing = {
        mark: m.mark, received: Date.now(), startTime: m.startTime, carExecTime: m.carExecTime,
        appFeedbackTime: m.appFeedbackTime,
        files: m.files.map(({ kind, at, end, imported }) => ({ kind, at, end: kind === 'audio' ? end : undefined, imported: !!imported }))
    };
    let conn;
    try {
        conn = await pool.promise().getConnection();
        await conn.beginTransaction();
        const [cases] = await conn.query(
            'SELECT sc.*, s.vin FROM test_sessions s JOIN session_cases sc ON sc.session_id=s.id ' +
            'WHERE s.is_deleted=0 AND ' + (m.sessionId ? 's.id=?' : 's.client_session_id=?') +
            ' AND sc.original_case_id=? FOR UPDATE', [m.sessionId || m.clientSessionId, m.caseId]);
        const c = cases[0];
        if (!c || c.vin !== m.vin) {
            await conn.rollback();
            return res.status(409).json({ error: '等待原测试同步，或 VIN、用例与快照不匹配' });
        }
        const [prior] = await conn.query('SELECT id FROM bugs WHERE capture_id=?', [m.id]);
        if (!prior.length) {
            const duration = m.appFeedbackTime && m.startTime ? ((m.appFeedbackTime - m.startTime) / 1000).toFixed(2) + 's' : 'N/A';
            const [result] = await conn.query(
                'INSERT INTO bugs (session_id,case_id,session_case_id,description,app_duration,timestamp,capture_id,capture_timing) VALUES (?,?,?,?,?,?,?,?)',
                [c.session_id, m.caseId, c.id, m.description.trim(), duration, getBeijingTime(m.mark), m.id, JSON.stringify(timing)]);
            for (const [slot, file] of req.files.entries()) {
                await conn.query('INSERT INTO capture_media (bug_id,slot,mime,key_hash,content) VALUES (?,?,?,?,?)',
                    [result.insertId, slot, file.mimetype, hash(key), file.buffer]);
            }
        }
        const [rows] = await conn.query('SELECT * FROM bugs WHERE capture_id=? AND session_case_id=?', [m.id, c.id]);
        if (!rows.length) {
            await conn.rollback();
            return res.sendStatus(409);
        }
        await conn.commit();
        res.json({ ...rows[0], media: [], function: c.function, category: c.category, function_category: c.function_category,
            expected: c.expected, session_vin: c.vin });
    } catch (err) {
        if (conn) await conn.rollback();
        console.error('Capture failed', err.code);
        res.status(500).json({ error: '取证保存失败，请重试' });
    } finally { conn?.release(); }
});

router.get('/:bug/:slot', async (req, res) => {
    const key = req.get('X-Capture-Key');
    if (!key) return res.sendStatus(403);
    const review = process.env.CAPTURE_REVIEW_KEY;
    const allowed = review && crypto.timingSafeEqual(hash(review), hash(key));
    try {
        const [rows] = await db.query(
            'SELECT m.mime, m.content FROM capture_media m JOIN bugs b ON b.id=m.bug_id JOIN test_sessions s ON s.id=b.session_id ' +
            'WHERE s.is_deleted=0 AND m.bug_id=? AND m.slot=? AND (m.key_hash=? OR ?=1)',
            [req.params.bug, req.params.slot, hash(key), allowed ? 1 : 0]);
        if (!rows.length) return res.sendStatus(403);
        res.set({ 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' }).type(rows[0].mime).send(rows[0].content);
    } catch { res.sendStatus(500); }
});

module.exports = router;
