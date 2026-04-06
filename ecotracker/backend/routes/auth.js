// routes/auth.js – Register / Login / Logout
const router  = require("express").Router();
const bcrypt  = require("bcrypt");
const jwt     = require("jsonwebtoken");
const crypto  = require("crypto");
const pool    = require("../db");
const authMW  = require("../middleware/auth");

const JWT_SECRET     = process.env.JWT_SECRET     || "change_me";
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || "7d";
const SALT_ROUNDS    = 12;

// ── POST /api/auth/register ──────────────────────────────────
router.post("/register", async (req, res) => {
  const { name, email, password } = req.body || {};
  if (!name?.trim() || !email?.trim() || !password)
    return res.status(400).json({ error: "name, email and password are required" });

  if (!/\S+@\S+\.\S+/.test(email))
    return res.status(400).json({ error: "Invalid email address" });

  if (password.length < 6)
    return res.status(400).json({ error: "Password must be at least 6 characters" });

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    // Check duplicate email
    const [existing] = await conn.query("SELECT id FROM users WHERE email = ?", [email.toLowerCase()]);
    if (existing.length) {
      await conn.rollback();
      return res.status(409).json({ error: "An account with that email already exists" });
    }

    const hash = await bcrypt.hash(password, SALT_ROUNDS);
    const [result] = await conn.query(
      "INSERT INTO users (name, email, password) VALUES (?, ?, ?)",
      [name.trim(), email.toLowerCase(), hash]
    );
    const userId = result.insertId;

    // Seed default prefs + goal rows
    await conn.query("INSERT INTO user_prefs (user_id) VALUES (?)", [userId]);
    await conn.query("INSERT INTO user_goals (user_id) VALUES (?)", [userId]);

    const user  = { id: userId, name: name.trim(), email: email.toLowerCase() };
    const token = jwt.sign({ id: userId }, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });

    // Store token hash in sessions
    const tokenHash  = crypto.createHash("sha256").update(token).digest("hex");
    const expiresAt  = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    await conn.query(
      "INSERT INTO sessions (user_id, token_hash, expires_at) VALUES (?, ?, ?)",
      [userId, tokenHash, expiresAt]
    );

    await conn.commit();
    return res.status(201).json({ token, user });
  } catch (err) {
    await conn.rollback();
    console.error("Register error:", err);
    return res.status(500).json({ error: "Registration failed" });
  } finally {
    conn.release();
  }
});

// ── POST /api/auth/login ─────────────────────────────────────
router.post("/login", async (req, res) => {
  const { email, password } = req.body || {};
  if (!email?.trim() || !password)
    return res.status(400).json({ error: "Email and password are required" });

  try {
    const [rows] = await pool.query("SELECT * FROM users WHERE email = ?", [email.toLowerCase()]);
    if (!rows.length) return res.status(401).json({ error: "Incorrect email or password" });

    const dbUser = rows[0];
    const match  = await bcrypt.compare(password, dbUser.password);
    if (!match)   return res.status(401).json({ error: "Incorrect email or password" });

    const user  = { id: dbUser.id, name: dbUser.name, email: dbUser.email };
    const token = jwt.sign({ id: dbUser.id }, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });

    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    await pool.query(
      "INSERT INTO sessions (user_id, token_hash, expires_at) VALUES (?, ?, ?)",
      [dbUser.id, tokenHash, expiresAt]
    );

    return res.json({ token, user });
  } catch (err) {
    console.error("Login error:", err);
    return res.status(500).json({ error: "Login failed" });
  }
});

// ── POST /api/auth/logout ────────────────────────────────────
router.post("/logout", authMW, async (req, res) => {
  const header = req.headers["authorization"] || "";
  const token  = header.startsWith("Bearer ") ? header.slice(7) : "";
  const hash   = crypto.createHash("sha256").update(token).digest("hex");
  try {
    await pool.query("DELETE FROM sessions WHERE token_hash = ?", [hash]);
    return res.json({ message: "Logged out" });
  } catch (err) {
    return res.status(500).json({ error: "Logout failed" });
  }
});

module.exports = router;
