// notification.routes.ts - routes pour les notifications

import { Router } from 'express';
import { authenticate } from '../../middlewares/authenticate';
import { ApiResponse } from '../../shared/ApiResponse';
import { notificationService } from './notification.service';

const router = Router();

const parseQueryInt = (val: unknown, defaultVal: number): number => {
  const n = parseInt(String(val ?? defaultVal), 10);
  return isNaN(n) ? defaultVal : Math.max(1, n);
};

router.use(authenticate);

router.get('/', async (req, res): Promise<void> => {
  const userId = req.user!.userId;
  const page = parseQueryInt(req.query['page'], 1);
  const limit = Math.min(parseQueryInt(req.query['limit'], 20), 100);
  const onlyUnread = req.query['unread'] === 'true';

  const { notifications, total } = await notificationService.findByUser(userId, page, limit, onlyUnread);
  ApiResponse.paginated(res, notifications, { page, limit, total });
});

router.patch('/:id/read', async (req, res): Promise<void> => {
  const notification = await notificationService.markAsRead(req.params['id']!, req.user!.userId);
  ApiResponse.success(res, notification, 'Notification marquee comme lue');
});

router.patch('/read-all', async (req, res): Promise<void> => {
  const count = await notificationService.markAllAsRead(req.user!.userId);
  ApiResponse.success(res, { updated: count }, `${count} notification(s) marquee(s) comme lue(s)`);
});

router.get('/unread-count', async (req, res): Promise<void> => {
  const { total } = await notificationService.findByUser(req.user!.userId, 1, 1, true);
  ApiResponse.success(res, { count: total }, 'Notifications non lues');
});

router.get('/preferences', async (req, res): Promise<void> => {
  const preferences = await notificationService.getPreferences(req.user!.userId);
  ApiResponse.success(res, preferences, 'Preferences de notification');
});

const ALLOWED_PREFERENCE_KEYS = [
  'emailEnabled',
  'inAppEnabled',
  'docApprovedNotif',
  'docRejectedNotif',
  'workflowNotif',
  'securityNotif',
] as const;

router.patch('/preferences', async (req, res): Promise<void> => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const updates: Record<string, boolean> = {};

  for (const key of ALLOWED_PREFERENCE_KEYS) {
    if (body[key] !== undefined) {
      if (typeof body[key] !== 'boolean') {
        ApiResponse.error(res, `La preference "${key}" doit etre un booleen`, 400);
        return;
      }
      updates[key] = body[key] as boolean;
    }
  }

  const preferences = await notificationService.updatePreferences(req.user!.userId, updates);
  ApiResponse.success(res, preferences, 'Preferences mises a jour');
});

export default router;
