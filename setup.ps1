# Quick Setup and Run Script
# This script installs dependencies and runs both frontend and backend

Write-Host "=== Chatbot Setup and Run ===" -ForegroundColor Cyan
Write-Host ""

# Check prerequisites
Write-Host "Checking prerequisites..." -ForegroundColor Green

# Check Java
try {
    $javaVersion = java -version 2>&1 | Select-String "version"
    Write-Host "✓ Java: $javaVersion" -ForegroundColor Green
} catch {
    Write-Host "✗ Java not found! Please install Java 17 or higher." -ForegroundColor Red
    exit 1
}

# Check Maven
try {
    $mavenVersion = mvn -version 2>&1 | Select-Object -First 1
    Write-Host "✓ Maven: $mavenVersion" -ForegroundColor Green
} catch {
    Write-Host "✗ Maven not found! Please install Maven." -ForegroundColor Red
    exit 1
}

# Check Node
try {
    $nodeVersion = node --version
    Write-Host "✓ Node.js: $nodeVersion" -ForegroundColor Green
} catch {
    Write-Host "✗ Node.js not found! Please install Node.js." -ForegroundColor Red
    exit 1
}

# Check PostgreSQL
try {
    $pgVersion = & "C:\Program Files\PostgreSQL\*\bin\psql.exe" --version 2>&1 | Select-Object -First 1
    Write-Host "✓ PostgreSQL: $pgVersion" -ForegroundColor Green
} catch {
    Write-Host "⚠ PostgreSQL not detected. Make sure it's installed and running." -ForegroundColor Yellow
}

Write-Host ""
Write-Host "Setup Steps:" -ForegroundColor Cyan
Write-Host "1. Install frontend dependencies" -ForegroundColor Gray
Write-Host "2. Start backend server" -ForegroundColor Gray
Write-Host "3. Start frontend dev server" -ForegroundColor Gray
Write-Host ""

# Prompt to continue
$continue = Read-Host "Continue with setup? (y/n)"
if ($continue -ne 'y') {
    Write-Host "Setup cancelled." -ForegroundColor Yellow
    exit 0
}

# Install frontend dependencies
Write-Host ""
Write-Host "Installing frontend dependencies..." -ForegroundColor Green
Push-Location frontend
npm.cmd install
if ($LASTEXITCODE -ne 0) {
    Write-Host "Failed to install frontend dependencies!" -ForegroundColor Red
    Pop-Location
    exit 1
}
Pop-Location

Write-Host ""
Write-Host "=== Setup Complete ===" -ForegroundColor Green
Write-Host ""
Write-Host "Next steps:" -ForegroundColor Cyan
Write-Host "1. Configure Firebase:" -ForegroundColor Gray
Write-Host "   - Download service account JSON to backend/firebase-service-account.json" -ForegroundColor Gray
Write-Host "   - Create frontend/.env with Firebase config (see frontend/.env.example)" -ForegroundColor Gray
Write-Host ""
Write-Host "2. Configure PostgreSQL:" -ForegroundColor Gray
Write-Host "   - Create database: CREATE DATABASE chatbot;" -ForegroundColor Gray
Write-Host ""
Write-Host "3. Run the backend:" -ForegroundColor Gray
Write-Host "   cd backend" -ForegroundColor Gray
Write-Host "   .\run.ps1" -ForegroundColor Gray
Write-Host ""
Write-Host "4. Run the frontend (in a new terminal):" -ForegroundColor Gray
Write-Host "   cd frontend" -ForegroundColor Gray
Write-Host "   npm run dev" -ForegroundColor Gray
Write-Host ""
