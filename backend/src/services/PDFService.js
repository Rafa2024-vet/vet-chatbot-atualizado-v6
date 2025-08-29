// backend/src/services/PDFService.js
import PDFDocument from 'pdfkit';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { logger, logError } from '../utils/logger.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export class PDFService {
  constructor() {
    // Caminho para a pasta de relatórios
    this.reportsPath = process.env.REPORTS_DIR || path.join(__dirname, '../../reports');
    
    // Garantir que a pasta existe
    if (!fs.existsSync(this.reportsPath)) {
      fs.mkdirSync(this.reportsPath, { recursive: true });
    }
    
    // Caminho para logo e assets (opcional)
    this.assetsPath = path.join(__dirname, '../../assets');
    
    logger.info(`📄 PDFService inicializado em ${this.reportsPath}`);
  }
  
  async generateReport(consultationData) {
    try {
      const { petInfo, anamnesis, diagnosis, treatment, sessionId } = consultationData;
      
      // Gerar ID único para o relatório
      const reportId = `report-${Date.now()}-${sessionId.substring(0, 6)}.pdf`;
      const reportPath = path.join(this.reportsPath, reportId);
      
      // Criar documento PDF
      const doc = new PDFDocument({
        size: 'A4',
        margins: { top: 50, bottom: 50, left: 72, right: 72 },
        info: {
          Title: `Relatório Veterinário - ${petInfo.name}`,
          Author: 'VetChatBot',
          Subject: 'Consulta Veterinária Virtual',
          Keywords: 'veterinária, pet, consulta virtual',
          Creator: 'VetChatBot PDF Service'
        }
      });
      
      // Stream para arquivo
      const stream = fs.createWriteStream(reportPath);
      doc.pipe(stream);
      
      // Adicionar conteúdo
      this._addHeader(doc);
      this._addPetInfo(doc, petInfo);
      
      if (anamnesis) {
        this._addSection(doc, 'ANAMNESE', anamnesis);
      }
      
      if (diagnosis) {
        this._addSection(doc, 'DIAGNÓSTICO', diagnosis);
      }
      
      if (treatment) {
        this._addSection(doc, 'TRATAMENTO', treatment);
      }
      
      this._addFooter(doc);
      
      // Finalizar documento
      doc.end();
      
      // Aguardar finalização do stream
      return new Promise((resolve, reject) => {
        stream.on('finish', () => {
          logger.info(`✅ Relatório gerado: ${reportId}`);
          resolve({
            id: reportId,
            path: reportPath,
            filename: reportId,
            url: `/api/reports/download/${reportId}`
          });
        });
        
        stream.on('error', (error) => {
          logError(error, { function: 'PDFService.generateReport' });
          reject(error);
        });
      });
      
    } catch (error) {
      logError(error, { function: 'PDFService.generateReport' });
      throw error;
    }
  }
  
  _addHeader(doc) {
    // Tenta adicionar logo se existir
    const logoPath = path.join(this.assetsPath, 'logo.png');
    if (fs.existsSync(logoPath)) {
      doc.image(logoPath, {
        fit: [150, 150],
        align: 'center'
      });
    }
    
    doc.fontSize(22)
      .font('Helvetica-Bold')
      .text('RELATÓRIO DE CONSULTA VETERINÁRIA', {
        align: 'center'
      })
      .moveDown(0.5);
    
    // Data e hora
    doc.fontSize(12)
      .font('Helvetica')
      .text(`Data: ${new Date().toLocaleDateString('pt-BR')} - ${new Date().toLocaleTimeString('pt-BR')}`, {
        align: 'right'
      })
      .moveDown(1);
  }
  
  _addPetInfo(doc, petInfo) {
    doc.fontSize(16)
      .font('Helvetica-Bold')
      .text('INFORMAÇÕES DO PACIENTE')
      .moveDown(0.5);
    
    doc.fontSize(12)
      .font('Helvetica');
    
    // Organizar informações do pet em tabela
    const tableData = [
      ['Nome:', petInfo.name || 'Não informado'],
      ['Espécie:', petInfo.species === 'canino' ? 'Cão' : 'Gato'],
      ['Raça:', petInfo.breed || 'Não informada'],
      ['Idade:', petInfo.age || 'Não informada'],
      ['Sexo:', petInfo.sex || 'Não informado'],
      ['Peso:', petInfo.weight ? `${petInfo.weight} kg` : 'Não informado']
    ];
    
    // Configurações da tabela
    const colWidths = [100, 400];
    const rowHeight = 20;
    let y = doc.y;
    
    // Adicionar linhas da tabela
    tableData.forEach(([label, value], i) => {
      // Fundo alternado para melhor legibilidade
      if (i % 2 === 0) {
        doc.rect(doc.x, y, colWidths[0] + colWidths[1], rowHeight)
          .fill('#f6f6f6');
      }
      
      doc.font('Helvetica-Bold')
        .text(label, doc.x, y + 5, { width: colWidths[0] })
        .font('Helvetica')
        .text(value, doc.x + colWidths[0], y + 5, { width: colWidths[1] });
      
      y += rowHeight;
    });
    
    doc.moveDown(2);
  }
  
  _addSection(doc, title, content) {
    // Adicionar título da seção
    doc.fontSize(16)
      .font('Helvetica-Bold')
      .fillColor('#0066cc')
      .text(title)
      .fillColor('#000000')
      .moveDown(0.5);
    
    // Verificar tipo de conteúdo e formatar adequadamente
    if (typeof content === 'string') {
      // Conteúdo é texto simples
      doc.fontSize(12)
        .font('Helvetica')
        .text(content, {
          align: 'left',
          paragraphGap: 5
        })
        .moveDown(1);
    } else if (typeof content === 'object') {
      // Conteúdo é objeto - formatar como lista de itens
      doc.fontSize(12)
        .font('Helvetica');
      
      Object.entries(content).forEach(([key, value]) => {
        if (value) {
          // Formatar chave com capitalize first letter e substituir underscores
          const formattedKey = key
            .replace(/_/g, ' ')
            .replace(/\b\w/g, l => l.toUpperCase());
          
          doc.font('Helvetica-Bold')
            .text(`${formattedKey}:`, { continued: false })
            .font('Helvetica');
          
          // Verificar se o valor é objeto ou array
          if (typeof value === 'object') {
            // Indentar subinformações
            Object.entries(value).forEach(([subKey, subValue]) => {
              if (subValue) {
                const formattedSubKey = subKey
                  .replace(/_/g, ' ')
                  .replace(/\b\w/g, l => l.toUpperCase());
                
                doc.text(`   • ${formattedSubKey}: ${subValue}`, { indent: 20 });
              }
            });
          } else {
            doc.text(`${value}`, { indent: 10 });
          }
          
          doc.moveDown(0.5);
        }
      });
      
      doc.moveDown(1);
    }
    
    // Adicionar uma linha separadora
    doc.moveTo(doc.x, doc.y)
      .lineTo(doc.page.width - doc.page.margins.right, doc.y)
      .stroke('#cccccc')
      .moveDown(1);
  }
  
  _addFooter(doc) {
    // Salvar posição atual
    const currentY = doc.y;
    
    // Mover para a parte inferior da página
    doc.fontSize(10)
      .font('Helvetica-Italic')
      .text('IMPORTANTE: Este relatório foi gerado por um sistema de consulta veterinária virtual e não substitui uma avaliação veterinária presencial. As informações aqui contidas são apenas orientações gerais e devem ser validadas por um médico veterinário.', {
        width: doc.page.width - doc.page.margins.left - doc.page.margins.right,
        align: 'center',
        y: doc.page.height - 100
      });
    
    // Adicionar informações de contato
    doc.fontSize(9)
      .font('Helvetica')
      .text('VetChatBot - Assistente Veterinário Virtual | www.vetchatbot.com.br', {
        width: doc.page.width - doc.page.margins.left - doc.page.margins.right,
        align: 'center',
        y: doc.page.height - 60
      });
    
    // Adicionar numeração de página
    const totalPages = doc.bufferedPageRange().count;
    for (let i = 0; i < totalPages; i++) {
      doc.switchToPage(i);
      doc.fontSize(8)
        .text(`Página ${i + 1} de ${totalPages}`, 
          doc.page.width - doc.page.margins.right - 100,
          doc.page.height - 25, 
          { align: 'right' });
    }
    
    // Voltar para a posição original
    doc.switchToPage(doc.bufferedPageRange().count - 1);
    doc.y = currentY;
  }
  
  // Método para obter um relatório por ID
  getReport(reportId) {
    const reportPath = path.join(this.reportsPath, reportId);
    
    if (fs.existsSync(reportPath)) {
      return {
        id: reportId,
        path: reportPath,
        filename: reportId,
        url: `/api/reports/download/${reportId}`
      };
    }
    
    return null;
  }
  
  // Método para listar relatórios gerados
  listReports(limit = 10) {
    try {
      const files = fs.readdirSync(this.reportsPath)
        .filter(file => file.endsWith('.pdf'))
        .sort((a, b) => {
          // Ordenar por data de modificação (mais recente primeiro)
          return fs.statSync(path.join(this.reportsPath, b)).mtime.getTime() - 
                 fs.statSync(path.join(this.reportsPath, a)).mtime.getTime();
        })
        .slice(0, limit); // Limitar quantidade
      
      return files.map(file => {
        const stats = fs.statSync(path.join(this.reportsPath, file));
        return {
          id: file,
          filename: file,
          url: `/api/reports/download/${file}`,
          createdAt: stats.mtime,
          size: stats.size
        };
      });
    } catch (error) {
      logError(error, { function: 'PDFService.listReports' });
      return [];
    }
  }
  
  // Método para excluir relatórios antigos
  cleanupOldReports(maxAgeDays = 30) {
    try {
      const now = new Date();
      const maxAgeMs = maxAgeDays * 24 * 60 * 60 * 1000;
      
      const files = fs.readdirSync(this.reportsPath)
        .filter(file => file.endsWith('.pdf'));
      
      let removedCount = 0;
      
      files.forEach(file => {
        const filePath = path.join(this.reportsPath, file);
        const stats = fs.statSync(filePath);
        const fileAge = now - stats.mtime;
        
        if (fileAge > maxAgeMs) {
          fs.unlinkSync(filePath);
          removedCount++;
        }
      });
      
      logger.info(`🧹 Cleanup: ${removedCount} relatórios antigos removidos`);
      
      return { removedCount };
    } catch (error) {
      logError(error, { function: 'PDFService.cleanupOldReports' });
      return { removedCount: 0, error: error.message };
    }
  }
}

export default new PDFService();