// backend/src/agents/orchestrator/MainOrchestrator.js
import { TriageAgent } from './TriageAgent.js';
import { CanineSpecialist } from '../specialists/CanineSpecialist.js';
import { FelineSpecialist } from '../specialists/FelineSpecialist.js';
import { logger, logError } from '../../utils/logger.js';
import { createClient } from 'redis';

export class MainOrchestrator {
  constructor() {
    this.triageAgent = new TriageAgent();
    this.canineSpecialist = new CanineSpecialist();
    this.felineSpecialist = new FelineSpecialist();

    // Substituir Map por Redis para persistência de sessões
    this.redisClient = createClient({ url: process.env.REDIS_URL });
    this.redisClient.connect().then(() => {
      logger.info('Redis conectado para persistência de sessões');
    }).catch((err) => {
      logger.error('Erro ao conectar ao Redis:', err);
    });

    this.stats = {
      totalSessions: 0,
      activeSessions: 0,
      completedConsultations: 0,
      averageSessionDuration: 0,
    };

    setInterval(() => this.cleanOldSessions(), 3600000);

    logger.info('🚀 MainOrchestrator inicializado');
  }

  async initSession(sessionId, userId = null) {
    try {
      const session = {
        id: sessionId,
        userId,
        startTime: new Date(),
        lastActivity: new Date(),
        phase: 'triage',
        petInfo: null,
        history: [],
        currentAgent: 'triage',
        consultationData: {
          anamnesis: null,
          diagnosis: null,
          treatment: null,
        },
        metadata: {
          messageCount: 0,
          duration: 0,
          errors: 0,
        },
      };

      await this.redisClient.set(sessionId, JSON.stringify(session));
      this.stats.totalSessions++;
      this.stats.activeSessions++;

      logger.info(`📱 Nova sessão iniciada: ${sessionId} (Usuario: ${userId || 'anônimo'})`);
      return session;
    } catch (error) {
      logError(error, { function: 'MainOrchestrator.initSession', sessionId });
      throw error;
    }
  }

  async processMessage(sessionId, message, io = null) {
    try {
      let session = await this.getSession(sessionId);
      if (!session) {
        session = await this.initSession(sessionId);
      }

      session.lastActivity = new Date();
      session.metadata.messageCount++;
      session.history.push({ role: 'user', content: message });

      let response;

      switch (session.phase) {
      case 'triage':
        response = await this.triageAgent.process(message, session);
        if (response.complete && response.petInfo) {
          session.petInfo = response.petInfo;
          if (response.petInfo.species?.toLowerCase().includes('gato')) {
            session.phase = 'feline';
            session.currentAgent = 'feline';
            logger.info(`🐱 Sessão ${sessionId} direcionada para Especialista Felino`);
          } else if (response.petInfo.species?.toLowerCase().includes('cão') || 
                       response.petInfo.species?.toLowerCase().includes('cachorro')) {
            session.phase = 'canine';
            session.currentAgent = 'canine';
            logger.info(`🐶 Sessão ${sessionId} direcionada para Especialista Canino`);
          } else {
            logger.info(`⚠️ Espécie não identificada claramente: "${response.petInfo.species}"`);
          }
        }
        break;

      case 'feline':
        response = await this.felineSpecialist.process(message, session);
        if (response.complete) {
          session.phase = 'report';
          session.consultationData = {
            ...session.consultationData,
            ...response.data,
          };
        }
        break;

      case 'canine':
        response = await this.canineSpecialist.process(message, session);
        if (response.complete) {
          session.phase = 'report';
          session.consultationData = {
            ...session.consultationData,
            ...response.data,
          };
        }
        break;

      case 'report':
        response = {
          response: 'Sua consulta foi concluída! Gostaria de receber um relatório em PDF com as informações?',
          action: 'offer_report',
        };
        break;

      default:
        response = await this.triageAgent.process(message, session);
      }

      session.history.push({ role: 'assistant', content: response.response });
      await this.redisClient.set(sessionId, JSON.stringify(session));

      if (io) {
        io.to(sessionId).emit('agent_update', {
          phase: session.phase,
          currentAgent: session.currentAgent,
          sessionId,
        });
      }

      return {
        response: response.response,
        sessionId,
        phase: session.phase,
        currentAgent: session.currentAgent,
        action: response.action,
        complete: response.complete,
      };
    } catch (error) {
      logError(error, { function: 'MainOrchestrator.processMessage', sessionId });

      return {
        response: 'Desculpe, ocorreu um erro ao processar sua mensagem. Vamos tentar novamente?',
        error: true,
        sessionId,
      };
    }
  }

  async getSession(sessionId) {
    const sessionData = await this.redisClient.get(sessionId);
    return sessionData ? JSON.parse(sessionData) : null;
  }

  async cleanOldSessions() {
    // Implementar lógica para limpar sessões expiradas no Redis
    logger.info('🧹 Limpeza de sessões antigas no Redis ainda não implementada');
  }

  getSessionStats() {
    return {
      ...this.stats,
      currentSessions: this.sessions.size,
    };
  }

  resetSession(sessionId) {
    const session = this.sessions.get(sessionId);
    if (session) {
      const newSession = {
        id: sessionId,
        userId: session.userId,
        startTime: new Date(),
        lastActivity: new Date(),
        phase: 'triage',
        petInfo: null,
        history: [],
        currentAgent: 'triage',
        consultationData: {
          anamnesis: null,
          diagnosis: null,
          treatment: null,
        },
        metadata: {
          messageCount: 0,
          duration: 0,
          errors: 0,
        },
      };

      this.sessions.set(sessionId, newSession);
      logger.info(`🔄 Sessão ${sessionId} resetada`);
      return newSession;
    }
    return null;
  }

  getSession(sessionId) {
    return this.sessions.get(sessionId);
  }

  async checkUrgency(message, sessionId) {
    try {
      const session = this.sessions.get(sessionId);
      if (!session) return 'normal';

      const emergencyKeywords = [
        'não responde', 'inconsciente', 'convulsão', 'sangramento',
        'dificuldade respiratória', 'envenenamento', 'atropelamento',
        'não consegue andar', 'vômito com sangue', 'não urina',
      ];

      const lowerMessage = message.toLowerCase();
      for (const keyword of emergencyKeywords) {
        if (lowerMessage.includes(keyword)) {
          logger.warn(`🚨 Emergência detectada: ${keyword} - Sessão: ${sessionId}`);
          return 'emergency';
        }
      }

      return 'normal';
    } catch (error) {
      logError(error, { function: 'MainOrchestrator.checkUrgency' });
      return 'normal';
    }
  }

  getDetailedStats() {
    const sessions = Array.from(this.sessions.values());
    return {
      ...this.stats,
      sessionsByPhase: {
        triage: sessions.filter(s => s.phase === 'triage').length,
        feline: sessions.filter(s => s.phase === 'feline').length,
        canine: sessions.filter(s => s.phase === 'canine').length,
        report: sessions.filter(s => s.phase === 'report').length,
        completed: sessions.filter(s => s.phase === 'completed').length,
      },
      averageMessagesPerSession: sessions.length > 0 
        ? sessions.reduce((sum, s) => sum + s.metadata.messageCount, 0) / sessions.length 
        : 0,
      activeSessions: this.stats.activeSessions,
    };
  }
}

export default new MainOrchestrator();
