// routes/goal.js – CO₂ daily goal
const router = require("express").Router();
const pool   = require("../db");
const authMW = require("../middleware/auth");

router.use(authMW);

// ── GET /api/goal ────────────────────────────────────────────
router.get("/", async (req, res) => {
  try {
    const [rows] = await pool.query(
      "SELECT daily_g FROM user_goals WHERE user_id = ?",
      [req.userId]
    );
    return res.json({ daily: parseFloat(rows[0]?.daily_g || 80) });
  } catch (err) {
    return res.status(500).json({ error: "Could not fetch goal" });
  }
});

// ── PUT /api/goal ────────────────────────────────────────────
router.put("/", async (req, res) => {
  const { daily } = req.body || {};
  const val = parseFloat(daily);
  if (isNaN(val) || val <= 0)
    return res.status(400).json({ error: "daily must be a positive number" });

  try {
    await pool.query(
      `INSERT INTO user_goals (user_id, daily_g) VALUES (?, ?)
       ON DUPLICATE KEY UPDATE daily_g = VALUES(daily_g)`,
      [req.userId, val]
    );
    return res.json({ daily: val });
  } catch (err) {
    console.error("PUT /goal:", err);
    return res.status(500).json({ error: "Could not save goal" });
  }
});

module.exports = router;


// ─────────────────────────────────────────────────────────────
// routes/nlog.js – Notification log (prevent duplicate alerts)
// ─────────────────────────────────────────────────────────────
const nRouter = require("express").Router();

nRouter.use(authMW);

// ── GET /api/nlog ────────────────────────────────────────────
nRouter.get("/", async (req, res) => {
  try {
    const [rows] = await pool.query(
      "SELECT flag FROM nlog WHERE user_id = ?",
      [req.userId]
    );
    const flags = {};
    rows.forEach(r => (flags[r.flag] = true));
    return res.json({ flags });
  } catch (err) {
    return res.status(500).json({ error: "Could not fetch notification log" });
  }
});

// ── POST /api/nlog ───────────────────────────────────────────
nRouter.post("/", async (req, res) => {
  const { flag } = req.body || {};
  if (!flag) return res.status(400).json({ error: "flag is required" });
  try {
    await pool.query(
      "INSERT IGNORE INTO nlog (user_id, flag) VALUES (?, ?)",
      [req.userId, flag]
    );
    return res.json({ ok: true });
  } catch (err) {
    return res.status(500).json({ error: "Could not log notification" });
  }
});

module.exports = { goalRouter: router, nlogRouter: nRouter };
