// backend/src/controllers/chat.controller.js
import ChatService from '../services/ChatService.js';

export async function complete(req, res, next) {
  try {
    const { prompt, model, temperature, system, context } = req.body;
    const result = await ChatService.generateResponse({ prompt, model, temperature, system, context });
    res.json(result);
  } catch (err) {
    next(err);
  }
}
