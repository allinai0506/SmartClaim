import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createAiRouter } from './server/aiRoutes.ts';
import { getConfiguredModel, isAiConfigured } from './server/geminiClient.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const HOST = '0.0.0.0';
const IS_PROD = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();

  app.disable('x-powered-by');
  app.use(express.json({ limit: '15mb' }));

  // Health check endpoint (never leaks GEMINI_API_KEY)
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      aiConfigured: isAiConfigured(),
      model: getConfiguredModel(),
      mode: IS_PROD ? 'production' : 'development',
      timestamp: new Date().toISOString(),
    });
  });

  // Multimodal & structured AI routes
  app.use('/api/ai', createAiRouter());

  // Catch unmatched /api/* paths with JSON 404
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({
      ok: false,
      error: 'API route not found',
    });
  });

  // Body parser / JSON syntax error handler
  app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
    if (req.path.startsWith('/api')) {
      const status =
        typeof err === 'object' && err !== null && 'status' in err
          ? Number((err as { status?: number }).status) || 400
          : 400;
      const isPayloadTooLarge = status === 413;
      return res.status(status).json({
        source: 'fallback_local',
        latencyMs: 0,
        data: null,
        warnings: [
          isPayloadTooLarge
            ? '上传文件体积超过服务端 15MB 请求上限，请压缩后重试。'
            : '请求格式校验失败，已切换本地兜底模式。',
        ],
        fallbackReason: 'INVALID_INPUT',
      });
    }
    return next(err);
  });

  if (IS_PROD) {
    const distDir = path.resolve(__dirname, 'dist');
    const indexHtml = path.resolve(distDir, 'index.html');
    app.use(express.static(distDir, { index: false }));

    app.get('*', (req: Request, res: Response) => {
      if (req.path.startsWith('/api')) {
        return res.status(404).json({ ok: false, error: 'API route not found' });
      }
      if (!fs.existsSync(indexHtml)) {
        return res.status(503).send('Production build missing. Run `npm run build` first.');
      }
      return res.sendFile(indexHtml);
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, HOST, () => {
    console.log(
      `[SmartClaim Server] Listening on http://${HOST}:${PORT} (${IS_PROD ? 'prod' : 'dev'}, aiConfigured=${isAiConfigured()}, model=${getConfiguredModel()})`
    );
  });
}

startServer().catch((err) => {
  console.error('[SmartClaim Server] Failed to start:', err);
  process.exit(1);
});
