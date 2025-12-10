// backend_server.js
// GSE 숙제 루틴 코칭 · 백엔드 서버 (Option 3 고급 버전)
// 사용 방법:
// 1) Node.js 설치 후
// 2) npm init -y
// 3) npm install express sqlite3 cors
// 4) node backend_server.js
//
// 기본 기능:
// - /api/students: 학생 목록
// - /api/entries: 숙제 기록 저장/조회
// - /api/entries/today/:date: 특정 날짜 기록 조회
// - 정적 파일: student_app.html, admin_dashboard.html 제공

const express = require("express");
const cors = require("cors");
const path = require("path");
const sqlite3 = require("sqlite3").verbose();

const app = express();
const PORT = process.env.PORT || 4000;

// 미들웨어
app.use(cors());
app.use(express.json());
app.use(express.static(__dirname)); // 같은 폴더의 HTML 파일 서빙

// SQLite DB 설정
const dbFile = path.join(__dirname, "gse_homework.db");
const db = new sqlite3.Database(dbFile);

// 테이블 생성
db.serialize(() => {
  db.run(`
    CREATE TABLE IF NOT EXISTS students (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      UNIQUE(name)
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS entries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL,
      date TEXT NOT NULL,
      goal TEXT,
      vocab INTEGER DEFAULT 0,
      grammar INTEGER DEFAULT 0,
      reading INTEGER DEFAULT 0,
      writing INTEGER DEFAULT 0,
      review INTEGER DEFAULT 0,
      note TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(student_id) REFERENCES students(id)
    )
  `);
});

// 학생 찾기/생성 함수
function findOrCreateStudent(name, cb) {
  db.get("SELECT * FROM students WHERE name = ?", [name], (err, row) => {
    if (err) return cb(err);
    if (row) return cb(null, row);

    db.run("INSERT INTO students (name) VALUES (?)", [name], function (err2) {
      if (err2) return cb(err2);
      db.get("SELECT * FROM students WHERE id = ?", [this.lastID], cb);
    });
  });
}

// API: 학생 목록 조회
app.get("/api/students", (req, res) => {
  db.all(
    "SELECT id, name FROM students ORDER BY name ASC",
    [],
    (err, rows) => {
      if (err) return res.status(500).json({ error: "DB error" });
      res.json(rows);
    }
  );
});

// API: 숙제 기록 저장 (학생 앱에서 호출)
app.post("/api/entries", (req, res) => {
  const {
    studentName,
    date,
    goal,
    vocab,
    grammar,
    reading,
    writing,
    review,
    note,
  } = req.body;

  if (!studentName || !date) {
    return res.status(400).json({ error: "studentName과 date는 필수입니다." });
  }

  findOrCreateStudent(studentName, (err, student) => {
    if (err || !student) {
      console.error(err);
      return res.status(500).json({ error: "학생 처리 중 오류 발생" });
    }

    db.run(
      `
      INSERT INTO entries (
        student_id, date, goal,
        vocab, grammar, reading, writing, review,
        note
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `,
      [
        student.id,
        date,
        goal || "",
        vocab ? 1 : 0,
        grammar ? 1 : 0,
        reading ? 1 : 0,
        writing ? 1 : 0,
        review ? 1 : 0,
        note || "",
      ],
      function (err2) {
        if (err2) {
          console.error(err2);
          return res.status(500).json({ error: "DB insert error" });
        }
        res.json({ success: true, entryId: this.lastID });
      }
    );
  });
});

// API: 전체 숙제 기록 조회 (관리자용, 옵션: 날짜/학생 필터)
app.get("/api/entries", (req, res) => {
  const { date, studentName } = req.query;

  let sql = `
    SELECT e.*, s.name as student_name
    FROM entries e
    JOIN students s ON e.student_id = s.id
    WHERE 1=1
  `;
  const params = [];

  if (date) {
    sql += " AND e.date = ?";
    params.push(date);
  }

  if (studentName) {
    sql += " AND s.name = ?";
    params.push(studentName);
  }

  sql += " ORDER BY e.date DESC, s.name ASC, e.created_at DESC";

  db.all(sql, params, (err, rows) => {
    if (err) {
      console.error(err);
      return res.status(500).json({ error: "DB error" });
    }
    res.json(rows);
  });
});

// API: 특정 날짜(예: 오늘)의 숙제 기록 (관리자용 요약)
app.get("/api/entries/today/:date", (req, res) => {
  const date = req.params.date;
  db.all(
    `
    SELECT e.*, s.name as student_name
    FROM entries e
    JOIN students s ON e.student_id = s.id
    WHERE e.date = ?
    ORDER BY s.name ASC, e.created_at DESC
  `,
    [date],
    (err, rows) => {
      if (err) {
        console.error(err);
        return res.status(500).json({ error: "DB error" });
      }
      res.json(rows);
    }
  );
});

// 기본 라우트: 학생용 앱 또는 관리자 대시보드로 리다이렉트 가능
app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "student_app.html"));
});

app.get("/admin", (req, res) => {
  res.sendFile(path.join(__dirname, "admin_dashboard.html"));
});

app.listen(PORT, () => {
  console.log(`GSE Homework Coach 서버가 포트 ${PORT}에서 실행 중입니다.`);
  console.log(`학생용: http://localhost:${PORT}/`);
  console.log(`관리자용: http://localhost:${PORT}/admin`);
});
