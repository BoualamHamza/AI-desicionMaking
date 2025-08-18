#!/bin/bash

# AI Algorithms Showcase Launcher
# This script starts the web server for the AI Algorithms Showcase

echo "🤖 AI Algorithms Showcase"
echo "========================"
echo ""

# Check if Python is available
if command -v python3 &> /dev/null; then
    echo "🐍 Starting server with Python 3..."
    python3 serve.py
elif command -v python &> /dev/null; then
    echo "🐍 Starting server with Python..."
    python serve.py
else
    echo "❌ Error: Python not found!"
    echo "💡 Please install Python 3 or use a different method to serve the files."
    echo ""
    echo "Alternative methods:"
    echo "  - Open index.html directly in your browser"
    echo "  - Use any web server (Apache, Nginx, etc.)"
    echo "  - Use Node.js: npx http-server"
    echo "  - Use PHP: php -S localhost:8000"
    exit 1
fi