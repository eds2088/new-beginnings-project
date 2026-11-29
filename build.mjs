// Roda na Vercel antes de publicar: gera config.js a partir das variáveis de ambiente
// SUPABASE_URL e SUPABASE_ANON_KEY (assim a chave não precisa ficar no código).
// Sem as variáveis, mantém o config.js do repositório (modo local ou preenchido à mão).
import { writeFileSync } from 'node:fs';

const url = (process.env.SUPABASE_URL || '').trim();
const key = (process.env.SUPABASE_ANON_KEY || '').trim();

if (!url || !key) {
  console.log('SUPABASE_URL/SUPABASE_ANON_KEY não definidas: mantendo config.js atual.');
  process.exit(0);
}
try {
  const role = JSON.parse(Buffer.from(key.split('.')[1] || '', 'base64url').toString()).role;
  if (role === 'service_role') throw new Error('Essa é a chave service_role (secreta). Use a anon/publishable.');
} catch (e) {
  if (String(e.message).includes('service_role')) { console.error(e.message); process.exit(1); }
}
if (!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(url)) console.warn('Aviso: a URL não parece ser de um projeto Supabase:', url);
writeFileSync('config.js', `window.FEIRA_CONFIG=${JSON.stringify({ url, key })};\n`);
console.log('config.js gerado com as variáveis do Supabase.');
