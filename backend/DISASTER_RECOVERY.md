# VetChatBot Disaster Recovery Procedures

## Table of Contents
1. [Overview](#overview)
2. [Recovery Objectives](#recovery-objectives)
3. [Backup Strategy](#backup-strategy)
4. [Recovery Scenarios](#recovery-scenarios)
5. [Emergency Procedures](#emergency-procedures)
6. [Data Recovery](#data-recovery)
7. [Service Restoration](#service-restoration)
8. [Testing & Validation](#testing--validation)
9. [Contact Information](#contact-information)

## Overview

This document outlines comprehensive disaster recovery procedures for VetChatBot production environment. It covers various failure scenarios and provides step-by-step recovery instructions to minimize downtime and data loss.

**⚠️ CRITICAL: Keep this document updated and accessible during emergencies**

## Recovery Objectives

- **RTO (Recovery Time Objective)**: 4 hours maximum
- **RPO (Recovery Point Objective)**: 1 hour maximum data loss
- **Availability Target**: 99.9% uptime
- **Data Retention**: 30 days backup retention

## Backup Strategy

### Automated Backups

```bash
# Daily MongoDB backups
0 2 * * * /opt/vetchat/scripts/backup-mongodb.sh

# Hourly incremental backups
0 * * * * /opt/vetchat/scripts/incremental-backup.sh

# Weekly full system backup
0 3 * * 0 /opt/vetchat/scripts/full-system-backup.sh
```

### Backup Components
- **Database**: MongoDB with point-in-time recovery
- **Application Code**: Git repository with tagged releases
- **Configuration**: Environment files, certificates, logs
- **User Data**: File uploads, session data, cache

### Backup Verification
```bash
# Verify backup integrity
/opt/vetchat/scripts/verify-backup.sh

# Test restore procedure
/opt/vetchat/scripts/test-restore.sh
```

## Recovery Scenarios

### 1. Application Service Failure

**Symptoms**: HTTP 5xx errors, service unavailable

**Quick Recovery**:
```bash
# Check service status
docker-compose -f docker-compose.prod.yml ps

# Restart failed service
docker-compose -f docker-compose.prod.yml restart vetchat-backend

# Check logs
docker-compose -f docker-compose.prod.yml logs --tail=50 vetchat-backend
```

**Full Recovery**:
```bash
# Stop all services
docker-compose -f docker-compose.prod.yml down

# Pull latest working image
docker-compose -f docker-compose.prod.yml pull

# Start services
docker-compose -f docker-compose.prod.yml up -d

# Verify health
curl -f http://localhost:5000/api/healthz
```

### 2. Database Failure

**Symptoms**: Database connection errors, data corruption

**Emergency Response**:
```bash
# Stop application to prevent data corruption
docker-compose -f docker-compose.prod.yml stop vetchat-backend

# Check MongoDB status
docker-compose -f docker-compose.prod.yml logs mongodb

# Attempt repair
docker-compose -f docker-compose.prod.yml exec mongodb mongod --repair
```

**Full Database Recovery**:
```bash
# Stop database
docker-compose -f docker-compose.prod.yml stop mongodb

# Backup current state (if possible)
cp -r /var/lib/docker/volumes/mongodb_data /backup/emergency/

# Restore from backup
./scripts/restore-mongodb.sh /backups/latest/mongodb_backup.gz

# Start database
docker-compose -f docker-compose.prod.yml start mongodb

# Verify data integrity
./scripts/verify-database.sh
```

### 3. Complete Server Failure

**Immediate Actions**:
1. **Activate backup server** (if available)
2. **Update DNS** to point to backup
3. **Notify stakeholders**
4. **Begin data recovery**

**Server Recovery Process**:
```bash
# 1. Setup new server environment
./scripts/server-setup.sh

# 2. Restore application code
git clone https://github.com/your-repo/vet-chatbot.git
cd vet-chatbot/backend

# 3. Restore configuration
./scripts/restore-config.sh /backups/config/

# 4. Restore database
./scripts/restore-mongodb.sh /backups/database/latest.gz

# 5. Start services
docker-compose -f docker-compose.prod.yml up -d

# 6. Verify recovery
./scripts/comprehensive-test.js
```

### 4. Data Corruption

**Detection**:
```bash
# Check data integrity
./scripts/check-data-integrity.sh

# Validate user accounts
./scripts/validate-users.sh

# Check for orphaned records
./scripts/cleanup-orphaned-data.sh
```

**Recovery**:
```bash
# Stop write operations
docker-compose -f docker-compose.prod.yml stop vetchat-backend

# Identify corruption extent
./scripts/analyze-corruption.sh

# Restore from clean backup
./scripts/restore-to-point-in-time.sh "2024-01-15 14:30:00"

# Validate restored data
./scripts/validate-restored-data.sh
```

## Emergency Procedures

### Immediate Response Checklist

1. **Assess Impact**
   - [ ] Identify affected systems
   - [ ] Determine severity level
   - [ ] Estimate user impact

2. **Communication**
   - [ ] Alert team members
   - [ ] Update status page
   - [ ] Notify stakeholders

3. **Initial Response**
   - [ ] Stop data loss (if possible)
   - [ ] Activate monitoring
   - [ ] Begin diagnosis

4. **Recovery Actions**
   - [ ] Execute recovery plan
   - [ ] Monitor progress
   - [ ] Validate restoration

### Escalation Matrix

| Severity | Response Time | Escalation |
|----------|--------------|------------|
| P1 - Critical | 15 minutes | CTO, DevOps Team |
| P2 - High | 1 hour | DevOps Lead |
| P3 - Medium | 4 hours | On-call Engineer |
| P4 - Low | Next business day | Team Lead |

## Data Recovery

### MongoDB Recovery

```bash
# Point-in-time recovery
./scripts/mongodb-pitr.sh --target-time "2024-01-15T14:30:00Z"

# Partial collection recovery
./scripts/restore-collection.sh users backup_20240115.gz

# Index rebuilding
./scripts/rebuild-indexes.sh
```

### Redis Recovery

```bash
# Restore Redis data
docker-compose -f docker-compose.prod.yml exec redis redis-cli BGREWRITEAOF
./scripts/restore-redis.sh /backups/redis/dump.rdb
```

### File System Recovery

```bash
# Restore uploads
rsync -av /backups/uploads/ /opt/vetchat/uploads/

# Restore logs (if needed)
rsync -av /backups/logs/ /opt/vetchat/logs/
```

## Service Restoration

### Step-by-Step Restoration

1. **Infrastructure Layer**
```bash
# Start core services
docker-compose -f docker-compose.prod.yml up -d mongodb redis

# Verify connectivity
./scripts/test-connectivity.sh
```

2. **Application Layer**
```bash
# Start application
docker-compose -f docker-compose.prod.yml up -d vetchat-backend

# Health check
curl -f http://localhost:5000/api/healthz
```

3. **Proxy & SSL Layer**
```bash
# Start Traefik
docker-compose -f docker-compose.prod.yml up -d traefik

# Test HTTPS
curl -f https://yourdomain.com/api/healthz
```

4. **Monitoring Layer**
```bash
# Start monitoring
docker-compose -f docker-compose.prod.yml up -d prometheus grafana loki promtail

# Verify metrics collection
./scripts/verify-monitoring.sh
```

### Validation Checklist

- [ ] **Database**: All collections accessible
- [ ] **Authentication**: User login working
- [ ] **API**: All endpoints responding
- [ ] **File Uploads**: Upload/download working
- [ ] **Chat**: AI chat functionality working
- [ ] **Monitoring**: Metrics collecting
- [ ] **SSL**: HTTPS certificates valid
- [ ] **Backups**: Backup jobs running

## Testing & Validation

### Recovery Testing Schedule

| Test Type | Frequency | Description |
|-----------|-----------|-------------|
| Backup Verification | Daily | Automated backup integrity check |
| Partial Recovery | Weekly | Test individual component recovery |
| Full Recovery | Monthly | Complete disaster recovery drill |
| Failover Test | Quarterly | Test backup server activation |

### Test Scripts

```bash
# Run disaster recovery test
./scripts/dr-test.sh --scenario complete-failure

# Validate backup integrity
./scripts/validate-backups.sh --date yesterday

# Test monitoring alerts
./scripts/test-alerts.sh
```

### Performance Validation

```bash
# Load testing after recovery
./scripts/load-test.sh --duration 300 --users 100

# Database performance test
./scripts/db-performance-test.sh

# API response time test
./scripts/api-test.sh --endpoints critical
```

## Contact Information

### Emergency Contacts

| Role | Name | Phone | Email | Availability |
|------|------|-------|--------|--------------|
| DevOps Lead | [Name] | +1-xxx-xxx-xxxx | [email] | 24/7 |
| CTO | [Name] | +1-xxx-xxx-xxxx | [email] | On-call |
| Database Admin | [Name] | +1-xxx-xxx-xxxx | [email] | Business hours |
| System Admin | [Name] | +1-xxx-xxx-xxxx | [email] | 24/7 |

### Vendor Contacts

| Service | Support Contact | SLA |
|---------|----------------|-----|
| Cloud Provider | support@provider.com | 1 hour response |
| Database Support | mongodb-support@company.com | 4 hour response |
| SSL Provider | support@letsencrypt.org | Community |

### External Resources

- **Status Page**: https://status.yourdomain.com
- **Documentation**: https://docs.yourdomain.com/disaster-recovery
- **Monitoring**: https://grafana.yourdomain.com
- **Chat Support**: #emergency-response (Slack)

---

## Appendices

### A. Recovery Scripts Reference

| Script | Purpose | Usage |
|--------|---------|-------|
| `backup-mongodb.sh` | Database backup | `./backup-mongodb.sh` |
| `restore-mongodb.sh` | Database restore | `./restore-mongodb.sh <backup-file>` |
| `deploy.sh` | Application deployment | `./deploy.sh` |
| `health-check.sh` | System health check | `./health-check.sh` |
| `comprehensive-test.js` | Full system test | `node comprehensive-test.js` |

### B. Configuration Files

- `/opt/vetchat/.env.prod` - Production environment
- `/opt/vetchat/docker-compose.prod.yml` - Docker services
- `/opt/vetchat/config/` - Service configurations
- `/opt/vetchat/monitoring/` - Monitoring configs

### C. Log Locations

- **Application**: `/opt/vetchat/logs/app.log`
- **Access**: `/opt/vetchat/logs/access.log`
- **Error**: `/opt/vetchat/logs/error.log`
- **Database**: `/var/log/mongodb/mongod.log`
- **System**: `/var/log/syslog`

---

**Document Version**: 1.0
**Last Updated**: $(date)
**Next Review**: $(date -d '+3 months')
**Classification**: CONFIDENTIAL