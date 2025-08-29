# 🚀 **GUIA COMPLETO DE DEPLOY PARA PRODUÇÃO**

## 📋 **ÍNDICE**
1. [Pré-requisitos](#pré-requisitos)
2. [Configuração Inicial](#configuração-inicial)  
3. [Deploy Automatizado](#deploy-automatizado)
4. [Monitoramento](#monitoramento)
5. [Backup e Recuperação](#backup-e-recuperação)
6. [SSL/HTTPS](#sslhttps)
7. [Troubleshooting](#troubleshooting)
8. [Manutenção](#manutenção)
9. [Melhorias Implementadas](#melhorias-implementadas)

---

## 🛠️ **PRÉ-REQUISITOS**

### **Servidor de Produção**
```bash
# Especificações mínimas recomendadas
CPU: 4 cores (8 vCPUs recomendado)
RAM: 8GB (16GB recomendado) 
Storage: 100GB SSD (500GB recomendado)
Network: 1Gbps
OS: Ubuntu 22.04 LTS / CentOS 8 / Amazon Linux 2
```

### **Software Necessário**
```bash
# Docker e Docker Compose
curl -fsSL https://get.docker.com -o get-docker.sh
sudo sh get-docker.sh
sudo curl -L "https://github.com/docker/compose/releases/latest/download/docker-compose-$(uname -s)-$(uname -m)" -o /usr/local/bin/docker-compose
sudo chmod +x /usr/local/bin/docker-compose

# Git
sudo apt update && sudo apt install -y git

# Node.js (para scripts locais)
curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -
sudo apt-get install -y nodejs

# AWS CLI (para backups S3)
curl "https://awscli.amazonaws.com/awscli-exe-linux-x86_64.zip" -o "awscliv2.zip"
unzip awscliv2.zip && sudo ./aws/install

# Nginx (reverse proxy opcional)
sudo apt install -y nginx
```

### **Domínio e DNS**
```bash
# Configure os seguintes registros DNS:
A    yourdomain.com        -> IP_DO_SERVIDOR
A    api.yourdomain.com    -> IP_DO_SERVIDOR  
A    grafana.yourdomain.com -> IP_DO_SERVIDOR
A    traefik.yourdomain.com -> IP_DO_SERVIDOR

# Certificado SSL será gerado automaticamente via Let's Encrypt
```

---

## ⚙️ **CONFIGURAÇÃO INICIAL**

### **1. Setup do Servidor**
```bash
# Clone o repositório
git clone https://github.com/your-org/vet-chatbot.git
cd vet-chatbot/backend

# Criar diretório de produção
sudo mkdir -p /opt/vetchat
sudo chown $USER:$USER /opt/vetchat
cp -r . /opt/vetchat/
cd /opt/vetchat
```

### **2. Configuração de Ambiente**
```bash
# Copiar template de produção
cp .env.prod.example .env.prod

# Gerar secrets seguros
export SESSION_SECRET=$(openssl rand -hex 32)
export REDIS_PASSWORD=$(openssl rand -hex 16)
export MONGO_ADMIN_PASS=$(openssl rand -hex 16)
export MONGO_USER_PASS=$(openssl rand -hex 16)
export GRAFANA_PASSWORD=$(openssl rand -hex 12)
export BACKUP_ENCRYPTION_KEY=$(openssl rand -hex 32)

# Editar .env.prod com suas configurações
nano .env.prod
```

### **3. Configuração do .env.prod**
```bash
# === CRÍTICO: Configure estes valores ===
NODE_ENV=production
DOMAIN=yourdomain.com
BACKEND_DOMAIN=api.yourdomain.com
SSL_EMAIL=admin@yourdomain.com

# Secrets gerados acima
SESSION_SECRET=your-64-char-session-secret
REDIS_PASSWORD=your-redis-password
MONGO_ROOT_PASSWORD=your-mongo-admin-password
MONGO_PASSWORD=your-mongo-user-password
GRAFANA_PASSWORD=your-grafana-password
BACKUP_ENCRYPTION_KEY=your-backup-encryption-key

# CORS (apenas domínios de produção)
CORS_ORIGINS=https://yourdomain.com,https://www.yourdomain.com

# MongoDB URI completa
MONGO_URI=mongodb://vetchat_user:your-mongo-user-password@mongodb:27017/vetchat?authSource=vetchat

# Redis com password
REDIS_URL=redis://:your-redis-password@redis:6379

# Rate limiting (mais restritivo em prod)
RATE_LIMIT_WINDOW=900000
RATE_LIMIT_MAX=50

# Backup S3 (opcional)
BACKUP_S3_BUCKET=your-backup-bucket
AWS_ACCESS_KEY_ID=your-aws-key
AWS_SECRET_ACCESS_KEY=your-aws-secret
AWS_REGION=us-east-1
```

### **4. Configuração SSL/HTTPS**
```bash
# Criar configuração Traefik
mkdir -p config
cat > config/traefik.yml << EOF
api:
  dashboard: true
  debug: true

entryPoints:
  web:
    address: ":80"
    http:
      redirections:
        entryPoint:
          to: websecure
          scheme: https
  websecure:
    address: ":443"

certificatesResolvers:
  letsencrypt:
    acme:
      email: $SSL_EMAIL
      storage: /letsencrypt/acme.json
      httpChallenge:
        entryPoint: web

providers:
  docker:
    exposedByDefault: false
  file:
    filename: /etc/traefik/dynamic.yml
EOF

# Configuração dinâmica
cat > config/dynamic.yml << EOF
http:
  middlewares:
    security-headers:
      headers:
        accessControlAllowMethods:
          - GET
          - POST
          - PUT
          - DELETE
        accessControlAllowOriginList:
          - "https://$DOMAIN"
        accessControlMaxAge: 100
        addVaryHeader: true
        customRequestHeaders:
          X-Forwarded-Proto: "https"
        customResponseHeaders:
          X-Robots-Tag: "none,noarchive,nosnippet,notranslate,noimageindex"
        sslProxyHeaders:
          X-Forwarded-Proto: "https"
EOF

# Testar configuração Traefik
docker-compose -f docker-compose.prod.yml up -d traefik
sleep 10
curl -f http://localhost:80/api/docs
```

---

## 🚀 **DEPLOY AUTOMATIZADO**

### **1. Deploy Manual (Primeira Vez)**
```bash
cd /opt/vetchat

# Validar configuração
node scripts/validate-fixes.js

# Executar setup inicial
node scripts/setup.js

# Primeira inicialização
docker-compose -f docker-compose.prod.yml up -d

# Aguardar inicialização (2-3 minutos)
sleep 180

# Verificar status
curl -f https://api.yourdomain.com/api/healthz
curl -f https://api.yourdomain.com/api/readyz

# Executar script de migração de índices
docker-compose -f docker-compose.prod.yml exec vetchat-backend \
  node scripts/fix-email-index.js
```

### **2. Deploy Automatizado (Atualizações)**
```bash
# Usar script de deploy
chmod +x scripts/deploy.sh
./scripts/deploy.sh

# Ou deploy via CI/CD (recomendado)
# O GitHub Actions fará deploy automaticamente ao fazer push para main
```

### **3. Verificação Pós-Deploy**
```bash
# Health checks
curl -f https://api.yourdomain.com/api/healthz
curl -f https://api.yourdomain.com/api/readyz
curl -f https://api.yourdomain.com/api/metrics

# Test endpoints críticos
curl -X POST https://api.yourdomain.com/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"name":"Test","email":"test@test.com","password":"Test123!"}'

# Verificar logs
docker-compose -f docker-compose.prod.yml logs -f --tail=50 vetchat-backend
```

---

## 📊 **MONITORAMENTO**

### **1. Acessar Dashboards**
```bash
# Grafana (principal dashboard)
https://grafana.yourdomain.com
User: admin
Pass: (GRAFANA_PASSWORD do .env.prod)

# Traefik (load balancer status)
https://traefik.yourdomain.com
User: admin  
Pass: (configurado no dashboard)

# Prometheus (métricas raw)
http://your-server-ip:9090
```

### **2. Métricas Importantes**
```bash
# Application metrics
app_ready                    # 0=down, 1=ready
dep_mongo_status            # -1=down, 0=unknown, 1=up  
dep_redis_status            # -1=down, 0=unknown, 1=up
http_requests_total         # Total requests
http_request_duration_seconds # Response time

# System metrics
node_memory_MemAvailable_bytes  # Available RAM
node_cpu_seconds_total          # CPU usage
node_filesystem_avail_bytes     # Disk space

# Business metrics
rate(http_requests_total{endpoint="/api/auth/login"}[5m])  # Login rate
rate(http_requests_total{endpoint="/api/chat/complete"}[5m]) # Chat usage
```

### **3. Alertas Configurados**
```bash
# Críticos (Slack + Email)
- Backend Down (30s)
- Database Down (30s) 
- High Error Rate (>10% por 1min)
- High Memory Usage (>90% por 2min)

# Warnings (Slack)
- High Latency (>1s por 2min)
- High Authentication Failures (>5/s)
- Rate Limiting Hit (>1/s)
```

---

## 💾 **BACKUP E RECUPERAÇÃO**

### **1. Backup Automático**
```bash
# Backup é executado diariamente às 02:00 UTC
# Configurado via cron no container backup

# Verificar último backup
ls -la backups/
cat backups/backup-report-$(date +%Y%m%d).log

# Backup manual
docker-compose -f docker-compose.prod.yml exec vetchat-backend \
  node scripts/backup-mongodb.sh
```

### **2. Teste de Restore**
```bash
# Listar backups disponíveis
docker-compose -f docker-compose.prod.yml exec vetchat-backend \
  find /backups -name "*.tar.gz*" -type f

# Restore de backup (CUIDADO!)
docker-compose -f docker-compose.prod.yml exec vetchat-backend \
  bash /scripts/restore-mongodb.sh --local --force backup_file.tar.gz
```

### **3. Disaster Recovery**
```bash
# Em caso de perda total do servidor
# 1. Provisionar novo servidor
# 2. Instalar dependências (Docker, etc)
# 3. Restaurar código do Git
# 4. Configurar .env.prod
# 5. Restaurar backup do S3
aws s3 sync s3://your-backup-bucket/mongodb-backups/latest/ ./backups/

# 6. Executar restore
docker-compose -f docker-compose.prod.yml up -d mongodb
sleep 30
docker-compose -f docker-compose.prod.yml run --rm vetchat-backend \
  bash /scripts/restore-mongodb.sh --local backup_file.tar.gz

# 7. Iniciar aplicação completa
docker-compose -f docker-compose.prod.yml up -d
```

---

## 🔒 **SSL/HTTPS**

### **1. Certificados Automáticos**
```bash
# Let's Encrypt via Traefik (automático)
# Certificados são renovados automaticamente

# Verificar certificados
docker-compose -f docker-compose.prod.yml logs traefik | grep acme

# Forçar renovação (se necessário)
docker-compose -f docker-compose.prod.yml restart traefik
```

### **2. Configuração HTTPS**
```bash
# Todas as conexões HTTP são redirecionadas para HTTPS
# Headers de segurança são adicionados automaticamente:

Strict-Transport-Security: max-age=31536000; includeSubDomains
X-Content-Type-Options: nosniff
X-Frame-Options: DENY
X-XSS-Protection: 1; mode=block
```

### **3. Teste SSL**
```bash
# Verificar configuração SSL
curl -I https://api.yourdomain.com/api/healthz

# Teste de segurança SSL (externo)
# https://www.ssllabs.com/ssltest/analyze.html?d=api.yourdomain.com
# Meta: A+ rating
```

---

## 🔧 **TROUBLESHOOTING**

### **1. Problemas Comuns**

#### **Backend Não Inicia**
```bash
# Verificar logs
docker-compose -f docker-compose.prod.yml logs vetchat-backend

# Causas comuns:
# - SESSION_SECRET não configurado
# - MongoDB/Redis inacessível  
# - Porta já em uso

# Soluções:
# Verificar .env.prod
cat .env.prod | grep SESSION_SECRET

# Testar conexões
docker-compose -f docker-compose.prod.yml exec vetchat-backend \
  node -e "console.log('MongoDB:', process.env.MONGO_URI)"

# Reiniciar serviços
docker-compose -f docker-compose.prod.yml restart
```

#### **SSL Certificado Falha**
```bash
# Verificar configuração DNS
dig api.yourdomain.com +short  # Deve retornar IP do servidor

# Verificar logs Traefik
docker-compose -f docker-compose.prod.yml logs traefik | grep acme

# Limpar certificados corrompidos
docker-compose -f docker-compose.prod.yml down
sudo rm -rf traefik_certs/*
docker-compose -f docker-compose.prod.yml up -d
```

#### **Banco de Dados Inacessível**
```bash
# Verificar status MongoDB
docker-compose -f docker-compose.prod.yml exec mongodb \
  mongosh --eval "db.adminCommand('ping')"

# Verificar credenciais
docker-compose -f docker-compose.prod.yml logs mongodb

# Recriar usuário (se necessário)
docker-compose -f docker-compose.prod.yml exec mongodb \
  mongosh admin --eval "
    db.createUser({
      user: 'vetchat_user',
      pwd: '$MONGO_PASSWORD',
      roles: [{role: 'readWrite', db: 'vetchat'}]
    })
  "
```

### **2. Logs e Diagnósticos**
```bash
# Logs da aplicação
docker-compose -f docker-compose.prod.yml logs -f vetchat-backend

# Logs do sistema
journalctl -u docker

# Uso de recursos
docker stats

# Status dos containers
docker-compose -f docker-compose.prod.yml ps

# Verificar rede
docker network inspect vetchat_vetchat-network
```

### **3. Performance Issues**
```bash
# Verificar métricas
curl https://api.yourdomain.com/api/metrics

# Top processos
docker-compose -f docker-compose.prod.yml exec vetchat-backend top

# Conexões ativas
docker-compose -f docker-compose.prod.yml exec mongodb \
  mongosh --eval "db.serverStatus().connections"

docker-compose -f docker-compose.prod.yml exec redis \
  redis-cli info clients
```

---

## 🔄 **MANUTENÇÃO**

### **1. Manutenção Regular**
```bash
# Semanal
- Verificar logs de erro
- Verificar uso de disco
- Testar backups
- Verificar SSL certificates

# Mensal  
- Atualizar dependências (npm audit)
- Limpar logs antigos
- Verificar métricas de performance
- Executar testes de carga

# Trimestral
- Atualizar imagens Docker
- Revisar configurações de segurança
- Disaster recovery test
- Auditoria de acesso
```

### **2. Scripts de Manutenção**
```bash
# Limpeza de logs
docker system prune -a -f
docker volume prune -f

# Atualização segura
./scripts/deploy.sh

# Backup manual antes de manutenção
docker-compose -f docker-compose.prod.yml exec vetchat-backend \
  node scripts/backup-mongodb.sh

# Verificação de integridade
node scripts/validate-fixes.js
node scripts/quick-validation.js
```

### **3. Monitoramento de Segurança**
```bash
# Scans regulares (automatizado via CI/CD)
npm audit
docker scan $(docker images --format "{{.Repository}}:{{.Tag}}")

# Verificar tentativas de login suspeitas
docker-compose -f docker-compose.prod.yml logs vetchat-backend | \
  grep "UNAUTHENTICATED\|401"

# Verificar rate limiting ativado
docker-compose -f docker-compose.prod.yml logs vetchat-backend | \
  grep "429"
```

---

## 📞 **SUPORTE E CONTATOS**

### **Escalação de Incidentes**
```bash
# Severidade 1 (Sistema Down)
1. Verificar health endpoints
2. Executar rollback se necessário: ./scripts/deploy.sh rollback  
3. Notificar equipe via Slack
4. Investigar causa raiz

# Severidade 2 (Performance/Funcionalidade)
1. Verificar métricas no Grafana
2. Analisar logs
3. Aplicar hotfix se necessário
4. Agendar correção permanente

# Severidade 3 (Não crítico)
1. Documentar issue
2. Incluir no próximo release
```

### **Recursos Importantes**
- **Documentação:** Este arquivo
- **Monitoramento:** https://grafana.yourdomain.com  
- **Logs:** `docker-compose logs -f`
- **Métricas:** https://api.yourdomain.com/api/metrics
- **Backup:** S3 Bucket configurado
- **CI/CD:** GitHub Actions

---

## ✅ **CHECKLIST FINAL DE PRODUÇÃO**

### **Pré-Deploy**
- [ ] Servidor com recursos adequados
- [ ] DNS configurado corretamente
- [ ] .env.prod com secrets seguros  
- [ ] Testes passando (CI/CD)
- [ ] Backup configurado

### **Deploy**
- [ ] SSL certificado ativo
- [ ] Health checks respondendo
- [ ] Métricas sendo coletadas
- [ ] Logs sendo agregados
- [ ] Alertas configurados

### **Pós-Deploy** 
- [ ] Teste de funcionalidades críticas
- [ ] Verificação de performance
- [ ] Backup teste executado
- [ ] Monitoring dashboard ativo
- [ ] Documentação atualizada

---

**🎉 Parabéns! Seu VetChatBot está em produção de forma segura e monitorada!**

## 🆕 **MELHORIAS IMPLEMENTADAS**

### **Segurança**
- Redação de informações sensíveis nos logs.
- Validação centralizada de variáveis de ambiente críticas.

### **Performance**
- Cache adicionado ao endpoint `/healthz`.

### **Organização**
- Arquivos de configuração movidos para `config/`.
- Scripts reorganizados em subpastas (`backup/`, `tests/`).

### **Exemplo de Uso do Endpoint `/healthz`**
```bash
curl -X GET https://api.seudominio.com/api/healthz
```
Resposta esperada:
```json
{
  "status": "healthy",
  "timestamp": "2025-08-27T12:00:00Z",
  "uptime": 3600,
  "environment": "production",
  "version": "2.1.0",
  "checks": { "api": "ok" },
  "requestId": "abc123"
}
```