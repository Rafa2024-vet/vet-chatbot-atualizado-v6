// backend/src/agents/subagents/TreatmentAgent.js
import { LLMService } from '../../services/LLMService.js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { logger, logError } from '../../utils/logger.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export class TreatmentAgent {
  constructor(species) {
    this.llm = new LLMService();
    this.species = species; // 'canine' ou 'feline'
    
    // Carregar base de conhecimento
    this.knowledgeBase = this.loadKnowledgeBase();
    
    // Estado da conversa
    this.conversationContext = [];
    this.treatmentData = {
      homeCareMeasures: [],
      dietaryRecommendations: [],
      medicationOptions: [],
      environmentalChanges: [],
      followUpRecommendations: '',
      warningSignsToWatch: [],
      additionalNotes: ''
    };
    
    this.treatmentComplete = false;
    
    logger.info(`💊 TreatmentAgent (${species}) inicializado`);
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
      
      // Tratamentos
      const treatmentsPath = path.join(knowledgePath, 'treatments.json');
      if (fs.existsSync(treatmentsPath)) {
        knowledgeBase.treatments = JSON.parse(fs.readFileSync(treatmentsPath, 'utf-8'));
      }
      
      // Medicamentos
      const medicationsPath = path.join(knowledgePath, 'medications.json');
      if (fs.existsSync(medicationsPath)) {
        knowledgeBase.medications = JSON.parse(fs.readFileSync(medicationsPath, 'utf-8'));
      }
      
      logger.info(`📚 Base de conhecimento de tratamentos ${this.species} carregada`);
      return knowledgeBase;
    } catch (error) {
      logError(error, { function: 'TreatmentAgent.loadKnowledgeBase' });
      return {}; // Base vazia em caso de erro
    }
  }
  
  async process(message, session) {
    try {
      // Adicionar mensagem ao contexto
      this.conversationContext.push(message);
      
      // Se já completou o tratamento, apenas responder com detalhes adicionais
      if (this.treatmentComplete) {
        return await this.handleFollowUpQuestions(message, session);
      }
      
      // Se primeira mensagem, iniciar recomendações de tratamento
      if (this.conversationContext.length === 1) {
        return await this.startTreatment(session);
      }
      
      // Se segunda mensagem, finalizar tratamento
      if (this.conversationContext.length >= 2) {
        return await this.finalizeTreatment(session);
      }
      
      // Fallback - continuar coletando informações
      return {
        response: 'Você tem alguma preferência específica para o tratamento ou alguma limitação que eu deva considerar nas recomendações?',
        complete: false
      };
    } catch (error) {
      logError(error, { 
        function: 'TreatmentAgent.process', 
        species: this.species,
        message: message.substring(0, 100)
      });
      
      // Resposta de fallback
      return {
        response: 'Desculpe, tive um problema ao processar as recomendações de tratamento. Você gostaria de receber orientações gerais de cuidados enquanto aguarda uma consulta veterinária presencial?',
        complete: false,
        error: true
      };
    }
  }
  
  async startTreatment(session) {
    const _anamnesisData = session.consultationData?.anamnesis || {};
    const diagnosisData = session.consultationData?.diagnosis || {};
    
    // Verificar se temos dados suficientes
    if (!diagnosisData.possibleDiagnoses || diagnosisData.possibleDiagnoses.length === 0) {
      return {
        response: `Para que eu possa recomendar um tratamento adequado, precisamos primeiro estabelecer possíveis diagnósticos para ${session.petInfo.name}. Vamos retornar à fase de diagnóstico?`,
        complete: false,
        action: 'return_to_diagnosis'
      };
    }
    
    // Mensagem de início do tratamento
    const startPrompt = `
    Você é um veterinário especialista em ${this.species === 'canine' ? 'cães' : 'gatos'} iniciando recomendações de tratamento.
    
    Informações do pet:
    - Nome: ${session.petInfo.name}
    - Espécie: ${this.species === 'canine' ? 'Cão' : 'Gato'}
    - Raça: ${session.petInfo.breed || 'Não informada'}
    - Idade: ${session.petInfo.age || 'Não informada'}
    - Sexo: ${session.petInfo.sex || 'Não informado'}
    
    Diagnósticos possíveis:
    ${diagnosisData.possibleDiagnoses?.map((d, i) => `${i+1}. ${d}`).join('\n') || 'Não disponível'}
    
    Nível de urgência: ${diagnosisData.urgencyLevel || 'normal'}
    
    Crie uma mensagem introdutória para iniciar a fase de tratamento e cuidados. 
    
    IMPORTANTE:
    1. Mencione que você irá fornecer recomendações gerais de cuidados
    2. Enfatize que estas são apenas orientações e NÃO substituem o tratamento prescrito por um veterinário presencial
    3. Se o nível de urgência for "emergência" ou "urgente", reforce a necessidade de consulta veterinária imediata
    4. Pergunte se há alguma limitação que deva ser considerada nas recomendações (ex: dificuldade em administrar medicamentos, restrições financeiras)
    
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
        response: `Vou fornecer algumas recomendações de cuidados para ${session.petInfo.name} com base nos sintomas descritos. É importante ressaltar que estas são apenas orientações gerais e não substituem uma consulta veterinária presencial. Há alguma limitação que eu deva considerar ao fazer estas recomendações?`,
        complete: false
      };
    }
  }
  
  async finalizeTreatment(session) {
    const petInfo = session.petInfo || {};
    const _anamnesisData = session.consultationData?.anamnesis || {};
    const diagnosisData = session.consultationData?.diagnosis || {};
    
    // Gerar recomendações de tratamento
    const treatmentPrompt = `
    Você é um veterinário especialista em ${this.species === 'canine' ? 'cães' : 'gatos'} formulando recomendações de tratamento.
    
    Com base nas seguintes informações:
    
    Pet:
    - Nome: ${petInfo.name || 'Não informado'}
    - Espécie: ${this.species === 'canine' ? 'Cão' : 'Gato'}
    - Raça: ${petInfo.breed || 'Não informada'}
    - Idade: ${petInfo.age || 'Não informada'}
    - Sexo: ${petInfo.sex || 'Não informado'}
    - Peso: ${petInfo.weight ? `${petInfo.weight} kg` : 'Não informado'}
    
    Diagnósticos possíveis:
    ${diagnosisData.possibleDiagnoses?.map((d, i) => `${i+1}. ${d}`).join('\n') || 'Não disponível'}
    
    Nível de urgência: ${diagnosisData.urgencyLevel || 'normal'}
    
    Considerações do tutor:
    ${this.conversationContext.join('\n')}
    
    Forneça:
    1. Medidas de cuidados caseiros (3-5 itens)
    2. Recomendações dietéticas (2-3 itens)
    3. Opções de medicamentos de venda livre, se aplicável (máximo 2 itens)
    4. Mudanças ambientais recomendadas (2-3 itens)
    5. Recomendações de acompanhamento (prazo para consulta veterinária)
    6. Sinais de alerta que indicam necessidade de atendimento imediato (3-4 itens)
    7. Notas adicionais ou considerações especiais
    
    Responda em formato JSON:
    {
      "homeCareMeasures": ["Medida 1", "Medida 2", "Medida 3"],
      "dietaryRecommendations": ["Recomendação 1", "Recomendação 2"],
      "medicationOptions": ["Medicamento 1 (dosagem/frequência)", "Medicamento 2 (dosagem/frequência)"],
      "environmentalChanges": ["Mudança 1", "Mudança 2"],
      "followUpRecommendations": "Texto com recomendações de acompanhamento",
      "warningSignsToWatch": ["Sinal 1", "Sinal 2", "Sinal 3"],
      "additionalNotes": "Notas adicionais e considerações especiais"
    }
    `;
    
    try {
      const treatmentResult = await this.llm.generateJSON(treatmentPrompt, { temperature: 0.3 });
      
      // Atualizar dados de tratamento
      this.treatmentData = {
        ...this.treatmentData,
        ...treatmentResult
      };
      
      // Marcar como completo
      this.treatmentComplete = true;
      
      // Gerar resposta para o usuário
      const summaryPrompt = `
      Você é um veterinário especialista em ${this.species === 'canine' ? 'cães' : 'gatos'} comunicando recomendações de tratamento.
      
      Com base nos possíveis diagnósticos para ${petInfo.name}, você preparou as seguintes recomendações:
      
      Cuidados caseiros:
      ${this.treatmentData.homeCareMeasures.map((item, i) => `${i+1}. ${item}`).join('\n')}
      
      Recomendações dietéticas:
      ${this.treatmentData.dietaryRecommendations.map((item, i) => `${i+1}. ${item}`).join('\n')}
      
      ${this.treatmentData.medicationOptions.length > 0 ? `Opções de medicamentos:
      ${this.treatmentData.medicationOptions.map((item, i) => `${i+1}. ${item}`).join('\n')}` : ''}
      
      Mudanças ambientais:
      ${this.treatmentData.environmentalChanges.map((item, i) => `${i+1}. ${item}`).join('\n')}
      
      Acompanhamento:
      ${this.treatmentData.followUpRecommendations}
      
      Sinais de alerta:
      ${this.treatmentData.warningSignsToWatch.map((item, i) => `${i+1}. ${item}`).join('\n')}
      
      ${this.treatmentData.additionalNotes ? `Notas adicionais:
      ${this.treatmentData.additionalNotes}` : ''}
      
      Crie uma mensagem completa explicando estas recomendações ao tutor.
      
      IMPORTANTE:
      1. Seja empático e profissional
      2. Explique cada recomendação de forma clara
      3. Enfatize que estas são orientações gerais e não substituem uma consulta veterinária presencial
      4. Mencione a importância de monitorar os sinais de alerta
      5. Termine perguntando se o tutor tem alguma dúvida sobre as recomendações
      
      Organize a resposta em seções para facilitar a leitura.
      `;
      
      const summaryMessage = await this.llm.generate(summaryPrompt, { temperature: 0.7 });
      
      logger.info(`✅ Tratamento completo para ${petInfo.name} (${this.species})`);
      
      return {
        response: summaryMessage,
        complete: true,
        data: this.treatmentData
      };
    } catch (error) {
      logError(error, { function: 'TreatmentAgent.finalizeTreatment' });
      
      // Fallback
      return {
        response: `Com base nos sintomas descritos, recomendo as seguintes medidas para ${petInfo.name}:

1. Mantenha seu pet hidratado, oferecendo água fresca frequentemente.
2. Observe atentamente os sintomas e anote mudanças para informar ao veterinário.
3. Ofereça um ambiente tranquilo e confortável, evitando estresse desnecessário.
4. Procure um veterinário o quanto antes para uma avaliação presencial completa.

Estas são apenas orientações gerais e não substituem uma consulta veterinária presencial. Você tem alguma dúvida sobre estas recomendações?`,
        complete: true,
        data: {
          homeCareMeasures: [
            'Manter o pet hidratado',
            'Observar e anotar mudanças nos sintomas',
            'Oferecer ambiente tranquilo e confortável'
          ],
          dietaryRecommendations: [
            'Manter dieta regular se o apetite estiver normal',
            'Oferecer alimentos de fácil digestão'
          ],
          medicationOptions: [],
          environmentalChanges: [
            'Reduzir estresse',
            'Garantir local confortável para descanso'
          ],
          followUpRecommendations: 'Procurar um veterinário o quanto antes para avaliação presencial',
          warningSignsToWatch: [
            'Piora dos sintomas',
            'Recusa de alimento ou água',
            'Dificuldade respiratória',
            'Letargia extrema'
          ],
          additionalNotes: 'Estas são apenas orientações gerais e não substituem atendimento veterinário presencial'
        }
      };
    }
  }
  
  async handleFollowUpQuestions(message, _session) {
    const followUpPrompt = `
    Você é um veterinário especialista em ${this.species === 'canine' ? 'cães' : 'gatos'} respondendo a perguntas de follow-up após fornecer recomendações de tratamento.
    
    Recomendações fornecidas:
    - Cuidados caseiros: ${this.treatmentData.homeCareMeasures.join(', ')}
    - Recomendações dietéticas: ${this.treatmentData.dietaryRecommendations.join(', ')}
    - Medicamentos: ${this.treatmentData.medicationOptions.join(', ') || 'Nenhum recomendado'}
    - Mudanças ambientais: ${this.treatmentData.environmentalChanges.join(', ')}
    - Acompanhamento: ${this.treatmentData.followUpRecommendations}
    
    Pergunta do tutor: "${message}"
    
    Responda de forma clara, educativa e empática. Seja breve e direto, mas completo.
    Sempre enfatize a importância da avaliação presencial por um veterinário para tratamento definitivo.
    `;
    
    try {
      const response = await this.llm.generate(followUpPrompt, { temperature: 0.7 });
      
      return {
        response,
        complete: true,
        data: this.treatmentData
      };
    } catch (error) {
      // Fallback
      return {
        response: 'Para responder essa pergunta com precisão, seria ideal uma avaliação veterinária presencial. Continue monitorando os sintomas e siga as recomendações gerais que forneci enquanto busca atendimento veterinário.',
        complete: true,
        data: this.treatmentData
      };
    }
  }
  
  reset() {
    this.conversationContext = [];
    this.treatmentData = {
      homeCareMeasures: [],
      dietaryRecommendations: [],
      medicationOptions: [],
      environmentalChanges: [],
      followUpRecommendations: '',
      warningSignsToWatch: [],
      additionalNotes: ''
    };
    this.treatmentComplete = false;
    
    logger.info(`🔄 TreatmentAgent (${this.species}) resetado`);
  }
}

export default TreatmentAgent;