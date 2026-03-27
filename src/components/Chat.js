import React, { useState, useRef, useEffect } from 'react';

const COLOR_HEX = { red:'#c84040', blue:'#3a78c8', yellow:'#c8a020', green:'#3a9850', white:'#d8d0c0', black:'#888070', gray:'#6b5e4e' };

export default function Chat({ socket, roomCode, messages, myName, compact }) {
  const [input, setInput] = useState('');
  const bottomRef = useRef(null);

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior:'smooth' }); }, [messages]);

  function send() {
    const msg = input.trim();
    if (!msg) return;
    socket.emit('chat_message', { code: roomCode, message: msg });
    setInput('');
  }

  return (
    <div style={{
      display:'flex', flexDirection:'column', height:'100%',
      background:'var(--bg2)',
      border: compact ? 'none' : '1px solid var(--border)',
      borderRadius: compact ? 0 : 8,
      overflow:'hidden',
    }}>
      {!compact && (
        <div style={{ padding:'8px 12px', borderBottom:'1px solid var(--border)', background:'var(--bg3)', flexShrink:0 }}>
          <span style={{ fontSize:'0.72rem', color:'var(--text3)', fontFamily:'var(--font-mono)', letterSpacing:'0.08em' }}>CHAT</span>
        </div>
      )}
      <div style={{ flex:1, overflowY:'auto', padding:'8px 0', minHeight:0 }}>
        {messages.length === 0 && (
          <p style={{ color:'var(--text3)', fontSize:'0.82rem', textAlign:'center', padding:'16px', fontStyle:'italic' }}>No messages yet…</p>
        )}
        {messages.map(msg => (
          <div key={msg.id} style={{ padding:'3px 12px', lineHeight:1.4 }}>
            <span style={{ color: COLOR_HEX[msg.color]||'var(--text3)', fontSize:'0.78rem', fontWeight:600, fontFamily:'var(--font-mono)' }}>
              {msg.name}
            </span>
            {msg.time && (
              <span style={{ color:'var(--text3)', fontSize:'0.68rem', marginLeft:5, fontFamily:'var(--font-mono)' }}>{msg.time}</span>
            )}
            <div style={{ color:'var(--text2)', fontSize:'0.88rem', marginTop:1, wordBreak:'break-word' }}>
              {msg.message}
            </div>
          </div>
        ))}
        <div ref={bottomRef} />
      </div>
      <div style={{ display:'flex', borderTop:'1px solid var(--border)', background:'var(--bg3)', flexShrink:0 }}>
        <input
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={e => e.key==='Enter' && send()}
          placeholder="Message…"
          maxLength={200}
          style={{ flex:1, padding:'9px 12px', background:'transparent', border:'none', outline:'none', color:'var(--text)', fontSize:'0.88rem', fontFamily:'var(--font-display)' }}
        />
        <button onClick={send} style={{ padding:'9px 14px', background:'transparent', color:input.trim()?'var(--text2)':'var(--text3)', fontSize:'1rem', cursor:'pointer', borderLeft:'1px solid var(--border)', transition:'color 0.15s' }}>→</button>
      </div>
    </div>
  );
}
