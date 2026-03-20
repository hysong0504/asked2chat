const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
require('dotenv').config();

const app = express();
const PORT = 5000;

app.use(cors());
app.use(express.json());

// ==========================================
// 1. 몽고DB 연결 (질문 & 채팅 저장소)
// ==========================================
mongoose.connect(process.env.MONGO_URI)
  .then(() => console.log('✅ 몽고DB 연결 성공!'))
  .catch((err) => console.log('❌ 몽고DB 연결 실패:', err));

const questionSchema = new mongoose.Schema({
  receiver: String, 
  sender: { type: String, default: "익명" }, 
  realSender: { type: String, default: null }, 
  content: String,  
  answer: { type: String, default: "" }, 
  createdAt: { type: Date, default: Date.now },
  answeredAt: { type: Date, default: null },
  isChatOpened: { type: Boolean, default: false },
  chatOpenNotified: { type: Boolean, default: false } // ✨ 방 열림 알림을 받았는지 여부
});
const Question = mongoose.model('Question', questionSchema);

const chatSchema = new mongoose.Schema({
  questionId: String, 
  sender: String,
  receiver: String,   // ✨ 채팅을 받는 사람
  content: String,    
  createdAt: { type: Date, default: Date.now },
  isRead: { type: Boolean, default: false },    // ✨ 안 읽은 메시지 숫자(배지)용
  isNotified: { type: Boolean, default: false } // ✨ 실시간 카톡 팝업 알림용
});
const Chat = mongoose.model('Chat', chatSchema);

// ==========================================
// 2. MySQL 연결 (유저 & 레터 지갑)
// ==========================================
const pool = mysql.createPool({ uri: process.env.MYSQL_URI, waitForConnections: true, connectionLimit: 10, queueLimit: 0 });
pool.getConnection().then(async (c) => {
  await c.query(`CREATE TABLE IF NOT EXISTS users (id INT AUTO_INCREMENT PRIMARY KEY, username VARCHAR(50) UNIQUE NOT NULL, password VARCHAR(255) NOT NULL, letters INT DEFAULT 0, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)`);
  try { await c.query('ALTER TABLE users CHANGE hearts letters INT DEFAULT 0'); } catch (e) {}
  c.release(); console.log('✅ MySQL 연결 완료!');
}).catch((err) => console.log('❌ MySQL 연결 실패:', err));

// ==========================================
// 🚀 [API] 라우터 창구들 (기존 기능)
// ==========================================
app.post('/api/check-username', async (req, res) => { try { const [rows] = await pool.query('SELECT username FROM users WHERE username = ?', [req.body.username]); if (rows.length > 0) return res.json({ available: false, message: "❌ 이미 사용 중인 아이디입니다." }); res.json({ available: true, message: "✅ 사용 가능한 아이디입니다!" }); } catch (e) { res.status(500).json({ message: "오류" }); } });
app.post('/api/register', async (req, res) => { try { const hashedPassword = await bcrypt.hash(req.body.password, 10); await pool.query('INSERT INTO users (username, password) VALUES (?, ?)', [req.body.username, hashedPassword]); res.json({ message: "🎉 회원가입 성공!" }); } catch (e) { res.status(500).json({ message: "오류" }); } });
app.post('/api/login', async (req, res) => { try { const [rows] = await pool.query('SELECT * FROM users WHERE username = ?', [req.body.username]); if (rows.length === 0) return res.status(401).json({ message: "존재하지 않는 아이디입니다." }); const isV = await bcrypt.compare(req.body.password, rows[0].password); if (!isV) return res.status(401).json({ message: "비밀번호 틀림" }); const token = jwt.sign({ userId: rows[0].id, username: rows[0].username }, process.env.JWT_SECRET, { expiresIn: '2h' }); res.json({ message: `환영합니다!`, token }); } catch (e) { res.status(500).json({ message: "오류" }); } });
app.get('/api/users/:username', async (req, res) => { try { const [rows] = await pool.query('SELECT username, letters FROM users WHERE username = ?', [req.params.username]); if (rows.length > 0) res.json(rows[0]); else res.status(404).json({ message: "유저를 찾을 수 없습니다." }); } catch (error) { res.status(500).json({ message: "오류" }); } });
app.post('/api/users/:username/charge', async (req, res) => { try { await pool.query('UPDATE users SET letters = letters + ? WHERE username = ?', [req.body.amount, req.params.username]); res.json({ message: "충전 완료" }); } catch (error) { res.status(500).json({ message: "오류" }); } });
app.post('/api/questions/:username', async (req, res) => { try { await new Question({ receiver: req.params.username, sender: req.body.sender || "익명", realSender: req.body.realSender || null, content: req.body.content }).save(); res.json({ message: "전송 완료" }); } catch (e) { res.status(500).json({ message: "오류" }); } });
app.get('/api/questions/:username', async (req, res) => { try { const questions = await Question.find({ receiver: req.params.username }).sort({ createdAt: -1 }); res.json(questions); } catch (e) { res.status(500).json({ message: "오류" }); } });
app.get('/api/sent-questions/:username', async (req, res) => { try { const questions = await Question.find({ realSender: req.params.username }).sort({ createdAt: -1 }); res.json(questions); } catch (e) { res.status(500).json({ message: "오류" }); } });
app.post('/api/questions/:id/reply', async (req, res) => { try { await Question.findByIdAndUpdate(req.params.id, { answer: req.body.answer, answeredAt: new Date() }); res.json({ message: "답장 완료!" }); } catch (error) { res.status(500).json({ message: "오류" }); } });
app.get('/api/public-questions/:username', async (req, res) => { try { const publicQnA = await Question.find({ receiver: req.params.username, answer: { $exists: true, $nin: ["", null] } }).sort({ createdAt: -1 }); res.json(publicQnA); } catch (error) { res.status(500).json({ message: "오류" }); } });

// ==========================================
// 💬 [API] 실시간 알림 & 1:1 채팅
// ==========================================

// ✨ 1. 백그라운드 실시간 알림 API (폴링용)
app.get('/api/notifications/:username', async (req, res) => {
  try {
    const username = req.params.username;
    
    // ① 상대방이 채팅방을 처음 열었을 때의 알림
    const openedChats = await Question.find({ realSender: username, isChatOpened: true, chatOpenNotified: false });
    if (openedChats.length > 0) {
      await Question.updateMany({ realSender: username, isChatOpened: true, chatOpenNotified: false }, { chatOpenNotified: true });
    }

    // ② 새로운 채팅 토스트(카톡) 알림
    const newMessages = await Chat.find({ receiver: username, isNotified: false }).sort({ createdAt: 1 });
    if (newMessages.length > 0) {
      await Chat.updateMany({ receiver: username, isNotified: false }, { isNotified: true });
    }

    // ③ 안 읽은 메시지 개수 파악 (배지용)
    const unreadChats = await Chat.find({ receiver: username, isRead: false });
    const unreadMap = {};
    unreadChats.forEach(c => {
      unreadMap[c.questionId] = (unreadMap[c.questionId] || 0) + 1;
    });

    res.json({ openedChats, newMessages, unreadMap });
  } catch (error) { res.status(500).json({ message: "오류" }); }
});

app.post('/api/questions/:id/open-chat', async (req, res) => {
  try {
    const { username } = req.body; 
    const [rows] = await pool.query('SELECT letters FROM users WHERE username = ?', [username]);
    if (rows.length === 0 || rows[0].letters < 1) return res.status(400).json({ message: "레터가 부족합니다." });
    await pool.query('UPDATE users SET letters = letters - 1 WHERE username = ?', [username]);
    await Question.findByIdAndUpdate(req.params.id, { isChatOpened: true });
    res.json({ message: "채팅방이 성공적으로 열렸습니다! 🔓" });
  } catch (error) { res.status(500).json({ message: "오류" }); }
});

// ✨ 특정 채팅방 메시지 불러오기 (들어가는 순간 '읽음' 처리!)
app.get('/api/chat/:questionId', async (req, res) => {
  try {
    const { username } = req.query;
    if (username) {
      // 내가 이 방에 들어왔으므로, 나에게 온 메시지를 모두 '읽음' 처리
      await Chat.updateMany({ questionId: req.params.questionId, receiver: username }, { isRead: true, isNotified: true });
    }
    const chats = await Chat.find({ questionId: req.params.questionId }).sort({ createdAt: 1 });
    res.json(chats);
  } catch (error) { res.status(500).json({ message: "오류" }); }
});

// ✨ 채팅 보내기 (누가 받는 건지 명시)
app.post('/api/chat/:questionId', async (req, res) => {
  try {
    await new Chat({
      questionId: req.params.questionId,
      sender: req.body.sender,
      receiver: req.body.receiver, // 받는 사람 명시!
      content: req.body.content
    }).save();
    res.json({ message: "전송 완료" });
  } catch (error) { res.status(500).json({ message: "오류" }); }
});

app.get('/api/question-detail/:id', async (req, res) => {
  try { const question = await Question.findById(req.params.id); res.json(question); } catch (error) { res.status(500).json({ message: "오류" }); }
});

app.listen(PORT, () => console.log(`✅ 백엔드 포트 ${PORT}에서 실행 중!`));