export const CUSTOMER_ERRORS: Record<string, string> = {
  CONFLICT: "Já existe cliente com esse celular, ou há reservas futuras (cancele antes de anonimizar).",
  VALIDATION_ERROR: "Confira o nome e o celular com DDD.",
  FORBIDDEN: "Você não tem permissão para esta ação.",
  NOT_FOUND: "Cliente não encontrado.",
  SUBSCRIPTION_READ_ONLY: "Assinatura vencida: o painel está somente leitura.",
};
