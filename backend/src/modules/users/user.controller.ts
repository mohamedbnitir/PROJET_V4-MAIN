import { Request, Response } from 'express';

import { validateRegisterInput } from '../auth/auth.validation';
import { ApiResponse } from '../../shared/ApiResponse';
import { HttpStatus, UserRole, UserStatus } from '../../shared/enums';
import { userService } from './user.service';

const parseQueryInt = (val: unknown, defaultVal: number): number => {
  if (val == null) return defaultVal;
  const n = parseInt(String(val), 10);
  return Number.isNaN(n) ? defaultVal : Math.max(1, n);
};

export const list = async (req: Request, res: Response): Promise<void> => {
  const page = parseQueryInt(req.query['page'], 1);
  const limit = Math.min(parseQueryInt(req.query['limit'], 20), 100);
  const filters = {
    role: req.query['role'] as string | undefined,
    status: req.query['status'] as string | undefined,
    search: req.query['search'] as string | undefined,
  };

  const { users, pagination } = await userService.findAll(page, limit, filters);
  ApiResponse.paginated(res, users, { page, limit, total: pagination.total });
};

export const getById = async (req: Request, res: Response): Promise<void> => {
  const user = await userService.findById(req.params['id']!);
  ApiResponse.success(res, user);
};

export const create = async (req: Request, res: Response): Promise<void> => {
  const data = req.body as {
    email?: string;
    password?: string;
    role?: string;
    firstName?: string;
    lastName?: string;
  };

  if (!data.email || !data.password || !data.role) {
    ApiResponse.error(res, 'email, password et role requis', HttpStatus.BAD_REQUEST);
    return;
  }

  const role = data.role as UserRole;
  if (!Object.values(UserRole).includes(role)) {
    ApiResponse.error(res, 'Role invalide', HttpStatus.BAD_REQUEST);
    return;
  }

  const user = await userService.create({
    email: data.email,
    password: data.password,
    role,
    firstName: data.firstName,
    lastName: data.lastName,
  });

  ApiResponse.created(res, user);
};

export const update = async (req: Request, res: Response): Promise<void> => {
  const body = req.body as {
    role?: string;
    status?: string;
    firstName?: string;
    lastName?: string;
    mfaEnabled?: boolean;
  };

  const data: {
    role?: UserRole;
    status?: UserStatus;
    firstName?: string;
    lastName?: string;
    mfaEnabled?: boolean;
  } = {};

  if (body.role != null) {
    if (!Object.values(UserRole).includes(body.role as UserRole)) {
      ApiResponse.error(res, 'Role invalide', HttpStatus.BAD_REQUEST);
      return;
    }
    data.role = body.role as UserRole;
  }

  if (body.status != null) {
    if (!Object.values(UserStatus).includes(body.status as UserStatus)) {
      ApiResponse.error(res, 'Statut invalide', HttpStatus.BAD_REQUEST);
      return;
    }
    data.status = body.status as UserStatus;
  }

  if (body.firstName !== undefined) data.firstName = body.firstName;
  if (body.lastName !== undefined) data.lastName = body.lastName;
  if (body.mfaEnabled !== undefined) data.mfaEnabled = Boolean(body.mfaEnabled);

  const user = await userService.update(req.params['id']!, data);
  ApiResponse.success(res, user, 'Utilisateur mis a jour');
};

export const setupMFA = async (req: Request, res: Response): Promise<void> => {
  const setup = await userService.setupMFA(req.params['id']!);
  ApiResponse.success(res, setup, 'MFA preparee pour l utilisateur');
};

export const disableMFA = async (req: Request, res: Response): Promise<void> => {
  const user = await userService.disableMFA(req.params['id']!);
  ApiResponse.success(res, user, 'MFA desactivee pour l utilisateur');
};

export const remove = async (req: Request, res: Response): Promise<void> => {
  await userService.delete(req.params['id']!);
  ApiResponse.noContent(res);
};

export const suspend = async (req: Request, res: Response): Promise<void> => {
  const user = await userService.update(req.params['id']!, { status: UserStatus.SUSPENDED });
  ApiResponse.success(res, user, 'Utilisateur suspendu');
};

export const activate = async (req: Request, res: Response): Promise<void> => {
  const user = await userService.update(req.params['id']!, { status: UserStatus.ACTIVE });
  ApiResponse.success(res, user, 'Utilisateur active');
};

const DEBUG_LOG_USER = (data: Record<string, unknown>) => {
  fetch('http://127.0.0.1:7538/ingest/8d912442-da40-47b9-974f-aab27a9fe5a2', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Debug-Session-Id': '8bac40',
    },
    body: JSON.stringify({
      sessionId: '8bac40',
      location: 'user.controller.ts createAdminUser',
      message: 'admin-create-user',
      data,
      timestamp: Date.now(),
    }),
  }).catch(() => {});
};

export const createAdminUser = async (req: Request, res: Response): Promise<void> => {
  const body = req.body as {
    role?: string;
    email?: string;
    password?: string;
    firstName?: string;
    lastName?: string;
  };

  DEBUG_LOG_USER({ hypothesisId: 'H3', bodyKeys: Object.keys(body ?? {}), role: body?.role });

  if (!body.role) {
    DEBUG_LOG_USER({ hypothesisId: 'H4', branch: 'missing_role' });
    ApiResponse.error(res, 'role requis', HttpStatus.BAD_REQUEST);
    return;
  }

  const allowedRoles: UserRole[] = [
    UserRole.CADRE,
    UserRole.INSPECTEUR,
    UserRole.RH,
    UserRole.COMPTABLE,
    UserRole.CONSULTANT,
  ];

  DEBUG_LOG_USER({
    hypothesisId: 'H3',
    allowedRoles,
    roleValue: body.role,
    includes: allowedRoles.includes(body.role as UserRole),
  });

  const role = body.role as UserRole;
  if (!allowedRoles.includes(role)) {
    DEBUG_LOG_USER({ hypothesisId: 'H3', branch: 'role_not_allowed' });
    ApiResponse.error(res, 'Role non autorise pour la creation via /admin/users', HttpStatus.BAD_REQUEST);
    return;
  }

  DEBUG_LOG_USER({ hypothesisId: 'H4', branch: 'before_validateRegisterInput' });

  const { email, password, firstName, lastName } = validateRegisterInput(req.body);

  const user = await userService.create({
    email,
    password,
    role,
    firstName,
    lastName,
  });

  ApiResponse.created(res, user);
};
