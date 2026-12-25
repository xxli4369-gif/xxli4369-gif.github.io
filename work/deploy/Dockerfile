FROM node:24-bookworm-slim
WORKDIR /app/project-results
COPY project-results/package*.json ./
RUN npm ci --omit=dev --ignore-scripts && mkdir -p /data && chown node:node /data
COPY project-results/ ./
COPY *.mjs /app/
COPY front-renders/ /app/front-renders/
USER node
EXPOSE 8765
CMD ["node","server.mjs"]
