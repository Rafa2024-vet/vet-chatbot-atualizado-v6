// frontend/src/stores/chatStore.js
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { v4 as uuidv4 } from 'uuid';
import toast from 'react-hot-toast';
import { io } from 'socket.io-client';
import { Api, sendChat, getSessionInfo, generateReport, getStats } from '../services/chatApi';

// === Config ===
const PERSIST_KEY = 'vetchat-store';
const API_ROOT = Api.API_ROOT;
const SOCKET_URL = import.meta.env.VITE_WS_URL || 'http://localhost:5000';

// === Estado inicial ===
const initialSession = {
  id: null,
  currentAgent: 'triage',
  currentSubAgent: null,
  phase: 'triage',
  petInfo: null,
  consultationData: { anamnesis: null, diagnosis: null, treatment: null }
};

const initialState = {
  messages: [],
  isLoading: false,
  isConnected: false,
  session: { ...initialSession },
  socket: null,
  progress: 0,
  isTyping: false,
  error: null,
  reportUrl: null
};

export const useChat = create(
  persist(
    (set, get) => ({
      // ===== ESTADO =====
      ...initialState,

      // ===== HELPERS =====
      getCurrentAgent: () => get().session?.currentAgent || 'triage',
      getPhase: () => get().session?.phase || 'triage',
      setCurrentAgent: (agent) => set((s) => ({ session: { ...s.session, currentAgent: agent || 'triage' } })),
      setPhase: (phase) => set((s) => ({ session: { ...s.session, phase: phase || 'triage' } })),

      // ===== RESETs =====
      resetMessages: () => set({ messages: [], progress: 0, isTyping: false, error: null }),
      hardReset: () => {
        try { get().socket?.disconnect(); } catch {}
        try { localStorage.removeItem(PERSIST_KEY); } catch {}
        set({ ...initialState });
      },
      startFreshSession: async () => {
        // zera tudo e inicia uma nova sessão real no backend
        get().hardReset();
        await get().initializeChat();
      },

      // ===== AÇÕES =====
      initializeChat: async () => {
        const { session } = get();
        if (session.id) return; // já iniciado
        try {
          const created = await get().createNewSession();
          await get().connectSocket(created?.id || get().session.id);
          toast.success('Sessão iniciada!');
          if (created?.welcomeText) {
            set((state) => ({
              messages: [
                ...state.messages,
                { id: `bot-${Date.now()}`, text: created.welcomeText, sender: 'bot', timestamp: new Date() }
              ]
            }));
          }
        } catch (err) {
          console.error(err);
          toast.error('Falha ao inicializar o chat.');
          set({ error: 'init_failed' });
        }
      },

      // Cria sessão no backend (rota atual) e ZERA mensagens
      createNewSession: async () => {
        try {
          const res = await fetch(`${API_ROOT}/chat/new-session`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include'
          });

          // Sempre começamos “limpo”
          set({ messages: [], progress: 0, isTyping: false, error: null });

          if (res.ok) {
            const data = await res.json();
            const id = data?.sessionId || uuidv4();
            const welcomeText = data?.message;
            set((state) => ({ session: { ...state.session, id } }));
            return { id, welcomeText };
          }
        } catch (e) {
          console.warn('new-session falhou, usando fallback local:', e?.message);
        }

        // Fallback local
        const id = uuidv4();
        set((state) => ({ session: { ...state.session, id }, messages: [] }));
        return { id };
      },

      connectSocket: async (sessionId) => {
        try {
          const socket = io(SOCKET_URL, { transports: ['websocket'] });
          set({ socket });

          socket.on('connect', () => set({ isConnected: true }));
          socket.on('disconnect', () => set({ isConnected: false }));

          socket.on('joined', (payload) => {
            set({ isConnected: true });
            if (payload?.sessionId && payload.sessionId !== get().session.id) {
              set((state) => ({ session: { ...state.session, id: payload.sessionId } }));
            }
          });

          socket.on('agent_typing', () => set({ isTyping: true }));

          socket.on('agent_response', (data) => {
            const text = data?.response || '';
            if (text) {
              set((state) => ({
                messages: [
                  ...state.messages,
                  { id: `bot-${Date.now()}`, text, sender: 'bot', timestamp: new Date() }
                ],
                isTyping: false
              }));
            } else {
              set({ isTyping: false });
            }
          });

          // compat
          socket.on('chat:bot_message', (msg) => {
            set((state) => ({
              messages: [
                ...state.messages,
                { id: `bot-${Date.now()}`, text: msg?.text || '', sender: 'bot', timestamp: new Date() }
              ],
              isTyping: false
            }));
          });

          if (sessionId) {
            socket.emit('join-session', sessionId);
            socket.emit('session:join', { sessionId });
          }
        } catch (e) {
          console.warn('Falha ao conectar socket:', e?.message);
          set({ isConnected: false });
        }
      },

      // Envia mensagem (novo contrato) — inclui options.sessionId para fallback ao orquestrador no servidor
      sendMessage: async (text) => {
        set({ isLoading: true, isTyping: true });
        const userMsg = { id: `user-${Date.now()}`, text, sender: 'user', timestamp: new Date() };
        set((state) => ({ messages: [...state.messages, userMsg] }));

        try {
          const sessionId = get().session?.id || undefined;
          const { reply } = await sendChat(
            [{ role: 'user', content: text }],
            { sessionId } // <= chave do fallback no backend
          );

          const botMsg = { id: `bot-${Date.now()}`, text: reply || '…', sender: 'bot', timestamp: new Date() };
          set((state) => ({ messages: [...state.messages, botMsg], isTyping: false }));
        } catch (err) {
          let textMsg = 'Não consegui responder agora. Tente novamente em instantes.';
          if (err?.code === 'ETIMEOUT') {
            textMsg = 'O serviço de IA está mais lento e não respondeu a tempo. Tente novamente.';
          }
          const botErr = {
            id: `bot-error-${Date.now()}`,
            text: textMsg,
            sender: 'bot',
            timestamp: new Date()
          };
          set((state) => ({ messages: [...state.messages, botErr], error: 'send_failed', isTyping: false }));
          console.error(err);
        } finally {
          set({ isLoading: false });
        }
      },

      // ===== UTILITÁRIOS =====
      fetchSessionInfo: async (sessionId) => {
        try {
          return await getSessionInfo(sessionId);
        } catch (e) {
          console.warn('getSessionInfo falhou', e);
          return null;
        }
      },

      requestReport: async (payload) => {
        try {
          const data = await generateReport(payload);
          set({ reportUrl: data?.url || null });
          return data;
        } catch (e) {
          toast.error('Erro ao gerar relatório.');
          throw e;
        }
      },

      fetchStats: async () => {
        try {
          return await getStats();
        } catch (e) {
          console.warn('getStats falhou', e);
          return null;
        }
      }
    }),
    {
      name: PERSIST_KEY,
      // ⚠️ Persistimos só a sessão (não persiste mensagens nem flags)
      partialize: (state) => ({ session: state.session }),
      version: 3,
      migrate: (persistedState, version) => {
        // Ao subir p/ v3, zere mensagens e flags que porventura tenham sido persistidas em versões antigas
        if (!persistedState) return { session: { ...initialSession } };
        if (version < 3) {
          return {
            session: persistedState.session || { ...initialSession }
          };
        }
        return persistedState;
      }
    }
  )
);
