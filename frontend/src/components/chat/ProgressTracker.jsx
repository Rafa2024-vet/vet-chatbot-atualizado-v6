// frontend/src/components/chat/ProgressTracker.jsx
import React from 'react';
import { motion } from 'framer-motion';
import { 
  Stethoscope, 
  Cat, 
  Dog, 
  FileText, 
  Brain, 
  Heart,
  CheckCircle
} from 'lucide-react';

const ProgressTracker = ({ progress, currentAgent }) => {
  const stages = [
    {
      id: 'triage',
      name: 'Triagem',
      icon: Stethoscope,
      color: 'blue',
      description: 'Identificação inicial'
    },
    {
      id: 'specialist',
      name: 'Especialista',
      icon: currentAgent === 'feline' ? Cat : Dog,
      color: currentAgent === 'feline' ? 'purple' : 'amber',
      description: 'Consulta especializada'
    },
    {
      id: 'diagnosis',
      name: 'Diagnóstico',
      icon: Brain,
      color: 'red',
      description: 'Análise e hipóteses'
    },
    {
      id: 'treatment',
      name: 'Tratamento',
      icon: Heart,
      color: 'green',
      description: 'Plano terapêutico'
    },
    {
      id: 'report',
      name: 'Relatório',
      icon: FileText,
      color: 'indigo',
      description: 'Documentação final'
    }
  ];

  // Determinar estágio atual baseado no progresso
  const getCurrentStageIndex = () => {
    if (progress <= 25) return 0;
    if (progress <= 50) return 1;
    if (progress <= 75) return 2;
    if (progress <= 95) return 3;
    return 4;
  };

  const currentStageIndex = getCurrentStageIndex();

  return (
    <div className="w-full">
      {/* Barra de progresso principal */}
      <div className="relative mb-4">
        <div className="h-2 bg-white/30 rounded-full overflow-hidden">
          <motion.div
            className="h-full bg-gradient-to-r from-white to-blue-100 rounded-full"
            initial={{ width: 0 }}
            animate={{ width: `${progress}%` }}
            transition={{ duration: 0.8, ease: "easeOut" }}
          />
        </div>
        
        {/* Indicador de progresso */}
        <div className="absolute -top-8 left-0 right-0 flex justify-between text-xs text-white/80">
          <span>0%</span>
          <span className="font-medium">{Math.round(progress)}%</span>
          <span>100%</span>
        </div>
      </div>

      {/* Estágios detalhados */}
      <div className="flex items-center justify-between">
        {stages.map((stage, index) => {
          const isCompleted = index < currentStageIndex;
          const isCurrent = index === currentStageIndex;
          const isUpcoming = index > currentStageIndex;

          const getStageColor = () => {
            if (isCompleted) return 'text-green-400 bg-green-400/20';
            if (isCurrent) return `text-${stage.color}-400 bg-${stage.color}-400/20`;
            return 'text-white/40 bg-white/10';
          };

          const getConnectorColor = () => {
            return isCompleted ? 'bg-green-400' : 'bg-white/20';
          };

          return (
            <div key={stage.id} className="flex flex-col items-center relative">
              {/* Conector */}
              {index < stages.length - 1 && (
                <div className="absolute top-6 left-6 w-full h-0.5 z-0">
                  <motion.div
                    className={`h-full ${getConnectorColor()}`}
                    initial={{ scaleX: 0 }}
                    animate={{ scaleX: isCompleted ? 1 : 0 }}
                    transition={{ duration: 0.5, delay: index * 0.1 }}
                    style={{ transformOrigin: 'left' }}
                  />
                </div>
              )}

              {/* Ícone do estágio */}
              <motion.div
                className={`w-12 h-12 rounded-full flex items-center justify-center relative z-10 transition-all duration-300 ${getStageColor()}`}
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ duration: 0.3, delay: index * 0.1 }}
                whileHover={{ scale: 1.1 }}
              >
                {isCompleted ? (
                  <CheckCircle className="w-6 h-6" />
                ) : (
                  <stage.icon className="w-6 h-6" />
                )}
                
                {/* Pulsing effect para estágio atual */}
                {isCurrent && (
                  <motion.div
                    className={`absolute inset-0 rounded-full bg-${stage.color}-400/30`}
                    animate={{ scale: [1, 1.2, 1] }}
                    transition={{ duration: 2, repeat: Infinity }}
                  />
                )}
              </motion.div>

              {/* Nome do estágio */}
              <div className="mt-2 text-center">
                <div className={`text-sm font-medium ${
                  isCurrent ? 'text-white' : 
                  isCompleted ? 'text-green-400' : 
                  'text-white/60'
                }`}>
                  {stage.name}
                </div>
                
                {/* Descrição (apenas para estágio atual em telas maiores) */}
                {isCurrent && (
                  <motion.div
                    className="hidden md:block text-xs text-white/80 mt-1"
                    initial={{ opacity: 0, y: 5 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.3 }}
                  >
                    {stage.description}
                  </motion.div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Informação adicional do estágio atual */}
      <motion.div
        className="mt-4 text-center"
        key={currentStageIndex} // Re-animar quando o estágio muda
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
      >
        <div className="text-sm text-white/90 font-medium">
          {stages[currentStageIndex]?.name}
        </div>
        <div className="text-xs text-white/70">
          {stages[currentStageIndex]?.description}
        </div>
      </motion.div>
    </div>
  );
};

export default ProgressTracker;