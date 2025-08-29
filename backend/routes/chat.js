// backend/routes/chat.js
import express from 'express';
import Groq from 'groq-sdk';
// import Conversation from '../models/conversation.js'; // Descomente quando precisar

const router = express.Router();

// Inicializa o cliente da Groq com a sua chave de API
const groq = new Groq({
  apiKey: process.env.GROQ_API_KEY
});

// Endpoint principal do chat
router.post('/', async (req, res) => {
  const { message, conversationId: _conversationId } = req.body;

  if (!message) {
    return res.status(400).json({ error: 'A mensagem é obrigatória.' });
  }

  try {
    // Definição do "papel" do assistente de IA
    const systemPrompt = 'Você é o VetChatBot, um assistente veterinário especializado e amigável. Seu objetivo é fornecer orientações preliminares, seguras e úteis para tutores de animais. Você deve sempre enfatizar que suas respostas não substituem uma consulta veterinária profissional. Responda em português brasileiro.';

    // Busca o histórico da conversa (opcional, mas recomendado)
    // Para simplificar, vamos manter apenas a mensagem atual por enquanto.

    const chatCompletion = await groq.chat.completions.create({
      messages: [
        {
          role: 'system',
          content: systemPrompt
        },
        {
          role: 'user',
          content: message
        }
      ],
      model: 'llama3-8b-8192', // Um modelo rápido e eficiente
      temperature: 0.7,
      max_tokens: 1024
    });

    const botResponse = chatCompletion.choices[0]?.message?.content || 'Desculpe, não consegui gerar uma resposta.';

    // Aqui você pode adicionar a lógica para salvar a conversa no MongoDB
    // await Conversation.findOneAndUpdate(...)

    res.json({ reply: botResponse });

  } catch (error) {
    console.error('❌ Erro ao chamar a API da Groq:', error);
    res.status(500).json({ error: 'Desculpe, estou com dificuldades para processar sua solicitação no momento.' });
  }
});

export default router;