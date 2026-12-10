# Serviço de mídias do Eagles (src/midias/): limpa imagens e prepara as fotos
# e os vídeos dos eventos. No compose roda sem internet, sem acesso ao banco,
# sem privilégios e com o disco só leitura fora de /dados e /tmp.

FROM node:22-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY src/midias ./src/midias
COPY src/lib/shared ./src/lib/shared
# Um arquivo só; o sharp fica de fora (vai instalado na imagem final).
RUN npx esbuild src/midias/principal.ts --bundle --platform=node --format=esm \
		--target=node22 --packages=external --outfile=midias.mjs \
	&& node -p "require('./package-lock.json').packages['node_modules/sharp'].version" > versao-sharp

FROM node:22-alpine
RUN apk add --no-cache ffmpeg
WORKDIR /app
COPY --from=builder /app/versao-sharp /tmp/versao-sharp
# Só o sharp, na versão do package-lock.json (o resto do app não entra aqui).
RUN npm install --omit=dev --no-save --no-package-lock "sharp@$(cat /tmp/versao-sharp)" \
	&& rm /tmp/versao-sharp \
	&& npm cache clean --force
COPY --from=builder /app/midias.mjs ./midias.mjs

# Usuário sem privilégio; /dados é o volume (quarentena/ e acervo/).
RUN addgroup -S midias && adduser -S midias -G midias \
	&& mkdir -p /dados && chown midias:midias /dados
USER midias

ENV NODE_ENV=production
ENV MIDIAS_RAIZ=/dados
ENV PORT=4000
EXPOSE 4000
CMD ["node", "midias.mjs"]
