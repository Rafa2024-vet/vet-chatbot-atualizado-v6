// backend/src/routes/reports.js
import express from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import PDFService from '../services/PDFService.js';
import { logger, logError } from '../utils/logger.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const router = express.Router();

// Gerar relatório PDF
router.post('/generate', async (req, res) => {
  try {
    const { sessionId, petInfo, anamnesis, diagnosis, treatment } = req.body;
    
    if (!sessionId || !petInfo) {
      return res.status(400).json({
        success: false,
        message: 'Dados insuficientes para gerar relatório'
      });
    }
    
    const reportData = {
      sessionId,
      petInfo,
      anamnesis,
      diagnosis,
      treatment,
      timestamp: new Date()
    };
    
    const report = await PDFService.generateReport(reportData);
    
    return res.json({
      success: true,
      report
    });
  } catch (error) {
    logError(error, { function: 'reports.generate', body: req.body });
    
    return res.status(500).json({
      success: false,
      message: 'Erro ao gerar relatório',
      error: error.message
    });
  }
});

// Baixar relatório PDF
router.get('/download/:reportId', (req, res) => {
  try {
    const { reportId } = req.params;
    
    // Sanitizar ID para evitar path traversal
    const sanitizedId = path.basename(reportId);
    
    // Buscar relatório
    const report = PDFService.getReport(sanitizedId);
    
    if (!report) {
      return res.status(404).json({
        success: false,
        message: 'Relatório não encontrado'
      });
    }
    
    // Verificar se arquivo existe
    if (!fs.existsSync(report.path)) {
      return res.status(404).json({
        success: false,
        message: 'Arquivo do relatório não encontrado'
      });
    }
    
    // Definir headers
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${sanitizedId}"`);
    
    // Enviar arquivo
    const fileStream = fs.createReadStream(report.path);
    fileStream.pipe(res);
    
    logger.info(`📄 Relatório ${sanitizedId} baixado`);
  } catch (error) {
    logError(error, { function: 'reports.download', reportId: req.params.reportId });
    
    return res.status(500).json({
      success: false,
      message: 'Erro ao baixar relatório',
      error: error.message
    });
  }
});

// Listar relatórios
router.get('/list', async (req, res) => {
  try {
    const { limit } = req.query;
    const reports = PDFService.listReports(parseInt(limit) || 10);
    
    return res.json({
      success: true,
      reports
    });
  } catch (error) {
    logError(error, { function: 'reports.list' });
    
    return res.status(500).json({
      success: false,
      message: 'Erro ao listar relatórios',
      error: error.message
    });
  }
});

// Limpar relatórios antigos
router.post('/cleanup', async (req, res) => {
  try {
    const { maxAgeDays } = req.body;
    const result = PDFService.cleanupOldReports(parseInt(maxAgeDays) || 30);
    
    return res.json({
      success: true,
      ...result
    });
  } catch (error) {
    logError(error, { function: 'reports.cleanup' });
    
    return res.status(500).json({
      success: false,
      message: 'Erro ao limpar relatórios antigos',
      error: error.message
    });
  }
});

export default router;