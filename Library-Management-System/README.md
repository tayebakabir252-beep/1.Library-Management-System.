# Library Management System

A full-stack Library Management System built with **HTML, CSS, JavaScript, Node.js, Express and SQLite**.

## Features

- Dashboard with book, member, issued-book and overdue counts
- Book catalogue: add, edit, delete and search
- Member directory: add, delete and search
- Issue books to members with a due date
- Return books and automatically update available copies
- Overdue status detection
- SQLite database created automatically
- Responsive layout for desktop, tablet and mobile
- Sample books and members on first run

## Requirements

- Node.js 18 or newer
- npm

## Run locally

1. Download or clone this repository.
2. Open the project folder in VS Code or a terminal.
3. Install dependencies:

   ```bash
   npm install
   ```

4. Start the server:

   ```bash
   npm start
   ```

5. Open **http://localhost:3000** in your browser.

The SQLite database is automatically created at `data/library.db` on first run. Sample data is inserted when the database has no books.

For development with automatic server restart:

```bash
npm run dev
```

## Project structure

```text
Library-Management-System/
├── data/                 # SQLite database is generated here
├── public/
│   ├── index.html        # User interface
│   ├── styles.css        # Responsive styles
│   └── app.js            # Frontend logic and API calls
├── src/
│   └── database.js       # SQLite setup and sample data
├── .gitignore
├── package.json
├── server.js             # Express API and web server
└── README.md
```

## Main API routes

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/dashboard` | Dashboard statistics |
| GET, POST | `/api/books` | List and add books |
| PUT, DELETE | `/api/books/:id` | Update and delete a book |
| GET, POST | `/api/members` | List and add members |
| DELETE | `/api/members/:id` | Delete a member |
| GET | `/api/loans` | List borrowing records |
| POST | `/api/loans` | Issue a book |
| POST | `/api/loans/:id/return` | Return a book |

## Notes

- This is a learning/demo project. It does not include authentication or role-based access control.
- Before deploying publicly, add authentication, authorization, input validation/rate limiting, backups, and secure production configuration.
- Do not commit the generated database file; it is excluded by `.gitignore`.

## Author

Add your name and GitHub profile here.
