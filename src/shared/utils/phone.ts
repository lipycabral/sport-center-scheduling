const MOBILE = /^([1-9][0-9])(9[0-9]{8})$/;

export function normalizeBrazilianMobile(input: string): string | null {
  let digits = input.replace(/\D/g, "");
  if (digits.length >= 12 && digits.startsWith("55")) digits = digits.slice(2);
  const m = MOBILE.exec(digits);
  return m ? `+55${m[1]}${m[2]}` : null;
}
