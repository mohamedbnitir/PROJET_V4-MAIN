import test from 'node:test';
import assert from 'node:assert/strict';

import {
  inferCategoryFromAIValue,
  hasAIEnrichment,
  isAIApplied,
  needsAIReview,
  getAIDocumentState,
  getAIDocumentStateLabel,
  getWorkflowAIDocumentState,
  getWorkflowAIDocumentStateLabel,
  getWorkflowAISignal,
} from '../.test-dist/utils/documentAI.js';
import {
  isAIAuditLog,
  summarizeAIAuditDetails,
  formatAIAuditTitle,
} from '../.test-dist/utils/auditAI.js';
import { buildDocumentAIAnalytics } from '../.test-dist/utils/documentAIAnalytics.js';
import { buildDocumentQualityAnalytics } from '../.test-dist/utils/documentQualityAnalytics.js';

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

function createAuditLog(overrides = {}) {
  return {
    id: 'audit-1',
    action: 'SAVE_AI_INSIGHTS',
    ipAddress: '127.0.0.1',
    details: {},
    success: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

test('inferCategoryFromAIValue normalise les accents et synonymes utiles', () => {
  assert.equal(inferCategoryFromAIValue('Décision ministérielle'), 'DECISION');
  assert.equal(inferCategoryFromAIValue('finance et budget'), 'BUDGET');
  assert.equal(inferCategoryFromAIValue('ressource humaine'), 'RH');
  assert.equal(inferCategoryFromAIValue('courrier entrant'), 'CORRESPONDANCE');
  assert.equal(inferCategoryFromAIValue('inconnu complet'), null);
});

test("documentAI distingue bien les etats enrichi, a revoir et reinjecte", () => {
  const withoutAI = createDocument();
  const reviewDoc = createDocument({
    aiSummary: 'Resume IA a verifier',
    aiCategory: 'Rapport',
    category: 'DECISION',
    status: 'EN_ATTENTE',
  });
  const appliedDoc = createDocument({
    description: 'Resume IA final',
    aiSummary: 'Resume IA final',
    aiCategory: 'Rapport',
    category: 'RAPPORT',
    tags: ['ia'],
    status: 'EN_ATTENTE',
  });

  assert.equal(hasAIEnrichment(withoutAI), false);
  assert.equal(getAIDocumentState(withoutAI), 'none');
  assert.equal(getAIDocumentStateLabel(withoutAI), 'Sans IA');

  assert.equal(hasAIEnrichment(reviewDoc), true);
  assert.equal(needsAIReview(reviewDoc), true);
  assert.equal(isAIApplied(reviewDoc), false);
  assert.equal(getAIDocumentState(reviewDoc), 'review');
  assert.equal(getAIDocumentStateLabel(reviewDoc), 'IA a revoir');
  assert.equal(getWorkflowAIDocumentState(reviewDoc), 'review');
  assert.equal(getWorkflowAIDocumentStateLabel(reviewDoc), 'Validation IA a revoir');

  assert.equal(isAIApplied(appliedDoc), true);
  assert.equal(needsAIReview(appliedDoc), false);
  assert.equal(getAIDocumentState(appliedDoc), 'applied');
  assert.equal(getAIDocumentStateLabel(appliedDoc), 'IA reinjectee');
  assert.equal(getWorkflowAIDocumentState(appliedDoc), 'ready');
  assert.equal(getWorkflowAIDocumentStateLabel(appliedDoc), 'Validation IA prete');
});

test('getWorkflowAISignal choisit le bon signal selon le contexte', () => {
  const pendingDoc = createDocument({
    aiSummary: 'Suggestion a revoir',
    status: 'EN_ATTENTE',
  });
  const appliedDoc = createDocument({
    description: 'Resume deja applique',
    aiSummary: 'Resume deja applique',
    category: 'RAPPORT',
    aiCategory: 'rapport',
    status: 'EN_ATTENTE',
  });

  assert.deepEqual(getWorkflowAISignal(pendingDoc), {
    tone: 'amber',
    title: 'IA a revoir avant validation',
    description:
      "Ce document est en attente de validation, mais des suggestions IA restent encore a verifier ou a reinjecter.",
  });

  assert.deepEqual(getWorkflowAISignal(appliedDoc), {
    tone: 'emerald',
    title: 'IA deja exploitee dans le workflow',
    description:
      "Le document est en attente, mais les suggestions IA semblent deja reinjectees ou alignees avec la fiche.",
  });

  assert.deepEqual(
    getWorkflowAISignal(createDocument({ status: 'EN_ATTENTE' }), {
      hasPersistedInsights: true,
    }),
    {
      tone: 'cyan',
      title: 'Insights IA disponibles',
      description:
        "Le document a deja recu un enrichissement IA. Pensez a verifier son exploitation avant de finaliser la validation.",
    }
  );
});

test('buildDocumentAIAnalytics calcule les compteurs et la categorie dominante', () => {
  const documents = [
    createDocument({
      id: 'doc-1',
      aiSummary: 'Resume 1',
      aiCategory: 'Rapport',
      category: 'DECISION',
      status: 'EN_ATTENTE',
    }),
    createDocument({
      id: 'doc-2',
      description: 'Resume 2',
      aiSummary: 'Resume 2',
      aiCategory: 'Rapport',
      category: 'RAPPORT',
      tags: ['tag'],
      currentVersion: 2,
      status: 'EN_ATTENTE',
    }),
    createDocument({
      id: 'doc-3',
      description: 'Document classique',
      tags: ['archive'],
      currentVersion: 3,
      status: 'APPROUVE',
    }),
  ];

  const analytics = buildDocumentAIAnalytics(documents);

  assert.equal(analytics.total, 3);
  assert.equal(analytics.enriched, 2);
  assert.equal(analytics.applied, 1);
  assert.equal(analytics.review, 1);
  assert.equal(analytics.summarized, 2);
  assert.equal(analytics.categorized, 2);
  assert.equal(analytics.withoutAI, 1);
  assert.equal(analytics.reviewToEnrich, 1);
  assert.equal(analytics.appliedIndexed, 1);
  assert.equal(analytics.pendingReview, 1);
  assert.equal(analytics.pendingApplied, 1);
  assert.deepEqual(analytics.topAICategory, ['Rapport', 2]);
});

test('buildDocumentQualityAnalytics calcule les compteurs, ponts et pourcentages', () => {
  const documents = [
    createDocument({
      id: 'doc-1',
      description: 'Complet',
      tags: ['a'],
      currentVersion: 2,
    }),
    createDocument({
      id: 'doc-2',
      description: 'Description seule',
    }),
    createDocument({
      id: 'doc-3',
      tags: ['b'],
    }),
    createDocument({
      id: 'doc-4',
    }),
  ];

  const analytics = buildDocumentQualityAnalytics(documents);

  assert.equal(analytics.total, 4);
  assert.deepEqual(analytics.counts, {
    described: 2,
    tagged: 2,
    versioned: 1,
    indexed: 1,
    'to-enrich': 3,
  });
  assert.deepEqual(analytics.percents, {
    described: 50,
    tagged: 50,
    versioned: 25,
    indexed: 25,
    'to-enrich': 75,
  });
  assert.deepEqual(analytics.bridge, {
    withDescription: 2,
    withoutDescription: 2,
    withTags: 2,
    withoutTags: 2,
    withBoth: 1,
  });
});

test("auditAI detecte et formate correctement l'activite IA", () => {
  const aiLog = createAuditLog({
    details: {
      action: 'save_ai_insights',
      aiSummaryStored: true,
      aiCategoryStored: true,
      aiReportStored: true,
    },
  });
  const genericLog = createAuditLog({
    action: 'DOCUMENT_VIEW',
    details: { resource: 'document' },
  });

  assert.equal(isAIAuditLog(aiLog), true);
  assert.equal(isAIAuditLog(genericLog), false);
  assert.equal(formatAIAuditTitle(aiLog), 'Insights IA enregistres');
  assert.equal(
    summarizeAIAuditDetails(aiLog.details),
    'insights IA enregistres ou mis a jour | resume IA enregistre | categorie IA enregistree | rapport detaille conserve'
  );
  assert.equal(
    formatAIAuditTitle(createAuditLog({ action: 'REMOVE_AI_REPORT', details: { action: 'remove_ai_report' } })),
    'Rapport IA detaille retire'
  );
});
