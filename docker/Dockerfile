# Etapa de compilación: reconstruir y verificar el informe, sin instalar dependencias.
FROM node:24.23.0-alpine3.24@sha256:da569d43a16b0fb87cfd57abdbf55e8bf7175a19683ebca4328bbddb68061a4c AS build
WORKDIR /app
COPY public/ public/
COPY scripts/assemble-cybershield-report.cjs scripts/assemble-certificates.cjs scripts/
COPY report-source/certificates/ report-source/certificates/
COPY report-source/cybershield/ report-source/cybershield/
RUN apk add --no-cache unzip \
    && node scripts/assemble-cybershield-report.cjs \
    && node scripts/assemble-certificates.cjs

# Etapa final: únicamente NGINX y el contenido estático del sitio.
FROM ghcr.io/nginx/nginx-unprivileged:1.30.8-alpine-slim@sha256:bb9e3d088ffe714630d4b7bc8f76dd27dd905b24c4436819069555db5fd81e00
# Actualizar paquetes afectados por los hallazgos de Trivy durante la compilación.
USER root
RUN apk upgrade --no-cache busybox busybox-binsh ssl_client libcrypto3 libssl3 \
    && apk info -e busybox busybox-binsh ssl_client libcrypto3 libssl3
COPY docker/nginx.conf /etc/nginx/nginx.conf
COPY --from=build /app/public/ /srv/portafolio/
USER 101:101
EXPOSE 8080
HEALTHCHECK --interval=15s --timeout=3s --start-period=5s --retries=3 CMD wget -q -O /dev/null http://127.0.0.1:8080/healthz || exit 1
ENTRYPOINT ["nginx"]
CMD ["-g", "daemon off;"]
