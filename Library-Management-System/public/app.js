const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];
const state = { books: [], members: [], loans: [] };

async function api(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: { "Content-Type": "application/json", ...(options.headers || {}) }
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Request failed.");
  return data;
}
function escapeHtml(value = "") {
  return String(value).replace(/[&<>"']/g, (char) => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[char]));
}
function toast(message) {
  const el = $("#toast"); el.textContent = message; el.classList.add("show");
  clearTimeout(toast.timer); toast.timer = setTimeout(() => el.classList.remove("show"), 2600);
}
function showError(id, message = "") { $(id).textContent = message; }
function empty(message) { return `<div class="empty">${escapeHtml(message)}</div>`; }
function dateOnly(value) { return value ? new Date(value + "T00:00:00").toLocaleDateString() : "—"; }

async function refreshAll() {
  const [dashboard, books, members, loans] = await Promise.all([
    api("/api/dashboard"), api("/api/books"), api("/api/members"), api("/api/loans")
  ]);
  Object.assign(state, { books, members, loans });
  $("#stat-books").textContent = dashboard.totalBooks;
  $("#stat-members").textContent = dashboard.totalMembers;
  $("#stat-loans").textContent = dashboard.activeLoans;
  $("#stat-overdue").textContent = dashboard.overdue;
  renderBooks(); renderMembers(); renderLoans(); renderRecent();
}
function renderBooks() {
  const q = ($("#book-search")?.value || "").toLowerCase();
  const rows = state.books.filter(b => [b.title,b.author,b.isbn,b.category].some(v => String(v).toLowerCase().includes(q)));
  $("#books-table").innerHTML = rows.length ? `<table><thead><tr><th>BOOK</th><th>ISBN</th><th>CATEGORY</th><th>AVAILABLE</th><th>TOTAL</th><th>ACTIONS</th></tr></thead><tbody>${rows.map(b => `
    <tr><td><span class="book-cell">${escapeHtml(b.title)}</span><span class="sub-cell">${escapeHtml(b.author)}</span></td>
    <td>${escapeHtml(b.isbn || "—")}</td><td>${escapeHtml(b.category)}</td>
    <td><span class="pill ${b.available_copies === 0 ? "overdue" : ""}">${b.available_copies} available</span></td>
    <td>${b.total_copies}</td><td><button class="action-btn" data-edit-book="${b.id}">Edit</button><button class="action-btn danger" data-delete-book="${b.id}">Delete</button></td></tr>`).join("")}</tbody></table>` : empty("No books found. Add your first book to get started.");
}
function renderMembers() {
  const q = ($("#member-search")?.value || "").toLowerCase();
  const rows = state.members.filter(m => [m.name,m.email,m.phone].some(v => String(v).toLowerCase().includes(q)));
  $("#members-table").innerHTML = rows.length ? `<table><thead><tr><th>MEMBER</th><th>EMAIL</th><th>PHONE</th><th>JOINED</th><th>ACTIONS</th></tr></thead><tbody>${rows.map(m => `
    <tr><td class="book-cell">${escapeHtml(m.name)}</td><td>${escapeHtml(m.email || "—")}</td><td>${escapeHtml(m.phone || "—")}</td><td>${dateOnly((m.created_at || "").slice(0,10))}</td><td><button class="action-btn danger" data-delete-member="${m.id}">Delete</button></td></tr>`).join("")}</tbody></table>` : empty("No members found. Add a library member.");
}
function renderLoans() {
  $("#loans-table").innerHTML = state.loans.length ? `<table><thead><tr><th>BOOK</th><th>MEMBER</th><th>ISSUED</th><th>DUE DATE</th><th>STATUS</th><th>ACTION</th></tr></thead><tbody>${state.loans.map(l => {
    const overdue = l.status === "Issued" && l.due_date < new Date().toISOString().slice(0,10);
    return `<tr><td class="book-cell">${escapeHtml(l.book_title)}</td><td>${escapeHtml(l.member_name)}</td><td>${dateOnly((l.issued_at || "").slice(0,10))}</td><td>${dateOnly(l.due_date)}</td><td><span class="pill ${overdue ? "overdue" : ""}">${overdue ? "Overdue" : l.status}</span></td><td>${l.status === "Issued" ? `<button class="action-btn" data-return-loan="${l.id}">Mark returned</button>` : "—"}</td></tr>`;
  }).join("")}</tbody></table>` : empty("No borrowing records yet.");
}
function renderRecent() {
  const rows = state.loans.slice(0,5);
  $("#recent-loans").innerHTML = rows.length ? `<table><thead><tr><th>BOOK</th><th>MEMBER</th><th>DUE DATE</th><th>STATUS</th></tr></thead><tbody>${rows.map(l => `<tr><td class="book-cell">${escapeHtml(l.book_title)}</td><td>${escapeHtml(l.member_name)}</td><td>${dateOnly(l.due_date)}</td><td><span class="pill">${l.status}</span></td></tr>`).join("")}</tbody></table>` : empty("No activity yet. Issue a book to see recent records here.");
}
function openBookDialog(book = null) {
  $("#book-form").reset(); showError("#book-error"); $("#book-id").value = book?.id || "";
  $("#book-dialog-title").textContent = book ? "Edit book" : "Add a book";
  if (book) {
    $("#book-title").value = book.title; $("#book-author").value = book.author;
    $("#book-isbn").value = book.isbn; $("#book-category").value = book.category;
    $("#book-copies").value = book.total_copies;
  }
  $("#book-dialog").showModal();
}
async function openLoanDialog() {
  await refreshAll();
  $("#loan-book").innerHTML = state.books.filter(b => b.available_copies > 0).map(b => `<option value="${b.id}">${escapeHtml(b.title)} (${b.available_copies} available)</option>`).join("");
  $("#loan-member").innerHTML = state.members.map(m => `<option value="${m.id}">${escapeHtml(m.name)}</option>`).join("");
  const due = new Date(); due.setDate(due.getDate()+14);
  $("#loan-due").min = new Date().toISOString().slice(0,10); $("#loan-due").value = due.toISOString().slice(0,10);
  showError("#loan-error");
  if (!state.books.some(b => b.available_copies > 0)) return toast("No books are currently available.");
  if (!state.members.length) return toast("Add a member before issuing a book.");
  $("#loan-dialog").showModal();
}

$$(".nav-link").forEach(button => button.addEventListener("click", () => {
  $$(".nav-link").forEach(b => b.classList.toggle("active", b === button));
  $$(".page").forEach(p => p.classList.toggle("active", p.id === `${button.dataset.page}-page`));
  $("#page-title").textContent = button.textContent.trim();
}));
$$("[data-goto]").forEach(button => button.addEventListener("click", () => $(`[data-page="${button.dataset.goto}"]`).click()));
$("#quick-add").addEventListener("click", () => { $(`[data-page="books"]`).click(); openBookDialog(); });
$("#add-book").addEventListener("click", () => openBookDialog());
$("#add-member").addEventListener("click", () => { $("#member-form").reset(); showError("#member-error"); $("#member-dialog").showModal(); });
$("#issue-book").addEventListener("click", openLoanDialog);
$("#book-search").addEventListener("input", renderBooks);
$("#member-search").addEventListener("input", renderMembers);
$$("[data-close]").forEach(button => button.addEventListener("click", () => button.closest("dialog").close()));

$("#book-form").addEventListener("submit", async event => {
  event.preventDefault(); showError("#book-error");
  const id = $("#book-id").value;
  const payload = { title: $("#book-title").value, author: $("#book-author").value, isbn: $("#book-isbn").value, category: $("#book-category").value || "General", total_copies: Number($("#book-copies").value) };
  try {
    await api(id ? `/api/books/${id}` : "/api/books", { method: id ? "PUT" : "POST", body: JSON.stringify(payload) });
    $("#book-dialog").close(); await refreshAll(); toast(id ? "Book updated." : "Book added.");
  } catch (error) { showError("#book-error", error.message); }
});
$("#member-form").addEventListener("submit", async event => {
  event.preventDefault(); showError("#member-error");
  try {
    await api("/api/members", { method: "POST", body: JSON.stringify({ name: $("#member-name").value, email: $("#member-email").value, phone: $("#member-phone").value }) });
    $("#member-dialog").close(); await refreshAll(); toast("Member added.");
  } catch (error) { showError("#member-error", error.message); }
});
$("#loan-form").addEventListener("submit", async event => {
  event.preventDefault(); showError("#loan-error");
  try {
    await api("/api/loans", { method: "POST", body: JSON.stringify({ book_id: Number($("#loan-book").value), member_id: Number($("#loan-member").value), due_date: $("#loan-due").value }) });
    $("#loan-dialog").close(); await refreshAll(); toast("Book issued successfully.");
  } catch (error) { showError("#loan-error", error.message); }
});

document.addEventListener("click", async event => {
  const edit = event.target.closest("[data-edit-book]");
  const deleteBook = event.target.closest("[data-delete-book]");
  const deleteMember = event.target.closest("[data-delete-member]");
  const returnLoan = event.target.closest("[data-return-loan]");
  try {
    if (edit) openBookDialog(state.books.find(b => b.id === Number(edit.dataset.editBook)));
    if (deleteBook && confirm("Delete this book from the catalogue?")) {
      await api(`/api/books/${deleteBook.dataset.deleteBook}`, { method: "DELETE" }); await refreshAll(); toast("Book deleted.");
    }
    if (deleteMember && confirm("Delete this member?")) {
      await api(`/api/members/${deleteMember.dataset.deleteMember}`, { method: "DELETE" }); await refreshAll(); toast("Member deleted.");
    }
    if (returnLoan && confirm("Confirm that this book has been returned?")) {
      await api(`/api/loans/${returnLoan.dataset.returnLoan}/return`, { method: "POST" }); await refreshAll(); toast("Book returned.");
    }
  } catch (error) { toast(error.message); }
});

$("#today").textContent = new Date().toLocaleDateString(undefined, { weekday:"short", month:"short", day:"numeric", year:"numeric" });
refreshAll().catch(error => toast(error.message));
