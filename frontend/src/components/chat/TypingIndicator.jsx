// frontend/src/components/chat/TypingIndicator.jsx
import React from 'react';
import { motion } from 'framer-motion';

const TypingIndicator = ({ variant = 'default' }) => {
  const variants = {
    default: {
      container: 'bg-gray-100 rounded-2xl rounded-bl-md p-4 inline-block shadow-sm',
      dotColor: 'bg-gray-400'
    },
    compact: {
      container: 'bg-gray-100 rounded-lg p-3 inline-block',
      dotColor: 'bg-gray-500'
    },
    bubble: {
      container: 'bg-white rounded-2xl rounded-bl-md p-4 inline-block shadow-md border border-gray-100',
      dotColor: 'bg-blue-400'
    }
  };

  const currentVariant = variants[variant] || variants.default;

  const dotVariants = {
    start: { y: 0 },
    animate: { 
      y: [-4, 0, -4],
      transition: {
        duration: 0.6,
        repeat: Infinity,
        ease: "easeInOut"
      }
    }
  };

  const containerVariants = {
    start: { opacity: 0, scale: 0.8 },
    animate: { 
      opacity: 1, 
      scale: 1,
      transition: {
        duration: 0.3,
        ease: "easeOut"
      }
    }
  };

  return (
    <motion.div
      className={currentVariant.container}
      variants={containerVariants}
      initial="start"
      animate="animate"
    >
      <div className="flex items-center space-x-1">
        {/* Três pontos animados */}
        {[0, 1, 2].map((index) => (
          <motion.div
            key={index}
            className={`w-2 h-2 rounded-full ${currentVariant.dotColor}`}
            variants={dotVariants}
            initial="start"
            animate="animate"
            style={{
              animationDelay: `${index * 0.2}s`
            }}
            transition={{
              delay: index * 0.2,
              duration: 0.6,
              repeat: Infinity,
              ease: "easeInOut"
            }}
          />
        ))}
        
        {/* Texto opcional */}
        <motion.span 
          className="ml-2 text-sm text-gray-600"
          initial={{ opacity: 0 }}
          animate={{ opacity: [0, 1, 0] }}
          transition={{ 
            duration: 2, 
            repeat: Infinity,
            ease: "easeInOut"
          }}
        >
          Digitando...
        </motion.span>
      </div>
    </motion.div>
  );
};

export default TypingIndicator;