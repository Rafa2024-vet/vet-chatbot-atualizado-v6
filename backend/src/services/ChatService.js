class ChatService {
  static generateResponse({ prompt, model }) {
    return Promise.resolve({ response: `Generated response for prompt: ${prompt} using model: ${model}` });
  }
}

export default ChatService;
