import http from 'http';
import createApp from './app';
import env from './config/env';
import { connectDatabase, db } from './config/database';
import { connectRedis, getRedisClient } from './config/redis';
import logger from './utils/logger';

const startServer = async (): Promise<void> => {
  try {
    logger.info('===================================================');
    logger.info('  GED - Plateforme Documentaire Intelligente et Securisee');
    logger.info('  DSI - Ministere de l\'Education Nationale du Maroc');
    logger.info('===================================================');
    logger.info(`  Environnement : ${env.NODE_ENV}`);

    logger.info('[Boot] Connexion a PostgreSQL...');
    await connectDatabase();
    logger.info('[Boot] OK PostgreSQL connecte');

    logger.info('[Boot] Connexion a Redis...');
    await connectRedis();
    logger.info('[Boot] OK Redis connecte');

    const app = createApp();
    const server = http.createServer(app);

    server.listen(env.PORT, () => {
      logger.info(`[Boot] OK Serveur demarre sur le port ${env.PORT}`);
      logger.info(`[Boot] OK API disponible : http://localhost:${env.PORT}${env.API_PREFIX}`);
      logger.info(`[Boot] OK Health Check : http://localhost:${env.PORT}/health`);
      logger.info('===================================================');
    });

    const gracefulShutdown = async (signal: string): Promise<void> => {
      logger.info(`\n[Shutdown] Signal recu : ${signal} - Arret en cours...`);

      server.close(async () => {
        logger.info('[Shutdown] Serveur HTTP ferme');

        try {
          await getRedisClient().quit();
          logger.info('[Shutdown] OK Redis deconnecte');

          await db.close();
          logger.info('[Shutdown] OK PostgreSQL deconnecte');

          logger.info('[Shutdown] Arret propre effectue. Au revoir.');
          process.exit(0);
        } catch (err) {
          logger.error(`[Shutdown] Erreur lors de l'arret : ${(err as Error).message}`);
          process.exit(1);
        }
      });

      setTimeout(() => {
        logger.error('[Shutdown] Arret force apres timeout de 15s');
        process.exit(1);
      }, 15_000);
    };

    process.on('SIGTERM', () => void gracefulShutdown('SIGTERM'));
    process.on('SIGINT', () => void gracefulShutdown('SIGINT'));

    process.on('uncaughtException', (err: Error) => {
      logger.error(`[FATAL] Exception non capturee : ${err.message}`, { stack: err.stack });
      process.exit(1);
    });

    process.on('unhandledRejection', (reason: unknown) => {
      logger.error(`[FATAL] Promesse rejetee non geree : ${String(reason)}`);
      process.exit(1);
    });
  } catch (err) {
    logger.error(`[Boot] ECHEC du demarrage : ${(err as Error).message}`);
    process.exit(1);
  }
};

void startServer();
