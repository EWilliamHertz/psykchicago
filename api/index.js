import express from 'express';
import cors from 'cors';
import pkg from 'pg';
import dotenv from 'dotenv';

dotenv.config();
const { Pool } = pkg;
const app = express();

app.use(cors());
app.use(express.json());

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false }
});

const requireAuth = (req, res, next) => {
  const pwd = req.headers['x-admin-password'];
  if (pwd === process.env.ADMIN_PASSWORD) {
    next();
  } else {
    res.status(401).json({ error: 'Unauthorized' });
  }
};

app.post('/api/verify-password', (req, res) => {
  if (req.body.password === process.env.ADMIN_PASSWORD) {
    res.json({ success: true });
  } else {
    res.status(401).json({ error: 'Invalid password' });
  }
});

// Get all games
app.get('/api/games', async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM games ORDER BY date DESC, created_at DESC');
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Add a new game
app.post('/api/games', requireAuth, async (req, res) => {
  const { date, players, winner } = req.body;
  try {
    const result = await pool.query(
      'INSERT INTO games (date, players, winner) VALUES ($1, $2, $3) RETURNING *',
      [date, players, winner]
    );
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Update a game
app.put('/api/games/:id', requireAuth, async (req, res) => {
  const { date, players, winner } = req.body;
  try {
    const result = await pool.query(
      'UPDATE games SET date = $1, players = $2, winner = $3 WHERE id = $4 RETURNING *',
      [date, players, winner, req.params.id]
    );
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Delete a game
app.delete('/api/games/:id', requireAuth, async (req, res) => {
  try {
    await pool.query('DELETE FROM games WHERE id = $1', [req.params.id]);
    res.json({ message: "Game deleted" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get roster
app.get('/api/roster', async (req, res) => {
  try {
    const result = await pool.query('SELECT name FROM roster ORDER BY name ASC');
    res.json(result.rows.map(r => r.name));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Add to roster
app.post('/api/roster', requireAuth, async (req, res) => {
  const { name } = req.body;
  try {
    await pool.query('INSERT INTO roster (name) VALUES ($1) ON CONFLICT DO NOTHING', [name]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

if (process.env.NODE_ENV !== 'production') {
  const PORT = process.env.PORT || 3000;
  app.listen(PORT, () => {
    console.log(`Secure DB Server running on port ${PORT}`);
  });
}

export default app;