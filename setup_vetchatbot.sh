#!/bin/bash

# VetChatBot Project Setup Script (Bash)

# Cores para output
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m' # No Color

# Função para verificar e instalar dependências
check_dependencies() {
    # Verifica Node.js
    if ! command -v node &> /dev/null; then
        echo -e "${YELLOW}Instalando Node.js...${NC}"
        curl -fsSL https://deb.nodesource.com/setup_lts.x | sudo -E bash -
        sudo apt-get install -y nodejs
    fi

    # Verifica NPM
    if ! command -v npm &> /dev/null; then
        echo -e "${YELLOW}Instalando NPM...${NC}"
        sudo apt-get install -y npm
    fi

    # Verifica Docker
    if ! command -v docker &> /dev/null; then
        echo -e "${RED}Docker não encontrado. Por favor, instale o Docker.${NC}"
        echo "Instruções de instalação: https://docs.docker.com/get-docker/"
        exit 1
    fi

    # Verifica Docker Compose
    if ! command -v docker-compose &> /dev/null; then
        echo -e "${YELLOW}Instalando Docker Compose...${NC}"
        sudo curl -L "https://github.com/docker/compose/releases/download/v2.20.2/docker-compose-$(uname -s)-$(uname -m)" -o /usr/local/bin/docker-compose
        sudo chmod +x /usr/local/bin/docker-compose
    fi
}

# Função para configurar o projeto
setup_vetchatbot() {
    local install_deps=false
    local start_docker=false
    local run_tests=false

    # Parse arguments
    while [[ "$#" -gt 0 ]]; do
        case $1 in
            -d|--deps) install_deps=true ;;
            -D|--docker) start_docker=true ;;
            -t|--tests) run_tests=true ;;
        esac
        shift
    done

    # Caminho do projeto
    PROJECT_ROOT="$HOME/vet-chatbot"
    cd "$PROJECT_ROOT" || exit

    # Verificar dependências se solicitado
    if [ "$install_deps" = true ]; then
        check_dependencies
    fi

    # Instalar dependências do backend
    echo -e "${GREEN}Instalando dependências do backend...${NC}"
    cd "$PROJECT_ROOT/backend"
    npm install

    # Instalar dependências do frontend
    echo -e "${GREEN}Instalando dependências do frontend...${NC}"
    cd "$PROJECT_ROOT/frontend"
    npm install

    # Iniciar Docker se solicitado
    if [ "$start_docker" = true ]; then
        echo -e "${GREEN}Iniciando serviços Docker...${NC}"
        cd "$PROJECT_ROOT/backend"
        docker-compose up -d
    fi

    # Executar testes se solicitado
    if [ "$run_tests" = true ]; then
        echo -e "${GREEN}Executando testes...${NC}"
        cd "$PROJECT_ROOT/backend"
        npm test

        cd "$PROJECT_ROOT/frontend"
        npm test
    fi

    # Voltar para a raiz do projeto
    cd "$PROJECT_ROOT"
    echo -e "${GREEN}Configuração concluída!${NC}"
}

# Função para iniciar o projeto
start_vetchatbot() {
    PROJECT_ROOT="$HOME/vet-chatbot"
    
    # Iniciar backend em um novo terminal
    gnome-terminal --tab -- bash -c "cd $PROJECT_ROOT/backend && npm run dev; exec bash"

    # Iniciar frontend em outro terminal
    gnome-terminal --tab -- bash -c "cd $PROJECT_ROOT/frontend && npm run dev; exec bash"

    echo -e "${GREEN}VetChatBot iniciado. Verifique as portas 3000 (backend) e 5173 (frontend).${NC}"
}

# Função para parar serviços Docker
stop_docker_services() {
    echo -e "${YELLOW}Parando serviços Docker...${NC}"
    cd "$HOME/vet-chatbot/backend"
    docker-compose down
}

# Menu de opções
show_menu() {
    clear
    echo -e "${YELLOW}===== VetChatBot Setup e Gerenciamento =====${NC}"
    echo -e "${GREEN}1. Instalar Dependências${NC}"
    echo -e "${GREEN}2. Configurar Projeto${NC}"
    echo -e "${GREEN}3. Iniciar Projeto${NC}"
    echo -e "${GREEN}4. Executar Testes${NC}"
    echo -e "${GREEN}5. Iniciar Serviços Docker${NC}"
    echo -e "${GREEN}6. Parar Serviços Docker${NC}"
    echo -e "${GREEN}7. Sair${NC}"
    
    read -p "Escolha uma opção (1-7): " choice
    
    case $choice in
        1) setup_vetchatbot -d ;;
        2) setup_vetchatbot ;;
        3) start_vetchatbot ;;
        4) setup_vetchatbot -t ;;
        5) setup_vetchatbot -D ;;
        6) stop_docker_services ;;
        7) exit 0 ;;
        *) 
            echo -e "${RED}Opção inválida!${NC}"
            sleep 2
            show_menu
            ;;
    esac
}

# Iniciar o menu
show_menu
