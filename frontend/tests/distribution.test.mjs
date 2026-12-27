import test from 'node:test';
import assert from 'node:assert/strict';

import { buildDocumentDistributionAnalytics } from '../.test-dist/utils/documentDistributionAnalytics.js';

function createDocument(overrides = {}) {
  return {
    id: 'doc-1',
    title: 'Document de test',
    description: '',
    category: 'AUTRE',
    confidentialityLevel: 'INTERNE',
    status: 'BROUILLON',
    uploadedBy: 'user-1',
    uploaderName: 'Utilisateur Test',
    fileName: 'document.pdf',
    fileSize: 1024,
    mimeType: 'application/pdf',
    storageKey: 'documents/doc-1.pdf',
    currentVersion: 1,
    tags: [],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

test('buildDocumentDistributionAnalytics calcule les dominantes documentaires visibles', () => {
  const analytics = buildDocumentDistributionAnalytics([
    createDocument({
      id: 'doc-1',
      category: 'RAPPORT',
      status: 'EN_ATTENTE',
      confidentialityLevel: 'CONFIDENTIEL',
      uploaderName: 'Amina',
    }),
    createDocument({
      id: 'doc-2',
      category: 'RAPPORT',
      status: 'EN_ATTENTE',
      confidentialityLevel: 'CONFIDENTIEL',
      uploaderName: 'Amina',
    }),
    createDocument({
      id: 'doc-3',
      category: 'DECISION',
      status: 'APPROUVE',
      confidentialityLevel: 'INTERNE',
      uploadedBy: 'user-3',
      uploaderName: '',
    }),
  ]);

  assert.deepEqual(analytics.topCategory, ['RAPPORT', 2]);
  assert.deepEqual(analytics.topStatus, ['EN_ATTENTE', 2]);
  assert.deepEqual(analytics.topConfidentiality, ['CONFIDENTIEL', 2]);
  assert.deepEqual(analytics.topUploader, ['Amina', 2]);
});
