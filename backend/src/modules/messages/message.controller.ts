// message.controller.ts - controleur de la messagerie interne

import { Request, Response } from 'express';
import { ApiResponse } from '../../shared/ApiResponse';
import { messageService } from './message.service';
import { validateCreateConversationInput, validateSendMessageInput } from './message.validation';

export const listContacts = async (req: Request, res: Response): Promise<void> => {
  const search = typeof req.query['search'] === 'string' ? req.query['search'] : undefined;
  const documentId = typeof req.query['documentId'] === 'string' ? req.query['documentId'] : undefined;
  const contacts = await messageService.listContacts(req.user!.userId, search, documentId);
  ApiResponse.success(res, contacts, 'Contacts disponibles');
};

export const listConversations = async (req: Request, res: Response): Promise<void> => {
  const search = typeof req.query['search'] === 'string' ? req.query['search'] : undefined;
  const conversations = await messageService.listConversations(req.user!.userId, search);
  ApiResponse.success(res, conversations, 'Conversations recuperees');
};

export const createConversation = async (req: Request, res: Response): Promise<void> => {
  const input = validateCreateConversationInput(req.body);
  const conversation = await messageService.createConversation(req.user!.userId, input);
  ApiResponse.created(res, conversation, 'Conversation creee');
};

export const listMessages = async (req: Request, res: Response): Promise<void> => {
  const messages = await messageService.listMessages(req.params['conversationId']!, req.user!.userId);
  ApiResponse.success(res, messages, 'Messages recuperes');
};

export const sendMessage = async (req: Request, res: Response): Promise<void> => {
  const input = validateSendMessageInput(req.body);
  const message = await messageService.sendMessage(
    req.params['conversationId']!,
    req.user!.userId,
    input.body
  );
  ApiResponse.created(res, message, 'Message envoye');
};

export const markRead = async (req: Request, res: Response): Promise<void> => {
  const updated = await messageService.markConversationRead(
    req.params['conversationId']!,
    req.user!.userId
  );
  ApiResponse.success(res, { updated }, 'Conversation marquee comme lue');
};
