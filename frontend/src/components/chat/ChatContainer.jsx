// frontend/src/components/chat/ChatContainer.jsx
import React, { useEffect, useMemo, useRef } from 'react';
import { useChat } from '../../stores/chatStore';
import MessageList from './MessageList';
import MessageInput from './MessageInput';

// Ícones por subpath (evita bug do pacote)
import Wifi from 'lucide-react/dist/esm/icons/wifi';
import WifiOff from 'lucide-react/dist/esm/icons/wifi-off';
import Activity from 'lucide-react/dist/esm/icons/activity';
import RotateCcw from 'lucide-react/dist/esm/icons/rotate-ccw';

export default function ChatContainer() {
  const {
    messages,
    isLoading,
    isConnected,
    initializeChat,
    sendMessage,
    startFreshSession,
    getCurrentAgent,
    getPhase,
    session
  } = useChat();

  const agent = getCurrentAgent();
  const phase = getPhase();

  const messagesEndRef = useRef(null);
  const progress = useMemo(() => {
    if (!messages?.length) return 0;
    const base = Math.min(messages.length * 5, 100);
    return base;
  }, [messages]);

  useEffect(() => {
    initializeChat();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  return (
    <div className="flex flex-col w-full max-w-4xl mx-auto h-[calc(100vh-7rem)] bg-white rounded-2xl shadow-xl overflow-hidden">
      {/* Header */}
      <div className="p-4 border-b bg-gradient-to-r from-blue-600 to-green-500 text-white">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold">VetChatBot</h2>
            <p className="text-xs text-blue-100">Assistência veterinária virtual para cães e gatos</p>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={startFreshSession}
              className="hidden sm:inline-flex items-center gap-2 text-xs bg-white/15 hover:bg-white/25 px-3 py-1.5 rounded-md transition"
              title="Nova sessão"
            >
              <RotateCcw className="w-4 h-4" />
              Nova sessão
            </button>
            <div className={`flex items-center gap-1 text-sm ${isConnected ? 'text-white' : 'text-white/70'}`}>
              {isConnected ? <Wifi className="w-4 h-4" /> : <WifiOff className="w-4 h-4" />}
              <span>{isConnected ? 'Online' : 'Offline'}</span>
            </div>
            <div className="hidden sm:flex items-center gap-1 text-sm text-white/80">
              <Activity className="w-4 h-4" />
              <span className="uppercase">{agent}</span>
              <span className="opacity-60">/</span>
              <span className="capitalize">{phase}</span>
            </div>
            <div className="text-[10px] sm:text-xs text-white/70">ID: {session?.id?.slice(-6) || '—'}</div>
          </div>
        </div>
      </div>

      {/* Corpo do chat */}
      <div className="flex-1 flex flex-col">
        <div className="px-4 py-2">
          <div className="w-full bg-gray-200 rounded-full h-2 overflow-hidden">
            <div
              className="bg-green-500 h-2 transition-all"
              style={{ width: `${progress}%` }}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={progress}
              role="progressbar"
            />
          </div>
          <div className="mt-1 text-right text-xs text-gray-500">{progress}%</div>
        </div>

        <div className="flex-1 overflow-y-auto">
          <MessageList messages={messages} messagesEndRef={messagesEndRef} isLoading={isLoading} />
          <div ref={messagesEndRef} />
        </div>

        <MessageInput onSendMessage={sendMessage} isLoading={isLoading} />
      </div>
    </div>
  );
}
