import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { MdDirectionsCarFilled } from 'react-icons/md';
import {
  formatCarPrice,
  getCarImageUrl,
  sendAiChat,
  type AiChatHistoryItem,
  type AiRecommendedCar,
} from '../../api';
import { useChatContext } from '../../context/ChatContext';
import './AiConsultantWidget.css';

interface AiConsultantWidgetProps {
  currentCarId?: number | null;
  currentTrimId?: number | null;
}

interface ChatMessage extends AiChatHistoryItem {
  recommendedCars?: AiRecommendedCar[];
}

const MAX_HISTORY_TURNS = 6;

export const AiConsultantWidget: React.FC<AiConsultantWidgetProps> = ({
  currentCarId = null,
  currentTrimId = null,
}) => {
  const { context: pageContext } = useChatContext();
  const effectiveCarId = currentCarId ?? pageContext.carId;
  const effectiveTrimId = currentTrimId ?? pageContext.trimId;

  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: 'assistant',
      content: 'Привіт! Я AI-консультант NAKATAY. Підкажу з вибором авто або комплектації.',
    },
  ]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || isLoading) return;

    const nextMessages: ChatMessage[] = [...messages, { role: 'user', content: trimmed }];
    const historyPayload: AiChatHistoryItem[] = nextMessages
      .slice(-MAX_HISTORY_TURNS)
      .map(({ role, content }) => ({ role, content }));

    setMessages(nextMessages);
    setInput('');
    setError(null);
    setIsLoading(true);

    try {
      const data = await sendAiChat({
        message: trimmed,
        history: historyPayload,
        currentCarId: effectiveCarId,
        currentTrimId: effectiveTrimId,
      });

      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: data.reply.trim() || 'Не вдалося сформувати відповідь.',
          recommendedCars: data.recommendedCars,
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
            <div>
              <h3 className="ai-widget__title">AI-консультант NAKATAY</h3>
              <span className="ai-widget__context" aria-live="polite">
                {pageContext.label
                  ? `Контекст: ${pageContext.label}`
                  : 'Контекст: загальний каталог'}
              </span>
            </div>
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
                className={`ai-widget__message-group ai-widget__message-group--${msg.role}`}
              >
                <div className={`ai-widget__message ai-widget__message--${msg.role}`}>
                  {msg.content}
                </div>

                {msg.role === 'assistant' && msg.recommendedCars && msg.recommendedCars.length > 0 && (
                  <div className="ai-widget__cars" aria-label="Рекомендовані автомобілі">
                    {msg.recommendedCars.map((car) => {
                      const imageUrl = getCarImageUrl(car.imageUrl);
                      const carLink = `/cars/${car.id}`;
                      const configLink = `/create?carId=${car.id}`;

                      return (
                        <article key={`${car.id}-${car.trimId}`} className="ai-car-card">
                          <div className="ai-car-card__image">
                            {imageUrl ? (
                              <img src={imageUrl} alt={car.title} loading="lazy" />
                            ) : (
                              <MdDirectionsCarFilled aria-hidden="true" />
                            )}
                          </div>

                          <div className="ai-car-card__body">
                            <h4 className="ai-car-card__title" title={car.title}>
                              {car.title}
                            </h4>
                            <p className="ai-car-card__price">{formatCarPrice(car.price)}</p>

                            <div className="ai-car-card__actions">
                              <Link
                                to={carLink}
                                className="ai-car-card__btn ai-car-card__btn--secondary"
                                onClick={() => setIsOpen(false)}
                              >
                                Детальніше
                              </Link>
                              <Link
                                to={configLink}
                                className="ai-car-card__btn ai-car-card__btn--primary"
                                onClick={() => setIsOpen(false)}
                              >
                                Конфігуратор
                              </Link>
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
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
