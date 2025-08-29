// frontend/src/components/chat/MessageInput.jsx
import React, { useState, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Send, Loader2 } from 'lucide-react';

/**
 * Props:
 * - onSendMessage: (text: string) => Promise<void> | void
 * - isLoading: boolean
 * - maxLength?: number (default: 800)
 */
export default function MessageInput({ onSendMessage, isLoading, maxLength = 800 }) {
  const [text, setText] = useState('');
  const [isComposing, setIsComposing] = useState(false); // evita enviar durante IME
  const inputRef = useRef(null);

  const canSend = !isLoading && text.trim().length > 0;

  const submit = () => {
    const value = text.trim();
    if (!value) return;
    onSendMessage?.(value);
    setText('');
    // re-foca no input após enviar
    inputRef.current?.focus();
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (canSend) submit();
  };

  const handleKeyDown = (e) => {
    // Enter já submete o form por padrão, mas garantimos IME-safe:
    if (e.key === 'Enter' && !isComposing) {
      // Deixa o submit do form acontecer
    }
  };

  return (
    <form onSubmit={handleSubmit} className="p-4 border-t border-gray-200 bg-white">
      <div className="flex items-center gap-3">
        <Input
          ref={inputRef}
          type="text"
          value={text}
          onChange={(e) => {
            const v = e.target.value;
            if (v.length <= maxLength) setText(v);
          }}
          onKeyDown={handleKeyDown}
          onCompositionStart={() => setIsComposing(true)}
          onCompositionEnd={() => setIsComposing(false)}
          placeholder={isLoading ? 'Enviando…' : 'Digite sua mensagem...'}
          className="flex-1 focus-visible:ring-blue-500"
          disabled={isLoading}
          name="chat-input"
          autoComplete="off"
          autoFocus
          aria-label="Mensagem para o VetChatBot"
          aria-disabled={isLoading}
        />

        <Button
          type="submit"
          className="bg-gradient-to-r from-blue-600 to-green-500 hover:from-blue-700 hover:to-green-600 text-white rounded-lg px-4 py-2 transition-all duration-300 shadow hover:shadow-md"
          disabled={!canSend}
          aria-busy={isLoading}
          aria-label="Enviar mensagem"
          title="Enviar (Enter)"
        >
          {isLoading ? (
            <Loader2 className="w-5 h-5 animate-spin" />
          ) : (
            <Send className="w-5 h-5" />
          )}
        </Button>
      </div>

      {/* contador opcional, sem poluir */}
      <div className="mt-1 text-right text-xs text-gray-400 select-none">
        {text.length}/{maxLength}
      </div>
    </form>
  );
}
