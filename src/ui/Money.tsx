import { formatMoney, MASKED, type Cents } from '@/domain/money';
import type { Currency } from '@/domain/types';
import { useAppState } from '@/app/state';

interface Props {
  cents: Cents;
  currency: Currency;
  className?: string;
  signed?: boolean;
  /** Colorear según signo: verde ingresos, coral gastos. */
  tone?: 'auto' | 'income' | 'expense' | 'none';
  /** Ignora "ocultar montos" (p. ej. en el teclado de carga). */
  alwaysVisible?: boolean;
}

export function Money({ cents, currency, className = '', signed, tone = 'none', alwaysVisible }: Props) {
  const { hideAmounts } = useAppState();
  const color =
    tone === 'income' || (tone === 'auto' && cents > 0)
      ? 'text-income'
      : tone === 'expense' || (tone === 'auto' && cents < 0)
        ? 'text-expense'
        : '';
  const text = hideAmounts && !alwaysVisible ? MASKED : formatMoney(cents, currency, signed ? { signed } : {});
  return <span className={`num whitespace-nowrap ${color} ${className}`}>{text}</span>;
}
