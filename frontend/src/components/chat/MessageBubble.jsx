// frontend/src/components/chat/MessageBubble.jsx
import React from 'react';
import { motion } from 'framer-motion';
import { FileDown, AlertTriangle, CheckCircle } from 'lucide-react';
import AgentAvatar from './AgentAvatar';

const MessageBubble = ({ message, showAvatar = true, agentType }) => {
  const isUser = message.role === 'user';
  const isError = message.isError;
  
  // Processar conteúdo para detectar URLs e formatação
  const processMessageContent = (content) => {
    if (!content) return '';
    
    // Quebrar em parágrafos
    const paragraphs = content.split('\n\n');
    
    return paragraphs.map((paragraph, index) => {
      // Detectar listas
      if (paragraph.includes('•') || paragraph.includes('-')) {
        const items = paragraph.split(/[•-]/).filter(item => item.trim());
        return (
          <ul key={index} className="list-disc list-inside space-y-1 my-2">
            {items.map((item, itemIndex) => (
              <li key={itemIndex} className="text-sm">{item.trim()}</li>
            ))}
          </ul>
        );
      }
      
      // Detectar URLs
      const urlRegex = /(https?:\/\/[^\s]+)/g;
      const parts = paragraph.split(urlRegex);
      
      return (
        <p key={index} className="mb-2 last:mb-0">
          {parts.map((part, partIndex) => {
            if (urlRegex.test(part)) {
              return (
                <a
                  key={partIndex}
                  href={part}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-blue-600 hover:text-blue-800 underline"
                >
                  {part}
                </a>
              );
            }
            return part;
          })}
        </p>
      );
    });
  };

  return (
    <div className={`flex ${isUser ? 'justify-end' : 'justify-start'} mb-4`}>
      {/* Avatar do agente (lado esquerdo) */}
      {!isUser && showAvatar && (
        <div className="mr-3 flex-shrink-0">
          <AgentAvatar agentType={agentType || 'triage'} size="sm" showLabel={false} />
        </div>
      )}
      
      {/* Conteúdo da mensagem */}
      <motion.div
        initial={{ opacity: 0, y: 10, scale: 0.95 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.3, ease: "easeOut" }}
        className={`max-w-[80%] md:max-w-[70%] rounded-2xl px-4 py-3 shadow-sm ${
          isUser
            ? 'bg-gradient-to-r from-blue-600 to-blue-700 text-white rounded-tr-md'
            : isError
            ? 'bg-red-50 border border-red-200 text-red-800 rounded-tl-md'
            : 'bg-white border border-gray-200 text-gray-800 rounded-tl-md'
        }`}
      >
        {/* Ícone de status para mensagens especiais */}
        {isError && (
          <div className="flex items-center mb-2">
            <AlertTriangle className="w-4 h-4 text-red-600 mr-2" />
            <span className="text-sm font-medium text-red-600">Erro</span>
          </div>
        )}

        {/* Conteúdo da mensagem */}
        <div className={`text-sm leading-relaxed ${isUser ? 'text-white' : 'text-gray-800'}`}>
          {processMessageContent(message.content)}
        </div>

        {/* Ações especiais (como botão de download) */}
        {message.action === 'download_report' && message.reportUrl && (
          <motion.div
            className="mt-3 pt-3 border-t border-gray-200"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
          >
            <button 
              className="inline-flex items-center px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded-lg text-sm font-medium transition-colors duration-200 shadow-sm hover:shadow-md"
              onClick={() => window.open(message.reportUrl, '_blank')}
            >
              <FileDown className="w-4 h-4 mr-2" />
              Baixar Relatório PDF
            </button>
          </motion.div>
        )}

        {/* Indicador de mensagem processada com sucesso */}
        {message.action === 'consultation_complete' && (
          <div className="flex items-center mt-2 pt-2 border-t border-gray-200">
            <CheckCircle className="w-4 h-4 text-green-600 mr-2" />
            <span className="text-sm text-green-600 font-medium">Consulta concluída</span>
          </div>
        )}

        {/* Timestamp */}
        <div className={`text-xs mt-2 ${
          isUser ? 'text-blue-200' : 'text-gray-500'
        }`}>
          {message.timestamp ? new Date(message.timestamp).toLocaleTimeString('pt-BR', {
            hour: '2-digit',
            minute: '2-digit'
          }) : ''}
        </div>
      </motion.div>

      {/* Avatar do usuário (lado direito) */}
      {isUser && showAvatar && (
        <div className="ml-3 flex-shrink-0">
          <div className="w-8 h-8 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center">
            <span className="text-sm font-semibold">
              {message.userName?.charAt(0)?.toUpperCase() || 'U'}
            </span>
          </div>
        </div>
      )}
    </div>
  );
};

export default MessageBubble;