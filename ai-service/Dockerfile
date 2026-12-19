FROM python:3.12-alpine

WORKDIR /app

RUN apk upgrade --no-cache \
    && apk add --no-cache libxml2-dev libxslt-dev gcc musl-dev \
    && pip install --no-cache-dir --upgrade pip "setuptools>=78.1.1"

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt \
    && apk del gcc musl-dev

COPY app ./app

RUN adduser -D appuser && chown -R appuser:appuser /app
USER appuser

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/health')"

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
