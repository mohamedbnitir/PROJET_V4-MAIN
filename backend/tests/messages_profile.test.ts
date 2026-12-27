import test from 'node:test';
import assert from 'node:assert/strict';

import { AppError } from '../src/shared/AppError';
import { HttpStatus } from '../src/shared/enums';
import { validateUpdateProfileInput } from '../src/modules/auth/auth.validation';
import {
  validateCreateConversationInput,
  validateSendMessageInput,
} from '../src/modules/messages/message.validation';
import { sanitize } from '../src/middlewares/sanitize';
import { Request, Response } from 'express';

function expectAppError(fn: () => unknown, statusCode: number) {
  assert.throws(fn, (error: unknown) => {
    assert.ok(error instanceof AppError);
    assert.equal(error.statusCode, statusCode);
    return true;
  });
}

test('validateUpdateProfileInput normalise les noms et exige au moins un champ', () => {
  assert.deepEqual(
    validateUpdateProfileInput({ firstName: '  Amine ', lastName: '  El Idrissi  ' }),
    { firstName: 'Amine', lastName: 'El Idrissi' }
  );

  assert.deepEqual(
    validateUpdateProfileInput({ firstName: '   ' }),
    { firstName: null }
  );

  expectAppError(() => validateUpdateProfileInput({}), HttpStatus.BAD_REQUEST);
  expectAppError(() => validateUpdateProfileInput({ firstName: 123 }), HttpStatus.BAD_REQUEST);
  expectAppError(
    () => validateUpdateProfileInput({ lastName: 'a'.repeat(101) }),
    HttpStatus.BAD_REQUEST
  );
});

test('validateCreateConversationInput deduplique les participants et valide les champs', () => {
  assert.deepEqual(
    validateCreateConversationInput({
      subject: '  Validation rapport trimestriel ',
      participantIds: ['u-1', ' u-2 ', 'u-1'],
      documentId: ' doc-42 ',
      initialMessage: '  Merci de relire la section 2.  ',
    }),
    {
      subject: 'Validation rapport trimestriel',
      participantIds: ['u-1', 'u-2'],
      documentId: 'doc-42',
      initialMessage: 'Merci de relire la section 2.',
    }
  );

  expectAppError(
    () => validateCreateConversationInput({ subject: '', participantIds: ['u-1'], initialMessage: 'hi' }),
    HttpStatus.BAD_REQUEST
  );
  expectAppError(
    () => validateCreateConversationInput({ subject: 'Sujet', participantIds: [], initialMessage: 'hi' }),
    HttpStatus.BAD_REQUEST
  );
  expectAppError(
    () => validateCreateConversationInput({ subject: 'Sujet', participantIds: ['u-1'], initialMessage: '   ' }),
    HttpStatus.BAD_REQUEST
  );
});

test('validateSendMessageInput rejette les messages vides ou trop longs', () => {
  assert.deepEqual(validateSendMessageInput({ body: '  OK valide !  ' }), {
    body: 'OK valide !',
  });

  expectAppError(() => validateSendMessageInput({ body: '   ' }), HttpStatus.BAD_REQUEST);
  expectAppError(
    () => validateSendMessageInput({ body: 'x'.repeat(4001) }),
    HttpStatus.BAD_REQUEST
  );
});

test('sanitize preserve les apostrophes et slashes francais tout en neutralisant le HTML/JS dangereux', () => {
  const req = {
    body: {
      title: "Rapport d'evaluation 2025/2026",
      note: '<script>alert(1)</script>Contenu valide',
      refreshToken: 'abc/def+ghi=123',
      password: 'Pass<Word>9',
    },
    query: {},
    params: {},
  } as unknown as Request;

  let nextCalled = false;
  sanitize(req, {} as Response, () => {
    nextCalled = true;
  });

  assert.equal(nextCalled, true);
  assert.equal(req.body.title, "Rapport d'evaluation 2025/2026");
  assert.ok(!String(req.body.note).includes('<script>'));
  assert.ok(String(req.body.note).includes('Contenu valide'));
  assert.equal(req.body.refreshToken, 'abc/def+ghi=123');
  assert.equal(req.body.password, 'Pass<Word>9');
});
