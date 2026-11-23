/** Borra todo lo que crea seedDemo (empresa ficticia, cuentas, candidatos y actividad). Uso: `npm run demo:cleanup` */
import { createClient } from '@supabase/supabase-js';
import { config } from '../config';
import { DEMO_COMPANY, DEMO_EMAILS } from './demoData';

const db = createClient(config.SUPABASE_URL, config.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

async function del(what: string, p: PromiseLike<{ error: { message: string } | null }>) {
  const { error } = await p;
  if (error) console.warn(`  ${what}: ${error.message}`);
}

async function main() {
  const emails = Object.values(DEMO_EMAILS);
  const { data: users } = await db.from('profiles').select('id, email').in('email', emails);
  const userIds = (users ?? []).map((u) => u.id as string);
  const { data: cps } = userIds.length ? await db.from('candidate_profiles').select('id, cv_url').in('profile_id', userIds) : { data: [] };
  const cpIds = (cps ?? []).map((c) => c.id as string);

  const { data: companies } = await db.from('companies').select('id').eq('name', DEMO_COMPANY.name);
  for (const { id: C } of companies ?? []) {
    const { data: cands } = await db.from('candidates').select('id').eq('company_id', C);
    const candIds = (cands ?? []).map((c) => c.id as string);
    const { data: sessions } = await db.from('chat_sessions').select('id').eq('company_id', C);
    const sessionIds = (sessions ?? []).map((s) => s.id as string);
    if (sessionIds.length) await del('chat_messages', db.from('chat_messages').delete().in('session_id', sessionIds));
    await del('chat_sessions', db.from('chat_sessions').delete().eq('company_id', C));
    await del('search_history', db.from('search_history').delete().eq('company_id', C));
    await del('contact_log', db.from('candidate_contact_log').delete().eq('company_id', C));
    await del('rejections', db.from('candidate_rejections').delete().eq('company_id', C));
    if (candIds.length) {
      await del('status_history', db.from('candidate_status_history').delete().in('candidate_id', candIds));
      await del('notes', db.from('candidate_notes').delete().in('candidate_id', candIds));
    }
    await del('company_candidates', db.from('company_candidates').delete().eq('company_id', C));
    await del('applications', db.from('applications').delete().eq('company_id', C));
    await del('candidates', db.from('candidates').delete().eq('company_id', C));
    await del('vacancies', db.from('vacancies').delete().eq('company_id', C));
    await del('audit', db.from('recruiter_audit_log').delete().eq('company_id', C));
  }

  if (cpIds.length) {
    await del('applications (candidato)', db.from('applications').delete().in('candidate_profile_id', cpIds));
    await del('company_candidates (candidato)', db.from('company_candidates').delete().in('candidate_profile_id', cpIds));
    await del('external_applications', db.from('external_applications').delete().in('candidate_profile_id', cpIds));
    const paths = (cps ?? []).map((c) => String(c.cv_url ?? '')).filter((u) => u.startsWith('storage:resumes/')).map((u) => u.replace('storage:resumes/', ''));
    if (paths.length) await db.storage.from('resumes').remove(paths);
  }
  if (userIds.length) await del('consents', db.from('consents').delete().in('user_id', userIds));

  // Borrar la cuenta borra en cascada profiles, candidate_profiles y sus tablas hijas
  for (const id of userIds) {
    const { error } = await db.auth.admin.deleteUser(id);
    if (error) console.warn(`  usuario ${id}: ${error.message}`);
  }
  for (const { id } of companies ?? []) await del('company', db.from('companies').delete().eq('id', id));
  console.log(`Listo: ${userIds.length} cuentas y ${(companies ?? []).length} empresa(s) de demostración eliminadas.`);
}

main().catch((err) => {
  console.error(String(err));
  process.exit(1);
});
