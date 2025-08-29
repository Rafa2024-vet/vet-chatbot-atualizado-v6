#!/bin/bash

# VetChatBot MongoDB Restore Script
# This script restores MongoDB backups from local or S3 storage

set -euo pipefail

# Configuration
MONGO_HOST=${MONGO_HOST:-"mongodb"}
MONGO_PORT=${MONGO_PORT:-27017}
MONGO_USER=${MONGO_USER:-"vetchat_user"}
MONGO_PASS=${MONGO_PASS:-""}
MONGO_DB=${MONGO_DB:-"vetchat"}
BACKUP_DIR=${BACKUP_DIR:-"/backups"}
S3_BUCKET=${BACKUP_S3_BUCKET:-""}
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

# Show usage
usage() {
    cat << EOF
Usage: $0 [OPTIONS] BACKUP_FILE

Options:
    -s, --s3            Download from S3 bucket
    -l, --local         Use local backup file (default)
    -f, --force         Force restore without confirmation
    -d, --drop          Drop database before restore
    -h, --help          Show this help message

Examples:
    $0 vetchat_prod_20240115_120000.tar.gz
    $0 -s -f vetchat_prod_20240115_120000.tar.gz.enc
    $0 --local --drop backup_file.tar.gz

EOF
}

# Parse command line arguments
parse_args() {
    USE_S3=false
    FORCE_RESTORE=false
    DROP_DATABASE=false
    BACKUP_FILE=""
    
    while [[ $# -gt 0 ]]; do
        case $1 in
            -s|--s3)
                USE_S3=true
                shift
                ;;
            -l|--local)
                USE_S3=false
                shift
                ;;
            -f|--force)
                FORCE_RESTORE=true
                shift
                ;;
            -d|--drop)
                DROP_DATABASE=true
                shift
                ;;
            -h|--help)
                usage
                exit 0
                ;;
            -*)
                error "Unknown option $1"
                ;;
            *)
                BACKUP_FILE="$1"
                shift
                ;;
        esac
    done
    
    if [[ -z "$BACKUP_FILE" ]]; then
        error "Backup file not specified. Use -h for help."
    fi
}

# Check dependencies
check_dependencies() {
    log "Checking dependencies..."
    
    if ! command -v mongorestore &> /dev/null; then
        error "mongorestore not found. Please install MongoDB tools."
    fi
    
    if [[ "$USE_S3" == "true" ]] && ! command -v aws &> /dev/null; then
        error "aws cli not found but S3 restore is requested."
    fi
    
    success "All dependencies are available"
}

# List available backups
list_backups() {
    log "Available backups:"
    
    if [[ "$USE_S3" == "true" ]]; then
        if [[ -n "$S3_BUCKET" ]]; then
            aws s3 ls "s3://${S3_BUCKET}/mongodb-backups/" --recursive | grep "\.tar\.gz"
        else
            error "S3_BUCKET not configured"
        fi
    else
        find "$BACKUP_DIR" -name "*.tar.gz*" -type f -exec basename {} \; | sort -r
    fi
}

# Download backup from S3
download_from_s3() {
    local backup_file=$1
    local local_path="${BACKUP_DIR}/${backup_file}"
    
    log "Downloading backup from S3..."
    
    # Find the backup in S3 (search in date-based folders)
    local s3_path
    s3_path=$(aws s3 ls "s3://${S3_BUCKET}/mongodb-backups/" --recursive | grep "$backup_file" | head -1 | awk '{print $4}')
    
    if [[ -z "$s3_path" ]]; then
        error "Backup file not found in S3: $backup_file"
    fi
    
    local full_s3_path="s3://${S3_BUCKET}/${s3_path}"
    
    aws s3 cp "$full_s3_path" "$local_path" || error "Failed to download from S3"
    
    success "Backup downloaded from S3: $local_path"
}

# Decrypt backup
decrypt_backup() {
    local backup_file=$1
    
    if [[ "$backup_file" == *.enc ]]; then
        if [[ -z "$ENCRYPTION_KEY" ]]; then
            error "Backup is encrypted but ENCRYPTION_KEY not provided"
        fi
        
        log "Decrypting backup..."
        
        local decrypted_file="${backup_file%.enc}"
        local backup_path="${BACKUP_DIR}/${backup_file}"
        local decrypted_path="${BACKUP_DIR}/${decrypted_file}"
        
        openssl enc -aes-256-cbc -d -in "$backup_path" \
            -out "$decrypted_path" -k "$ENCRYPTION_KEY" || error "Failed to decrypt backup"
        
        success "Backup decrypted successfully"
        echo "$decrypted_file"
    else
        echo "$backup_file"
    fi
}

# Extract backup
extract_backup() {
    local backup_file=$1
    local backup_path="${BACKUP_DIR}/${backup_file}"
    
    if [[ "$backup_file" == *.tar.gz ]]; then
        log "Extracting backup archive..."
        
        cd "$BACKUP_DIR"
        tar -xzf "$backup_file" || error "Failed to extract backup"
        
        # Find extracted directory
        local extracted_dir
        extracted_dir=$(tar -tzf "$backup_file" | head -1 | cut -f1 -d"/")
        
        success "Backup extracted to: ${BACKUP_DIR}/${extracted_dir}"
        echo "$extracted_dir"
    else
        echo "$backup_file"
    fi
}

# Confirm restore action
confirm_restore() {
    if [[ "$FORCE_RESTORE" == "true" ]]; then
        return 0
    fi
    
    warning "This will restore the database '$MONGO_DB'"
    
    if [[ "$DROP_DATABASE" == "true" ]]; then
        warning "The existing database will be DROPPED first!"
    fi
    
    echo -n "Are you sure you want to continue? (yes/no): "
    read -r response
    
    if [[ "$response" != "yes" ]]; then
        log "Restore cancelled by user"
        exit 0
    fi
}

# Drop database if requested
drop_database() {
    if [[ "$DROP_DATABASE" == "true" ]]; then
        log "Dropping database '$MONGO_DB'..."
        
        local mongo_cmd="mongo"
        mongo_cmd+=" --host ${MONGO_HOST}:${MONGO_PORT}"
        
        if [[ -n "$MONGO_USER" ]]; then
            mongo_cmd+=" --username ${MONGO_USER}"
            if [[ -n "$MONGO_PASS" ]]; then
                mongo_cmd+=" --password ${MONGO_PASS}"
            fi
        fi
        
        mongo_cmd+=" --eval 'db.getSiblingDB(\"${MONGO_DB}\").dropDatabase()'"
        
        if eval "$mongo_cmd"; then
            success "Database dropped successfully"
        else
            error "Failed to drop database"
        fi
    fi
}

# Restore database
restore_database() {
    local backup_dir=$1
    local full_backup_path="${BACKUP_DIR}/${backup_dir}/${MONGO_DB}"
    
    log "Restoring database from: $full_backup_path"
    
    # Check if backup directory exists
    if [[ ! -d "$full_backup_path" ]]; then
        error "Backup directory not found: $full_backup_path"
    fi
    
    # Build mongorestore command
    local mongorestore_cmd="mongorestore"
    mongorestore_cmd+=" --host ${MONGO_HOST}:${MONGO_PORT}"
    mongorestore_cmd+=" --db ${MONGO_DB}"
    mongorestore_cmd+=" ${full_backup_path}"
    
    if [[ -n "$MONGO_USER" ]]; then
        mongorestore_cmd+=" --username ${MONGO_USER}"
        if [[ -n "$MONGO_PASS" ]]; then
            mongorestore_cmd+=" --password ${MONGO_PASS}"
        fi
    fi
    
    # Execute restore
    if eval "$mongorestore_cmd"; then
        success "Database restored successfully"
    else
        error "Failed to restore database"
    fi
}

# Verify restore
verify_restore() {
    log "Verifying restored database..."
    
    local mongo_cmd="mongo"
    mongo_cmd+=" --host ${MONGO_HOST}:${MONGO_PORT}"
    mongo_cmd+=" --quiet"
    
    if [[ -n "$MONGO_USER" ]]; then
        mongo_cmd+=" --username ${MONGO_USER}"
        if [[ -n "$MONGO_PASS" ]]; then
            mongo_cmd+=" --password ${MONGO_PASS}"
        fi
    fi
    
    # Check collections
    local collections
    collections=$(eval "$mongo_cmd --eval 'db.getSiblingDB(\"${MONGO_DB}\").getCollectionNames().join(\",\")'")
    
    if [[ -n "$collections" ]] && [[ "$collections" != "null" ]]; then
        success "Restore verified - Collections found: $collections"
        
        # Count documents in main collections
        local users_count
        users_count=$(eval "$mongo_cmd --eval 'db.getSiblingDB(\"${MONGO_DB}\").users.count()'")
        log "Users collection: $users_count documents"
        
        local pets_count
        pets_count=$(eval "$mongo_cmd --eval 'db.getSiblingDB(\"${MONGO_DB}\").pets.count()'")
        log "Pets collection: $pets_count documents"
        
    else
        error "Restore verification failed - No collections found"
    fi
}

# Generate restore report
generate_restore_report() {
    local backup_file=$1
    local start_time=$2
    local end_time=$(date +%s)
    local duration=$((end_time - start_time))
    
    local report_file="${BACKUP_DIR}/restore-report-$(date +%Y%m%d_%H%M%S).log"
    
    {
        echo "=== VetChatBot Restore Report ==="
        echo "Date: $(date)"
        echo "Database: $MONGO_DB"
        echo "Source: $backup_file"
        echo "Duration: ${duration}s"
        echo "S3 Used: $USE_S3"
        echo "Database Dropped: $DROP_DATABASE"
        echo "Status: SUCCESS"
        echo ""
    } >> "$report_file"
    
    success "Restore report generated: $report_file"
}

# Main restore process
main() {
    local start_time=$(date +%s)
    
    parse_args "$@"
    
    log "Starting VetChatBot MongoDB restore process..."
    log "Backup file: $BACKUP_FILE"
    log "Use S3: $USE_S3"
    log "Drop database: $DROP_DATABASE"
    
    # Pre-flight checks
    check_dependencies
    
    # Confirm action
    confirm_restore
    
    # Prepare backup file
    local current_file="$BACKUP_FILE"
    
    # Download from S3 if needed
    if [[ "$USE_S3" == "true" ]]; then
        download_from_s3 "$current_file"
    fi
    
    # Check if file exists locally
    if [[ ! -f "${BACKUP_DIR}/${current_file}" ]]; then
        error "Backup file not found: ${BACKUP_DIR}/${current_file}"
    fi
    
    # Decrypt if needed
    current_file=$(decrypt_backup "$current_file")
    
    # Extract if needed
    current_file=$(extract_backup "$current_file")
    
    # Drop database if requested
    drop_database
    
    # Restore database
    restore_database "$current_file"
    
    # Verify restore
    verify_restore
    
    # Generate report
    generate_restore_report "$BACKUP_FILE" "$start_time"
    
    success "Restore process completed successfully!"
    success "Database '$MONGO_DB' has been restored from '$BACKUP_FILE'"
}

# Handle signals
trap 'error "Restore process interrupted"' INT TERM

# Execute main function
main "$@"