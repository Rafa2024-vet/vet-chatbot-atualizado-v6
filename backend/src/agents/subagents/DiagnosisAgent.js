// backend/src/agents/subagents/DiagnosisAgent.js
import { LLMService } from '../../services/LLMService.js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { logger, logError } from '../../utils/logger.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export class DiagnosisAgent {
  constructor(species) {
    this.llm = new LLMService();
    this.species = species; // 'canine' ou 'feline'
    
    // Carregar base de conhecimento
    this.knowledgeBase = this.loadKnowledgeBase();
    
    // Estado da conversa
    this.conversationContext = [];
    this.diagnosisData = {
      possibleDiagnoses: [],
      differentialDiagnoses: [],
      recommendedTests: [],
      urgencyLevel: 'normal', // 'emergency', 'urgent', 'normal', 'low'
      confidence: 'medium', // 'high', 'medium', 'low'
      notes: ''
    };
    
    this.diagnosisComplete = false;
    
    logger.info(`🔍 DiagnosisAgent (${species}) inicializado`);
  }
  
  loadKnowledgeBase() {
    try {
      // Caminho para a base de conhecimento
      const knowledgePath = path.join(__dirname, `../../knowledge/${this.species}`);
      
      // Verificar se existe diretório de conhecimento
      if (!fs.existsSync(knowledgePath)) {
        logger.warn(`⚠️ Diretório de conhecimento não encontrado: ${knowledgePath}`);
        return {};
      }
      
      // Carregar arquivos de conhecimento
      const knowledgeBase = {};
      
      // Doenças
      const diseasesPath = path.join(knowledgePath, 'diseases.json');
      if (fs.existsSync(diseasesPath)) {
        knowledgeBase.diseases = JSON.parse(fs.readFileSync(diseasesPath, 'utf-8'));
      }
      
      // Sintomas
      const symptomsPath = path.join(knowledgePath, 'symptoms.json');
      if (fs.existsSync(symptomsPath)) {
        knowledgeBase.symptoms = JSON.parse(fs.readFileSync(symptomsPath, 'utf-8'));
      }
      
      logger.info(`📚 Base de conhecimento ${this.species} carregada`);
      return knowledgeBase;
    } catch (error) {
      logError(error, { function: 'DiagnosisAgent.loadKnowledgeBase' });
      return {}; // Base vazia em caso de erro
    }
  }
  
  async process(message, session) {
    try {
      // Adicionar mensagem ao contexto
      this.conversationContext.push(message);
      
      // Se já completou o diagnóstico, apenas responder com detalhes adicionais
      if (this.diagnosisComplete) {
        return await this.handleFollowUpQuestions(message, session);
      }
      
      // Se primeira mensagem, iniciar diagnóstico
      if (this.conversationContext.length === 1) {
        return await this.startDiagnosis(session);
      }
      
      // Processar diagnóstico com base na anamnese
      return await this.processDiagnosis(message, session);
    } catch (error) {
      logError(error, { 
        function: 'DiagnosisAgent.process', 
        species: this.species,
        message: message.substring(0, 100)
      });
      
      // Resposta de fallback
      return {
        response: 'Desculpe, tive um problema ao analisar os sintomas. Você poderia resumir os principais sintomas que seu pet está apresentando para que eu possa tentar novamente?',
        complete: false,
        error: true
      };
    }
  }
  
  async startDiagnosis(session) {
    const anamnesisData = session.consultationData?.anamnesis || {};
    
    // Verificar se temos dados suficientes para diagnóstico
    if (!anamnesisData.chiefComplaint) {
      return {
        response: `Para que eu possa fazer uma análise adequada, preciso saber qual é o principal problema que ${session.petInfo.name} está enfrentando. Pode me descrever os sintomas principais?`,
        complete: false
      };
    }
    
    // Mensagem de início do diagnóstico
    const startPrompt = `
    Você é um veterinário especialista em ${this.species === 'canine' ? 'cães' : 'gatos'} iniciando uma análise diagnóstica.
    
    Informações do pet:
    - Nome: ${session.petInfo.name}
    - Espécie: ${this.species === 'canine' ? 'Cão' : 'Gato'}
    - Raça: ${session.petInfo.breed || 'Não informada'}
    - Idade: ${session.petInfo.age || 'Não informada'}
    - Sexo: ${session.petInfo.sex || 'Não informado'}
    
    Anamnese:
    ${Object.entries(anamnesisData)
    .map(([key, value]) => `- ${key}: ${value}`)
    .join('\n')}
    
    Crie uma mensagem introdutória para iniciar a fase de diagnóstico. Mencione que você irá analisar os sintomas apresentados e, com base neles, discutir possíveis diagnósticos.
    
    Peça se há mais algum detalhe importante sobre os sintomas que o tutor gostaria de acrescentar antes de prosseguir com a análise diagnóstica.
    
    Seja breve (máximo 4 linhas), profissional e empático.
    `;
    
    try {
      const introMessage = await this.llm.generate(startPrompt, { temperature: 0.7 });
      
      return {
        response: introMessage,
        complete: false
      };
    } catch (error) {
      // Fallback
      return {
        response: `Agora vou analisar os sintomas que ${session.petInfo.name} está apresentando. Antes de prosseguir com o diagnóstico, há mais algum detalhe importante sobre os sintomas que você gostaria de mencionar?`,
        complete: false
      };
    }
  }
  
  async processDiagnosis(message, session) {
    // Se temos mais de 3 mensagens no contexto, podemos finalizar o diagnóstico
    if (this.conversationContext.length >= 3) {
      return await this.finalizeDiagnosis(session);
    }
    
    // Caso contrário, continuar coletando informações relevantes
    const followUpPrompt = `
    Você é um veterinário especialista em ${this.species === 'canine' ? 'cães' : 'gatos'} realizando uma consulta.
    
    Com base na sua expertise, faça uma pergunta de follow-up relevante para ajudar a refinar o diagnóstico.
    
    Informações do pet:
    - Nome: ${session.petInfo.name}
    - Espécie: ${this.species === 'canine' ? 'Cão' : 'Gato'}
    - Raça: ${session.petInfo.breed || 'Não informada'}
    - Idade: ${session.petInfo.age || 'Não informada'}
    
    Anamnese:
    ${Object.entries(session.consultationData?.anamnesis || {})
    .map(([key, value]) => `- ${key}: ${value}`)
    .join('\n')}
    
    Contexto da conversa atual:
    ${this.conversationContext.join('\n')}
    
    Formule UMA pergunta específica que ajudaria a determinar o diagnóstico mais provável. 
    Seja breve, claro e direto.
    `;
    
    try {
      const followUpQuestion = await this.llm.generate(followUpPrompt, { temperature: 0.7 });
      
      return {
        response: followUpQuestion,
        complete: false
      };
    } catch (error) {
      // Fallback
      return {
        response: 'Há algum outro sintoma ou comportamento que você notou recentemente e ainda não mencionou?',
        complete: false
      };
    }
  }
  
  async finalizeDiagnosis(session) {
    const anamnesisData = session.consultationData?.anamnesis || {};
    
    // Compilar todas as informações para diagnóstico
    const clinicalData = {
      petInfo: session.petInfo,
      anamnesis: anamnesisData,
      conversationContext: this.conversationContext
    };
    
    // Verificar urgência
    const urgencyLevel = await this.assessUrgency(clinicalData);
    this.diagnosisData.urgencyLevel = urgencyLevel;
    
    // Gerar diagnósticos possíveis
    const diagnosisPrompt = `
    Você é um veterinário especialista em ${this.species === 'canine' ? 'cães' : 'gatos'} realizando uma consulta virtual.
    
    Com base nas seguintes informações:
    
    Pet:
    - Nome: ${session.petInfo.name}
    - Espécie: ${this.species === 'canine' ? 'Cão' : 'Gato'}
    - Raça: ${session.petInfo.breed || 'Não informada'}
    - Idade: ${session.petInfo.age || 'Não informada'}
    - Sexo: ${session.petInfo.sex || 'Não informado'}
    
    Anamnese:
    ${Object.entries(anamnesisData)
    .map(([key, value]) => `- ${key}: ${value}`)
    .join('\n')}
    
    Conversa adicional:
    ${this.conversationContext.join('\n')}
    
    Forneça:
    1. Uma lista dos 2-3 diagnósticos mais prováveis (em ordem de probabilidade)
    2. Uma lista de 1-2 diagnósticos diferenciais a serem considerados
    3. Exames recomendados para confirmar o diagnóstico
    4. Nível de urgência (emergência, urgente, normal, baixo)
    5. Nível de confiança na sua análise (alto, médio, baixo)
    
    Responda em formato JSON:
    {
      "possibleDiagnoses": ["Diagnóstico 1", "Diagnóstico 2", "Diagnóstico 3"],
      "differentialDiagnoses": ["Diferencial 1", "Diferencial 2"],
      "recommendedTests": ["Teste 1", "Teste 2", "Teste 3"],
      "urgencyLevel": "normal",
      "confidence": "medium",
      "notes": "Observações adicionais relevantes"
    }
    `;
    
    try {
      const diagnosisResult = await this.llm.generateJSON(diagnosisPrompt, { temperature: 0.3 });
      
      // Atualizar dados de diagnóstico
      this.diagnosisData = {
        ...this.diagnosisData,
        ...diagnosisResult
      };
      
      // Marcar como completo
      this.diagnosisComplete = true;
      
      // Gerar resposta para o usuário
      const summaryPrompt = `
      Você é um veterinário especialista em ${this.species === 'canine' ? 'cães' : 'gatos'} comunicando resultados de uma análise diagnóstica.
      
      Com base na anamnese e nos sintomas relatados, você chegou aos seguintes diagnósticos possíveis para ${session.petInfo.name}:
      
      Diagnósticos possíveis:
      ${this.diagnosisData.possibleDiagnoses.map((d, i) => `${i+1}. ${d}`).join('\n')}
      
      Diagnósticos diferenciais:
      ${this.diagnosisData.differentialDiagnoses.map((d, i) => `${i+1}. ${d}`).join('\n')}
      
      Exames recomendados:
      ${this.diagnosisData.recommendedTests.map((t, i) => `${i+1}. ${t}`).join('\n')}
      
      Nível de urgência: ${this.diagnosisData.urgencyLevel}
      
      Crie uma mensagem explicando esses possíveis diagnósticos de forma clara e compreensível para o tutor. 
      
      IMPORTANTE:
      1. Seja empático e profissional
      2. Explique em termos que um leigo entenda, mas sem simplificar demais
      3. Enfatize que um diagnóstico definitivo requer avaliação presencial
      4. Se o nível de urgência for "emergência" ou "urgente", deixe isso bem claro
      5. Mencione a necessidade de exames para confirmar o diagnóstico
      6. Termine perguntando se o tutor tem alguma dúvida sobre os possíveis diagnósticos
      
      Use um tom informativo e tranquilizador, mas realista.
      `;
      
      const summaryMessage = await this.llm.generate(summaryPrompt, { temperature: 0.7 });
      
      logger.info(`✅ Diagnóstico completo para ${session.petInfo.name} (${this.species})`);
      
      return {
        response: summaryMessage,
        complete: true,
        data: this.diagnosisData
      };
    } catch (error) {
      logError(error, { function: 'DiagnosisAgent.finalizeDiagnosis' });
      
      // Fallback
      return {
        response: `Com base nos sintomas descritos, ${session.petInfo.name} pode estar com uma condição que requer avaliação veterinária. Como não posso realizar um exame físico, recomendo que você consulte um veterinário presencialmente para um diagnóstico preciso. Gostaria de saber mais sobre tratamentos caseiros que podem ajudar a aliviar os sintomas até a consulta?`,
        complete: true,
        data: {
          possibleDiagnoses: ['Condição não específica'],
          differentialDiagnoses: [],
          recommendedTests: ['Exame clínico veterinário'],
          urgencyLevel: 'normal',
          confidence: 'low',
          notes: 'Diagnóstico limitado por consulta virtual'
        }
      };
    }
  }
  
  async handleFollowUpQuestions(message, _session) {
    const followUpPrompt = `
    Você é um veterinário especialista em ${this.species === 'canine' ? 'cães' : 'gatos'} respondendo a perguntas de follow-up após o diagnóstico.
    
    Diagnósticos possíveis:
    ${this.diagnosisData.possibleDiagnoses.map((d, i) => `${i+1}. ${d}`).join('\n')}
    
    Diagnósticos diferenciais:
    ${this.diagnosisData.differentialDiagnoses.map((d, i) => `${i+1}. ${d}`).join('\n')}
    
    Pergunta do tutor: "${message}"
    
    Responda de forma clara, educativa e empática. Seja breve e direto, mas completo.
    Sempre enfatize a importância da avaliação presencial por um veterinário.
    `;
    
    try {
      const response = await this.llm.generate(followUpPrompt, { temperature: 0.7 });
      
      return {
        response,
        complete: true,
        data: this.diagnosisData
      };
    } catch (error) {
      // Fallback
      return {
        response: 'Para responder essa pergunta com precisão, seria necessário um exame físico completo. Recomendo consultar um veterinário presencialmente para uma avaliação detalhada e diagnóstico definitivo.',
        complete: true,
        data: this.diagnosisData
      };
    }
  }
  
  async assessUrgency(clinicalData) {
    // Lista de termos de emergência
    const emergencyTerms = [
      'não responde', 'inconsciente', 'convulsão', 'convulsões', 'dificuldade respiratória',
      'não consegue respirar', 'ofegante', 'sangramento intenso', 'sangramento', 'sangue',
      'vômito repetido', 'vomitando', 'diarreia intensa', 'diarréia com sangue',
      'não consegue andar', 'paralisia', 'incapacidade de urinar', 'não urina',
      'distensão abdominal', 'barriga inchada', 'envenenamento', 'veneno', 'tóxico',
      'acidente', 'atropelamento', 'caiu', 'quebrou', 'fratura', 'trauma',
      'tremores', 'choque', 'desmaio', 'colapso', 'não come há dias'
    ];
    
    // Termos urgentes mas não emergenciais
    const urgentTerms = [
      'vômito', 'diarreia', 'febre', 'não come', 'não bebe', 'letárgico',
      'olho vermelho', 'secreção ocular', 'secreção nasal', 'tosse', 'espirros',
      'claudicação', 'mancando', 'dor', 'desconforto', 'inchado', 'coceira intensa',
      'ferida', 'arranhão', 'corte', 'infecção', 'urina com sangue', 'dificuldade para urinar'
    ];
    
    // Verificar emergência
    const allText = [
      ...Object.values(clinicalData.anamnesis),
      ...clinicalData.conversationContext
    ].join(' ').toLowerCase();
    
    // Verificar por termos de emergência
    for (const term of emergencyTerms) {
      if (allText.includes(term)) {
        return 'emergency';
      }
    }
    
    // Verificar por termos urgentes
    for (const term of urgentTerms) {
      if (allText.includes(term)) {
        return 'urgent';
      }
    }
    
    // Usar IA para avaliar urgência em casos não claros
    const urgencyPrompt = `
    Você é um veterinário especialista em triagem de emergência para ${this.species === 'canine' ? 'cães' : 'gatos'}.
    
    Avalie as seguintes informações e determine o nível de urgência (emergência, urgente, normal, baixo):
    
    Pet:
    - Espécie: ${this.species === 'canine' ? 'Cão' : 'Gato'}
    - Raça: ${clinicalData.petInfo.breed || 'Não informada'}
    - Idade: ${clinicalData.petInfo.age || 'Não informada'}
    
    Sintomas e história:
    ${Object.entries(clinicalData.anamnesis)
    .map(([key, value]) => `- ${key}: ${value}`)
    .join('\n')}
    
    ${clinicalData.conversationContext.join('\n')}
    
    Responda APENAS com uma das seguintes opções, sem explicação:
    - emergency (risco à vida, requer atendimento imediato)
    - urgent (precisa de atendimento nas próximas 24h)
    - normal (pode aguardar alguns dias)
    - low (condição leve/crônica, não urgente)
    `;
    
    try {
      const urgencyResponse = await this.llm.generate(urgencyPrompt, { 
        temperature: 0.3,
        max_tokens: 10
      });
      
      const response = urgencyResponse.toLowerCase().trim();
      
      if (response.includes('emergency')) return 'emergency';
      if (response.includes('urgent')) return 'urgent';
      if (response.includes('normal')) return 'normal';
      if (response.includes('low')) return 'low';
      
      return 'normal'; // Default
      
    } catch (error) {
      logger.warn(`⚠️ Erro ao avaliar urgência: ${error.message}`);
      return 'normal'; // Default em caso de erro
    }
  }
  
  reset() {
    this.conversationContext = [];
    this.diagnosisData = {
      possibleDiagnoses: [],
      differentialDiagnoses: [],
      recommendedTests: [],
      urgencyLevel: 'normal',
      confidence: 'medium',
      notes: ''
    };
    this.diagnosisComplete = false;
    
    logger.info(`🔄 DiagnosisAgent (${this.species}) resetado`);
  }
}

export default DiagnosisAgent;