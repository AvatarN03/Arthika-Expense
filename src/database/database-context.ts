import { createContext, useContext } from 'react';

import type { DatabaseClient } from './client';

export const DatabaseContext = createContext<DatabaseClient | null>(null);

export function useDatabase(): DatabaseClient {
  const client = useContext(DatabaseContext);
  if (!client) throw new Error('useDatabase must be used inside a ready DatabaseProvider.');
  return client;
}
