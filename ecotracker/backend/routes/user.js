// routes/user.js – Profile, Preferences, Goal
const router = require("express").Router();
const pool   = require("../db");
const authMW = require("../middleware/auth");

// All routes require auth
router.use(authMW);

// ── GET /api/user/me ─────────────────────────────────────────
router.get("/me", async (req, res) => {
  try {
    const [users] = await pool.query(
      "SELECT id, name, email, created_at FROM users WHERE id = ?",
      [req.userId]
    );
    if (!users.length) return res.status(404).json({ error: "User not found" });

    const [prefs] = await pool.query(
      "SELECT dark, notif, location FROM user_prefs WHERE user_id = ?",
      [req.userId]
    );
    const [goals] = await pool.query(
      "SELECT daily_g FROM user_goals WHERE user_id = ?",
      [req.userId]
    );

    return res.json({
      user:  users[0],
      prefs: prefs[0] || { dark: false, notif: false, location: "" },
      goal:  { daily: parseFloat(goals[0]?.daily_g || 80) },
    });
  } catch (err) {
    console.error("GET /user/me:", err);
    return res.status(500).json({ error: "Could not fetch user data" });
  }
});

// ── PUT /api/user/profile ────────────────────────────────────
router.put("/profile", async (req, res) => {
  const { name } = req.body || {};
  if (!name?.trim()) return res.status(400).json({ error: "Name is required" });
  try {
    await pool.query("UPDATE users SET name = ? WHERE id = ?", [name.trim(), req.userId]);
    const [rows] = await pool.query(
      "SELECT id, name, email, created_at FROM users WHERE id = ?",
      [req.userId]
    );
    return res.json({ user: rows[0] });
  } catch (err) {
    console.error("PUT /user/profile:", err);
    return res.status(500).json({ error: "Could not update profile" });
  }
});

// ── PUT /api/user/prefs ──────────────────────────────────────
router.put("/prefs", async (req, res) => {
  const { dark, notif, location } = req.body || {};
  try {
    await pool.query(
      `INSERT INTO user_prefs (user_id, dark, notif, location)
       VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE dark = VALUES(dark), notif = VALUES(notif), location = VALUES(location)`,
      [req.userId, dark ? 1 : 0, notif ? 1 : 0, location || ""]
    );
    return res.json({ prefs: { dark: !!dark, notif: !!notif, location: location || "" } });
  } catch (err) {
    console.error("PUT /user/prefs:", err);
    return res.status(500).json({ error: "Could not save preferences" });
  }
});

module.exports = router;
