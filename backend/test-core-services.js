// backend/test-core-services.js
import { LLMService } from './src/services/LLMService.js';
import { TriageAgent } from './src/agents/orchestrator/TriageAgent.js';

async function testCoreServices() {
  console.log('🧪 Testando Core Services...\n');
  
  // Teste 1: LLMService
  console.log('1️⃣ Testando LLMService...');
  try {
    const llm = new LLMService();
    
    // Testar conexão
    const connection = await llm.testConnection();
    if (connection.available) {
      console.log('✅ LLMService: Ollama conectado');
      console.log(`   Modelo atual: ${connection.currentModel}`);
      
      // Testar geração simples
      const response = await llm.generate('Diga olá em uma palavra');
      console.log(`✅ LLMService: Resposta gerada - "${response}"`);
      
      // Testar JSON
      const jsonResponse = await llm.generateJSON('Retorne um JSON com name: "teste" e status: "ok"');
      console.log(`✅ LLMService: JSON - ${JSON.stringify(jsonResponse)}`);
      
    } else {
      console.log('❌ LLMService: Ollama não disponível');
      console.log(`   Erro: ${connection.error}`);
    }
  } catch (error) {
    console.log(`❌ LLMService: Erro - ${error.message}`);
  }
  
  console.log('');
  
  // Teste 2: TriageAgent
  console.log('2️⃣ Testando TriageAgent...');
  try {
    const triage = new TriageAgent();
    
    // Simular conversa de triagem
    const messages = [
      'Olá, preciso de ajuda com meu pet',
      'Meu cachorro Rex está com tosse',
      'Ele é um Labrador',
      'Tem 3 anos',
      'Pesa uns 25kg',
      'É macho castrado'
    ];
    
    const history = [];
    
    for (let i = 0; i < messages.length; i++) {
      const message = messages[i];
      console.log(`   👤 Usuário: ${message}`);
      
      const result = await triage.process(message, history);
      console.log(`   🤖 Bot: ${result.response}`);
      console.log(`   📊 Progresso: ${result.progress || 0}%`);
      
      if (result.complete) {
        console.log('✅ TriageAgent: Triagem completa!');
        console.log(`   📋 Pet Info: ${JSON.stringify(result.petInfo, null, 2)}`);
        break;
      }
      
      history.push({ role: 'user', content: message });
      history.push({ role: 'assistant', content: result.response });
    }
    
  } catch (error) {
    console.log(`❌ TriageAgent: Erro - ${error.message}`);
  }
  
  console.log('\n🎉 Teste dos Core Services concluído!');
}

// Executar teste
testCoreServices().catch(console.error);