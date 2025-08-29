// backend/src/services/ConversationService.js
import Conversation from '../../../models/Conversation.js';
import { logger } from '../utils/logger.js';

export const saveMessage = async (sessionId, userId, role, text) => {
  try {
    let conversation = await Conversation.findOne({ sessionId });

    if (!conversation) {
      conversation = new Conversation({
        sessionId,
        userId,
        messages: [],
        createdAt: new Date()
      });
    }

    conversation.messages.push({
      sender: role,
      text,
      timestamp: new Date()
    });

    await conversation.save();
    logger.info(`💾 Mensagem salva no histórico da sessão ${sessionId}`);
  } catch (error) {
    logger.warn(`⚠️ Erro ao salvar mensagem da sessão ${sessionId}:`, error.message);
  }
};

export const getConversation = async (sessionId) => {
  try {
    const conversation = await Conversation.findOne({ sessionId });
    return conversation?.messages || [];
  } catch (error) {
    logger.warn(`⚠️ Erro ao buscar histórico da sessão ${sessionId}:`, error.message);
    return [];
  }
};
