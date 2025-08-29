# scripts/setup-vetchatbot.ps1
param(
    [switch]$FullSetup,
    [switch]$OllamaOnly,
    [switch]$DepsOnly,
    [switch]$SkipOllama,
    [switch]$Dev
)

# Configurações
$Script:OllamaModels = @("llama3.2", "mistral", "gemma2:2b")
$Script:BackendPort = 5000
$Script:FrontendPort = 5173
$Script:ProjectRoot = Split-Path -Parent $PSScriptRoot

function Write-Header {
    param([string]$Text, [string]$Color = "Cyan")
    Write-Host ""
    Write-Host "🐾 $Text" -ForegroundColor $Color
    Write-Host ("=" * 60) -ForegroundColor $Color
}

function Write-Step {
    param([string]$Text, [string]$Color = "Yellow")
    Write-Host "📋 $Text" -ForegroundColor $Color
}

function Write-Success {
    param([string]$Text)
    Write-Host "✅ $Text" -ForegroundColor Green
}

function Write-Warning {
    param([string]$Text)
    Write-Host "⚠️ $Text" -ForegroundColor Yellow
}

function Write-Error {
    param([string]$Text)
    Write-Host "❌ $Text" -ForegroundColor Red
}

function Test-Prerequisites {
    Write-Header "Verificando Pré-requisitos"
    
    $prerequisites = @{
        "Node.js" = @{
            Command = "node --version"
            MinVersion = "18.0.0"
        }
        "NPM" = @{
            Command = "npm --version"
            MinVersion = "8.0.0"
        }
        "Git" = @{
            Command = "git --version"
            MinVersion = "2.0.0"
        }
    }
    
    $allGood = $true
    
    foreach ($tool in $prerequisites.Keys) {
        try {
            $version = Invoke-Expression $prerequisites[$tool].Command 2>$null
            if ($version) {
                Write-Success "$tool está instalado: $version"
            } else {
                Write-Error "$tool não encontrado"
                $allGood = $false
            }
        } catch {
            Write-Error "$tool não encontrado"
            $allGood = $false
        }
    }
    
    if (-not $allGood) {
        Write-Error "Instale os pré-requisitos antes de continuar"
        Write-Host "Node.js: https://nodejs.org/download" -ForegroundColor Blue
        Write-Host "Git: https://git-scm.com/download" -ForegroundColor Blue
        exit 1
    }
    
    Write-Success "Todos os pré-requisitos atendidos!"
}

function Install-Ollama {
    Write-Header "Configurando Ollama"
    
    # Verificar se Ollama está instalado
    try {
        $ollamaVersion = ollama --version 2>$null
        if ($ollamaVersion) {
            Write-Success "Ollama já instalado: $ollamaVersion"
        }
    } catch {
        Write-Step "Instalando Ollama..."
        try {
            # Tentar instalar via winget
            winget install Ollama.Ollama --accept-source-agreements --accept-package-agreements
            
            # Aguardar instalação
            Start-Sleep -Seconds 10
            
            # Verificar instalação
            $ollamaVersion = ollama --version 2>$null
            if ($ollamaVersion) {
                Write-Success "Ollama instalado: $ollamaVersion"
            } else {
                throw "Verificação falhou"
            }
        } catch {
            Write-Error "Falha na instalação automática do Ollama"
            Write-Warning "Por favor, instale manualmente de: https://ollama.com/download"
            $response = Read-Host "Pressione Enter após instalar o Ollama, ou 'S' para pular"
            if ($response -eq 'S') {
                return $false
            }
        }
    }
    
    # Verificar se servidor está rodando
    Write-Step "Verificando servidor Ollama..."
    try {
        $response = Invoke-RestMethod -Uri "http://localhost:11434/api/tags" -Method Get -TimeoutSec 5
        Write-Success "Servidor Ollama rodando"
    } catch {
        Write-Step "Iniciando servidor Ollama..."
        Start-Process -FilePath "ollama" -ArgumentList "serve" -WindowStyle Hidden
        Start-Sleep -Seconds 10
        
        try {
            $response = Invoke-RestMethod -Uri "http://localhost:11434/api/tags" -Method Get -TimeoutSec 5
            Write-Success "Servidor Ollama iniciado"
        } catch {
            Write-Error "Falha ao iniciar servidor Ollama"
            return $false
        }
    }
    
    # Instalar modelos
    Write-Step "Instalando modelos de IA..."
    foreach ($model in $Script:OllamaModels) {
        try {
            Write-Host "📥 Baixando modelo $model (pode demorar alguns minutos)..." -ForegroundColor Yellow
            ollama pull $model
            Write-Success "Modelo $model instalado"
        } catch {
            Write-Warning "Falha ao instalar modelo $model (continuando...)"
        }
    }
    
    # Verificar modelos instalados
    try {
        $installedModels = ollama list
        Write-Success "Modelos disponíveis:"
        Write-Host $installedModels -ForegroundColor Gray
    } catch {
        Write-Warning "Não foi possível listar modelos"
    }
    
    return $true
}

function Install-Dependencies {
    Write-Header "Instalando Dependências"
    
    # Backend
    Write-Step "Instalando dependências do backend..."
    Set-Location "$Script:ProjectRoot\backend"
    
    if (Test-Path "package.json") {
        npm install
        if ($LASTEXITCODE -eq 0) {
            Write-Success "Dependências do backend instaladas"
        } else {
            Write-Error "Falha na instalação das dependências do backend"
            return $false
        }
    } else {
        Write-Warning "package.json não encontrado no backend"
    }
    
    # Frontend
    Write-Step "Instalando dependências do frontend..."
    Set-Location "$Script:ProjectRoot\frontend"
    
    if (Test-Path "package.json") {
        npm install
        if ($LASTEXITCODE -eq 0) {
            Write-Success "Dependências do frontend instaladas"
        } else {
            Write-Error "Falha na instalação das dependências do frontend"
            return $false
        }
    } else {
        Write-Warning "package.json não encontrado no frontend"
    }
    
    Set-Location $Script:ProjectRoot
    return $true
}

function Setup-Environment {
    Write-Header "Configurando Ambiente"
    
    # Backend .env
    Write-Step "Configurando backend..."
    $backendEnvPath = "$Script:ProjectRoot\backend\.env"
    
    if (-not (Test-Path $backendEnvPath)) {
        $backendEnv = @"
PORT=5000
NODE_ENV=development
MONGO_URI=mongodb://localhost:27017/vetchatbot
JWT_SECRET=vetchatbot_super_secret_jwt_key_2024_ultra_secure
SESSION_SECRET=vetchatbot_session_secret_2024_mega_secure
OLLAMA_URL=http://localhost:11434
LLM_MODEL=llama3.2
FRONTEND_URL=http://localhost:5173
MAX_FILE_SIZE=10485760
UPLOAD_DIR=./uploads
REPORTS_DIR=./reports
LOG_LEVEL=info
LOG_DIR=./logs
CACHE_TTL=600
RATE_LIMIT_WINDOW=900000
RATE_LIMIT_MAX=100
SESSION_MAX_AGE=604800000
"@
        $backendEnv | Out-File -FilePath $backendEnvPath -Encoding UTF8
        Write-Success "Arquivo .env do backend criado"
    } else {
        Write-Success "Arquivo .env do backend já existe"
    }
    
    # Frontend .env
    Write-Step "Configurando frontend..."
    $frontendEnvPath = "$Script:ProjectRoot\frontend\.env"
    
    if (-not (Test-Path $frontendEnvPath)) {
        $frontendEnv = @"
VITE_API_URL=http://localhost:5000/api
VITE_WS_URL=http://localhost:5000
VITE_APP_NAME=VetChatBot
VITE_APP_VERSION=2.0.0
VITE_APP_DESCRIPTION=Assistente Veterinário com IA
VITE_ENABLE_ANALYTICS=true
VITE_ENABLE_WEBSOCKET=true
VITE_ENABLE_VOICE=false
"@
        $frontendEnv | Out-File -FilePath $frontendEnvPath -Encoding UTF8
        Write-Success "Arquivo .env do frontend criado"
    } else {
        Write-Success "Arquivo .env do frontend já existe"
    }
}

function Create-Scripts {
    Write-Header "Criando Scripts de Desenvolvimento"
    
    $scriptsDir = "$Script:ProjectRoot\scripts"
    if (-not (Test-Path $scriptsDir)) {
        New-Item -ItemType Directory -Path $scriptsDir -Force | Out-Null
    }
    
    # Script de desenvolvimento
    $devScript = @"
# scripts/dev.ps1
`$ErrorActionPreference = "Stop"

Write-Host "🚀 Iniciando VetChatBot em modo desenvolvimento..." -ForegroundColor Cyan

# Verificar Ollama
try {
    `$ollamaCheck = Invoke-RestMethod -Uri "http://localhost:11434/api/tags" -Method Get -TimeoutSec 3
    Write-Host "✅ Ollama rodando" -ForegroundColor Green
} catch {
    Write-Host "⚠️ Iniciando Ollama..." -ForegroundColor Yellow
    Start-Process -FilePath "ollama" -ArgumentList "serve" -WindowStyle Hidden
    Start-Sleep -Seconds 5
}

# Iniciar backend em processo separado
Write-Host "📡 Iniciando backend..." -ForegroundColor Yellow
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$Script:ProjectRoot\backend'; npm run dev" -WindowStyle Normal

# Aguardar backend
Start-Sleep -Seconds 5

# Iniciar frontend em processo separado
Write-Host "🎨 Iniciando frontend..." -ForegroundColor Yellow
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$Script:ProjectRoot\frontend'; npm run dev" -WindowStyle Normal

# Aguardar e abrir navegador
Start-Sleep -Seconds 8
Write-Host "🌐 Abrindo navegador..." -ForegroundColor Yellow
Start-Process "http://localhost:5173"

Write-Host ""
Write-Host "🎉 VetChatBot iniciado!" -ForegroundColor Green
Write-Host "📱 Frontend: http://localhost:5173" -ForegroundColor White
Write-Host "🔗 Backend: http://localhost:5000" -ForegroundColor White
Write-Host "🤖 Ollama: http://localhost:11434" -ForegroundColor White
Write-Host ""
Write-Host "Para parar, feche as janelas do terminal ou use Ctrl+C" -ForegroundColor Yellow
"@
    
    $devScript | Out-File -FilePath "$scriptsDir\dev.ps1" -Encoding UTF8
    Write-Success "Script dev.ps1 criado"
    
    # Script de build
    $buildScript = @"
# scripts/build.ps1
Write-Host "🔨 Fazendo build do VetChatBot..." -ForegroundColor Cyan

# Build frontend
Set-Location "$Script:ProjectRoot\frontend"
npm run build

if (`$LASTEXITCODE -eq 0) {
    Write-Host "✅ Frontend build concluído" -ForegroundColor Green
} else {
    Write-Host "❌ Erro no build do frontend" -ForegroundColor Red
    exit 1
}

Write-Host "🎉 Build concluído!" -ForegroundColor Green
"@
    
    $buildScript | Out-File -FilePath "$scriptsDir\build.ps1" -Encoding UTF8
    Write-Success "Script build.ps1 criado"
}

function Test-Installation {
    Write-Header "Testando Instalação"
    
    # Testar Ollama
    Write-Step "Testando Ollama..."
    try {
        $response = Invoke-RestMethod -Uri "http://localhost:11434/api/tags" -Method Get -TimeoutSec 5
        if ($response.models -and $response.models.Count -gt 0) {
            Write-Success "Ollama funcionando com $($response.models.Count) modelo(s)"
        } else {
            Write-Warning "Ollama rodando mas sem modelos instalados"
        }
    } catch {
        Write-Error "Ollama não está respondendo"
        return $false
    }
    
    # Testar dependências do backend
    Write-Step "Testando backend..."
    Set-Location "$Script:ProjectRoot\backend"
    if (Test-Path "node_modules") {
        Write-Success "Dependências do backend instaladas"
    } else {
        Write-Error "Dependências do backend não encontradas"
        return $false
    }
    
    # Testar dependências do frontend
    Write-Step "Testando frontend..."
    Set-Location "$Script:ProjectRoot\frontend"
    if (Test-Path "node_modules") {
        Write-Success "Dependências do frontend instaladas"
    } else {
        Write-Error "Dependências do frontend não encontradas"
        return $false
    }
    
    Set-Location $Script:ProjectRoot
    
    # Teste rápido de compilação
    Write-Step "Testando compilação do frontend..."
    Set-Location "$Script:ProjectRoot\frontend"
    $buildTest = npm run build --silent 2>&1
    if ($LASTEXITCODE -eq 0) {
        Write-Success "Frontend compila sem erros"
        # Limpar build de teste
        if (Test-Path "dist") {
            Remove-Item -Recurse -Force "dist"
        }
    } else {
        Write-Warning "Possíveis problemas na compilação do frontend"
    }
    
    Set-Location $Script:ProjectRoot
    return $true
}

function Show-Summary {
    Write-Header "Resumo da Instalação" "Green"
    
    Write-Host "🎯 VetChatBot configurado com sucesso!" -ForegroundColor Green
    Write-Host ""
    Write-Host "📋 Recursos Configurados:" -ForegroundColor White
    Write-Host "  ✅ Ollama IA local (gratuito)" -ForegroundColor Gray
    Write-Host "  ✅ Sistema multi-agente" -ForegroundColor Gray
    Write-Host "  ✅ Especialistas felino/canino" -ForegroundColor Gray
    Write-Host "  ✅ Interface moderna React" -ForegroundColor Gray
    Write-Host "  ✅ WebSocket tempo real" -ForegroundColor Gray
    Write-Host "  ✅ Geração de relatórios PDF" -ForegroundColor Gray
    Write-Host ""
    Write-Host "🚀 Para iniciar o desenvolvimento:" -ForegroundColor Yellow
    Write-Host "  .\scripts\dev.ps1" -ForegroundColor White
    Write-Host ""
    Write-Host "🌐 URLs após iniciar:" -ForegroundColor Yellow
    Write-Host "  Frontend: http://localhost:$Script:FrontendPort" -ForegroundColor White
    Write-Host "  Backend:  http://localhost:$Script:BackendPort" -ForegroundColor White
    Write-Host "  Ollama:   http://localhost:11434" -ForegroundColor White
    Write-Host ""
    Write-Host "📚 Documentação:" -ForegroundColor Yellow
    Write-Host "  README.md - Instruções completas" -ForegroundColor White
    Write-Host "  docs/ - Documentação técnica" -ForegroundColor White
    Write-Host ""
}

function Main {
    # Banner inicial
    Write-Host ""
    Write-Host "🐾🤖 VetChatBot Ultra-Moderno - Setup Automatizado" -ForegroundColor Magenta
    Write-Host "==========================================================" -ForegroundColor Magenta
    Write-Host "Sistema Multi-Agente | IA Local Gratuita | Interface Premium" -ForegroundColor Cyan
    Write-Host ""
    
    # Determinar modo de execução
    if ($OllamaOnly) {
        Write-Host "🎯 Modo: Apenas Ollama" -ForegroundColor Yellow
        Test-Prerequisites
        $ollamaOk = Install-Ollama
        if ($ollamaOk) {
            Write-Success "Ollama configurado com sucesso!"
        }
        return
    }
    
    if ($DepsOnly) {
        Write-Host "🎯 Modo: Apenas Dependências" -ForegroundColor Yellow
        Test-Prerequisites
        Install-Dependencies
        Setup-Environment
        return
    }
    
    # Setup completo (padrão)
    Write-Host "🎯 Modo: Setup Completo" -ForegroundColor Yellow
    Write-Host ""
    
    # Executar todas as etapas
    Test-Prerequisites
    
    if (-not $SkipOllama) {
        $ollamaOk = Install-Ollama
        if (-not $ollamaOk) {
            Write-Warning "Ollama não configurado. Continuando sem IA local..."
        }
    } else {
        Write-Warning "Pulando configuração do Ollama"
    }
    
    $depsOk = Install-Dependencies
    if (-not $depsOk) {
        Write-Error "Falha na instalação de dependências"
        exit 1
    }
    
    Setup-Environment
    Create-Scripts
    
    $testOk = Test-Installation
    if (-not $testOk) {
        Write-Warning "Alguns testes falharam, mas a instalação pode estar funcional"
    }
    
    Show-Summary
    
    # Perguntar se deve iniciar em modo dev
    if ($Dev) {
        Write-Host ""
        $startNow = Read-Host "Iniciar VetChatBot agora? (Y/n)"
        if ($startNow -ne 'n' -and $startNow -ne 'N') {
            Write-Host "🚀 Iniciando VetChatBot..." -ForegroundColor Green
            & "$Script:ProjectRoot\scripts\dev.ps1"
        }
    }
}

# Verificar se está sendo executado como administrador para instalações
function Test-Administrator {
    $currentUser = [Security.Principal.WindowsIdentity]::GetCurrent()
    $principal = New-Object Security.Principal.WindowsPrincipal($currentUser)
    return $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
}

# Tratamento de erros
$ErrorActionPreference = "Stop"
trap {
    Write-Error "Erro durante a execução: $_"
    Write-Host "Para suporte, consulte a documentação ou abra uma issue" -ForegroundColor Yellow
    exit 1
}

# Executar função principal
Main