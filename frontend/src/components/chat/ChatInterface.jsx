// frontend/src/components/chat/ChatInterface.jsx
import React, { useState, useEffect, useRef } from 'react';
import MessageList from './MessageList';
import MessageInput from './MessageInput';
import { Bot } from 'lucide-react';
import { sendChat } from '../../services/chatApi'; // ← novo serviço unificado
import { io } from 'socket.io-client';

const initialMessages = [
  { id: 1, text: 'Olá! Sou o VetChatBot, seu assistente veterinário virtual.', sender: 'bot', timestamp: new Date() }
];

// Persistência de mensagens no localStorage
const loadMessages = () => {
  const savedMessages = localStorage.getItem('chatMessages');
  return savedMessages ? JSON.parse(savedMessages) : initialMessages;
};

const saveMessages = (messages) => {
  localStorage.setItem('chatMessages', JSON.stringify(messages));
};

export default function ChatInterface() {
  const [messages, setMessages] = useState(loadMessages());
  const [isLoading, setIsLoading] = useState(false);
  const messagesEndRef = useRef(null);
  const socket = useRef(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  useEffect(() => {
    saveMessages(messages);
  }, [messages]);

  useEffect(() => {
    socket.current = io(process.env.REACT_APP_SOCKET_URL || 'http://localhost:3000');

    socket.current.on('connect', () => {
      console.log('WebSocket conectado');
    });

    socket.current.on('message', (newMessage) => {
      setMessages((prev) => [...prev, newMessage]);
    });

    return () => {
      socket.current.disconnect();
    };
  }, []);

  const handleSendMessage = async (text) => {
    const newUserMessage = {
      id: `user-${Date.now()}`,
      text,
      sender: 'user',
      timestamp: new Date()
    };

    setMessages((prev) => [...prev, newUserMessage]);
    saveMessages([...messages, newUserMessage]);

    socket.current.emit('message', newUserMessage);

    setIsLoading(true);

    try {
      // Novo contrato: envia um array de mensagens {role, content}
      const { reply } = await sendChat([
        { role: 'user', content: text }
      ]);

      const newBotMessage = {
        id: `bot-${Date.now()}`,
        text: reply || '…',
        sender: 'bot',
        timestamp: new Date()
      };
      setMessages(prev => [...prev, newBotMessage]);

    } catch (error) {
      const newBotMessage = {
        id: `bot-error-${Date.now()}`,
        text: "Desculpe, estou com dificuldades para processar sua solicitação agora. Tente novamente em instantes.",
        sender: 'bot',
        timestamp: new Date()
      };
      setMessages(prev => [...prev, newBotMessage]);
      console.error(error);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex flex-col w-full max-w-2xl h-[calc(100vh-8rem)] md:h-[calc(100vh-10rem)] bg-white/70 rounded-2xl shadow-xl overflow-hidden">
      {/* Header do Chat */}
      <div className="p-4 border-b border-gray-200 bg-gradient-to-r from-blue-600 to-green-500 text-white">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-white/20 rounded-full flex items-center justify-center">
            <Bot className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-lg font-semibold">VetChatBot Assistente</h2>
            <p className="text-xs text-blue-100">Online</p>
          </div>
        </div>
      </div>

      {/* Lista de Mensagens */}
      <MessageList messages={messages} messagesEndRef={messagesEndRef} isLoading={isLoading} />

      {/* Input de Mensagem */}
      <MessageInput onSendMessage={handleSendMessage} isLoading={isLoading} />
    </div>
  );
}
