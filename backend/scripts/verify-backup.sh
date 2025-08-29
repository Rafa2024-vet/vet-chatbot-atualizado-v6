#!/bin/bash

# VetChatBot Backup Verification Script
# Verifies the integrity and completeness of backups

set -euo pipefail

# Configuration
BACKUP_DIR=${BACKUP_DIR:-"/opt/vetchat/backups"}
LOG_FILE="/var/log/backup-verification.log"
TEMP_DIR="/tmp/backup-verification-$$"
MONGO_URI=${MONGO_URI:-"mongodb://localhost:27017/vetchat"}

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

log() {
    echo -e "${BLUE}[$(date +'%Y-%m-%d %H:%M:%S')]${NC} $1" | tee -a "$LOG_FILE"
}

error() {
    echo -e "${RED}[ERROR]${NC} $1" | tee -a "$LOG_FILE" >&2
}

success() {
    echo -e "${GREEN}[SUCCESS]${NC} $1" | tee -a "$LOG_FILE"
}

warning() {
    echo -e "${YELLOW}[WARNING]${NC} $1" | tee -a "$LOG_FILE"
}

# Cleanup function
cleanup() {
    if [[ -d "$TEMP_DIR" ]]; then
        rm -rf "$TEMP_DIR"
    fi
}
trap cleanup EXIT

# Verify MongoDB backup integrity
verify_mongodb_backup() {
    local backup_file=$1
    log "Verifying MongoDB backup: $(basename "$backup_file")"
    
    mkdir -p "$TEMP_DIR/mongo"
    
    # Extract backup
    if [[ "$backup_file" == *.gz ]]; then
        gunzip -c "$backup_file" > "$TEMP_DIR/backup.tar"
        tar -xf "$TEMP_DIR/backup.tar" -C "$TEMP_DIR/mongo"
    else
        tar -xf "$backup_file" -C "$TEMP_DIR/mongo"
    fi
    
    # Check if backup contains expected collections
    local collections=("users" "pets" "chats" "sessions")
    local found_collections=0
    
    for collection in "${collections[@]}"; do
        if find "$TEMP_DIR/mongo" -name "${collection}.bson" | grep -q .; then
            ((found_collections++))
            log "✓ Found collection: $collection"
        else
            warning "✗ Missing collection: $collection"
        fi
    done
    
    if [[ $found_collections -eq ${#collections[@]} ]]; then
        success "MongoDB backup integrity check passed"
        return 0
    else
        error "MongoDB backup integrity check failed ($found_collections/${#collections[@]} collections found)"
        return 1
    fi
}

# Test backup restoration (dry run)
test_backup_restoration() {
    local backup_file=$1
    log "Testing backup restoration (dry run): $(basename "$backup_file")"
    
    # Create temporary MongoDB instance for testing
    local test_container="mongo-test-$$"
    
    docker run -d --name "$test_container" \
        -e MONGO_INITDB_ROOT_USERNAME=admin \
        -e MONGO_INITDB_ROOT_PASSWORD=testpass \
        mongo:7.0 > /dev/null
    
    # Wait for MongoDB to be ready
    sleep 10
    
    local test_uri="mongodb://admin:testpass@localhost:27017/test_restore?authSource=admin"
    
    # Extract and restore backup
    mkdir -p "$TEMP_DIR/restore"
    
    if [[ "$backup_file" == *.gz ]]; then
        gunzip -c "$backup_file" > "$TEMP_DIR/backup.tar"
        tar -xf "$TEMP_DIR/backup.tar" -C "$TEMP_DIR/restore"
    else
        tar -xf "$backup_file" -C "$TEMP_DIR/restore"
    fi
    
    # Restore to test database
    if mongorestore --uri="$test_uri" --db=test_restore "$TEMP_DIR/restore" > /dev/null 2>&1; then
        # Verify data was restored
        local doc_count=$(docker exec "$test_container" mongosh --quiet --eval "db.getSiblingDB('test_restore').users.countDocuments({})" 2>/dev/null || echo "0")
        
        if [[ "$doc_count" -gt 0 ]]; then
            success "Backup restoration test passed ($doc_count documents restored)"
        else
            warning "Backup restoration test completed but no documents found"
        fi
    else
        error "Backup restoration test failed"
        return 1
    fi
    
    # Cleanup test container
    docker stop "$test_container" > /dev/null 2>&1
    docker rm "$test_container" > /dev/null 2>&1
    
    return 0
}

# Verify backup metadata
verify_backup_metadata() {
    local backup_dir=$1
    local backup_date=$2
    
    log "Verifying backup metadata for $backup_date"
    
    local metadata_file="$backup_dir/metadata.json"
    
    if [[ -f "$metadata_file" ]]; then
        local backup_time=$(jq -r '.timestamp' "$metadata_file" 2>/dev/null || echo "unknown")
        local backup_size=$(jq -r '.size' "$metadata_file" 2>/dev/null || echo "unknown")
        local backup_checksum=$(jq -r '.checksum' "$metadata_file" 2>/dev/null || echo "unknown")
        
        log "Backup timestamp: $backup_time"
        log "Backup size: $backup_size"
        
        # Verify checksum
        if [[ "$backup_checksum" != "unknown" ]] && [[ -f "$backup_dir/mongodb_backup.tar.gz" ]]; then
            local actual_checksum=$(sha256sum "$backup_dir/mongodb_backup.tar.gz" | cut -d' ' -f1)
            
            if [[ "$backup_checksum" == "$actual_checksum" ]]; then
                success "Backup checksum verification passed"
            else
                error "Backup checksum verification failed"
                return 1
            fi
        fi
        
        success "Backup metadata verification passed"
    else
        warning "No metadata file found for backup $backup_date"
    fi
    
    return 0
}

# Check backup retention policy
check_retention_policy() {
    log "Checking backup retention policy"
    
    local retention_days=${BACKUP_RETENTION_DAYS:-30}
    local cutoff_date=$(date -d "$retention_days days ago" +%Y%m%d)
    
    local old_backups=()
    while IFS= read -r -d '' backup; do
        old_backups+=("$backup")
    done < <(find "$BACKUP_DIR" -name "backup_*" -type d -printf '%P\0' | while IFS= read -r -d '' dir; do
        local backup_date=$(echo "$dir" | grep -oE '[0-9]{8}' || echo "")
        if [[ -n "$backup_date" ]] && [[ "$backup_date" -lt "$cutoff_date" ]]; then
            printf '%s\0' "$BACKUP_DIR/$dir"
        fi
    done)
    
    if [[ ${#old_backups[@]} -gt 0 ]]; then
        warning "Found ${#old_backups[@]} backups older than $retention_days days"
        for backup in "${old_backups[@]}"; do
            log "  - $(basename "$backup")"
        done
    else
        success "Backup retention policy compliance verified"
    fi
}

# Generate backup report
generate_backup_report() {
    local report_file="/tmp/backup-verification-report-$(date +%Y%m%d_%H%M%S).json"
    
    log "Generating backup verification report: $report_file"
    
    cat > "$report_file" << EOF
{
  "verification_timestamp": "$(date -u +%Y-%m-%dT%H:%M:%SZ)",
  "backup_directory": "$BACKUP_DIR",
  "verification_results": {
    "total_backups": $(find "$BACKUP_DIR" -name "backup_*" -type d | wc -l),
    "latest_backup": "$(ls -t "$BACKUP_DIR"/backup_* 2>/dev/null | head -1 | xargs basename || echo 'none')",
    "verification_status": "completed"
  },
  "recommendations": [
    "Ensure backup retention policy is followed",
    "Test restore procedures regularly",
    "Monitor backup storage capacity"
  ]
}
EOF
    
    success "Backup verification report generated: $report_file"
    echo "$report_file"
}

# Main verification function
main() {
    local backup_date=${1:-$(date +%Y%m%d)}
    local specific_backup=${2:-""}
    
    log "Starting backup verification for date: $backup_date"
    
    mkdir -p "$TEMP_DIR"
    
    # Find backup to verify
    local backup_to_verify=""
    
    if [[ -n "$specific_backup" ]] && [[ -f "$specific_backup" ]]; then
        backup_to_verify="$specific_backup"
    else
        backup_to_verify=$(find "$BACKUP_DIR" -name "*${backup_date}*" -name "*.tar.gz" | head -1)
    fi
    
    if [[ -z "$backup_to_verify" ]] || [[ ! -f "$backup_to_verify" ]]; then
        error "No backup found for date: $backup_date"
        exit 1
    fi
    
    log "Verifying backup: $(basename "$backup_to_verify")"
    
    local verification_passed=true
    
    # Run verification checks
    if ! verify_mongodb_backup "$backup_to_verify"; then
        verification_passed=false
    fi
    
    if ! test_backup_restoration "$backup_to_verify"; then
        verification_passed=false
    fi
    
    local backup_dir=$(dirname "$backup_to_verify")
    if ! verify_backup_metadata "$backup_dir" "$backup_date"; then
        verification_passed=false
    fi
    
    check_retention_policy
    
    # Generate report
    local report_file=$(generate_backup_report)
    
    if [[ "$verification_passed" == true ]]; then
        success "All backup verification checks passed!"
        exit 0
    else
        error "Backup verification failed - check logs for details"
        exit 1
    fi
}

# Handle script arguments
case "${1:-verify}" in
    "verify")
        main "${2:-}" "${3:-}"
        ;;
    "test-restore")
        if [[ -z "${2:-}" ]]; then
            error "Please specify backup file for test restore"
            exit 1
        fi
        test_backup_restoration "$2"
        ;;
    "check-retention")
        check_retention_policy
        ;;
    *)
        echo "Usage: $0 [verify|test-restore|check-retention] [backup-date] [backup-file]"
        exit 1
        ;;
esac