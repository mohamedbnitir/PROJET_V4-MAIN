import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, FileText, MessageCircle, Plus, RefreshCw, Search, Send, X } from 'lucide-react';
import toast from 'react-hot-toast';

import { Modal } from '@/components/common/Modal';
import { Spinner } from '@/components/common/Spinner';
import { useAuthStore } from '@/store/authStore';
import { messageService } from '@/services/messageService';
import type { ConversationSummary, InternalMessage, MessageParticipant } from '@/types/message.types';
import { cn } from '@/utils/helpers';

function displayName(user: Pick<MessageParticipant, 'firstName' | 'lastName' | 'email'>) {
  return `${user.firstName ?? ''} ${user.lastName ?? ''}`.trim() || user.email;
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat('fr-FR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(value));
}

export function MessagesPage() {
  const user = useAuthStore((state) => state.user);
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [messages, setMessages] = useState<InternalMessage[]>([]);
  const [contacts, setContacts] = useState<MessageParticipant[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [contactSearch, setContactSearch] = useState('');
  const [selectedContact, setSelectedContact] = useState<string | null>(null);
  const [subject, setSubject] = useState('');
  const [initialMessage, setInitialMessage] = useState('');
  const [draft, setDraft] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isSending, setIsSending] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [error, setError] = useState('');
  const [refreshTick, setRefreshTick] = useState(0);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const loadConversations = useCallback(async () => {
    try {
      const list = await messageService.listConversations(search);
      setConversations(list);
      setSelectedId((current) => (current && list.some((item) => item.id === current) ? current : list[0]?.id ?? null));
      setError('');
    } catch {
      setError('Impossible de synchroniser les conversations. Vérifiez le réseau et réessayez.');
    } finally {
      setIsLoading(false);
    }
  }, [search]);

  useEffect(() => {
    void loadConversations();
  }, [loadConversations, refreshTick]);

  useEffect(() => {
    const timer = window.setInterval(() => setRefreshTick((value) => value + 1), 20_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    let active = true;
    if (!selectedId) {
      setMessages([]);
      return;
    }
    void messageService.listMessages(selectedId).then(async (result) => {
      if (!active) return;
      setMessages(result);
      await messageService.markRead(selectedId);
      if (active) {
        setConversations((items) => items.map((item) => item.id === selectedId ? { ...item, unreadCount: 0 } : item));
      }
    }).catch(() => {
      if (active) toast.error('Impossible de charger les messages de cette conversation.');
    });
    return () => { active = false; };
  }, [selectedId, refreshTick]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages]);

  useEffect(() => {
    if (!isModalOpen) return;
    let active = true;
    const timer = window.setTimeout(() => {
      void messageService.listContacts(contactSearch).then((items) => {
        if (active) setContacts(items);
      }).catch(() => {
        if (active) toast.error('Impossible de charger les destinataires.');
      });
    }, 250);
    return () => { active = false; window.clearTimeout(timer); };
  }, [contactSearch, isModalOpen]);

  const selectedConversation = useMemo(
    () => conversations.find((item) => item.id === selectedId) ?? null,
    [conversations, selectedId]
  );

  const otherParticipants = useMemo(
    () => selectedConversation?.participants.filter((participant) => participant.id !== user?.userId) ?? [],
    [selectedConversation, user?.userId]
  );

  const refresh = () => {
    setIsLoading(true);
    setRefreshTick((value) => value + 1);
  };

  const handleSend = async (event: React.FormEvent) => {
    event.preventDefault();
    const body = draft.trim();
    if (!selectedId || !body || isSending) return;
    setIsSending(true);
    try {
      const sent = await messageService.sendMessage(selectedId, body);
      setMessages((items) => [...items, sent]);
      setDraft('');
      setRefreshTick((value) => value + 1);
    } catch (sendError) {
      toast.error(sendError instanceof Error ? sendError.message : 'Envoi impossible.');
    } finally {
      setIsSending(false);
    }
  };

  const handleCreate = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selectedContact || !subject.trim() || !initialMessage.trim() || isCreating) return;
    setIsCreating(true);
    try {
      const created = await messageService.createConversation({
        subject: subject.trim(),
        participantIds: [selectedContact],
        initialMessage: initialMessage.trim(),
      });
      setSelectedId(created.id);
      setSubject('');
      setInitialMessage('');
      setSelectedContact(null);
      setContactSearch('');
      setIsModalOpen(false);
      setRefreshTick((value) => value + 1);
      toast.success('Conversation créée.');
    } catch (createError) {
      toast.error(createError instanceof Error ? createError.message : 'Création impossible.');
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <section className="space-y-6 animate-fade-in">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="page-title flex items-center gap-3"><MessageCircle className="h-7 w-7 text-blue-400" /> Messagerie</h1>
          <p className="page-sub mt-1">Échangez avec les agents autorisés et retrouvez les discussions liées aux documents.</p>
        </div>
        <div className="flex gap-2">
          <button type="button" className="btn-secondary h-10 px-3" onClick={refresh} aria-label="Actualiser la messagerie"><RefreshCw className="h-4 w-4" /> Actualiser</button>
          <button type="button" className="btn-primary h-10 px-4" onClick={() => setIsModalOpen(true)}><Plus className="h-4 w-4" /> Nouveau message</button>
        </div>
      </header>

      {error && <div role="alert" className="flex items-center gap-2 rounded-xl border border-rose-500/20 bg-rose-500/10 p-3 text-sm text-rose-200"><AlertCircle className="h-4 w-4 shrink-0" />{error}<button className="ml-auto underline" onClick={refresh}>Réessayer</button></div>}

      <div className="grid min-h-[min(72vh,760px)] overflow-hidden rounded-2xl border border-white/10 bg-slate-900/70 shadow-xl lg:grid-cols-[minmax(250px,340px)_1fr]">
        <aside className={cn('flex min-h-0 flex-col border-white/10 lg:border-r', selectedId && 'hidden lg:flex')}>
          <div className="border-b border-white/10 p-4">
            <label className="sr-only" htmlFor="message-search">Rechercher des conversations</label>
            <div className="relative"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" /><input id="message-search" className="input pl-9" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Rechercher..." /></div>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            {isLoading && conversations.length === 0 ? <div className="flex justify-center py-12"><Spinner /></div> : conversations.length === 0 ? <div className="px-6 py-12 text-center text-sm text-slate-400">Aucune conversation. Lancez un nouveau message.</div> : conversations.map((item) => {
              const other = item.participants.find((participant) => participant.id !== user?.userId);
              return <button key={item.id} type="button" onClick={() => setSelectedId(item.id)} className={cn('w-full border-b border-white/5 px-4 py-4 text-left transition hover:bg-white/[0.04]', selectedId === item.id && 'bg-blue-500/10')}>
                <div className="flex items-start justify-between gap-2"><p className="truncate text-sm font-semibold text-white">{item.subject}</p>{item.unreadCount > 0 && <span className="rounded-full bg-blue-500 px-2 py-0.5 text-xs font-bold text-white">{item.unreadCount}</span>}</div>
                <p className="mt-1 truncate text-xs text-slate-400">{other ? displayName(other) : 'Discussion'}</p>
                {item.documentTitle && <p className="mt-2 flex items-center gap-1 truncate text-xs text-blue-300"><FileText className="h-3 w-3 shrink-0" />{item.documentTitle}</p>}
                <p className="mt-2 truncate text-xs text-slate-500">{item.lastMessage?.body ?? 'Aucun message'}</p>
              </button>;
            })}
          </div>
        </aside>

        <div className={cn('min-h-0 flex-col', selectedId ? 'flex' : 'hidden lg:flex')}>
          {selectedConversation ? <>
            <header className="flex items-center gap-3 border-b border-white/10 px-4 py-4 sm:px-6">
              <button type="button" className="btn-ghost h-9 px-2 lg:hidden" onClick={() => setSelectedId(null)} aria-label="Retour aux conversations">‹</button>
              <div className="min-w-0 flex-1"><h2 className="truncate font-bold text-white">{selectedConversation.subject}</h2><p className="truncate text-xs text-slate-400">{otherParticipants.map(displayName).join(', ') || 'Participants'}</p></div>
              {selectedConversation.documentTitle && <span className="hidden items-center gap-1 rounded-lg bg-blue-500/10 px-3 py-2 text-xs text-blue-200 sm:flex"><FileText className="h-3.5 w-3.5" />{selectedConversation.documentTitle}</span>}
            </header>
            <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-6">
              {messages.map((message) => {
                const own = message.senderId === user?.userId;
                return <div key={message.id} className={cn('flex', own ? 'justify-end' : 'justify-start')}><article className={cn('max-w-[min(78%,620px)] rounded-2xl px-4 py-3', own ? 'bg-blue-600 text-white' : 'border border-white/10 bg-white/[0.05] text-slate-100')}><p className="mb-1 text-[11px] font-semibold opacity-70">{own ? 'Vous' : message.senderName}</p><p className="whitespace-pre-wrap break-words text-sm">{message.body}</p><time className="mt-2 block text-right text-[10px] opacity-60">{formatDate(message.createdAt)}</time></article></div>;
              })}
              <div ref={messagesEndRef} />
            </div>
            <form onSubmit={(event) => void handleSend(event)} className="flex items-end gap-2 border-t border-white/10 p-3 sm:p-4">
              <label htmlFor="message-draft" className="sr-only">Votre message</label><textarea id="message-draft" value={draft} onChange={(event) => setDraft(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); event.currentTarget.form?.requestSubmit(); } }} maxLength={4000} rows={2} placeholder="Écrire un message... (Entrée pour envoyer)" className="input min-h-11 resize-y" />
              <button className="btn-primary h-11 shrink-0 px-4" disabled={!draft.trim() || isSending} aria-label="Envoyer le message">{isSending ? <Spinner size="sm" /> : <Send className="h-4 w-4" />}</button>
            </form>
          </> : <div className="flex flex-1 flex-col items-center justify-center p-8 text-center"><MessageCircle className="mb-4 h-12 w-12 text-slate-600" /><h2 className="font-semibold text-slate-200">Votre messagerie interne</h2><p className="mt-2 max-w-sm text-sm text-slate-400">Sélectionnez une discussion ou démarrez un échange avec un collègue.</p><button className="btn-primary mt-5" onClick={() => setIsModalOpen(true)}><Plus className="h-4 w-4" /> Nouveau message</button></div>}
        </div>
      </div>

      <Modal open={isModalOpen} onClose={() => setIsModalOpen(false)} title="Nouveau message">
        <form className="space-y-4" onSubmit={(event) => void handleCreate(event)}>
          <div><label className="mb-1.5 block text-sm font-medium text-slate-300" htmlFor="contact-search">Destinataire</label><input id="contact-search" className="input" placeholder="Rechercher un agent..." value={contactSearch} onChange={(event) => setContactSearch(event.target.value)} />
            <div className="mt-2 max-h-40 space-y-1 overflow-y-auto">{contacts.map((contact) => <button key={contact.id} type="button" onClick={() => setSelectedContact(contact.id)} className={cn('flex w-full items-center justify-between rounded-xl border px-3 py-2 text-left text-sm', selectedContact === contact.id ? 'border-blue-400 bg-blue-500/10 text-blue-200' : 'border-white/10 text-slate-300 hover:bg-white/5')}><span>{displayName(contact)} <span className="text-xs text-slate-500">{contact.email}</span></span><span className="text-xs text-slate-500">{contact.role}</span></button>)}</div>
          </div>
          <div><label className="mb-1.5 block text-sm font-medium text-slate-300" htmlFor="message-subject">Sujet</label><input id="message-subject" className="input" value={subject} onChange={(event) => setSubject(event.target.value)} maxLength={200} required /></div>
          <div><label className="mb-1.5 block text-sm font-medium text-slate-300" htmlFor="message-initial">Message</label><textarea id="message-initial" className="input min-h-28 resize-y" value={initialMessage} onChange={(event) => setInitialMessage(event.target.value)} maxLength={4000} required /></div>
          <div className="flex justify-end gap-2"><button type="button" className="btn-secondary" onClick={() => setIsModalOpen(false)}><X className="h-4 w-4" /> Annuler</button><button type="submit" className="btn-primary" disabled={!selectedContact || !subject.trim() || !initialMessage.trim() || isCreating}>{isCreating ? <Spinner size="sm" /> : <Send className="h-4 w-4" />} Envoyer</button></div>
        </form>
      </Modal>
    </section>
  );
}
