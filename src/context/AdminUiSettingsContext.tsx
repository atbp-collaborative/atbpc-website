/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

'use client';

import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { AdminUiPreferences, DisplayMode } from '@/types';
import { updateAdminUiPreferencesAction } from '@/app/actions/admin-mutations';

interface AdminUiSettingsContextType {
  preferences: AdminUiPreferences;
  getDisplayMode: (page: 'projects' | 'people') => DisplayMode;
  setDisplayMode: (page: 'projects' | 'people', mode: DisplayMode) => void;
  getActiveTab: (page: 'roles' | 'content') => string | undefined;
  setActiveTab: (page: 'roles' | 'content', tab: string) => void;
}

const DEFAULT_PREFERENCES: AdminUiPreferences = {
  theme: 'dark',
  views: {
    projects: 'grid',
    people: 'list',
    roles: 'roles',
  },
};

const AdminUiSettingsContext = createContext<AdminUiSettingsContextType | undefined>(undefined);

export const AdminUiSettingsProvider: React.FC<{
  initialPreferences?: AdminUiPreferences;
  children: React.ReactNode;
}> = ({ initialPreferences, children }) => {
  const [preferences, setPreferences] = useState<AdminUiPreferences>(initialPreferences || DEFAULT_PREFERENCES);

  const isInitialMount = useRef(true);

  // Persist to server in background if user is authenticated
  const syncToServer = useCallback(async (updated: AdminUiPreferences) => {
    try {
      await updateAdminUiPreferencesAction(updated);
    } catch {
      // In bypass or unauthenticated dev mode, ignore server sync errors
    }
  }, []);

  // Persist authenticated preferences to Supabase.
  useEffect(() => {
    if (isInitialMount.current) {
      isInitialMount.current = false;
      return;
    }

    syncToServer(preferences);
  }, [preferences, syncToServer]);

  const getDisplayMode = useCallback(
    (page: 'projects' | 'people'): DisplayMode => {
      return preferences.views?.[page] || (page === 'projects' ? 'grid' : 'list');
    },
    [preferences]
  );

  const setDisplayMode = useCallback(
    (page: 'projects' | 'people', mode: DisplayMode) => {
      setPreferences((prev) => ({
        ...prev,
        views: {
          ...prev.views,
          [page]: mode,
        },
      }));
    },
    []
  );

  const getActiveTab = useCallback(
    (page: 'roles' | 'content'): string | undefined => {
      return preferences.views?.[page];
    },
    [preferences]
  );

  const setActiveTab = useCallback(
    (page: 'roles' | 'content', tab: string) => {
      setPreferences((prev) => ({
        ...prev,
        views: {
          ...prev.views,
          [page]: tab,
        },
      }));
    },
    []
  );

  return (
    <AdminUiSettingsContext.Provider
      value={{
        preferences,
        getDisplayMode,
        setDisplayMode,
        getActiveTab,
        setActiveTab,
      }}
    >
      {children}
    </AdminUiSettingsContext.Provider>
  );
};

export function useAdminUiSettings(): AdminUiSettingsContextType {
  const ctx = useContext(AdminUiSettingsContext);
  if (!ctx) {
    return {
      preferences: DEFAULT_PREFERENCES,
      getDisplayMode: (page) => (page === 'projects' ? 'grid' : 'list'),
      setDisplayMode: () => {},
      getActiveTab: () => undefined,
      setActiveTab: () => {},
    };
  }
  return ctx;
}
