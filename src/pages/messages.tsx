import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useLocation } from 'wouter';
import { ArrowLeft, ArrowRight, CircleAlert, MessageCircle, Send } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { supabase } from '@/lib/supabase';

interface Conversation {
  id: number;
  property_id: number;
  property_title: string;
  transaction_type: 'sale' | 'rent';
  buyer_id: string;
  owner_id: string;
  buyer_last_read_at: string;
  owner_last_read_at: string;
  updated_at: string;
  created_at: string;
}

interface PropertyMessage {
  id: number;
  conversation_id: number;
  sender_id: string;
  recipient_id: string;
  body: string;
  created_at: string;
}

async function loadConversations(userId: string): Promise<Conversation[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('property_conversations')
    .select('id, property_id, property_title, transaction_type, buyer_id, owner_id, buyer_last_read_at, owner_last_read_at, updated_at, created_at')
    .or(`buyer_id.eq.${userId},owner_id.eq.${userId}`)
    .order('updated_at', { ascending: false });
  if (error) throw error;
  return (data ?? []) as Conversation[];
}

async function loadMessages(conversationId: number): Promise<PropertyMessage[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('property_messages')
    .select('id, conversation_id, sender_id, recipient_id, body, created_at')
    .eq('conversation_id', conversationId)
    .order('created_at', { ascending: true });
  if (error) throw error;
  return (data ?? []) as PropertyMessage[];
}

export function MessageNavigation() {
  const { user } = useAuth();
  const unreadQuery = useQuery({
    queryKey: ['unreadPropertyMessages', user?.id],
    enabled: Boolean(user && supabase),
    refetchInterval: 15000,
    queryFn: async () => {
      if (!supabase) return 0;
      const { data, error } = await supabase.rpc('get_unread_property_message_count');
      if (error) throw error;
      return Number(data ?? 0);
    },
  });

  if (!user || !supabase) return null;
  const unreadCount = unreadQuery.data ?? 0;
  return (
    <Link
      href="/messagerie"
      className="nav-link message-navigation"
      aria-label={`Messagerie${unreadCount ? `, ${unreadCount} message${unreadCount > 1 ? 's' : ''} non lu${unreadCount > 1 ? 's' : ''}` : ''}`}
      title={unreadQuery.isError ? 'Les notifications de messagerie sont indisponibles.' : undefined}
    >
      <MessageCircle size={15} />
      <span>Messagerie</span>
      {unreadCount > 0 && <span className="notification-count">{unreadCount > 99 ? '99+' : unreadCount}</span>}
      {unreadQuery.isError && <span className="sr-only" role="status">Les notifications de messagerie sont indisponibles.</span>}
    </Link>
  );
}

export function MessagesPage() {
  const { user, loading } = useAuth();
  const [location, navigate] = useLocation();
  const queryClient = useQueryClient();
  const routeMatch = location.match(/^\/messagerie\/(\d+)\/?$/);
  const requestedConversationId = routeMatch ? Number(routeMatch[1]) : null;
  const [draft, setDraft] = useState('');
  const [actionError, setActionError] = useState('');
  const [sending, setSending] = useState(false);

  const conversationsQuery = useQuery({
    queryKey: ['propertyConversations', user?.id],
    enabled: Boolean(user && supabase),
    refetchInterval: 15000,
    queryFn: () => user ? loadConversations(user.id) : Promise.resolve([]),
  });
  const conversations = conversationsQuery.data ?? [];
  const selectedConversation = useMemo(
    () => conversations.find((conversation) => conversation.id === requestedConversationId) ?? null,
    [conversations, requestedConversationId],
  );
  const messagesQuery = useQuery({
    queryKey: ['propertyMessages', requestedConversationId],
    enabled: Boolean(user && supabase && selectedConversation),
    refetchInterval: 10000,
    queryFn: () => requestedConversationId === null ? Promise.resolve([]) : loadMessages(requestedConversationId),
  });

  useEffect(() => {
    const client = supabase;
    if (!user || !client || !selectedConversation || !requestedConversationId) return;
    const userId = user.id;

    const channel = client
      .channel(`property-messages-${requestedConversationId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'property_messages',
          filter: `conversation_id=eq.${requestedConversationId}`,
        },
        () => {
          void queryClient.invalidateQueries({ queryKey: ['propertyMessages', requestedConversationId] });
          void queryClient.invalidateQueries({ queryKey: ['propertyConversations', userId] });
          void queryClient.invalidateQueries({ queryKey: ['unreadPropertyMessages', userId] });
        },
      )
      .subscribe((status) => {
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          console.error('Les mises à jour en temps réel de la messagerie sont indisponibles.');
        }
      });

    return () => {
      void client.removeChannel(channel);
    };
  }, [queryClient, requestedConversationId, selectedConversation?.id, user?.id]);

  const latestMessageId = messagesQuery.data?.at(-1)?.id;
  useEffect(() => {
    if (!supabase || !user || !selectedConversation) return;
    let active = true;
    void supabase
      .rpc('mark_property_conversation_read', { p_conversation_id: selectedConversation.id })
      .then(({ error }) => {
        if (!active) return;
        if (error) {
          console.error('Impossible de marquer la conversation comme lue.', error);
          setActionError(`La conversation n’a pas pu être marquée comme lue. ${error.message}`);
          return;
        }
        void queryClient.invalidateQueries({ queryKey: ['propertyConversations', user.id] });
        void queryClient.invalidateQueries({ queryKey: ['unreadPropertyMessages', user.id] });
      });
    return () => { active = false; };
  }, [latestMessageId, queryClient, selectedConversation?.id, user]);

  useEffect(() => {
    if (
      location === '/messagerie' &&
      conversations.length > 0 &&
      !conversationsQuery.isLoading
    ) {
      navigate(`/messagerie/${conversations[0].id}`);
    }
  }, [conversations, conversationsQuery.isLoading, location, navigate]);

  const submitMessage = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!supabase || !user || !selectedConversation) return;

    setActionError('');
    setSending(true);
    const recipientId = selectedConversation.buyer_id === user.id
      ? selectedConversation.owner_id
      : selectedConversation.buyer_id;
    try {
      const { error } = await supabase.from('property_messages').insert({
        conversation_id: selectedConversation.id,
        sender_id: user.id,
        recipient_id: recipientId,
        body: draft.trim(),
      });
      if (error) throw error;
      setDraft('');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['propertyMessages', selectedConversation.id] }),
        queryClient.invalidateQueries({ queryKey: ['propertyConversations', user.id] }),
      ]);
    } catch (sendError) {
      console.error('L’envoi du message a échoué.', sendError);
      setActionError(`Le message n’a pas pu être envoyé. ${sendError instanceof Error ? sendError.message : 'Veuillez réessayer.'}`);
    } finally {
      setSending(false);
    }
  };

  if (loading) {
    return <main className="container-wide py-20"><p className="loading-row">Chargement du compte…</p></main>;
  }

  if (!user || !supabase) {
    return (
      <main className="container-wide auth-page">
        <section className="form-panel auth-panel">
          <h1>Votre messagerie</h1>
          <p className="auth-description">Connectez-vous pour discuter avec un annonceur ou répondre aux personnes intéressées par votre bien.</p>
          <Link href="/connexion" className="btn btn-primary">Se connecter <ArrowRight size={15} /></Link>
        </section>
      </main>
    );
  }

  return (
    <main className="container-wide messages-page">
      <div className="section-head">
        <div><div className="eyebrow"><MessageCircle size={14} /> Espace membre</div><h1>Messagerie</h1></div>
        <Link href="/mes-annonces" className="btn btn-light"><ArrowLeft size={15} /> Mes annonces</Link>
      </div>
      {conversationsQuery.isError && (
        <div className="empty-state" role="alert">
          <CircleAlert size={28} /><h3>Impossible de charger vos conversations</h3>
          <p>{conversationsQuery.error.message}</p>
          <button className="btn btn-light mt-3" onClick={() => conversationsQuery.refetch()}>Réessayer</button>
        </div>
      )}
      {!conversationsQuery.isError && (
        <div className="messages-layout">
          <aside className="conversation-list" aria-label="Vos conversations">
            <h2>Conversations</h2>
            {conversationsQuery.isLoading && <p className="loading-row">Chargement…</p>}
            {!conversationsQuery.isLoading && conversations.length === 0 && (
              <p className="conversation-empty">Vos discussions au sujet des annonces apparaîtront ici.</p>
            )}
            {conversations.map((conversation) => {
              const isBuyer = conversation.buyer_id === user.id;
              const isUnread = new Date(conversation.updated_at).getTime() >
                new Date(isBuyer ? conversation.buyer_last_read_at : conversation.owner_last_read_at).getTime();
              return (
                <Link
                  key={conversation.id}
                  href={`/messagerie/${conversation.id}`}
                  className={`conversation-link ${conversation.id === requestedConversationId ? 'active' : ''}`}
                  aria-current={conversation.id === requestedConversationId ? 'page' : undefined}
                >
                  <span className="conversation-title">{conversation.property_title}</span>
                  <span className="conversation-meta">
                    {isBuyer ? 'Votre demande' : 'Intéressé par votre bien'}
                    {isUnread && <span className="conversation-unread">Nouveau</span>}
                  </span>
                  <time dateTime={conversation.updated_at}>{new Date(conversation.updated_at).toLocaleDateString('fr-FR')}</time>
                </Link>
              );
            })}
          </aside>

          <section className="conversation-panel" aria-label="Messages de la conversation">
            {!selectedConversation && (
              <div className="conversation-placeholder"><MessageCircle size={28} /><p>Sélectionnez une conversation pour afficher les messages.</p></div>
            )}
            {selectedConversation && (
              <>
                <header className="conversation-header">
                  <div className="eyebrow">{selectedConversation.transaction_type === 'sale' ? 'Annonce à vendre' : 'Annonce à louer'}</div>
                  <h2>{selectedConversation.property_title}</h2>
                </header>
                {messagesQuery.isError && <p className="error-message" role="alert">Impossible de charger les messages. {messagesQuery.error.message}</p>}
                <div className="message-list" aria-live="polite">
                  {messagesQuery.isLoading && <p className="loading-row">Chargement des messages…</p>}
                  {messagesQuery.data?.map((message) => (
                    <article key={message.id} className={`chat-message ${message.sender_id === user.id ? 'chat-message-own' : ''}`}>
                      <p>{message.body}</p>
                      <time dateTime={message.created_at}>
                        {message.sender_id === user.id ? 'Vous · ' : selectedConversation.buyer_id === user.id ? 'Annonceur · ' : 'Acheteur / commissionnaire · '}
                        {new Date(message.created_at).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}
                      </time>
                    </article>
                  ))}
                </div>
                <form className="message-composer" onSubmit={submitMessage}>
                  <label htmlFor="reply-message">Votre réponse</label>
                  <textarea
                    id="reply-message"
                    className="field-textarea"
                    value={draft}
                    onChange={(event) => setDraft(event.target.value)}
                    required
                    minLength={1}
                    maxLength={2000}
                    placeholder="Écrivez votre message…"
                  />
                  {actionError && <p className="error-message" role="alert">{actionError}</p>}
                  <button className="btn btn-primary" type="submit" disabled={sending || !draft.trim()}>
                    {sending ? 'Envoi en cours…' : 'Envoyer'} <Send size={15} />
                  </button>
                </form>
              </>
            )}
          </section>
        </div>
      )}
    </main>
  );
}
