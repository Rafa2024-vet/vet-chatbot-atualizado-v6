#!/bin/bash

# VetChatBot MongoDB Backup Script
# This script creates automated backups of MongoDB with rotation and cloud storage

set -euo pipefail

# Configuration
MONGO_HOST=${MONGO_HOST:-"mongodb"}
MONGO_PORT=${MONGO_PORT:-27017}
MONGO_USER=${MONGO_USER:-"vetchat_user"}
MONGO_PASS=${MONGO_PASS:-""}
MONGO_DB=${MONGO_DB:-"vetchat"}
BACKUP_DIR=${BACKUP_DIR:-"/backups"}
RETENTION_DAYS=${BACKUP_RETENTION_DAYS:-30}
S3_BUCKET=${BACKUP_S3_BUCKET:-""}
COMPRESS=${COMPRESS:-true}
ENCRYPT=${ENCRYPT:-false}
ENCRYPTION_KEY=${ENCRYPTION_KEY:-""}

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

log() {
    echo -e "${BLUE}[$(date +'%Y-%m-%d %H:%M:%S')]${NC} $1"
}

error() {
    echo -e "${RED}[ERROR]${NC} $1" >&2
    exit 1
}

success() {
    echo -e "${GREEN}[SUCCESS]${NC} $1"
}

warning() {
    echo -e "${YELLOW}[WARNING]${NC} $1"
}

# Check dependencies
check_dependencies() {
    log "Checking dependencies..."
    
    if ! command -v mongodump &> /dev/null; then
        error "mongodump not found. Please install MongoDB tools."
    fi
    
    if [[ "$COMPRESS" == "true" ]] && ! command -v gzip &> /dev/null; then
        error "gzip not found but compression is enabled."
    fi
    
    if [[ -n "$S3_BUCKET" ]] && ! command -v aws &> /dev/null; then
        error "aws cli not found but S3 backup is configured."
    fi
    
    if [[ "$ENCRYPT" == "true" ]] && ! command -v openssl &> /dev/null; then
        error "openssl not found but encryption is enabled."
    fi
    
    success "All dependencies are available"
}

# Create backup directory
ensure_backup_dir() {
    if [[ ! -d "$BACKUP_DIR" ]]; then
        log "Creating backup directory: $BACKUP_DIR"
        mkdir -p "$BACKUP_DIR" || error "Failed to create backup directory"
    fi
}

# Generate backup filename
generate_backup_name() {
    local timestamp=$(date +"%Y%m%d_%H%M%S")
    local hostname=$(hostname -s)
    echo "${MONGO_DB}_${hostname}_${timestamp}"
}

# Create MongoDB backup
create_backup() {
    local backup_name=$1
    local backup_path="${BACKUP_DIR}/${backup_name}"
    
    log "Creating MongoDB backup: $backup_name"
    
    # Build mongodump command
    local mongodump_cmd="mongodump"
    mongodump_cmd+=" --host ${MONGO_HOST}:${MONGO_PORT}"
    mongodump_cmd+=" --db ${MONGO_DB}"
    mongodump_cmd+=" --out ${backup_path}"
    
    if [[ -n "$MONGO_USER" ]]; then
        mongodump_cmd+=" --username ${MONGO_USER}"
        if [[ -n "$MONGO_PASS" ]]; then
            mongodump_cmd+=" --password ${MONGO_PASS}"
        fi
    fi
    
    # Execute backup
    if eval "$mongodump_cmd"; then
        success "MongoDB dump created successfully"
    else
        error "Failed to create MongoDB dump"
    fi
    
    # Get backup size
    local backup_size=$(du -sh "$backup_path" | cut -f1)
    log "Backup size: $backup_size"
}

# Compress backup
compress_backup() {
    local backup_name=$1
    local backup_path="${BACKUP_DIR}/${backup_name}"
    
    if [[ "$COMPRESS" == "true" ]]; then
        log "Compressing backup..."
        
        cd "$BACKUP_DIR"
        tar -czf "${backup_name}.tar.gz" "$backup_name" || error "Failed to compress backup"
        rm -rf "$backup_name"
        
        local compressed_size=$(du -sh "${backup_name}.tar.gz" | cut -f1)
        success "Backup compressed to ${compressed_size}"
        
        echo "${backup_name}.tar.gz"
    else
        echo "$backup_name"
    fi
}

# Encrypt backup
encrypt_backup() {
    local backup_file=$1
    
    if [[ "$ENCRYPT" == "true" ]]; then
        if [[ -z "$ENCRYPTION_KEY" ]]; then
            error "Encryption enabled but ENCRYPTION_KEY not provided"
        fi
        
        log "Encrypting backup..."
        
        openssl enc -aes-256-cbc -salt -in "${BACKUP_DIR}/${backup_file}" \
            -out "${BACKUP_DIR}/${backup_file}.enc" \
            -k "$ENCRYPTION_KEY" || error "Failed to encrypt backup"
        
        rm "${BACKUP_DIR}/${backup_file}"
        
        success "Backup encrypted successfully"
        echo "${backup_file}.enc"
    else
        echo "$backup_file"
    fi
}

# Upload to S3
upload_to_s3() {
    local backup_file=$1
    
    if [[ -n "$S3_BUCKET" ]]; then
        log "Uploading backup to S3..."
        
        local s3_path="s3://${S3_BUCKET}/mongodb-backups/$(date +%Y/%m/%d)/${backup_file}"
        
        aws s3 cp "${BACKUP_DIR}/${backup_file}" "$s3_path" \
            --storage-class STANDARD_IA || error "Failed to upload to S3"
        
        success "Backup uploaded to S3: $s3_path"
        
        # Verify upload
        if aws s3 ls "$s3_path" > /dev/null; then
            log "S3 upload verified successfully"
        else
            error "S3 upload verification failed"
        fi
    fi
}

# Clean old backups
cleanup_old_backups() {
    log "Cleaning up backups older than $RETENTION_DAYS days..."
    
    # Local cleanup
    find "$BACKUP_DIR" -name "${MONGO_DB}_*" -mtime +$RETENTION_DAYS -delete
    
    local deleted_count=$(find "$BACKUP_DIR" -name "${MONGO_DB}_*" -mtime +$RETENTION_DAYS | wc -l)
    log "Deleted $deleted_count old local backups"
    
    # S3 cleanup (if configured)
    if [[ -n "$S3_BUCKET" ]]; then
        local cutoff_date=$(date -d "$RETENTION_DAYS days ago" +%Y-%m-%d)
        log "Cleaning up S3 backups older than $cutoff_date"
        
        # Note: This requires additional AWS CLI configuration for lifecycle policies
        warning "S3 cleanup should be configured using lifecycle policies"
    fi
}

# Generate backup report
generate_report() {
    local backup_file=$1
    local start_time=$2
    local end_time=$(date +%s)
    local duration=$((end_time - start_time))
    
    local report_file="${BACKUP_DIR}/backup-report-$(date +%Y%m%d).log"
    
    {
        echo "=== VetChatBot Backup Report ==="
        echo "Date: $(date)"
        echo "Database: $MONGO_DB"
        echo "Backup File: $backup_file"
        echo "Duration: ${duration}s"
        echo "Local Path: ${BACKUP_DIR}/${backup_file}"
        
        if [[ -f "${BACKUP_DIR}/${backup_file}" ]]; then
            echo "File Size: $(du -sh "${BACKUP_DIR}/${backup_file}" | cut -f1)"
        fi
        
        if [[ -n "$S3_BUCKET" ]]; then
            echo "S3 Bucket: $S3_BUCKET"
        fi
        
        echo "Compression: $COMPRESS"
        echo "Encryption: $ENCRYPT"
        echo "Status: SUCCESS"
        echo ""
    } >> "$report_file"
    
    success "Backup report generated: $report_file"
}

# Test backup integrity
test_backup_integrity() {
    local backup_file=$1
    
    log "Testing backup integrity..."
    
    # For compressed backups
    if [[ "$backup_file" == *.tar.gz ]]; then
        if tar -tzf "${BACKUP_DIR}/${backup_file}" > /dev/null 2>&1; then
            success "Backup archive integrity verified"
        else
            error "Backup archive is corrupted"
        fi
    fi
    
    # For encrypted backups
    if [[ "$backup_file" == *.enc ]] && [[ "$ENCRYPT" == "true" ]]; then
        local test_file="/tmp/backup-integrity-test"
        if openssl enc -aes-256-cbc -d -in "${BACKUP_DIR}/${backup_file}" \
            -out "$test_file" -k "$ENCRYPTION_KEY" > /dev/null 2>&1; then
            success "Backup encryption integrity verified"
            rm -f "$test_file"
        else
            error "Backup decryption failed - backup may be corrupted or key is wrong"
        fi
    fi
}

# Main backup process
main() {
    local start_time=$(date +%s)
    
    log "Starting VetChatBot MongoDB backup process..."
    
    # Pre-flight checks
    check_dependencies
    ensure_backup_dir
    
    # Generate backup
    local backup_name=$(generate_backup_name)
    create_backup "$backup_name"
    
    # Post-process backup
    backup_name=$(compress_backup "$backup_name")
    backup_name=$(encrypt_backup "$backup_name")
    
    # Verify integrity
    test_backup_integrity "$backup_name"
    
    # Upload to cloud
    upload_to_s3 "$backup_name"
    
    # Cleanup
    cleanup_old_backups
    
    # Report
    generate_report "$backup_name" "$start_time"
    
    success "Backup process completed successfully!"
    log "Backup file: ${BACKUP_DIR}/${backup_name}"
}

# Handle signals
trap 'error "Backup process interrupted"' INT TERM

# Execute main function
main "$@"