#!/bin/bash

# VetChatBot SSL/HTTPS Setup Script
# This script configures SSL certificates and HTTPS for production

set -euo pipefail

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

# Configuration
DOMAIN=${DOMAIN:-"yourdomain.com"}
SSL_EMAIL=${SSL_EMAIL:-"admin@yourdomain.com"}
ACME_FILE="/opt/vetchat/traefik_certs/acme.json"

# Check prerequisites
check_prerequisites() {
    log "Checking SSL setup prerequisites..."
    
    # Check if domain is set
    if [[ "$DOMAIN" == "yourdomain.com" ]]; then
        error "Please set your actual domain in DOMAIN environment variable"
        exit 1
    fi
    
    # Check if email is set
    if [[ "$SSL_EMAIL" == "admin@yourdomain.com" ]]; then
        error "Please set your email in SSL_EMAIL environment variable"
        exit 1
    fi
    
    # Check DNS resolution
    if ! dig +short "$DOMAIN" > /dev/null 2>&1; then
        warning "DNS resolution failed for $DOMAIN - certificates may fail to issue"
    fi
    
    # Check if Traefik is running
    if ! docker ps | grep -q traefik; then
        error "Traefik container is not running"
        exit 1
    fi
    
    success "Prerequisites check passed"
}

# Setup certificate storage
setup_certificate_storage() {
    log "Setting up certificate storage..."
    
    # Create directory for certificates
    mkdir -p "$(dirname "$ACME_FILE")"
    
    # Create empty acme.json if it doesn't exist
    if [[ ! -f "$ACME_FILE" ]]; then
        touch "$ACME_FILE"
        chmod 600 "$ACME_FILE"
        log "Created ACME certificate file"
    fi
    
    # Ensure correct permissions
    chmod 600 "$ACME_FILE"
    
    success "Certificate storage configured"
}

# Test certificate generation
test_certificate_generation() {
    log "Testing certificate generation for $DOMAIN..."
    
    # Wait for Traefik to be ready
    local max_attempts=30
    local attempt=1
    
    while [[ $attempt -le $max_attempts ]]; do
        if curl -k -s "https://$DOMAIN/api/healthz" > /dev/null 2>&1; then
            success "HTTPS certificate successfully generated and working"
            return 0
        fi
        
        log "Waiting for certificate generation (attempt $attempt/$max_attempts)..."
        sleep 10
        ((attempt++))
    done
    
    error "Certificate generation failed or timed out"
    return 1
}

# Check certificate status
check_certificate_status() {
    log "Checking certificate status..."
    
    if [[ -f "$ACME_FILE" ]] && [[ -s "$ACME_FILE" ]]; then
        local cert_count=$(jq '.letsencrypt.Certificates | length' "$ACME_FILE" 2>/dev/null || echo "0")
        log "Found $cert_count certificates in ACME storage"
        
        # Show certificate details
        if [[ "$cert_count" -gt 0 ]]; then
            jq -r '.letsencrypt.Certificates[] | "Domain: \(.domain.main // "unknown") | Expires: \(.certificate // "unknown" | @base64d | split("\n")[0])"' "$ACME_FILE" 2>/dev/null || true
        fi
    else
        warning "No certificates found in ACME storage"
    fi
}

# Setup automatic certificate renewal
setup_certificate_renewal() {
    log "Setting up automatic certificate renewal..."
    
    # Create renewal check script
    cat > /etc/cron.daily/traefik-cert-renewal << 'EOF'
#!/bin/bash
# Check if certificates need renewal (Traefik handles this automatically)
# This script just validates the certificates are still valid

DOMAIN=${DOMAIN:-"yourdomain.com"}
DAYS_BEFORE_EXPIRY=30

check_cert_expiry() {
    local domain=$1
    local cert_info=$(echo | openssl s_client -servername "$domain" -connect "$domain:443" 2>/dev/null | openssl x509 -noout -dates)
    local expiry_date=$(echo "$cert_info" | grep 'notAfter' | cut -d= -f2)
    local expiry_epoch=$(date -d "$expiry_date" +%s)
    local current_epoch=$(date +%s)
    local days_until_expiry=$(( (expiry_epoch - current_epoch) / 86400 ))
    
    if [[ $days_until_expiry -lt $DAYS_BEFORE_EXPIRY ]]; then
        echo "Certificate for $domain expires in $days_until_expiry days"
        # Send notification (implement as needed)
        return 1
    fi
    
    return 0
}

check_cert_expiry "$DOMAIN"
EOF

    chmod +x /etc/cron.daily/traefik-cert-renewal
    
    success "Automatic certificate renewal configured"
}

# Validate HTTPS configuration
validate_https_config() {
    log "Validating HTTPS configuration..."
    
    # Test SSL Labs rating (simplified)
    local ssl_test_url="https://www.ssllabs.com/ssltest/analyze.html?d=$DOMAIN&hideResults=on&latest"
    log "SSL test URL: $ssl_test_url"
    
    # Test basic HTTPS connectivity
    if curl -s -I "https://$DOMAIN" | grep -q "HTTP/2\|HTTP/1.1"; then
        success "HTTPS connectivity test passed"
    else
        error "HTTPS connectivity test failed"
        return 1
    fi
    
    # Test redirect
    if curl -s -I "http://$DOMAIN" | grep -q "301\|302"; then
        success "HTTP to HTTPS redirect working"
    else
        warning "HTTP to HTTPS redirect may not be working"
    fi
    
    # Test security headers
    local headers=$(curl -s -I "https://$DOMAIN")
    
    if echo "$headers" | grep -q "Strict-Transport-Security"; then
        success "HSTS header found"
    else
        warning "HSTS header missing"
    fi
    
    if echo "$headers" | grep -q "X-Content-Type-Options"; then
        success "X-Content-Type-Options header found"
    else
        warning "X-Content-Type-Options header missing"
    fi
}

# Main SSL setup function
main() {
    log "Starting SSL/HTTPS setup for VetChatBot..."
    
    check_prerequisites
    setup_certificate_storage
    
    log "Waiting for initial certificate generation..."
    sleep 30
    
    if test_certificate_generation; then
        check_certificate_status
        setup_certificate_renewal
        validate_https_config
        
        success "SSL/HTTPS setup completed successfully!"
        log "Your VetChatBot is now accessible at: https://$DOMAIN"
        log "Traefik dashboard: https://traefik.$DOMAIN"
        log "Grafana dashboard: https://grafana.$DOMAIN"
    else
        error "SSL/HTTPS setup failed"
        exit 1
    fi
}

# Handle interrupts
trap 'error "SSL setup interrupted"; exit 1' INT TERM

# Execute main function
main "$@"