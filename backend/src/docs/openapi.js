// backend/src/docs/openapi.js
export default {
  openapi: '3.0.0',
  info: {
    title: 'Vet Chatbot Backend',
    version: '2.0.0',
    description: 'APIs de saúde, métricas, sessão e utilidades',
  },
  servers: [{ url: `http://localhost:${process.env.PORT || 5000}` }],
  paths: {
    '/api/healthz': {
      get: {
        summary: 'Liveness probe',
        responses: {
          200: { description: 'Aplicação viva' },
        },
      },
    },
    '/api/readyz': {
      get: {
        summary: 'Readiness probe',
        responses: {
          200: { description: 'Pronto' },
          503: { description: 'Aguardando dependências' },
        },
      },
    },
    '/api/metrics': {
      get: {
        summary: 'Métricas Prometheus',
        responses: {
          200: { description: 'Exposição de métricas' },
        },
      },
    },
    '/api/whoami': {
      get: {
        summary: 'Exemplo com sessão (contador de views)',
        responses: {
          200: {
            description: 'Sessão ativa',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    sessionId: { type: 'string' },
                    views: { type: 'integer' },
                  },
                },
              },
            },
          },
        },
      },
    },
  },
};
