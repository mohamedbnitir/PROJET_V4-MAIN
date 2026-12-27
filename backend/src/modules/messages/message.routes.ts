// message.routes.ts - routes API de la messagerie interne

import { Router } from 'express';
import { authenticate } from '../../middlewares/authenticate';
import * as messageController from './message.controller';

const router = Router();

router.use(authenticate);

router.get('/contacts', messageController.listContacts);
router.get('/conversations', messageController.listConversations);
router.post('/conversations', messageController.createConversation);
router.get('/conversations/:conversationId/messages', messageController.listMessages);
router.post('/conversations/:conversationId/messages', messageController.sendMessage);
router.patch('/conversations/:conversationId/read', messageController.markRead);

export default router;
