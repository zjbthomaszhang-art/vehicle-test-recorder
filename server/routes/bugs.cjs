const express = require('express');
const { db } = require('../db.cjs');
const { getBeijingTime } = require('../utils.cjs');

const router = express.Router();

// Fetch bugs with optional filters
router.get('/', async (req, res) => {
    const { session_id, case_id } = req.query;
    let query = `
        SELECT b.*, 
               COALESCE(sc.category, c.category) as category,
               COALESCE(sc.function_category, c.function_category, sc.category, c.category) as function_category,
               COALESCE(sc.\`function\`, c.\`function\`) as \`function\`,
               COALESCE(sc.expected, c.expected) as expected,
               ts.vin as session_vin,
               ts.vehicle_model as session_vehicle_model,
               ts.model_year as session_model_year
        FROM bugs b
        LEFT JOIN session_cases sc ON b.session_case_id = sc.id
        LEFT JOIN cases c ON b.case_id = c.id
        JOIN test_sessions ts ON b.session_id = ts.id
        WHERE ts.is_deleted = 0
    `;
    const params = [];

    if (session_id) {
        query += " AND b.session_id = ?";
        params.push(session_id);
    }
    if (case_id) {
        query += " AND b.case_id = ?";
        params.push(case_id);
    }

    try {
        const [rows] = params.length > 0 ? await db.query(query, params) : await db.query(query);
        // Parse media JSON for each bug
        const result = rows.map(b => {
            let desc = b.description || '';
            if (desc.includes(' | ACTIVE_CASE: ')) {
                desc = desc.split(' | ACTIVE_CASE: ')[0];
            }
            return {
                ...b,
                description: desc,
                media: (() => {
                    if (!b.media) return [];
                    try { const m = JSON.parse(b.media); return Array.isArray(m) ? m : []; }
                    catch { return []; }
                })()
            };
        });
        res.json(result);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Create a bug
router.post('/', async (req, res) => {
    console.log('POST /bugs received:', req.body);
    let { session_id, case_id, session_case_id, description, app_duration, media } = req.body;
    if (!session_id || !case_id) return res.status(400).json({ error: 'session_id and case_id are required' });

    // WORKAROUND: If frontend sends a snapshot ID (e.g. > 1000) as case_id due to cache/old code
    if (!session_case_id && case_id > 1000) {
        try {
            const [sc] = await db.query('SELECT original_case_id FROM session_cases WHERE id = ?', [case_id]);
            if (sc && sc.length > 0) {
                session_case_id = case_id;
                case_id = sc[0].original_case_id;
            }
        } catch (e) {
            console.error("Error fixing bug payload:", e);
        }
    }

    // Serialize media array to JSON string for storage
    const mediaJson = media && Array.isArray(media) ? JSON.stringify(media) : null;

    const query = `
        INSERT INTO bugs (session_id, case_id, session_case_id, description, app_duration, timestamp, media)
        VALUES (?, ?, ?, ?, ?, ?, ?)
    `;

    try {
        const [result] = await db.query(query, [session_id, case_id, session_case_id || null, description || '', app_duration || '', getBeijingTime(), mediaJson]);
        res.json({ message: 'Bug created successfully', id: result.insertId });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Update a bug (PDCA workflow or manual edit)
router.put('/:id', async (req, res) => {
    const { id } = req.params;
    const { status, assignee, root_cause, action_notes, description, media } = req.body;
    
    try {
        const updates = [];
        const params = [];
        
        if (status !== undefined) { updates.push('status = ?'); params.push(status); }
        if (assignee !== undefined) { updates.push('assignee = ?'); params.push(assignee); }
        if (root_cause !== undefined) { updates.push('root_cause = ?'); params.push(root_cause); }
        if (action_notes !== undefined) { updates.push('action_notes = ?'); params.push(action_notes); }
        if (description !== undefined) { updates.push('description = ?'); params.push(description); }
        if (media !== undefined) { 
            updates.push('media = ?'); 
            params.push(Array.isArray(media) ? JSON.stringify(media) : null); 
        }
        
        if (updates.length === 0) return res.status(400).json({ error: 'No fields to update' });
        
        params.push(id);
        const query = `UPDATE bugs SET ${updates.join(', ')} WHERE id = ?`;
        
        const [result] = await db.query(query, params);
        if (result.affectedRows === 0) {
            return res.status(404).json({ error: 'Bug not found' });
        }
        res.json({ message: 'Bug updated successfully' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Delete a bug
router.delete('/:id', async (req, res) => {
    const { id } = req.params;
    try {
        const [result] = await db.query('DELETE FROM bugs WHERE id = ?', [id]);
        if (result.affectedRows === 0) {
            return res.status(404).json({ error: 'Bug not found' });
        }
        res.json({ message: 'Bug deleted successfully' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;
