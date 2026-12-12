export const BOOKING_ERRORS: Record<string, string> = {
  CONFLICT: "Horário indisponível ou reserva já alterada.",
  VALIDATION_ERROR: "Confira os dados: horário dentro do funcionamento da quadra, duração permitida e telefone com DDD.",
  FORBIDDEN: "Você não tem permissão para esta ação (reserva no passado ou cancelamento fora do prazo).",
  NOT_FOUND: "Registro não encontrado.",
  SUBSCRIPTION_READ_ONLY: "Assinatura vencida: o painel está somente leitura.",
};
export const STATUS_LABEL: Record<string, string> = {
  CONFIRMED: "Confirmada",
  CANCELLED: "Cancelada",
  COMPLETED: "Concluída",
  NO_SHOW: "Não compareceu",
};
