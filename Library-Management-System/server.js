const express = require("express");
const path = require("path");
const db = require("./src/database");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

function asyncRoute(handler) {
  return (req, res, next) => {
    try { handler(req, res, next); } catch (error) { next(error); }
  };
}

app.get("/api/dashboard", asyncRoute((req, res) => {
  const totalBooks = db.prepare("SELECT COUNT(*) AS count FROM books").get().count;
  const totalMembers = db.prepare("SELECT COUNT(*) AS count FROM members").get().count;
  const activeLoans = db.prepare("SELECT COUNT(*) AS count FROM loans WHERE status = 'Issued'").get().count;
  const overdue = db.prepare("SELECT COUNT(*) AS count FROM loans WHERE status = 'Issued' AND due_date < date('now')").get().count;
  res.json({ totalBooks, totalMembers, activeLoans, overdue });
}));

app.get("/api/books", asyncRoute((req, res) => {
  const q = `%${String(req.query.q || "").trim()}%`;
  const books = db.prepare(`
    SELECT b.*, (b.total_copies - b.available_copies) AS borrowed_copies
    FROM books b
    WHERE b.title LIKE ? OR b.author LIKE ? OR b.isbn LIKE ? OR b.category LIKE ?
    ORDER BY b.created_at DESC
  `).all(q, q, q, q);
  res.json(books);
}));

app.post("/api/books", asyncRoute((req, res) => {
  const { title, author, isbn = "", category = "General", total_copies = 1 } = req.body;
  const copies = Number(total_copies);
  if (!title?.trim() || !author?.trim() || !Number.isInteger(copies) || copies < 1) {
    return res.status(400).json({ error: "Enter a title, author and a valid copy count." });
  }
  const result = db.prepare(`
    INSERT INTO books (title, author, isbn, category, total_copies, available_copies)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(title.trim(), author.trim(), isbn.trim(), category.trim(), copies, copies);
  res.status(201).json(db.prepare("SELECT * FROM books WHERE id = ?").get(result.lastInsertRowid));
}));

app.put("/api/books/:id", asyncRoute((req, res) => {
  const book = db.prepare("SELECT * FROM books WHERE id = ?").get(req.params.id);
  if (!book) return res.status(404).json({ error: "Book not found." });
  const { title, author, isbn = "", category = "General", total_copies } = req.body;
  const copies = Number(total_copies);
  const borrowed = book.total_copies - book.available_copies;
  if (!title?.trim() || !author?.trim() || !Number.isInteger(copies) || copies < borrowed || copies < 1) {
    return res.status(400).json({ error: `Copy count must be at least ${borrowed} (currently borrowed).` });
  }
  db.prepare(`
    UPDATE books SET title=?, author=?, isbn=?, category=?, total_copies=?, available_copies=? WHERE id=?
  `).run(title.trim(), author.trim(), isbn.trim(), category.trim(), copies, copies - borrowed, book.id);
  res.json(db.prepare("SELECT * FROM books WHERE id = ?").get(book.id));
}));

app.delete("/api/books/:id", asyncRoute((req, res) => {
  const active = db.prepare("SELECT COUNT(*) AS count FROM loans WHERE book_id = ? AND status = 'Issued'").get(req.params.id).count;
  if (active) return res.status(409).json({ error: "Return this book before deleting it." });
  const result = db.prepare("DELETE FROM books WHERE id = ?").run(req.params.id);
  if (!result.changes) return res.status(404).json({ error: "Book not found." });
  res.json({ message: "Book deleted." });
}));

app.get("/api/members", asyncRoute((req, res) => {
  const q = `%${String(req.query.q || "").trim()}%`;
  res.json(db.prepare("SELECT * FROM members WHERE name LIKE ? OR email LIKE ? ORDER BY created_at DESC").all(q, q));
}));

app.post("/api/members", asyncRoute((req, res) => {
  const { name, email = "", phone = "" } = req.body;
  if (!name?.trim()) return res.status(400).json({ error: "Member name is required." });
  try {
    const result = db.prepare("INSERT INTO members (name, email, phone) VALUES (?, ?, ?)")
      .run(name.trim(), email.trim(), phone.trim());
    res.status(201).json(db.prepare("SELECT * FROM members WHERE id = ?").get(result.lastInsertRowid));
  } catch (error) {
    if (error.code === "SQLITE_CONSTRAINT_UNIQUE") return res.status(409).json({ error: "This email is already registered." });
    throw error;
  }
}));

app.delete("/api/members/:id", asyncRoute((req, res) => {
  const active = db.prepare("SELECT COUNT(*) AS count FROM loans WHERE member_id = ? AND status = 'Issued'").get(req.params.id).count;
  if (active) return res.status(409).json({ error: "This member has an active borrowed book." });
  const result = db.prepare("DELETE FROM members WHERE id = ?").run(req.params.id);
  if (!result.changes) return res.status(404).json({ error: "Member not found." });
  res.json({ message: "Member deleted." });
}));

app.get("/api/loans", asyncRoute((req, res) => {
  res.json(db.prepare(`
    SELECT l.*, b.title AS book_title, m.name AS member_name
    FROM loans l JOIN books b ON b.id=l.book_id JOIN members m ON m.id=l.member_id
    ORDER BY CASE WHEN l.status='Issued' THEN 0 ELSE 1 END, l.issued_at DESC
  `).all());
}));

app.post("/api/loans", asyncRoute((req, res) => {
  const { book_id, member_id, due_date } = req.body;
  if (!book_id || !member_id || !due_date) return res.status(400).json({ error: "Choose a book, member and due date." });
  const book = db.prepare("SELECT * FROM books WHERE id = ?").get(book_id);
  const member = db.prepare("SELECT * FROM members WHERE id = ?").get(member_id);
  if (!book || !member) return res.status(404).json({ error: "Book or member not found." });
  if (book.available_copies < 1) return res.status(409).json({ error: "No available copies of this book." });
  if (!/^\d{4}-\d{2}-\d{2}$/.test(due_date) || due_date < new Date().toISOString().slice(0, 10)) {
    return res.status(400).json({ error: "Due date must be today or later." });
  }
  const createLoan = db.transaction(() => {
    const result = db.prepare("INSERT INTO loans (book_id, member_id, due_date) VALUES (?, ?, ?)").run(book.id, member.id, due_date);
    db.prepare("UPDATE books SET available_copies = available_copies - 1 WHERE id = ?").run(book.id);
    return result.lastInsertRowid;
  });
  const id = createLoan();
  res.status(201).json(db.prepare("SELECT * FROM loans WHERE id = ?").get(id));
}));

app.post("/api/loans/:id/return", asyncRoute((req, res) => {
  const loan = db.prepare("SELECT * FROM loans WHERE id = ?").get(req.params.id);
  if (!loan) return res.status(404).json({ error: "Loan not found." });
  if (loan.status === "Returned") return res.status(409).json({ error: "This book has already been returned." });
  const returnLoan = db.transaction(() => {
    db.prepare("UPDATE loans SET status='Returned', returned_at=CURRENT_TIMESTAMP WHERE id=?").run(loan.id);
    db.prepare("UPDATE books SET available_copies = available_copies + 1 WHERE id=?").run(loan.book_id);
  });
  returnLoan();
  res.json({ message: "Book returned successfully." });
}));

app.get("*", (req, res) => res.sendFile(path.join(__dirname, "public", "index.html")));

app.use((error, req, res, next) => {
  console.error(error);
  res.status(500).json({ error: "Something went wrong on the server." });
});

app.listen(PORT, () => console.log(`Library Management System running at http://localhost:${PORT}`));
