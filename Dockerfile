FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PAPERDESK_STORAGE=/data

WORKDIR /app
COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt \
    && useradd --create-home --uid 10001 paperdesk \
    && mkdir /data \
    && chown paperdesk:paperdesk /data
COPY app ./app
COPY frontend ./frontend
USER paperdesk
EXPOSE 8092
CMD ["python", "-m", "uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8092", "--no-proxy-headers"]
