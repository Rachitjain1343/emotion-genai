FROM node:22-bookworm-slim AS web
WORKDIR /build
COPY frontend/package*.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
RUN CI=1 EXPO_NO_TELEMETRY=1 npx expo export --platform web

FROM python:3.13-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /app/backend
COPY backend/requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt && useradd --create-home emotion
COPY backend/ ./
COPY --from=web /build/dist /app/frontend/dist
USER emotion
EXPOSE 3000
CMD ["python", "start_web.py", "--container"]
