// frontend/src/components/chat/AgentAvatar.jsx
import React from 'react';
import { motion } from 'framer-motion';
import { 
  Cat, 
  Dog, 
  User, 
  Stethoscope, 
  Brain,
  Heart,
  Bot 
} from 'lucide-react';

const AgentAvatar = ({ agentType, size = 'md', showLabel = true, isActive = false }) => {
  const getAvatarContent = () => {
    switch (agentType) {
      case 'triage':
        return {
          icon: <Stethoscope className="text-blue-600" size={getIconSize()} />,
          bgColor: 'bg-blue-100',
          textColor: 'text-blue-600',
          name: 'Triagem',
          borderColor: 'border-blue-200'
        };
      case 'feline':
      case 'feline_specialist':
        return {
          icon: <Cat className="text-purple-600" size={getIconSize()} />,
          bgColor: 'bg-purple-100',
          textColor: 'text-purple-600',
          name: 'Esp. Felino',
          borderColor: 'border-purple-200'
        };
      case 'canine':
      case 'canine_specialist':
        return {
          icon: <Dog className="text-amber-600" size={getIconSize()} />,
          bgColor: 'bg-amber-100',
          textColor: 'text-amber-600',
          name: 'Esp. Canino',
          borderColor: 'border-amber-200'
        };
      case 'anamnesis':
        return {
          icon: <User className="text-green-600" size={getIconSize()} />,
          bgColor: 'bg-green-100',
          textColor: 'text-green-600',
          name: 'Anamnese',
          borderColor: 'border-green-200'
        };
      case 'diagnosis':
        return {
          icon: <Brain className="text-red-600" size={getIconSize()} />,
          bgColor: 'bg-red-100',
          textColor: 'text-red-600',
          name: 'Diagnóstico',
          borderColor: 'border-red-200'
        };
      case 'treatment':
        return {
          icon: <Heart className="text-indigo-600" size={getIconSize()} />,
          bgColor: 'bg-indigo-100',
          textColor: 'text-indigo-600',
          name: 'Tratamento',
          borderColor: 'border-indigo-200'
        };
      default:
        return {
          icon: <Bot className="text-blue-600" size={getIconSize()} />,
          bgColor: 'bg-blue-100',
          textColor: 'text-blue-600',
          name: 'VetChatBot',
          borderColor: 'border-blue-200'
        };
    }
  };

  const getIconSize = () => {
    switch (size) {
      case 'sm': return 14;
      case 'lg': return 24;
      case 'xl': return 32;
      default: return 18;
    }
  };

  const getAvatarSize = () => {
    switch (size) {
      case 'sm': return 'w-8 h-8';
      case 'lg': return 'w-12 h-12';
      case 'xl': return 'w-16 h-16';
      default: return 'w-10 h-10';
    }
  };

  const getLabelSize = () => {
    switch (size) {
      case 'sm': return 'text-xs';
      case 'lg': return 'text-sm';
      case 'xl': return 'text-base';
      default: return 'text-xs';
    }
  };

  const { icon, bgColor, textColor, name, borderColor } = getAvatarContent();

  return (
    <motion.div 
      className="flex flex-col items-center"
      initial={{ opacity: 0, scale: 0.8 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.3 }}
      whileHover={{ scale: 1.05 }}
    >
      {/* Avatar Circle */}
      <motion.div 
        className={`
          ${getAvatarSize()} 
          rounded-full 
          ${bgColor} 
          ${borderColor}
          flex items-center justify-center 
          relative
          ${isActive ? 'border-2 shadow-lg' : 'border'}
          transition-all duration-200
        `}
        animate={isActive ? { 
          boxShadow: ['0 0 0 0 rgba(59, 130, 246, 0.4)', '0 0 0 10px rgba(59, 130, 246, 0)']
        } : {}}
        transition={isActive ? { 
          duration: 1.5, 
          repeat: Infinity 
        } : {}}
      >
        {icon}
        
        {/* Active indicator */}
        {isActive && (
          <motion.div
            className="absolute -top-1 -right-1 w-3 h-3 bg-green-500 rounded-full border-2 border-white"
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ delay: 0.2 }}
          />
        )}
      </motion.div>

      {/* Label */}
      {showLabel && (
        <motion.span 
          className={`${getLabelSize()} ${textColor} font-medium mt-1 text-center leading-tight`}
          initial={{ opacity: 0, y: 5 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1, duration: 0.2 }}
        >
          {name}
        </motion.span>
      )}
    </motion.div>
  );
};

export default AgentAvatar;