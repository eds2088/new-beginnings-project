// Tarefa diária (Netlify Scheduled Function): faz uma consulta leve ao Supabase para o projeto gratuito
// não ser pausado por inatividade (~1 semana sem uso). Usa a chave anon, que é pública (a mesma do config.js).
const URL_ = 'https://iukcaxplygcgkthgbyle.supabase.co';
const KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Iml1a2NheHBseWdjZ2t0aGdieWxlIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU5MzM0OTQsImV4cCI6MjExMTUwOTQ5NH0.5aAB5ZfnGFNkzRq3K2MaC65iYqOoERU9nDGWzATolwo';

export default async () => {
  const r = await fetch(URL_ + '/rest/v1/rpc/feira_read', {
    method: 'POST',
    headers: { apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_id: '00000000-0000-4000-8000-000000000000' }),
  });
  console.log('keepalive supabase:', r.status);
  return new Response('keepalive ' + r.status);
};

export const config = { schedule: '@daily' };
