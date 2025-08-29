// backend/src/services/LLMService.js
import axios from 'axios';
import NodeCache from 'node-cache';
import CircuitBreaker from 'opossum';
import { logger, logAIRequest, logError } from '../utils/logger.js';

export class LLMService {
  constructor() {
    this.ollamaUrl = process.env.OLLAMA_URL || 'http://localhost:11434';
    this.openAIUrl = process.env.OPENAI_URL || 'https://api.openai.com/v1';
    this.model = process.env.LLM_MODEL || 'llama3.2';
    this.cache = new NodeCache({ stdTTL: 600 }); // Cache por 10 minutos
    this.isAvailable = false;
    this.modelInfo = null;
    this.requestCount = 0;
    this.errorCount = 0;

    // Configurar Circuit Breaker
    this.breaker = new CircuitBreaker(this.generateWithFallback.bind(this), {
      timeout: 30000, // Tempo limite para chamadas
      errorThresholdPercentage: 50, // Abrir o circuito após 50% de falhas
      resetTimeout: 60000, // Tempo para tentar reabrir o circuito
    });

    this.breaker.on('open', () => {
      logger.warn('⚠️ Circuito aberto: muitas falhas detectadas');
    });

    this.breaker.on('close', () => {
      logger.info('✅ Circuito fechado: serviço restaurado');
    });

    // Verificar disponibilidade na inicialização
    this.checkAvailability();
  }

  async checkAvailability() {
    try {
      const response = await axios.get(`${this.ollamaUrl}/api/tags`, {
        timeout: 5000
      });
      
      this.isAvailable = true;
      const models = response.data.models || [];
      
      // Verificar se o modelo preferido está disponível
      const availableModel = models.find(m => 
        m.name.includes(this.model) || 
        m.name.includes('llama3.2') || 
        m.name.includes('mistral')
      );
      
      if (availableModel) {
        this.model = availableModel.name;
        this.modelInfo = availableModel;
        logger.info(`✅ Ollama disponível com modelo: ${this.model}`);
      } else {
        logger.warn(`⚠️ Modelo ${this.model} não encontrado. Modelos disponíveis:`, 
          models.map(m => m.name).join(', '));
        
        // Usar o primeiro modelo disponível
        if (models.length > 0) {
          this.model = models[0].name;
          this.modelInfo = models[0];
          logger.info(`Usando modelo alternativo: ${this.model}`);
        }
      }
      
    } catch (error) {
      logger.error('❌ Ollama não está disponível:', error.message);
      this.isAvailable = false;
    }
  }

  async generate(prompt, options = {}) {
    try {
      return await this.breaker.fire(prompt, options);
    } catch (error) {
      logError(error, { function: 'LLMService.generate', model: this.model });
      return this.getFallbackResponse(prompt);
    }
  }

  async generateWithFallback(prompt, options = {}) {
    try {
      // Tentar gerar resposta com Ollama
      if (this.isAvailable) {
        return await this.generateWithOllama(prompt, options);
      }

      // Fallback para OpenAI
      return await this.generateWithOpenAI(prompt, options);
    } catch (error) {
      throw new Error('Todos os provedores de IA falharam');
    }
  }

  async generateWithOllama(prompt, options) {
    const config = {
      model: this.model,
      prompt: this.enhancePrompt(prompt),
      stream: false,
      options: {
        temperature: options.temperature || 0.7,
        top_p: options.top_p || 0.9,
        top_k: options.top_k || 40,
        num_predict: options.max_tokens || 1000,
        stop: options.stop || [],
        ...options,
      },
    };

    const response = await axios.post(
      `${this.ollamaUrl}/api/generate`,
      config,
      {
        timeout: options.timeout || 30000,
        headers: {
          'Content-Type': 'application/json',
        },
      }
    );

    return response.data.response;
  }

  async generateWithOpenAI(prompt, options) {
    const config = {
      model: options.model || 'text-davinci-003',
      prompt,
      max_tokens: options.max_tokens || 1000,
      temperature: options.temperature || 0.7,
      top_p: options.top_p || 0.9,
      frequency_penalty: options.frequency_penalty || 0,
      presence_penalty: options.presence_penalty || 0,
    };

    const response = await axios.post(
      `${this.openAIUrl}/completions`,
      config,
      {
        timeout: options.timeout || 30000,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
        },
      }
    );

    return response.data.choices[0].text;
  }

  async generateJSON(prompt, options = {}) {
    try {
      const jsonPrompt = `
        ${prompt}
        
        IMPORTANTE: 
        - Responda APENAS com um JSON válido
        - Não inclua explicações, comentários ou formatação markdown
        - Não use aspas ao redor do JSON
        - O JSON deve ser válido e parseável
        
        Exemplo de formato esperado:
        {"campo1": "valor1", "campo2": ["item1", "item2"], "campo3": 123}
      `;

      const response = await this.generate(jsonPrompt, {
        ...options,
        temperature: 0.3, // Menor temperatura para respostas mais consistentes
        top_p: 0.8
      });
      
      // Limpar e extrair JSON
      let jsonStr = response;
      
      // Remover possível markdown
      jsonStr = jsonStr.replace(/```json\s*/gi, '');
      jsonStr = jsonStr.replace(/```\s*/g, '');
      jsonStr = jsonStr.trim();
      
      // Encontrar o JSON na resposta
      const jsonMatch = jsonStr.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        jsonStr = jsonMatch[0];
      }

      try {
        const parsed = JSON.parse(jsonStr);
        return parsed;
      } catch (parseError) {
        logger.warn('⚠️ Erro ao parsear JSON, tentando corrigir...', parseError.message);
        
        // Tentar corrigir JSON comum
        jsonStr = this.fixCommonJSONErrors(jsonStr);
        
        try {
          return JSON.parse(jsonStr);
        } catch {
          // Retornar estrutura padrão
          return this.getDefaultJSONResponse();
        }
      }

    } catch (error) {
      logError(error, { function: 'LLMService.generateJSON' });
      return this.getDefaultJSONResponse();
    }
  }

  enhancePrompt(prompt) {
    // Adicionar contexto veterinário se necessário
    if (!prompt.includes('veterinár') && !prompt.includes('pet') && !prompt.includes('animal')) {
      return prompt;
    }
    
    return `Como um assistente veterinário especializado e experiente:\n\n${prompt}`;
  }

  getCacheKey(prompt, options) {
    const key = `${this.model}:${prompt.substring(0, 100)}:${JSON.stringify(options)}`;
    return key.replace(/[^a-zA-Z0-9]/g, '_').substring(0, 250);
  }

  fixCommonJSONErrors(jsonStr) {
    // Corrigir aspas simples
    jsonStr = jsonStr.replace(/'/g, '"');
    
    // Corrigir trailing commas
    jsonStr = jsonStr.replace(/,\s*}/g, '}');
    jsonStr = jsonStr.replace(/,\s*]/g, ']');
    
    // Adicionar aspas em chaves não quotadas
    jsonStr = jsonStr.replace(/(\w+):/g, '"$1":');
    
    // Corrigir valores booleanos e null
    jsonStr = jsonStr.replace(/:\s*True/gi, ': true');
    jsonStr = jsonStr.replace(/:\s*False/gi, ': false');
    jsonStr = jsonStr.replace(/:\s*None/gi, ': null');
    
    return jsonStr;
  }

  getFallbackResponse(prompt) {
    const lowerPrompt = prompt.toLowerCase();
    
    // Respostas específicas para contextos veterinários
    if (lowerPrompt.includes('sintoma') || lowerPrompt.includes('doente')) {
      return 'Por favor, descreva os sintomas que seu pet está apresentando. Quanto mais detalhes, melhor poderei ajudar.';
    }
    
    if (lowerPrompt.includes('emergência') || lowerPrompt.includes('urgente')) {
      return 'Se é uma emergência, procure imediatamente um veterinário ou hospital veterinário 24h. Enquanto isso, mantenha o animal calmo e confortável.';
    }
    
    if (lowerPrompt.includes('nome') || lowerPrompt.includes('pet')) {
      return 'Por favor, me diga o nome do seu pet para que eu possa personalizar o atendimento.';
    }
    
    if (lowerPrompt.includes('idade')) {
      return 'Qual é a idade do seu pet? Isso é importante para avaliar os sintomas adequadamente.';
    }
    
    if (lowerPrompt.includes('vacina')) {
      return 'É importante manter as vacinas em dia. Quando foi a última vacinação do seu pet?';
    }
    
    // Resposta genérica
    return 'Entendi. Pode me dar mais detalhes sobre isso? Quanto mais informações, melhor poderei ajudar você e seu pet.';
  }

  getDefaultJSONResponse() {
    return {
      response: 'Desculpe, não consegui processar completamente sua mensagem. Pode reformular ou fornecer mais detalhes?',
      complete: false,
      extracted_info: {},
      error: true
    };
  }

  async testConnection() {
    try {
      const response = await axios.get(`${this.ollamaUrl}/api/tags`, {
        timeout: 3000
      });
      return {
        available: true,
        models: response.data.models || [],
        currentModel: this.model
      };
    } catch (error) {
      return {
        available: false,
        error: error.message
      };
    }
  }

  getStats() {
    return {
      requestCount: this.requestCount,
      errorCount: this.errorCount,
      cacheSize: this.cache.keys().length,
      isAvailable: this.isAvailable,
      model: this.model,
      modelInfo: this.modelInfo
    };
  }
}

export default LLMService;