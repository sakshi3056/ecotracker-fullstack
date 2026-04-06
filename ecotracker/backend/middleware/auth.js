// middleware/auth.js – JWT authentication guard
const jwt  = require("jsonwebtoken");
const pool = require("../db");
const crypto = require("crypto");

const JWT_SECRET = process.env.JWT_SECRET || "change_me";

module.exports = async function authMiddleware(req, res, next) {
  const header = req.headers["authorization"] || "";
  const token  = header.startsWith("Bearer ") ? header.slice(7) : null;

  if (!token) return res.status(401).json({ error: "No token provided" });

  try {
    // Verify signature + expiry
    const payload = jwt.verify(token, JWT_SECRET);

    // Check token is not revoked (exists in sessions table)
    const hash = crypto.createHash("sha256").update(token).digest("hex");
    const [rows] = await pool.query(
      "SELECT user_id FROM sessions WHERE token_hash = ? AND expires_at > NOW()",
      [hash]
    );
    if (!rows.length) return res.status(401).json({ error: "Session expired or revoked" });

    req.userId = payload.id;
    next();
  } catch (err) {
    return res.status(401).json({ error: "Invalid or expired token" });
  }
};
