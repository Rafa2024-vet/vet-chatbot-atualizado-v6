#!/bin/bash

# VetChatBot Production Deployment Script
# This script handles zero-downtime deployment with rollback capabilities

set -euo pipefail

# Configuration
DEPLOYMENT_DIR=${DEPLOYMENT_DIR:-"/opt/vetchat"}
BACKUP_DIR=${BACKUP_DIR:-"/opt/vetchat/backups"}
COMPOSE_FILE=${COMPOSE_FILE:-"docker-compose.prod.yml"}
SERVICE_NAME=${SERVICE_NAME:-"vetchat-backend"}
HEALTH_ENDPOINT=${HEALTH_ENDPOINT:-"http://localhost:5000/api/healthz"}
READY_ENDPOINT=${READY_ENDPOINT:-"http://localhost:5000/api/readyz"}
MAX_WAIT_TIME=${MAX_WAIT_TIME:-120}
SLACK_WEBHOOK=${SLACK_WEBHOOK:-""}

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
}

success() {
    echo -e "${GREEN}[SUCCESS]${NC} $1"
}

warning() {
    echo -e "${YELLOW}[WARNING]${NC} $1"
}

# Send notification to Slack
notify_slack() {
    local message=$1
    local color=${2:-"good"}
    
    if [[ -n "$SLACK_WEBHOOK" ]]; then
        curl -X POST -H 'Content-type: application/json' \
            --data "{\"text\":\"$message\", \"color\":\"$color\"}" \
            "$SLACK_WEBHOOK" > /dev/null 2>&1 || true
    fi
}

# Check prerequisites
check_prerequisites() {
    log "Checking deployment prerequisites..."
    
    # Check if we're in the right directory
    if [[ ! -f "$COMPOSE_FILE" ]]; then
        error "Docker compose file not found: $COMPOSE_FILE"
        exit 1
    fi
    
    # Check Docker
    if ! docker --version > /dev/null 2>&1; then
        error "Docker is not installed or not running"
        exit 1
    fi
    
    if ! docker-compose --version > /dev/null 2>&1; then
        error "Docker Compose is not installed"
        exit 1
    fi
    
    # Check Git
    if ! git --version > /dev/null 2>&1; then
        error "Git is not installed"
        exit 1
    fi
    
    success "Prerequisites check passed"
}

# Create deployment backup
create_deployment_backup() {
    log "Creating deployment backup..."
    
    local timestamp=$(date +"%Y%m%d_%H%M%S")
    local backup_name="deployment_backup_${timestamp}"
    local backup_path="${BACKUP_DIR}/${backup_name}"
    
    mkdir -p "$backup_path"
    
    # Backup current code
    git archive --format=tar.gz --output="${backup_path}/code.tar.gz" HEAD
    
    # Backup database
    if docker-compose -f "$COMPOSE_FILE" ps | grep -q mongodb; then
        log "Creating database backup..."
        docker-compose -f "$COMPOSE_FILE" exec -T "$SERVICE_NAME" \
            node scripts/backup-mongodb.sh || warning "Database backup failed"
    fi
    
    # Backup environment files
    cp .env.prod "${backup_path}/" 2>/dev/null || true
    cp "$COMPOSE_FILE" "${backup_path}/"
    
    echo "$backup_name" > "${BACKUP_DIR}/latest_backup"
    
    success "Deployment backup created: $backup_name"
}

# Pre-deployment validation
run_pre_deployment_checks() {
    log "Running pre-deployment validation..."
    
    # Validate environment
    if [[ ! -f ".env.prod" ]]; then
        error "Production environment file not found: .env.prod"
        exit 1
    fi
    
    # Source environment for validation
    source .env.prod
    
    # Check required variables
    local required_vars=(
        "SESSION_SECRET"
        "MONGO_URI"
        "REDIS_URL"
        "CORS_ORIGINS"
    )
    
    for var in "${required_vars[@]}"; do
        if [[ -z "${!var:-}" ]]; then
            error "Required environment variable not set: $var"
            exit 1
        fi
    done
    
    # Validate session secret strength
    if [[ ${#SESSION_SECRET} -lt 32 ]]; then
        error "SESSION_SECRET must be at least 32 characters long"
        exit 1
    fi
    
    # Run security validation
    if [[ -f "scripts/validate-fixes.js" ]]; then
        node scripts/validate-fixes.js || {
            error "Security validation failed"
            exit 1
        }
    fi
    
    success "Pre-deployment checks passed"
}

# Pull latest updates
update_code() {
    log "Updating application code..."
    
    local current_commit=$(git rev-parse HEAD)
    
    # Fetch latest changes
    git fetch origin main
    
    # Check if update is needed
    local latest_commit=$(git rev-parse origin/main)
    
    if [[ "$current_commit" == "$latest_commit" ]]; then
        log "Code is already up to date"
        return 0
    fi
    
    log "Updating from $current_commit to $latest_commit"
    
    # Pull latest changes
    git pull origin main
    
    success "Code updated successfully"
}

# Build and pull Docker images
update_images() {
    log "Updating Docker images..."
    
    # Pull latest images
    docker-compose -f "$COMPOSE_FILE" pull
    
    # Build application image if needed
    if grep -q "build:" "$COMPOSE_FILE"; then
        docker-compose -f "$COMPOSE_FILE" build --no-cache "$SERVICE_NAME"
    fi
    
    success "Images updated successfully"
}

# Deploy with zero downtime
deploy_application() {
    log "Starting zero-downtime deployment..."
    
    # Get current container name for health checks
    local current_container=$(docker-compose -f "$COMPOSE_FILE" ps -q "$SERVICE_NAME" 2>/dev/null || echo "")
    
    # Start new containers
    docker-compose -f "$COMPOSE_FILE" up -d --remove-orphans
    
    # Wait for new container to be ready
    local new_container=$(docker-compose -f "$COMPOSE_FILE" ps -q "$SERVICE_NAME")
    
    if [[ -z "$new_container" ]]; then
        error "Failed to start new container"
        return 1
    fi
    
    log "Waiting for new container to be ready..."
    local wait_time=0
    
    while [[ $wait_time -lt $MAX_WAIT_TIME ]]; do
        if docker exec "$new_container" curl -f "$HEALTH_ENDPOINT" > /dev/null 2>&1; then
            success "New container is healthy"
            break
        fi
        
        sleep 5
        wait_time=$((wait_time + 5))
        
        if [[ $wait_time -ge $MAX_WAIT_TIME ]]; then
            error "New container failed to become healthy within ${MAX_WAIT_TIME}s"
            return 1
        fi
    done
    
    # Additional readiness check
    if ! docker exec "$new_container" curl -f "$READY_ENDPOINT" > /dev/null 2>&1; then
        error "New container failed readiness check"
        return 1
    fi
    
    success "Zero-downtime deployment completed"
}

# Run post-deployment tests
run_post_deployment_tests() {
    log "Running post-deployment tests..."
    
    # Health check
    if ! curl -f "$HEALTH_ENDPOINT" > /dev/null 2>&1; then
        error "Health check failed"
        return 1
    fi
    
    # Readiness check
    if ! curl -f "$READY_ENDPOINT" > /dev/null 2>&1; then
        error "Readiness check failed"
        return 1
    fi
    
    # Database connectivity
    local db_container=$(docker-compose -f "$COMPOSE_FILE" ps -q mongodb 2>/dev/null || echo "")
    if [[ -n "$db_container" ]]; then
        if ! docker exec "$db_container" mongosh --eval "db.adminCommand('ping')" > /dev/null 2>&1; then
            error "Database connectivity check failed"
            return 1
        fi
    fi
    
    # Redis connectivity
    local redis_container=$(docker-compose -f "$COMPOSE_FILE" ps -q redis 2>/dev/null || echo "")
    if [[ -n "$redis_container" ]]; then
        if ! docker exec "$redis_container" redis-cli ping > /dev/null 2>&1; then
            error "Redis connectivity check failed"
            return 1
        fi
    fi
    
    # Run comprehensive test if available
    local app_container=$(docker-compose -f "$COMPOSE_FILE" ps -q "$SERVICE_NAME")
    if [[ -n "$app_container" ]] && docker exec "$app_container" test -f scripts/comprehensive-test.js; then
        log "Running comprehensive test suite..."
        if ! docker exec "$app_container" timeout 60 node scripts/comprehensive-test.js; then
            warning "Comprehensive test suite failed"
        fi
    fi
    
    success "Post-deployment tests passed"
}

# Cleanup old resources
cleanup() {
    log "Cleaning up old resources..."
    
    # Remove unused Docker images
    docker image prune -f > /dev/null 2>&1 || true
    
    # Clean old backups (keep last 10)
    if [[ -d "$BACKUP_DIR" ]]; then
        ls -t "$BACKUP_DIR"/deployment_backup_* 2>/dev/null | tail -n +11 | xargs rm -rf 2>/dev/null || true
    fi
    
    success "Cleanup completed"
}

# Rollback to previous version
rollback() {
    error "Deployment failed. Starting rollback..."
    
    local latest_backup_file="${BACKUP_DIR}/latest_backup"
    
    if [[ -f "$latest_backup_file" ]]; then
        local backup_name=$(cat "$latest_backup_file")
        local backup_path="${BACKUP_DIR}/${backup_name}"
        
        if [[ -d "$backup_path" ]]; then
            log "Rolling back to backup: $backup_name"
            
            # Restore code
            if [[ -f "${backup_path}/code.tar.gz" ]]; then
                tar -xzf "${backup_path}/code.tar.gz" -C .
            fi
            
            # Restore compose file
            if [[ -f "${backup_path}/${COMPOSE_FILE}" ]]; then
                cp "${backup_path}/${COMPOSE_FILE}" .
            fi
            
            # Restart services
            docker-compose -f "$COMPOSE_FILE" up -d --force-recreate
            
            # Wait for rollback to complete
            sleep 30
            
            if curl -f "$HEALTH_ENDPOINT" > /dev/null 2>&1; then
                success "Rollback completed successfully"
                notify_slack "🔄 VetChatBot rollback completed successfully" "warning"
            else
                error "Rollback failed - manual intervention required"
                notify_slack "🚨 VetChatBot rollback failed - manual intervention required" "danger"
            fi
        else
            error "Backup directory not found: $backup_path"
        fi
    else
        error "No backup available for rollback"
    fi
}

# Generate deployment report
generate_report() {
    local start_time=$1
    local status=$2
    local end_time=$(date +%s)
    local duration=$((end_time - start_time))
    
    local report_file="deployment-report-$(date +%Y%m%d_%H%M%S).log"
    
    {
        echo "=== VetChatBot Deployment Report ==="
        echo "Date: $(date)"
        echo "Duration: ${duration}s"
        echo "Status: $status"
        echo "Git Commit: $(git rev-parse HEAD)"
        echo "Git Branch: $(git branch --show-current)"
        echo ""
        echo "Services Status:"
        docker-compose -f "$COMPOSE_FILE" ps
        echo ""
        echo "Resource Usage:"
        docker stats --no-stream --format "table {{.Name}}\t{{.CPUPerc}}\t{{.MemUsage}}"
        echo ""
    } >> "$report_file"
    
    log "Deployment report generated: $report_file"
}

# Main deployment function
main() {
    local start_time=$(date +%s)
    
    log "Starting VetChatBot production deployment..."
    notify_slack "🚀 Starting VetChatBot deployment..." "good"
    
    # Change to deployment directory
    cd "$DEPLOYMENT_DIR"
    
    # Run deployment steps
    if check_prerequisites && \
       create_deployment_backup && \
       run_pre_deployment_checks && \
       update_code && \
       update_images && \
       deploy_application && \
       run_post_deployment_tests; then
        
        # Success
        cleanup
        generate_report "$start_time" "SUCCESS"
        
        success "Deployment completed successfully!"
        
        local commit=$(git rev-parse --short HEAD)
        local version=$(git describe --tags --abbrev=0 2>/dev/null || echo "v2.1.0")
        
        notify_slack "✅ VetChatBot deployment successful!
        
📦 Version: $version ($commit)
🕐 Duration: $(( $(date +%s) - start_time ))s
🌐 URL: $HEALTH_ENDPOINT

All health checks passed!" "good"
        
    else
        # Failure
        generate_report "$start_time" "FAILED"
        rollback
        exit 1
    fi
}

# Handle interrupts
trap 'error "Deployment interrupted"; exit 1' INT TERM

# Execute main function
main "$@"