// backend/src/agents/orchestrator/TriageAgent.js
import { LLMService } from '../../services/LLMService.js';
import { logger, logError } from '../../utils/logger.js';

export class TriageAgent {
  constructor() {
    this.llm = new LLMService();
    this.requiredFields = {
      name: { 
        question: 'Qual é o nome do seu pet? 🐾',
        validation: (value) => value && value.length > 0,
        extracted: false
      },
      species: { 
        question: 'Seu pet é um cão ou um gato? 🐕🐱',
        validation: (value) => {
          const normalized = value?.toLowerCase();
          return ['cão', 'gato', 'canino', 'felino', 'cachorro', 'dog', 'cat'].includes(normalized);
        },
        extracted: false
      },
      breed: { 
        question: 'Qual é a raça? 📋',
        validation: (value) => value && value.length > 0,
        extracted: false
      },
      age: { 
        question: 'Qual é a idade? (ex: 2 anos, 6 meses) 📅',
        validation: (value) => value && value.length > 0,
        extracted: false
      },
      weight: { 
        question: 'Qual é o peso aproximado em kg? ⚖️',
        validation: (value) => {
          const num = parseFloat(value);
          return !isNaN(num) && num > 0 && num < 200;
        },
        extracted: false
      },
      sex: { 
        question: 'É macho ou fêmea? É castrado(a)? ♂️♀️',
        validation: (value) => value && value.length > 0,
        extracted: false
      }
    };
    this.collectedInfo = {};
    this.conversationContext = [];
  }

  async process(message, session) {
    try {
      logger.info(`🔍 TriageAgent processando: ${message.substring(0, 50)}...`);
      
      // Adicionar ao contexto
      this.conversationContext.push(message);
      
      // Usar histórico da sessão se disponível
      const history = session.history || [];
      
      // Extrair informações da mensagem
      const extracted = await this.extractInformation(message, history);
      
      // Atualizar informações coletadas
      for (const [key, value] of Object.entries(extracted)) {
        if (value !== null && value !== undefined && value !== '') {
          this.collectedInfo[key] = value;
          this.requiredFields[key].extracted = true;
          logger.debug(`✅ Campo extraído: ${key} = ${value}`);
        }
      }
      
      // Verificar campos faltantes
      const missingFields = this.getMissingFields();
      if (missingFields.length === 0) {
        // Normalizar dados antes de finalizar
        this.normalizeData();
        logger.info(`✅ Triagem completa para: ${this.collectedInfo.name}`);
        
        // Atualizar petInfo na sessão
        session.petInfo = { ...this.collectedInfo };
        
        return {
          complete: true,
          petInfo: this.collectedInfo,
          response: `✅ Perfeito!
Já tenho todas as informações básicas de ${this.collectedInfo.name}. Agora vamos prosseguir com a consulta especializada!`
        };
      }
      
      // Gerar próxima pergunta de forma inteligente
      const nextQuestion = await this.generateNextQuestion(missingFields[0], history);
      return {
        complete: false,
        response: nextQuestion,
        extractedInfo: extracted,
        missingFields: missingFields,
        progress: this.getProgress()
      };
    } catch (error) {
      logError(error, { function: 'TriageAgent.process', message });
      // Fallback para pergunta direta
      const missingFields = this.getMissingFields();
      if (missingFields.length > 0) {
        return {
          complete: false,
          response: this.requiredFields[missingFields[0]].question,
          missingFields: missingFields
        };
      }
      
      throw error;
    }
  }

  async extractInformation(message, _history) {
    const prompt = `
      Você é um assistente veterinário coletando informações básicas sobre um pet.
      Extraia as seguintes informações da mensagem do usuário:
      - name: Nome do pet
      - species: Espécie (cão/gato/canino/felino/cachorro)
      - breed: Raça
      - age: Idade (pode estar em anos, meses, ou ambos)
      - weight: Peso em kg (extraia apenas o número)
      - sex: Sexo (macho/fêmea) e se é castrado(a)
      
      Mensagem atual: "${message}"
      
      Contexto da conversa: ${this.conversationContext.slice(-3).join(' | ')}
      
      IMPORTANTE:
      - Seja flexível na interpretação (ex: "meu cachorro" = species: "cão")
      - Para peso, extraia apenas o número (ex: "25kg" = 25)
      - Para idade, mantenha o formato original (ex: "2 anos e 3 meses")
      - Use null para informações não encontradas
      
      Retorne APENAS um JSON válido sem formatação ou explicação.
      
      Exemplo de resposta:
      {"name":"Rex","species":"cão","breed":"Labrador","age":"3 anos","weight":"25","sex":"macho castrado"}
    `;
    try {
      const result = await this.llm.generateJSON(prompt);
      // Validar e limpar o resultado
      const cleaned = {};
      for (const [key, value] of Object.entries(result)) {
        if (value !== null && value !== undefined && value !== '' && value !== 'null') {
          cleaned[key] = value;
        }
      }
      
      return cleaned;
    } catch (error) {
      logger.warn('⚠️ Erro ao extrair informações via IA, tentando extração manual...');
      // Tentar extração manual básica
      return this.manualExtraction(message);
    }
  }

  manualExtraction(message) {
    const extracted = {};
    const lowerMessage = message.toLowerCase();
    // Extrair espécie
    if (lowerMessage.includes('cão') || lowerMessage.includes('cachorro') || lowerMessage.includes('dog')) {
      extracted.species = 'cão';
    } else if (lowerMessage.includes('gato') || lowerMessage.includes('felino') || lowerMessage.includes('cat')) {
      extracted.species = 'gato';
    }
    
    // Extrair peso (procurar por números seguidos de kg)
    const weightMatch = message.match(/(\d+(?:[.,]\d+)?)\s*kg/i);
    if (weightMatch) {
      extracted.weight = weightMatch[1].replace(',', '.');
    }
    
    // Extrair idade
    const ageMatch = message.match(/(\d+)\s*(anos?|meses?)/gi);
    if (ageMatch) {
      extracted.age = ageMatch.join(' ');
    }
    
    // Extrair sexo
    if (lowerMessage.includes('macho')) {
      extracted.sex = lowerMessage.includes('castrado') ? 'macho castrado' : 'macho';
    } else if (lowerMessage.includes('fêmea') || lowerMessage.includes('femea')) {
      extracted.sex = lowerMessage.includes('castrada') ? 'fêmea castrada' : 'fêmea';
    }
    
    // Tentar extrair nome (palavras capitalizadas no início)
    const nameMatch = message.match(/\b[A-Z][a-z]+\b/);
    if (nameMatch && !['Cão', 'Gato', 'Macho', 'Fêmea'].includes(nameMatch[0])) {
      extracted.name = nameMatch[0];
    }
    
    return extracted;
  }

  async generateNextQuestion(field, _history) {
    const fieldInfo = this.requiredFields[field];
    const baseQuestion = fieldInfo.question;
    // Contexto personalizado
    let context = '';
    if (this.collectedInfo.name) {
      context = ` do(a) ${this.collectedInfo.name}`;
    }
    
    // Se temos muitas informações, fazer pergunta mais direta
    const progress = this.getProgress();
    if (progress > 60) {
      return `Só mais uma informação${context}: ${baseQuestion}`;
    }
    
    const prompt = `
      Você é um assistente veterinário amigável coletando informações sobre um pet.
      Informação necessária: ${field}
      Pergunta base: ${baseQuestion}
      Contexto: Estamos coletando informações${context}
      Progresso: ${progress}% das informações coletadas
      
      Faça a pergunta de forma natural, amigável e conversacional.
      Use emojis apropriados mas com moderação.
      Mantenha a pergunta curta e clara (máximo 2 linhas).
      Se o usuário parece confuso ou deu informações incompletas, seja mais específico.
      Responda APENAS com a pergunta, sem aspas ou formatação adicional.
    `;
    try {
      const question = await this.llm.generate(prompt);
      return question.trim();
    } catch (error) {
      // Fallback
      return baseQuestion;
    }
  }

  normalizeData() {
    // Normalizar espécie
    if (this.collectedInfo.species) {
      const species = this.collectedInfo.species.toLowerCase();
      this.collectedInfo.species = ['cão', 'cachorro', 'canino', 'dog'].includes(species) 
        ? 'canino' 
        : 'felino';
    }
    
    // Normalizar peso
    if (typeof this.collectedInfo.weight === 'string') {
      this.collectedInfo.weight = parseFloat(this.collectedInfo.weight.replace(',', '.'));
    }
    
    // Capitalizar nome
    if (this.collectedInfo.name) {
      this.collectedInfo.name = this.collectedInfo.name.charAt(0).toUpperCase() + 
                                this.collectedInfo.name.slice(1).toLowerCase();
    }
  }

  getMissingFields() {
    const missing = [];
    for (const [field, info] of Object.entries(this.requiredFields)) {
      if (!this.collectedInfo[field] || !info.validation(this.collectedInfo[field])) {
        missing.push(field);
      }
    }
    return missing;
  }

  getProgress() {
    const total = Object.keys(this.requiredFields).length;
    const collected = Object.keys(this.collectedInfo).filter(key => 
      this.collectedInfo[key] !== null && 
      this.collectedInfo[key] !== undefined && 
      this.collectedInfo[key] !== ''
    ).length;
    return Math.round((collected / total) * 100);
  }

  reset() {
    this.collectedInfo = {};
    this.conversationContext = [];
    for (const field of Object.values(this.requiredFields)) {
      field.extracted = false;
    }
    logger.info('🔄 TriageAgent resetado');
  }

  // Método para verificar se um campo específico está completo
  isFieldComplete(field) {
    return this.collectedInfo[field] && 
           this.requiredFields[field].validation(this.collectedInfo[field]);
  }

  // Método para obter informações coletadas
  getCollectedInfo() {
    return { ...this.collectedInfo };
  }

  // Método para obter campos faltantes com descrições
  getMissingFieldsDetails() {
    return this.getMissingFields().map(field => ({
      field,
      question: this.requiredFields[field].question,
      required: true
    }));
  }
  
  // Método para resetar o estado quando uma nova sessão for iniciada
  resetForSession(sessionId) {
    this.reset();
    logger.info(`🔄 TriageAgent resetado para nova sessão: ${sessionId}`);
  }
}

export default new TriageAgent();