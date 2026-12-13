export const brl = (v: { toString(): string } | number) => Number(v.toString()).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
