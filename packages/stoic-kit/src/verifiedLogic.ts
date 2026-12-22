// Selo verificado: o servidor manda verified (boolean) e
// verifiedUntil (ISO ou null) nos objetos de usuario/perfil/amigo/
// mensagem. Campo ausente (backend antigo) = sem selo. Se o prazo
// ja passou, o selo some mesmo que verified venha true de um cache
// antigo; verifiedUntil futuro sozinho nao cria selo (quem manda e
// o verified do servidor; admin vem verified=true).

export type Verifiable = {
  verified?: boolean | null;
  verifiedUntil?: string | null;
};

export function isVerified(
  person: Verifiable | null | undefined,
  now: number = Date.now(),
): boolean {
  if (!person || person.verified !== true) return false;
  if (person.verifiedUntil) {
    const until = Date.parse(person.verifiedUntil);
    if (Number.isFinite(until) && until <= now) return false;
  }
  return true;
}
