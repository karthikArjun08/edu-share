// Minimal prototype server for EduShare
const express = require('express');
const cors = require('cors');
const multer = require('multer');
const Database = require('better-sqlite3');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const fs = require('fs');
const path = require('path');

const app = express();
app.use(cors());
app.use(express.json());

const JWT_SECRET = process.env.JWT_SECRET || 'dev_secret_change_me';
const UPLOAD_DIR = path.join(__dirname, 'uploads');
if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR);

// Multer config
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOAD_DIR),
  filename: (req, file, cb) => {
    const unique = Date.now() + '-' + Math.round(Math.random()*1e9);
    cb(null, unique + '-' + file.originalname.replace(/\s+/g,'_'));
  }
});
const upload = multer({ storage, limits: { fileSize: 200 * 1024 * 1024 } });

// DB
const dbFile = path.join(__dirname, 'db.sqlite');
const db = new Database(dbFile);
db.pragma('journal_mode = WAL');

// Users table
db.prepare(`CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT,
  email TEXT UNIQUE,
  password_hash TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
)`).run();

// Files table
db.prepare(`CREATE TABLE IF NOT EXISTS files (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_id INTEGER,
  title TEXT,
  description TEXT,
  subject TEXT,
  chapter TEXT,
  file_type TEXT,
  filename TEXT,
  originalname TEXT,
  mimetype TEXT,
  size INTEGER,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(owner_id) REFERENCES users(id)
)`).run();

// Helper: create JWT token
function generateToken(user) {
  return jwt.sign({ id: user.id, email: user.email }, JWT_SECRET, { expiresIn: '7d' });
}

// Helper: protect routes
function authMiddleware(req,res,next){
  const auth = req.headers.authorization;
  if (!auth) return res.status(401).json({ error:'Missing authorization' });
  const token = auth.split(' ')[1];
  try {
    const data = jwt.verify(token, JWT_SECRET);
    req.user = data;
    next();
  } catch(e) { res.status(401).json({ error:'Invalid token' }); }
}

// Test route
app.get('/', (req,res) => res.json({ ok: true }));

// Signup
app.post('/api/auth/signup', (req,res) => {
  const { name, email, password } = req.body;
  if (!email || !password) return res.status(400).json({ error: 'Email & password required' });

  const hash = bcrypt.hashSync(password, 10);
  try {
    const info = db.prepare('INSERT INTO users (name,email,password_hash) VALUES (?,?,?)')
                   .run(name||null, email, hash);

    const user = { id: info.lastInsertRowid, email };
    const token = generateToken(user);

    res.json({ token, user });
  } catch(e) {
    res.status(400).json({ error: 'Email already in use' });
  }
});

// Login
app.post('/api/auth/login', (req,res) => {
  const { email, password } = req.body;
  const row = db.prepare('SELECT * FROM users WHERE email = ?').get(email);

  if (!row) return res.status(400).json({ error: 'Invalid credentials' });
  if (!bcrypt.compareSync(password, row.password_hash))
      return res.status(400).json({ error: 'Invalid credentials' });

  const token = generateToken({ id: row.id, email: row.email });

  res.json({ token, user: { id: row.id, email: row.email, name: row.name } });
});

// Upload file
app.post('/api/files', authMiddleware, upload.single('file'), (req,res) => {
  const { title, description, subject, chapter, file_type } = req.body;

  if (!title || !subject || !file_type) {
    if (req.file) fs.unlinkSync(req.file.path);
    return res.status(400).json({ error: 'title, subject and file_type required' });
  }

  if (!req.file) return res.status(400).json({ error: 'No file uploaded' });

  const stmt = db.prepare(`INSERT INTO files 
    (owner_id, title, description, subject, chapter, file_type, filename, originalname, mimetype, size)
    VALUES (?,?,?,?,?,?,?,?,?,?)`);

  const info = stmt.run(
    req.user.id,
    title,
    description||'',
    subject,
    chapter||'',
    file_type,
    req.file.filename,
    req.file.originalname,
    req.file.mimetype,
    req.file.size
  );

  const fileRow = db.prepare(
    'SELECT f.*, u.name as owner_name FROM files f LEFT JOIN users u ON u.id = f.owner_id WHERE f.id = ?'
  ).get(info.lastInsertRowid);

  res.json({ success: true, file: fileRow });
});

// List files
app.get('/api/files', (req,res) => {
  const { q, subject, chapter } = req.query;

  let sql = 'SELECT f.*, u.name as owner_name FROM files f LEFT JOIN users u ON u.id = f.owner_id WHERE 1=1';
  const params = [];

  if (subject) { sql += ' AND subject = ?'; params.push(subject); }
  if (chapter) { sql += ' AND chapter = ?'; params.push(chapter); }
  if (q) { sql += ' AND (title LIKE ? OR description LIKE ?)'; params.push(`%${q}%`, `%${q}%`); }

  sql += ' ORDER BY created_at DESC LIMIT 200';

  const rows = db.prepare(sql).all(...params);
  res.json({ files: rows });
});

// Serve uploaded files
app.use('/uploads', express.static(UPLOAD_DIR));

const PORT = 4000;
app.listen(PORT, () => console.log('Server listening on', PORT));
