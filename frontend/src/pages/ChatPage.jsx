// frontend/src/pages/ChatPage.jsx
import React, { useEffect } from 'react';
import { Toaster } from 'react-hot-toast';
import ChatContainer from '../components/chat/ChatContainer';
import { useChat } from '../stores/chatStore';
import { motion } from 'framer-motion';

const ChatPage = () => {
  const { initializeChat } = useChat();
  
  useEffect(() => {
    // Inicializar chat quando a página carregar
    initializeChat();
    
    // Perguntar antes de sair/recarregar a página
    const handleBeforeUnload = (e) => {
      e.preventDefault();
      e.returnValue = '';
      return '';
    };
    
    window.addEventListener('beforeunload', handleBeforeUnload);
    
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [initializeChat]);
  
  return (
    <div className="bg-gradient-to-br from-blue-50 to-indigo-50 min-h-screen p-4">
      <Toaster position="top-right" />
      
      <div className="max-w-5xl mx-auto">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="mb-6 text-center"
        >
          <h1 className="text-3xl font-bold text-blue-800">
            VetChatBot
          </h1>
          <p className="text-blue-600">
            Assistência veterinária virtual para cães e gatos
          </p>
        </motion.div>
        
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.2 }}
          className="h-[calc(100vh-150px)] max-h-[800px]"
        >
          <ChatContainer />
        </motion.div>
        
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.5, delay: 0.4 }}
          className="mt-4 text-center text-sm text-gray-500"
        >
          <p>
            VetChatBot não substitui uma consulta veterinária presencial.
            Em caso de emergência, procure imediatamente um médico veterinário.
          </p>
        </motion.div>
      </div>
    </div>
  );
};

export default ChatPage;