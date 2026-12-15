/**
 * Leitura de variáveis de ambiente do servidor (Cloudflare Workers / Node).
 * Nunca importe este arquivo em código de cliente.
 */
export function serverEnv(name: string): string | undefined {
  const v = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process
    ?.env?.[name];
  return v && v.trim() ? v.trim() : undefined;
}
