// Logica pura do chat STOIC (testavel sem tela): juntar paginas do
// historico sem duplicar, total de nao lidas e paginacao.
// O servidor devolve ate 100 mensagens por chamada, da mais antiga
// para a mais nova; paginas anteriores vem com ?before=<id mais antigo>.
import type { StoicConversation, StoicMessage } from "./types";

/** Quantas mensagens o servidor devolve por chamada de historico. */
export const STOIC_CHAT_PAGE_SIZE = 100;

/** Junta mensagens ja exibidas com uma pagina nova (historico antigo,
 *  polling ou a que acabou de ser enviada), sem duplicar id e sempre
 *  da mais antiga para a mais nova. A versao nova vence (ex.: readAt). */
export function mergeStoicMessages(
  existing: StoicMessage[],
  incoming: StoicMessage[],
): StoicMessage[] {
  const byId = new Map<number, StoicMessage>();
  for (const message of existing) byId.set(message.id, message);
  for (const message of incoming) byId.set(message.id, message);
  return [...byId.values()].sort((a, b) => a.id - b.id);
}

/** Id da mensagem mais antiga exibida: o `before` da proxima pagina. */
export function oldestStoicMessageId(
  messages: StoicMessage[],
): number | null {
  return messages.length ? messages[0].id : null;
}

/** Veio pagina cheia? Entao pode haver historico mais antigo. */
export function hasMoreStoicHistory(pageLength: number): boolean {
  return pageLength >= STOIC_CHAT_PAGE_SIZE;
}

/** Total de mensagens nao lidas (badge no menu do app hospedeiro). */
export function totalStoicUnread(conversations: StoicConversation[]): number {
  return conversations.reduce(
    (sum, conversation) => sum + Math.max(0, conversation.unread || 0),
    0,
  );
}
