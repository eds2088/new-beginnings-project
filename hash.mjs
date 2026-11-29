// Gera o código (hash) do login do comprador. Uso:  node hash.mjs <login> <senha>
// Cole o resultado em AUTH_HASH no app.js. A senha em si nunca vai para o repositório.
import { createHash } from 'node:crypto';
const [login, senha] = process.argv.slice(2);
if (!login || !senha) { console.error('Uso: node hash.mjs <login> <senha>'); process.exit(1); }
console.log(createHash('sha256').update(`feira-v1|${login.trim().toLowerCase()}|${senha}`).digest('hex'));
