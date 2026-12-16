const field = "";

export function CustomerPicker() {
  return (
    <fieldset data-customer className="flex flex-col gap-3 rounded-2xl border p-4">
      <legend className="px-1 text-sm font-bold">Cliente</legend>
      <input type="hidden" name="customerId" />
      <div data-customer-search className="flex flex-col gap-2">
        <label className="flex flex-col gap-1 text-sm">Buscar cliente por nome ou celular
          <input type="search" data-customer-q autoComplete="off" placeholder="Digite para buscar" className={field} />
        </label>
        <ul data-customer-results className="flex flex-col gap-1" />
        <button type="button" data-customer-new className="self-start text-sm font-semibold text-primary underline">Cadastrar novo cliente</button>
      </div>
      <div data-customer-chosen hidden className="flex flex-wrap items-center gap-3 text-sm">
        <strong data-customer-label />
        <button type="button" data-customer-clear className="font-semibold text-primary underline">Trocar</button>
      </div>
      <div data-customer-form hidden className="flex flex-col gap-3">
        <label className="flex flex-col gap-1 text-sm">Nome
          <input name="customerName" minLength={2} disabled className={field} />
        </label>
        <label className="flex flex-col gap-1 text-sm">Celular com DDD
          <input name="customerPhone" data-mask="phone" maxLength={15} inputMode="tel" placeholder="(68) 99999-9999" disabled className={field} />
        </label>
        <label className="flex flex-col gap-1 text-sm">E-mail (opcional)
          <input name="customerEmail" type="email" disabled className={field} />
        </label>
        <button type="button" data-customer-back className="self-start text-sm font-semibold text-primary underline">Buscar cliente existente</button>
      </div>
    </fieldset>
  );
}
