# Navigate to Backend directory
Set-Location "C:\Users\taimo\Desktop\Desktop_Work\FYP\Implementation\Fyp\Ai_Mirror\Backend"

# Set PYTHONPATH
$env:PYTHONPATH = $PWD

# Start Daphne server
Write-Host "Starting Daphne server..." -ForegroundColor Green
Write-Host "This may take a moment while models are downloaded..." -ForegroundColor Yellow
& "C:/Users/taimo/Desktop/Desktop_Work/FYP/Implementation/Fyp/.venv/Scripts/python.exe" -m daphne -b 0.0.0.0 -p 8000 AiMirrorBackend.asgi:application
