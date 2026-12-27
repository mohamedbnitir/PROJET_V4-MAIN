// workflow.controller.ts - controleur des workflows

import { Request, Response } from 'express';
import { ApiResponse } from '../../shared/ApiResponse';
import { HttpStatus } from '../../shared/enums';
import { workflowService } from './workflow.service';

export const getStatus = async (req: Request, res: Response): Promise<void> => {
  const workflow = await workflowService.getOrCreate(req.params['documentId']!);
  ApiResponse.success(res, workflow, 'Statut du workflow');
};

export const submit = async (req: Request, res: Response): Promise<void> => {
  const workflow = await workflowService.submit(
    req.params['documentId']!,
    req.user!.userId,
    req.ip ?? req.socket.remoteAddress ?? 'unknown'
  );
  ApiResponse.success(res, workflow, 'Document soumis pour validation');
};

export const approve = async (req: Request, res: Response): Promise<void> => {
  const workflow = await workflowService.approve(
    req.params['documentId']!,
    req.user!.userId,
    req.ip ?? req.socket.remoteAddress ?? 'unknown'
  );
  ApiResponse.success(res, workflow, 'Document approuve');
};

export const reject = async (req: Request, res: Response): Promise<void> => {
  const { reason } = req.body as { reason?: string };
  if (!reason || typeof reason !== 'string') {
    ApiResponse.error(res, 'La raison du rejet est requise', HttpStatus.UNPROCESSABLE_ENTITY);
    return;
  }

  const workflow = await workflowService.reject(
    req.params['documentId']!,
    req.user!.userId,
    reason,
    req.ip ?? req.socket.remoteAddress ?? 'unknown'
  );
  ApiResponse.success(res, workflow, 'Document rejete');
};

export const addComment = async (req: Request, res: Response): Promise<void> => {
  const { content } = req.body as { content?: string };
  if (!content || typeof content !== 'string' || content.trim().length === 0) {
    ApiResponse.error(res, 'Le contenu du commentaire est requis', HttpStatus.UNPROCESSABLE_ENTITY);
    return;
  }

  const comment = await workflowService.addComment(req.params['documentId']!, req.user!.userId, content.trim());
  ApiResponse.created(res, comment, 'Commentaire ajoute');
};

export const listComments = async (req: Request, res: Response): Promise<void> => {
  const comments = await workflowService.listComments(req.params['documentId']!);
  ApiResponse.success(res, comments, 'Commentaires du workflow');
};
