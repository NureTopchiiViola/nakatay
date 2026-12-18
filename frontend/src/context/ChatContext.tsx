import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';

export interface ChatPageContext {
  carId: number | null;
  trimId: number | null;
  label: string | null;
}

interface ChatContextValue {
  context: ChatPageContext;
  setPageContext: (next: ChatPageContext) => void;
  clearPageContext: () => void;
}

const EMPTY_CONTEXT: ChatPageContext = {
  carId: null,
  trimId: null,
  label: null,
};

const ChatContext = createContext<ChatContextValue>({
  context: EMPTY_CONTEXT,
  setPageContext: () => {},
  clearPageContext: () => {},
});

function parsePositiveInt(value: string | null): number | null {
  if (!value || !/^\d+$/.test(value)) return null;
  const num = Number(value);
  return Number.isSafeInteger(num) && num > 0 ? num : null;
}

export const ChatContextProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { pathname, search } = useLocation();
  const [explicitContext, setExplicitContext] = useState<{ key: string; value: ChatPageContext } | null>(null);

  const routeKey = `${pathname}${search}`;

  const routeFallback = useMemo<ChatPageContext>(() => {
    const carMatch = /^\/cars\/(\d+)\/?$/.exec(pathname);
    if (carMatch) {
      const id = parsePositiveInt(carMatch[1]);
      return id ? { carId: id, trimId: null, label: `Авто #${id}` } : EMPTY_CONTEXT;
    }

    if (pathname === '/create') {
      const params = new URLSearchParams(search);
      const carId = parsePositiveInt(params.get('carId'));
      return carId
        ? { carId, trimId: null, label: `Конфігуратор · авто #${carId}` }
        : { carId: null, trimId: null, label: 'Конфігуратор' };
    }

    return EMPTY_CONTEXT;
  }, [pathname, search]);

  const setPageContext = useCallback(
    (next: ChatPageContext) => {
      setExplicitContext({ key: routeKey, value: next });
    },
    [routeKey],
  );

  const clearPageContext = useCallback(() => {
    setExplicitContext(null);
  }, []);

  useEffect(() => {
    if (explicitContext && explicitContext.key !== routeKey) {
      setExplicitContext(null);
    }
  }, [explicitContext, routeKey]);

  const activeContext =
    explicitContext && explicitContext.key === routeKey ? explicitContext.value : routeFallback;

  return (
    <ChatContext.Provider value={{ context: activeContext, setPageContext, clearPageContext }}>
      {children}
    </ChatContext.Provider>
  );
};

export function useChatContext() {
  return useContext(ChatContext);
}
