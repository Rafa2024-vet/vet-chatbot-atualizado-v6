// backend/src/agents/subagents/AnamnesisAgent.js
import { LLMService } from '../../services/LLMService.js';
import { logger, logError } from '../../utils/logger.js';

export class AnamnesisAgent {
  constructor(species) {
    this.llm = new LLMService();
    this.species = species; // 'canine' ou 'feline'
    
    // Informações a serem coletadas na anamnese
    this.anamnesisFields = {
      chiefComplaint: {
        question: 'Qual é o principal motivo da consulta? O que está acontecendo com seu pet?',
        required: true,
        extracted: false
      },
      symptomsDuration: {
        question: 'Há quanto tempo você notou esses sintomas?',
        required: true,
        extracted: false
      },
      symptomProgression: {
        question: 'Os sintomas melhoraram, pioraram ou permaneceram estáveis?',
        required: true,
        extracted: false
      },
      appetite: {
        question: 'Como está o apetite do seu pet? Houve alguma mudança recente?',
        required: true,
        extracted: false
      },
      waterConsumption: {
        question: 'Houve alguma mudança na quantidade de água que seu pet bebe?',
        required: true,
        extracted: false
      },
      urination: {
        question: 'Notou alguma alteração na urina ou no hábito de urinar?',
        required: true,
        extracted: false
      },
      defecation: {
        question: 'Como estão as fezes? Houve alguma alteração recente?',
        required: true,
        extracted: false
      },
      activity: {
        question: 'Como está o nível de atividade/energia do seu pet?',
        required: true,
        extracted: false
      },
      previousTreatments: {
        question: 'Já tentou algum tratamento ou medicação para esse problema?',
        required: false,
        extracted: false
      },
      medicalHistory: {
        question: 'Seu pet tem algum histórico médico ou condição pré-existente?',
        required: false,
        extracted: false
      },
      medications: {
        question: 'Seu pet toma alguma medicação regularmente?',
        required: false,
        extracted: false
      },
      vaccinations: {
        question: 'As vacinas do seu pet estão em dia?',
        required: false,
        extracted: false
      },
      diet: {
        question: 'Qual é a alimentação do seu pet? (tipo, marca, quantidade)',
        required: false,
        extracted: false
      },
      environment: {
        question: 'Seu pet vive em ambiente interno, externo ou misto? Tem contato com outros animais?',
        required: false,
        extracted: false
      }
    };
    
    // Critérios de finalização especiais por espécie
    if (species === 'feline') {
      this.anamnesisFields.litterBox = {
        question: 'Houve alguma mudança no comportamento de uso da caixa de areia?',
        required: true,
        extracted: false
      };
      this.anamnesisFields.grooming = {
        question: 'Você notou alguma mudança no comportamento de limpeza/lambedura?',
        required: true,
        extracted: false
      };
    } else if (species === 'canine') {
      this.anamnesisFields.walking = {
        question: 'Notou alguma alteração durante os passeios ou caminhadas?',
        required: true,
        extracted: false
      };
      this.anamnesisFields.breathing = {
        question: 'Notou alguma alteração na respiração (ofegante, tosse, espirros)?',
        required: true,
        extracted: false
      };
    }
    
    this.collectedInfo = {};
    this.conversationContext = [];
    this.currentFieldIndex = 0;
    this.requiredFieldsCompleted = false;
    
    logger.info(`📋 AnamnesisAgent (${species}) inicializado`);
  }
  
  async process(message, session) {
    try {
      // Adicionar ao contexto
      this.conversationContext.push(message);
      
      // Se for a primeira mensagem, dar boas vindas
      if (this.conversationContext.length === 1) {
        return this.getWelcomeMessage(session);
      }
      
      // Extrair informações da mensagem
      const extractedInfo = await this.extractInformation(message, session);
      
      // Atualizar informações coletadas
      for (const [key, value] of Object.entries(extractedInfo)) {
        if (value && value.trim() !== '') {
          this.collectedInfo[key] = value;
          if (this.anamnesisFields[key]) {
            this.anamnesisFields[key].extracted = true;
          }
        }
      }
      
      // Verificar se já temos informações suficientes
      const missingRequiredFields = this.getMissingRequiredFields();
      
      if (missingRequiredFields.length === 0 && !this.requiredFieldsCompleted) {
        // Todos os campos obrigatórios foram preenchidos
        this.requiredFieldsCompleted = true;
        
        // Perguntar se há mais informações a serem adicionadas
        return {
          response: `Obrigado pelas informações! Já tenho os dados principais sobre a condição de ${session.petInfo.name}. Há mais algum sintoma ou informação importante que você gostaria de adicionar antes de prosseguirmos para a análise?`,
          complete: false,
          data: this.collectedInfo,
          progress: this.getProgress()
        };
      }
      
      // Se todos os campos obrigatórios estão preenchidos e o usuário já deu informações adicionais
      if (this.requiredFieldsCompleted && this.conversationContext.length > 3) {
        // Finalizar anamnese
        return await this.finalizeAnamnesis(session);
      }
      
      // Determinar próxima pergunta
      return await this.getNextQuestion(missingRequiredFields, session);
      
    } catch (error) {
      logError(error, { 
        function: 'AnamnesisAgent.process', 
        species: this.species,
        message: message.substring(0, 100)
      });
      
      // Fallback - fazer a próxima pergunta diretamente
      const missingFields = this.getMissingRequiredFields();
      if (missingFields.length > 0) {
        const nextField = missingFields[0];
        return {
          response: this.anamnesisFields[nextField].question,
          complete: false,
          progress: this.getProgress()
        };
      }
      
      // Se não há campos faltando, finalizar
      return {
        response: 'Obrigado pelas informações! Agora vamos analisar o que pode estar acontecendo com seu pet.',
        complete: true,
        data: this.collectedInfo
      };
    }
  }
  
  async extractInformation(message, session) {
    const fields = Object.keys(this.anamnesisFields)
      .map(key => `- ${key}: ${this.anamnesisFields[key].question}`)
      .join('\n');
    
    const prompt = `
    Você é um veterinário especialista em ${this.species === 'canine' ? 'cães' : 'gatos'} realizando uma anamnese.
    
    Informações do pet:
    - Nome: ${session.petInfo.name || 'Não informado'}
    - Espécie: ${this.species === 'canine' ? 'Cão' : 'Gato'}
    - Raça: ${session.petInfo.breed || 'Não informada'}
    - Idade: ${session.petInfo.age || 'Não informada'}
    - Sexo: ${session.petInfo.sex || 'Não informado'}
    - Peso: ${session.petInfo.weight ? `${session.petInfo.weight} kg` : 'Não informado'}
    
    Mensagem do tutor: "${message}"
    
    Contexto da conversa anterior:
    ${this.conversationContext.slice(-3).join(' | ')}
    
    Você está coletando as seguintes informações para a anamnese:
    ${fields}
    
    Extraia APENAS as informações mencionadas pelo tutor que correspondem aos campos acima.
    Seja flexível na interpretação e não invente informações.
    
    Responda APENAS com um JSON no seguinte formato:
    {
      "campo1": "informação extraída ou null",
      "campo2": "informação extraída ou null"
    }
    `;
    
    try {
      const result = await this.llm.generateJSON(prompt, { temperature: 0.3 });
      
      // Filtrar apenas campos não vazios
      const filtered = {};
      for (const [key, value] of Object.entries(result)) {
        if (value && value !== 'null' && value !== null && value.trim() !== '') {
          filtered[key] = value;
        }
      }
      
      return filtered;
    } catch (error) {
      logger.warn(`⚠️ Erro ao extrair informações da anamnese: ${error.message}`);
      return {}; // Objeto vazio em caso de erro
    }
  }
  
  async getWelcomeMessage(session) {
    const welcomePrompt = `
    Você é um veterinário especialista em ${this.species === 'canine' ? 'cães' : 'gatos'} iniciando uma consulta.
    
    Informações do pet:
    - Nome: ${session.petInfo.name || 'Não informado'}
    - Espécie: ${this.species === 'canine' ? 'Cão' : 'Gato'}
    - Raça: ${session.petInfo.breed || 'Não informada'}
    - Idade: ${session.petInfo.age || 'Não informada'}
    - Sexo: ${session.petInfo.sex || 'Não informado'}
    - Peso: ${session.petInfo.weight ? `${session.petInfo.weight} kg` : 'Não informado'}
    
    Crie uma mensagem de boas-vindas amigável para iniciar a consulta. 
    Apresente-se como especialista em ${this.species === 'canine' ? 'cães' : 'gatos'} e pergunte qual é o principal motivo da consulta.
    
    Seja breve (máximo 3 linhas) e profissional, mas amigável.
    `;
    
    try {
      const welcomeMessage = await this.llm.generate(welcomePrompt, { temperature: 0.7 });
      
      return {
        response: welcomeMessage,
        complete: false,
        progress: 0
      };
    } catch (error) {
      // Fallback
      return {
        response: `Olá! Sou o especialista em ${this.species === 'canine' ? 'cães' : 'gatos'} do VetChatBot. Qual é o principal motivo da consulta para ${session.petInfo.name || 'seu pet'} hoje?`,
        complete: false,
        progress: 0
      };
    }
  }
  
  async getNextQuestion(missingFields, session) {
    // Se não há campos faltando, finalizar
    if (missingFields.length === 0) {
      return await this.finalizeAnamnesis(session);
    }
    
    // Obter próximo campo
    const nextField = missingFields[0];
    const baseQuestion = this.anamnesisFields[nextField].question;
    
    // Contextualizar a pergunta
    const contextPrompt = `
    Você é um veterinário especialista em ${this.species === 'canine' ? 'cães' : 'gatos'} realizando uma consulta.
    
    Informações do pet:
    - Nome: ${session.petInfo.name || 'Não informado'}
    
    Contexto da conversa:
    ${this.conversationContext.slice(-2).join(' | ')}
    
    Você precisa perguntar sobre: "${baseQuestion}"
    
    Reformule esta pergunta de forma natural e conversacional, como um veterinário real faria.
    Considere o contexto da conversa anterior para tornar o fluxo mais natural.
    Seja breve (máximo 2 linhas) e profissional, mas amigável.
    
    Responda APENAS com a pergunta reformulada, sem aspas ou explicações adicionais.
    `;
    
    try {
      const question = await this.llm.generate(contextPrompt, { temperature: 0.7 });
      
      return {
        response: question,
        complete: false,
        field: nextField,
        progress: this.getProgress()
      };
    } catch (error) {
      // Fallback para pergunta direta
      return {
        response: baseQuestion,
        complete: false,
        field: nextField,
        progress: this.getProgress()
      };
    }
  }
  
  async finalizeAnamnesis(session) {
    // Resumir informações coletadas
    const summaryPrompt = `
    Você é um veterinário especialista em ${this.species === 'canine' ? 'cães' : 'gatos'} finalizando uma anamnese.
    
    Informações coletadas para ${session.petInfo.name || 'o pet'}:
    ${Object.entries(this.collectedInfo)
    .map(([key, value]) => `- ${key}: ${value}`)
    .join('\n')}
    
    Crie uma mensagem breve de conclusão da anamnese:
    1. Agradeça pelas informações detalhadas
    2. Mencione que você fará uma análise dos sintomas descritos
    3. Indique que o próximo passo será avaliar possíveis diagnósticos
    
    Seja breve (máximo 3-4 linhas), profissional e empático.
    `;
    
    try {
      const summary = await this.llm.generate(summaryPrompt, { temperature: 0.7 });
      
      // Adicionar um campo resumindo os principais sintomas
      this.collectedInfo.summary = await this.generateSummary();
      
      logger.info(`✅ Anamnese completa para ${session.petInfo.name || 'pet'} (${this.species})`);
      
      return {
        response: summary,
        complete: true,
        data: this.collectedInfo
      };
    } catch (error) {
      // Fallback
      return {
        response: `Obrigado por fornecer todas essas informações importantes sobre ${session.petInfo.name || 'seu pet'}. Agora vou analisar os sintomas e apresentar possíveis diagnósticos.`,
        complete: true,
        data: this.collectedInfo
      };
    }
  }
  
  async generateSummary() {
    const summaryPrompt = `
    Você é um veterinário especialista em ${this.species === 'canine' ? 'cães' : 'gatos'}.
    
    Com base nas seguintes informações coletadas durante a anamnese:
    ${Object.entries(this.collectedInfo)
    .map(([key, value]) => `- ${key}: ${value}`)
    .join('\n')}
    
    Crie um resumo clínico conciso (máximo 4 linhas) dos principais sintomas e achados.
    Este resumo será usado por outros veterinários para entender rapidamente o caso.
    Use terminologia médica apropriada.
    `;
    
    try {
      return await this.llm.generate(summaryPrompt, { temperature: 0.3 });
    } catch (error) {
      // Fallback - resumo simples
      return `Paciente apresentando ${this.collectedInfo.chiefComplaint || 'sintomas não específicos'} há ${this.collectedInfo.symptomsDuration || 'período indeterminado'}.`;
    }
  }
  
  getMissingRequiredFields() {
    const missing = [];
    
    for (const [field, info] of Object.entries(this.anamnesisFields)) {
      if (info.required && (!this.collectedInfo[field] || !info.extracted)) {
        missing.push(field);
      }
    }
    
    return missing;
  }
  
  getProgress() {
    const totalRequired = Object.values(this.anamnesisFields)
      .filter(info => info.required)
      .length;
      
    const completedRequired = Object.entries(this.anamnesisFields)
      .filter(([_field, info]) => info.required && info.extracted)
      .length;
      
    return Math.round((completedRequired / totalRequired) * 100);
  }
  
  reset() {
    this.collectedInfo = {};
    this.conversationContext = [];
    this.requiredFieldsCompleted = false;
    
    // Resetar estado de extração
    for (const field in this.anamnesisFields) {
      this.anamnesisFields[field].extracted = false;
    }
    
    logger.info(`🔄 AnamnesisAgent (${this.species}) resetado`);
  }
}

export default AnamnesisAgent;