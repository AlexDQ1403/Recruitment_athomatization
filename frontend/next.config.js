/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Imagen de Docker: servidor mínimo (frontend/Dockerfile). En local y Render, el modo normal
  output: process.env.NEXT_OUTPUT === 'standalone' ? 'standalone' : undefined,
  // gzip de las respuestas (activo por defecto; explícito para que no se pierda)
  compress: true,
  async headers() {
    return [
      {
        // El logo cambia muy poco: un día en caché y revalidación en segundo plano
        source: '/brand/:file*',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=86400, stale-while-revalidate=604800' }],
      },
    ];
  },
};

module.exports = nextConfig;
