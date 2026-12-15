// LATAM Pass: official link + manual miles vs cash calculator (no scraping, no API).
// Listens to offer:compare to prefill the cash price.
import { $, money } from './util.js';
import { on } from './state.js';

export function calculate({ miles, tax, rate, cash }) {
  const cost = miles * rate / 1000 + tax;
  return { cost, saving: cash ? cash - cost : null, perThousand: miles && cash ? (cash - tax) * 1000 / miles : null };
}

function update() {
  const m = +$('miles').value, t = +$('tax').value, r = +$('rate').value, c = +$('cash').value;
  if (!$('miles').value || m < 0 || t < 0 || r < 0 || c < 0) return;
  const { cost, saving, perThousand } = calculate({ miles: m, tax: t, rate: r, cash: c });
  $('mileResult').textContent = 'Custo equivalente: ' + money(cost, 'BRL') +
    (saving !== null ? ' | Economia frente ao dinheiro: ' + money(saving, 'BRL') : '') +
    (perThousand !== null ? ' | Valor obtido por milheiro: ' + money(perThousand, 'BRL') : '');
}

export function init() {
  ['miles', 'tax', 'rate', 'cash'].forEach(id => $(id).addEventListener('input', update));
  $('latam').addEventListener('click', () => window.open('https://www.latamairlines.com/br/pt', '_blank', 'noopener'));
  on('offer:compare', ({ offer }) => {
    $('cash').value = offer.price;
    $('cash').dispatchEvent(new Event('input'));
    $('cash').scrollIntoView({ behavior: 'smooth', block: 'center' });
  });
}
