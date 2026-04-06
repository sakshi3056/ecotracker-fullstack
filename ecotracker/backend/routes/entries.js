// routes/entries.js – CO₂ tracking entries CRUD
const router = require("express").Router();
const pool   = require("../db");
const authMW = require("../middleware/auth");

router.use(authMW);

// ── GET /api/entries ─────────────────────────────────────────
// Returns all entries (with their apps) for the logged-in user
router.get("/", async (req, res) => {
  try {
    const [entries] = await pool.query(
      `SELECT id, date, raw_date AS rawDate, total_co2g AS totalCO2g, created_at
       FROM entries WHERE user_id = ? ORDER BY raw_date DESC, created_at DESC`,
      [req.userId]
    );

    if (!entries.length) return res.json({ entries: [] });

    const entryIds = entries.map(e => e.id);
    const [apps] = await pool.query(
      `SELECT entry_id, app_id AS id, app_name AS name, app_icon AS icon, hours, co2g
       FROM entry_apps WHERE entry_id IN (?)`,
      [entryIds]
    );

    // Group apps by entry_id
    const appsMap = {};
    apps.forEach(a => {
      if (!appsMap[a.entry_id]) appsMap[a.entry_id] = [];
      appsMap[a.entry_id].push({
        id:   a.id,
        name: a.name,
        icon: a.icon,
        hours: parseFloat(a.hours),
        co2g: parseFloat(a.co2g),
      });
    });

    const result = entries.map(e => ({
      id:         e.id,
      date:       e.date,
      rawDate:    e.rawDate,
      totalCO2g:  parseFloat(e.totalCO2g),
      apps:       appsMap[e.id] || [],
      created_at: e.created_at,
    }));

    return res.json({ entries: result });
  } catch (err) {
    console.error("GET /entries:", err);
    return res.status(500).json({ error: "Could not load entries" });
  }
});

// ── POST /api/entries ────────────────────────────────────────
// Create a new entry
router.post("/", async (req, res) => {
  const { date, rawDate, totalCO2g, apps } = req.body || {};

  if (!date || !totalCO2g || !Array.isArray(apps) || !apps.length)
    return res.status(400).json({ error: "date, totalCO2g and apps[] are required" });

  // Derive rawDate from the locale string if not provided
  const raw = rawDate
    ? new Date(rawDate).toISOString().slice(0, 10)
    : new Date().toISOString().slice(0, 10);

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [result] = await conn.query(
      "INSERT INTO entries (user_id, date, raw_date, total_co2g) VALUES (?, ?, ?, ?)",
      [req.userId, date, raw, totalCO2g]
    );
    const entryId = result.insertId;

    // Bulk insert apps
    const appsRows = apps.map(a => [
      entryId,
      a.id   || a.app_id   || "",
      a.name || a.app_name || "",
      a.icon || "",
      parseFloat(a.hours) || 0,
      parseFloat(a.co2g)  || 0,
    ]);
    await conn.query(
      "INSERT INTO entry_apps (entry_id, app_id, app_name, app_icon, hours, co2g) VALUES ?",
      [appsRows]
    );

    await conn.commit();

    return res.status(201).json({
      entry: {
        id:        entryId,
        date,
        rawDate:   raw,
        totalCO2g: parseFloat(totalCO2g),
        apps,
      },
    });
  } catch (err) {
    await conn.rollback();
    console.error("POST /entries:", err);
    return res.status(500).json({ error: "Could not save entry" });
  } finally {
    conn.release();
  }
});

// ── DELETE /api/entries/:id ──────────────────────────────────
router.delete("/:id", async (req, res) => {
  const { id } = req.params;
  try {
    const [rows] = await pool.query(
      "SELECT id FROM entries WHERE id = ? AND user_id = ?",
      [id, req.userId]
    );
    if (!rows.length) return res.status(404).json({ error: "Entry not found" });

    // entry_apps deleted via CASCADE
    await pool.query("DELETE FROM entries WHERE id = ?", [id]);
    return res.json({ message: "Deleted" });
  } catch (err) {
    console.error("DELETE /entries/:id:", err);
    return res.status(500).json({ error: "Could not delete entry" });
  }
});

module.exports = router;
