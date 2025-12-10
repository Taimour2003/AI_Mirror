#!/usr/bin/env bash
# Quick start script for backend (works on Windows with Git Bash or WSL)

echo "🚀 Starting Daphne backend..."
echo "📍 Working directory: $(pwd)"

# Set Python path to current directory
export PYTHONPATH="$(pwd)"
echo "✅ PYTHONPATH set to: $PYTHONPATH"

# Start Daphne
echo "🔥 Starting Daphne on http://127.0.0.1:8000"
daphne -b 127.0.0.1 -p 8000 AiMirrorBackend.asgi:application
