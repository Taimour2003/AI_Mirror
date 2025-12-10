# Quick start script for backend
Write-Host "🚀 Starting Daphne backend..." -ForegroundColor Green
Write-Host "📍 Working directory: $PWD" -ForegroundColor Cyan

# Set Python path to current directory
$env:PYTHONPATH = $PWD
Write-Host "✅ PYTHONPATH set to: $env:PYTHONPATH" -ForegroundColor Green

# Start Daphne
Write-Host "🔥 Starting Daphne on http://127.0.0.1:8000" -ForegroundColor Yellow
daphne -b 127.0.0.1 -p 8000 AiMirrorBackend.asgi:application
