const fs = require("fs");
const path = require("path");
const Database = require("better-sqlite3");

const dataDir = path.join(__dirname, "..", "data");
fs.mkdirSync(dataDir, { recursive: true });
const db = new Database(path.join(dataDir, "library.db"));
db.pragma("foreign_keys = ON");

db.exec(`
  CREATE TABLE IF NOT EXISTS books (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    author TEXT NOT NULL,
    isbn TEXT DEFAULT '',
    category TEXT DEFAULT 'General',
    total_copies INTEGER NOT NULL CHECK(total_copies >= 1),
    available_copies INTEGER NOT NULL CHECK(available_copies >= 0),
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS members (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT UNIQUE DEFAULT '',
    phone TEXT DEFAULT '',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS loans (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    book_id INTEGER NOT NULL REFERENCES books(id),
    member_id INTEGER NOT NULL REFERENCES members(id),
    issued_at TEXT DEFAULT CURRENT_TIMESTAMP,
    due_date TEXT NOT NULL,
    returned_at TEXT,
    status TEXT NOT NULL DEFAULT 'Issued' CHECK(status IN ('Issued','Returned'))
  );
`);

const count = db.prepare("SELECT COUNT(*) AS count FROM books").get().count;
if (count === 0) {
  const addBook = db.prepare("INSERT INTO books (title, author, isbn, category, total_copies, available_copies) VALUES (?, ?, ?, ?, ?, ?)");
  const addMember = db.prepare("INSERT INTO members (name, email, phone) VALUES (?, ?, ?)");
  const seed = db.transaction(() => {
    addBook.run("The Alchemist", "Paulo Coelho", "9780061122415", "Fiction", 4, 4);
    addBook.run("Clean Code", "Robert C. Martin", "9780132350884", "Technology", 3, 3);
    addBook.run("Atomic Habits", "James Clear", "9780735211292", "Self Help", 2, 2);
    addMember.run("Ayesha Rahman", "ayesha@example.com", "01700000001");
    addMember.run("Samiul Islam", "samiul@example.com", "01700000002");
  });
  seed();
}
module.exports = db;
