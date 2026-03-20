import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import './index.css'
import { BrowserRouter } from 'react-router-dom' // 👈 길잡이 부품 불러오기

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    {/* 👇 브라우저 라우터로 App을 감싸줍니다! */}
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </React.StrictMode>,
)