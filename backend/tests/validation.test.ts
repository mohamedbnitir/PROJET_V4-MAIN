import test from 'node:test';
import assert from 'node:assert/strict';

import { AppError } from '../src/shared/AppError';
import { HttpStatus } from '../src/shared/enums';
import {
  validateChangePasswordInput,
  validateForgotPasswordInput,
  validateLoginInput,
  validateMfaEnableInput,
  validateMfaVerifyInput,
  validateRefreshInput,
  validateRegisterInput,
  validateResetPasswordInput,
} from '../src/modules/auth/auth.validation';
import {
  validateDocumentFilters,
  validateDocumentUpdateInput,
  validateDocumentUploadInput,
} from '../src/modules/documents/document.validation';

function expectAppError(fn: () => unknown, statusCode: number, messageIncludes: string) {
  assert.throws(fn, (error: unknown) => {
    assert.ok(error instanceof AppError);
    assert.equal(error.statusCode, statusCode);
    assert.ok(
      error.message.toLowerCase().includes(messageIncludes.toLowerCase()),
      `Expected message to include "${messageIncludes}" but received "${error.message}"`
    );
    return true;
  });
}

test("validateLoginInput normalise l'email et refuse un mot de passe vide", () => {
  assert.deepEqual(
    validateLoginInput({
      email: '  ADMIN@GED.GOV.MA  ',
      password: ' secret ',
    }),
    {
      email: 'admin@ged.gov.ma',
      password: 'secret',
    }
  );

  expectAppError(
    () => validateLoginInput({ email: 'invalide', password: 'secret' }),
    HttpStatus.BAD_REQUEST,
    'Email invalide'
  );
});

test('validateRegisterInput accepte un mot de passe fort et rejette un mot de passe faible', () => {
  assert.deepEqual(
    validateRegisterInput({
      email: 'cadre@ged.gov.ma',
      password: 'PassWord9',
      firstName: '  Sara ',
      lastName: ' Bennani  ',
    }),
    {
      email: 'cadre@ged.gov.ma',
      password: 'PassWord9',
      firstName: 'Sara',
      lastName: 'Bennani',
    }
  );

  expectAppError(
    () => validateRegisterInput({ email: 'cadre@ged.gov.ma', password: 'faible' }),
    HttpStatus.BAD_REQUEST,
    'Mot de passe trop faible'
  );
});

test('validateMfa* et refresh normalisent les tokens et champs requis', () => {
  assert.deepEqual(
    validateMfaVerifyInput({
      userId: 'user-1',
      totpToken: '123 456',
      pendingToken: 'pending-1',
    }),
    {
      userId: 'user-1',
      totpToken: '123456',
      pendingToken: 'pending-1',
    }
  );

  assert.deepEqual(validateMfaEnableInput({ totpToken: '654 321' }), {
    totpToken: '654321',
  });

  assert.deepEqual(validateRefreshInput({ refreshToken: 'refresh-1' }), {
    refreshToken: 'refresh-1',
  });
});

test('validateChangePasswordInput et reset password appliquent bien les regles de securite', () => {
  assert.deepEqual(
    validateChangePasswordInput({
      currentPassword: 'AncienPass9',
      newPassword: 'NouveauPass9',
    }),
    {
      currentPassword: 'AncienPass9',
      newPassword: 'NouveauPass9',
    }
  );

  expectAppError(
    () =>
      validateChangePasswordInput({
        currentPassword: 'AncienPass9',
        newPassword: 'AncienPass9',
      }),
    HttpStatus.BAD_REQUEST,
    'diff'
  );

  assert.deepEqual(
    validateForgotPasswordInput({ email: '  user@ged.gov.ma ' }),
    { email: 'user@ged.gov.ma' }
  );

  assert.deepEqual(
    validateResetPasswordInput({
      token: 'reset-token',
      newPassword: 'ResetPass9',
    }),
    {
      token: 'reset-token',
      newPassword: 'ResetPass9',
    }
  );
});

test("validateDocumentUploadInput nettoie la saisie et parse les tags", () => {
  assert.deepEqual(
    validateDocumentUploadInput({
      title: '  Rapport budgetaire ',
      description: '  Description utile ',
      category: 'RAPPORT',
      confidentialityLevel: 'CONFIDENTIEL',
      tags: 'budget, finance , rapport',
    }),
    {
      title: 'Rapport budgetaire',
      description: 'Description utile',
      category: 'RAPPORT',
      confidentialityLevel: 'CONFIDENTIEL',
      tags: ['budget', 'finance', 'rapport'],
    }
  );

  expectAppError(
    () =>
      validateDocumentUploadInput({
        title: '',
        category: 'INVALIDE',
        confidentialityLevel: 'INVALIDE',
      }),
    HttpStatus.BAD_REQUEST,
    'title est requis'
  );
});

test('validateDocumentUpdateInput valide les enums et exige au moins une donnee', () => {
  assert.deepEqual(
    validateDocumentUpdateInput({
      title: '  Decision finalisee ',
      description: '',
      category: 'DECISION',
      confidentialityLevel: 'SECRET',
      status: 'APPROUVE',
      tags: 'decision, validation',
    }),
    {
      title: 'Decision finalisee',
      description: null,
      category: 'DECISION',
      confidentialityLevel: 'SECRET',
      status: 'APPROUVE',
      tags: ['decision', 'validation'],
    }
  );

  expectAppError(
    () => validateDocumentUpdateInput({}),
    HttpStatus.BAD_REQUEST,
    'aucune donn'
  );
});

test('validateDocumentFilters borne page et limit', () => {
  assert.deepEqual(
    validateDocumentFilters({
      page: '0',
      limit: '150',
      category: 'RAPPORT',
      status: 'EN_ATTENTE',
      confidentialityLevel: 'INTERNE',
      search: 'budget',
      uploadedBy: 'user-1',
    }),
    {
      page: 1,
      limit: 100,
      category: 'RAPPORT',
      status: 'EN_ATTENTE',
      confidentialityLevel: 'INTERNE',
      search: 'budget',
      uploadedBy: 'user-1',
    }
  );
});
