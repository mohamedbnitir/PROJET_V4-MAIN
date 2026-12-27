// message.validation.ts - validation stricte de la messagerie interne

import { AppError } from '../../shared/AppError';
import { HttpStatus } from '../../shared/enums';
import type { CreateConversationInput, SendMessageInput } from './message.model';

const MAX_SUBJECT_LENGTH = 200;
const MAX_BODY_LENGTH = 4000;

export function validateCreateConversationInput(body: unknown): CreateConversationInput {
  const data = (body ?? {}) as Record<string, unknown>;

  if (typeof data.subject !== 'string' || data.subject.trim().length === 0) {
    throw new AppError('Le sujet de la conversation est requis', HttpStatus.BAD_REQUEST);
  }
  const subject = data.subject.trim();
  if (subject.length > MAX_SUBJECT_LENGTH) {
    throw new AppError(`Le sujet ne peut pas depasser ${MAX_SUBJECT_LENGTH} caracteres`, HttpStatus.BAD_REQUEST);
  }

  if (!Array.isArray(data.participantIds) || data.participantIds.length === 0) {
    throw new AppError('Au moins un destinataire est requis', HttpStatus.BAD_REQUEST);
  }
  const participantIds = Array.from(
    new Set(
      data.participantIds
        .filter((id): id is string => typeof id === 'string')
        .map((id) => id.trim())
        .filter(Boolean)
    )
  );
  if (participantIds.length === 0) {
    throw new AppError('participantIds invalides', HttpStatus.BAD_REQUEST);
  }

  if (typeof data.initialMessage !== 'string' || data.initialMessage.trim().length === 0) {
    throw new AppError('Le message initial est requis', HttpStatus.BAD_REQUEST);
  }
  const initialMessage = data.initialMessage.trim();
  if (initialMessage.length > MAX_BODY_LENGTH) {
    throw new AppError(`Le message ne peut pas depasser ${MAX_BODY_LENGTH} caracteres`, HttpStatus.BAD_REQUEST);
  }

  let documentId: string | null = null;
  if (data.documentId !== undefined && data.documentId !== null && data.documentId !== '') {
    if (typeof data.documentId !== 'string') {
      throw new AppError('documentId invalide', HttpStatus.BAD_REQUEST);
    }
    documentId = data.documentId.trim() || null;
  }

  return { subject, participantIds, documentId, initialMessage };
}

export function validateSendMessageInput(body: unknown): SendMessageInput {
  const data = (body ?? {}) as Record<string, unknown>;

  if (typeof data.body !== 'string' || data.body.trim().length === 0) {
    throw new AppError('Le contenu du message est requis', HttpStatus.BAD_REQUEST);
  }
  const messageBody = data.body.trim();
  if (messageBody.length > MAX_BODY_LENGTH) {
    throw new AppError(`Le message ne peut pas depasser ${MAX_BODY_LENGTH} caracteres`, HttpStatus.BAD_REQUEST);
  }

  return { body: messageBody };
}
