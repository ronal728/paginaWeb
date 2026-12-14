# Ronal Estudio

Portafolio de Ronal Esteban Figueroa Mora, ingeniero de sistemas de Pasto, Colombia.

El sitio muestra proyectos de ciberseguridad, plataformas web y comunicación digital. Las fotografías son ilustraciones generadas para este portafolio.

## Desarrollo local

Desde la raíz del repositorio, ejecuta `python3 -m http.server 8000 --directory public` y abre <http://localhost:8000>.

El código del sitio está en `public/`. Las fichas de proyectos y el enlace de la lista de Spotify se editan en `public/index.html`. La lista se carga cuando el visitante abre Música.

## Vercel

Importa el repositorio con `main` como rama de producción y la raíz del repositorio como directorio del proyecto. La configuración en `vercel.json` sirve `public/` sin instalar dependencias de producción; el paso de compilación únicamente reconstruye y verifica el PDF de CyberShield. El reproductor integrado usa el dominio oficial de Spotify.

## Mantenimiento del código

Los archivos HTML, CSS y JavaScript se mantienen separados. Se utiliza indentación de dos espacios y comentarios en español para identificar las responsabilidades del código. Las herramientas de desarrollo no se incluyen en los archivos que sirve Vercel.

```bash
npm ci --ignore-scripts
npm run format:all
npm run format:all:check
npm run check
```

Consulta [el estándar de código del repositorio](AGENTS.md) para la indentación, los comentarios en español y las reglas de revisión. Los comandos `npm run format:all` y `npm run format:all:check` cubren los archivos propios HTML, CSS, JavaScript, TypeScript, JSON y YAML configurados. La validación integral de formato se ejecuta en GitHub Actions. Revisa Python y Docker con sus convenciones específicas. Usa una rama de revisión antes de publicar.

Prettier normaliza la presentación del código y ESLint comprueba errores estáticos de JavaScript. Estas revisiones no sustituyen las pruebas funcionales ni las auditorías de seguridad. El PDF de CyberShield se reconstruye mediante el script de compilación y se verifica por SHA-256.

## Docker (desarrollo local)

```bash
docker compose up -d --build --wait
```

Abrir <http://127.0.0.1:8080>. Para detenerlo: `docker compose down`. Consulta [contenerización y seguridad](docs/docker-seguridad.md) para conocer los controles y las pruebas. Vercel conserva su despliegue independiente.
