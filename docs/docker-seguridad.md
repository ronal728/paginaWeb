# Contenerización y seguridad

## Alcance

Docker ofrece un entorno local portable, separado de la producción en Vercel. No se despliega un servidor público ni se publica una imagen en un registro. El frontend estático se conserva; Node.js solo se usa para reconstruir el informe durante la compilación.

## Uso local

Desde la raíz del repositorio, con Docker Engine o Docker Desktop y Compose v2:

```bash
docker compose up -d --build --wait
docker compose ps
```

Abrir http://127.0.0.1:8080/#ciberseguridad. Para detener el entorno: `docker compose down`.

## Controles

- NGINX sin root (UID/GID 101), puerto 8080 y publicación limitada a loopback.
- Sistema raíz de solo lectura, tmpfs limitado, sin capacidades Linux y sin escalada de privilegios.
- Límites de CPU, memoria y procesos; comprobación de salud.
- Imagen final sin Node.js, dependencias de desarrollo ni fragmentos del informe.
- Cabeceras HTTP equivalentes a la configuración de Vercel.
- Validación SHA-256 del PDF en compilación y por HTTP.
- Trivy: revisión automática de vulnerabilidades altas y críticas, incluidas las que no tienen corrección. Los hallazgos hacen fallar la tarea; no se ignoran automáticamente.

NGINX y Trivy tienen referencias inmutables por digest. La etapa de Node.js usa una versión específica por etiqueta; actualizar los componentes requiere revisar y probar los cambios. El análisis es puntual y no garantiza ausencia de vulnerabilidades futuras.

El entorno local usa HTTP únicamente en loopback. No reemplaza TLS, WAF ni controles de acceso de Vercel. Para publicar servicios fuera del equipo se requiere diseñar HTTPS, autenticación, monitorización y protección de datos.

## Evolución

La siguiente etapa será definir requisitos del negocio y un CRUD con API, autorización, persistencia, validación y copias de seguridad. Kubernetes queda como laboratorio posterior, no como requisito para la web estática.
