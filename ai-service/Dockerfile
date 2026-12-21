FROM python:3.12-alpine

WORKDIR /app

COPY requirements.txt .
# The service never installs anything, so the installers do not stay in the image.
RUN apk upgrade --no-cache \
    && pip install --no-cache-dir --only-binary :all: -r requirements.txt \
    && pip uninstall -y --root-user-action=ignore setuptools wheel pip \
    && rm -rf /usr/local/lib/python3.12/ensurepip

COPY app ./app

RUN adduser -D appuser && chown -R appuser:appuser /app
USER appuser

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/health')"

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
