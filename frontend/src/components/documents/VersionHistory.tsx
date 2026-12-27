import { useEffect, useState } from 'react';
import { History } from 'lucide-react';

import { Spinner } from '@/components/common/Spinner';
import { formatDateTime } from '@/utils/formatters';
import { documentService } from '@/services/documentService';
import type { DocumentVersion } from '@/types/document.types';

interface VersionHistoryProps {
  documentId: string;
}

export function VersionHistory({ documentId }: VersionHistoryProps) {
  const [versions, setVersions] = useState<DocumentVersion[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    setIsLoading(true);
    documentService
      .getVersions(documentId)
      .then(setVersions)
      .finally(() => setIsLoading(false));
  }, [documentId]);

  if (isLoading) {
    return (
      <div className="flex justify-center py-8">
        <Spinner className="text-blue-400" />
      </div>
    );
  }

  if (versions.length === 0) {
    return <p className="py-6 text-center text-sm text-slate-500">Aucune version disponible</p>;
  }

  return (
    <div className="space-y-1">
      <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-300">
        <History className="h-4 w-4 text-blue-400" />
        Historique des versions
      </h3>

      <div className="relative space-y-4 pl-6">
        <div className="absolute bottom-1 left-2.5 top-1 w-px" style={{ background: 'rgba(255,255,255,0.10)' }} />

        {versions.map((version) => (
          <div key={version.id} className="relative flex items-start gap-3">
            <div
              className="absolute -left-6 top-1 flex h-5 w-5 items-center justify-center rounded-full"
              style={{ border: '2px solid rgba(59,130,246,0.50)', background: 'var(--navy-800)' }}
            >
              <div className="h-2 w-2 rounded-full bg-blue-500" />
            </div>

            <div className="flex-1">
              <div className="flex items-center gap-2">
                <span className="text-sm font-medium text-white">{version.version}</span>
                <span className="text-xs text-slate-500">{formatDateTime(version.createdAt)}</span>
              </div>

              <p className="mt-0.5 text-xs text-slate-500">Creee par {version.createdBy}</p>

              {version.fileHash ? (
                <p className="mt-1 break-all text-xs text-slate-400">Empreinte: {version.fileHash}</p>
              ) : null}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
