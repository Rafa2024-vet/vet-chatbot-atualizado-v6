#!/usr/bin/env node
// backend/scripts/fix-email-index.js
import 'dotenv/config';
import mongoose from 'mongoose';

async function fixEmailIndex() {
  try {
    console.log('🔧 Conectando ao MongoDB...');
    await mongoose.connect(process.env.MONGO_URI || 'mongodb://localhost:27017/vetchat');
    
    const db = mongoose.connection.db;
    const collection = db.collection('users');
    
    console.log('📋 Listando índices atuais...');
    const indexes = await collection.listIndexes().toArray();
    console.log('Índices encontrados:');
    indexes.forEach(index => {
      console.log(`  - ${index.name}: ${JSON.stringify(index.key)} (unique: ${index.unique || false})`);
    });
    
    // Find email indexes
    const emailIndexes = indexes.filter(i => 
      JSON.stringify(i.key) === JSON.stringify({ email: 1 })
    );
    
    console.log(`\n📧 Encontrados ${emailIndexes.length} índices de email`);
    
    if (emailIndexes.length > 1) {
      console.log('🗑️  Removendo índices duplicados...');
      for (let i = 0; i < emailIndexes.length; i++) {
        try {
          await collection.dropIndex(emailIndexes[i].name);
          console.log(`    ✅ Removido: ${emailIndexes[i].name}`);
        } catch (err) {
          console.log(`    ❌ Falha ao remover ${emailIndexes[i].name}: ${err.message}`);
        }
      }
    } else if (emailIndexes.length === 1) {
      // Remove the existing one to recreate with proper name
      try {
        await collection.dropIndex(emailIndexes[0].name);
        console.log(`    ✅ Removido índice existente: ${emailIndexes[0].name}`);
      } catch (err) {
        console.log(`    ❌ Falha ao remover: ${err.message}`);
      }
    }
    
    // Create the new unique email index
    console.log('\n🔨 Criando novo índice único para email...');
    try {
      await collection.createIndex(
        { email: 1 }, 
        { unique: true, name: 'email_unique' }
      );
      console.log('    ✅ Índice email_unique criado com sucesso');
    } catch (err) {
      if (err.code === 11000) {
        console.log('    ⚠️  Erro: Dados duplicados encontrados. Removendo duplicatas...');
        
        // Find and remove duplicate emails
        const duplicates = await collection.aggregate([
          { $group: { _id: '$email', count: { $sum: 1 }, docs: { $push: '$_id' } } },
          { $match: { count: { $gt: 1 } } }
        ]).toArray();
        
        console.log(`    📧 Encontradas ${duplicates.length} duplicatas de email`);
        
        for (const duplicate of duplicates) {
          // Keep the first document, remove the rest
          const [keep, ...remove] = duplicate.docs;
          console.log(`    🗑️  Mantendo ${keep}, removendo ${remove.length} duplicata(s) para ${duplicate._id}`);
          
          await collection.deleteMany({ _id: { $in: remove } });
        }
        
        // Try creating the index again
        await collection.createIndex(
          { email: 1 }, 
          { unique: true, name: 'email_unique' }
        );
        console.log('    ✅ Índice email_unique criado após limpeza');
      } else {
        throw err;
      }
    }
    
    console.log('\n📋 Índices finais:');
    const finalIndexes = await collection.listIndexes().toArray();
    finalIndexes.forEach(index => {
      console.log(`  - ${index.name}: ${JSON.stringify(index.key)} (unique: ${index.unique || false})`);
    });
    
    console.log('\n✅ Migração concluída com sucesso!');
    
  } catch (error) {
    console.error('❌ Erro na migração:', error.message);
    process.exit(1);
  } finally {
    await mongoose.disconnect();
    console.log('🔌 Conexão MongoDB encerrada');
  }
}

// Execute if called directly
if (import.meta.url === `file://${process.argv[1]}`) {
  fixEmailIndex();
}

export default fixEmailIndex;