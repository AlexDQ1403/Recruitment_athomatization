import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteShell } from '../../../components/landing/SiteShell';
import { Logo } from '../../../components/landing/Logo';
import { ThemeToggle } from '../../../components/landing/ThemeToggle';
import landing from '../../../components/landing/landing.module.css';
import legal from '../../../components/legal/legal.module.css';
import { fetchBackend } from '../../../lib/backendProxy';

const BACKEND_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001/api';

interface PublicVacancy {
  id: string;
  title: string;
  description: string | null;
  location: string | null;
  modality: string | null;
  salary_min: number | null;
  salary_max: number | null;
  experience_years_min: number | null;
  skills: string[] | null;
  deadline: string | null;
  company: { name: string };
}

const capitalize = (s: string) => s.charAt(0).toLocaleUpperCase('es-CO') + s.slice(1);
const money = (n: number) => `$${n.toLocaleString('es-CO')}`;
const salaryText = (min: number | null, max: number | null) =>
  min && max ? `${money(min)} – ${money(max)}` : min || max ? money((min ?? max)!) : null;

async function loadVacancy(id: string): Promise<PublicVacancy | null> {
  try {
    const res = await fetchBackend(`${BACKEND_URL}/public/vacancies/${encodeURIComponent(id)}`, { cache: 'no-store' });
    if (!res.ok) return null;
    const body = (await res.json()) as { vacancy?: PublicVacancy };
    return body.vacancy ?? null;
  } catch {
    return null;
  }
}

export async function generateMetadata({ params }: { params: { id: string } }): Promise<Metadata> {
  const v = await loadVacancy(params.id);
  return { title: v ? `${v.title} — ${v.company.name} | Kmella` : 'Vacante no disponible | Kmella' };
}

/** Página pública de una vacante: la que se comparte con "Copiar enlace" */
export default async function ApplyPage({ params }: { params: { id: string } }) {
  const v = await loadVacancy(params.id);
  const next = encodeURIComponent(`/candidate/applications?vacante=${params.id}`);

  return (
    <SiteShell>
      <div className={`${landing.page} ${legal.page}`}>
        <header className={legal.top}>
          <Logo height={34} />
          <nav className={legal.topLinks} aria-label="Cuenta">
            <Link href={`/login?next=${next}`}>Iniciar sesión</Link>
            <ThemeToggle />
          </nav>
        </header>

        <main className={legal.main}>
          {!v ? (
            <>
              <h1 className={legal.title}>Esta vacante ya no está disponible</h1>
              <div className={legal.intro}>
                <p>Es posible que la empresa la haya cerrado o pausado. Crea tu perfil y te mostraremos las vacantes activas que más se ajustan a ti.</p>
              </div>
              <div className={landing.ctaRow} style={{ marginTop: 24 }}>
                <Link href="/register/candidate" className={landing.pill}>Crear mi perfil</Link>
              </div>
            </>
          ) : (
            <>
              <p className={legal.kicker}>{v.company.name}</p>
              <h1 className={legal.title}>{v.title}</h1>
              <div className={legal.intro}>
                <p>
                  {[
                    v.location,
                    v.modality ? capitalize(v.modality) : null,
                    salaryText(v.salary_min, v.salary_max),
                    v.experience_years_min ? `${v.experience_years_min} ${v.experience_years_min === 1 ? 'año' : 'años'} de experiencia` : null,
                    v.deadline ? `Cierra el ${new Date(`${v.deadline.slice(0, 10)}T12:00:00`).toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric' })}` : null,
                  ].filter(Boolean).join(' · ')}
                </p>
              </div>

              <div className={landing.ctaRow} style={{ marginTop: 24 }}>
                <Link href="/register/candidate" className={landing.pill}>Crear mi perfil y postularme</Link>
                <Link href={`/login?next=${next}`} className={landing.pillGhost}>Ya tengo cuenta</Link>
              </div>

              <div className={legal.doc} style={{ marginTop: 40 }}>
                {v.description && (
                  <section className={legal.section}>
                    <h2>Descripción</h2>
                    {v.description.split(/\n{2,}/).map((p, i) => <p key={i} style={{ whiteSpace: 'pre-line' }}>{p}</p>)}
                  </section>
                )}
                {v.skills && v.skills.length > 0 && (
                  <section className={legal.section}>
                    <h2>Habilidades que pide</h2>
                    <ul>{v.skills.map((s) => <li key={s}>{s}</li>)}</ul>
                  </section>
                )}
                <section className={legal.section}>
                  <h2>¿Cómo postularme?</h2>
                  <p>
                    Entra con tu cuenta de candidato o crea una gratis. Al entrar verás qué tanto se ajusta tu perfil a esta vacante,
                    qué habilidades te faltan y consejos para adaptar tu hoja de vida antes de enviar la postulación.
                  </p>
                </section>
              </div>
            </>
          )}
        </main>
      </div>
    </SiteShell>
  );
}
