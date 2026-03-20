import { useState, useEffect, useRef } from 'react'; 
import { Routes, Route, useNavigate, useParams } from 'react-router-dom';
import './App.css';

// ✨ [NEW] 방금 발급받은 진짜 백엔드 서버 주소 연결!
const API_URL = 'https://asked2chat.onrender.com';

// ==========================================
// 🏠 1. 메인 화면 (내 대시보드)
// ==========================================
function Home() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  const [isLoginMode, setIsLoginMode] = useState(true);
  const [isUsernameAvailable, setIsUsernameAvailable] = useState(null);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [myUsername, setMyUsername] = useState(''); 
  
  const [myQuestions, setMyQuestions] = useState([]);
  const [sentQuestions, setSentQuestions] = useState([]); 
  const [replyingId, setReplyingId] = useState(null);
  const [replyText, setReplyText] = useState('');
  const [myLetters, setMyLetters] = useState(0); 
  const [isWatchingAd, setIsWatchingAd] = useState(false);
  
  const [unreadMap, setUnreadMap] = useState({});
  const [toasts, setToasts] = useState([]);

  const navigate = useNavigate();

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (token) {
      setIsLoggedIn(true);
      const payload = JSON.parse(atob(token.split('.')[1]));
      setMyUsername(payload.username);
    }
  }, []);

  const fetchData = () => {
    fetch(`${API_URL}/api/questions/${myUsername}`).then(res => res.json()).then(data => setMyQuestions(Array.isArray(data) ? data : []));
    fetch(`${API_URL}/api/sent-questions/${myUsername}`).then(res => res.json()).then(data => setSentQuestions(Array.isArray(data) ? data : []));
    fetch(`${API_URL}/api/users/${myUsername}`).then(res => res.json()).then(data => setMyLetters(data.letters || 0));
  };

  useEffect(() => { if (myUsername) fetchData(); }, [myUsername]);

  const showToast = (sender, content) => {
    const id = Date.now();
    setToasts(prev => [...prev, { id, sender, content }]);
    setTimeout(() => setToasts(prev => prev.filter(t => t.id !== id)), 4000); 
  };

  useEffect(() => {
    if (!myUsername) return; 
    
    const interval = setInterval(() => {
      fetch(`${API_URL}/api/notifications/${myUsername}`)
        .then(res => res.json())
        .then(data => {
          if (data.openedChats && data.openedChats.length > 0) {
            data.openedChats.forEach(q => alert(`🎉 ${q.receiver}님이 채팅방을 열었습니다! 내가 보낸 질문함에서 확인하세요.`));
            fetchData();
          }
          if (data.newMessages && data.newMessages.length > 0) {
            data.newMessages.forEach(m => showToast(m.sender, m.content));
          }
          if (data.unreadMap) {
            setUnreadMap(data.unreadMap);
          }
        });
    }, 3000);
    return () => clearInterval(interval);
  }, [myUsername]);

  const handleCheckUsername = async () => { if (!username) { setMessage("⚠️ 아이디를 입력해주세요."); return; } try { const res = await fetch(`${API_URL}/api/check-username`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username }) }); const data = await res.json(); setIsUsernameAvailable(data.available); setMessage(data.message); } catch (err) { setMessage("❌ 오류"); } };
  const handleRegister = async (e) => { e.preventDefault(); if (isUsernameAvailable !== true) return setMessage("⚠️ 중복 확인을 해주세요!"); if (password.length < 8) return setMessage("⚠️ 비밀번호는 8자 이상!"); try { const res = await fetch(`${API_URL}/api/register`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username, password }) }); const data = await res.json(); if (res.ok) { setMessage(data.message); setIsLoginMode(true); setPassword(''); setIsUsernameAvailable(null); } else setMessage("❌ 실패: " + data.message); } catch (err) { setMessage("❌ 서버 오류"); } };
  const handleLogin = async (e) => { e.preventDefault(); try { const res = await fetch(`${API_URL}/api/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username, password }) }); const data = await res.json(); if (res.ok) { localStorage.setItem('token', data.token); setIsLoggedIn(true); setMyUsername(JSON.parse(atob(data.token.split('.')[1])).username); setMessage(data.message); } else setMessage("❌ " + data.message); } catch (err) { setMessage("❌ 서버 오류"); } };
  
  const handleLogout = () => { localStorage.removeItem('token'); setIsLoggedIn(false); setUsername(''); setPassword(''); setMyUsername(''); setMyQuestions([]); setSentQuestions([]); setMyLetters(0); setUnreadMap({}); setToasts([]); setMessage("👋 로그아웃 되었습니다."); };

  const handleSubmitReply = async (questionId) => { try { const response = await fetch(`${API_URL}/api/questions/${questionId}/reply`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ answer: replyText }), }); if (response.ok) { setReplyingId(null); setReplyText(''); fetchData(); } } catch (error) { console.log("답장 실패"); } };
  const handleChargeLetters = async () => { try { const response = await fetch(`${API_URL}/api/users/${myUsername}/charge`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ amount: 10 }), }); if (response.ok) { fetchData(); alert("결제 완료! 10 레터가 충전되었습니다! 💌"); } } catch (error) { console.log("충전 실패"); } };
  const handleWatchAd = () => { setIsWatchingAd(true); setTimeout(async () => { try { const response = await fetch(`${API_URL}/api/users/${myUsername}/charge`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ amount: 1 }), }); if (response.ok) { fetchData(); alert("📺 영상 시청 완료! 1 레터가 지급되었습니다."); } } catch (error) {} setIsWatchingAd(false); }, 3000); };
  
  const handleOpenChat = async (questionId) => {
    if (window.confirm("💌 레터 1개를 소모하여 이 사람과 비밀 채팅을 시작하시겠습니까?")) {
      try {
        const response = await fetch(`${API_URL}/api/questions/${questionId}/open-chat`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: myUsername }) });
        const data = await response.json();
        if (response.ok) { alert(data.message); fetchData(); } else { alert("❌ " + data.message); }
      } catch (error) { console.log("채팅 열기 실패"); }
    }
  };

  return (
    <div style={{ textAlign: 'center', marginTop: '50px', paddingBottom: '50px' }}>
      
      <div style={{ position: 'fixed', top: '20px', right: '20px', zIndex: 1000 }}>
        {toasts.map(t => (
          <div key={t.id} style={{ backgroundColor: '#FFeb3b', color: '#333', padding: '15px 20px', borderRadius: '15px', marginBottom: '10px', boxShadow: '0 4px 10px rgba(0,0,0,0.2)', textAlign: 'left', minWidth: '200px', animation: 'fadeIn 0.5s' }}>
            <strong style={{ display: 'block', fontSize: '13px', color: '#555' }}>💬 {t.sender}</strong>
            <span style={{ fontSize: '15px', fontWeight: 'bold' }}>{t.content}</span>
          </div>
        ))}
      </div>

      <h1 style={{ color: '#FF6B6B', fontSize: '36px' }}>Asked4Chat</h1>
      
      {isLoggedIn ? (
        <div style={{ padding: '30px', border: '2px solid #4D96FF', borderRadius: '15px', display: 'inline-block', width: '450px' }}>
          <h2>내 대시보드 🏠</h2>
          <p>내 질문방 주소: <strong>localhost:5173/{myUsername}</strong></p>
          
          <div style={{ marginBottom: '20px' }}>
            <button onClick={() => navigate(`/${myUsername}`)} style={{ padding: '10px 20px', backgroundColor: '#FF6B6B', color: 'white', border: 'none', borderRadius: '5px', fontWeight: 'bold', cursor: 'pointer', marginRight: '10px' }}>내 질문방 가기</button>
            <button onClick={handleLogout} style={{ padding: '10px 20px', cursor: 'pointer', backgroundColor: '#555', color: 'white', border: 'none', borderRadius: '5px' }}>로그아웃</button>
          </div>

          <div style={{ backgroundColor: '#fffbe6', padding: '15px', borderRadius: '10px', border: '1px solid #ffe58f', display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '20px' }}>
            <span style={{ fontSize: '18px', fontWeight: 'bold', color: '#d48806' }}>💌 내 레터 지갑: {myLetters}개</span>
            <div style={{ display: 'flex', gap: '10px', justifyContent: 'center' }}>
              <button onClick={handleChargeLetters} style={{ flex: 1, padding: '10px', backgroundColor: '#faad14', color: 'white', border: 'none', borderRadius: '5px', fontWeight: 'bold', cursor: 'pointer' }}>💳 10개 결제하기</button>
              <button onClick={handleWatchAd} disabled={isWatchingAd} style={{ flex: 1, padding: '10px', backgroundColor: isWatchingAd ? '#ccc' : '#4D96FF', color: 'white', border: 'none', borderRadius: '5px', fontWeight: 'bold', cursor: isWatchingAd ? 'not-allowed' : 'pointer' }}>{isWatchingAd ? '📺 영상 시청 중...' : '📺 무료 1개 받기'}</button>
            </div>
          </div>

          <hr style={{ borderTop: '1px dashed #ccc', margin: '20px 0' }} />
          
          <h3>📫 내 질문함 (받은 질문)</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '15px', textAlign: 'left', marginBottom: '40px' }}>
            {(!myQuestions || myQuestions.length === 0) ? (
              <p style={{ textAlign: 'center', color: '#999' }}>아직 도착한 질문이 없어요.</p>
            ) : (
              myQuestions.map((q) => (
                <div key={q._id} style={{ backgroundColor: '#f8f9fa', padding: '15px', borderRadius: '10px', border: '1px solid #e9ecef' }}>
                  <p style={{ margin: '0 0 10px 0', fontSize: '15px', fontWeight: 'bold' }}>Q. [{q.sender || '익명'}] {q.content}</p>
                  
                  <div style={{ display: 'flex', gap: '5px', marginBottom: '10px' }}>
                    {q.isChatOpened ? (
                      <button onClick={() => navigate(`/chat/${q._id}`)} style={{ position: 'relative', padding: '8px', backgroundColor: '#8ce99a', color: '#2b8a3e', border: 'none', borderRadius: '5px', fontWeight: 'bold', cursor: 'pointer', width: '100%' }}>
                        💬 열린 채팅방 입장하기
                        {unreadMap[q._id] > 0 && (
                          <span style={{ position: 'absolute', top: '-8px', right: '-8px', backgroundColor: 'red', color: 'white', borderRadius: '50%', padding: '3px 8px', fontSize: '12px', fontWeight: 'bold' }}>
                            {unreadMap[q._id]}
                          </span>
                        )}
                      </button>
                    ) : (
                      <button onClick={() => handleOpenChat(q._id)} style={{ padding: '8px', backgroundColor: '#ffc9c9', color: '#c92a2a', border: 'none', borderRadius: '5px', fontWeight: 'bold', cursor: 'pointer', width: '100%' }}>
                        🔒 1 레터로 1:1 채팅방 열기
                      </button>
                    )}
                  </div>

                  {q.answer ? (
                    <div style={{ backgroundColor: '#fff', padding: '12px', borderRadius: '5px', borderLeft: '4px solid #4D96FF' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><strong style={{color: '#4D96FF'}}>{myUsername}</strong>{q.answeredAt && <small style={{color: '#aaa', fontSize: '12px'}}>{new Date(q.answeredAt).toLocaleString()}</small>}</div>
                      <p style={{ margin: '8px 0 0 0', fontSize: '14px', color: '#333' }}>{q.answer}</p>
                    </div>
                  ) : (
                    <div style={{ marginTop: '10px' }}>
                      {replyingId === q._id ? (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                          <textarea value={replyText} onChange={(e) => setReplyText(e.target.value)} placeholder="답장을 적어보세요" style={{ padding: '10px', borderRadius: '5px', border: '1px solid #ccc', resize: 'none' }} />
                          <div style={{ display: 'flex', gap: '5px' }}>
                            <button onClick={() => handleSubmitReply(q._id)} style={{ flex: 1, padding: '8px', backgroundColor: '#4D96FF', color: 'white', border: 'none', borderRadius: '5px', cursor: 'pointer' }}>답장 완료</button>
                            <button onClick={() => {setReplyingId(null); setReplyText('');}} style={{ padding: '8px', backgroundColor: '#ccc', border: 'none', borderRadius: '5px', cursor: 'pointer' }}>취소</button>
                          </div>
                        </div>
                      ) : (
                        <button onClick={() => setReplyingId(q._id)} style={{ padding: '8px 15px', backgroundColor: 'white', border: '1px solid #4D96FF', color: '#4D96FF', borderRadius: '5px', cursor: 'pointer', fontSize: '12px', fontWeight: 'bold' }}>답장하기</button>
                      )}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>

          <hr style={{ borderTop: '1px dashed #ccc', margin: '20px 0' }} />
          <h3>🚀 내가 보낸 질문함</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '15px', textAlign: 'left' }}>
            {(!sentQuestions || sentQuestions.length === 0) ? (
              <p style={{ textAlign: 'center', color: '#999' }}>다른 사람에게 보낸 질문이 없어요.</p>
            ) : (
              sentQuestions.map((q) => (
                <div key={q._id} style={{ backgroundColor: '#fff', padding: '15px', borderRadius: '10px', border: '1px solid #ddd' }}>
                  <small style={{ color: '#4D96FF', fontWeight: 'bold' }}>To. {q.receiver}</small>
                  <p style={{ margin: '5px 0 10px 0', fontSize: '15px' }}>{q.content}</p>
                  
                  {q.isChatOpened ? (
                    <button onClick={() => navigate(`/chat/${q._id}`)} style={{ position: 'relative', padding: '8px', backgroundColor: '#8ce99a', color: '#2b8a3e', border: 'none', borderRadius: '5px', fontWeight: 'bold', cursor: 'pointer', width: '100%' }}>
                      💬 주인이 채팅방을 열었습니다! (입장하기)
                      {unreadMap[q._id] > 0 && (
                        <span style={{ position: 'absolute', top: '-8px', right: '-8px', backgroundColor: 'red', color: 'white', borderRadius: '50%', padding: '3px 8px', fontSize: '12px', fontWeight: 'bold' }}>
                          {unreadMap[q._id]}
                        </span>
                      )}
                    </button>
                  ) : (
                    <p style={{ margin: '0', fontSize: '13px', color: '#888', textAlign: 'center' }}>🔒 아직 주인이 채팅방을 열지 않았습니다.</p>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      ) : (
        /* 로그인 폼 */
        <>
          <h2>{isLoginMode ? '로그인' : '회원가입'}</h2>
          <form onSubmit={isLoginMode ? handleLogin : handleRegister} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px' }}>
            <div style={{ display: 'flex', gap: '5px' }}>
              <input type="text" placeholder="아이디" value={username} onChange={(e) => { setUsername(e.target.value); setIsUsernameAvailable(null); }} style={{ padding: '10px', width: '200px', borderRadius: '5px' }} required />
              {!isLoginMode && <button type="button" onClick={handleCheckUsername} style={{ padding: '10px', backgroundColor: '#555', color: 'white', border: 'none', borderRadius: '5px' }}>중복확인</button>}
            </div>
            <input type="password" placeholder={isLoginMode ? "비밀번호" : "비번 (8자 이상)"} value={password} onChange={(e) => setPassword(e.target.value)} style={{ padding: '10px', width: isLoginMode ? '200px' : '270px', borderRadius: '5px' }} required />
            <button type="submit" style={{ padding: '10px 20px', backgroundColor: isLoginMode ? '#4D96FF' : '#FF6B6B', color: 'white', border: 'none', borderRadius: '5px' }}>{isLoginMode ? '로그인' : '가입하기'}</button>
          </form>
          <button onClick={() => { setIsLoginMode(!isLoginMode); setMessage(''); setIsUsernameAvailable(null); }} style={{ marginTop: '15px', background: 'none', border: 'none', textDecoration: 'underline' }}>{isLoginMode ? '계정이 없으신가요? 회원가입' : '계정이 있으신가요? 로그인'}</button>
        </>
      )}

      {message && <div style={{ marginTop: '20px', padding: '15px', backgroundColor: '#f0f0f0', borderRadius: '10px', display: 'inline-block' }}><strong>{message}</strong></div>}
    </div>
  );
}

// ==========================================
// 💌 2. 공개 프로필 화면
// ==========================================
function PublicProfile() {
  const { username } = useParams();
  const [question, setQuestion] = useState('');
  const [status, setStatus] = useState('');
  const [publicQnA, setPublicQnA] = useState([]);
  const [loggedInUser, setLoggedInUser] = useState(null);
  const [isAnonymous, setIsAnonymous] = useState(true); 
  const navigate = useNavigate();

  useEffect(() => {
    fetch(`${API_URL}/api/public-questions/${username}`).then(res => res.json()).then(data => setPublicQnA(Array.isArray(data) ? data : [])).catch(err => setPublicQnA([]));
    const token = localStorage.getItem('token');
    if (token) {
      try { const payload = JSON.parse(atob(token.split('.')[1])); setLoggedInUser(payload.username); } catch (e) {}
    }
  }, [username]);

  const handleSendQuestion = async (e) => {
    e.preventDefault();
    const senderName = isAnonymous ? "익명" : loggedInUser;
    try {
      const response = await fetch(`${API_URL}/api/questions/${username}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ content: question, sender: senderName, realSender: loggedInUser }), });
      if (response.ok) { setStatus("✅ 질문이 전송되었습니다!"); setQuestion(''); } else { setStatus("❌ 전송 실패"); }
    } catch (error) { setStatus("❌ 오류"); }
  };

  return (
    <div style={{ textAlign: 'center', marginTop: '50px', paddingBottom: '50px' }}>
      <h1 style={{ color: '#FF6B6B', fontSize: '36px', cursor: 'pointer' }} onClick={() => navigate('/')}>Asked4Chat</h1>
      
      <div style={{ padding: '30px', border: '3px solid #FF6B6B', borderRadius: '15px', display: 'inline-block', backgroundColor: '#fff9f9', width: '350px' }}>
        <h3>👤 {username}님에게 질문하기</h3>
        
        {loggedInUser ? (
          <form onSubmit={handleSendQuestion} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <textarea placeholder="질문을 적어주세요..." value={question} onChange={(e) => setQuestion(e.target.value)} style={{ padding: '15px', height: '80px', borderRadius: '10px', border: '1px solid #ccc', resize: 'none' }} required />
            <label style={{ textAlign: 'left', fontSize: '14px', color: '#555', cursor: 'pointer' }}><input type="checkbox" checked={isAnonymous} onChange={(e) => setIsAnonymous(e.target.checked)} style={{ marginRight: '5px' }} />익명으로 질문하기 (해제 시 <b>[{loggedInUser}]</b> 표시)</label>
            <button type="submit" style={{ padding: '12px', backgroundColor: '#FF6B6B', color: 'white', border: 'none', borderRadius: '10px', fontWeight: 'bold', cursor: 'pointer' }}>질문 보내기</button>
            {status && <p style={{ marginTop: '10px', fontWeight: 'bold', color: status.includes('✅') ? 'green' : 'red' }}>{status}</p>}
          </form>
        ) : (
          <div style={{ padding: '20px', backgroundColor: '#ffe3e3', borderRadius: '10px', marginBottom: '10px' }}>
            <p style={{ fontWeight: 'bold', color: '#c92a2a', margin: '0 0 15px 0' }}>로그인해야 질문을 남길 수 있어요! 🔒</p>
            <button onClick={() => navigate('/')} style={{ padding: '10px 15px', backgroundColor: '#FF6B6B', color: 'white', border: 'none', borderRadius: '5px', fontWeight: 'bold', cursor: 'pointer', width: '100%' }}>3초만에 가입 / 로그인하기</button>
          </div>
        )}
        <div style={{ marginTop: '15px', marginBottom: '30px' }}><button onClick={() => navigate('/')} style={{ background: 'none', border: 'none', color: '#888', textDecoration: 'underline', cursor: 'pointer' }}>메인으로 돌아가기</button></div>

        <hr style={{ borderTop: '1px dashed #ccc', margin: '20px 0' }} />
        <h4 style={{ color: '#555', textAlign: 'left' }}>{username}님의 asked</h4>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '15px', textAlign: 'left' }}>
          {(!publicQnA || publicQnA.length === 0) ? (
            <p style={{ textAlign: 'center', color: '#999', fontSize: '13px' }}>아직 답변한 질문이 없습니다.</p>
          ) : (
            publicQnA.map((q) => (
              <div key={q._id} style={{ backgroundColor: 'white', padding: '15px', borderRadius: '10px', border: '1px solid #eee', boxShadow: '0 2px 4px rgba(0,0,0,0.05)' }}>
                <p style={{ margin: '0 0 10px 0', fontSize: '15px', fontWeight: 'bold' }}>Q. [{q.sender || '익명'}] {q.content}</p>
                {q.isChatOpened && <button onClick={() => navigate(`/chat/${q._id}`)} style={{ marginBottom: '10px', padding: '8px', backgroundColor: '#8ce99a', color: '#2b8a3e', border: 'none', borderRadius: '5px', fontWeight: 'bold', cursor: 'pointer', width: '100%' }}>💬 이 질문의 1:1 익명 채팅방 입장하기</button>}
                <div style={{ backgroundColor: '#f0f4ff', padding: '12px', borderRadius: '5px', borderLeft: '4px solid #4D96FF' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><strong style={{color: '#4D96FF'}}>{username}</strong>{q.answeredAt && <small style={{color: '#aaa', fontSize: '12px'}}>{new Date(q.answeredAt).toLocaleString()}</small>}</div>
                  <p style={{ margin: '8px 0 0 0', fontSize: '14px', color: '#333' }}>{q.answer}</p>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

// ==========================================
// 💬 3. 실제 1:1 채팅방 화면
// ==========================================
function ChatRoom() {
  const { questionId } = useParams();
  const [questionDetail, setQuestionDetail] = useState(null);
  const [chats, setChats] = useState([]);
  const [newChat, setNewChat] = useState('');
  const [myUsername, setMyUsername] = useState('익명');
  const navigate = useNavigate();

  const messagesEndRef = useRef(null);

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (token) {
      try { const payload = JSON.parse(atob(token.split('.')[1])); setMyUsername(payload.username); } catch (e) {}
    }
    fetch(`${API_URL}/api/question-detail/${questionId}`).then(res => res.json()).then(data => setQuestionDetail(data));
  }, [questionId]);

  const fetchChats = () => {
    fetch(`${API_URL}/api/chat/${questionId}?username=${myUsername}`)
      .then(res => res.json())
      .then(data => setChats(Array.isArray(data) ? data : []))
      .catch(err => setChats([]));
  };

  useEffect(() => {
    fetchChats();
    const interval = setInterval(() => { fetchChats(); }, 2000);
    return () => clearInterval(interval);
  }, [myUsername]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chats]);

  const handleSendChat = async (e) => {
    e.preventDefault();
    if (!newChat.trim()) return;
    const chatReceiver = (myUsername === questionDetail?.receiver) ? questionDetail?.realSender : questionDetail?.receiver;

    try {
      const response = await fetch(`${API_URL}/api/chat/${questionId}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sender: myUsername, receiver: chatReceiver, content: newChat })
      });
      if (response.ok) { setNewChat(''); fetchChats(); }
    } catch (error) { console.log("전송 실패"); }
  };

  return (
    <div style={{ textAlign: 'center', marginTop: '30px', paddingBottom: '50px' }}>
      <h1 style={{ color: '#FF6B6B', fontSize: '36px', cursor: 'pointer' }} onClick={() => navigate('/')}>Asked4Chat</h1>
      
      <div style={{ display: 'inline-block', width: '400px', border: '2px solid #ddd', borderRadius: '15px', backgroundColor: '#f8f9fa', overflow: 'hidden' }}>
        <div style={{ backgroundColor: '#4D96FF', color: 'white', padding: '15px', textAlign: 'left' }}>
          <button onClick={() => navigate(-1)} style={{ background: 'none', border: 'none', color: 'white', cursor: 'pointer', fontWeight: 'bold', marginBottom: '10px' }}>← 뒤로가기</button>
          {questionDetail && (
            <div>
              <small style={{ opacity: 0.8 }}>원래 질문: [{questionDetail.sender || '익명'}]</small>
              <h3 style={{ margin: '5px 0 0 0', fontSize: '16px' }}>{questionDetail.content}</h3>
            </div>
          )}
        </div>

        <div style={{ height: '400px', overflowY: 'auto', padding: '20px', display: 'flex', flexDirection: 'column', gap: '15px' }}>
          {(!chats || chats.length === 0) ? (
            <p style={{ color: '#999', marginTop: '100px' }}>아직 대화가 없습니다. 인사를 건네보세요!</p>
          ) : (
            chats.map((c, i) => {
              const isMe = c.sender === myUsername; 
              return (
                <div key={i} style={{ display: 'flex', flexDirection: 'column', alignItems: isMe ? 'flex-end' : 'flex-start' }}>
                  <small style={{ color: '#888', marginBottom: '3px', fontSize: '12px' }}>{c.sender}</small>
                  <div style={{ padding: '10px 15px', borderRadius: '15px', backgroundColor: isMe ? '#FF6B6B' : 'white', color: isMe ? 'white' : 'black', border: isMe ? 'none' : '1px solid #ccc', maxWidth: '80%', textAlign: 'left', wordBreak: 'break-all' }}>
                    {c.content}
                  </div>
                </div>
              )
            })
          )}
          <div ref={messagesEndRef} />
        </div>

        <form onSubmit={handleSendChat} style={{ display: 'flex', padding: '10px', backgroundColor: 'white', borderTop: '1px solid #ddd' }}>
          <input type="text" value={newChat} onChange={(e) => setNewChat(e.target.value)} placeholder="메시지를 입력하세요..." style={{ flex: 1, padding: '10px', borderRadius: '20px', border: '1px solid #ccc', outline: 'none' }} />
          <button type="submit" style={{ marginLeft: '10px', padding: '10px 20px', backgroundColor: '#4D96FF', color: 'white', border: 'none', borderRadius: '20px', fontWeight: 'bold', cursor: 'pointer' }}>전송</button>
        </form>
      </div>
    </div>
  );
}

// ==========================================
// 🚦 4. 라우터
// ==========================================
function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/:username" element={<PublicProfile />} />
      <Route path="/chat/:questionId" element={<ChatRoom />} /> 
    </Routes>
  );
}

export default App;