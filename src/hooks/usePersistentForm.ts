import { useState, useEffect } from 'react';

export function usePersistentForm<T>(key: string, initialValue: T) {
  const [state, setState] = useState<T>(initialValue);
  const [isLoaded, setIsLoaded] = useState(false);

  useEffect(() => {
    try {
      const item = window.localStorage.getItem(key);
      if (item) {
        setState({ ...initialValue, ...JSON.parse(item) });
      }
    } catch (error) {
      console.warn('Error reading localStorage', error);
    }
    setIsLoaded(true);
  }, [key]);

  const setValue = (value: T | ((val: T) => T)) => {
    try {
      setState((prevState) => {
        const valueToStore = value instanceof Function ? value(prevState) : value;
        if (typeof window !== 'undefined') {
          // File contents can exceed localStorage's quota even when the file
          // meets the upload limit. Keep them in the live form state only.
          window.localStorage.setItem(key, JSON.stringify(valueToStore, (field, current) => {
            if (field === 'attachments') return [];
            if (typeof File !== 'undefined' && current instanceof File) return undefined;
            if (current && typeof current === 'object' && 'content' in current &&
                typeof current.content === 'string' && current.content.startsWith('data:')) return undefined;
            return current;
          }));
        }
        return valueToStore;
      });
    } catch (error) {
      console.warn('Error setting localStorage', error);
    }
  };

  const clear = () => {
    try {
      if (typeof window !== 'undefined') {
        window.localStorage.removeItem(key);
      }
      setState(initialValue);
    } catch (error) {
      console.warn('Error clearing localStorage', error);
    }
  };

  return [state, setValue, isLoaded, clear] as const;
}
