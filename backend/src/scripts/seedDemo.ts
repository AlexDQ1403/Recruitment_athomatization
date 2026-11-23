/**
 * Datos de demostración: una empresa ficticia con su equipo, vacantes, candidatos y
 * procesos a medio camino, para mostrar la plataforma como la usaría una cuenta real.
 * Todo es inventado (nombres, correos @example.com, teléfonos). Se borra con
 * `npm run demo:cleanup`. Uso: `npm run demo:seed`
 */
import { randomBytes } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';
import { config } from '../config';
import { roleKey } from '../services/rejections';
import { CONSENT_DOCUMENTS, CONSENT_VERSION } from '../services/consent';
import { DEMO_COMPANY, DEMO_EMAILS } from './demoData';

const db = createClient(config.SUPABASE_URL, config.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const DAY = 24 * 60 * 60 * 1000;
// Hora local del día: los registros quedan en horario laboral (8 a. m. a 6 p. m.)
const MIDNIGHT = new Date(new Date().setHours(0, 0, 0, 0)).getTime();
const ago = (days: number, hours = 10) => new Date(MIDNIGHT - days * DAY + Math.min(Math.max(hours, 8), 18) * 60 * 60 * 1000).toISOString();
const dateAgo = (days: number) => ago(days).slice(0, 10);

async function must<T>(what: string, p: PromiseLike<{ data: T; error: { message: string } | null }>): Promise<T> {
  const { data, error } = await p;
  if (error) throw new Error(`${what}: ${error.message}`);
  return data;
}

const PASSWORD = `Demo${randomBytes(4).toString('hex')}9`;

async function createUser(email: string, full_name: string): Promise<string> {
  const { data, error } = await db.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true, user_metadata: { full_name } });
  if (error || !data?.user) throw new Error(`createUser ${email}: ${error?.message}`);
  return data.user.id;
}

async function consent(userId: string, days: number) {
  await must('consents', db.from('consents').insert(CONSENT_DOCUMENTS.map((document) => ({
    user_id: userId, document, version: CONSENT_VERSION, accepted_at: ago(days), ip: '127.0.0.1', user_agent: 'demo',
  }))));
}

async function main() {
  const existing = await must('companies', db.from('companies').select('id').eq('name', DEMO_COMPANY.name));
  if ((existing as unknown[]).length > 0) throw new Error('Los datos de demostración ya existen: corre primero npm run demo:cleanup');

  // ─── Empresa y equipo ───────────────────────────────────────────────────
  const company = await must('company', db.from('companies').insert({ ...DEMO_COMPANY, created_at: ago(45) }).select('id').single()) as { id: string };
  const C = company.id;

  const empresaId = await createUser(DEMO_EMAILS.empresa, 'Marcela Ríos Gutiérrez');
  await must('profile empresa', db.from('profiles').upsert({
    id: empresaId, email: DEMO_EMAILS.empresa, full_name: 'Marcela Ríos Gutiérrez', role: 'empresa', company_id: C,
    job_title: 'Jefe de Talento Humano', phone: '+57 601 555 0140', last_login: ago(0, 8), created_at: ago(45),
  }));
  await consent(empresaId, 45);

  const team: Record<string, string> = {};
  const recruiters = [
    { key: 'andres', name: 'Andrés Felipe Castro', title: 'Analista de selección', days: 40, login: ago(0, 9), suspended: false },
    { key: 'paola', name: 'Paola Andrea Mejía', title: 'Analista de selección', days: 38, login: ago(1, 16), suspended: false },
    { key: 'julian', name: 'Julián David Ortega', title: 'Practicante de talento humano', days: 30, login: ago(12, 11), suspended: true },
  ];
  for (const r of recruiters) {
    const email = DEMO_EMAILS[r.key as keyof typeof DEMO_EMAILS];
    const id = await createUser(email, r.name);
    team[r.key] = id;
    await must(`profile ${r.key}`, db.from('profiles').upsert({
      id, email, full_name: r.name, role: 'recruiter', company_id: C, job_title: r.title,
      last_login: r.login, suspended: r.suspended, created_at: ago(r.days),
    }));
    await consent(id, r.days);
    await must('audit', db.from('recruiter_audit_log').insert({
      company_id: C, recruiter_id: id, action: 'created', changed_by: empresaId, ip_address: '127.0.0.1',
      changes: { full_name: r.name, email }, changed_at: ago(r.days),
    }));
  }
  await must('audit suspend', db.from('recruiter_audit_log').insert({
    company_id: C, recruiter_id: team.julian, action: 'suspended', changed_by: empresaId, ip_address: '127.0.0.1',
    changes: { suspended: { from: false, to: true } }, changed_at: ago(10),
  }));
  const A = team.andres;
  const P = team.paola;

  // ─── Vacantes ───────────────────────────────────────────────────────────
  const vacancyRows = [
    {
      key: 'contador', title: 'Contador(a) público(a)', location: 'Bogotá', modality: 'híbrido', status: 'active',
      salary_min: 3800000, salary_max: 4800000, experience_years_min: 3, days: 34, by: A, deadline: '2026-12-15',
      skills: ['NIIF', 'Declaraciones tributarias', 'Conciliaciones bancarias', 'SIIGO', 'Excel avanzado'],
      description: 'Buscamos un(a) contador(a) público(a) para liderar la contabilidad de nuestras sedes en Bogotá y la Sabana de Occidente.\n\nResponsabilidades:\n- Cierres contables mensuales y estados financieros bajo NIIF\n- Declaraciones de IVA, retención en la fuente y renta\n- Conciliaciones bancarias y control de cartera\n\nRequisitos:\n- Contador(a) público(a) con tarjeta profesional\n- Mínimo 3 años de experiencia\n- Manejo de SIIGO y Excel avanzado\n\nOfrecemos:\n- Contrato a término indefinido\n- Dos días de trabajo remoto a la semana',
    },
    {
      key: 'enfermeria', title: 'Auxiliar de enfermería', location: 'Mosquera', modality: 'presencial', status: 'active',
      salary_min: 1900000, salary_max: 2300000, experience_years_min: 1, days: 30, by: P, deadline: '2026-12-05',
      skills: ['Atención al paciente', 'Toma de signos vitales', 'Soporte vital básico', 'Administración de medicamentos'],
      description: 'Se requiere auxiliar de enfermería para el servicio de urgencias de nuestra sede de Mosquera, en turnos rotativos.\n\nResponsabilidades:\n- Atención y acompañamiento del paciente\n- Toma de signos vitales y registro en historia clínica\n- Administración de medicamentos según orden médica\n\nRequisitos:\n- Técnico(a) auxiliar de enfermería con RETHUS\n- Curso de soporte vital básico vigente\n- Mínimo 1 año de experiencia',
    },
    {
      key: 'datos', title: 'Analista de datos', location: 'Bogotá', modality: 'híbrido', status: 'active',
      salary_min: 4000000, salary_max: 5000000, experience_years_min: 2, days: 21, by: A, deadline: '2026-12-20',
      skills: ['SQL', 'Power BI', 'Python', 'Excel avanzado'],
      description: 'Buscamos un(a) analista de datos para construir los tableros de indicadores asistenciales y financieros del grupo.\n\nResponsabilidades:\n- Consultas en SQL sobre las bases de datos clínicas y administrativas\n- Tableros de seguimiento en Power BI\n- Automatización de reportes con Python\n\nRequisitos:\n- Profesional en ingeniería, estadística, economía o afines\n- Mínimo 2 años de experiencia en análisis de datos',
    },
    {
      key: 'comercial', title: 'Asesor(a) comercial', location: 'Funza', modality: 'presencial', status: 'active',
      salary_min: 1800000, salary_max: 2400000, experience_years_min: 1, days: 14, by: P, deadline: '2026-12-10',
      skills: ['Ventas', 'Negociación', 'Servicio al cliente', 'CRM'],
      description: 'Se requiere asesor(a) comercial para la venta de planes de salud empresariales en Funza y municipios cercanos.\n\nResponsabilidades:\n- Visitar empresas y presentar los planes de salud\n- Hacer seguimiento a clientes en el CRM\n- Cumplir metas mensuales de ventas\n\nRequisitos:\n- Mínimo 1 año de experiencia en ventas\n\nOfrecemos:\n- Salario básico más comisiones',
    },
    {
      key: 'administrativo', title: 'Auxiliar administrativo(a)', location: 'Mosquera', modality: 'presencial', status: 'paused',
      salary_min: 1700000, salary_max: 2000000, experience_years_min: 1, days: 25, by: P, deadline: '2026-12-01',
      skills: ['Excel', 'Archivo y correspondencia', 'Atención al cliente', 'Facturación electrónica'],
      description: 'Apoyo administrativo en la sede de Mosquera: archivo, facturación y atención a pacientes en ventanilla.',
    },
    {
      key: 'backend', title: 'Desarrollador(a) backend con Python', location: null, modality: 'remoto', status: 'closed',
      salary_min: 6000000, salary_max: 7500000, experience_years_min: 3, days: 44, by: A, deadline: '2026-11-10',
      skills: ['Python', 'Django', 'PostgreSQL', 'Docker', 'Git'],
      description: 'Desarrollo y mantenimiento de las APIs del sistema de agendamiento de citas.',
    },
  ];
  const V: Record<string, string> = {};
  for (const v of vacancyRows) {
    const row = await must(`vacancy ${v.key}`, db.from('vacancies').insert({
      company_id: C, title: v.title, description: v.description, location: v.location, modality: v.modality,
      status: v.status, salary_min: v.salary_min, salary_max: v.salary_max, experience_years_min: v.experience_years_min,
      skills: v.skills, deadline: v.deadline, created_by: v.by, created_at: ago(v.days), updated_at: ago(v.days),
    }).select('id').single()) as { id: string };
    V[v.key] = row.id;
  }

  // ─── Candidatos que la empresa gestiona (internos y de búsqueda externa) ──
  type Legacy = {
    key: string; name: string; position: string; headline?: string; summary?: string; exp: number | null; salary: number | null;
    location: string | null; source: 'internal' | 'scraping'; status: 'seguimiento' | 'en_contacto' | 'rechazado';
    vacancy?: string; days: number; by: string; email?: string; phone?: string;
  };
  const legacy: Legacy[] = [
    // Contabilidad
    { key: 'jorge', name: 'Jorge Iván Salamanca', position: 'Contador público', headline: 'Contador público | NIIF | Impuestos', summary: 'Contador con 7 años en empresas de servicios. Cierres contables, impuestos nacionales y municipales, implementación de NIIF para pymes.', exp: 7, salary: 4500000, location: 'Bogotá', source: 'internal', status: 'en_contacto', vacancy: 'contador', days: 30, by: A, email: 'jorge.salamanca@example.com', phone: '+57 310 555 0101' },
    { key: 'natalia', name: 'Natalia Herrera Pinzón', position: 'Contadora pública', headline: 'Contadora pública con experiencia en el sector salud', summary: 'Seis años en contabilidad de IPS: facturación a EPS, glosas y conciliaciones de cartera.', exp: 6, salary: 4300000, location: 'Funza', source: 'internal', status: 'en_contacto', vacancy: 'contador', days: 29, by: A, email: 'natalia.herrera@example.com', phone: '+57 311 555 0102' },
    { key: 'ricardo', name: 'Ricardo Peña Vargas', position: 'Auxiliar contable', headline: 'Auxiliar contable | SIIGO | Nómina', summary: 'Registro de facturas, causación de nómina y conciliaciones bancarias en SIIGO.', exp: 2, salary: 2200000, location: 'Mosquera', source: 'scraping', status: 'rechazado', vacancy: 'contador', days: 27, by: A },
    { key: 'monica', name: 'Mónica Liliana Suárez', position: 'Analista contable', headline: 'Analista contable y tributaria', summary: 'Declaraciones tributarias, medios magnéticos y apoyo a revisoría fiscal.', exp: 4, salary: 3900000, location: 'Bogotá', source: 'scraping', status: 'seguimiento', vacancy: 'contador', days: 20, by: A },
    { key: 'hernan', name: 'Hernán Darío Quintero', position: 'Contador público', headline: 'Contador público especialista en revisoría fiscal', exp: 10, salary: 6500000, location: 'Bogotá', source: 'scraping', status: 'seguimiento', days: 18, by: A },
    // Enfermería
    { key: 'yesica', name: 'Yésica Tatiana Romero', position: 'Auxiliar de enfermería', headline: 'Auxiliar de enfermería | Urgencias', summary: 'Tres años en urgencias de una clínica de tercer nivel. Curso de soporte vital básico vigente.', exp: 3, salary: 2100000, location: 'Mosquera', source: 'internal', status: 'en_contacto', vacancy: 'enfermeria', days: 26, by: P, email: 'yesica.romero@example.com', phone: '+57 312 555 0103' },
    { key: 'luz', name: 'Luz Marina Cárdenas', position: 'Auxiliar de enfermería', headline: 'Auxiliar de enfermería en hospitalización', exp: 5, salary: 2300000, location: 'Madrid (Cundinamarca)', source: 'scraping', status: 'en_contacto', vacancy: 'enfermeria', days: 24, by: P, phone: '+57 313 555 0104' },
    { key: 'brayan', name: 'Brayan Steven Muñoz', position: 'Auxiliar de enfermería', exp: 1, salary: 1900000, location: 'Facatativá', source: 'scraping', status: 'seguimiento', vacancy: 'enfermeria', days: 22, by: P },
    { key: 'adriana', name: 'Adriana Lucía Fonseca', position: 'Auxiliar de enfermería', headline: 'Auxiliar de enfermería | Vacunación', exp: 2, salary: 2000000, location: 'Funza', source: 'scraping', status: 'rechazado', vacancy: 'enfermeria', days: 21, by: P },
    { key: 'sandra', name: 'Sandra Milena Torres', position: 'Jefe de enfermería', headline: 'Enfermera profesional | Coordinación de servicios', exp: 8, salary: 4800000, location: 'Bogotá', source: 'scraping', status: 'seguimiento', days: 19, by: P },
    // Datos
    { key: 'felipe', name: 'Felipe Andrés Rincón', position: 'Analista de datos', headline: 'Analista de datos | SQL · Power BI · Python', summary: 'Tableros de indicadores comerciales en Power BI y automatización de reportes con Python.', exp: 3, salary: 4600000, location: 'Bogotá', source: 'internal', status: 'en_contacto', vacancy: 'datos', days: 16, by: A, email: 'felipe.rincon@example.com', phone: '+57 314 555 0105' },
    { key: 'daniela', name: 'Daniela Prieto Ospina', position: 'Científica de datos', headline: 'Científica de datos | Machine learning', exp: 4, salary: 6800000, location: 'Bogotá', source: 'scraping', status: 'seguimiento', vacancy: 'datos', days: 15, by: A },
    { key: 'oscar', name: 'Óscar Mauricio León', position: 'Analista de inteligencia de negocios', headline: 'Analista BI | Power BI | SQL Server', exp: 2, salary: 4200000, location: 'Funza', source: 'scraping', status: 'seguimiento', days: 13, by: A },
    { key: 'juliana', name: 'Juliana Restrepo Díaz', position: 'Economista', headline: 'Economista | Análisis de datos en Excel y Stata', exp: 2, salary: 3800000, location: 'Bogotá', source: 'scraping', status: 'seguimiento', days: 12, by: A },
    // Comercial
    { key: 'carlos', name: 'Carlos Eduardo Pardo', position: 'Asesor comercial', headline: 'Asesor comercial | Ventas corporativas', summary: 'Cuatro años vendiendo planes corporativos de medicina prepagada en la Sabana de Occidente.', exp: 4, salary: 2400000, location: 'Funza', source: 'internal', status: 'en_contacto', vacancy: 'comercial', days: 10, by: P, email: 'carlos.pardo@example.com', phone: '+57 315 555 0106' },
    { key: 'angie', name: 'Angie Paola Barrera', position: 'Asesora comercial', headline: 'Asesora comercial y de servicio al cliente', exp: 2, salary: 2000000, location: 'Mosquera', source: 'scraping', status: 'seguimiento', vacancy: 'comercial', days: 9, by: P },
    { key: 'wilson', name: 'Wilson Arley Gaitán', position: 'Ejecutivo de ventas', exp: 6, salary: 3500000, location: 'Bogotá', source: 'scraping', status: 'rechazado', vacancy: 'comercial', days: 8, by: P },
    { key: 'leidy', name: 'Leidy Johana Vargas', position: 'Asesora comercial', headline: 'Asesora comercial | Seguros y planes de salud', exp: 3, salary: 2300000, location: 'Madrid (Cundinamarca)', source: 'scraping', status: 'seguimiento', days: 6, by: P },
    // Administrativo
    { key: 'diana', name: 'Diana Marcela Bello', position: 'Auxiliar administrativa', headline: 'Auxiliar administrativa | Facturación y archivo', exp: 3, salary: 1900000, location: 'Mosquera', source: 'internal', status: 'seguimiento', vacancy: 'administrativo', days: 23, by: P, email: 'diana.bello@example.com', phone: '+57 316 555 0107' },
    { key: 'kevin', name: 'Kevin Alejandro Rojas', position: 'Auxiliar administrativo', exp: 1, salary: 1700000, location: 'Funza', source: 'scraping', status: 'seguimiento', vacancy: 'administrativo', days: 22, by: P },
    // Backend (vacante cerrada)
    { key: 'mateo', name: 'Mateo Giraldo Ruiz', position: 'Desarrollador backend', headline: 'Desarrollador backend | Python · Django · PostgreSQL', exp: 4, salary: 7000000, location: 'Bogotá', source: 'internal', status: 'en_contacto', vacancy: 'backend', days: 42, by: A, email: 'mateo.giraldo@example.com', phone: '+57 317 555 0108' },
    { key: 'sofia', name: 'Sofía Alejandra Neira', position: 'Desarrolladora de software', headline: 'Desarrolladora full stack | Python y React', exp: 3, salary: 6200000, location: 'Bogotá', source: 'scraping', status: 'seguimiento', vacancy: 'backend', days: 40, by: A },
    { key: 'nicolas', name: 'Nicolás Esteban Parra', position: 'Desarrollador backend Jr', exp: 1, salary: 3500000, location: 'Chía', source: 'scraping', status: 'rechazado', vacancy: 'backend', days: 39, by: A },
    // Sin vacante (resultados de búsquedas)
    { key: 'paula', name: 'Paula Andrea Cifuentes', position: 'Auxiliar de facturación', exp: 2, salary: 1900000, location: 'Funza', source: 'scraping', status: 'seguimiento', days: 5, by: P },
    { key: 'esteban', name: 'Esteban Camilo Duarte', position: 'Técnico en sistemas', exp: 2, salary: 2200000, location: 'Mosquera', source: 'scraping', status: 'seguimiento', days: 4, by: A },
    { key: 'gloria', name: 'Gloria Inés Martínez', position: 'Coordinadora de talento humano', exp: 9, salary: 5500000, location: 'Bogotá', source: 'scraping', status: 'seguimiento', days: 3, by: P },
  ];

  const L: Record<string, string> = {};
  for (const c of legacy) {
    const row = await must(`candidate ${c.key}`, db.from('candidates').insert({
      company_id: C, full_name: c.name, position: c.position, headline: c.headline ?? null, summary: c.summary ?? null,
      experience_years: c.exp, expected_salary: c.salary, location: c.location, source: c.source, status: c.status,
      vacancy_id: c.vacancy ? V[c.vacancy] : null, email: c.email ?? null, phone: c.phone ?? null,
      created_by: c.by, created_at: ago(c.days), updated_at: ago(Math.max(c.days - 2, 0)),
      ...(c.source === 'scraping' && { n8n_request_id: `demo-${c.days}`, n8n_search_date: ago(c.days) }),
    }).select('id').single()) as { id: string };
    L[c.key] = row.id;
  }

  // Historial de estados y contactos de los que avanzaron
  const statusHistory: Record<string, unknown>[] = [];
  const contacts: Record<string, unknown>[] = [];
  for (const c of legacy.filter((x) => x.status !== 'seguimiento')) {
    statusHistory.push({
      candidate_id: L[c.key], from_status: 'seguimiento', to_status: c.status, changed_by: c.by,
      reason: c.status === 'rechazado' ? 'No cumple el perfil para el cargo' : null, changed_at: ago(c.days - 2, 15),
    });
    if (c.status === 'en_contacto') {
      contacts.push({ company_id: C, recruiter_id: c.by, legacy_candidate_id: L[c.key], channel: c.phone ? 'whatsapp' : 'email', created_at: ago(c.days - 2, 14) });
    }
  }
  await must('status history', db.from('candidate_status_history').insert(statusHistory));
  await must('contact log', db.from('candidate_contact_log').insert(contacts));

  // Rechazos por puesto (el candidato puede seguir apareciendo para otros cargos)
  const rejections = [
    { key: 'ricardo', role: 'Contador público', vacancy: 'contador', reason: 'No tiene tarjeta profesional de contador', days: 24, by: A },
    { key: 'adriana', role: 'Auxiliar de enfermería', vacancy: 'enfermeria', reason: 'Disponibilidad solo en jornada de la mañana; el cargo es por turnos', days: 18, by: P },
    { key: 'wilson', role: 'Asesor comercial', vacancy: 'comercial', reason: 'Aspiración salarial por encima del rango de la vacante', days: 6, by: P },
    { key: 'nicolas', role: 'Desarrollador backend', vacancy: 'backend', reason: 'Experiencia menor a la requerida', days: 37, by: A },
  ];
  await must('rejections', db.from('candidate_rejections').insert(rejections.map((r) => ({
    company_id: C, legacy_candidate_id: L[r.key], role_label: r.role, role_key: roleKey(r.role), vacancy_id: V[r.vacancy],
    reason: r.reason, rejected_by: r.by, created_at: ago(r.days),
  }))));

  // Presentados a la empresa y su decisión
  const bridges = [
    { key: 'jorge', presented: 25, decision: 'pendiente' as const },
    { key: 'natalia', presented: 24, decision: 'contratado' as const, decided: 22, reason: null },
    { key: 'yesica', presented: 22, decision: 'contratado' as const, decided: 20, reason: null },
    { key: 'luz', presented: 20, decision: 'descartado' as const, decided: 19, reason: 'Preferimos a alguien que viva en Mosquera por los turnos de la noche' },
    { key: 'felipe', presented: 12, decision: 'pendiente' as const },
    { key: 'carlos', presented: 7, decision: 'pendiente' as const },
    { key: 'mateo', presented: 38, decision: 'contratado' as const, decided: 36, reason: null },
  ];
  const bridgeRows: Record<string, unknown>[] = [];
  for (const c of legacy.filter((x) => x.status !== 'seguimiento')) {
    const b = bridges.find((x) => x.key === c.key);
    bridgeRows.push({
      company_id: C, legacy_candidate_id: L[c.key], status: c.status, source: c.source, created_by: c.by, created_at: ago(c.days - 1),
      presented_to_company: !!b, presented_at: b ? ago(b.presented) : null, presented_by: b ? c.by : null,
      company_decision: b?.decision ?? 'pendiente',
      company_decided_at: b && 'decided' in b ? ago(b.decided as number) : null,
      company_decided_by: b && 'decided' in b ? empresaId : null,
      company_decision_reason: b && 'reason' in b ? b.reason : null,
    });
  }
  await must('bridges legacy', db.from('company_candidates').insert(bridgeRows));

  // ─── Candidatos registrados por su cuenta ───────────────────────────────
  type Self = {
    key: string; name: string; position: string; title: string; summary: string; exp: number; salary: number; location: string; phone: string;
    experience: { company_name: string; role_title: string; start_date: string; end_date: string | null; description: string }[];
    education: { institution: string; degree: string; start_date: string | null; end_date: string | null }[];
    skills: [string, 'tecnica' | 'blanda' | 'idioma' | 'herramienta'][];
    prefs: { target_position: string; technologies: string[]; keywords: string[]; modality: 'presencial' | 'remoto' | 'híbrido' };
    days: number; cv?: boolean;
  };
  const selfRegistered: Self[] = [
    {
      key: 'laura', name: 'Laura Medina Torres', position: 'Contadora', title: 'Contadora Pública', exp: 6, salary: 4200000, location: 'Bogotá', phone: '+57 310 555 0101', days: 32, cv: true,
      summary: 'Soy contadora pública con 6 años de experiencia en contabilidad de pymes, aplicación de NIIF para pymes, conciliaciones bancarias y declaraciones tributarias.',
      experience: [
        { company_name: 'Distribuciones Andinas S.A.S.', role_title: 'Contadora', start_date: '2021-03-01', end_date: null, description: 'Cierres contables mensuales, declaraciones de IVA y retención en la fuente, conciliaciones bancarias de 6 cuentas y estados financieros bajo NIIF.' },
        { company_name: 'Contadores Asociados Ltda.', role_title: 'Auxiliar contable', start_date: '2018-01-01', end_date: '2021-02-28', description: 'Registro de facturas en SIIGO, causación de nómina y apoyo en declaraciones de renta de personas naturales.' },
      ],
      education: [
        { institution: 'Universidad Nacional de Colombia', degree: 'Contaduría Pública', start_date: '2013-01-01', end_date: '2017-01-01' },
        { institution: 'Universidad Javeriana', degree: 'Diplomado en NIIF para pymes', start_date: null, end_date: '2019-01-01' },
      ],
      skills: [['NIIF para pymes', 'tecnica'], ['Declaraciones tributarias', 'tecnica'], ['Conciliaciones bancarias', 'tecnica'], ['SIIGO', 'herramienta'], ['Excel avanzado (tablas dinámicas)', 'herramienta'], ['Trabajo en equipo', 'blanda'], ['Inglés B1', 'idioma']],
      prefs: { target_position: 'Contadora pública', technologies: ['SIIGO', 'Excel'], keywords: ['NIIF', 'impuestos'], modality: 'híbrido' },
    },
    {
      key: 'camila', name: 'Camila Andrea Rojas', position: 'Auxiliar de enfermería', title: 'Auxiliar de enfermería con experiencia en urgencias', exp: 3, salary: 2100000, location: 'Mosquera', phone: '+57 318 555 0109', days: 27,
      summary: 'Auxiliar de enfermería con 3 años en urgencias y hospitalización. Manejo de signos vitales, administración de medicamentos y soporte vital básico.',
      experience: [{ company_name: 'Clínica San Rafael de Funza', role_title: 'Auxiliar de enfermería', start_date: '2023-08-01', end_date: null, description: 'Atención de pacientes en urgencias, toma de signos vitales, administración de medicamentos y registro en la historia clínica.' }],
      education: [{ institution: 'SENA', degree: 'Técnico en auxiliar de enfermería', start_date: '2021-02-01', end_date: '2023-06-01' }],
      skills: [['Atención al paciente', 'tecnica'], ['Toma de signos vitales', 'tecnica'], ['Soporte vital básico', 'tecnica'], ['Administración de medicamentos', 'tecnica'], ['Empatía', 'blanda']],
      prefs: { target_position: 'Auxiliar de enfermería', technologies: [], keywords: ['urgencias', 'hospitalización'], modality: 'presencial' },
    },
    {
      key: 'santiago', name: 'Santiago Pérez Londoño', position: 'Analista de datos', title: 'Analista de datos | SQL y Power BI', exp: 2, salary: 4300000, location: 'Funza', phone: '+57 319 555 0110', days: 17,
      summary: 'Ingeniero industrial con 2 años como analista de datos. Construyo tableros en Power BI y consultas en SQL para áreas comerciales y de operaciones.',
      experience: [{ company_name: 'Logística del Occidente S.A.S.', role_title: 'Analista de datos', start_date: '2024-09-01', end_date: null, description: 'Tableros de indicadores de operación en Power BI, consultas en SQL Server y reportes semanales automatizados.' }],
      education: [{ institution: 'Universidad de La Sabana', degree: 'Ingeniería Industrial', start_date: '2019-01-01', end_date: '2024-06-01' }],
      skills: [['SQL', 'tecnica'], ['Power BI', 'herramienta'], ['Excel avanzado', 'herramienta'], ['Comunicación asertiva', 'blanda'], ['Inglés B2', 'idioma']],
      prefs: { target_position: 'Analista de datos', technologies: ['SQL', 'Power BI'], keywords: ['indicadores', 'tableros'], modality: 'híbrido' },
    },
    {
      key: 'valentina', name: 'Valentina Gómez Ruiz', position: 'Asesora comercial', title: 'Asesora comercial en planes de salud', exp: 4, salary: 2800000, location: 'Madrid (Cundinamarca)', phone: '+57 320 555 0111', days: 11,
      summary: 'Cuatro años en venta consultiva de planes de salud y seguros. Manejo de CRM y cumplimiento de metas mensuales.',
      experience: [{ company_name: 'Seguros del Llano', role_title: 'Asesora comercial', start_date: '2022-05-01', end_date: null, description: 'Venta de pólizas de salud a empresas, seguimiento en CRM y renovación de clientes.' }],
      education: [{ institution: 'Politécnico Grancolombiano', degree: 'Tecnología en Gestión Comercial', start_date: '2018-01-01', end_date: '2020-12-01' }],
      skills: [['Ventas', 'tecnica'], ['Negociación', 'blanda'], ['Servicio al cliente', 'blanda'], ['CRM', 'herramienta']],
      prefs: { target_position: 'Asesora comercial', technologies: ['CRM'], keywords: ['ventas', 'salud'], modality: 'presencial' },
    },
    {
      key: 'diego', name: 'Diego Alejandro Moreno', position: 'Desarrollador backend', title: 'Desarrollador backend | Python y Django', exp: 3, salary: 6500000, location: 'Bogotá', phone: '+57 321 555 0112', days: 8,
      summary: 'Desarrollador backend con 3 años construyendo APIs en Python con Django y FastAPI sobre PostgreSQL.',
      experience: [{ company_name: 'Soluciones Digitales Cundinamarca', role_title: 'Desarrollador backend', start_date: '2023-02-01', end_date: null, description: 'APIs REST en Django y FastAPI, modelado en PostgreSQL y despliegues con Docker.' }],
      education: [{ institution: 'Universidad Distrital Francisco José de Caldas', degree: 'Ingeniería de Sistemas', start_date: '2017-01-01', end_date: '2022-12-01' }],
      skills: [['Python', 'tecnica'], ['Django', 'tecnica'], ['PostgreSQL', 'tecnica'], ['Docker', 'herramienta'], ['Git', 'herramienta'], ['Inglés B2', 'idioma']],
      prefs: { target_position: 'Desarrollador backend', technologies: ['Python', 'Django'], keywords: ['APIs'], modality: 'remoto' },
    },
  ];

  // HV de prueba: se reutiliza el PDF del candidato QA si existe
  const qa = await db.from('candidate_profiles').select('cv_url').like('cv_url', 'storage:resumes/%').limit(1).maybeSingle();
  const qaPath = (qa.data?.cv_url as string | undefined)?.replace('storage:resumes/', '');

  const S: Record<string, string> = {};
  for (const s of selfRegistered) {
    const email = DEMO_EMAILS[s.key as keyof typeof DEMO_EMAILS];
    const uid = await createUser(email, s.name);
    await must(`profile ${s.key}`, db.from('profiles').upsert({ id: uid, email, full_name: s.name, role: 'candidato', company_id: null, last_login: ago(1), created_at: ago(s.days) }));
    await consent(uid, s.days);

    let cvUrl: string | null = null;
    if (s.cv && qaPath) {
      const file = await db.storage.from('resumes').download(qaPath);
      if (file.data) {
        const path = `${uid}/cv-demo.pdf`;
        const up = await db.storage.from('resumes').upload(path, new Uint8Array(await file.data.arrayBuffer()), { contentType: 'application/pdf', upsert: true });
        if (!up.error) cvUrl = `storage:resumes/${path}`;
      }
    }
    const cp = await must(`candidate_profile ${s.key}`, db.from('candidate_profiles').insert({
      profile_id: uid, position: s.position, professional_title: s.title, professional_summary: s.summary, experience_years: s.exp,
      expected_salary: s.salary, location: s.location, phone: s.phone, visible: true, cv_url: cvUrl, created_at: ago(s.days),
    }).select('id').single()) as { id: string };
    S[s.key] = cp.id;
    await must('experience', db.from('candidate_experience').insert(s.experience.map((e) => ({ ...e, candidate_profile_id: cp.id }))));
    await must('education', db.from('candidate_education').insert(s.education.map((e) => ({ ...e, candidate_profile_id: cp.id }))));
    await must('skills', db.from('candidate_skills').insert(s.skills.map(([name, category]) => ({ name, category, candidate_profile_id: cp.id }))));
    await must('prefs', db.from('candidate_search_preferences').insert({ ...s.prefs, candidate_profile_id: cp.id }));
  }

  // Postulaciones y su estado en el proceso de la empresa
  const applications = [
    { key: 'laura', vacancy: 'contador', status: 'en_revision', days: 28, letter: 'Me interesa la vacante porque tengo 6 años llevando la contabilidad de pymes bajo NIIF y manejo SIIGO a diario.', bridge: { status: 'en_contacto', presented: 23, decision: 'pendiente' } },
    { key: 'camila', vacancy: 'enfermeria', status: 'contactado', days: 25, letter: 'Vivo en Mosquera y tengo disponibilidad para turnos rotativos.', bridge: { status: 'en_contacto', presented: 21, decision: 'contratado', decided: 19 } },
    { key: 'santiago', vacancy: 'datos', status: 'en_revision', days: 14, letter: null, bridge: { status: 'seguimiento' } },
    { key: 'valentina', vacancy: 'comercial', status: 'descartada', days: 9, letter: null, bridge: { status: 'rechazado' } },
  ];
  for (const a of applications) {
    await must('application', db.from('applications').insert({
      candidate_profile_id: S[a.key], vacancy_id: V[a.vacancy], company_id: C, status: a.status, cover_letter: a.letter,
      created_at: ago(a.days), updated_at: ago(Math.max(a.days - 3, 0)),
      ...(a.key === 'laura' && a.vacancy === 'contador' && { candidate_note: 'Me llamaron el martes; quedé de enviar la tarjeta profesional.' }),
    }));
    const b = a.bridge as { status: string; presented?: number; decision?: string; decided?: number } | null;
    if (!b) continue;
    const exists = await db.from('company_candidates').select('id').eq('company_id', C).eq('candidate_profile_id', S[a.key]).maybeSingle();
    const row = {
      company_id: C, candidate_profile_id: S[a.key], status: b.status, source: 'applicant', created_at: ago(a.days),
      presented_to_company: !!b.presented, presented_at: b.presented ? ago(b.presented) : null, presented_by: b.presented ? (a.vacancy === 'contador' ? A : P) : null,
      company_decision: b.decision ?? 'pendiente', company_decided_at: b.decided ? ago(b.decided) : null, company_decided_by: b.decided ? empresaId : null,
    };
    if (exists.data) await must('bridge upd', db.from('company_candidates').update(row).eq('id', exists.data.id));
    else await must('bridge self', db.from('company_candidates').insert(row));
    if (b.status === 'en_contacto') {
      await must('contact self', db.from('candidate_contact_log').insert({ company_id: C, recruiter_id: a.vacancy === 'contador' ? A : P, candidate_profile_id: S[a.key], channel: 'whatsapp', created_at: ago(a.days - 2) }));
    }
  }
  await must('rejection valentina', db.from('candidate_rejections').insert({
    company_id: C, candidate_profile_id: S.valentina, role_label: 'Asesor comercial', role_key: roleKey('Asesor comercial'),
    vacancy_id: V.comercial, reason: 'Aspiración salarial por encima del rango de la vacante', rejected_by: P, created_at: ago(7),
  }));
  // Diego no se ha postulado: aparece cuando un reclutador lo busca (bridge como seguimiento)
  await must('bridge diego', db.from('company_candidates').insert({ company_id: C, candidate_profile_id: S.diego, status: 'seguimiento', source: 'applicant', created_at: ago(7) }));

  // Postulaciones que Laura hizo en otros portales
  await must('external apps', db.from('external_applications').insert([
    { candidate_profile_id: S.laura, source: 'Computrabajo', title: 'Contadora pública - Revisora fiscal', company: 'Asesores Contables del Centro', location: 'Bogotá', url: 'https://www.computrabajo.com.co/', status: 'entrevista', match_score: 79, note: 'Entrevista virtual el jueves 10 a. m.', created_at: ago(12) },
    { candidate_profile_id: S.laura, source: 'elempleo.com', title: 'Contador junior', company: 'Comercializadora El Roble', location: 'Funza', url: 'https://www.elempleo.com/co/', status: 'postulado', match_score: 62, note: null, created_at: ago(5) },
  ]));

  const accounts = [
    ['empresa', DEMO_EMAILS.empresa], ['reclutador', DEMO_EMAILS.andres], ['reclutadora', DEMO_EMAILS.paola], ['reclutador suspendido', DEMO_EMAILS.julian],
    ...selfRegistered.map((s) => ['candidato', DEMO_EMAILS[s.key as keyof typeof DEMO_EMAILS]]),
  ].map(([rol, email]) => ({ rol, email }));
  console.log(`Empresa: ${DEMO_COMPANY.name} (${C})`);
  console.table(accounts);
  if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify({ password: PASSWORD, company_id: C, accounts }, null, 2));
  console.log(`Contraseña de todas las cuentas: ${PASSWORD}`);
}

main().catch((err) => {
  console.error(String(err));
  console.error('Algo falló: corre npm run demo:cleanup para dejar todo limpio y vuelve a intentarlo.');
  process.exit(1);
});
