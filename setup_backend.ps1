# setup_backend.ps1
# This script ensures that any Git LFS pointers previously downloaded to your pip cache
# for 'sentence-transformers', 'torch', or 'numpy' do not poison your new environment.
# 
# Usage: Run this script from the workspace root (where the .venv folder is/should be).

Write-Host "Pulling Git LFS files..."
git lfs install
git lfs pull

Write-Host "Creating Python Virtual Environment..."
python -m venv .venv

Write-Host "Activating Virtual Environment..."
.venv\Scripts\Activate.ps1

Write-Host "Upgrading pip..."
python -m pip install --upgrade pip

Write-Host "Installing requirements bypassing cache to avoid LFS corrupted binaries..."
python -m pip install --no-cache-dir -r requirements.txt
python -m pip install --no-cache-dir --force-reinstall sentence-transformers torch librosa

Write-Host "Setup Complete. To start the backend, run:"
Write-Host "  .venv\Scripts\Activate.ps1"
Write-Host "  daphne -b 127.0.0.1 -p 8000 BackendManager.asgi:application"
