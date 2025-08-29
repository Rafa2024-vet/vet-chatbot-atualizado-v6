// backend/src/agents/specialists/CanineSpecialist.js
import { AnamnesisAgent } from '../subagents/AnamnesisAgent.js';
import { DiagnosisAgent } from '../subagents/DiagnosisAgent.js';
import { TreatmentAgent } from '../subagents/TreatmentAgent.js';
import { LLMService } from '../../services/LLMService.js';
import { logger, logError } from '../../utils/logger.js';

export class CanineSpecialist {
  constructor() {
    this.llm = new LLMService();
    this.anamnesisAgent = new AnamnesisAgent('canine');
    this.diagnosisAgent = new DiagnosisAgent('canine');
    this.treatmentAgent = new TreatmentAgent('canine');
    
    // Controle do sub-agente atual
    this.subAgents = ['anamnesis', 'diagnosis', 'treatment'];
    
    // Base de conhecimento canino
    this.canineKnowledge = {
      commonConditions: [
        'Doença periodontal',
        'Otite',
        'Dermatite atópica',
        'Doença articular degenerativa',
        'Obesidade',
        'Insuficiência cardíaca',
        'Diabetes mellitus',
        'Doença renal crônica',
        'Hipotireoidismo',
        'Epilepsia'
      ],
      emergencies: [
        'Dilatação vólvulo gástrica',
        'Trauma',
        'Ingestão de corpo estranho',
        'Intoxicação',
        'Convulsão',
        'Obstrução urinária',
        'Insuficiência cardíaca congestiva aguda'
      ],
      preventiveCare: [
        'Vacinação',
        'Controle de parasitas',
        'Saúde oral',
        'Atividade física',
        'Controle de peso',
        'Check-up anual',
        'Castração'
      ]
    };
    
    logger.info('🐶 CanineSpecialist inicializado');
  }
  
  async process(message, session) {
    try {
      // Recuperar ou inicializar o sub-agente atual
      const currentSubAgent = session.currentSubAgent || 'anamnesis';
      
      // Registrar atividade
      logger.info(`🐶 CanineSpecialist [${currentSubAgent}] processando mensagem`);
      
      let response;
      
      // Direcionar para o sub-agente correto
      switch (currentSubAgent) {
      case 'anamnesis':
        response = await this.handleAnamnesisPhase(message, session);
        break;
          
      case 'diagnosis':
        response = await this.handleDiagnosisPhase(message, session);
        break;
          
      case 'treatment':
        response = await this.handleTreatmentPhase(message, session);
        break;
          
      default:
        // Fallback para anamnese
        response = await this.handleAnamnesisPhase(message, session);
      }
      
      return response;
    } catch (error) {
      logError(error, { 
        function: 'CanineSpecialist.process', 
        message: message.substring(0, 100),
        sessionId: session.id
      });
      
      // Resposta de fallback
      return {
        response: 'Desculpe, tive um problema ao analisar as informações do seu cão. Podemos tentar novamente? Por favor, descreva o problema principal que seu cão está apresentando.',
        complete: false,
        error: true
      };
    }
  }
  
  async handleAnamnesisPhase(message, session) {
    // Processar com o agente de anamnese
    const result = await this.anamnesisAgent.process(message, session);
    
    // Verificar se a anamnese está completa
    if (result.complete) {
      // Atualizar o sub-agente na sessão
      session.currentSubAgent = 'diagnosis';
      session.consultationData = {
        ...session.consultationData,
        anamnesis: result.data
      };
      
      // Preparar transição para diagnóstico
      const transitionPrompt = `
      Você é um veterinário especialista em cães.
      
      Você acabou de coletar as seguintes informações na anamnese do(a) ${session.petInfo.name}:
      ${JSON.stringify(result.data, null, 2)}
      
      Agora, crie uma transição natural para a fase de diagnóstico. 
      Agradeça pelo detalhamento dos sintomas e informe que, com base nessas informações, 
      você irá analisar os possíveis diagnósticos. 
      
      Pergunte se o tutor gostaria de fornecer mais alguma informação antes de prosseguir com a avaliação diagnóstica.
      `;
      
      const transitionMessage = await this.llm.generate(transitionPrompt, { temperature: 0.7 });
      
      return {
        response: transitionMessage,
        complete: false,
        data: result.data,
        nextPhase: 'diagnosis'
      };
    }
    
    // Continuar na anamnese
    return result;
  }
  
  async handleDiagnosisPhase(message, session) {
    // Processar com o agente de diagnóstico
    const result = await this.diagnosisAgent.process(message, session);
    
    // Verificar se o diagnóstico está completo
    if (result.complete) {
      // Atualizar o sub-agente na sessão
      session.currentSubAgent = 'treatment';
      session.consultationData = {
        ...session.consultationData,
        diagnosis: result.data
      };
      
      // Preparar transição para tratamento
      const transitionPrompt = `
      Você é um veterinário especialista em cães.
      
      Com base na anamnese e avaliação, você chegou aos seguintes diagnósticos possíveis para ${session.petInfo.name}:
      ${JSON.stringify(result.data, null, 2)}
      
      Agora, crie uma transição natural para a fase de tratamento. 
      Explique os possíveis diagnósticos de forma clara e compreensível.
      Mencione que, embora um diagnóstico definitivo requeira exames complementares e avaliação presencial,
      você pode fornecer orientações gerais de tratamento e cuidados. 
      
      Pergunte se o tutor gostaria de receber estas orientações.
      `;
      
      const transitionMessage = await this.llm.generate(transitionPrompt, { temperature: 0.7 });
      
      return {
        response: transitionMessage,
        complete: false,
        data: result.data,
        nextPhase: 'treatment'
      };
    }
    
    // Continuar no diagnóstico
    return result;
  }
  
  async handleTreatmentPhase(message, session) {
    // Processar com o agente de tratamento
    const result = await this.treatmentAgent.process(message, session);
    
    // Verificar se o tratamento está completo
    if (result.complete) {
      // Finalizar consulta
      session.consultationData = {
        ...session.consultationData,
        treatment: result.data
      };
      
      // Preparar mensagem de conclusão
      const conclusionPrompt = `
      Você é um veterinário especialista em cães finalizando uma consulta virtual.
      
      Você forneceu as seguintes recomendações de tratamento para ${session.petInfo.name}:
      ${JSON.stringify(result.data, null, 2)}
      
      Agora, crie uma mensagem de conclusão da consulta:
      1. Resuma brevemente os principais pontos discutidos
      2. Enfatize a importância de consultar um veterinário presencialmente
      3. Mencione que um relatório detalhado pode ser gerado para levar ao veterinário
      4. Agradeça pela confiança
      
      Seja amigável e profissional.
      `;
      
      const conclusionMessage = await this.llm.generate(conclusionPrompt, { temperature: 0.7 });
      
      return {
        response: conclusionMessage,
        complete: true,
        data: {
          anamnesis: session.consultationData.anamnesis,
          diagnosis: session.consultationData.diagnosis,
          treatment: result.data
        }
      };
    }
    
    // Continuar no tratamento
    return result;
  }
  
  // Método para identificar emergências
  async checkEmergency(symptoms) {
    const emergencyPrompt = `
    Você é um veterinário especialista em identificação de emergências caninas.
    
    Analise os seguintes sintomas e informações:
    ${JSON.stringify(symptoms)}
    
    Considere as seguintes emergências comuns em cães:
    ${this.canineKnowledge.emergencies.join(', ')}
    
    Determine se este caso pode ser uma emergência veterinária que requer atendimento imediato.
    Responda APENAS com "true" se for uma possível emergência ou "false" se não for uma emergência.
    `;
    
    try {
      const result = await this.llm.generate(emergencyPrompt, { 
        temperature: 0.3,
        max_tokens: 10
      });
      
      return result.toLowerCase().includes('true');
    } catch (error) {
      logError(error, { function: 'CanineSpecialist.checkEmergency' });
      // Em caso de dúvida, consideramos emergência por segurança
      return true;
    }
  }
  
  // Método para verificar a severidade dos sintomas (0-10)
  async checkSeverity(symptoms) {
    const severityPrompt = `
    Você é um veterinário especialista em avaliação de risco clínico canino.
    
    Analise os seguintes sintomas e informações:
    ${JSON.stringify(symptoms)}
    
    Avalie a severidade dos sintomas em uma escala de 0 a 10, onde:
    - 0-3: Leve, pode ser monitorado em casa
    - 4-6: Moderado, requer atenção mas não é urgente
    - 7-8: Grave, requer atendimento em breve
    - 9-10: Crítico, emergência veterinária
    
    Responda APENAS com o número que representa a severidade.
    `;
    
    try {
      const result = await this.llm.generate(severityPrompt, { 
        temperature: 0.3,
        max_tokens: 10
      });
      
      // Extrair número da resposta
      const severityMatch = result.match(/\d+/);
      if (severityMatch) {
        const severity = parseInt(severityMatch[0]);
        return Math.min(Math.max(severity, 0), 10); // Garantir entre 0-10
      }
      
      return 5; // Valor médio como fallback
    } catch (error) {
      logError(error, { function: 'CanineSpecialist.checkSeverity' });
      return 7; // Valor mais alto como precaução
    }
  }
}

export default new CanineSpecialist();