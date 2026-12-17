import React, { useState } from 'react';
import { useLocation } from 'react-router-dom';
import { sendAiChat, type AiChatHistoryItem } from '../../api';
import './AiConsultantWidget.css';

interface AiConsultantWidgetProps {
  currentCarId?: number | null;
  currentTrimId?: number | null;
}

const MAX_HISTORY_TURNS = 6;

export const AiConsultantWidget: React.FC<AiConsultantWidgetProps> = ({
  currentCarId = null,
  currentTrimId = null,
}) => {
  const { pathname } = useLocation();
  const carRouteMatch = /^\/cars\/(\d+)\/?$/.exec(pathname);
  const routeTrimId = carRouteMatch ? Number(carRouteMatch[1]) : null;
  const activeTrimId = currentTrimId
    ?? (routeTrimId !== null && Number.isSafeInteger(routeTrimId) ? routeTrimId : null);
  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [messages, setMessages] = useState<AiChatHistoryItem[]>([
    {
      role: 'assistant',
      content: 'Привіт! Я AI-консультант NAKATAY. Підкажу з вибором авто або комплектації.',
    },
  ]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || isLoading) return;

    const nextMessages: AiChatHistoryItem[] = [...messages, { role: 'user', content: trimmed }];
    const historyPayload = nextMessages.slice(-MAX_HISTORY_TURNS);

    setMessages(nextMessages);
    setInput('');
    setError(null);
    setIsLoading(true);

    try {
      const data = await sendAiChat({
        message: trimmed,
        history: historyPayload,
        currentCarId,
        currentTrimId: activeTrimId,
      });

      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: data.reply.trim() || 'Не вдалося сформувати відповідь.',
        },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Помилка з'єднання з сервером");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="ai-widget">
      {isOpen && (
        <div className="ai-widget__panel" role="dialog" aria-label="AI-консультант NAKATAY">
          <div className="ai-widget__header">
            <h3 className="ai-widget__title">AI-консультант NAKATAY</h3>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              aria-label="Закрити чат"
              className="ai-widget__close"
            >
              ✕
            </button>
          </div>

          <div className="ai-widget__messages">
            {messages.map((msg, idx) => (
              <div
                key={idx}
                className={`ai-widget__message ai-widget__message--${msg.role}`}
              >
                {msg.content}
              </div>
            ))}

            {isLoading && (
              <div className="ai-widget__status">Думаю...</div>
            )}

            {error && (
              <div className="ai-widget__error" role="alert">
                {error}
              </div>
            )}
          </div>

          <form onSubmit={handleSend} className="ai-widget__form">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Напишіть запитання..."
              disabled={isLoading}
              className="ai-widget__input"
            />
            <button
              type="submit"
              disabled={isLoading || !input.trim()}
              className="ai-widget__submit"
            >
              Надіслати
            </button>
          </form>
        </div>
      )}

      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className="ai-widget__launcher"
      >
        AI-консультант
      </button>
    </div>
  );
};

export default AiConsultantWidget;