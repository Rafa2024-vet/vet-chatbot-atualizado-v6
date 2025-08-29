// backend/models/Conversation.js
import mongoose from 'mongoose';

const messageSchema = new mongoose.Schema({
  sender: {
    type: String,
    enum: ['user', 'bot'],
    required: true
  },
  text: {
    type: String,
    required: true
  },
  timestamp: {
    type: Date,
    default: Date.now
  }
});

const conversationSchema = new mongoose.Schema({
  sessionId: {
    type: String,
    required: true,
    unique: true
  },
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: false
  },
  messages: [messageSchema],
  createdAt: {
    type: Date,
    default: Date.now
  }
});

// Adicionar índices eficientes para consultas rápidas
conversationSchema.index({ sessionId: 1 }, { unique: true });
conversationSchema.index({ userId: 1 });
conversationSchema.index({ createdAt: -1 });

// Garantir validações robustas
conversationSchema.path('messages').validate(function (messages) {
  return messages.length > 0;
}, 'A conversa deve conter pelo menos uma mensagem.');

const Conversation = mongoose.model('Conversation', conversationSchema);

export default Conversation;
