import type { FullConfig } from '@playwright/test';
import { createServer } from 'vite';
import type { ViteDevServer } from 'vite';
import { liveApiOrigin } from './live-api';

export default async function startFrontend(config: FullConfig) {
  const servers: ViteDevServer[] = [];
  try {
    for (const project of new Map(config.projects.map(project => [project.use.baseURL, project])).values()) {
      const baseURL = project.use.baseURL;
      if (!baseURL) throw new Error('Configure a local baseURL for the AQA server.');
      const { hostname, port } = new URL(baseURL);
      if (!['localhost', '127.0.0.1'].includes(hostname) || !port) {
        throw new Error('AQA_FRONTEND_URL must use localhost or 127.0.0.1 with an explicit port.');
      }
      const api = project.name === 'live' ? liveApiOrigin : baseURL;
      const server = await createServer({
        define: { 'import.meta.env.VITE_API_BASE_URL': JSON.stringify(api) },
        server: { host: hostname, port: Number(port), strictPort: true, ws: false },
      });
      servers.push(server);
      await server.listen();
    }
  } catch (error) {
    await Promise.allSettled(servers.map(server => server.close()));
    throw error;
  }
  return async () => { await Promise.all(servers.map(server => server.close())); };
}
