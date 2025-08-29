#!/bin/bash

# VetChatBot Disaster Recovery Test Script
# Simulates various disaster scenarios and tests recovery procedures

set -euo pipefail

# Configuration
DEPLOYMENT_DIR=${DEPLOYMENT_DIR:-"/opt/vetchat"}
BACKUP_DIR=${BACKUP_DIR:-"/opt/vetchat/backups"}
COMPOSE_FILE=${COMPOSE_FILE:-"docker-compose.prod.yml"}
LOG_FILE="/var/log/dr-test-$(date +%Y%m%d_%H%M%S).log"
TEST_TIMEOUT=3600  # 1 hour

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

# Test results tracking
declare -A test_results
test_start_time=$(date +%s)

# Test scenario: Application service failure
test_application_failure() {
    log "=== Testing Application Service Failure Recovery ==="
    
    # Stop application service
    log "Simulating application service failure..."
    docker-compose -f "$COMPOSE_FILE" stop vetchat-backend
    
    # Verify service is down
    if curl -f http://localhost:5000/api/healthz > /dev/null 2>&1; then
        error "Service still responding after stop"
        test_results[app_failure]="FAIL"
        return 1
    fi
    
    # Test recovery
    log "Testing service recovery..."
    docker-compose -f "$COMPOSE_FILE" start vetchat-backend
    
    # Wait for service to be ready
    local max_wait=120
    local wait_time=0
    
    while [[ $wait_time -lt $max_wait ]]; do
        if curl -f http://localhost:5000/api/healthz > /dev/null 2>&1; then
            break
        fi
        sleep 5
        wait_time=$((wait_time + 5))
    done
    
    if [[ $wait_time -ge $max_wait ]]; then
        error "Service recovery failed - timeout"
        test_results[app_failure]="FAIL"
        return 1
    fi
    
    # Verify full functionality
    if curl -f http://localhost:5000/api/readyz > /dev/null 2>&1; then
        success "Application service failure recovery test passed"
        test_results[app_failure]="PASS"
        return 0
    else
        error "Service recovered but not fully ready"
        test_results[app_failure]="PARTIAL"
        return 1
    fi
}

# Test scenario: Database failure
test_database_failure() {
    log "=== Testing Database Failure Recovery ==="
    
    # Create backup before test
    log "Creating pre-test backup..."
    ./scripts/backup-mongodb.sh || {
        error "Failed to create pre-test backup"
        test_results[db_failure]="SKIP"
        return 1
    }
    
    # Stop database
    log "Simulating database failure..."
    docker-compose -f "$COMPOSE_FILE" stop mongodb
    
    # Verify application shows database error
    sleep 10
    local app_response=$(curl -s http://localhost:5000/api/healthz || echo "connection_failed")
    if [[ "$app_response" == *"database"* ]] || [[ "$app_response" == "connection_failed" ]]; then
        log "✓ Application correctly reports database failure"
    else
        warning "Application did not detect database failure"
    fi
    
    # Test database recovery
    log "Testing database recovery..."
    docker-compose -f "$COMPOSE_FILE" start mongodb
    
    # Wait for database to be ready
    local max_wait=180
    local wait_time=0
    
    while [[ $wait_time -lt $max_wait ]]; do
        if docker-compose -f "$COMPOSE_FILE" exec -T mongodb mongosh --eval "db.adminCommand('ping')" > /dev/null 2>&1; then
            break
        fi
        sleep 5
        wait_time=$((wait_time + 5))
    done
    
    if [[ $wait_time -ge $max_wait ]]; then
        error "Database recovery failed - timeout"
        test_results[db_failure]="FAIL"
        return 1
    fi
    
    # Test application recovery
    sleep 30
    if curl -f http://localhost:5000/api/healthz > /dev/null 2>&1; then
        success "Database failure recovery test passed"
        test_results[db_failure]="PASS"
        return 0
    else
        error "Database recovered but application still failing"
        test_results[db_failure]="PARTIAL"
        return 1
    fi
}

# Test scenario: Complete system failure
test_complete_failure() {
    log "=== Testing Complete System Failure Recovery ==="
    
    # Create comprehensive backup
    log "Creating comprehensive backup before test..."
    ./scripts/backup-mongodb.sh
    tar -czf "/tmp/system-backup-$(date +%Y%m%d_%H%M%S).tar.gz" \
        -C "$DEPLOYMENT_DIR" \
        .env.prod docker-compose.prod.yml config/ scripts/ || {
        error "Failed to create system backup"
        test_results[complete_failure]="SKIP"
        return 1
    }
    
    # Stop all services
    log "Simulating complete system failure..."
    docker-compose -f "$COMPOSE_FILE" down
    
    # Wait a moment
    sleep 10
    
    # Verify everything is down
    if docker-compose -f "$COMPOSE_FILE" ps | grep -q "Up"; then
        error "Some services still running after shutdown"
        test_results[complete_failure]="FAIL"
        return 1
    fi
    
    # Test complete recovery
    log "Testing complete system recovery..."
    docker-compose -f "$COMPOSE_FILE" up -d
    
    # Wait for all services to be ready
    local services=("mongodb" "redis" "vetchat-backend")
    local max_wait=300
    local all_ready=false
    
    for ((i=0; i<max_wait; i+=10)); do
        local ready_count=0
        
        for service in "${services[@]}"; do
            if docker-compose -f "$COMPOSE_FILE" ps "$service" | grep -q "Up"; then
                ((ready_count++))
            fi
        done
        
        if [[ $ready_count -eq ${#services[@]} ]]; then
            all_ready=true
            break
        fi
        
        sleep 10
    done
    
    if [[ "$all_ready" == false ]]; then
        error "Complete system recovery failed - services not ready"
        test_results[complete_failure]="FAIL"
        return 1
    fi
    
    # Final health check
    sleep 30
    if curl -f http://localhost:5000/api/healthz > /dev/null 2>&1 && \
       curl -f http://localhost:5000/api/readyz > /dev/null 2>&1; then
        success "Complete system failure recovery test passed"
        test_results[complete_failure]="PASS"
        return 0
    else
        error "System recovered but health checks failing"
        test_results[complete_failure]="PARTIAL"
        return 1
    fi
}

# Test backup and restore procedures
test_backup_restore() {
    log "=== Testing Backup and Restore Procedures ==="
    
    # Create test data
    log "Creating test data..."
    local test_user_id=$(uuidgen)
    
    # Use comprehensive test to create some data
    if [[ -f "scripts/comprehensive-test.js" ]]; then
        timeout 60 node scripts/comprehensive-test.js > /dev/null 2>&1 || true
    fi
    
    # Create backup
    log "Creating backup..."
    local backup_file=$(./scripts/backup-mongodb.sh | grep -o '/backups/[^"]*' | tail -1)
    
    if [[ -z "$backup_file" ]] || [[ ! -f "$backup_file" ]]; then
        error "Failed to create backup"
        test_results[backup_restore]="FAIL"
        return 1
    fi
    
    # Simulate data corruption by dropping a collection
    log "Simulating data corruption..."
    docker-compose -f "$COMPOSE_FILE" exec -T mongodb mongosh vetchat --eval "db.users.deleteMany({})" > /dev/null 2>&1
    
    # Verify corruption
    local user_count=$(docker-compose -f "$COMPOSE_FILE" exec -T mongodb mongosh vetchat --quiet --eval "db.users.countDocuments({})" 2>/dev/null || echo "0")
    if [[ "$user_count" -gt 0 ]]; then
        warning "Data corruption simulation may not have worked properly"
    fi
    
    # Restore from backup
    log "Testing restore from backup..."
    if ./scripts/restore-mongodb.sh "$backup_file"; then
        # Verify restoration
        sleep 10
        local restored_count=$(docker-compose -f "$COMPOSE_FILE" exec -T mongodb mongosh vetchat --quiet --eval "db.users.countDocuments({})" 2>/dev/null || echo "0")
        
        if [[ "$restored_count" -gt 0 ]]; then
            success "Backup and restore test passed"
            test_results[backup_restore]="PASS"
            return 0
        else
            error "Restore completed but no data found"
            test_results[backup_restore]="PARTIAL"
            return 1
        fi
    else
        error "Backup restore failed"
        test_results[backup_restore]="FAIL"
        return 1
    fi
}

# Test monitoring and alerting
test_monitoring_recovery() {
    log "=== Testing Monitoring System Recovery ==="
    
    # Stop monitoring services
    log "Stopping monitoring services..."
    docker-compose -f "$COMPOSE_FILE" stop prometheus grafana
    
    # Verify monitoring is down
    if curl -f http://localhost:9090/api/v1/status/config > /dev/null 2>&1; then
        error "Prometheus still responding after stop"
        test_results[monitoring_recovery]="FAIL"
        return 1
    fi
    
    # Restart monitoring
    log "Restarting monitoring services..."
    docker-compose -f "$COMPOSE_FILE" start prometheus grafana
    
    # Wait for services to be ready
    local max_wait=120
    local wait_time=0
    
    while [[ $wait_time -lt $max_wait ]]; do
        if curl -f http://localhost:9090/api/v1/status/config > /dev/null 2>&1 && \
           curl -f http://localhost:3000/api/health > /dev/null 2>&1; then
            break
        fi
        sleep 5
        wait_time=$((wait_time + 5))
    done
    
    if [[ $wait_time -ge $max_wait ]]; then
        error "Monitoring recovery failed - timeout"
        test_results[monitoring_recovery]="FAIL"
        return 1
    fi
    
    success "Monitoring system recovery test passed"
    test_results[monitoring_recovery]="PASS"
    return 0
}

# Generate test report
generate_test_report() {
    local end_time=$(date +%s)
    local duration=$((end_time - test_start_time))
    local report_file="/tmp/dr-test-report-$(date +%Y%m%d_%H%M%S).json"
    
    log "Generating disaster recovery test report..."
    
    local total_tests=0
    local passed_tests=0
    local failed_tests=0
    local partial_tests=0
    
    for test in "${!test_results[@]}"; do
        ((total_tests++))
        case "${test_results[$test]}" in
            "PASS") ((passed_tests++)) ;;
            "FAIL") ((failed_tests++)) ;;
            "PARTIAL") ((partial_tests++)) ;;
        esac
    done
    
    cat > "$report_file" << EOF
{
  "test_execution": {
    "timestamp": "$(date -u +%Y-%m-%dT%H:%M:%SZ)",
    "duration_seconds": $duration,
    "log_file": "$LOG_FILE"
  },
  "test_summary": {
    "total_tests": $total_tests,
    "passed": $passed_tests,
    "failed": $failed_tests,
    "partial": $partial_tests,
    "success_rate": "$(echo "scale=2; $passed_tests * 100 / $total_tests" | bc)%"
  },
  "test_results": $(printf '%s\n' "${!test_results[@]}" "${test_results[@]}" | \
    awk 'NR%2{printf "%s:", $0; next} {printf "\"%s\",", $0}' | \
    sed 's/,$//' | sed 's/^/{/' | sed 's/$}/}/' | jq .),
  "recommendations": [
$(if [[ $failed_tests -gt 0 ]]; then
echo '    "Investigate and fix failed test scenarios",'
fi)
$(if [[ $partial_tests -gt 0 ]]; then
echo '    "Review partial failures for potential improvements",'
fi)
    "Schedule regular disaster recovery tests",
    "Update recovery procedures based on test results",
    "Train team on disaster recovery procedures"
  ]
}
EOF
    
    log "Test report generated: $report_file"
    
    # Display summary
    echo
    log "=== DISASTER RECOVERY TEST SUMMARY ==="
    log "Total Tests: $total_tests"
    log "Passed: $passed_tests"
    log "Failed: $failed_tests"
    log "Partial: $partial_tests"
    log "Duration: ${duration}s"
    
    if [[ $failed_tests -eq 0 ]]; then
        success "All disaster recovery tests completed successfully!"
    else
        error "$failed_tests test(s) failed - review logs for details"
    fi
    
    echo "$report_file"
}

# Main test execution
main() {
    local scenario=${1:-"all"}
    
    log "Starting disaster recovery tests - Scenario: $scenario"
    log "Test log: $LOG_FILE"
    
    cd "$DEPLOYMENT_DIR"
    
    case "$scenario" in
        "app-failure")
            test_application_failure
            ;;
        "db-failure")
            test_database_failure
            ;;
        "complete-failure")
            test_complete_failure
            ;;
        "backup-restore")
            test_backup_restore
            ;;
        "monitoring")
            test_monitoring_recovery
            ;;
        "all")
            test_application_failure
            test_database_failure
            test_backup_restore
            test_monitoring_recovery
            # Skip complete failure in "all" mode to avoid disruption
            ;;
        "full")
            test_application_failure
            test_database_failure
            test_complete_failure
            test_backup_restore
            test_monitoring_recovery
            ;;
        *)
            error "Unknown scenario: $scenario"
            echo "Usage: $0 [app-failure|db-failure|complete-failure|backup-restore|monitoring|all|full]"
            exit 1
            ;;
    esac
    
    generate_test_report
    
    # Exit with error if any tests failed
    local failed_count=0
    for result in "${test_results[@]}"; do
        if [[ "$result" == "FAIL" ]]; then
            ((failed_count++))
        fi
    done
    
    exit $failed_count
}

# Handle interrupts
trap 'error "Disaster recovery test interrupted"; exit 1' INT TERM

# Execute main function
main "$@"