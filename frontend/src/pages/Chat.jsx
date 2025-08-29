// frontend/src/pages/Chat.jsx
import React from 'react';
import ChatContainer from '../components/chat/ChatContainer';

export default function Chat() {
  return (
    <main className="w-full min-h-[calc(100vh-4rem)] flex items-center justify-center p-4 bg-gradient-to-br from-slate-100 to-slate-200">
      <ChatContainer />
    </main>
  );
}
